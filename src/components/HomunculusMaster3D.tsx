import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GraphicsLifecycleManager } from '../graphics/GraphicsLifecycleManager';
import { autonomousGameDirector } from '../graphics/director/AutonomousGameDirector';
import {
  neuralGraphicsCore,
  SpatialReconstructionShader,
} from '../graphics/NeuralGraphicsCore';
import type { ArtisticStyleMode, GraphicsQualityConfig } from '../graphics/GraphicsProfileManager';
import { SafeTextureLoader, type LoadedSketchfabEvolutionModel } from '../services/sketchfabService';
import {
  applyMutationToStoredMeshes,
  attachOrganicGpuDeformation,
  collectAndNormalizeLoadedModel,
  computeEffectiveBloomConfig,
  createOrganicGpuUniforms,
  extractDonorPartsForChimera,
  type ChimeraDonorPart,
} from '../three/sketchfabModelHelper';
import {
  buildRealistHomunculusRig,
  type BuiltCreatureRig,
  type CreatureBehaviorMode,
  type CreatureFormArchetype,
  type CreatureVisualState,
} from '../three/realistCreatureRig';
import {
  buildDinosaurProceduralRig,
  isDinosaurSpecies,
  type DinosaurSpeciesType,
  type ProceduralDinosaurRig,
} from '../three/dinosaurProceduralBuilder';
import {
  buildWorldEnvironmentRig,
  disposeWorldEnvironmentRig,
  type WorldEnvironmentRig,
} from '../three/worldBuilder';
import {
  AutonomousAction,
  AutonomousCreatureMind,
  buildSensoryInputFromWorld,
  EvolutionarySkill,
  type AutonomousMindSnapshot,
} from '../engine/autonomousMindEngine';
import type {
  BioFormBlueprint,
  DefenseSystemEntry,
  EcosystemSupervisorState,
  IdentityTraits,
  OffspringEntity,
  WorldStructureNode,
} from '../types/homunculus';

export type CreatureArchetype =
  | 'vertebrate'
  | 'cephalopod'
  | 'arthropod_extinct'
  | 'avian'
  | 'serpentine'
  | 'extinct_titan'
  | 'chimera_ai';

export type BiologicalSurface =
  | 'organic_pores'
  | 'scales'
  | 'stripes'
  | 'carapace'
  | 'abyssal';

export type { CreatureBehaviorMode };

export interface Homunculus3DState {
  seed: number;
  level: number;
  biomass: number;
  archetype: CreatureArchetype;
  surface: BiologicalSurface;
  primaryColor: string;
  secondaryColor: string;
  accentGlowColor: string;
  bodyScale: number; // 0.6 .. 2.2
  limbCount: number; // 0 .. 8
  appendageLength: number; // 0.2 .. 2.0
  behaviorMode: CreatureBehaviorMode;
  isSpeaking: boolean;
  isMuted: boolean;
  customGlbUrl?: string;
  sketchfabModel?: LoadedSketchfabEvolutionModel | null;
  mutationTier?: number;
  bioFormId?: string;
  bioFormName?: string;
}

export interface HomunculusMaster3DProps {
  state: Homunculus3DState;
  bioForm?: BioFormBlueprint | null;
  feedSignal?: number;
  ecosystem?: EcosystemSupervisorState;
  traits?: IdentityTraits;
  worldNodes?: WorldStructureNode[];
  offspring?: OffspringEntity[];
  quantumModules?: string[];
  defenseSystems?: DefenseSystemEntry[];
  worldArenaRadius?: number;
  worldExpansionTier?: number;
  inLimbo?: boolean;
  isResting?: boolean;
  externalGaze?: { x: number; y: number } | null;
  cameraPreset?: 'front' | 'orbit' | 'top' | 'close' | 'world';
  onCreatureTap?: () => void;
  onMindSnapshot?: (snap: AutonomousMindSnapshot) => void;
  onSketchfabLoadFailed?: () => void;
  className?: string;
}

const _targetPos = new THREE.Vector3();
const _toCreature = new THREE.Vector3();
const _groundHit = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _step = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _presetTargetPos = new THREE.Vector3(0, 4.5, 11);
const _upAxis = new THREE.Vector3(0, 1, 0);
const _targetQuat = new THREE.Quaternion();
const _creatureRotQuat = new THREE.Quaternion();
const _pitchRollQuat = new THREE.Quaternion();
const _colorAccent = new THREE.Color();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');

function styleModeToInt(style: ArtisticStyleMode): number {
  if (style === 'retro_ps1') return 1;
  if (style === 'stylized_next_gen') return 2;
  return 0;
}

function triggerAndroidHaptic(pattern: number | number[] = 25): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignorado si no hay gesto previo o no está soportado
    }
  }
}

function createArenaContactShadow(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(8, 6, 4, 0.88)');
    grad.addColorStop(0.32, 'rgba(10, 8, 5, 0.62)');
    grad.addColorStop(0.68, 'rgba(10, 8, 5, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function sampleEarthReliefHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const micro =
    Math.sin(x * 1.45 + 0.4) * Math.cos(z * 1.35 - 0.3) * 0.004 +
    Math.sin((x + z) * 2.9) * 0.0025;
  if (r <= 3.7) {
    return 0.194 + micro;
  }
  const t = Math.min(1, (r - 3.7) / 8.5);
  const smooth = t * t * (3 - 2 * t);
  const ridge =
    Math.sin(x * 0.48 + 0.7) * Math.cos(z * 0.44 - 0.5) * 0.34 +
    Math.sin(x * 0.95 - z * 0.85) * 0.16 +
    Math.cos(r * 0.62) * 0.14;
  const bank = Math.max(-0.08, ridge + 0.22) * smooth;
  return 0.194 + micro * (1 - smooth * 0.5) + bank;
}

function buildOrganicEarthTerrainGeo(size = 32, segs = 72): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    pos.setY(i, sampleEarthReliefHeight(vx, vz));
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createOrganicEarthTextures(maxAniso: number): {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = colorCanvas.height = size;
  roughCanvas.width = roughCanvas.height = size;
  bumpCanvas.width = bumpCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  let seed = 42071;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (cCtx && rCtx && bCtx) {
    cCtx.fillStyle = '#362a1f';
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(225,225,225)';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(128,128,128)';
    bCtx.fillRect(0, 0, size, size);

    // Manchas orgánicas de tierra húmeda, arcilla y musgo sutil
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 6 + rand() * 34;
      const pick = rand();
      if (pick < 0.42) {
        cCtx.fillStyle = 'rgba(42, 33, 24, 0.34)';
      } else if (pick < 0.78) {
        cCtx.fillStyle = 'rgba(69, 54, 38, 0.28)';
      } else {
        cCtx.fillStyle = 'rgba(49, 61, 37, 0.22)';
      }
      cCtx.beginPath();
      cCtx.arc(x, y, rad, 0, Math.PI * 2);
      cCtx.fill();

      const rVal = Math.floor(195 + rand() * 55);
      rCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.38)`;
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.9, 0, Math.PI * 2);
      rCtx.fill();

      const bVal = Math.floor(90 + rand() * 76);
      bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.35)`;
      bCtx.beginPath();
      bCtx.arc(x, y, rad * 0.75, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Grano rugoso, gravilla y grietas naturales
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 2.6;
      const bright = rand() > 0.45;
      cCtx.fillStyle = bright ? 'rgba(92, 76, 58, 0.42)' : 'rgba(24, 18, 13, 0.48)';
      cCtx.fillRect(x, y, r, r);

      const bG = bright ? 190 : 75;
      bCtx.fillStyle = `rgba(${bG},${bG},${bG},0.48)`;
      bCtx.fillRect(x, y, r, r);
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);

  for (const tex of [colorMap, roughnessMap, bumpMap]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5);
    tex.anisotropy = Math.max(1, maxAniso);
  }

  return { colorMap, roughnessMap, bumpMap };
}

function createSoftSporeSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.24, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.22)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVolumetricBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.2, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FilmicVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uDarkness: { value: 0.46 },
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
    uniform float uDarkness;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec2 center = vUv - 0.5;
      float distSq = dot(center, center);
      vec2 caOffset = center * distSq * 0.0075;
      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(r, g, b);
      vec2 uvScaled = center * 1.95;
      float vig = clamp(1.0 - dot(uvScaled, uvScaled) * uDarkness * 0.5, 0.52, 1.0);
      col *= vig;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

function toVisualState(
  s: Homunculus3DState,
  gazeX: number,
  gazeY: number,
  mindSnap?: AutonomousMindSnapshot | null,
  gfx?: {
    artisticStyle?: ArtisticStyleMode;
    textureSize?: 256 | 512 | 1024;
    lowDetailMode?: boolean;
  }
): CreatureVisualState {
  const mappedArchetype: CreatureFormArchetype =
    s.archetype === 'arthropod_extinct' ? 'arthropod' : s.archetype;
  return {
    seed: s.seed,
    level: s.level,
    biomass: s.biomass,
    archetype: mappedArchetype,
    pattern: s.surface,
    primaryColor: s.primaryColor,
    secondaryColor: s.secondaryColor,
    accentGlowColor: s.accentGlowColor,
    bodyScale: s.bodyScale,
    limbCount: s.limbCount,
    appendageLength: s.appendageLength,
    behaviorMode: s.behaviorMode,
    isSpeaking: s.isSpeaking,
    isMuted: s.isMuted,
    gazeX,
    gazeY,
    manualMoveActive: true,
    gpuSkillFlags: mindSnap?.gpuSkillFlags ?? 0,
    bioluminescence: mindSnap?.bioluminescenceBoost ?? 0.45,
    translucency: 0.45,
    mimicryFactor: mindSnap?.mimicryFactor ?? 0,
    mindStress: mindSnap?.stress ?? 0,
    artisticStyle: gfx?.artisticStyle,
    textureSize: gfx?.textureSize,
    lowDetailMode: gfx?.lowDetailMode,
  };
}

function disposeObjectSubtree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => {
        if (!mat) return;
        const mapKeys = [
          'map',
          'roughnessMap',
          'metalnessMap',
          'bumpMap',
          'normalMap',
          'emissiveMap',
          'aoMap',
          'alphaMap',
        ] as const;
        const record = mat as unknown as Record<string, THREE.Texture | undefined>;
        for (const k of mapKeys) {
          record[k]?.dispose();
        }
        mat.dispose();
      });
    }
  });
}

export const HomunculusMaster3D: React.FC<HomunculusMaster3DProps> = ({
  state,
  bioForm,
  feedSignal = 0,
  ecosystem,
  traits,
  worldNodes = [],
  offspring = [],
  quantumModules = [],
  defenseSystems = [],
  worldArenaRadius,
  worldExpansionTier,
  inLimbo = false,
  isResting = false,
  externalGaze = null,
  cameraPreset = 'front',
  onCreatureTap,
  onMindSnapshot,
  onSketchfabLoadFailed,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<Homunculus3DState>(state);
  const bioFormRef = useRef<BioFormBlueprint | null | undefined>(bioForm);
  bioFormRef.current = bioForm;
  const ecosystemRef = useRef<EcosystemSupervisorState | undefined>(ecosystem);
  const traitsRef = useRef<IdentityTraits | undefined>(traits);
  const offspringRef = useRef<OffspringEntity[]>(offspring);
  const defenseSystemsRef = useRef<DefenseSystemEntry[]>(defenseSystems);
  const arenaRadiusRef = useRef<number>(worldArenaRadius ?? ecosystem?.worldArenaRadius ?? 8.6);
  const isRestingRef = useRef<boolean>(isResting);
  const externalGazeRef = useRef<{ x: number; y: number } | null>(externalGaze);
  const onTapRef = useRef(onCreatureTap);
  const onMindSnapshotRef = useRef(onMindSnapshot);
  const onSketchfabLoadFailedRef = useRef(onSketchfabLoadFailed);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const worldRigRef = useRef<WorldEnvironmentRig | null>(null);
  const feedPulseRef = useRef<number>(0);
  const proceduralRigRef = useRef<BuiltCreatureRig | null>(null);
  const storedMeshesRef = useRef<THREE.Mesh[]>([]);
  const chimeraDonorBankRef = useRef<ChimeraDonorPart[]>([]);
  const organicGpuUniformsRef = useRef(createOrganicGpuUniforms());
  const spawnFoodOrbRef = useRef<(() => void) | null>(null);
  const mindRef = useRef<AutonomousCreatureMind>(new AutonomousCreatureMind(state.seed));
  const presetMovePendingRef = useRef<boolean>(false);
  const prevCameraPresetRef = useRef<string>(cameraPreset);
  const [glbError, setGlbError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [directorWorldSig, setDirectorWorldSig] = useState(() => {
    const s = autonomousGameDirector.getSnapshot();
    return `${s.world.seed}:${s.world.revision}:${s.world.biome}:${s.world.weather}:${s.styleDirectives.worldDetailCap}`;
  });

  useEffect(() => {
    return autonomousGameDirector.subscribe((snap) => {
      const nextSig = `${snap.world.seed}:${snap.world.revision}:${snap.world.biome}:${snap.world.weather}:${snap.styleDirectives.worldDetailCap}`;
      setDirectorWorldSig((prev) => (prev === nextSig ? prev : nextSig));
    });
  }, []);

  useEffect(() => {
    autonomousGameDirector.reportAudioState(Boolean(state.isMuted));
    autonomousGameDirector.reportCreatureTelemetry({
      stage: state.level >= 8 ? 'transcendent' : state.level >= 5 ? 'differentiated' : state.level >= 3 ? 'emergent' : 'larval',
      level: state.level,
      biomass: state.biomass,
      isResting,
      isSpeaking: state.isSpeaking,
      traits,
    });
  }, [isResting, state.biomass, state.isMuted, state.isSpeaking, state.level, traits]);

  stateRef.current = state;
  ecosystemRef.current = ecosystem;
  traitsRef.current = traits;
  offspringRef.current = offspring;
  defenseSystemsRef.current = defenseSystems;
  arenaRadiusRef.current = Math.max(8.6, worldArenaRadius ?? ecosystem?.worldArenaRadius ?? 8.6);
  isRestingRef.current = isResting;
  externalGazeRef.current = externalGaze;
  onTapRef.current = onCreatureTap;
  onMindSnapshotRef.current = onMindSnapshot;
  onSketchfabLoadFailedRef.current = onSketchfabLoadFailed;

  useEffect(() => {
    if (cameraPreset === 'front') {
      _presetTargetPos.set(0, 4.5, 11);
    } else if (cameraPreset === 'orbit') {
      _presetTargetPos.set(5.2, 3.2, 8.2);
    } else if (cameraPreset === 'top') {
      _presetTargetPos.set(0.1, 9.2, 4.2);
    } else if (cameraPreset === 'close') {
      _presetTargetPos.set(0, 1.8, 5.5);
    } else if (cameraPreset === 'world') {
      _presetTargetPos.set(0, 6.0, 14.5);
    }
    if (prevCameraPresetRef.current !== cameraPreset) {
      prevCameraPresetRef.current = cameraPreset;
      presetMovePendingRef.current = true;
    }
  }, [cameraPreset]);

  useEffect(() => {
    mindRef.current.syncLevelAndWeights(state.level, {
      curiosityWeight: traits ? Math.min(1, Math.max(0.1, traits.curiosity / 100)) : undefined,
      cautionWeight: traits ? Math.min(1, Math.max(0.1, traits.prudence / 100)) : undefined,
      sociabilityWeight: traits
        ? Math.min(1, Math.max(0.1, (traits.sociability + traits.empathy) / 200))
        : undefined,
    });
  }, [state.level, traits]);

  useEffect(() => {
    if (feedSignal > 0) {
      feedPulseRef.current = Math.min(2.6, feedPulseRef.current + 1.25);
      proceduralRigRef.current?.triggerFeedPulse(1.4);
      mindRef.current.reinforceAction(AutonomousAction.FORAGE_ENERGY, 0.35);
      spawnFoodOrbRef.current?.();
      triggerAndroidHaptic([20, 40, 60]);
    }
  }, [feedSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialCoreSnap = neuralGraphicsCore.getSnapshot();
    const initialCfg = initialCoreSnap.effectiveConfig;
    const isSoftwareGl = initialCoreSnap.capabilities.isSoftwareRenderer || !initialCoreSnap.capabilities.webgl2Supported;
    const width = Math.max(200, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    const isMobile = initialCoreSnap.capabilities.isMobileViewport;
    neuralGraphicsCore.updateInternalResolution(width, height);

    // 1. Renderer WebGL PBR cinematográfico supervisado por Neural Graphics Core
    const renderer = new THREE.WebGLRenderer({
      antialias: initialCfg.antialias && !isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const initialDpr = Math.min(window.devicePixelRatio || 1, initialCfg.maxPixelRatio);
    renderer.setPixelRatio(initialDpr);
    renderer.setSize(
      Math.max(160, Math.round(width * initialCfg.resolutionScale)),
      Math.max(160, Math.round(height * initialCfg.resolutionScale)),
      false
    );
    renderer.shadowMap.enabled = initialCfg.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure =
      initialCoreSnap.preferences.artisticStyle === 'stylized_next_gen' ? 1.18 : 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const canvasEl = renderer.domElement;
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    canvasEl.style.touchAction = 'none';
    canvasEl.style.imageRendering =
      initialCoreSnap.preferences.artisticStyle === 'retro_ps1' ? 'pixelated' : 'auto';
    container.innerHTML = '';
    container.appendChild(canvasEl);

    // 2. Escena, niebla atmosférica y entorno de reflexión PBR
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#06080d');
    scene.fog = new THREE.FogExp2('#06080d', 0.052);
    sceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    neuralGraphicsCore.memoryManager.trackTexture(envTexture, 'master3d-env');
    scene.environment = envTexture;
    scene.environmentIntensity = 0.82;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(0, 4.5, 11);
    camera.lookAt(0, 1, 0);

    const controls = new OrbitControls(camera, canvasEl);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 5;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 1, 0);
    let isOrbitDragging = false;
    controls.addEventListener('start', () => {
      isOrbitDragging = true;
      presetMovePendingRef.current = false;
    });
    controls.addEventListener('end', () => {
      isOrbitDragging = false;
    });

    // 3. Sistema de Iluminación cinematográfica tridimensional
    const hemiLight = new THREE.HemisphereLight('#cbe0ff', '#141720', 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff1dc', 2.35);
    keyLight.position.set(4.5, 7.6, 5.2);
    keyLight.castShadow = initialCfg.shadowsEnabled;
    const shadowSize = Math.min(initialCfg.shadowMapSize, isMobile ? 1024 : 2048);
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -7.5;
    keyLight.shadow.camera.right = 7.5;
    keyLight.shadow.camera.top = 7.5;
    keyLight.shadow.camera.bottom = -7.5;
    keyLight.shadow.camera.updateProjectionMatrix();
    keyLight.shadow.bias = -0.0003;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#60a5fa', 1.3);
    rimLight.position.set(-5.2, 3.4, -4.4);
    scene.add(rimLight);

    let keySoftbox: THREE.RectAreaLight | null = null;
    let rimSoftbox: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      keySoftbox = new THREE.RectAreaLight('#fff2de', 3.4, 5.4, 3.2);
      keySoftbox.position.set(2.9, 4.6, 3.5);
      keySoftbox.lookAt(0, 0.85, 0);
      keySoftbox.visible = initialCfg.softboxesEnabled;
      scene.add(keySoftbox);

      rimSoftbox = new THREE.RectAreaLight('#38bdf8', 2.4, 4.6, 2.8);
      rimSoftbox.position.set(-3.9, 2.5, -3.3);
      rimSoftbox.lookAt(0, 0.75, 0);
      rimSoftbox.visible = initialCfg.softboxesEnabled;
      scene.add(rimSoftbox);
    }

    // 4. Luz volumétrica cenital cinematográfica (Light Beam con textura gradiente suave)
    const beamGeo = new THREE.CylinderGeometry(0.55, 3.8, 8.5, 32, 1, true);
    beamGeo.translate(0, 4.25, 0);
    const beamTex = createVolumetricBeamTexture();
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#cce3ff',
      alphaMap: beamTex,
      transparent: true,
      opacity: 0.02,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const volumetricBeam = new THREE.Mesh(beamGeo, beamMat);
    volumetricBeam.position.set(1.5, 0.19, 1.2);
    volumetricBeam.rotation.z = 0.14;
    volumetricBeam.rotation.x = -0.12;
    scene.add(volumetricBeam);

    // Suelo orgánico con relieve, textura rugosa de tierra firme y piedras perimetrales
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), initialCfg.maxAnisotropy);
    const earthTextures = createOrganicEarthTextures(maxAniso);
    const floorGeo = buildOrganicEarthTerrainGeo(32, isMobile ? 48 : 72);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#9e8870',
      map: earthTextures.colorMap,
      roughnessMap: earthTextures.roughnessMap,
      bumpMap: earthTextures.bumpMap,
      bumpScale: 0.075,
      roughness: 0.92,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    // Piedras y guijarros orgánicos alrededor del perímetro caminable
    const pebbleCount = isMobile ? 28 : 48;
    const pebbleGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: '#4e4338',
      roughness: 0.88,
      metalness: 0.06,
    });
    const pebbleInstanced = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    pebbleInstanced.castShadow = true;
    pebbleInstanced.receiveShadow = true;
    {
      const _pm = new THREE.Matrix4();
      const _pp = new THREE.Vector3();
      const _pq = new THREE.Quaternion();
      const _ps = new THREE.Vector3();
      const _pe = new THREE.Euler();
      let pSeed = 9137;
      const pRand = () => {
        pSeed = (pSeed * 1664525 + 1013904223) >>> 0;
        return pSeed / 4294967296;
      };
      for (let i = 0; i < pebbleCount; i++) {
        const ang = (i / pebbleCount) * Math.PI * 2 + (pRand() - 0.5) * 0.25;
        const rad = 3.95 + pRand() * 6.2;
        const px = Math.cos(ang) * rad;
        const pz = Math.sin(ang) * rad;
        const py = sampleEarthReliefHeight(px, pz) + 0.03;
        _pp.set(px, py, pz);
        _pe.set(pRand() * 0.8, pRand() * Math.PI * 2, pRand() * 0.8);
        _pq.setFromEuler(_pe);
        const sXZ = 0.65 + pRand() * 1.45;
        const sY = 0.42 + pRand() * 0.65;
        _ps.set(sXZ, sY, sXZ * (0.7 + pRand() * 0.5));
        _pm.compose(_pp, _pq, _ps);
        pebbleInstanced.setMatrixAt(i, _pm);
      }
      pebbleInstanced.instanceMatrix.needsUpdate = true;
      pebbleInstanced.computeBoundingSphere();
    }
    scene.add(pebbleInstanced);

    const ringGeo = new THREE.RingGeometry(3.62, 3.72, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.accentGlowColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const arenaRing = new THREE.Mesh(ringGeo, ringMat);
    arenaRing.rotation.x = -Math.PI / 2;
    arenaRing.position.y = 0.201;
    scene.add(arenaRing);

    const contactTex = createArenaContactShadow();
    const contactGeo = new THREE.PlaneGeometry(1, 1);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.203;

    // Sombras de contacto reales por pata (se alinean bajo cada pata de la criatura)
    const footShadowGeo = new THREE.PlaneGeometry(1, 1);
    footShadowGeo.rotateX(-Math.PI / 2);
    const footShadowMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.86,
    });

    // Anillo de ecolocalización
    const sonarGeo = new THREE.RingGeometry(0.45, 0.52, 48);
    const sonarMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.accentGlowColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sonarRing = new THREE.Mesh(sonarGeo, sonarMat);
    sonarRing.rotation.x = -Math.PI / 2;
    sonarRing.position.y = 0.206;
    scene.add(sonarRing);

    const initialDirSnap = autonomousGameDirector.getSnapshot();
    const initialWorldRig = buildWorldEnvironmentRig(
      worldNodes,
      offspring,
      quantumModules,
      inLimbo,
      0,
      stateRef.current.accentGlowColor,
      ecosystemRef.current,
      {
        worldArenaRadius: arenaRadiusRef.current,
        worldExpansionTier: worldExpansionTier ?? ecosystemRef.current?.worldExpansionTier,
        defenseSystems: defenseSystemsRef.current,
        worldGraphics: {
          particleDensity: initialCfg.particleDensity,
          detailLevel: initialCfg.envDetailLevel,
          volumetricsEnabled: initialCfg.volumetricsEnabled,
          artisticStyle: initialCoreSnap.preferences.artisticStyle,
          directorBlueprint: initialDirSnap.world,
          lodDistanceBias: initialDirSnap.styleDirectives.lodDistanceBias,
        },
      }
    );
    initialWorldRig.root.position.y = 1.81;
    worldRigRef.current = initialWorldRig;
    scene.add(initialWorldRig.root);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = initialDirSnap.world.fogDensity;
    }

    // 5. Partículas bio-lumiscentes / esporas atmosféricas en 3D con drawRange adaptativo
    const sporeCount = isMobile ? 84 : 180;
    const sporeGeo = new THREE.BufferGeometry();
    const sporePos = new Float32Array(sporeCount * 3);
    const sporeSpeeds = new Float32Array(sporeCount);
    const sporePhases = new Float32Array(sporeCount);
    for (let i = 0; i < sporeCount; i++) {
      sporePos[i * 3] = (Math.random() - 0.5) * 12.5;
      sporePos[i * 3 + 1] = 0.35 + Math.random() * 4.2;
      sporePos[i * 3 + 2] = (Math.random() - 0.5) * 12.5;
      sporeSpeeds[i] = 0.16 + Math.random() * 0.45;
      sporePhases[i] = Math.random() * Math.PI * 2;
    }
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
    let activeSporeCount = Math.max(16, Math.min(sporeCount, Math.round(sporeCount * initialCfg.particleDensity)));
    sporeGeo.setDrawRange(0, activeSporeCount);
    const sporeTex = createSoftSporeSpriteTexture();
    const sporeMat = new THREE.PointsMaterial({
      color: stateRef.current.accentGlowColor,
      map: sporeTex,
      size: isMobile ? 0.15 : 0.17,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sporePoints = new THREE.Points(sporeGeo, sporeMat);
    scene.add(sporePoints);

    // 6. Criatura viva: contenedor estricto activeCreatureGroup para evitar duplicaciones
    const creatureRoot = new THREE.Group();
    scene.add(creatureRoot);
    creatureRoot.add(contactShadow);

    const footShadowGroup = new THREE.Group();
    footShadowGroup.name = 'footShadowGroup';
    creatureRoot.add(footShadowGroup);

    const creatureLivingAnchor = new THREE.Group();
    creatureRoot.add(creatureLivingAnchor);

    // Contenedor único estricto para la criatura en escena
    const activeCreatureGroup = new THREE.Group();
    activeCreatureGroup.name = 'activeCreatureGroup';
    creatureLivingAnchor.add(activeCreatureGroup);

    let creatureFootprintW = 1.4;
    let creatureFootprintD = 2.0;

    // Luz bio muy sutil para no deslumbrar ni tapar al modelo 3D central
    const bioLight = new THREE.PointLight(stateRef.current.accentGlowColor, 0.12, 3.5);
    bioLight.position.set(0, 0.85, 1.2);
    creatureLivingAnchor.add(bioLight);

    // 7. Orbes de energía sutiles (sin deslumbrar el centro)
    const foodOrbs: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
    const orbGeo = new THREE.IcosahedronGeometry(0.045, 1);
    const orbMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.accentGlowColor,
      emissive: new THREE.Color(stateRef.current.accentGlowColor),
      emissiveIntensity: 0.16,
      roughness: 0.6,
    });

    spawnFoodOrbRef.current = () => {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const angle = Math.random() * Math.PI * 2;
      orb.position.set(Math.cos(angle) * 3.1, 1.8 + Math.random() * 0.8, Math.sin(angle) * 3.1);
      scene.add(orb);
      foodOrbs.push({ mesh: orb, vel: new THREE.Vector3(0, 0.45, 0) });
    };

    // 8. Control reactivo de morfología 3D (Procedural Dinosaurio / Procedural Homúnculo / Modelo Externo)
    let disposed = false;
    let activeConfig: GraphicsQualityConfig = initialCfg;
    let activeStyle: ArtisticStyleMode = initialCoreSnap.preferences.artisticStyle;
    let currentDinoRig: ProceduralDinosaurRig | null = null;
    let currentDinoType: DinosaurSpeciesType | null = null;
    let customModelGroup: THREE.Group | null = null;
    let customMixer: THREE.AnimationMixer | null = null;
    let activeModelKey = '';
    let activeSpeciesKey = '';
    let lastMutationTier = -1;
    let lastMutationAccent = '';

    const clearAndDisposeActiveCreatureGroup = () => {
      if (currentDinoRig) {
        try {
          currentDinoRig.dispose();
        } catch {}
        currentDinoRig = null;
        currentDinoType = null;
      }
      if (customModelGroup) {
        try {
          disposeObjectSubtree(customModelGroup);
        } catch {}
        customModelGroup = null;
      }
      if (proceduralRigRef.current) {
        try {
          proceduralRigRef.current.dispose();
        } catch {}
        proceduralRigRef.current = null;
      }
      while (activeCreatureGroup.children.length > 0) {
        const child = activeCreatureGroup.children[0];
        activeCreatureGroup.remove(child);
        disposeObjectSubtree(child);
      }
      while (footShadowGroup.children.length > 0) {
        footShadowGroup.remove(footShadowGroup.children[0]);
      }
    };

    const rebuildFootContactShadows = () => {
      while (footShadowGroup.children.length > 0) {
        footShadowGroup.remove(footShadowGroup.children[0]);
      }
      activeCreatureGroup.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(activeCreatureGroup);
      const size = new THREE.Vector3();
      box.getSize(size);
      creatureFootprintW = THREE.MathUtils.clamp(Number.isFinite(size.x) ? size.x * 0.95 : 1.3, 0.75, 2.8);
      creatureFootprintD = THREE.MathUtils.clamp(Number.isFinite(size.z) ? size.z * 0.68 : 1.6, 0.9, 3.2);

      if (currentDinoRig && currentDinoRig.footAnchors.length > 0) {
        for (const anchor of currentDinoRig.footAnchors) {
          const fMesh = new THREE.Mesh(footShadowGeo, footShadowMat);
          fMesh.position.set(anchor.x, 0.205, anchor.z);
          const dia = Math.max(0.28, anchor.radius * 2.35);
          fMesh.scale.set(dia, 1, dia * 1.18);
          footShadowGroup.add(fMesh);
        }
      } else {
        const spreadX = Math.max(0.22, creatureFootprintW * 0.26);
        for (const sx of [-spreadX, spreadX]) {
          const fMesh = new THREE.Mesh(footShadowGeo, footShadowMat);
          fMesh.position.set(sx, 0.205, 0.05);
          fMesh.scale.set(0.42, 1, 0.56);
          footShadowGroup.add(fMesh);
        }
      }
    };

    const updateBloomForExternalModel = () => {
      if (!bloomPass) return;
      const bloomCfg = computeEffectiveBloomConfig(
        activeConfig.bloomStrength,
        Boolean(customModelGroup || currentDinoRig || proceduralRigRef.current)
      );
      bloomPass.enabled =
        activeConfig.postProcessingEnabled &&
        activeConfig.bloomEnabled &&
        activeStyle !== 'retro_ps1';
      bloomPass.strength = Math.min(bloomCfg.strength, 0.12);
      bloomPass.threshold = Math.max(bloomCfg.threshold, 0.88);
      bloomPass.radius = Math.min(bloomCfg.radius, 0.28);
    };

    const syncActiveCreatureMesh = () => {
      const snap = stateRef.current;
      if (snap.customGlbUrl || snap.sketchfabModel) return;

      const rawId = snap.bioFormId || snap.bioFormName || bioFormRef.current?.id || bioFormRef.current?.commonName;
      const dinoType = isDinosaurSpecies(rawId);
      const targetKey = dinoType
        ? `dino:${dinoType}`
        : `homunculus:${snap.seed}:${snap.primaryColor}:${snap.secondaryColor}:${snap.surface}`;

      if (targetKey === activeSpeciesKey && (currentDinoRig || proceduralRigRef.current)) {
        return;
      }
      activeSpeciesKey = targetKey;

      clearAndDisposeActiveCreatureGroup();

      if (dinoType) {
        currentDinoRig = buildDinosaurProceduralRig(dinoType);
        currentDinoType = dinoType;
        activeCreatureGroup.add(currentDinoRig.root);
      } else {
        const pRig = buildRealistHomunculusRig(
          toVisualState(snap, 0, 0, null, {
            artisticStyle: activeStyle,
            textureSize: activeConfig.textureSize,
            lowDetailMode: activeConfig.envDetailLevel === 'low',
          }),
          maxAniso
        );
        // Normalizar altura a 1.6 y apoyar base en Y = 0.2 para que siempre sea visible
        pRig.root.updateMatrixWorld(true);
        const pBox = new THREE.Box3().setFromObject(pRig.root);
        const pSize = new THREE.Vector3();
        const pCenter = new THREE.Vector3();
        pBox.getSize(pSize);
        pBox.getCenter(pCenter);
        if (!Number.isFinite(pSize.y) || pSize.y < 0.001) {
          pRig.root.scale.set(1, 1, 1);
          pRig.root.position.set(0, 0.2, 0);
        } else {
          const s = 1.6 / pSize.y;
          pRig.root.scale.multiplyScalar(s);
          pRig.root.updateMatrixWorld(true);
          pBox.setFromObject(pRig.root);
          pBox.getCenter(pCenter);
          pRig.root.position.x -= pCenter.x;
          pRig.root.position.z -= pCenter.z;
          pRig.root.position.y += 0.2 - pBox.min.y;
        }
        proceduralRigRef.current = pRig;
        activeCreatureGroup.add(pRig.root);
      }
      rebuildFootContactShadows();
      updateBloomForExternalModel();
    };

    const computeExternalModelKey = (
      customUrl?: string,
      sketchfabModel?: LoadedSketchfabEvolutionModel | null
    ): string =>
      customUrl
        ? `glb:${customUrl}`
        : sketchfabModel
          ? `sketchfab:${sketchfabModel.uid}:${sketchfabModel.archive.rootObjectUrl}`
          : '';

    const syncExternalModel = async (
      customUrl?: string,
      sketchfabModel?: LoadedSketchfabEvolutionModel | null
    ) => {
      const nextKey = computeExternalModelKey(customUrl, sketchfabModel);
      if (nextKey === activeModelKey) return;
      activeModelKey = nextKey;
      setGlbError(null);

      if (!nextKey) {
        clearAndDisposeActiveCreatureGroup();
        activeSpeciesKey = '';
        syncActiveCreatureMesh();
        return;
      }

      if (customModelGroup) {
        if (nextKey && storedMeshesRef.current.length > 0) {
          const harvested = extractDonorPartsForChimera(
            customModelGroup,
            storedMeshesRef.current,
            activeModelKey || `gen-${Date.now()}`,
            2
          );
          if (harvested.length > 0) {
            const merged = [...harvested, ...chimeraDonorBankRef.current];
            const kept = merged.slice(0, 4);
            const evicted = merged.slice(4);
            evicted.forEach((d) => d.dispose());
            chimeraDonorBankRef.current = kept;
          }
        }
      }

      clearAndDisposeActiveCreatureGroup();
      storedMeshesRef.current = [];
      customMixer = null;

      const isSketchfab = !customUrl && Boolean(sketchfabModel);
      const targetUrl = customUrl || sketchfabModel?.archive.rootObjectUrl;
      if (!targetUrl) return;

      try {
        const fallback1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgAB/6X99wAAAABJRU5ErkJggg==';
        let manager: THREE.LoadingManager;
        if (isSketchfab && sketchfabModel) {
          manager = sketchfabModel.archive.createLoadingManager();
        } else {
          manager = new THREE.LoadingManager();
          manager.setURLModifier((url: string) => {
            if (!url) return url;
            if (url.startsWith('data:')) return url;
            if (url.startsWith('blob:')) {
              const stripped = url
                .replace(/^blob:[^/]*\/\/[^/]+\//i, '')
                .replace(/^blob:[^/]+\//i, '')
                .replace(/^[0-9a-f-]{32,36}\//i, '');
              const lower = stripped.toLowerCase();
              const ext = lower.split('.').pop() || '';
              if (
                ['png', 'jpg', 'jpeg', 'webp', 'ktx2', 'gif', 'bmp', 'tga', 'dds', 'svg'].includes(ext) ||
                lower.includes('texture')
              ) {
                return fallback1x1;
              }
            }
            return url;
          });
          manager.addHandler(
            /(?:textures\/|\.(png|jpe?g|webp|ktx2|gif|bmp|tga|dds|svg)|^data:image\/)/i,
            new SafeTextureLoader(manager)
          );
          manager.onError = () => {};
        }
        const loader = new GLTFLoader(manager);
        const gltf = await loader.loadAsync(targetUrl);
        if (disposed || activeModelKey !== nextKey) {
          disposeObjectSubtree(gltf.scene);
          return;
        }

        const model = gltf.scene;
        // Normalización exacta: 1.6 de altura y piso en Y = 0.2
        const { storedMeshes } = collectAndNormalizeLoadedModel(model, 1.6, 0.2);
        storedMeshesRef.current = storedMeshes;

        // Inyectar deformación GPU suave
        attachOrganicGpuDeformation(model, organicGpuUniformsRef.current);

        const wrapper = new THREE.Group();
        wrapper.add(model);
        customModelGroup = wrapper;

        const currentSnap = stateRef.current;
        const mTier = currentSnap.mutationTier ?? Math.max(0, currentSnap.level - 1);
        applyMutationToStoredMeshes(wrapper, storedMeshes, {
          mutationLevel: mTier,
          accentHex: currentSnap.accentGlowColor,
          seed: sketchfabModel?.mutationSeed ?? currentSnap.seed,
          donorParts: chimeraDonorBankRef.current,
          organicUniforms: organicGpuUniformsRef.current,
        });
        lastMutationTier = mTier;
        lastMutationAccent = currentSnap.accentGlowColor;

        if (gltf.animations.length > 0) {
          customMixer = new THREE.AnimationMixer(model);
          gltf.animations.forEach((clip) => {
            customMixer?.clipAction(clip).play();
          });
        }

        activeCreatureGroup.add(wrapper);
        rebuildFootContactShadows();
        updateBloomForExternalModel();
      } catch {
        if (!disposed) {
          clearAndDisposeActiveCreatureGroup();
          activeSpeciesKey = '';
          syncActiveCreatureMesh();
          if (isSketchfab) {
            onSketchfabLoadFailedRef.current?.();
          } else {
            setGlbError('No se pudo cargar el modelo .glb local; usando morfología procedural.');
          }
        }
      }
    };

    // 9. Dinámica reactiva al tacto (Squash & Stretch con resorte elástico)
    let touchSquashVel = 0;
    let touchSquashVal = 0;
    let touchJoltWobble = 0;

    // Raycasting y navegación
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
    const targetWaypoint = new THREE.Vector3(0, 0, 0);
    let manualOverrideTimer = 0;
    let gazeX = 0;
    let gazeY = 0;
    let lastPointerMoveAt = 0;
    let downX = 0;
    let downY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      gazeX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      gazeY = -(((e.clientY - rect.top) / rect.height) - 0.5) * 2;
      lastPointerMoveAt = performance.now();
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObject(creatureRoot, true);
      if (hits.length > 0) {
        feedPulseRef.current = Math.min(2.8, feedPulseRef.current + 1.15);
        touchSquashVel = -0.38;
        touchJoltWobble = 0.22;
        proceduralRigRef.current?.triggerFeedPulse(1.15);
        mindRef.current.reinforceAction(AutonomousAction.SOCIALIZE_OR_BOND, 0.32);
        triggerAndroidHaptic([30, 25, 45]);
        onTapRef.current?.();
        return;
      }

      if (raycaster.ray.intersectPlane(groundPlane, _groundHit)) {
        const len = _groundHit.length();
        const clampedLen = Math.min(2.8, len);
        if (len > 0.01) {
          _groundHit.normalize().multiplyScalar(clampedLen);
        }
        targetWaypoint.set(_groundHit.x, 0, _groundHit.z);
        manualOverrideTimer = 4.2;
        touchSquashVel = 0.14;
        triggerAndroidHaptic(14);
      }
    };

    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointerup', onPointerUp);

    // 10. Post-procesado fílmico + Reconstrucción Espacial y Estilos Artísticos
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let vignettePass: ShaderPass | null = null;
    let spatialPass: ShaderPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(initialDpr);
      composer.setSize(
        Math.max(160, Math.round(width * initialCfg.resolutionScale)),
        Math.max(160, Math.round(height * initialCfg.resolutionScale))
      );
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        initialCfg.bloomStrength,
        0.52,
        0.78
      );
      bloomPass.enabled = initialCfg.postProcessingEnabled && initialCfg.bloomEnabled;
      composer.addPass(bloomPass);
      vignettePass = new ShaderPass(FilmicVignetteShader);
      vignettePass.enabled = initialCfg.postProcessingEnabled && initialCfg.vignetteEnabled;
      composer.addPass(vignettePass);
      spatialPass = new ShaderPass(SpatialReconstructionShader);
      spatialPass.uniforms.uResolution.value.set(
        Math.max(160, Math.round(width * initialCfg.resolutionScale * initialDpr)),
        Math.max(160, Math.round(height * initialCfg.resolutionScale * initialDpr))
      );
      spatialPass.uniforms.uSharpen.value =
        initialCfg.reconstructionMode === 'spatial_sharpen' ? initialCfg.sharpenAmount : 0;
      spatialPass.uniforms.uStyleMode.value = styleModeToInt(
        initialCoreSnap.preferences.artisticStyle
      );
      composer.addPass(spatialPass);
      composer.addPass(new OutputPass());
      renderer.compile(scene, camera);
    }

    let resizeRaf = 0;
    let frameId = 0;
    let lastW = width;
    let lastH = height;
    const clock = new THREE.Clock();

    // Montaje inicial (una vez que composer, bloomPass, activeConfig y activeStyle están listos)
    syncActiveCreatureMesh();

    const applyQualityToPipeline = (cfg: GraphicsQualityConfig, style: ArtisticStyleMode) => {
      activeConfig = cfg;
      activeStyle = style;
      const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio);
      const scaledW = Math.max(160, Math.round(lastW * cfg.resolutionScale));
      const scaledH = Math.max(160, Math.round(lastH * cfg.resolutionScale));
      neuralGraphicsCore.updateInternalResolution(lastW, lastH);

      renderer.setPixelRatio(dpr);
      renderer.setSize(scaledW, scaledH, false);
      renderer.shadowMap.enabled = cfg.shadowsEnabled;
      keyLight.castShadow = cfg.shadowsEnabled;
      const dirSnap = autonomousGameDirector.getSnapshot();
      keyLight.intensity = dirSnap.styleDirectives.keyLightIntensity;
      hemiLight.intensity = dirSnap.styleDirectives.hemiLightIntensity;
      renderer.toneMappingExposure = dirSnap.styleDirectives.toneMappingExposure;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = dirSnap.world.fogDensity;
      }
      canvasEl.style.imageRendering = style === 'retro_ps1' ? 'pixelated' : 'auto';

      if (keySoftbox) keySoftbox.visible = cfg.softboxesEnabled && style !== 'retro_ps1';
      if (rimSoftbox) rimSoftbox.visible = cfg.softboxesEnabled && style !== 'retro_ps1';
      volumetricBeam.visible = cfg.volumetricsEnabled && style !== 'retro_ps1';

      activeSporeCount = Math.max(
        16,
        Math.min(sporeCount, Math.round(sporeCount * cfg.particleDensity))
      );
      sporeGeo.setDrawRange(0, activeSporeCount);

      if (composer) {
        composer.setPixelRatio(dpr);
        composer.setSize(scaledW, scaledH);
      }
      if (bloomPass) {
        const bloomCfg = computeEffectiveBloomConfig(
          cfg.bloomStrength,
          Boolean(customModelGroup || currentDinoRig || proceduralRigRef.current)
        );
        bloomPass.enabled = cfg.postProcessingEnabled && cfg.bloomEnabled && style !== 'retro_ps1';
        bloomPass.strength = Math.min(bloomCfg.strength, 0.12);
        bloomPass.threshold = Math.max(bloomCfg.threshold, 0.88);
        bloomPass.radius = Math.min(bloomCfg.radius, 0.28);
        bloomPass.resolution.set(scaledW, scaledH);
      }
      if (vignettePass) {
        vignettePass.enabled = cfg.postProcessingEnabled && cfg.vignetteEnabled && style !== 'retro_ps1';
      }
      if (spatialPass) {
        spatialPass.uniforms.uResolution.value.set(scaledW * dpr, scaledH * dpr);
        spatialPass.uniforms.uSharpen.value =
          cfg.reconstructionMode === 'spatial_sharpen' && style !== 'retro_ps1'
            ? cfg.sharpenAmount
            : 0;
        spatialPass.uniforms.uStyleMode.value = styleModeToInt(style);
      }
    };

    const unsubscribeGraphics = neuralGraphicsCore.subscribe((snap) => {
      if (disposed) return;
      applyQualityToPipeline(snap.effectiveConfig, snap.preferences.artisticStyle);
    });

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.round(entry.contentRect.width));
      const h = Math.max(200, Math.round(entry.contentRect.height));
      if (Math.abs(w - lastW) <= 1 && Math.abs(h - lastH) <= 1) return;
      lastW = w;
      lastH = h;
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        if (disposed) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        applyQualityToPipeline(activeConfig, activeStyle);
      });
    });
    ro.observe(container);

    const scheduleNextFrame = () => {
      if (disposed || lifecycleManager.isSuspended()) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const lifecycleManager = new GraphicsLifecycleManager({
      onPause: () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        neuralGraphicsCore.setPaused(true);
        autonomousGameDirector.reportLifecycleSuspended(true);
      },
      onResume: () => {
        neuralGraphicsCore.setPaused(false);
        autonomousGameDirector.reportLifecycleSuspended(false);
        clock.getDelta();
        scheduleNextFrame();
      },
      onContextLost: () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        neuralGraphicsCore.recordContextLoss();
        autonomousGameDirector.reportContextLoss(true);
        setContextLost(true);
      },
      onContextRestored: () => {
        autonomousGameDirector.reportContextLoss(false);
        setContextLost(false);
        clock.getDelta();
        scheduleNextFrame();
      },
    });
    lifecycleManager.attach(canvasEl);

    function afterDraw(cb: () => void) {
      if (disposed || lifecycleManager.isSuspended()) return;
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed || lifecycleManager.isSuspended()) {
          try {
            gl.deleteSync(sync);
          } catch {}
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          try {
            gl.deleteSync(sync);
          } catch {}
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let lastMindEmitAt = 0;

    // Bucle principal de animación supervisado por Adaptive Quality Intelligence
    function tick() {
      if (disposed || lifecycleManager.isSuspended()) return;

      const frameStartMs = performance.now();
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const current = stateRef.current;

      if (computeExternalModelKey(current.customGlbUrl, current.sketchfabModel) !== activeModelKey) {
        void syncExternalModel(current.customGlbUrl, current.sketchfabModel);
      } else if (!current.customGlbUrl && !current.sketchfabModel) {
        syncActiveCreatureMesh();
      }

      // 1. Simulación de dinámica de atracción de orbes de biomasa
      const foodPositions: Array<{ x: number; z: number }> = [];
      for (let i = foodOrbs.length - 1; i >= 0; i--) {
        const item = foodOrbs[i];
        foodPositions.push({ x: item.mesh.position.x, z: item.mesh.position.z });
        _targetPos.copy(creatureRoot.position);
        _targetPos.y += 0.42;
        _toCreature.copy(_targetPos).sub(item.mesh.position);
        const dist = _toCreature.length();

        if (dist < 0.55) {
          scene.remove(item.mesh);
          foodOrbs.splice(i, 1);
          feedPulseRef.current = Math.min(2.8, feedPulseRef.current + 1.4);
          touchSquashVel = 0.22;
          touchJoltWobble = 0.15;
          mindRef.current.energy = Math.min(1.0, mindRef.current.energy + 0.28);
          mindRef.current.reinforceAction(AutonomousAction.FORAGE_ENERGY, 0.32);
          proceduralRigRef.current?.triggerFeedPulse(1.5);
          triggerAndroidHaptic([40, 30, 50]);
        } else {
          _toCreature.normalize().multiplyScalar(6.6 * delta);
          item.vel.lerp(_toCreature, 0.18);
          item.mesh.position.add(item.vel);
        }
      }

      feedPulseRef.current = Math.max(0, feedPulseRef.current - delta * 1.35);

      // 2. Conciencia Autónoma del Ecosistema (Utility AI)
      mindRef.current.posX = creatureRoot.position.x;
      mindRef.current.posZ = creatureRoot.position.z;
      const sensors = buildSensoryInputFromWorld({
        creatureX: creatureRoot.position.x,
        creatureZ: creatureRoot.position.z,
        arenaRadius: 7.5,
        ecosystem: ecosystemRef.current,
        offspring: offspringRef.current,
        foodPositions,
        noveltyHint: 0.4 + Math.sin(elapsed * 0.28) * 0.25,
      });

      const manualGuided = manualOverrideTimer > 0;
      if (manualOverrideTimer > 0) {
        manualOverrideTimer = Math.max(0, manualOverrideTimer - delta);
      }

      const dynamicLimit = Math.min(3.5, Math.max(2.6, arenaRadiusRef.current * 0.25));
      const mindSnap = mindRef.current.thinkAndAct(delta, elapsed, sensors, {
        arenaLimit: dynamicLimit,
        allowLocomotion: !manualGuided,
        isResting: isRestingRef.current,
      });

      if (elapsed - lastMindEmitAt > 0.75) {
        lastMindEmitAt = elapsed;
        autonomousGameDirector.reportCreatureTelemetry({
          stage: current.level >= 8 ? 'transcendent' : current.level >= 5 ? 'differentiated' : current.level >= 3 ? 'emergent' : 'larval',
          level: current.level,
          biomass: current.biomass,
          isResting: isRestingRef.current,
          isSpeaking: current.isSpeaking,
          mindSnap,
        });
        onMindSnapshotRef.current?.(mindSnap);
      }

      // 3. Simulación de vida: Respiración biológica multinivel y latido cardíaco (lub-dub)
      const restFactor = isRestingRef.current ? 0.65 : 1.0;
      const breathFreq = (1.85 + mindSnap.stress * 1.4) * restFactor;
      // Inhalación asimétrica natural (curva respiratoria alveolar)
      const rawBreath = Math.sin(elapsed * breathFreq);
      const alveolarBreath = Math.pow((rawBreath + 1) * 0.5, 1.4) * 2 - 1;

      // Latido orgánico de 2 fases (sístole y diástole sincronizadas)
      const heartRate = (3.8 + mindSnap.stress * 2.5) * restFactor;
      const heartPhase = (elapsed * heartRate) % (Math.PI * 2);
      const heartBeat =
        Math.pow(Math.max(0, Math.sin(heartPhase)), 16) * 0.75 +
        Math.pow(Math.max(0, Math.sin(heartPhase - 0.48)), 24) * 0.35;

      // Dinámica de resorte al tacto (Squash & Stretch elástico amortiguado)
      const springK = 38.0;
      const springDamp = 6.4;
      const springForce = -springK * touchSquashVal - springDamp * touchSquashVel;
      touchSquashVel += springForce * delta;
      touchSquashVal += touchSquashVel * delta;
      touchJoltWobble = Math.max(0, touchJoltWobble - delta * 1.2);

      // Micro-sacádicos sutiles en la mirada y temblor vivo
      const pointerFresh = performance.now() - lastPointerMoveAt < 3500;
      const microSaccadeX = Math.sin(elapsed * 7.4) * 0.02 + Math.sin(elapsed * 1.7) * 0.015;
      const microSaccadeY = Math.cos(elapsed * 6.2) * 0.018;
      const baseGazeX = pointerFresh ? gazeX : externalGazeRef.current?.x ?? gazeX;
      const baseGazeY = pointerFresh ? gazeY : externalGazeRef.current?.y ?? gazeY;
      const activeGazeX = THREE.MathUtils.clamp(baseGazeX + microSaccadeX, -1, 1);
      const activeGazeY = THREE.MathUtils.clamp(baseGazeY + microSaccadeY, -1, 1);

      // Desplazamiento vertical y deformación viva desacoplada (pies firmes sobre Y=0.2 para dinosaurios)
      const breathFloatY = currentDinoRig ? 0 : alveolarBreath * (isRestingRef.current ? 0.014 : 0.028);
      const heartPulseY = currentDinoRig ? 0 : heartBeat * 0.01;
      creatureLivingAnchor.position.y = breathFloatY + heartPulseY + Math.max(-0.04, touchSquashVal * 0.16);

      // Escala bio-mecánica (respiración en caja torácica + pulso cardíaco + squash & stretch)
      const breathScaleY = 1.0 + alveolarBreath * 0.028 + heartBeat * 0.018 + touchSquashVal;
      const breathScaleXZ =
        1.0 - alveolarBreath * 0.014 - heartBeat * 0.009 - touchSquashVal * 0.48 + feedPulseRef.current * 0.08;
      const baseScale =
        currentDinoRig || customModelGroup
          ? 1.0
          : THREE.MathUtils.clamp(current.bodyScale || 1.0, 0.85, 1.35);
      creatureLivingAnchor.scale.set(
        baseScale * breathScaleXZ,
        baseScale * breathScaleY,
        baseScale * breathScaleXZ
      );

      // Micro-balanceo pendular orgánico (sway sin asignaciones temporales)
      const swayRoll = Math.sin(elapsed * (breathFreq * 0.5)) * 0.022 + (Math.sin(elapsed * 9.2) * touchJoltWobble * 0.08);
      const swayPitch = Math.cos(elapsed * (breathFreq * 0.5)) * 0.015;
      _tmpEuler.set(swayPitch, 0, swayRoll, 'XYZ');
      _pitchRollQuat.setFromEuler(_tmpEuler);
      creatureLivingAnchor.quaternion.copy(_pitchRollQuat);

      // 4. Bioluminiscencia muy sutil para mantener contraste limpio en la criatura central
      const speakEnergy = current.isSpeaking ? 0.5 + 0.5 * Math.sin(elapsed * 8.2) : 0;
      const hasExternal = Boolean(customModelGroup || currentDinoRig);
      _colorAccent.set(current.accentGlowColor);
      bioLight.color.copy(_colorAccent);
      ringMat.color.copy(_colorAccent);
      orbMat.emissive.copy(_colorAccent);
      bioLight.intensity = 0.12 + heartBeat * 0.04 + feedPulseRef.current * 0.1 + speakEnergy * 0.06;
      rimLight.color.copy(_colorAccent);
      rimLight.intensity = hasExternal ? 0.65 : 0.75 + speakEnergy * 0.18;

      // Haz volumétrico sutil
      beamMat.opacity = hasExternal
        ? 0.015 + Math.sin(elapsed * 0.45) * 0.005
        : 0.025 + Math.sin(elapsed * 0.45) * 0.008;
      volumetricBeam.rotation.y = elapsed * 0.03;

      if (customModelGroup) {
        // Update GPU vertex shader uniforms cleanly in 0 allocations
        const u = organicGpuUniformsRef.current;
        u.uOrgTime.value = elapsed * (isRestingRef.current ? 0.55 : 1.0);
        u.uOrgHeart.value = heartBeat + feedPulseRef.current * 0.25;
        u.uOrgBreath.value = alveolarBreath;
        u.uOrgSwimAmp.value =
          (isRestingRef.current ? 0.016 : 0.044 + mindSnap.stress * 0.036 + speakEnergy * 0.025) *
          (current.archetype === 'serpentine' ||
          current.archetype === 'cephalopod' ||
          current.behaviorMode === 'float'
            ? 1.35
            : 1.0);
        u.uOrgFloatAmp.value = isRestingRef.current ? 0.01 : 0.022 + feedPulseRef.current * 0.012;

        const nextTier = current.mutationTier ?? Math.max(0, current.level - 1);
        if (
          nextTier !== lastMutationTier ||
          current.accentGlowColor !== lastMutationAccent
        ) {
          applyMutationToStoredMeshes(customModelGroup, storedMeshesRef.current, {
            mutationLevel: nextTier,
            accentHex: current.accentGlowColor,
            seed: current.sketchfabModel?.mutationSeed ?? current.seed,
            donorParts: chimeraDonorBankRef.current,
            organicUniforms: organicGpuUniformsRef.current,
          });
          lastMutationTier = nextTier;
          lastMutationAccent = current.accentGlowColor;
        }
        customMixer?.update(delta);
      } else if (currentDinoRig) {
        currentDinoRig.update(elapsed, delta);
      } else if (proceduralRigRef.current) {
        proceduralRigRef.current.update(
          elapsed,
          delta,
          toVisualState(current, activeGazeX, activeGazeY, mindSnap, {
            artisticStyle: activeStyle,
            textureSize: activeConfig.textureSize,
            lowDetailMode: activeConfig.envDetailLevel === 'low',
          })
        );
      }

      // 5. Desplazamiento orgánico calmado y giro fluido (lerp)
      const rotAlpha = 1 - Math.exp(-2.2 * delta);
      if (manualGuided) {
        _toTarget.copy(targetWaypoint).sub(creatureRoot.position);
        _toTarget.y = 0;
        const distToTarget = _toTarget.length();
        if (distToTarget > 0.08) {
          _step.copy(_toTarget).normalize().multiplyScalar(Math.min(distToTarget, delta * 0.45));
          creatureRoot.position.add(_step);
          const yaw = Math.atan2(_step.x, _step.z);
          _targetQuat.setFromAxisAngle(_upAxis, yaw);
          _creatureRotQuat.slerp(_targetQuat, rotAlpha);
          creatureRoot.quaternion.copy(_creatureRotQuat);
        }
      } else {
        const dx = mindSnap.posX - creatureRoot.position.x;
        const dz = mindSnap.posZ - creatureRoot.position.z;
        creatureRoot.position.x = mindSnap.posX;
        creatureRoot.position.z = mindSnap.posZ;
        if (Math.hypot(dx, dz) > 0.001) {
          const yaw = Math.atan2(dx, dz);
          _targetQuat.setFromAxisAngle(_upAxis, yaw);
          _creatureRotQuat.slerp(_targetQuat, rotAlpha);
          creatureRoot.quaternion.copy(_creatureRotQuat);
        }
      }
      creatureRoot.position.y = sampleEarthReliefHeight(creatureRoot.position.x, creatureRoot.position.z) - 0.194;

      // Sombra de contacto viva y dinámica según elevación, orientación y tamaño real de apoyo
      contactShadow.scale.set(
        creatureFootprintW * breathScaleXZ,
        creatureFootprintD * breathScaleXZ,
        1
      );
      contactMat.opacity = THREE.MathUtils.clamp(0.68 - Math.abs(creatureLivingAnchor.position.y) * 1.4, 0.38, 0.85);
      footShadowMat.opacity = THREE.MathUtils.clamp(0.88 - Math.abs(creatureLivingAnchor.position.y) * 1.6, 0.45, 0.94);

      // Onda de ecolocalización cuando la habilidad está desbloqueada
      if (mindSnap.unlockedSkills.includes(EvolutionarySkill.ECHOLOCATION) && !isRestingRef.current) {
        sonarRing.position.x = creatureRoot.position.x;
        sonarRing.position.z = creatureRoot.position.z;
        const p = mindSnap.sonarPulse;
        sonarRing.scale.setScalar(1 + p * 4.2);
        sonarMat.color.set(
          mindSnap.action === AutonomousAction.FLEE_FROM_THREAT ? '#f43f5e' : current.accentGlowColor
        );
        sonarMat.opacity = (1 - p) * 0.42;
      } else {
        sonarMat.opacity = 0;
      }

      if (worldRigRef.current) {
        worldRigRef.current.update(
          elapsed,
          delta,
          ecosystemRef.current?.globalTension ?? 50,
          speakEnergy
        );
      }

      // 6. Esporas bio-lumiscentes con movimiento Browniano escalado por calidad adaptativa
      const positions = sporeGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < activeSporeCount; i++) {
        const idx = i * 3;
        const phase = sporePhases[i];
        positions[idx] += Math.sin(elapsed * 0.6 + phase) * 0.004;
        positions[idx + 1] += sporeSpeeds[i] * delta * 0.42;
        positions[idx + 2] += Math.cos(elapsed * 0.5 + phase) * 0.004;
        if (positions[idx + 1] > 4.6) {
          positions[idx + 1] = 0.35;
          positions[idx] = (Math.random() - 0.5) * 12.5;
          positions[idx + 2] = (Math.random() - 0.5) * 12.5;
        }
      }
      sporeGeo.attributes.position.needsUpdate = true;
      sporeMat.color.copy(_colorAccent);
      sporeMat.opacity = 0.65 + Math.sin(elapsed * 1.8) * 0.15;

      if (!isOrbitDragging) {
        _camGoal.set(creatureRoot.position.x * 0.18, 1.0, creatureRoot.position.z * 0.18);
        if (controls.target.distanceTo(_camGoal) > 0.012) {
          controls.target.lerp(_camGoal, 1 - Math.exp(-1.8 * delta));
        }
        if (presetMovePendingRef.current) {
          if (camera.position.distanceTo(_presetTargetPos) > 0.04) {
            camera.position.lerp(_presetTargetPos, 1 - Math.exp(-3.2 * delta));
          } else {
            presetMovePendingRef.current = false;
          }
        }
      }
      controls.update();

      if (vignettePass && vignettePass.enabled) {
        vignettePass.uniforms.uTime.value = elapsed;
      }
      if (spatialPass) {
        spatialPass.uniforms.uTime.value = elapsed;
      }

      if (composer && activeConfig.postProcessingEnabled) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      const frameElapsedMs = Math.max(delta * 1000, performance.now() - frameStartMs);
      const evalResult = neuralGraphicsCore.recordFrameAndEvaluate(frameElapsedMs, lastW, lastH);
      autonomousGameDirector.reportFrameTelemetry(
        {
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          cpuRenderMs: frameElapsedMs,
        },
        delta
      );
      if (evalResult.changed) {
        applyQualityToPipeline(evalResult.effectiveConfig, activeStyle);
      }

      scheduleNextFrame();
    }

    tick();

    return () => {
      disposed = true;
      initialWorldSigRef.current = null;
      sceneRef.current = null;
      unsubscribeGraphics();
      lifecycleManager.dispose();
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRaf);
      clearTimeout(frameId);
      ro.disconnect();
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      foodOrbs.forEach((orb) => scene.remove(orb.mesh));
      orbGeo.dispose();
      orbMat.dispose();
      clearAndDisposeActiveCreatureGroup();
      chimeraDonorBankRef.current.forEach((d) => d.dispose());
      chimeraDonorBankRef.current = [];
      storedMeshesRef.current = [];
      disposeWorldEnvironmentRig(worldRigRef.current, scene);
      worldRigRef.current = null;
      beamGeo.dispose();
      beamMat.dispose();
      beamTex.dispose();
      sonarGeo.dispose();
      sonarMat.dispose();
      sporeGeo.dispose();
      sporeMat.dispose();
      sporeTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      earthTextures.colorMap.dispose();
      earthTextures.roughnessMap.dispose();
      earthTextures.bumpMap.dispose();
      pebbleGeo.dispose();
      pebbleMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      contactTex.dispose();
      footShadowGeo.dispose();
      footShadowMat.dispose();
      neuralGraphicsCore.memoryManager.releaseTexture(envTexture);
      composer?.dispose();
      renderer.dispose();
      if (canvasEl.parentElement === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  const worldSignature = [
    worldNodes.map((n) => `${n.id}:${n.scale}:${n.primaryHex}`).join('|'),
    offspring.map((o) => o.id).join('|'),
    quantumModules.join('|'),
    defenseSystems.map((d) => `${d.id}:${d.level}:${d.active ? 1 : 0}`).join('|'),
    String(worldArenaRadius ?? ecosystem?.worldArenaRadius ?? 8.6),
    String(worldExpansionTier ?? ecosystem?.worldExpansionTier ?? 1),
    inLimbo ? '1' : '0',
    String(state.accentGlowColor),
    ecosystem?.lastSupervisorCycleIso || '',
    ecosystem?.dangerousCreatures.map((d) => `${d.id}:${d.isEvaded ? 1 : 0}`).join('|') || '',
    ecosystem?.consciousEntities.map((e) => e.id).join('|') || '',
    ecosystem?.communities.map((c) => `${c.id}:${c.population}`).join('|') || '',
    directorWorldSig,
  ].join('::');

  const initialWorldSigRef = useRef<string | null>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (initialWorldSigRef.current === null) {
      initialWorldSigRef.current = worldSignature;
      return;
    }
    if (initialWorldSigRef.current === worldSignature) return;
    initialWorldSigRef.current = worldSignature;

    disposeWorldEnvironmentRig(worldRigRef.current, scene);
    const gfxSnap = neuralGraphicsCore.getSnapshot();
    const dirSnap = autonomousGameDirector.getSnapshot();
    const nextWorldRig = buildWorldEnvironmentRig(
      worldNodes,
      offspring,
      quantumModules,
      inLimbo,
      0,
      state.accentGlowColor,
      ecosystem,
      {
        worldArenaRadius,
        worldExpansionTier,
        defenseSystems,
        worldGraphics: {
          particleDensity: gfxSnap.effectiveConfig.particleDensity,
          detailLevel: gfxSnap.effectiveConfig.envDetailLevel,
          volumetricsEnabled: gfxSnap.effectiveConfig.volumetricsEnabled,
          artisticStyle: gfxSnap.preferences.artisticStyle,
          directorBlueprint: dirSnap.world,
          lodDistanceBias: dirSnap.styleDirectives.lodDistanceBias,
        },
      }
    );
    nextWorldRig.root.position.y = 1.81;
    worldRigRef.current = nextWorldRig;
    scene.add(nextWorldRig.root);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = dirSnap.world.fogDensity;
    }
  }, [worldSignature]);

  return (
    <div className={`relative w-full h-full min-h-[340px] select-none overflow-hidden ${className}`}>
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {glbError && (
        <div className="pointer-events-none absolute top-3 left-3 z-10 bg-[#11131B]/95 border border-amber-500/40 rounded-lg px-3 py-1.5 text-[11px] text-amber-200">
          {glbError}
        </div>
      )}
      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07080C] text-center p-6">
          <p className="font-serif text-xl text-[#D4AF37]">Contexto gráfico en reposo</p>
          <p className="text-sm text-zinc-400 mt-2">
            La GPU móvil está restaurando la escena automáticamente.
          </p>
        </div>
      )}
    </div>
  );
};
