import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GraphicsLifecycleManager } from '../graphics/GraphicsLifecycleManager';
import { autonomousGameDirector } from '../graphics/director/AutonomousGameDirector';
import {
  neuralGraphicsCore,
  SpatialReconstructionShader,
} from '../graphics/NeuralGraphicsCore';
import type { ArtisticStyleMode, GraphicsQualityConfig } from '../graphics/GraphicsProfileManager';
import { buildHomunculusRig, disposeHomunculusRig, type HomunculusRig } from '../three/creatureBuilder';
import {
  buildCreatureVisualState,
  buildRealistHomunculusRig,
  type BuiltCreatureRig,
  type CreatureVisualState,
} from '../three/realistCreatureRig';
import {
  buildWorldEnvironmentRig,
  disposeWorldEnvironmentRig,
  type WorldEnvironmentRig,
} from '../three/worldBuilder';
import {
  HomunculusMaster3D,
  type CreatureArchetype,
  type Homunculus3DState,
} from './HomunculusMaster3D';
import { isDinosaurSpecies } from '../three/dinosaurProceduralBuilder';
import type { LoadedSketchfabEvolutionModel } from '../services/sketchfabService';
import {
  AutonomousCreatureMind,
  buildSensoryInputFromWorld,
  type AutonomousMindSnapshot,
} from '../engine/autonomousMindEngine';
import type {
  BioFormBlueprint,
  CreatureAttributes,
  DefenseSystemEntry,
  EcosystemSupervisorState,
  EvolutionStage,
  IdentityTraits,
  MorphologyParams,
  OffspringEntity,
  WorldStructureNode,
} from '../types/homunculus';

interface HomunculusCanvasProps {
  morphology: MorphologyParams;
  stage: EvolutionStage;
  bioForm?: BioFormBlueprint | null;
  formInstability?: number;
  worldNodes?: WorldStructureNode[];
  offspring?: OffspringEntity[];
  quantumModules?: string[];
  defenseSystems?: DefenseSystemEntry[];
  worldArenaRadius?: number;
  worldExpansionTier?: number;
  attributes?: CreatureAttributes;
  traits?: IdentityTraits;
  level?: number;
  biomass?: number;
  digestedCount?: number;
  isMuted?: boolean;
  renderMode?: 'anatomical' | 'organic' | 'arena';
  customGlbUrl?: string | null;
  sketchfabModel?: LoadedSketchfabEvolutionModel | null;
  mutationTier?: number;
  inLimbo?: boolean;
  isResting?: boolean;
  isSpeaking?: boolean;
  externalGaze?: { x: number; y: number } | null;
  onCreatureTap?: () => void;
  onMindSnapshot?: (snap: AutonomousMindSnapshot) => void;
  onSketchfabLoadFailed?: () => void;
  className?: string;
  compact?: boolean;
  cameraPreset?: 'front' | 'orbit' | 'top' | 'close' | 'world';
  ecosystem?: EcosystemSupervisorState;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _axis = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _targetCam = new THREE.Vector3();
const _bgColor = new THREE.Color('#07080C');
const _tintColor = new THREE.Color();

function styleModeToInt(style: ArtisticStyleMode): number {
  if (style === 'retro_ps1') return 1;
  if (style === 'stylized_next_gen') return 2;
  return 0;
}

function createContactShadowTexture(valence: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  if (valence < -0.15) {
    grad.addColorStop(0, 'rgba(139, 92, 246, 0.42)');
    grad.addColorStop(0.45, 'rgba(20, 184, 166, 0.2)');
  } else {
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
    grad.addColorStop(0.45, 'rgba(212, 175, 55, 0.2)');
  }
  grad.addColorStop(1, 'rgba(7, 8, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CanvasVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uDarkness: { value: 0.38 },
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
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec2 uv = (vUv - 0.5) * 1.9;
      float vig = clamp(1.0 - dot(uv, uv) * uDarkness * 0.44, 0.58, 1.0);
      gl_FragColor = vec4(texel.rgb * vig, texel.a);
    }
  `,
};

export function HomunculusCanvas(props: HomunculusCanvasProps) {
  const isDino = Boolean(
    isDinosaurSpecies(props.bioForm?.id || props.bioForm?.commonName)
  );
  if (props.renderMode === 'arena' || props.customGlbUrl || props.sketchfabModel || isDino) {
    const visual = buildCreatureVisualState({
      morphology: props.morphology,
      stage: props.stage,
      bioForm: props.bioForm,
      attributes: props.attributes,
      level: props.level,
      biomass: props.biomass,
      isSpeaking: props.isSpeaking,
      isMuted: props.isMuted,
      isResting: props.isResting,
      inLimbo: props.inLimbo,
    });
    const archetype: CreatureArchetype =
      visual.archetype === 'arthropod' ? 'arthropod_extinct' : visual.archetype;
    const masterState: Homunculus3DState = {
      seed: visual.seed,
      level: visual.level,
      biomass: visual.biomass,
      archetype,
      surface: visual.pattern,
      primaryColor: visual.primaryColor,
      secondaryColor: visual.secondaryColor,
      accentGlowColor: visual.accentGlowColor,
      bodyScale: visual.bodyScale,
      limbCount: visual.limbCount,
      appendageLength: visual.appendageLength,
      behaviorMode: visual.behaviorMode,
      isSpeaking: visual.isSpeaking,
      isMuted: visual.isMuted,
      customGlbUrl: props.customGlbUrl || undefined,
      sketchfabModel: props.sketchfabModel || null,
      mutationTier: props.mutationTier,
      bioFormId: props.bioForm?.id,
      bioFormName: props.bioForm?.commonName,
    };
    return (
      <HomunculusMaster3D
        state={masterState}
        bioForm={props.bioForm}
        feedSignal={props.digestedCount ?? 0}
        ecosystem={props.ecosystem}
        traits={props.traits}
        worldNodes={props.worldNodes}
        offspring={props.offspring}
        quantumModules={props.quantumModules}
        defenseSystems={props.defenseSystems}
        worldArenaRadius={props.worldArenaRadius}
        worldExpansionTier={props.worldExpansionTier}
        inLimbo={props.inLimbo}
        isResting={props.isResting}
        externalGaze={props.externalGaze}
        cameraPreset={props.cameraPreset}
        onCreatureTap={props.onCreatureTap}
        onMindSnapshot={props.onMindSnapshot}
        onSketchfabLoadFailed={props.onSketchfabLoadFailed}
        className={props.className}
      />
    );
  }

  return <ProceduralHomunculusCanvas {...props} />;
}

function ProceduralHomunculusCanvas({
  morphology,
  stage,
  bioForm = null,
  formInstability = 0,
  worldNodes = [],
  offspring = [],
  quantumModules = [],
  defenseSystems = [],
  worldArenaRadius,
  worldExpansionTier,
  attributes,
  traits,
  level = 1,
  biomass = 0,
  digestedCount = 0,
  isMuted = false,
  renderMode = 'anatomical',
  inLimbo = false,
  isResting = false,
  isSpeaking = false,
  externalGaze = null,
  onCreatureTap,
  onMindSnapshot,
  className = '',
  compact = false,
  cameraPreset = 'front',
  ecosystem,
}: HomunculusCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const rigRef = useRef<HomunculusRig | null>(null);
  const realistRigRef = useRef<BuiltCreatureRig | null>(null);
  const worldRigRef = useRef<WorldEnvironmentRig | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const pulseBoostRef = useRef<number>(0);
  const metamorphosisRef = useRef<number>(1.0);
  const prevDigestedRef = useRef<number>(digestedCount);
  const renderModeRef = useRef<'anatomical' | 'organic' | 'arena'>(renderMode);
  const visualStateRef = useRef<CreatureVisualState>(
    buildCreatureVisualState({
      morphology,
      stage,
      bioForm,
      attributes,
      level,
      biomass,
      isSpeaking,
      isMuted,
      isResting,
      inLimbo,
    })
  );
  const isSpeakingRef = useRef<boolean>(isSpeaking);
  const isRestingRef = useRef<boolean>(isResting);
  const inLimboRef = useRef<boolean>(inLimbo);
  const formInstabilityRef = useRef<number>(formInstability);
  const bioFormRef = useRef<BioFormBlueprint | null>(bioForm);
  const gazeTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const externalGazeRef = useRef<{ x: number; y: number } | null>(externalGaze);
  const lastPointerMoveAtRef = useRef<number>(0);
  const presetTargetRef = useRef<THREE.Vector3 | null>(null);
  const onTapRef = useRef(onCreatureTap);
  const onMindSnapshotRef = useRef(onMindSnapshot);
  const ecosystemRef = useRef<EcosystemSupervisorState | undefined>(ecosystem);
  const offspringRef = useRef<OffspringEntity[]>(offspring);
  const mindRef = useRef<AutonomousCreatureMind>(new AutonomousCreatureMind(level));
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
    autonomousGameDirector.reportAudioState(Boolean(isMuted));
    autonomousGameDirector.reportCreatureTelemetry({
      stage,
      bioFormName: bioForm?.commonName || null,
      level,
      biomass,
      isResting,
      isSpeaking,
      traits,
    });
  }, [bioForm?.commonName, biomass, isMuted, isResting, isSpeaking, level, stage, traits]);

  useEffect(() => {
    externalGazeRef.current = externalGaze;
  }, [externalGaze]);

  useEffect(() => {
    ecosystemRef.current = ecosystem;
  }, [ecosystem]);

  useEffect(() => {
    offspringRef.current = offspring;
  }, [offspring]);

  useEffect(() => {
    onTapRef.current = onCreatureTap;
  }, [onCreatureTap]);

  useEffect(() => {
    onMindSnapshotRef.current = onMindSnapshot;
  }, [onMindSnapshot]);

  useEffect(() => {
    mindRef.current.syncLevelAndWeights(level, {
      curiosityWeight: traits ? Math.min(1, Math.max(0.1, traits.curiosity / 100)) : undefined,
      cautionWeight: traits ? Math.min(1, Math.max(0.1, traits.prudence / 100)) : undefined,
      sociabilityWeight: traits
        ? Math.min(1, Math.max(0.1, (traits.sociability + traits.empathy) / 200))
        : undefined,
      bioluminescence: Math.min(1, 0.35 + biomass / 140),
    });
  }, [level, biomass, traits]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isRestingRef.current = isResting;
  }, [isResting]);

  useEffect(() => {
    inLimboRef.current = inLimbo;
  }, [inLimbo]);

  useEffect(() => {
    formInstabilityRef.current = formInstability;
  }, [formInstability]);

  useEffect(() => {
    bioFormRef.current = bioForm;
  }, [bioForm]);

  useEffect(() => {
    renderModeRef.current = renderMode;
  }, [renderMode]);

  useEffect(() => {
    visualStateRef.current = buildCreatureVisualState({
      morphology,
      stage,
      bioForm,
      attributes,
      level,
      biomass,
      isSpeaking,
      isMuted,
      isResting,
      inLimbo,
    });
  }, [morphology, stage, bioForm, attributes, level, biomass, isSpeaking, isMuted, isResting, inLimbo]);

  useEffect(() => {
    if (digestedCount > prevDigestedRef.current) {
      pulseBoostRef.current = 1.45;
      realistRigRef.current?.triggerFeedPulse(1.5);
    }
    prevDigestedRef.current = digestedCount;
  }, [digestedCount]);

  useEffect(() => {
    if (!cameraRef.current) return;
    if (inLimbo) {
      _targetCam.set(0, 0.45, compact ? 5.6 : 4.9);
    } else if (cameraPreset === 'front') {
      _targetCam.set(0, 0.25, compact ? 5.8 : 5.1);
    } else if (cameraPreset === 'orbit') {
      _targetCam.set(3.6, 1.3, 4.4);
    } else if (cameraPreset === 'top') {
      _targetCam.set(0.2, 5.8, 3.9);
    } else if (cameraPreset === 'close') {
      _targetCam.set(0, 0.35, 3.2);
    } else if (cameraPreset === 'world') {
      _targetCam.set(0, 2.8, 8.5);
    }
    presetTargetRef.current = _targetCam.clone();
  }, [cameraPreset, compact, inLimbo]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initialSnap = neuralGraphicsCore.getSnapshot();
    const initialCfg = initialSnap.effectiveConfig;
    const isSoftwareGl =
      initialSnap.capabilities.isSoftwareRenderer || !initialSnap.capabilities.webgl2Supported;
    const width = Math.max(240, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    const isMobile = initialSnap.capabilities.isMobileViewport;
    neuralGraphicsCore.updateInternalResolution(width, height);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07080C');
    scene.fog = new THREE.FogExp2('#07080C', 0.045);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.35, compact ? 7.8 : 7.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: initialCfg.antialias && !isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const initialDpr = Math.min(window.devicePixelRatio || 1, initialCfg.maxPixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure =
      initialSnap.preferences.artisticStyle === 'stylized_next_gen' ? 1.24 : 1.18;
    renderer.setPixelRatio(initialDpr);
    renderer.setSize(
      Math.max(160, Math.round(width * initialCfg.resolutionScale)),
      Math.max(160, Math.round(height * initialCfg.resolutionScale)),
      false
    );
    renderer.shadowMap.enabled = initialCfg.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    const canvasEl = renderer.domElement;
    canvasEl.style.width = '100%';
    canvasEl.style.height = '100%';
    canvasEl.style.display = 'block';
    canvasEl.style.touchAction = 'none';
    canvasEl.style.imageRendering =
      initialSnap.preferences.artisticStyle === 'retro_ps1' ? 'pixelated' : 'auto';
    container.appendChild(canvasEl);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    neuralGraphicsCore.memoryManager.trackTexture(envTex, 'canvas-env');
    scene.environment = envTex;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight(0x8fa8ff, 0x160f29, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf6d58e, 2.0);
    keyLight.position.set(3.5, 4.8, 3.8);
    keyLight.castShadow = initialCfg.shadowsEnabled;
    const shadowSize = Math.min(initialCfg.shadowMapSize, isMobile ? 1024 : 2048);
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 2.6, 16, 1.5);
    rimLight.position.set(-3.2, 1.6, -2.8);
    scene.add(rimLight);

    const abyssLight = new THREE.PointLight(0x8b5cf6, 1.7, 14, 1.5);
    abyssLight.position.set(2.8, -1.4, -2.5);
    scene.add(abyssLight);

    let keySoftbox: THREE.RectAreaLight | null = null;
    let rimSoftbox: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      keySoftbox = new THREE.RectAreaLight(0xfff4e2, 3.0, 4.8, 2.8);
      keySoftbox.position.set(2.6, 4.2, 3.2);
      keySoftbox.lookAt(0, 0.2, 0);
      keySoftbox.visible = initialCfg.softboxesEnabled;
      scene.add(keySoftbox);

      rimSoftbox = new THREE.RectAreaLight(0x38bdf8, 2.1, 4.2, 2.5);
      rimSoftbox.position.set(-3.4, 2.1, -3.0);
      rimSoftbox.lookAt(0, 0.15, 0);
      rimSoftbox.visible = initialCfg.softboxesEnabled;
      scene.add(rimSoftbox);
    }

    const shadowTex = createContactShadowTexture(morphology.emotionalValence ?? 0);
    const shadowPlaneGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.61;
    scene.add(shadowPlane);

    const controls = new OrbitControls(camera, canvasEl);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.0;
    controls.maxDistance = 18.0;
    controls.target.set(0, 0.14, 0);
    controls.addEventListener('start', () => {
      presetTargetRef.current = null;
    });
    controlsRef.current = controls;

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), initialCfg.maxAnisotropy);
    if (renderModeRef.current === 'organic') {
      visualStateRef.current.artisticStyle = initialSnap.preferences.artisticStyle;
      visualStateRef.current.textureSize = initialCfg.textureSize;
      visualStateRef.current.lowDetailMode = initialCfg.envDetailLevel === 'low';
      const initialRealist = buildRealistHomunculusRig(visualStateRef.current, maxAniso);
      realistRigRef.current = initialRealist;
      scene.add(initialRealist.root);
    } else {
      const initialRig = buildHomunculusRig(morphology, stage, maxAniso, bioFormRef.current, {
        level,
        attributes,
      });
      rigRef.current = initialRig;
      scene.add(initialRig.root);
    }

    const initialDirSnap = autonomousGameDirector.getSnapshot();
    const initialWorldRig = buildWorldEnvironmentRig(
      worldNodes,
      offspring,
      quantumModules,
      inLimbo,
      morphology.emotionalValence ?? 0,
      morphology.worldTintHex,
      ecosystem,
      {
        worldArenaRadius,
        worldExpansionTier,
        defenseSystems,
        worldGraphics: {
          particleDensity: initialCfg.particleDensity,
          detailLevel: initialCfg.envDetailLevel,
          volumetricsEnabled: initialCfg.volumetricsEnabled,
          artisticStyle: initialSnap.preferences.artisticStyle,
          directorBlueprint: initialDirSnap.world,
          lodDistanceBias: initialDirSnap.styleDirectives.lodDistanceBias,
        },
      }
    );
    worldRigRef.current = initialWorldRig;
    scene.add(initialWorldRig.root);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = initialDirSnap.world.fogDensity;
    }

    metamorphosisRef.current = 1.0;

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
        0.76
      );
      bloomPass.enabled = initialCfg.postProcessingEnabled && initialCfg.bloomEnabled;
      composer.addPass(bloomPass);
      vignettePass = new ShaderPass(CanvasVignetteShader);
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
        initialSnap.preferences.artisticStyle
      );
      composer.addPass(spatialPass);
      composer.addPass(new OutputPass());
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      gazeTargetRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      gazeTargetRef.current.y = -(((e.clientY - rect.top) / rect.height) - 0.5) * 2;
      lastPointerMoveAtRef.current = performance.now();
    };
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const activeRoot = realistRigRef.current?.root || rigRef.current?.root;
      if (dist > 8 || !activeRoot) return;
      const rect = canvasEl.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(activeRoot, true);
      if (hits.length > 0) {
        pulseBoostRef.current = 1.0;
        realistRigRef.current?.triggerFeedPulse(1.0);
        onTapRef.current?.();
      }
    };
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointerup', onPointerUp);

    let disposed = false;
    let frameId = 0;
    let resizeRafId = 0;
    let lastW = width;
    let lastH = height;
    const clock = new THREE.Clock();
    let activeConfig: GraphicsQualityConfig = initialCfg;
    let activeStyle: ArtisticStyleMode = initialSnap.preferences.artisticStyle;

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

      if (composer) {
        composer.setPixelRatio(dpr);
        composer.setSize(scaledW, scaledH);
      }
      if (bloomPass) {
        bloomPass.enabled = cfg.postProcessingEnabled && cfg.bloomEnabled && style !== 'retro_ps1';
        bloomPass.strength = cfg.bloomStrength;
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
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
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

    function tick() {
      if (disposed || lifecycleManager.isSuspended()) return;
      const frameStartMs = performance.now();
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const rig = rigRef.current;
      const realistRig = realistRigRef.current;
      const worldRig = worldRigRef.current;
      const resting = isRestingRef.current;
      const limboActive = inLimboRef.current;
      const timeScale = resting ? 0.36 : limboActive ? 1.2 : 1.0;

      const sensors = buildSensoryInputFromWorld({
        creatureX: 0,
        creatureZ: 0,
        arenaRadius: 7.5,
        ecosystem: ecosystemRef.current,
        offspring: offspringRef.current,
        noveltyHint: 0.45 + Math.sin(elapsed * 0.2) * 0.2,
      });
      const mindSnap = mindRef.current.thinkAndAct(delta, elapsed, sensors, {
        allowLocomotion: false,
        isResting: resting,
      });

      if (elapsed - lastMindEmitAt > 0.75) {
        lastMindEmitAt = elapsed;
        autonomousGameDirector.reportCreatureTelemetry({
          stage,
          bioFormName: bioFormRef.current?.commonName || null,
          level,
          biomass,
          isResting: resting,
          isSpeaking: isSpeakingRef.current,
          mindSnap,
        });
        onMindSnapshotRef.current?.(mindSnap);
      }

      const pointerFresh = performance.now() - lastPointerMoveAtRef.current < 3500;
      const activeGazeX = pointerFresh
        ? gazeTargetRef.current.x
        : externalGazeRef.current?.x ?? gazeTargetRef.current.x;
      const activeGazeY = pointerFresh
        ? gazeTargetRef.current.y
        : externalGazeRef.current?.y ?? gazeTargetRef.current.y;
      const voicePulse = isSpeakingRef.current ? 0.5 + 0.5 * Math.sin(elapsed * 8.6) : 0;
      rimLight.intensity = 2.4 + voicePulse * 1.15;
      abyssLight.intensity = 1.65 + voicePulse * 0.75;

      if (realistRig) {
        visualStateRef.current.gazeX = activeGazeX;
        visualStateRef.current.gazeY = activeGazeY;
        visualStateRef.current.gpuSkillFlags = mindSnap.gpuSkillFlags;
        visualStateRef.current.bioluminescence = mindSnap.bioluminescenceBoost + voicePulse * 0.22;
        visualStateRef.current.mimicryFactor = mindSnap.mimicryFactor;
        visualStateRef.current.mindStress = mindSnap.stress;
        visualStateRef.current.artisticStyle = activeStyle;
        visualStateRef.current.textureSize = activeConfig.textureSize;
        visualStateRef.current.lowDetailMode = activeConfig.envDetailLevel === 'low';
        realistRig.update(elapsed * timeScale, delta, visualStateRef.current);
      } else if (rig) {
        const speakingBoost = isSpeakingRef.current ? 0.35 + Math.abs(Math.sin(elapsed * 9.5)) * 0.45 : 0;
        const instability = THREE.MathUtils.clamp(formInstabilityRef.current, 0, 1);
        const pulse = Math.max(pulseBoostRef.current, speakingBoost, instability * 0.65, mindSnap.stress * 0.35);
        pulseBoostRef.current = THREE.MathUtils.damp(pulseBoostRef.current, 0, 2.8, delta);

        const meta = metamorphosisRef.current;
        if (meta > 0.005) {
          metamorphosisRef.current = THREE.MathUtils.damp(meta, 0, 2.2, delta);
          const prog = 1 - meta;
          rig.root.scale.setScalar(0.58 + prog * 0.42);
          rig.metamorphosisRing.scale.setScalar(0.7 + (1 - prog) * 1.9);
          (rig.metamorphosisRing.material as THREE.MeshBasicMaterial).opacity = meta * 0.72;
        } else {
          const gentlePulse =
            instability > 0.25 ? Math.sin(elapsed * 3.2) * 0.012 * instability : 0;
          rig.root.scale.setScalar(1.0 + gentlePulse);
          (rig.metamorphosisRing.material as THREE.MeshBasicMaterial).opacity =
            instability > 0.4 ? (Math.sin(elapsed * 4.0) * 0.5 + 0.5) * instability * 0.38 : 0;
        }

        rig.shaderUniforms.uTime.value = elapsed * timeScale;
        rig.shaderUniforms.uPulse.value = resting ? pulse * 0.3 : pulse;
        rig.shaderUniforms.uSkillFlags.value = mindSnap.gpuSkillFlags;
        rig.shaderUniforms.uBioluminescence.value = mindSnap.bioluminescenceBoost;

        const hoverAmp = rig.locomotionMode === 'fly' ? 0.18 : rig.locomotionMode === 'swim' ? 0.11 : 0.075;
        rig.root.position.y = Math.sin(elapsed * 1.35 * timeScale) * (resting ? 0.04 : hoverAmp);
        rig.root.position.x = 0;

        if (rig.bodyPlan === 'homunculus_base') {
          rig.coreMesh.rotation.y = Math.sin(elapsed * 0.38 * timeScale) * 0.16;
        } else if (rig.locomotionMode === 'swim') {
          rig.root.rotation.y = Math.sin(elapsed * 1.4 * timeScale) * 0.14;
        } else {
          rig.root.rotation.y = Math.sin(elapsed * 0.45 * timeScale) * 0.12;
        }

        // Autonomous free-will micro-gestures & organic emotional swaying
        const freeWillSwayX = Math.sin(elapsed * 0.65) * 0.045 + Math.sin(elapsed * 1.9) * 0.015;
        const freeWillSwayZ = Math.cos(elapsed * 0.5) * 0.038;
        rig.root.rotation.x = THREE.MathUtils.damp(rig.root.rotation.x, freeWillSwayX, 4, delta);
        rig.root.rotation.z = THREE.MathUtils.damp(rig.root.rotation.z, freeWillSwayZ, 4, delta);

        const heartScale = 1 + Math.sin(elapsed * 2.6 * timeScale) * 0.09 + pulse * 0.32;
        rig.innerHeart.scale.setScalar(heartScale);

        rig.crownGroup.rotation.y += delta * (0.28 + pulse * 1.6) * timeScale;
        rig.crownGroup.rotation.z = Math.sin(elapsed * 0.55 * timeScale) * 0.09;

        for (let i = 0; i < rig.spireNodes.length; i++) {
          const sp = rig.spireNodes[i];
          sp.mesh.rotation.x = sp.baseRotX + Math.sin(elapsed * 1.6 * timeScale + sp.phase) * 0.06 - pulse * 0.12;
          sp.mesh.rotation.z = sp.baseRotZ + Math.cos(elapsed * 1.2 * timeScale + sp.phase) * 0.04;
        }

        // Biomechanical wing flapping / swimming lobes
        for (let i = 0; i < rig.wingNodes.length; i++) {
          const w = rig.wingNodes[i];
          const flapSpeed = rig.locomotionMode === 'fly' ? 5.2 : 3.2;
          const flapAmp = rig.locomotionMode === 'fly' ? 0.48 : 0.24;
          w.pivot.rotation.z = w.baseRotZ + w.side * Math.sin(elapsed * flapSpeed * timeScale + w.phase) * flapAmp;
        }

        // Biomechanical bipedal / quadruped / humanoid limb stride & arm gesture
        for (let i = 0; i < rig.limbNodes.length; i++) {
          const limb = rig.limbNodes[i];
          const strideFreq = rig.locomotionMode === 'humanoid' ? 1.8 : 2.8;
          const strideAmp = rig.locomotionMode === 'humanoid' && limb.isFront ? 0.18 : 0.26;
          limb.pivot.rotation.x = limb.baseRotX + Math.sin(elapsed * strideFreq * timeScale + limb.phase) * strideAmp;
          if (rig.locomotionMode === 'humanoid' && limb.isFront) {
            limb.pivot.rotation.z = limb.side * (0.14 + Math.sin(elapsed * 1.2 + limb.phase) * 0.06);
          }
        }

        if (rig.tailPivot) {
          if (rig.locomotionMode === 'swim') {
            rig.tailPivot.rotation.y = Math.sin(elapsed * 3.8 * timeScale) * 0.34;
          } else {
            rig.tailPivot.rotation.y = Math.sin(elapsed * 1.6 * timeScale) * 0.18;
            rig.tailPivot.rotation.x = Math.cos(elapsed * 1.1 * timeScale) * 0.06;
          }
        }

        if (rig.neckPivot) {
          rig.neckPivot.rotation.x = Math.sin(elapsed * 1.2 * timeScale) * 0.08;
          rig.neckPivot.rotation.y = THREE.MathUtils.clamp(activeGazeX, -1, 1) * 0.22;
        }

        const gx = THREE.MathUtils.clamp(activeGazeX, -1, 1);
        const gy = THREE.MathUtils.clamp(activeGazeY, -1, 1);
        for (let i = 0; i < rig.eyeNodes.length; i++) {
          const eye = rig.eyeNodes[i];
          const blinkCycle = (elapsed + eye.blinkOffset) % 5.8;
          const isBlinking = resting || blinkCycle > 5.62;
          const blinkScaleY = isBlinking ? 0.12 : 1.0;
          eye.group.scale.y = THREE.MathUtils.damp(eye.group.scale.y, blinkScaleY, 18, delta);
          eye.group.rotation.y = THREE.MathUtils.damp(eye.group.rotation.y, resting ? 0 : gx * 0.28, 6, delta);
          eye.group.rotation.x = THREE.MathUtils.damp(eye.group.rotation.x, resting ? 0.15 : -gy * 0.22, 6, delta);
        }

        for (let i = 0; i < rig.tendrils.length; i++) {
          const td = rig.tendrils[i];
          const primaryWave = Math.sin(elapsed * td.speedMult * timeScale + td.phase);
          const secondaryWave = Math.cos(elapsed * (td.speedMult * 1.45) * timeScale + td.phase - 0.8);
          td.rootPivot.rotation.z = td.baseRotZ + primaryWave * (0.09 + pulse * 0.06);
          td.rootPivot.rotation.x = secondaryWave * 0.055;
          td.distalPivot.rotation.z =
            Math.sin(elapsed * (td.speedMult * 1.8) * timeScale + td.phase - 1.2) * (0.16 + pulse * 0.08);
          td.distalPivot.rotation.x = Math.cos(elapsed * (td.speedMult * 1.3) * timeScale + td.phase) * 0.11;
        }

        for (let i = 0; i < rig.particleSeeds.length; i++) {
          const p = rig.particleSeeds[i];
          const a = p.angle + elapsed * p.speed * timeScale;
          const r = p.radius + pulse * 0.25 + meta * 0.65;
          _pos.set(Math.cos(a) * r, p.yOffset + Math.sin(elapsed * timeScale + i) * 0.13, Math.sin(a) * r);
          _axis.copy(_pos).normalize();
          _quat.setFromAxisAngle(_axis, elapsed * 0.55 * timeScale);
          _scale.setScalar(p.scale * (1 + pulse * 0.45));
          _mat4.compose(_pos, _quat, _scale);
          rig.particlesMesh.setMatrixAt(i, _mat4);
        }
        rig.particlesMesh.instanceMatrix.needsUpdate = true;
      }

      if (worldRig) {
        worldRig.update(
          elapsed * timeScale,
          delta,
          ecosystemRef.current?.globalTension ?? 50,
          voicePulse
        );
      }

      if (presetTargetRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, presetTargetRef.current.x, 4.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, presetTargetRef.current.y, 4.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, presetTargetRef.current.z, 4.5, delta);
        if (camera.position.distanceTo(presetTargetRef.current) < 0.03) {
          presetTargetRef.current = null;
        }
      }

      controls.update();
      if (spatialPass) {
        spatialPass.uniforms.uTime.value = elapsed;
      }
      if (composer && activeConfig.postProcessingEnabled) composer.render();
      else renderer.render(scene, camera);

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
      unsubscribeGraphics();
      lifecycleManager.dispose();
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(frameId);
      ro.disconnect();
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      if (composer) composer.dispose();
      disposeHomunculusRig(rigRef.current, scene);
      if (realistRigRef.current) {
        scene.remove(realistRigRef.current.root);
        realistRigRef.current.dispose();
        realistRigRef.current = null;
      }
      disposeWorldEnvironmentRig(worldRigRef.current, scene);
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      shadowTex.dispose();
      neuralGraphicsCore.memoryManager.releaseTexture(envTex);
      renderer.dispose();
      if (canvasEl.parentElement === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  const attributeTier =
    Math.floor(((attributes?.mutability ?? 12) + (attributes?.lucidity ?? 12)) / 10) +
    Math.floor((attributes?.resilience ?? 12) / 12) * 100;

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;

    disposeHomunculusRig(rigRef.current, scene);
    rigRef.current = null;
    if (realistRigRef.current) {
      scene.remove(realistRigRef.current.root);
      realistRigRef.current.dispose();
      realistRigRef.current = null;
    }

    if (renderMode === 'organic') {
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const nextRealist = buildRealistHomunculusRig(visualStateRef.current, maxAniso);
      realistRigRef.current = nextRealist;
      scene.add(nextRealist.root);
      nextRealist.triggerFeedPulse(0.75);
    } else {
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const nextRig = buildHomunculusRig(morphology, stage, maxAniso, bioForm, {
        level,
        attributes,
      });
      rigRef.current = nextRig;
      scene.add(nextRig.root);
    }
    pulseBoostRef.current = 0.85;
    metamorphosisRef.current = 1.0;
  }, [morphology, stage, bioForm?.id, bioForm?.bodyPlan, level, attributeTier, renderMode]);

  const worldSignature = [
    worldNodes.map((n) => `${n.id}:${n.scale}:${n.primaryHex}`).join('|'),
    offspring.map((o) => o.id).join('|'),
    quantumModules.join('|'),
    defenseSystems.map((d) => `${d.id}:${d.level}:${d.active ? 1 : 0}`).join('|'),
    String(worldArenaRadius ?? ecosystem?.worldArenaRadius ?? 8.6),
    String(worldExpansionTier ?? ecosystem?.worldExpansionTier ?? 1),
    inLimbo ? '1' : '0',
    String(morphology.emotionalValence ?? 0),
    morphology.worldTintHex || '',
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
    const latestColor = worldNodes[0]?.primaryHex || morphology.worldTintHex || dirSnap.world.primaryTintHex;
    const nextWorldRig = buildWorldEnvironmentRig(
      worldNodes,
      offspring,
      quantumModules,
      inLimbo,
      morphology.emotionalValence ?? 0,
      latestColor,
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
    worldRigRef.current = nextWorldRig;
    scene.add(nextWorldRig.root);

    // Subtle infinite-color atmospheric horizon blend based on creature's free-will paint
    _bgColor.set(inLimbo ? '#090b16' : '#07080C');
    if (latestColor && /^#[0-9a-fA-F]{6}$/.test(latestColor)) {
      _tintColor.set(latestColor);
      _bgColor.lerp(_tintColor, inLimbo ? 0.14 : 0.08);
    }
    scene.background = _bgColor.clone();
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_bgColor);
      scene.fog.density = dirSnap.world.fogDensity;
    }
  }, [worldSignature]);

  return (
    <div className={`relative w-full h-full overflow-hidden ${className}`}>
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07080C] text-center p-6">
          <p className="font-serif text-xl text-[#D4AF37]">Contexto visual en reposo</p>
          <p className="text-sm text-zinc-400 mt-2">
            El entorno gráfico se está restaurando automáticamente.
          </p>
        </div>
      )}
    </div>
  );
}
