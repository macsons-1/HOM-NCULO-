import type { ArtisticStyleMode, GraphicsProfileId, GraphicsQualityConfig } from '../GraphicsProfileManager';
import type { GraphicsCapabilitiesReport } from '../GraphicsCapabilityDetector';
import type { PerformanceMetricsSnapshot, ThermalPressureState } from '../FramePerformanceMonitor';
import type { GraphicsMemorySnapshot } from '../GraphicsMemoryManager';
import type { HybridBackendDecision } from '../NeuralGraphicsCore';
import type { EvolutionStage } from '../../types/homunculus';

export type DirectorVisualProfile =
  | 'retro_ps1'
  | 'realistic_evolution'
  | 'cinematic_max';

export type DirectorEngineStatus =
  | 'running'
  | 'optimizing'
  | 'degraded'
  | 'suspended'
  | 'context_lost'
  | 'manual';

export type WorldBiomeKind =
  | 'abyssal_sanctuary'
  | 'obsidian_archipelago'
  | 'bioluminescent_grove'
  | 'basalt_caldera';

export type WorldWeatherKind =
  | 'clear_aurora'
  | 'spore_mist'
  | 'ionized_rain'
  | 'solar_calm';

export interface ProceduralPlacementItem {
  id: string;
  kind: 'flora' | 'rock' | 'crystal' | 'ruin' | 'interactive_node';
  x: number;
  z: number;
  scale: number;
  rotationY: number;
  tintMix: number;
}

export interface WorldSeedBlueprint {
  seed: number;
  revision: number;
  biome: WorldBiomeKind;
  weather: WorldWeatherKind;
  dayCyclePhase: number; // 0..1 continuous atmospheric light cycle
  terrainRadius: number;
  terrainAmplitude: number;
  terrainFrequency: number;
  floraCount: number;
  rockCount: number;
  crystalCount: number;
  ruinCount: number;
  interactiveCount: number;
  primaryTintHex: string;
  secondaryTintHex: string;
  fogDensity: number;
  interactiveSpots: ProceduralPlacementItem[];
  lastMutatedIso: string;
}

export interface DirectorStyleDirectives {
  profile: DirectorVisualProfile;
  artisticStyle: ArtisticStyleMode;
  recommendedBaseProfile: GraphicsProfileId;
  fogDensityMultiplier: number;
  bloomScale: number;
  toneMappingExposure: number;
  keyLightIntensity: number;
  hemiLightIntensity: number;
  rimLightIntensity: number;
  shadowMapCap: 256 | 512 | 1024 | 2048;
  lodDistanceBias: number; // < 1 pushes aggressive LOD earlier, > 1 keeps full detail longer
  worldDetailCap: 'low' | 'medium' | 'high' | 'ultra';
  maxInstancedProps: number;
  maxParticleCount: number;
  maxTextureResolution: 256 | 512 | 1024;
}

export interface DirectorDecisionEntry {
  id: string;
  timestampIso: string;
  subsystem: 'graphics' | 'world' | 'creature' | 'performance' | 'resource' | 'lifecycle';
  action: string;
  reason: string;
  reversible: boolean;
}

export interface DirectorAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  code: string;
  message: string;
  timestampIso: string;
}

export interface CreatureTelemetrySummary {
  name: string;
  stage: EvolutionStage;
  bioFormName: string | null;
  level: number;
  biomass: number;
  actionLabel: string;
  energyPct: number;
  isResting: boolean;
  isSpeaking: boolean;
  traitsSignature: string;
  identityPreserved: boolean;
}

export interface SubsystemHealthReport {
  graphics: 'ok' | 'adapting' | 'suspended' | 'fault';
  world: 'ok' | 'generating' | 'throttled';
  creature: 'ok' | 'resting' | 'interacting';
  lighting: 'ok' | 'reduced';
  materials: 'ok' | 'low_mem';
  animation: 'ok' | 'throttled';
  physics: 'ok';
  camera: 'ok';
  audio: 'active' | 'muted' | 'unavailable';
  memory: 'ok' | 'pressure';
}

export interface RendererFrameStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  cpuRenderMs: number;
}

export interface DirectorPersistedSettings {
  autoManageEnabled: boolean;
  visualProfile: DirectorVisualProfile;
  worldSeed: number;
  worldBiome?: WorldBiomeKind;
  worldWeather?: WorldWeatherKind;
}

export interface PerformanceDirectorTelemetry {
  fps: number;
  averageFps: number;
  frameTimeMs: number;
  p95FrameTimeMs: number;
  cpuFrameTimeMs: number;
  droppedFrames: number;
  contextLossCount: number;
  thermalPressure: ThermalPressureState;
  temperatureSource: 'unavailable' | 'inferred_throttling';
  renderLoadScore: number; // 0..100 estimated pressure from real metrics
  drawCalls: number;
  triangles: number;
  internalWidth: number;
  internalHeight: number;
  pixelRatio: number;
}

export interface AutonomousDirectorSnapshot {
  autoManageEnabled: boolean;
  status: DirectorEngineStatus;
  visualProfile: DirectorVisualProfile;
  styleDirectives: DirectorStyleDirectives;
  capabilities: GraphicsCapabilitiesReport;
  backend: HybridBackendDecision;
  effectiveQuality: GraphicsQualityConfig;
  adaptiveStepLevel: number;
  adaptiveReason: string;
  performance: PerformanceDirectorTelemetry;
  rawMetrics: PerformanceMetricsSnapshot;
  memory: GraphicsMemorySnapshot;
  memoryPressureLevel: 'normal' | 'elevated' | 'high';
  world: WorldSeedBlueprint;
  creature: CreatureTelemetrySummary;
  subsystems: SubsystemHealthReport;
  decisions: DirectorDecisionEntry[];
  alerts: DirectorAlert[];
  canRollbackConfig: boolean;
  lastDecisionAtIso: string;
}

export const DIRECTOR_VISUAL_PROFILE_META: Record<
  DirectorVisualProfile,
  { label: string; shortLabel: string; summary: string }
> = {
  retro_ps1: {
    label: 'RETRO PS1',
    shortLabel: 'Retro PS1',
    summary: 'Geometría estilizada, texturas 256px nearest-neighbor, niebla densa y estética clásica.',
  },
  realistic_evolution: {
    label: 'REALISTIC EVOLUTION',
    shortLabel: 'Realistic Evo',
    summary: 'PBR orgánico completo, anatomía detallada, iluminación dinámica y terreno evolutivo.',
  },
  cinematic_max: {
    label: 'CINEMATIC MAX',
    shortLabel: 'Cinematic Max',
    summary: 'Máxima fidelidad compatible con el dispositivo, volumetría, bloom fílmico y alta densidad 3D.',
  },
};

export const DIRECTOR_SETTINGS_STORAGE_KEY = 'homunculus_agd_settings_v1';
export const DIRECTOR_WORLD_BLUEPRINT_KEY = 'homunculus_agd_world_blueprint_v1';

export function loadDirectorSettings(): DirectorPersistedSettings {
  const defaults: DirectorPersistedSettings = {
    autoManageEnabled: true,
    visualProfile: 'realistic_evolution',
    worldSeed: 133742,
  };
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(DIRECTOR_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DirectorPersistedSettings>;
    const validProfiles: DirectorVisualProfile[] = [
      'retro_ps1',
      'realistic_evolution',
      'cinematic_max',
    ];
    return {
      autoManageEnabled:
        typeof parsed.autoManageEnabled === 'boolean'
          ? parsed.autoManageEnabled
          : defaults.autoManageEnabled,
      visualProfile: validProfiles.includes(parsed.visualProfile as DirectorVisualProfile)
        ? (parsed.visualProfile as DirectorVisualProfile)
        : defaults.visualProfile,
      worldSeed:
        typeof parsed.worldSeed === 'number' && Number.isFinite(parsed.worldSeed) && parsed.worldSeed > 0
          ? Math.floor(parsed.worldSeed)
          : defaults.worldSeed,
      worldBiome: parsed.worldBiome,
      worldWeather: parsed.worldWeather,
    };
  } catch {
    return defaults;
  }
}

export function saveDirectorSettings(settings: DirectorPersistedSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DIRECTOR_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPersistedWorldBlueprint(): WorldSeedBlueprint | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(DIRECTOR_WORLD_BLUEPRINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorldSeedBlueprint>;
    if (
      typeof parsed.seed !== 'number' ||
      !Number.isFinite(parsed.seed) ||
      typeof parsed.biome !== 'string' ||
      typeof parsed.weather !== 'string'
    ) {
      return null;
    }
    return parsed as WorldSeedBlueprint;
  } catch {
    return null;
  }
}

export function savePersistedWorldBlueprint(blueprint: WorldSeedBlueprint): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DIRECTOR_WORLD_BLUEPRINT_KEY, JSON.stringify(blueprint));
  } catch {
    // Ignore storage quota errors
  }
}
