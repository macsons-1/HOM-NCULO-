export type ThermalPressureState = 'normal' | 'elevated' | 'throttled';

export interface PerformanceMetricsSnapshot {
  currentFps: number;
  averageFps: number;
  averageFrameTimeMs: number;
  p95FrameTimeMs: number;
  fpsVariance: number;
  droppedFrames: number;
  contextLossCount: number;
  totalMeasuredFrames: number;
  thermalPressure: ThermalPressureState;
  isPaused: boolean;
}

export class FramePerformanceMonitor {
  private readonly windowSize: number;
  private frameTimesMs: number[] = [];
  private fpsSamples: number[] = [];
  private droppedFrames = 0;
  private contextLossCount = 0;
  private totalMeasuredFrames = 0;
  private sustainedLowWindowCount = 0;
  private isPaused = false;

  constructor(windowSize = 60) {
    this.windowSize = Math.max(12, windowSize);
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public recordContextLoss(): void {
    this.contextLossCount += 1;
  }

  public recordFrame(frameTimeMs: number, targetFps: 30 | 60 = 60): void {
    if (this.isPaused || !Number.isFinite(frameTimeMs) || frameTimeMs <= 0) {
      return;
    }

    // Clamp extreme tab-switch resume spikes (> 350ms) so metrics reflect actual rendering
    const clampedMs = Math.min(350, Math.max(1, frameTimeMs));
    this.totalMeasuredFrames += 1;
    this.frameTimesMs.push(clampedMs);
    if (this.frameTimesMs.length > this.windowSize) {
      this.frameTimesMs.shift();
    }

    const instantFps = Math.min(144, 1000 / clampedMs);
    this.fpsSamples.push(instantFps);
    if (this.fpsSamples.length > this.windowSize) {
      this.fpsSamples.shift();
    }

    const targetFrameMs = 1000 / targetFps;
    if (clampedMs > targetFrameMs * 1.45) {
      this.droppedFrames += 1;
    }

    if (this.frameTimesMs.length >= Math.min(20, this.windowSize)) {
      const avg = this.getAverageFps();
      if (avg < targetFps * 0.72) {
        this.sustainedLowWindowCount = Math.min(240, this.sustainedLowWindowCount + 1);
      } else if (avg > targetFps * 0.88) {
        this.sustainedLowWindowCount = Math.max(0, this.sustainedLowWindowCount - 2);
      }
    }
  }

  public getAverageFrameTimeMs(): number {
    if (this.frameTimesMs.length === 0) return 16.67;
    const sum = this.frameTimesMs.reduce((acc, v) => acc + v, 0);
    return Number((sum / this.frameTimesMs.length).toFixed(2));
  }

  public getAverageFps(): number {
    if (this.fpsSamples.length === 0) return 60;
    const sum = this.fpsSamples.reduce((acc, v) => acc + v, 0);
    return Number((sum / this.fpsSamples.length).toFixed(1));
  }

  public getCurrentFps(): number {
    if (this.fpsSamples.length === 0) return 60;
    return Number(this.fpsSamples[this.fpsSamples.length - 1].toFixed(1));
  }

  public getP95FrameTimeMs(): number {
    if (this.frameTimesMs.length === 0) return 16.67;
    const sorted = [...this.frameTimesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return Number(sorted[idx].toFixed(2));
  }

  public getFpsVariance(): number {
    if (this.fpsSamples.length < 2) return 0;
    const mean = this.getAverageFps();
    const sqDiff =
      this.fpsSamples.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) /
      this.fpsSamples.length;
    return Number(Math.sqrt(sqDiff).toFixed(2));
  }

  public getThermalPressure(): ThermalPressureState {
    if (this.sustainedLowWindowCount >= 90) return 'throttled';
    if (this.sustainedLowWindowCount >= 35) return 'elevated';
    return 'normal';
  }

  public getSnapshot(): PerformanceMetricsSnapshot {
    return {
      currentFps: this.getCurrentFps(),
      averageFps: this.getAverageFps(),
      averageFrameTimeMs: this.getAverageFrameTimeMs(),
      p95FrameTimeMs: this.getP95FrameTimeMs(),
      fpsVariance: this.getFpsVariance(),
      droppedFrames: this.droppedFrames,
      contextLossCount: this.contextLossCount,
      totalMeasuredFrames: this.totalMeasuredFrames,
      thermalPressure: this.getThermalPressure(),
      isPaused: this.isPaused,
    };
  }

  public reset(): void {
    this.frameTimesMs = [];
    this.fpsSamples = [];
    this.droppedFrames = 0;
    this.sustainedLowWindowCount = 0;
  }
}
