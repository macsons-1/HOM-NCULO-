import type { PerformanceMetricsSnapshot } from './FramePerformanceMonitor';
import type { GraphicsQualityConfig } from './GraphicsProfileManager';

export type AdaptiveStepLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface AdaptiveDecision {
  stepLevel: AdaptiveStepLevel;
  changed: boolean;
  reason: string;
  effectiveConfig: GraphicsQualityConfig;
}

export class AdaptiveQualityEngine {
  private stepLevel: AdaptiveStepLevel = 0;
  private lowPerfStreak = 0;
  private highPerfStreak = 0;
  private lastTransitionAtMs = 0;
  private readonly minCooldownMs: number;
  private lastReason = 'Calidad nominal estable';

  constructor(minCooldownMs = 2400) {
    this.minCooldownMs = minCooldownMs;
  }

  public getStepLevel(): AdaptiveStepLevel {
    return this.stepLevel;
  }

  public getLastReason(): string {
    return this.lastReason;
  }

  public reset(baseConfig: GraphicsQualityConfig): GraphicsQualityConfig {
    this.stepLevel = 0;
    this.lowPerfStreak = 0;
    this.highPerfStreak = 0;
    this.lastTransitionAtMs = 0;
    this.lastReason = 'Calidad nominal estable';
    return { ...baseConfig };
  }

  public evaluate(
    metrics: PerformanceMetricsSnapshot,
    baseConfig: GraphicsQualityConfig,
    autoAdaptEnabled: boolean,
    nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
  ): AdaptiveDecision {
    if (!autoAdaptEnabled || metrics.isPaused || metrics.totalMeasuredFrames < 18) {
      return {
        stepLevel: this.stepLevel,
        changed: false,
        reason: this.lastReason,
        effectiveConfig: this.applyStepToConfig(baseConfig, this.stepLevel),
      };
    }

    const targetFps = baseConfig.targetFps;
    const stepDownThreshold = targetFps * 0.8;
    const stepUpThreshold = targetFps * 0.96;
    const highVariance = metrics.fpsVariance > targetFps * 0.28;

    if (metrics.averageFps < stepDownThreshold || (highVariance && metrics.averageFps < targetFps * 0.88)) {
      this.lowPerfStreak += 1;
      this.highPerfStreak = 0;
    } else if (metrics.averageFps >= stepUpThreshold && metrics.thermalPressure === 'normal') {
      this.highPerfStreak += 1;
      this.lowPerfStreak = Math.max(0, this.lowPerfStreak - 1);
    } else {
      this.lowPerfStreak = Math.max(0, this.lowPerfStreak - 1);
      this.highPerfStreak = 0;
    }

    const cooldownElapsed = nowMs - this.lastTransitionAtMs >= this.minCooldownMs;
    let changed = false;

    if (cooldownElapsed && this.lowPerfStreak >= 3 && this.stepLevel < 5) {
      this.stepLevel = (this.stepLevel + 1) as AdaptiveStepLevel;
      this.lowPerfStreak = 0;
      this.highPerfStreak = 0;
      this.lastTransitionAtMs = nowMs;
      changed = true;
      this.lastReason = this.describeStep(this.stepLevel, 'down', metrics.averageFps);
    } else if (
      cooldownElapsed &&
      nowMs - this.lastTransitionAtMs >= this.minCooldownMs * 2 &&
      this.highPerfStreak >= 8 &&
      this.stepLevel > 0
    ) {
      this.stepLevel = (this.stepLevel - 1) as AdaptiveStepLevel;
      this.highPerfStreak = 0;
      this.lowPerfStreak = 0;
      this.lastTransitionAtMs = nowMs;
      changed = true;
      this.lastReason = this.describeStep(this.stepLevel, 'up', metrics.averageFps);
    }

    return {
      stepLevel: this.stepLevel,
      changed,
      reason: this.lastReason,
      effectiveConfig: this.applyStepToConfig(baseConfig, this.stepLevel),
    };
  }

  public applyStepToConfig(
    base: GraphicsQualityConfig,
    step: AdaptiveStepLevel
  ): GraphicsQualityConfig {
    if (step === 0) return { ...base };

    const cfg: GraphicsQualityConfig = { ...base };

    // Step 1: Trim secondary lighting/bloom overhead while preserving creature & shadows
    if (step >= 1) {
      cfg.softboxesEnabled = false;
      cfg.bloomStrength = Number((cfg.bloomStrength * 0.65).toFixed(2));
      cfg.volumetricsEnabled = false;
    }

    // Step 2: Internal resolution & pixelRatio scale down (spatial reconstruct keeps crisp edges)
    if (step >= 2) {
      cfg.resolutionScale = Number(Math.max(0.68, cfg.resolutionScale * 0.85).toFixed(2));
      cfg.maxPixelRatio = Math.min(cfg.maxPixelRatio, 1.35);
      cfg.bloomEnabled = false;
      cfg.bloomStrength = 0;
    }

    // Step 3: Particle density & environment geometry density reduction (main creature untouched)
    if (step >= 3) {
      cfg.particleDensity = Number(Math.max(0.25, cfg.particleDensity * 0.55).toFixed(2));
      cfg.envDetailLevel = cfg.envDetailLevel === 'ultra' ? 'medium' : 'low';
    }

    // Step 4: Shadow map downscale / disable
    if (step >= 4) {
      cfg.shadowMapSize = 512;
      cfg.shadowsEnabled = false;
      cfg.resolutionScale = Number(Math.max(0.62, cfg.resolutionScale * 0.9).toFixed(2));
      cfg.maxPixelRatio = Math.min(cfg.maxPixelRatio, 1.1);
    }

    // Step 5: Maximum protection mode (preserves creature visibility & animation cleanly)
    if (step >= 5) {
      cfg.postProcessingEnabled = false;
      cfg.vignetteEnabled = false;
      cfg.antialias = false;
      cfg.particleDensity = 0.25;
      cfg.envDetailLevel = 'low';
      cfg.maxPixelRatio = 1.0;
      cfg.resolutionScale = 0.62;
    }

    return cfg;
  }

  private describeStep(
    step: AdaptiveStepLevel,
    dir: 'up' | 'down',
    fps: number
  ): string {
    if (dir === 'up') {
      return step === 0
        ? `Margen fluido (${fps.toFixed(0)} FPS): calidad restaurada al nivel objetivo.`
        : `Margen estable (${fps.toFixed(0)} FPS): nivel adaptativo recuperado a N${step}.`;
    }
    switch (step) {
      case 1:
        return `Ajuste N1 (${fps.toFixed(0)} FPS): atenuados efectos volumétricos y softboxes secundarios.`;
      case 2:
        return `Ajuste N2 (${fps.toFixed(0)} FPS): resolución interna escalada y bloom reducido.`;
      case 3:
        return `Ajuste N3 (${fps.toFixed(0)} FPS): densidad ambiental reducida protegiendo a la criatura.`;
      case 4:
        return `Ajuste N4 (${fps.toFixed(0)} FPS): sombras dinámicas desactivadas para sostener fluidez.`;
      case 5:
        return `Ajuste N5 (${fps.toFixed(0)} FPS): modo térmico protector activo manteniendo al Homúnculo.`;
      default:
        return 'Calidad nominal estable';
    }
  }
}
