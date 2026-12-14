import type {
  CapabilityTier,
  GraphicsCapabilitiesReport,
} from './GraphicsCapabilityDetector';

export type GraphicsProfileId =
  | 'auto'
  | 'compatibility'
  | 'enhanced'
  | 'ultra'
  | 'cinematic'
  | 'neural_max';

export type ResolvedGraphicsProfileId = Exclude<GraphicsProfileId, 'auto'>;

export type ArtisticStyleMode =
  | 'cinematic_realism'
  | 'retro_ps1'
  | 'stylized_next_gen';

export type ReconstructionMode = 'none' | 'dynamic_resolution' | 'spatial_sharpen';

export interface GraphicsQualityConfig {
  profileId: ResolvedGraphicsProfileId;
  label: string;
  targetFps: 30 | 60;
  resolutionScale: number;
  maxPixelRatio: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: 256 | 512 | 1024 | 2048;
  postProcessingEnabled: boolean;
  bloomEnabled: boolean;
  bloomStrength: number;
  vignetteEnabled: boolean;
  softboxesEnabled: boolean;
  particleDensity: number;
  textureSize: 256 | 512 | 1024;
  envDetailLevel: 'low' | 'medium' | 'high' | 'ultra';
  volumetricsEnabled: boolean;
  maxAnisotropy: number;
  reconstructionMode: ReconstructionMode;
  sharpenAmount: number;
}

export interface GraphicsUserPreferences {
  selectedProfile: GraphicsProfileId;
  artisticStyle: ArtisticStyleMode;
  reconstructionMode: ReconstructionMode;
}

export interface ProfileCompatibilityAssessment {
  requested: GraphicsProfileId;
  recommended: ResolvedGraphicsProfileId;
  effective: ResolvedGraphicsProfileId;
  exceedsCapability: boolean;
  warningMessage: string | null;
}

const PREFS_STORAGE_KEY = 'homunculus_neural_graphics_prefs_v1';

const PROFILE_ORDER: ResolvedGraphicsProfileId[] = [
  'compatibility',
  'enhanced',
  'ultra',
  'cinematic',
  'neural_max',
];

export const GRAPHICS_PROFILE_LABELS: Record<GraphicsProfileId, string> = {
  auto: 'AUTO (Adaptativo)',
  compatibility: 'COMPATIBILIDAD',
  enhanced: 'MEJORADO',
  ultra: 'ULTRA',
  cinematic: 'CINEMATOGRÁFICO',
  neural_max: 'NEURAL MAX',
};

export const ARTISTIC_STYLE_LABELS: Record<ArtisticStyleMode, string> = {
  cinematic_realism: 'Realismo Cinematográfico',
  retro_ps1: 'Retro 32-bit (PS1)',
  stylized_next_gen: 'Estilizado Next-Gen',
};

export const PROFILE_CONFIGS: Record<ResolvedGraphicsProfileId, GraphicsQualityConfig> = {
  compatibility: {
    profileId: 'compatibility',
    label: 'COMPATIBILIDAD',
    targetFps: 30,
    resolutionScale: 0.72,
    maxPixelRatio: 1.0,
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 256,
    postProcessingEnabled: false,
    bloomEnabled: false,
    bloomStrength: 0,
    vignetteEnabled: false,
    softboxesEnabled: false,
    particleDensity: 0.35,
    textureSize: 256,
    envDetailLevel: 'low',
    volumetricsEnabled: false,
    maxAnisotropy: 1,
    reconstructionMode: 'dynamic_resolution',
    sharpenAmount: 0,
  },
  enhanced: {
    profileId: 'enhanced',
    label: 'MEJORADO',
    targetFps: 60,
    resolutionScale: 0.88,
    maxPixelRatio: 1.35,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 512,
    postProcessingEnabled: true,
    bloomEnabled: true,
    bloomStrength: 0.24,
    vignetteEnabled: true,
    softboxesEnabled: false,
    particleDensity: 0.65,
    textureSize: 512,
    envDetailLevel: 'medium',
    volumetricsEnabled: true,
    maxAnisotropy: 2,
    reconstructionMode: 'dynamic_resolution',
    sharpenAmount: 0.12,
  },
  ultra: {
    profileId: 'ultra',
    label: 'ULTRA',
    targetFps: 60,
    resolutionScale: 1.0,
    maxPixelRatio: 1.65,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    postProcessingEnabled: true,
    bloomEnabled: true,
    bloomStrength: 0.34,
    vignetteEnabled: true,
    softboxesEnabled: true,
    particleDensity: 1.0,
    textureSize: 512,
    envDetailLevel: 'high',
    volumetricsEnabled: true,
    maxAnisotropy: 4,
    reconstructionMode: 'spatial_sharpen',
    sharpenAmount: 0.18,
  },
  cinematic: {
    profileId: 'cinematic',
    label: 'CINEMATOGRÁFICO',
    targetFps: 60,
    resolutionScale: 1.0,
    maxPixelRatio: 1.85,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    postProcessingEnabled: true,
    bloomEnabled: true,
    bloomStrength: 0.4,
    vignetteEnabled: true,
    softboxesEnabled: true,
    particleDensity: 1.15,
    textureSize: 1024,
    envDetailLevel: 'ultra',
    volumetricsEnabled: true,
    maxAnisotropy: 6,
    reconstructionMode: 'spatial_sharpen',
    sharpenAmount: 0.22,
  },
  neural_max: {
    profileId: 'neural_max',
    label: 'NEURAL MAX',
    targetFps: 60,
    resolutionScale: 1.0,
    maxPixelRatio: 2.0,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    postProcessingEnabled: true,
    bloomEnabled: true,
    bloomStrength: 0.42,
    vignetteEnabled: true,
    softboxesEnabled: true,
    particleDensity: 1.25,
    textureSize: 1024,
    envDetailLevel: 'ultra',
    volumetricsEnabled: true,
    maxAnisotropy: 8,
    reconstructionMode: 'spatial_sharpen',
    sharpenAmount: 0.28,
  },
};

export function recommendProfileForCapabilities(
  caps: Pick<
    GraphicsCapabilitiesReport,
    'capabilityTier' | 'isSoftwareRenderer' | 'isMobileViewport' | 'webgl2Supported'
  >
): ResolvedGraphicsProfileId {
  if (!caps.webgl2Supported || caps.isSoftwareRenderer) {
    return 'compatibility';
  }
  const tierMap: Record<CapabilityTier, ResolvedGraphicsProfileId> = {
    low: 'compatibility',
    mid: 'enhanced',
    high: caps.isMobileViewport ? 'enhanced' : 'ultra',
    flagship: caps.isMobileViewport ? 'ultra' : 'cinematic',
  };
  return tierMap[caps.capabilityTier];
}

export function getMaxSupportedProfile(
  caps: Pick<
    GraphicsCapabilitiesReport,
    'capabilityTier' | 'isSoftwareRenderer' | 'webgl2Supported'
  >
): ResolvedGraphicsProfileId {
  if (!caps.webgl2Supported || caps.isSoftwareRenderer) {
    return 'compatibility';
  }
  switch (caps.capabilityTier) {
    case 'low':
      return 'enhanced';
    case 'mid':
      return 'ultra';
    case 'high':
      return 'cinematic';
    case 'flagship':
      return 'neural_max';
  }
}

export function assessProfileCompatibility(
  requested: GraphicsProfileId,
  caps: GraphicsCapabilitiesReport
): ProfileCompatibilityAssessment {
  const recommended = recommendProfileForCapabilities(caps);
  const ceiling = getMaxSupportedProfile(caps);

  if (requested === 'auto') {
    return {
      requested,
      recommended,
      effective: recommended,
      exceedsCapability: false,
      warningMessage: null,
    };
  }

  const reqIdx = PROFILE_ORDER.indexOf(requested);
  const ceilIdx = PROFILE_ORDER.indexOf(ceiling);
  const exceedsCapability = reqIdx > ceilIdx;

  const warningMessage = exceedsCapability
    ? `El perfil ${GRAPHICS_PROFILE_LABELS[requested]} supera la capacidad detectada (${caps.capabilityTier.toUpperCase()}). Se recomienda ${GRAPHICS_PROFILE_LABELS[recommended]} para evitar caídas térmicas o pérdida de fluidez.`
    : null;

  return {
    requested,
    recommended,
    effective: requested,
    exceedsCapability,
    warningMessage,
  };
}

export function buildProfileConfig(
  profileId: ResolvedGraphicsProfileId,
  caps: GraphicsCapabilitiesReport,
  artisticStyle: ArtisticStyleMode,
  reconstructionOverride?: ReconstructionMode
): GraphicsQualityConfig {
  const base = { ...PROFILE_CONFIGS[profileId] };

  // Clamp hardware capabilities safely
  base.maxAnisotropy = Math.min(base.maxAnisotropy, caps.maxAnisotropy || 4);
  if (caps.maxTextureSize < 4096 && base.shadowMapSize > 1024) {
    base.shadowMapSize = 1024;
  }
  if (caps.isSoftwareRenderer || !caps.webgl2Supported) {
    base.shadowsEnabled = false;
    base.postProcessingEnabled = false;
    base.bloomEnabled = false;
    base.softboxesEnabled = false;
    base.resolutionScale = Math.min(base.resolutionScale, 0.78);
    base.maxPixelRatio = 1.0;
    base.targetFps = 30;
  }

  if (reconstructionOverride) {
    base.reconstructionMode = reconstructionOverride;
  }

  if (artisticStyle === 'retro_ps1') {
    base.resolutionScale = Math.min(base.resolutionScale, 0.46);
    base.maxPixelRatio = 1.0;
    base.antialias = false;
    base.textureSize = 256;
    base.bloomEnabled = false;
    base.bloomStrength = 0;
    base.sharpenAmount = 0;
    base.maxAnisotropy = 1;
  } else if (artisticStyle === 'stylized_next_gen') {
    base.bloomStrength = Number((base.bloomStrength * 1.18).toFixed(2));
  }

  return base;
}

export function loadGraphicsUserPreferences(): GraphicsUserPreferences {
  const defaults: GraphicsUserPreferences = {
    selectedProfile: 'auto',
    artisticStyle: 'cinematic_realism',
    reconstructionMode: 'spatial_sharpen',
  };
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GraphicsUserPreferences>;
    const validProfiles: GraphicsProfileId[] = ['auto', ...PROFILE_ORDER];
    const validStyles: ArtisticStyleMode[] = [
      'cinematic_realism',
      'retro_ps1',
      'stylized_next_gen',
    ];
    const validRec: ReconstructionMode[] = ['none', 'dynamic_resolution', 'spatial_sharpen'];

    return {
      selectedProfile: validProfiles.includes(parsed.selectedProfile as GraphicsProfileId)
        ? (parsed.selectedProfile as GraphicsProfileId)
        : defaults.selectedProfile,
      artisticStyle: validStyles.includes(parsed.artisticStyle as ArtisticStyleMode)
        ? (parsed.artisticStyle as ArtisticStyleMode)
        : defaults.artisticStyle,
      reconstructionMode: validRec.includes(parsed.reconstructionMode as ReconstructionMode)
        ? (parsed.reconstructionMode as ReconstructionMode)
        : defaults.reconstructionMode,
    };
  } catch {
    return defaults;
  }
}

export function saveGraphicsUserPreferences(prefs: GraphicsUserPreferences): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota restrictions
  }
}
