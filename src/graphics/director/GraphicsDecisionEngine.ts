import type { DirectorDecisionEntry, WorldSeedBlueprint } from './DirectorState';
import type { PerformanceEvaluationOutcome } from './PerformanceDirector';
import type { ResourceBudgetReport } from './ResourceDirector';

export type DirectorActionType =
  | 'noop'
  | 'scale_down_quality'
  | 'scale_up_quality'
  | 'trim_resources_and_textures'
  | 'enrich_world_composition'
  | 'rotate_world_variation'
  | 'revert_faulty_change';

export interface DirectorDecisionProposal {
  type: DirectorActionType;
  subsystem: DirectorDecisionEntry['subsystem'];
  reason: string;
  reversible: boolean;
}

export class GraphicsDecisionEngine {
  private lastWorldMutationAtMs = 0;
  private lastQualityChangeAtMs = 0;
  private consecutiveMutationsInWindow = 0;
  private windowStartAtMs = 0;

  // Circuit breaker: max 6 automated interventions per 20-second window to prevent infinite loops
  private readonly maxActionsPerWindow = 6;
  private readonly windowDurationMs = 20_000;
  private readonly worldEnrichCooldownMs = 14_000;
  private readonly qualityCooldownMs = 3_000;

  public evaluate(input: {
    autoManageEnabled: boolean;
    isSuspended: boolean;
    perfOutcome: PerformanceEvaluationOutcome;
    resourceBudget: ResourceBudgetReport;
    worldBlueprint: WorldSeedBlueprint;
    maxPropsCap: number;
    currentStepLevel: number;
    canRollbackConfig: boolean;
    lastConfigChangedAtMs: number;
    preChangeFps: number | null;
    nowMs: number;
  }): DirectorDecisionProposal {
    const {
      autoManageEnabled,
      isSuspended,
      perfOutcome,
      resourceBudget,
      worldBlueprint,
      maxPropsCap,
      currentStepLevel,
      canRollbackConfig,
      lastConfigChangedAtMs,
      preChangeFps,
      nowMs,
    } = input;

    if (!autoManageEnabled || isSuspended) {
      return {
        type: 'noop',
        subsystem: 'lifecycle',
        reason: isSuspended ? 'Motor suspendido en segundo plano' : 'Gestión automática desactivada',
        reversible: false,
      };
    }

    // Circuit breaker check against rapid cyclical changes / infinite loops
    if (nowMs - this.windowStartAtMs > this.windowDurationMs) {
      this.windowStartAtMs = nowMs;
      this.consecutiveMutationsInWindow = 0;
    }
    if (this.consecutiveMutationsInWindow >= this.maxActionsPerWindow) {
      return {
        type: 'noop',
        subsystem: 'performance',
        reason: 'Protección anti-bucles activa esperando estabilización del subsistema',
        reversible: false,
      };
    }

    // 1. Rollback faulty configuration if a manual/style change tanked FPS immediately within 8s
    if (
      canRollbackConfig &&
      preChangeFps !== null &&
      nowMs - lastConfigChangedAtMs < 8000 &&
      nowMs - lastConfigChangedAtMs > 2200 &&
      perfOutcome.telemetry.averageFps < preChangeFps * 0.58 &&
      perfOutcome.telemetry.averageFps < 22
    ) {
      this.recordAction(nowMs);
      return {
        type: 'revert_faulty_change',
        subsystem: 'graphics',
        reason: `FPS cayó a ${perfOutcome.telemetry.averageFps.toFixed(1)} tras el cambio: revirtiendo configuración previa.`,
        reversible: false,
      };
    }

    // 2. Memory / texture pressure protection
    if (
      resourceBudget.shouldTrimOptionalResources &&
      nowMs - this.lastQualityChangeAtMs >= this.qualityCooldownMs
    ) {
      this.lastQualityChangeAtMs = nowMs;
      this.recordAction(nowMs);
      return {
        type: 'trim_resources_and_textures',
        subsystem: 'resource',
        reason: resourceBudget.reason,
        reversible: true,
      };
    }

    // 3. Adaptive quality downscaling with hysteresis
    if (
      (perfOutcome.pressureState === 'critical' ||
        (perfOutcome.pressureState === 'over_budget' && perfOutcome.consecutiveLowFrames >= 3)) &&
      currentStepLevel < 5 &&
      nowMs - this.lastQualityChangeAtMs >= this.qualityCooldownMs
    ) {
      this.lastQualityChangeAtMs = nowMs;
      this.recordAction(nowMs);
      return {
        type: 'scale_down_quality',
        subsystem: 'performance',
        reason: `Rendimiento bajo (${perfOutcome.telemetry.averageFps.toFixed(1)} FPS): reduciendo efectos secundarios preservando a la criatura.`,
        reversible: true,
      };
    }

    // 4. Adaptive quality recovery when GPU headroom is confirmed
    if (
      perfOutcome.pressureState === 'under_budget' &&
      perfOutcome.consecutiveHealthyFrames >= 6 &&
      currentStepLevel > 0 &&
      resourceBudget.pressureLevel === 'normal' &&
      nowMs - this.lastQualityChangeAtMs >= this.qualityCooldownMs * 2
    ) {
      this.lastQualityChangeAtMs = nowMs;
      this.recordAction(nowMs);
      return {
        type: 'scale_up_quality',
        subsystem: 'graphics',
        reason: `Margen GPU disponible (${perfOutcome.telemetry.averageFps.toFixed(1)} FPS): elevando fidelidad visual.`,
        reversible: true,
      };
    }

    // 5. Enrich 3D world composition if sparse and GPU/memory headroom is healthy
    const totalProps =
      worldBlueprint.floraCount +
      worldBlueprint.rockCount +
      worldBlueprint.crystalCount +
      worldBlueprint.ruinCount;
    if (
      totalProps < Math.floor(maxPropsCap * 0.72) &&
      perfOutcome.pressureState !== 'critical' &&
      perfOutcome.pressureState !== 'over_budget' &&
      resourceBudget.pressureLevel === 'normal' &&
      nowMs - this.lastWorldMutationAtMs >= this.worldEnrichCooldownMs
    ) {
      this.lastWorldMutationAtMs = nowMs;
      this.recordAction(nowMs);
      return {
        type: 'enrich_world_composition',
        subsystem: 'world',
        reason: `Escenario ligero (${totalProps}/${maxPropsCap} elementos): enriqueciendo flora, rocas y cristales.`,
        reversible: true,
      };
    }

    return {
      type: 'noop',
      subsystem: 'graphics',
      reason: 'Subsistemas en equilibrio operativo',
      reversible: false,
    };
  }

  private recordAction(nowMs: number): void {
    if (this.windowStartAtMs === 0) {
      this.windowStartAtMs = nowMs;
    }
    this.consecutiveMutationsInWindow += 1;
  }
}
