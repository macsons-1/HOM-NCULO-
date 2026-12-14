import * as THREE from 'three';
import type { ArtisticStyleMode } from '../graphics/GraphicsProfileManager';
import {
  resolveBiologicalPattern,
  type BiologicalPattern,
} from './biologicalTextures';
import { createFullPbrShaderMaterial } from './fullPbrSkin';
import type {
  BioFormBlueprint,
  CreatureAttributes,
  EvolutionStage,
  MorphologyParams,
} from '../types/homunculus';

export type CreatureFormArchetype =
  | 'vertebrate'
  | 'cephalopod'
  | 'arthropod'
  | 'avian'
  | 'serpentine'
  | 'extinct_titan'
  | 'chimera_ai';

export type CreatureBehaviorMode =
  | 'roam'
  | 'stalk'
  | 'float'
  | 'rest'
  | 'speak'
  | 'feed';

export interface CreatureVisualState {
  seed: number;
  level: number;
  biomass: number; // 0..100+ (alimentación por eliminación)
  archetype: CreatureFormArchetype;
  pattern: BiologicalPattern;
  primaryColor: string;
  secondaryColor: string;
  accentGlowColor: string;
  bodyScale: number; // 0.6..2.2
  limbCount: number; // 0..8
  appendageLength: number; // 0.2..2.0
  isSpeaking: boolean;
  isMuted: boolean;
  behaviorMode: CreatureBehaviorMode;
  aiIntentLabel?: string;
  gazeX?: number;
  gazeY?: number;
  manualMoveActive?: boolean;
  gpuSkillFlags?: number;
  bioluminescence?: number;
  translucency?: number;
  mimicryFactor?: number;
  mindStress?: number;
  artisticStyle?: ArtisticStyleMode;
  textureSize?: 256 | 512 | 1024;
  lowDetailMode?: boolean;
}

export interface BuiltCreatureRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  update: (elapsed: number, delta: number, state: CreatureVisualState) => void;
  updateSkin: (state: CreatureVisualState, maxAnisotropy?: number) => void;
  triggerFeedPulse: (intensity?: number) => void;
  dispose: () => void;
}

const _rotAxis = new THREE.Vector3(0, 1, 0);
const _targetQuat = new THREE.Quaternion();
const _tmpPrimary = new THREE.Color();
const _tmpSecondary = new THREE.Color();
const _tmpAccent = new THREE.Color();

function hashVisualSeed(input: string, fallback: number): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h ^ Math.round(fallback * 10000)) >>> 0;
}

function createIrisTexture(accentHex: string, secondaryHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const accent = new THREE.Color(accentHex || '#38bdf8');
    const sec = new THREE.Color(secondaryHex || '#d4af37');
    const darkRim = accent.clone().multiplyScalar(0.24);

    // Sclera edge fade into dark limbal ring
    const baseGrad = ctx.createRadialGradient(cx, cy, 18, cx, cy, cx);
    baseGrad.addColorStop(0, '#040509');
    baseGrad.addColorStop(0.26, `#${accent.clone().lerp(sec, 0.25).getHexString()}`);
    baseGrad.addColorStop(0.68, `#${accent.getHexString()}`);
    baseGrad.addColorStop(0.84, `#${darkRim.getHexString()}`);
    baseGrad.addColorStop(1, '#090c14');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    // Radial iris stroma fibers
    for (let i = 0; i < 110; i++) {
      const a = (i / 110) * Math.PI * 2;
      const innerR = 32 + (i % 5) * 4;
      const outerR = 96 + (i % 3) * 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
      ctx.lineTo(
        cx + Math.cos(a + 0.03) * outerR,
        cy + Math.sin(a + 0.03) * outerR
      );
      ctx.strokeStyle = i % 3 === 0 ? `#${sec.getHexString()}` : '#ffffff';
      ctx.globalAlpha = i % 3 === 0 ? 0.42 : 0.16;
      ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.1;
      ctx.stroke();
    }

    // Subtle collarette ring around pupil
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.strokeStyle = `#${sec.getHexString()}`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function resolveCreatureArchetype(
  morphology: MorphologyParams,
  bioForm?: BioFormBlueprint | null
): CreatureFormArchetype {
  const plan = bioForm?.bodyPlan;
  if (plan === 'cephalopod_mollusk') return 'cephalopod';
  if (plan === 'cambrian_arthropod') return 'arthropod';
  if (plan === 'pterosaur_soarer') return 'avian';
  if (
    plan === 'theropod_apex' ||
    plan === 'sauropod_colossus' ||
    plan === 'armored_megafauna' ||
    plan === 'placoderm_leviathan'
  ) {
    return 'extinct_titan';
  }
  if (plan === 'saber_predator' || plan === 'primate_hominid') return 'vertebrate';
  if ((morphology.eldritchDepth ?? 0) > 0.72) return 'cephalopod';
  if (morphology.branching > 0.78 && morphology.symmetry < 0.5) return 'serpentine';
  if ((morphology.quantumCoherence ?? 0) > 0.65) return 'chimera_ai';
  return 'vertebrate';
}

export function buildCreatureVisualState(params: {
  morphology: MorphologyParams;
  stage: EvolutionStage;
  bioForm?: BioFormBlueprint | null;
  attributes?: CreatureAttributes;
  level?: number;
  biomass?: number;
  isSpeaking?: boolean;
  isMuted?: boolean;
  isResting?: boolean;
  inLimbo?: boolean;
  aiIntentLabel?: string;
}): CreatureVisualState {
  const {
    morphology,
    stage,
    bioForm = null,
    attributes,
    level = 1,
    biomass = 0,
    isSpeaking = false,
    isMuted = false,
    isResting = false,
    inLimbo = false,
    aiIntentLabel,
  } = params;

  const valence = morphology.emotionalValence ?? 0;
  const seed = hashVisualSeed(
    `${bioForm?.id || 'primordial'}-${stage}-${morphology.primaryHue}`,
    morphology.seedArchetype ?? morphology.coreForm
  );

  const primaryHue = ((morphology.primaryHue % 360) + 360) % 360 / 360;
  const secondaryHue = ((morphology.secondaryHue % 360) + 360) % 360 / 360;
  const accentHue = ((morphology.accentHue % 360) + 360) % 360 / 360;

  _tmpPrimary.setHSL(primaryHue, valence < -0.2 ? 0.34 : 0.42, valence < -0.2 ? 0.16 : 0.24);
  _tmpSecondary.setHSL(secondaryHue, 0.52, 0.38);
  _tmpAccent.setHSL(accentHue, 0.78, 0.58);

  const stageScale =
    stage === 'transcendent'
      ? 1.24
      : stage === 'differentiated'
      ? 1.1
      : stage === 'emergent'
      ? 0.96
      : 0.84;

  const biomassBoost = Math.min(0.35, Math.max(0, biomass) / 350);
  const bodyScale = THREE.MathUtils.clamp(
    stageScale * (bioForm?.scaleFactor ?? 1) +
      biomassBoost * 0.35 +
      Math.min(0.25, level * 0.008),
    0.65,
    2.15
  );

  const formLimbs =
    bioForm?.traits?.tentacles ??
    (bioForm?.locomotion === 'quadruped'
      ? 4
      : bioForm?.locomotion === 'fly'
      ? 4
      : bioForm?.locomotion === 'bipedal' || bioForm?.locomotion === 'humanoid'
      ? 2
      : bioForm?.bodyPlan === 'cambrian_arthropod'
      ? 8
      : undefined);

  const limbCount = THREE.MathUtils.clamp(
    Math.round(formLimbs ?? Math.max(2, Math.min(8, Math.round((morphology.tendrilCount ?? 6) / 3)))),
    0,
    8
  );

  const appendageLength = THREE.MathUtils.clamp(
    0.75 + (morphology.branching ?? 0.5) * 0.6 + ((attributes?.mutability ?? 12) / 100),
    0.45,
    1.85
  );

  let behaviorMode: CreatureBehaviorMode = 'roam';
  if (isResting) behaviorMode = 'rest';
  else if (isSpeaking && !isMuted) behaviorMode = 'speak';
  else if (inLimbo) behaviorMode = 'float';
  else if ((attributes?.voracity ?? 10) > (attributes?.lucidity ?? 12) + 8 || valence < -0.35) {
    behaviorMode = 'stalk';
  }

  return {
    seed,
    level,
    biomass,
    archetype: resolveCreatureArchetype(morphology, bioForm),
    pattern: resolveBiologicalPattern(morphology, bioForm, attributes),
    primaryColor: bioForm ? bioForm.primaryHex : `#${_tmpPrimary.getHexString()}`,
    secondaryColor: bioForm ? bioForm.secondaryHex : `#${_tmpSecondary.getHexString()}`,
    accentGlowColor: bioForm ? bioForm.accentHex : `#${_tmpAccent.getHexString()}`,
    bodyScale,
    limbCount,
    appendageLength,
    isSpeaking,
    isMuted,
    behaviorMode,
    aiIntentLabel,
  };
}

export function buildRealistHomunculusRig(
  initial: CreatureVisualState,
  maxAnisotropy = 4
): BuiltCreatureRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const extraGeometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  let skinKey = `${initial.seed}-${initial.pattern}-${initial.primaryColor}-${initial.secondaryColor}-${initial.accentGlowColor}-${initial.textureSize ?? 512}-${initial.artisticStyle ?? 'cinematic_realism'}`;
  let irisColorKey = `${initial.accentGlowColor}-${initial.secondaryColor}`;

  const pbrSkin = createFullPbrShaderMaterial({
    seed: initial.seed,
    surface: initial.pattern,
    primaryColor: initial.primaryColor,
    secondaryColor: initial.secondaryColor,
    accentColor: initial.accentGlowColor,
    maxAnisotropy,
    textureSize: initial.textureSize,
    artisticStyle: initial.artisticStyle,
  });
  const fleshMaterial = pbrSkin.material;

  let irisTex = createIrisTexture(initial.accentGlowColor, initial.secondaryColor);

  const irisMaterial = new THREE.MeshStandardMaterial({
    map: irisTex,
    emissive: new THREE.Color(initial.accentGlowColor),
    emissiveMap: irisTex,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.12,
  });

  const corneaMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef8ff'),
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.44,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const pupilMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#020306'),
  });

  const heartMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initial.secondaryColor || '#ff5e7a'),
    emissive: new THREE.Color(initial.accentGlowColor),
    emissiveIntensity: 1.25,
    roughness: 0.24,
    transparent: true,
    opacity: 0.92,
  });

  const tipGlowMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    emissive: new THREE.Color(initial.accentGlowColor),
    emissiveIntensity: 1.45,
    roughness: 0.16,
    metalness: 0.2,
  });

  extraMaterials.push(irisMaterial, corneaMaterial, pupilMaterial, heartMaterial, tipGlowMaterial);

  // 1. Torso orgánico con malla base cacheada para respiración alveolar + latido
  const torsoGeo = new THREE.SphereGeometry(1.0, 56, 42);
  torsoGeo.userData.basePositions = new Float32Array(torsoGeo.attributes.position.array);
  const torsoMesh = new THREE.Mesh(torsoGeo, fleshMaterial);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  // 2. Puente muscular cervical (conecta tórax y cráneo en una sola anatomía continua)
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.22, 0.36),
    new THREE.Vector3(0, 0.42, 0.62),
    new THREE.Vector3(0, 0.54, 0.84),
  ]);
  const neckGeo = new THREE.TubeGeometry(neckCurve, 14, 0.36, 16, false);
  const neckMesh = new THREE.Mesh(neckGeo, fleshMaterial);
  neckMesh.scale.set(1.05, 0.88, 1.0);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  bodyGroup.add(neckMesh);

  // 3. Cresta vertebral dorsal + osteodermos orgánicos
  const dorsalPlates: THREE.Mesh[] = [];
  const dorsalPlateGeo = new THREE.ConeGeometry(0.14, 0.34, 6);
  extraGeometries.push(torsoGeo, neckGeo, dorsalPlateGeo);

  for (let d = 0; d < 6; d++) {
    const t = d / 5;
    const plate = new THREE.Mesh(dorsalPlateGeo, d % 2 === 0 ? fleshMaterial : tipGlowMaterial);
    const scaleFactor = 1.0 - Math.abs(t - 0.35) * 0.65;
    plate.scale.set(0.65 * scaleFactor, scaleFactor, 1.3 * scaleFactor);
    plate.position.set(0, 0.68 - t * 0.42, 0.48 - t * 1.45);
    plate.rotation.x = -0.58 - t * 0.38;
    plate.castShadow = true;
    bodyGroup.add(plate);
    dorsalPlates.push(plate);
  }

  // 4. Núcleo cardíaco interno sincronizado a la biomasa
  const heartGeo = new THREE.IcosahedronGeometry(0.32, 2);
  const heartMesh = new THREE.Mesh(heartGeo, heartMaterial);
  heartMesh.position.set(0, 0.08, 0.14);
  bodyGroup.add(heartMesh);

  // 5. Cráneo sensorial esculpido
  const headGeo = new THREE.SphereGeometry(0.56, 40, 34);
  headGeo.userData.basePositions = new Float32Array(headGeo.attributes.position.array);
  const headMesh = new THREE.Mesh(headGeo, fleshMaterial);
  headMesh.position.set(0, 0.55, 0.85);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  bodyGroup.add(headMesh);
  extraGeometries.push(heartGeo, headGeo);

  // 6. Ojos anatómicos de 3 capas (iris fibroso + pupila reactiva + córnea cristalina + párpado)
  const irisSphereGeo = new THREE.SphereGeometry(0.112, 22, 22);
  const corneaDomeGeo = new THREE.SphereGeometry(0.122, 22, 22);
  const pupilDiscGeo = new THREE.SphereGeometry(0.052, 16, 16);
  const eyelidCapGeo = new THREE.SphereGeometry(
    0.128,
    18,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.52
  );
  extraGeometries.push(irisSphereGeo, corneaDomeGeo, pupilDiscGeo, eyelidCapGeo);

  const makeOpticalEye = (x: number, y: number, z: number) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const gazePivot = new THREE.Group();
    const irisMesh = new THREE.Mesh(irisSphereGeo, irisMaterial);
    // Align UV pole toward +Z so radial iris fibers face forward cleanly
    irisMesh.rotation.y = -Math.PI / 2;

    const pupilMesh = new THREE.Mesh(pupilDiscGeo, pupilMaterial);
    pupilMesh.position.set(0, 0, 0.072);
    pupilMesh.scale.set(1, 1, 0.45);

    const corneaMesh = new THREE.Mesh(corneaDomeGeo, corneaMaterial);
    corneaMesh.renderOrder = 2;

    gazePivot.add(irisMesh, pupilMesh, corneaMesh);

    const upperLid = new THREE.Mesh(eyelidCapGeo, fleshMaterial);
    upperLid.rotation.x = -0.95;

    const lowerLid = new THREE.Mesh(eyelidCapGeo, fleshMaterial);
    lowerLid.rotation.x = Math.PI + 1.1;

    group.add(gazePivot, upperLid, lowerLid);
    bodyGroup.add(group);
    return { group, gazePivot, pupilMesh, upperLid, lowerLid };
  };

  const leftEye = makeOpticalEye(-0.22, 0.65, 1.32);
  const rightEye = makeOpticalEye(0.22, 0.65, 1.32);

  // 7. Apéndices orgánicos de 2 segmentos curvos (proximal + distal + nodo bioluminiscente)
  const appendages: Array<{
    group: THREE.Group;
    distalPivot: THREE.Group;
    baseRotZ: number;
    phase: number;
  }> = [];
  const maxAppendages = 8;

  const proxCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, -0.26, 0.04),
    new THREE.Vector3(0.04, -0.52, -0.02),
  ]);
  const proxGeo = new THREE.TubeGeometry(proxCurve, 10, 0.095, 10, false);

  const distalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.04, -0.24, 0.06),
    new THREE.Vector3(0.02, -0.46, 0.14),
  ]);
  const distalGeo = new THREE.TubeGeometry(distalCurve, 10, 0.056, 8, false);
  const tipNodeGeo = new THREE.SphereGeometry(0.055, 12, 12);
  extraGeometries.push(proxGeo, distalGeo, tipNodeGeo);

  for (let i = 0; i < maxAppendages; i++) {
    const appGroup = new THREE.Group();
    const proxMesh = new THREE.Mesh(proxGeo, fleshMaterial);
    proxMesh.castShadow = true;
    proxMesh.receiveShadow = true;
    appGroup.add(proxMesh);

    const distalPivot = new THREE.Group();
    distalPivot.position.set(0.04, -0.52, -0.02);
    const distalMesh = new THREE.Mesh(distalGeo, fleshMaterial);
    distalMesh.castShadow = true;
    const tipMesh = new THREE.Mesh(tipNodeGeo, tipGlowMaterial);
    tipMesh.position.set(0.02, -0.46, 0.14);
    distalPivot.add(distalMesh, tipMesh);

    appGroup.add(distalPivot);

    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    appGroup.position.set(side * 0.84, -0.14 - row * 0.12, 0.35 - row * 0.32);
    const baseRotZ = side * 0.62;
    appGroup.rotation.z = baseRotZ;

    bodyGroup.add(appGroup);
    appendages.push({ group: appGroup, distalPivot, baseRotZ, phase: i * 0.9 });
  }

  // 8. Partículas de asimilación con sprite radial suave (cero píxeles cuadrados)
  const particleCount = 120;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const angle = (i / particleCount) * Math.PI * 2;
    const r = 1.4 + (i % 7) * 0.22;
    particlePositions[i * 3] = Math.cos(angle) * r;
    particlePositions[i * 3 + 1] = ((i % 11) - 5) * 0.16;
    particlePositions[i * 3 + 2] = Math.sin(angle) * r;
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const sporeGlowTex = createSoftGlowSpriteTexture();
  extraTextures.push(sporeGlowTex);

  const particleMat = new THREE.PointsMaterial({
    color: initial.accentGlowColor,
    map: sporeGlowTex,
    size: 0.16,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  extraGeometries.push(particleGeo);
  extraMaterials.push(particleMat);
  const particles = new THREE.Points(particleGeo, particleMat);
  root.add(particles);

  let feedPulse = 0;
  const roamTarget = new THREE.Vector3();
  let roamTimer = 0;
  let saccadeTimer = 0;
  let saccadeX = 0;
  let saccadeY = 0;
  let smoothStretchZ = 1.15;
  let smoothStretchY = 0.95;
  let smoothScale = THREE.MathUtils.clamp(initial.bodyScale || 1, 0.65, 2.15);
  let smoothBlink = 0;

  let deformFrameCounter = 0;

  function deformOrganicMesh(
    mesh: THREE.Mesh,
    time: number,
    amp: number,
    stretchZ: number,
    stretchY: number,
    alveolarExpand: number,
    cardiacPulse: number,
    recomputeNormals: boolean
  ): void {
    const attr = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const base = mesh.geometry.userData.basePositions as Float32Array;
    for (let i = 0; i < attr.count; i++) {
      const ix = i * 3;
      const bx = base[ix];
      const by = base[ix + 1];
      const bz = base[ix + 2];

      const wave =
        Math.sin(bx * 3.4 + time * 2.2) *
        Math.cos(by * 3.1 - time * 1.7) *
        Math.sin(bz * 2.9 + time * 1.9);

      const thoracicWeight = Math.max(0, 1 - Math.abs(by) * 0.65);
      const breathRadial = 1 + alveolarExpand * thoracicWeight + cardiacPulse * 0.028;
      const factor = (1 + wave * amp) * breathRadial;
      attr.setXYZ(i, bx * factor, by * (1 + wave * amp) * stretchY, bz * factor * stretchZ);
    }
    attr.needsUpdate = true;
    if (recomputeNormals) {
      mesh.geometry.computeVertexNormals();
    }
  }

  function triggerFeedPulse(intensity = 1.0): void {
    feedPulse = Math.min(2.6, feedPulse + Math.max(0.15, intensity));
  }

  function updateSkin(state: CreatureVisualState, aniso = maxAnisotropy): void {
    const nextIrisKey = `${state.accentGlowColor}-${state.secondaryColor}`;
    if (nextIrisKey !== irisColorKey) {
      irisColorKey = nextIrisKey;
      const nextIris = createIrisTexture(state.accentGlowColor, state.secondaryColor);
      irisMaterial.map = nextIris;
      irisMaterial.emissiveMap = nextIris;
      irisMaterial.needsUpdate = true;
      irisTex.dispose();
      irisTex = nextIris;
    }

    const nextKey = `${state.seed}-${state.pattern}-${state.primaryColor}-${state.secondaryColor}-${state.accentGlowColor}-${state.textureSize ?? 512}-${state.artisticStyle ?? 'cinematic_realism'}`;
    if (nextKey === skinKey) return;
    skinKey = nextKey;
    pbrSkin.updateMaps({
      seed: state.seed,
      surface: state.pattern,
      primaryColor: state.primaryColor,
      secondaryColor: state.secondaryColor,
      accentColor: state.accentGlowColor,
      maxAnisotropy: aniso,
      textureSize: state.textureSize,
      artisticStyle: state.artisticStyle,
    });
  }

  function update(elapsed: number, delta: number, state: CreatureVisualState): void {
    const dt = Math.min(0.08, Math.max(0.001, delta));
    feedPulse = Math.max(0, feedPulse - dt * 1.35);
    deformFrameCounter += 1;

    updateSkin(state);

    fleshMaterial.emissive.set(state.accentGlowColor);
    irisMaterial.emissive.set(state.accentGlowColor);
    heartMaterial.emissive.set(state.accentGlowColor);
    tipGlowMaterial.emissive.set(state.accentGlowColor);
    particleMat.color.set(state.accentGlowColor);

    const safeBiomass = Number.isFinite(state.biomass) ? Math.max(0, state.biomass) : 0;

    // 1. Latido cardíaco dinámico (doble pulso sistólico-diastólico lub-dub según biomasa + estrés)
    const stressBoost = Math.max(0, Math.min(1, state.mindStress ?? 0));
    const bpm =
      (state.behaviorMode === 'rest' ? 42 : 56) +
      Math.min(82, safeBiomass * 0.22) +
      feedPulse * 24 +
      stressBoost * 34;
    const beatPhase = elapsed * (bpm / 60) * Math.PI * 2;
    const lub = Math.pow(Math.max(0, Math.sin(beatPhase)), 6);
    const dub = Math.pow(Math.max(0, Math.sin(beatPhase - 0.72)), 8) * 0.65;
    const heartPulse = Math.min(1.5, (lub + dub) * (0.8 + feedPulse * 0.45));

    heartMesh.scale.setScalar(1 + heartPulse * 0.26 + feedPulse * 0.15);
    heartMaterial.emissiveIntensity = 0.8 + heartPulse * 1.3 + feedPulse * 1.45;
    tipGlowMaterial.emissiveIntensity = 0.95 + heartPulse * 0.8 + feedPulse * 1.1;

    // 2. Respiración alveolar asimétrica
    const breathFreq =
      state.behaviorMode === 'rest' ? 1.15 : state.behaviorMode === 'feed' ? 2.5 : 1.75 + stressBoost * 0.8;
    const breathWave =
      0.5 +
      0.36 * Math.sin(elapsed * breathFreq) +
      0.14 * Math.sin(elapsed * breathFreq * 2 - 0.6);
    const alveolarAmp =
      (state.behaviorMode === 'rest' ? 0.032 : 0.058) + feedPulse * 0.035;
    const alveolarExpand = breathWave * alveolarAmp;

    const speakFactor =
      state.isSpeaking && !state.isMuted
        ? 0.35 + Math.abs(Math.sin(elapsed * 12)) * 0.55
        : 0;

    const bioFactor = state.bioluminescence ?? 0.45;
    fleshMaterial.emissiveIntensity =
      0.14 +
      Math.min(0.6, safeBiomass / 200) +
      heartPulse * 0.16 +
      feedPulse * 0.52 +
      speakFactor * 0.25 +
      bioFactor * 0.18;

    pbrSkin.updateUniforms({
      time: elapsed,
      feedPulse,
      speakPulse: speakFactor,
      heartPulse,
      veinColor: state.accentGlowColor,
      sssColor: state.secondaryColor || state.accentGlowColor,
      skillFlags: state.gpuSkillFlags ?? 0,
      bioluminescence: bioFactor,
      translucency: state.translucency ?? 0.45,
      mimicryFactor: state.mimicryFactor ?? 0,
      artisticStyle: state.artisticStyle,
    });

    irisMaterial.emissiveIntensity = 0.55 + speakFactor * 0.65 + feedPulse * 0.55 + heartPulse * 0.25;

    // 3. Proporciones suaves según arquetipo biológico
    let targetZ = 1.15;
    let targetY = 0.95;
    if (state.archetype === 'serpentine') {
      targetZ = 1.85;
      targetY = 0.72;
    } else if (state.archetype === 'extinct_titan') {
      targetZ = 1.45;
      targetY = 1.15;
    } else if (state.archetype === 'cephalopod') {
      targetZ = 0.9;
      targetY = 1.3;
    } else if (state.archetype === 'avian') {
      targetZ = 1.28;
      targetY = 0.86;
    } else if (state.archetype === 'arthropod') {
      targetZ = 1.38;
      targetY = 0.78;
    } else if (state.archetype === 'chimera_ai') {
      targetZ = 1.22;
      targetY = 1.12;
    }

    smoothStretchZ = THREE.MathUtils.damp(smoothStretchZ, targetZ, 3.4, dt);
    smoothStretchY = THREE.MathUtils.damp(smoothStretchY, targetY, 3.4, dt);

    const pulseAmp =
      (state.behaviorMode === 'rest' ? 0.02 : 0.042) +
      feedPulse * 0.055 +
      (state.behaviorMode === 'feed' ? 0.025 : 0);

    const recomputeNormals = !state.lowDetailMode || deformFrameCounter % 3 === 0;
    deformOrganicMesh(
      torsoMesh,
      elapsed,
      pulseAmp,
      smoothStretchZ,
      smoothStretchY,
      alveolarExpand,
      heartPulse,
      recomputeNormals
    );
    deformOrganicMesh(
      headMesh,
      elapsed * 1.15,
      pulseAmp * 0.7 + speakFactor * 0.075,
      1.15,
      1.0 + speakFactor * 0.15,
      alveolarExpand * 0.25,
      heartPulse * 0.35,
      recomputeNormals
    );

    for (let d = 0; d < dorsalPlates.length; d++) {
      dorsalPlates[d].rotation.x =
        -0.58 - (d / 5) * 0.38 + Math.sin(elapsed * 2.2 - d * 0.45) * 0.08 + alveolarExpand * 1.4;
    }

    const safeBodyScale = THREE.MathUtils.clamp(state.bodyScale || 1, 0.65, 2.15);
    smoothScale = THREE.MathUtils.damp(smoothScale, safeBodyScale, 3.6, dt);
    const scale =
      smoothScale * (1 + alveolarExpand * 0.22 + heartPulse * 0.018 + feedPulse * 0.075);
    root.scale.setScalar(scale);

    // 4. Micro-movimiento ocular con párpados anatómicos y dilatación pupilar
    saccadeTimer -= dt;
    if (saccadeTimer <= 0) {
      saccadeTimer = 1.1 + Math.random() * 2.2;
      saccadeX = (Math.random() - 0.5) * 0.34;
      saccadeY = (Math.random() - 0.5) * 0.22;
    }
    const targetGazeX =
      state.behaviorMode === 'rest'
        ? 0
        : THREE.MathUtils.clamp((state.gazeX ?? 0) * 0.28 + saccadeX * 0.65, -0.36, 0.36);
    const targetGazeY =
      state.behaviorMode === 'rest'
        ? -0.14
        : THREE.MathUtils.clamp((state.gazeY ?? 0) * 0.22 + saccadeY * 0.65, -0.26, 0.26);

    const blinkClock = (elapsed + (state.seed % 7) * 0.43) % 5.2;
    const isBlinking = state.behaviorMode === 'rest' || blinkClock > 5.04;
    smoothBlink = THREE.MathUtils.damp(smoothBlink, isBlinking ? 1 : 0, 22, dt);

    const pupilScale = 1 + Math.min(0.48, feedPulse * 0.32 + speakFactor * 0.16 + stressBoost * 0.18);
    for (const eyeObj of [leftEye, rightEye]) {
      eyeObj.gazePivot.rotation.y = THREE.MathUtils.damp(
        eyeObj.gazePivot.rotation.y,
        targetGazeX,
        16,
        dt
      );
      eyeObj.gazePivot.rotation.x = THREE.MathUtils.damp(
        eyeObj.gazePivot.rotation.x,
        -targetGazeY,
        16,
        dt
      );
      eyeObj.upperLid.rotation.x = THREE.MathUtils.lerp(-0.98, 0.08, smoothBlink);
      eyeObj.lowerLid.rotation.x = THREE.MathUtils.lerp(Math.PI + 1.12, Math.PI - 0.06, smoothBlink);
      eyeObj.pupilMesh.scale.set(pupilScale, pupilScale, 0.45);
    }

    // 5. Visibilidad y animación articulada en 2 segmentos
    const activeLimbs = Math.max(0, Math.min(maxAppendages, Math.round(state.limbCount)));
    const safeLength = THREE.MathUtils.clamp(state.appendageLength || 1, 0.2, 2.0);
    for (let idx = 0; idx < appendages.length; idx++) {
      const app = appendages[idx];
      app.group.visible = idx < activeLimbs;
      if (!app.group.visible) continue;
      app.group.scale.setScalar(0.6 + safeLength * 0.5);
      const speed =
        state.archetype === 'cephalopod'
          ? 4.2
          : state.archetype === 'avian'
          ? 3.8
          : 2.6;
      const wave = Math.sin(elapsed * speed + app.phase);
      const secondaryWave = Math.sin(elapsed * speed - 0.95 + app.phase);
      app.group.rotation.z =
        app.baseRotZ + wave * (state.archetype === 'avian' && idx < 2 ? 0.48 : 0.28);
      app.group.rotation.x = Math.cos(elapsed * 2.1 + app.phase) * 0.22;
      app.distalPivot.rotation.z = secondaryWave * 0.34;
      app.distalPivot.rotation.x = Math.sin(elapsed * 2.4 + app.phase) * 0.25;
    }

    // 6. Desplazamiento autónomo en escena
    if (!state.manualMoveActive) {
      roamTimer -= dt;
      if (roamTimer <= 0) {
        roamTimer = 2.5 + Math.random() * 3.5;
        const radius =
          state.behaviorMode === 'rest'
            ? 0.25
            : state.behaviorMode === 'speak'
            ? 0.55
            : 1.9;
        roamTarget.set(
          (Math.random() - 0.5) * radius * 2,
          state.behaviorMode === 'float'
            ? 0.45 + Math.random() * 0.7
            : Math.sin(Math.random() * Math.PI) * 0.3,
          (Math.random() - 0.5) * radius * 2
        );
      }

      const moveSpeed =
        state.behaviorMode === 'rest'
          ? 0.35
          : state.behaviorMode === 'stalk'
          ? 1.55
          : state.behaviorMode === 'feed'
          ? 1.85
          : 0.95;

      root.position.lerp(roamTarget, 1 - Math.exp(-moveSpeed * dt));
      const dx = roamTarget.x - root.position.x;
      const dz = roamTarget.z - root.position.z;
      if (Math.hypot(dx, dz) > 0.12) {
        const yaw = Math.atan2(dx, dz);
        _targetQuat.setFromAxisAngle(_rotAxis, yaw);
        root.quaternion.slerp(_targetQuat, 1 - Math.exp(-5.0 * dt));
      }
    }

    // Respiración / flotación orgánica del cuerpo
    bodyGroup.position.y =
      Math.sin(elapsed * 2.4) * (state.behaviorMode === 'float' ? 0.16 : 0.055) +
      alveolarExpand * 0.25;
    particles.rotation.y = elapsed * (0.35 + feedPulse * 0.75 + heartPulse * 0.15);
    particles.scale.setScalar(1 + feedPulse * 0.12);
  }

  function dispose(): void {
    extraGeometries.forEach((g) => g.dispose());
    extraMaterials.forEach((m) => m.dispose());
    extraTextures.forEach((t) => t.dispose());
    irisTex.dispose();
    pbrSkin.dispose();
  }

  return {
    root,
    bodyGroup,
    update,
    updateSkin,
    triggerFeedPulse,
    dispose,
  };
}
