import * as THREE from 'three';
import {
  AdaptiveQualityEngine,
  type AdaptiveStepLevel,
} from './AdaptiveQualityEngine';
import {
  FramePerformanceMonitor,
  type PerformanceMetricsSnapshot,
} from './FramePerformanceMonitor';
import {
  detectGraphicsCapabilitiesAsync,
  detectGraphicsCapabilitiesSync,
  type GraphicsCapabilitiesReport,
} from './GraphicsCapabilityDetector';
import {
  GraphicsMemoryManager,
  type GraphicsMemorySnapshot,
} from './GraphicsMemoryManager';
import {
  assessProfileCompatibility,
  buildProfileConfig,
  loadGraphicsUserPreferences,
  saveGraphicsUserPreferences,
  type ArtisticStyleMode,
  type GraphicsProfileId,
  type GraphicsQualityConfig,
  type GraphicsUserPreferences,
  type ProfileCompatibilityAssessment,
  type ReconstructionMode,
  type ResolvedGraphicsProfileId,
} from './GraphicsProfileManager';

export type ActiveRenderBackend = 'webgl2' | 'webgl2-compatibility';

export interface HybridBackendDecision {
  activeBackend: ActiveRenderBackend;
  webgpuHardwareAvailable: boolean;
  webgpuCompatibleWithCurrentShaders: boolean;
  backendExplanation: string;
}

export interface NeuralGraphicsSnapshot {
  capabilities: GraphicsCapabilitiesReport;
  backend: HybridBackendDecision;
  preferences: GraphicsUserPreferences;
  assessment: ProfileCompatibilityAssessment;
  effectiveConfig: GraphicsQualityConfig;
  adaptiveStepLevel: AdaptiveStepLevel;
  adaptiveReason: string;
  performance: PerformanceMetricsSnapshot;
  memory: GraphicsMemorySnapshot;
  internalResolution: { width: number; height: number; pixelRatio: number };
}

export const SpatialReconstructionShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpen: { value: 0.2 },
    uStyleMode: { value: 0 }, // 0: cinematic_realism, 1: retro_ps1, 2: stylized_next_gen
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpen;
    uniform int uStyleMode;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 center = texture2D(tDiffuse, vUv).rgb;

      if (uStyleMode == 1) {
        // Retro 32-bit PS1 aesthetic: subtle 4x4 Bayer ordered dither + 15-bit color quantization
        vec2 px = floor(vUv * uResolution);
        int x4 = int(mod(px.x, 4.0));
        int y4 = int(mod(px.y, 4.0));
        float bayer = fract(sin(float(x4 + y4 * 4) * 12.9898) * 43758.5453) - 0.5;
        vec3 quantized = floor((center + bayer * 0.028) * 31.0 + 0.5) / 31.0;
        gl_FragColor = vec4(clamp(quantized, 0.0, 1.0), 1.0);
        return;
      }

      if (uSharpen > 0.005) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;

        float lC = dot(center, vec3(0.299, 0.587, 0.114));
        float lN = dot(n, vec3(0.299, 0.587, 0.114));
        float lS = dot(s, vec3(0.299, 0.587, 0.114));
        float lE = dot(e, vec3(0.299, 0.587, 0.114));
        float lW = dot(w, vec3(0.299, 0.587, 0.114));

        float contrast = max(max(lN, lS), max(lE, lW)) - min(min(lN, lS), min(lE, lW));
        float weight = clamp(uSharpen * (1.0 - contrast * 0.5), 0.0, 0.45);
        vec3 blur = (n + s + e + w) * 0.25;
        center = clamp(center + (center - blur) * weight * 1.85, 0.0, 1.0);
      }

      if (uStyleMode == 2) {
        // Stylized Next-Gen: micro-contrast punch and vibrant harmonic saturation
        float luma = dot(center, vec3(0.299, 0.587, 0.114));
        vec3 sat = mix(vec3(luma), center, 1.16);
        center = clamp(pow(sat, vec3(0.95)), 0.0, 1.0);
      }

      gl_FragColor = vec4(center, 1.0);
    }
  `,
};

export function resolveHybridBackendDecision(
  caps: GraphicsCapabilitiesReport,
  effectiveProfile: ResolvedGraphicsProfileId
): HybridBackendDecision {
  const webgpuHardwareAvailable = caps.webgpuApiPresent && caps.webgpuAdapterAvailable;
  // Current biological shaders (fullPbrSkin onBeforeCompile GLSL, worldBuilder ShaderMaterial GLSL,
  // and EffectComposer UnrealBloomPass) require WebGL 2 GLSL runtime until migrated to TSL/WGSL.
  const webgpuCompatibleWithCurrentShaders = false;

  if (!caps.webgl2Supported || caps.isSoftwareRenderer || effectiveProfile === 'compatibility') {
    return {
      activeBackend: 'webgl2-compatibility',
      webgpuHardwareAvailable,
      webgpuCompatibleWithCurrentShaders,
      backendExplanation: caps.isSoftwareRenderer
        ? 'Renderizador por software detectado: WebGL 2 en modo Compatibilidad para preservar fluidez.'
        : 'Perfil Compatibilidad activo sobre WebGL 2 optimizado.',
    };
  }

  return {
    activeBackend: 'webgl2',
    webgpuHardwareAvailable,
    webgpuCompatibleWithCurrentShaders,
    backendExplanation: webgpuHardwareAvailable
      ? 'Adaptador WebGPU detectado; WebGL 2 activo para mantener compatibilidad total con shaders PBR/GLSL y postprocesado.'
      : 'WebGL 2 activo como motor principal de renderizado PBR cinematográfico.',
  };
}

class NeuralGraphicsCoreController {
  private capabilities: GraphicsCapabilitiesReport;
  private preferences: GraphicsUserPreferences;
  private perfMonitor: FramePerformanceMonitor;
  private adaptiveEngine: AdaptiveQualityEngine;
  public readonly memoryManager: GraphicsMemoryManager;
  private baseConfig: GraphicsQualityConfig;
  private effectiveConfig: GraphicsQualityConfig;
  private internalResolution = { width: 1280, height: 720, pixelRatio: 1 };
  private listeners = new Set<(snap: NeuralGraphicsSnapshot) => void>();
  private lastNotifyMs = 0;

  constructor() {
    this.capabilities = detectGraphicsCapabilitiesSync();
    this.preferences = loadGraphicsUserPreferences();
    this.perfMonitor = new FramePerformanceMonitor(60);
    this.adaptiveEngine = new AdaptiveQualityEngine(2400);
    this.memoryManager = new GraphicsMemoryManager();

    const assessment = assessProfileCompatibility(
      this.preferences.selectedProfile,
      this.capabilities
    );
    this.baseConfig = buildProfileConfig(
      assessment.effective,
      this.capabilities,
      this.preferences.artisticStyle,
      this.preferences.reconstructionMode
    );
    this.effectiveConfig = { ...this.baseConfig };

    void detectGraphicsCapabilitiesAsync().then((asyncReport) => {
      this.capabilities = asyncReport;
      this.recomputeConfigs(false);
    });
  }

  public subscribe(listener: (snap: NeuralGraphicsSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setSelectedProfile(profileId: GraphicsProfileId): void {
    this.preferences = { ...this.preferences, selectedProfile: profileId };
    saveGraphicsUserPreferences(this.preferences);
    this.recomputeConfigs(true);
  }

  public setArtisticStyle(artisticStyle: ArtisticStyleMode): void {
    this.preferences = { ...this.preferences, artisticStyle };
    saveGraphicsUserPreferences(this.preferences);
    this.recomputeConfigs(false);
  }

  public setReconstructionMode(reconstructionMode: ReconstructionMode): void {
    this.preferences = { ...this.preferences, reconstructionMode };
    saveGraphicsUserPreferences(this.preferences);
    this.recomputeConfigs(false);
  }

  public applyRecommendedProfile(): void {
    this.preferences = { ...this.preferences, selectedProfile: 'auto' };
    saveGraphicsUserPreferences(this.preferences);
    this.recomputeConfigs(true);
  }

  public setPaused(paused: boolean): void {
    this.perfMonitor.setPaused(paused);
    this.notify(true);
  }

  public recordContextLoss(): void {
    this.perfMonitor.recordContextLoss();
    this.notify(true);
  }

  public recordFrameAndEvaluate(
    frameTimeMs: number,
    viewportWidth: number,
    viewportHeight: number
  ): { effectiveConfig: GraphicsQualityConfig; changed: boolean } {
    this.perfMonitor.recordFrame(frameTimeMs, this.effectiveConfig.targetFps);
    const autoAdapt = this.preferences.selectedProfile === 'auto';
    const decision = this.adaptiveEngine.evaluate(
      this.perfMonitor.getSnapshot(),
      this.baseConfig,
      autoAdapt
    );
    this.effectiveConfig = decision.effectiveConfig;
    this.updateInternalResolution(viewportWidth, viewportHeight);
    this.notify(decision.changed);
    return {
      effectiveConfig: this.effectiveConfig,
      changed: decision.changed,
    };
  }

  public updateInternalResolution(viewportWidth: number, viewportHeight: number): void {
    const nativeDpr =
      typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 3) : 1;
    const pixelRatio = Number(
      Math.min(nativeDpr, this.effectiveConfig.maxPixelRatio).toFixed(2)
    );
    const width = Math.max(160, Math.round(viewportWidth * this.effectiveConfig.resolutionScale));
    const height = Math.max(160, Math.round(viewportHeight * this.effectiveConfig.resolutionScale));
    this.internalResolution = { width, height, pixelRatio };
  }

  public getEffectiveConfig(): GraphicsQualityConfig {
    return this.effectiveConfig;
  }

  public getPreferences(): GraphicsUserPreferences {
    return this.preferences;
  }

  public getSnapshot(): NeuralGraphicsSnapshot {
    const assessment = assessProfileCompatibility(
      this.preferences.selectedProfile,
      this.capabilities
    );
    const backend = resolveHybridBackendDecision(
      this.capabilities,
      this.effectiveConfig.profileId
    );
    return {
      capabilities: this.capabilities,
      backend,
      preferences: this.preferences,
      assessment,
      effectiveConfig: this.effectiveConfig,
      adaptiveStepLevel: this.adaptiveEngine.getStepLevel(),
      adaptiveReason: this.adaptiveEngine.getLastReason(),
      performance: this.perfMonitor.getSnapshot(),
      memory: this.memoryManager.getSnapshot(),
      internalResolution: this.internalResolution,
    };
  }

  private recomputeConfigs(resetAdaptive: boolean): void {
    const assessment = assessProfileCompatibility(
      this.preferences.selectedProfile,
      this.capabilities
    );
    this.baseConfig = buildProfileConfig(
      assessment.effective,
      this.capabilities,
      this.preferences.artisticStyle,
      this.preferences.reconstructionMode
    );
    if (resetAdaptive) {
      this.effectiveConfig = this.adaptiveEngine.reset(this.baseConfig);
    } else {
      this.effectiveConfig = this.adaptiveEngine.applyStepToConfig(
        this.baseConfig,
        this.adaptiveEngine.getStepLevel()
      );
    }
    this.notify(true);
  }

  private notify(force = false): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - this.lastNotifyMs < 450) return;
    this.lastNotifyMs = now;
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}

export const neuralGraphicsCore = new NeuralGraphicsCoreController();
