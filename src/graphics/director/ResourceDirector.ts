import type { GraphicsCapabilitiesReport } from '../GraphicsCapabilityDetector';
import type { GraphicsMemoryManager, GraphicsMemorySnapshot } from '../GraphicsMemoryManager';

export interface ResourceBudgetReport {
  memorySnapshot: GraphicsMemorySnapshot;
  pressureLevel: 'normal' | 'elevated' | 'high';
  maxTrackedGeometries: number;
  maxTrackedTextures: number;
  shouldTrimOptionalResources: boolean;
  recommendedTextureCap: 256 | 512 | 1024;
  reason: string;
}

export class ResourceDirector {
  private readonly memoryManager: GraphicsMemoryManager;

  constructor(memoryManager: GraphicsMemoryManager) {
    this.memoryManager = memoryManager;
  }

  public evaluateBudget(caps: GraphicsCapabilitiesReport): ResourceBudgetReport {
    const snap = this.memoryManager.getSnapshot();
    const isLowOrMobile =
      caps.isSoftwareRenderer || caps.capabilityTier === 'low' || caps.isMobileViewport;

    const maxTrackedGeometries = isLowOrMobile ? 220 : 420;
    const maxTrackedTextures = isLowOrMobile ? 48 : 96;

    const heapRatio =
      snap.jsHeapUsedMb !== null && snap.jsHeapLimitMb && snap.jsHeapLimitMb > 0
        ? snap.jsHeapUsedMb / snap.jsHeapLimitMb
        : null;

    let pressureLevel: ResourceBudgetReport['pressureLevel'] = 'normal';
    let shouldTrimOptionalResources = false;
    let recommendedTextureCap: 256 | 512 | 1024 =
      caps.capabilityTier === 'low' || caps.isSoftwareRenderer
        ? 256
        : caps.capabilityTier === 'flagship' && !caps.isMobileViewport
          ? 1024
          : 512;
    let reason = 'Presupuesto de memoria GPU/JS dentro de límites seguros.';

    if (
      (heapRatio !== null && heapRatio > 0.78) ||
      snap.trackedTextures > maxTrackedTextures ||
      snap.trackedGeometries > maxTrackedGeometries
    ) {
      pressureLevel = 'high';
      shouldTrimOptionalResources = true;
      recommendedTextureCap = 256;
      reason = 'Presión de recursos elevada: reduciendo resolución de texturas y liberando elementos secundarios.';
    } else if (
      (heapRatio !== null && heapRatio > 0.62) ||
      snap.trackedTextures > maxTrackedTextures * 0.75 ||
      snap.trackedGeometries > maxTrackedGeometries * 0.75
    ) {
      pressureLevel = 'elevated';
      recommendedTextureCap = Math.min(recommendedTextureCap, 512) as 256 | 512;
      reason = 'Uso moderado de memoria gráfica: aplicando límites preventivos.';
    }

    return {
      memorySnapshot: snap,
      pressureLevel,
      maxTrackedGeometries,
      maxTrackedTextures,
      shouldTrimOptionalResources,
      recommendedTextureCap,
      reason,
    };
  }
}
