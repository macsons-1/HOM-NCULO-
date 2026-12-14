import { neuralGraphicsCore, type NeuralGraphicsSnapshot } from '../NeuralGraphicsCore';
import type { AutonomousMindSnapshot } from '../../engine/autonomousMindEngine';
import type { EvolutionStage, IdentityTraits } from '../../types/homunculus';
import { CreatureDirector } from './CreatureDirector';
import {
  loadDirectorSettings,
  saveDirectorSettings,
  type AutonomousDirectorSnapshot,
  type DirectorAlert,
  type DirectorDecisionEntry,
  type DirectorEngineStatus,
  type DirectorPersistedSettings,
  type DirectorVisualProfile,
  type RendererFrameStats,
  type SubsystemHealthReport,
  type WorldBiomeKind,
  type WorldSeedBlueprint,
} from './DirectorState';
import { GraphicsDecisionEngine } from './GraphicsDecisionEngine';
import { GraphicsStyleDirector } from './GraphicsStyleDirector';
import { PerformanceDirector } from './PerformanceDirector';
import { ResourceDirector } from './ResourceDirector';
import { WorldGenerationDirector } from './WorldGenerationDirector';

interface RollbackPoint {
  settings: DirectorPersistedSettings;
  world: WorldSeedBlueprint;
  capturedAtMs: number;
  preChangeFps: number;
}

class AutonomousGameDirectorController {
  private settings: DirectorPersistedSettings;
  private readonly styleDirector = new GraphicsStyleDirector();
  private readonly performanceDirector = new PerformanceDirector();
  private readonly resourceDirector = new ResourceDirector(neuralGraphicsCore.memoryManager);
  private readonly worldDirector: WorldGenerationDirector;
  private readonly creatureDirector = new CreatureDirector();
  private readonly decisionEngine = new GraphicsDecisionEngine();

  private decisions: DirectorDecisionEntry[] = [];
  private alerts: DirectorAlert[] = [];
  private rollbackPoint: RollbackPoint | null = null;
  private audioStatus: SubsystemHealthReport['audio'] = 'active';
  private isSuspended = false;
  private isContextLost = false;
  private lastEvalAtMs = 0;
  private lastNotifyAtMs = 0;
  private lastDecisionAtIso = new Date().toISOString();
  private listeners = new Set<(snap: AutonomousDirectorSnapshot) => void>();

  constructor() {
    this.settings = loadDirectorSettings();
    const initialGraphics = neuralGraphicsCore.getSnapshot();
    // Keep visual profile synced with persisted GraphicsProfileManager artistic style if user switched there
    const syncedProfile = this.styleDirector.mapArtisticStyleToProfile(
      initialGraphics.preferences.artisticStyle
    );
    if (syncedProfile !== this.settings.visualProfile) {
      this.settings.visualProfile = syncedProfile;
      saveDirectorSettings(this.settings);
    }

    const directives = this.styleDirector.resolveStyleDirectives(
      this.settings.visualProfile,
      initialGraphics.capabilities,
      initialGraphics.adaptiveStepLevel,
      this.settings.autoManageEnabled
    );
    this.worldDirector = new WorldGenerationDirector(this.settings.worldSeed, directives);

    neuralGraphicsCore.subscribe((gfxSnap) => {
      const mapped = this.styleDirector.mapArtisticStyleToProfile(gfxSnap.preferences.artisticStyle);
      if (mapped !== this.settings.visualProfile) {
        this.settings = { ...this.settings, visualProfile: mapped };
        saveDirectorSettings(this.settings);
      }
      this.notify(false);
    });
  }

  public subscribe(listener: (snap: AutonomousDirectorSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setAutoManageEnabled(enabled: boolean): void {
    if (this.settings.autoManageEnabled === enabled) return;
    this.captureRollbackPoint();
    this.settings = { ...this.settings, autoManageEnabled: enabled };
    saveDirectorSettings(this.settings);

    if (enabled) {
      neuralGraphicsCore.setSelectedProfile('auto');
      this.recordDecision(
        'graphics',
        'Dirección autónoma activada',
        'El director ajusta calidad, mundo 3D y memoria automáticamente según el hardware.',
        true
      );
    } else {
      const activeId = neuralGraphicsCore.getEffectiveConfig().profileId;
      neuralGraphicsCore.setSelectedProfile(activeId);
      this.recordDecision(
        'graphics',
        'Dirección autónoma en modo manual',
        'El usuario retiene control directo sobre el perfil gráfico.',
        true
      );
    }
    this.notify(true);
  }

  public setVisualProfile(profile: DirectorVisualProfile): void {
    this.captureRollbackPoint();
    this.settings = { ...this.settings, visualProfile: profile };
    saveDirectorSettings(this.settings);

    const artisticStyle = this.styleDirector.mapProfileToArtisticStyle(profile);
    neuralGraphicsCore.setArtisticStyle(artisticStyle);

    const gfx = neuralGraphicsCore.getSnapshot();
    const directives = this.styleDirector.resolveStyleDirectives(
      profile,
      gfx.capabilities,
      gfx.adaptiveStepLevel,
      this.settings.autoManageEnabled
    );
    if (this.settings.autoManageEnabled) {
      neuralGraphicsCore.setSelectedProfile(directives.recommendedBaseProfile);
    }
    const clampedWorld = this.worldDirector.clampToDirectives(
      this.worldDirector.getBlueprint(),
      directives
    );
    this.worldDirector.generateFromSeed(clampedWorld.seed, directives, {
      biome: clampedWorld.biome,
      weather: clampedWorld.weather,
      revision: clampedWorld.revision + 1,
    });

    this.recordDecision(
      'graphics',
      `Perfil visual: ${profile.toUpperCase()}`,
      `Estética y límites adaptados manteniendo genética y continuidad del Homúnculo.`,
      true
    );
    this.notify(true);
  }

  public generateNewWorldSeed(seedOverride?: number, biomeOverride?: WorldBiomeKind): WorldSeedBlueprint {
    this.captureRollbackPoint();
    const nextSeed =
      typeof seedOverride === 'number' && Number.isFinite(seedOverride) && seedOverride > 0
        ? Math.floor(seedOverride)
        : Math.floor(100_000 + Math.random() * 899_999);
    this.settings = { ...this.settings, worldSeed: nextSeed };
    saveDirectorSettings(this.settings);

    const gfx = neuralGraphicsCore.getSnapshot();
    const directives = this.styleDirector.resolveStyleDirectives(
      this.settings.visualProfile,
      gfx.capabilities,
      gfx.adaptiveStepLevel,
      this.settings.autoManageEnabled
    );
    const bp = this.worldDirector.generateFromSeed(nextSeed, directives, {
      biome: biomeOverride,
      revision: this.worldDirector.getBlueprint().revision + 1,
    });

    this.recordDecision(
      'world',
      `Nuevo escenario procedural #${bp.seed}`,
      `Bioma ${bp.biome} con clima ${bp.weather} generado por semilla reproducible.`,
      true
    );
    this.notify(true);
    return bp;
  }

  public triggerEnvironmentalVariation(): WorldSeedBlueprint {
    const gfx = neuralGraphicsCore.getSnapshot();
    const directives = this.styleDirector.resolveStyleDirectives(
      this.settings.visualProfile,
      gfx.capabilities,
      gfx.adaptiveStepLevel,
      this.settings.autoManageEnabled
    );
    const bp = this.worldDirector.rotateEnvironmentalVariation(directives);
    this.recordDecision(
      'world',
      `Variación ambiental: ${bp.weather}`,
      `Ciclo atmosférico y clima actualizados en el bioma ${bp.biome}.`,
      true
    );
    this.notify(true);
    return bp;
  }

  public rebuildWorldFromPersisted(): WorldSeedBlueprint {
    const gfx = neuralGraphicsCore.getSnapshot();
    const directives = this.styleDirector.resolveStyleDirectives(
      this.settings.visualProfile,
      gfx.capabilities,
      gfx.adaptiveStepLevel,
      this.settings.autoManageEnabled
    );
    const bp = this.worldDirector.rebuildFromPersistedOrSeed(directives);
    this.recordDecision(
      'world',
      `Reconstrucción desde semilla #${bp.seed}`,
      'Escenario restaurado determinísticamente desde datos persistidos.',
      false
    );
    this.notify(true);
    return bp;
  }

  public rollbackLastChange(): boolean {
    if (!this.rollbackPoint) return false;
    const target = this.rollbackPoint;
    this.rollbackPoint = null;
    this.settings = { ...target.settings };
    saveDirectorSettings(this.settings);
    neuralGraphicsCore.setArtisticStyle(
      this.styleDirector.mapProfileToArtisticStyle(target.settings.visualProfile)
    );
    neuralGraphicsCore.setSelectedProfile(target.settings.autoManageEnabled ? 'auto' : 'enhanced');
    const gfx = neuralGraphicsCore.getSnapshot();
    const directives = this.styleDirector.resolveStyleDirectives(
      target.settings.visualProfile,
      gfx.capabilities,
      gfx.adaptiveStepLevel,
      target.settings.autoManageEnabled
    );
    this.worldDirector.generateFromSeed(target.world.seed, directives, {
      biome: target.world.biome,
      weather: target.world.weather,
      revision: target.world.revision + 1,
    });
    this.recordDecision(
      'graphics',
      'Reversión ejecutada',
      'Restaurada la configuración gráfica y semilla previa tras caída de rendimiento.',
      false
    );
    this.pushAlert(
      'info',
      'ROLLBACK_APPLIED',
      'Se revirtió automáticamente un cambio para proteger la estabilidad.'
    );
    this.notify(true);
    return true;
  }

  public reportCreatureTelemetry(input: {
    name?: string;
    stage: EvolutionStage;
    bioFormName?: string | null;
    level: number;
    biomass: number;
    energyPct?: number;
    isResting?: boolean;
    isSpeaking?: boolean;
    traits?: IdentityTraits;
    mindSnap?: AutonomousMindSnapshot | null;
  }): void {
    this.creatureDirector.updateFromCreature(input);
  }

  public reportAudioState(isMuted: boolean): void {
    this.audioStatus = isMuted ? 'muted' : 'active';
  }

  public reportLifecycleSuspended(suspended: boolean): void {
    if (this.isSuspended === suspended) return;
    this.isSuspended = suspended;
    this.recordDecision(
      'lifecycle',
      suspended ? 'Suspensión inteligente en segundo plano' : 'Reanudación del motor 3D',
      suspended
        ? 'Bucles de renderizado pausados para ahorrar batería y GPU.'
        : 'Escena reanudada con recuperación de reloj delta.',
      false
    );
    this.notify(true);
  }

  public reportContextLoss(lost: boolean): void {
    this.isContextLost = lost;
    if (lost) {
      this.pushAlert(
        'critical',
        'WEBGL_CONTEXT_LOST',
        'Contexto WebGL perdido temporalmente; esperando restauración de GPU.'
      );
      this.recordDecision(
        'lifecycle',
        'Pérdida de contexto WebGL detectada',
        'Renderizado detenido de forma segura hasta restaurar recursos GPU.',
        false
      );
    } else {
      this.pushAlert(
        'info',
        'WEBGL_CONTEXT_RESTORED',
        'Contexto WebGL restaurado correctamente.'
      );
    }
    this.notify(true);
  }

  public reportSubsystemFault(subsystem: string, message: string): void {
    this.pushAlert('warning', `FAULT_${subsystem.toUpperCase()}`, message);
    this.notify(true);
  }

  public reportFrameTelemetry(
    stats: Partial<RendererFrameStats>,
    deltaSec: number,
    nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
  ): void {
    this.performanceDirector.updateRendererStats(stats);
    if (!this.isSuspended && deltaSec > 0 && deltaSec < 0.25) {
      this.worldDirector.advanceDayCycle(deltaSec);
    }

    // Evaluate director coordination at ~1 Hz (every 1000ms) so zero per-frame allocation burden hits 60fps loop
    if (nowMs - this.lastEvalAtMs < 1000) {
      return;
    }
    this.lastEvalAtMs = nowMs;
    this.evaluateDirectorCycle(nowMs);
  }

  public evaluateDirectorCycle(
    nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
  ): void {
    const gfx = neuralGraphicsCore.getSnapshot();
    const perfOutcome = this.performanceDirector.evaluate(
      gfx.performance,
      gfx.effectiveConfig,
      gfx.internalResolution
    );
    const resourceBudget = this.resourceDirector.evaluateBudget(gfx.capabilities);
    const directives = this.styleDirector.resolveStyleDirectives(
      this.settings.visualProfile,
      gfx.capabilities,
      gfx.adaptiveStepLevel,
      this.settings.autoManageEnabled
    );

    const proposal = this.decisionEngine.evaluate({
      autoManageEnabled: this.settings.autoManageEnabled,
      isSuspended: this.isSuspended || this.isContextLost,
      perfOutcome,
      resourceBudget,
      worldBlueprint: this.worldDirector.getBlueprint(),
      maxPropsCap: directives.maxInstancedProps,
      currentStepLevel: gfx.adaptiveStepLevel,
      canRollbackConfig: Boolean(this.rollbackPoint),
      lastConfigChangedAtMs: this.rollbackPoint?.capturedAtMs ?? 0,
      preChangeFps: this.rollbackPoint?.preChangeFps ?? null,
      nowMs,
    });

    if (proposal.type === 'revert_faulty_change') {
      this.rollbackLastChange();
      return;
    }

    if (proposal.type === 'trim_resources_and_textures') {
      this.pushAlert('warning', 'RESOURCE_PRESSURE', proposal.reason);
      this.recordDecision('resource', 'Optimización de recursos', proposal.reason, true);
      if (this.settings.autoManageEnabled && gfx.preferences.selectedProfile !== 'compatibility') {
        this.worldDirector.clampToDirectives(this.worldDirector.getBlueprint(), {
          ...directives,
          maxInstancedProps: Math.max(12, Math.floor(directives.maxInstancedProps * 0.72)),
          maxTextureResolution: resourceBudget.recommendedTextureCap,
        });
      }
      this.notify(true);
      return;
    }

    if (proposal.type === 'scale_down_quality' || proposal.type === 'scale_up_quality') {
      this.performanceDirector.markAdaptationApplied(nowMs);
      this.recordDecision(
        proposal.subsystem,
        proposal.type === 'scale_down_quality' ? 'Protección adaptativa GPU' : 'Recuperación de calidad',
        proposal.reason,
        true
      );
      this.notify(true);
      return;
    }

    if (proposal.type === 'enrich_world_composition') {
      this.worldDirector.enrichComposition(directives);
      this.recordDecision('world', 'Composición 3D enriquecida', proposal.reason, true);
      this.notify(true);
      return;
    }

    if (gfx.assessment.exceedsCapability) {
      this.pushAlert(
        'warning',
        'PROFILE_ABOVE_HARDWARE',
        gfx.assessment.warningMessage || 'El perfil actual supera la capacidad recomendada del dispositivo.'
      );
    }

    this.notify(false);
  }

  public getSnapshot(): AutonomousDirectorSnapshot {
    const gfx: NeuralGraphicsSnapshot = neuralGraphicsCore.getSnapshot();
    const perfOutcome = this.performanceDirector.evaluate(
      gfx.performance,
      gfx.effectiveConfig,
      gfx.internalResolution
    );
    const resourceBudget = this.resourceDirector.evaluateBudget(gfx.capabilities);
    const directives = this.styleDirector.resolveStyleDirectives(
      this.settings.visualProfile,
      gfx.capabilities,
      gfx.adaptiveStepLevel,
      this.settings.autoManageEnabled
    );
    const world = this.worldDirector.getBlueprint();
    const creature = this.creatureDirector.getSummary();

    let status: DirectorEngineStatus = 'running';
    if (this.isContextLost) status = 'context_lost';
    else if (this.isSuspended || gfx.performance.isPaused) status = 'suspended';
    else if (!this.settings.autoManageEnabled) status = 'manual';
    else if (gfx.adaptiveStepLevel >= 4 || perfOutcome.pressureState === 'critical') status = 'degraded';
    else if (gfx.adaptiveStepLevel > 0 || perfOutcome.pressureState === 'over_budget') status = 'optimizing';

    const subsystems: SubsystemHealthReport = {
      graphics: this.isContextLost
        ? 'fault'
        : this.isSuspended
          ? 'suspended'
          : gfx.adaptiveStepLevel > 0
            ? 'adapting'
            : 'ok',
      world: gfx.adaptiveStepLevel >= 4 ? 'throttled' : 'ok',
      creature: creature.isResting ? 'resting' : creature.isSpeaking ? 'interacting' : 'ok',
      lighting: gfx.effectiveConfig.shadowsEnabled ? 'ok' : 'reduced',
      materials: resourceBudget.pressureLevel === 'high' ? 'low_mem' : 'ok',
      animation: gfx.adaptiveStepLevel >= 5 ? 'throttled' : 'ok',
      physics: 'ok',
      camera: 'ok',
      audio: this.audioStatus,
      memory: resourceBudget.pressureLevel === 'normal' ? 'ok' : 'pressure',
    };

    return {
      autoManageEnabled: this.settings.autoManageEnabled,
      status,
      visualProfile: this.settings.visualProfile,
      styleDirectives: directives,
      capabilities: gfx.capabilities,
      backend: gfx.backend,
      effectiveQuality: gfx.effectiveConfig,
      adaptiveStepLevel: gfx.adaptiveStepLevel,
      adaptiveReason: gfx.adaptiveReason,
      performance: perfOutcome.telemetry,
      rawMetrics: gfx.performance,
      memory: resourceBudget.memorySnapshot,
      memoryPressureLevel: resourceBudget.pressureLevel,
      world,
      creature,
      subsystems,
      decisions: [...this.decisions],
      alerts: [...this.alerts],
      canRollbackConfig: Boolean(this.rollbackPoint),
      lastDecisionAtIso: this.lastDecisionAtIso,
    };
  }

  public getCreatureMotionDirectives() {
    const step = neuralGraphicsCore.getSnapshot().adaptiveStepLevel;
    return this.creatureDirector.resolveMotionDirectives(step);
  }

  private captureRollbackPoint(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const gfx = neuralGraphicsCore.getSnapshot();
    this.rollbackPoint = {
      settings: { ...this.settings },
      world: { ...this.worldDirector.getBlueprint() },
      capturedAtMs: now,
      preChangeFps: gfx.performance.averageFps,
    };
  }

  private recordDecision(
    subsystem: DirectorDecisionEntry['subsystem'],
    action: string,
    reason: string,
    reversible: boolean
  ): void {
    const entry: DirectorDecisionEntry = {
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestampIso: new Date().toISOString(),
      subsystem,
      action,
      reason,
      reversible,
    };
    this.lastDecisionAtIso = entry.timestampIso;
    this.decisions = [entry, ...this.decisions].slice(0, 24);
  }

  private pushAlert(
    severity: DirectorAlert['severity'],
    code: string,
    message: string
  ): void {
    const existingRecent = this.alerts.find((a) => a.code === code);
    const next: DirectorAlert = {
      id: existingRecent?.id || `alt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      severity,
      code,
      message,
      timestampIso: new Date().toISOString(),
    };
    const filtered = this.alerts.filter((a) => a.code !== code);
    this.alerts = [next, ...filtered].slice(0, 10);
  }

  private notify(force: boolean): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - this.lastNotifyAtMs < 650) return;
    this.lastNotifyAtMs = now;
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}

export const autonomousGameDirector = new AutonomousGameDirectorController();
