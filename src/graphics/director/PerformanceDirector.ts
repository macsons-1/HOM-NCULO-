import type { PerformanceMetricsSnapshot } from '../FramePerformanceMonitor';
import type { GraphicsQualityConfig } from '../GraphicsProfileManager';
import type { PerformanceDirectorTelemetry, RendererFrameStats } from './DirectorState';

export interface PerformanceEvaluationOutcome {
  telemetry: PerformanceDirectorTelemetry;
  pressureState: 'under_budget' | 'nominal' | 'over_budget' | 'critical';
  consecutiveLowFrames: number;
  consecutiveHealthyFrames: number;
}

export class PerformanceDirector {
  private lastStats: RendererFrameStats = {
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    cpuRenderMs: 0,
  };
  private consecutiveLowFrames = 0;
  private consecutiveHealthyFrames = 0;
  private lastStepChangeAtMs = 0;

  public updateRendererStats(stats: Partial<RendererFrameStats>): void {
    this.lastStats = {
      drawCalls: typeof stats.drawCalls === 'number' ? Math.max(0, stats.drawCalls) : this.lastStats.drawCalls,
      triangles: typeof stats.triangles === 'number' ? Math.max(0, stats.triangles) : this.lastStats.triangles,
      geometries: typeof stats.geometries === 'number' ? Math.max(0, stats.geometries) : this.lastStats.geometries,
      textures: typeof stats.textures === 'number' ? Math.max(0, stats.textures) : this.lastStats.textures,
      cpuRenderMs: typeof stats.cpuRenderMs === 'number' ? Math.max(0, Number(stats.cpuRenderMs.toFixed(2))) : this.lastStats.cpuRenderMs,
    };
  }

  public markAdaptationApplied(nowMs: number): void {
    this.lastStepChangeAtMs = nowMs;
    this.consecutiveLowFrames = 0;
    this.consecutiveHealthyFrames = 0;
  }

  public getLastStepChangeAtMs(): number {
    return this.lastStepChangeAtMs;
  }

  public evaluate(
    metrics: PerformanceMetricsSnapshot,
    config: GraphicsQualityConfig,
    internalResolution: { width: number; height: number; pixelRatio: number }
  ): PerformanceEvaluationOutcome {
    const targetFps = config.targetFps;
    const fps = metrics.currentFps;
    const avgFps = metrics.averageFps;

    // Only infer thermal/throttling when real sustained frame drops occur — never fabricate temperature sensors.
    const temperatureSource: PerformanceDirectorTelemetry['temperatureSource'] =
      metrics.thermalPressure === 'normal' ? 'unavailable' : 'inferred_throttling';

    const targetFrameMs = 1000 / targetFps;
    const rawLoad =
      (metrics.averageFrameTimeMs / targetFrameMs) * 58 +
      (this.lastStats.drawCalls / 140) * 18 +
      (metrics.fpsVariance / Math.max(1, targetFps)) * 24;
    const renderLoadScore = Math.min(100, Math.max(5, Math.round(rawLoad)));

    let pressureState: PerformanceEvaluationOutcome['pressureState'] = 'nominal';
    if (metrics.isPaused || metrics.totalMeasuredFrames < 10) {
      pressureState = 'nominal';
    } else if (avgFps < targetFps * 0.62 || metrics.thermalPressure === 'throttled') {
      pressureState = 'critical';
      this.consecutiveLowFrames += 1;
      this.consecutiveHealthyFrames = 0;
    } else if (avgFps < targetFps * 0.82 || metrics.p95FrameTimeMs > targetFrameMs * 1.65) {
      pressureState = 'over_budget';
      this.consecutiveLowFrames += 1;
      this.consecutiveHealthyFrames = 0;
    } else if (avgFps >= targetFps * 0.95 && metrics.thermalPressure === 'normal' && renderLoadScore < 68) {
      pressureState = 'under_budget';
      this.consecutiveHealthyFrames += 1;
      this.consecutiveLowFrames = Math.max(0, this.consecutiveLowFrames - 1);
    } else {
      pressureState = 'nominal';
      this.consecutiveLowFrames = Math.max(0, this.consecutiveLowFrames - 1);
      this.consecutiveHealthyFrames = 0;
    }

    return {
      telemetry: {
        fps,
        averageFps: avgFps,
        frameTimeMs: metrics.averageFrameTimeMs,
        p95FrameTimeMs: metrics.p95FrameTimeMs,
        cpuFrameTimeMs: this.lastStats.cpuRenderMs,
        droppedFrames: metrics.droppedFrames,
        contextLossCount: metrics.contextLossCount,
        thermalPressure: metrics.thermalPressure,
        temperatureSource,
        renderLoadScore,
        drawCalls: this.lastStats.drawCalls,
        triangles: this.lastStats.triangles,
        internalWidth: internalResolution.width,
        internalHeight: internalResolution.height,
        pixelRatio: internalResolution.pixelRatio,
      },
      pressureState,
      consecutiveLowFrames: this.consecutiveLowFrames,
      consecutiveHealthyFrames: this.consecutiveHealthyFrames,
    };
  }
}
