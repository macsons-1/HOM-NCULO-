export type CapabilityTier = 'low' | 'mid' | 'high' | 'flagship';

export interface GraphicsCapabilitiesReport {
  webgl1Supported: boolean;
  webgl2Supported: boolean;
  webgpuApiPresent: boolean;
  webgpuAdapterAvailable: boolean;
  webgpuAdapterInfo: string | null;
  threeWebGpuModuleAvailable: boolean;
  rendererLabel: string | null;
  vendorLabel: string | null;
  isSoftwareRenderer: boolean;
  isMobileViewport: boolean;
  screenWidth: number;
  screenHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
  maxTextureSize: number;
  maxRenderbufferSize: number;
  maxVertexUniformVectors: number;
  maxAnisotropy: number;
  probeDurationMs: number | null;
  capabilityTier: CapabilityTier;
  detectedAtIso: string;
}

export interface CapabilityProbeOverrides {
  webgl2Supported?: boolean;
  webgpuAdapterAvailable?: boolean;
  isSoftwareRenderer?: boolean;
  deviceMemoryGb?: number | null;
  hardwareConcurrency?: number | null;
  maxTextureSize?: number;
  devicePixelRatio?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  probeDurationMs?: number | null;
}

let cachedReport: GraphicsCapabilitiesReport | null = null;
let pendingReportPromise: Promise<GraphicsCapabilitiesReport> | null = null;

function runLightweightGlProbe(gl: WebGL2RenderingContext): number | null {
  try {
    const start = performance.now();
    gl.viewport(0, 0, 16, 16);
    gl.clearColor(0.03, 0.04, 0.07, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.finish();
    return Math.max(0.05, Number((performance.now() - start).toFixed(2)));
  } catch {
    return null;
  }
}

export function classifyCapabilityTier(input: {
  webgl2Supported: boolean;
  isSoftwareRenderer: boolean;
  maxTextureSize: number;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
  webgpuAdapterAvailable: boolean;
  probeDurationMs: number | null;
  isMobileViewport: boolean;
}): CapabilityTier {
  if (!input.webgl2Supported || input.isSoftwareRenderer) {
    return 'low';
  }

  let score = 0;
  if (input.maxTextureSize >= 8192) score += 3;
  else if (input.maxTextureSize >= 4096) score += 2;
  else score += 1;

  if (input.deviceMemoryGb !== null) {
    if (input.deviceMemoryGb >= 8) score += 3;
    else if (input.deviceMemoryGb >= 4) score += 2;
    else score += 0;
  } else {
    score += 1;
  }

  if (input.hardwareConcurrency !== null) {
    if (input.hardwareConcurrency >= 8) score += 2;
    else if (input.hardwareConcurrency >= 4) score += 1;
  } else {
    score += 1;
  }

  if (input.webgpuAdapterAvailable) score += 2;

  if (input.probeDurationMs !== null) {
    if (input.probeDurationMs <= 3.5) score += 2;
    else if (input.probeDurationMs <= 10) score += 1;
    else score -= 1;
  }

  if (input.isMobileViewport && score > 0) {
    score -= 1;
  }

  if (score >= 9) return 'flagship';
  if (score >= 6) return 'high';
  if (score >= 3) return 'mid';
  return 'low';
}

export function detectGraphicsCapabilitiesSync(
  overrides?: CapabilityProbeOverrides
): GraphicsCapabilitiesReport {
  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';
  const hasDocument = typeof document !== 'undefined';

  const screenWidth = hasWindow ? window.screen?.width || window.innerWidth || 1280 : 1280;
  const screenHeight = hasWindow ? window.screen?.height || window.innerHeight || 720 : 720;
  const viewportWidth =
    overrides?.viewportWidth ?? (hasWindow ? window.innerWidth || 1280 : 1280);
  const viewportHeight =
    overrides?.viewportHeight ?? (hasWindow ? window.innerHeight || 720 : 720);
  const devicePixelRatio =
    overrides?.devicePixelRatio ?? (hasWindow ? Math.min(window.devicePixelRatio || 1, 3) : 1);

  const isMobileViewport =
    (hasNavigator && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) ||
    viewportWidth < 768;

  const navRecord = hasNavigator ? (navigator as unknown as Record<string, unknown>) : {};
  const deviceMemoryGb =
    overrides?.deviceMemoryGb !== undefined
      ? overrides.deviceMemoryGb
      : typeof navRecord.deviceMemory === 'number' && Number.isFinite(navRecord.deviceMemory)
        ? navRecord.deviceMemory
        : null;

  const hardwareConcurrency =
    overrides?.hardwareConcurrency !== undefined
      ? overrides.hardwareConcurrency
      : hasNavigator && typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : null;

  const webgpuApiPresent = hasNavigator && 'gpu' in navigator && Boolean(navRecord.gpu);

  let webgl1Supported = false;
  let webgl2Supported = overrides?.webgl2Supported ?? false;
  let rendererLabel: string | null = null;
  let vendorLabel: string | null = null;
  let isSoftwareRenderer = overrides?.isSoftwareRenderer ?? false;
  let maxTextureSize = overrides?.maxTextureSize ?? 2048;
  let maxRenderbufferSize = 2048;
  let maxVertexUniformVectors = 256;
  let maxAnisotropy = 4;
  let probeDurationMs: number | null = overrides?.probeDurationMs ?? null;

  if (hasDocument && overrides?.webgl2Supported === undefined) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const gl2 = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance',
      });
      if (gl2) {
        webgl2Supported = true;
        webgl1Supported = true;
        const dbgExt = gl2.getExtension('WEBGL_debug_renderer_info');
        if (dbgExt) {
          const rawRenderer = gl2.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL);
          const rawVendor = gl2.getParameter(dbgExt.UNMASKED_VENDOR_WEBGL);
          rendererLabel = typeof rawRenderer === 'string' && rawRenderer.trim() ? rawRenderer : null;
          vendorLabel = typeof rawVendor === 'string' && rawVendor.trim() ? rawVendor : null;
        } else {
          const fallbackRenderer = gl2.getParameter(gl2.RENDERER);
          rendererLabel =
            typeof fallbackRenderer === 'string' && fallbackRenderer.trim()
              ? fallbackRenderer
              : null;
        }

        if (rendererLabel) {
          isSoftwareRenderer =
            overrides?.isSoftwareRenderer ??
            /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Subzero/i.test(rendererLabel);
        }

        maxTextureSize = Number(gl2.getParameter(gl2.MAX_TEXTURE_SIZE)) || 2048;
        maxRenderbufferSize = Number(gl2.getParameter(gl2.MAX_RENDERBUFFER_SIZE)) || 2048;
        maxVertexUniformVectors =
          Number(gl2.getParameter(gl2.MAX_VERTEX_UNIFORM_VECTORS)) || 256;

        const anisoExt = gl2.getExtension('EXT_texture_filter_anisotropic');
        if (anisoExt) {
          maxAnisotropy = Math.min(
            16,
            Math.max(1, Number(gl2.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 4)
          );
        }

        if (probeDurationMs === null) {
          probeDurationMs = runLightweightGlProbe(gl2);
        }

        gl2.getExtension('WEBGL_lose_context')?.loseContext();
      } else {
        const gl1 = canvas.getContext('webgl');
        webgl1Supported = Boolean(gl1);
        gl1?.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      webgl2Supported = overrides?.webgl2Supported ?? false;
    }
  }

  const webgpuAdapterAvailable = overrides?.webgpuAdapterAvailable ?? false;
  const capabilityTier = classifyCapabilityTier({
    webgl2Supported,
    isSoftwareRenderer,
    maxTextureSize,
    deviceMemoryGb,
    hardwareConcurrency,
    webgpuAdapterAvailable,
    probeDurationMs,
    isMobileViewport,
  });

  return {
    webgl1Supported,
    webgl2Supported,
    webgpuApiPresent,
    webgpuAdapterAvailable,
    webgpuAdapterInfo: null,
    threeWebGpuModuleAvailable: false,
    rendererLabel,
    vendorLabel,
    isSoftwareRenderer,
    isMobileViewport,
    screenWidth,
    screenHeight,
    viewportWidth,
    viewportHeight,
    devicePixelRatio,
    deviceMemoryGb,
    hardwareConcurrency,
    maxTextureSize,
    maxRenderbufferSize,
    maxVertexUniformVectors,
    maxAnisotropy,
    probeDurationMs,
    capabilityTier,
    detectedAtIso: new Date().toISOString(),
  };
}

export async function detectGraphicsCapabilitiesAsync(
  forceRefresh = false
): Promise<GraphicsCapabilitiesReport> {
  if (cachedReport && !forceRefresh) return cachedReport;
  if (pendingReportPromise && !forceRefresh) return pendingReportPromise;

  pendingReportPromise = (async () => {
    const base = detectGraphicsCapabilitiesSync();
    let webgpuAdapterAvailable = false;
    let webgpuAdapterInfo: string | null = null;
    let threeWebGpuModuleAvailable = false;

    if (base.webgpuApiPresent && typeof navigator !== 'undefined') {
      try {
        const gpu = (navigator as unknown as { gpu?: { requestAdapter?: (opts?: unknown) => Promise<unknown> } }).gpu;
        const adapter = (await gpu?.requestAdapter?.({ powerPreference: 'high-performance' })) as
          | {
              info?: { vendor?: string; architecture?: string; description?: string };
              requestAdapterInfo?: () => Promise<{ vendor?: string; architecture?: string; description?: string }>;
            }
          | null
          | undefined;

        if (adapter) {
          webgpuAdapterAvailable = true;
          const info = adapter.info ?? (await adapter.requestAdapterInfo?.().catch(() => null));
          if (info) {
            const parts = [info.vendor, info.architecture, info.description].filter(Boolean);
            webgpuAdapterInfo = parts.length > 0 ? parts.join(' · ') : 'Adaptador WebGPU disponible';
          } else {
            webgpuAdapterInfo = 'Adaptador WebGPU disponible';
          }
        }
      } catch {
        webgpuAdapterAvailable = false;
      }
    }

    try {
      const webgpuMod = await import('three/webgpu');
      threeWebGpuModuleAvailable = typeof webgpuMod?.WebGPURenderer === 'function';
    } catch {
      threeWebGpuModuleAvailable = false;
    }

    const updated: GraphicsCapabilitiesReport = {
      ...base,
      webgpuAdapterAvailable,
      webgpuAdapterInfo,
      threeWebGpuModuleAvailable,
      capabilityTier: classifyCapabilityTier({
        webgl2Supported: base.webgl2Supported,
        isSoftwareRenderer: base.isSoftwareRenderer,
        maxTextureSize: base.maxTextureSize,
        deviceMemoryGb: base.deviceMemoryGb,
        hardwareConcurrency: base.hardwareConcurrency,
        webgpuAdapterAvailable,
        probeDurationMs: base.probeDurationMs,
        isMobileViewport: base.isMobileViewport,
      }),
      detectedAtIso: new Date().toISOString(),
    };

    cachedReport = updated;
    pendingReportPromise = null;
    return updated;
  })();

  return pendingReportPromise;
}

export function resetCapabilitiesCacheForTest(): void {
  cachedReport = null;
  pendingReportPromise = null;
}
