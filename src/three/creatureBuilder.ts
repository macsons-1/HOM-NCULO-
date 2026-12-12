import * as THREE from 'three';
import type {
  BioBodyPlan,
  BioFormBlueprint,
  CreatureAttributes,
  EvolutionStage,
  LocomotionMode,
  MorphologyParams,
} from '../types/homunculus';
import {
  createBiologicalTextures,
  resolveBiologicalPattern,
} from './biologicalTextures';

export interface HomunculusShaderUniforms {
  uTime: { value: number };
  uPulse: { value: number };
  uValence: { value: number };
  uSkillFlags: { value: number };
  uBioluminescence: { value: number };
  uVeinColor: { value: THREE.Color };
}

export interface ArticulatedTendril {
  rootPivot: THREE.Group;
  distalPivot: THREE.Group;
  baseRotZ: number;
  phase: number;
  speedMult: number;
}

export interface AnimatedEyeNode {
  group: THREE.Group;
  pupil: THREE.Mesh;
  basePos: THREE.Vector3;
  blinkOffset: number;
  baseRadius: number;
}

export interface AnimatedSpireNode {
  mesh: THREE.Mesh;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
}

export interface ArticulatedWingNode {
  pivot: THREE.Group;
  side: number;
  phase: number;
  baseRotZ: number;
}

export interface ArticulatedLimbNode {
  pivot: THREE.Group;
  side: number;
  isFront: boolean;
  phase: number;
  baseRotX: number;
}

export interface HomunculusRig {
  root: THREE.Group;
  coreMesh: THREE.Mesh;
  innerHeart: THREE.Mesh;
  crownGroup: THREE.Group;
  metamorphosisRing: THREE.Mesh;
  tendrils: ArticulatedTendril[];
  eyeNodes: AnimatedEyeNode[];
  eyesGroup: THREE.Group;
  spireNodes: AnimatedSpireNode[];
  crystalGroup: THREE.Group;
  wingNodes: ArticulatedWingNode[];
  limbNodes: ArticulatedLimbNode[];
  tailPivot: THREE.Group | null;
  neckPivot: THREE.Group | null;
  locomotionMode: LocomotionMode;
  bodyPlan: BioBodyPlan;
  particlesMesh: THREE.InstancedMesh;
  particleSeeds: Array<{ radius: number; speed: number; angle: number; yOffset: number; scale: number }>;
  shaderUniforms: HomunculusShaderUniforms;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

function hashSeedNumber(input: string, fallback: number): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h ^ Math.round(fallback * 100000)) >>> 0;
}

function createProceduralIrisDiscTexture(irisHex: string, secondaryHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = 64;
    const cy = 64;
    const base = new THREE.Color(irisHex);
    const sec = new THREE.Color(secondaryHex);
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 62);
    grad.addColorStop(0, '#05060a');
    grad.addColorStop(0.32, `#${base.getHexString()}`);
    grad.addColorStop(0.76, `#${base.clone().lerp(sec, 0.35).getHexString()}`);
    grad.addColorStop(1, '#05070e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
      ctx.lineTo(cx + Math.cos(a + 0.04) * 56, cy + Math.sin(a + 0.04) * 56);
      ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : `#${sec.getHexString()}`;
      ctx.globalAlpha = i % 2 === 0 ? 0.22 : 0.38;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHomunculusRig(
  morphology: MorphologyParams,
  stage: EvolutionStage,
  maxAnisotropy = 4,
  bioForm?: BioFormBlueprint | null,
  options?: { level?: number; attributes?: CreatureAttributes }
): HomunculusRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const valence = morphology.emotionalValence ?? 0;
  const eldritch = morphology.eldritchDepth ?? 0.45;
  const archetype = morphology.seedArchetype ?? 0.5;
  const membrane = morphology.membraneComplexity ?? 0.45;
  const qCoherence = morphology.quantumCoherence ?? 0.25;
  const levelBoost = Math.min(0.24, Math.max(0, ((options?.level ?? 1) - 1) * 0.015));
  const lucidityGlow = Math.min(0.45, Math.max(0, ((options?.attributes?.lucidity ?? 12) - 12) * 0.01));
  const mutabilityExtraRings = Math.min(2, Math.floor(Math.max(0, (options?.attributes?.mutability ?? 12) - 12) / 15));

  const bodyPlan: BioBodyPlan = bioForm?.bodyPlan || 'homunculus_base';
  const locomotionMode: LocomotionMode = bioForm?.locomotion || 'hover';
  const formScale = bioForm?.scaleFactor ?? 1.0;

  const stageScale =
    (stage === 'germinal'
      ? 0.92
      : stage === 'larval'
      ? 1.04
      : stage === 'emergent'
      ? 1.14
      : stage === 'differentiated'
      ? 1.24
      : 1.32) *
    (1 + Math.min(0.18, qCoherence * 0.06) + levelBoost * 0.45) *
    (bioForm ? Math.max(0.88, formScale * 0.9) : 1.0);

  const primaryColor = bioForm
    ? new THREE.Color(bioForm.primaryHex)
    : new THREE.Color().setHSL(morphology.primaryHue / 360, 0.56, valence < 0 ? 0.15 : 0.22);
  const emissiveGlow = bioForm
    ? new THREE.Color(bioForm.secondaryHex)
    : new THREE.Color().setHSL(
        (valence < 0 ? morphology.secondaryHue : morphology.primaryHue) / 360,
        0.88,
        0.55
      );
  const violetAbyss = bioForm
    ? new THREE.Color(bioForm.primaryHex).lerp(new THREE.Color('#090a14'), 0.45)
    : new THREE.Color().setHSL(morphology.secondaryHue / 360, 0.72, 0.34);
  const goldColor = bioForm
    ? new THREE.Color(bioForm.accentHex)
    : new THREE.Color().setHSL(morphology.accentHue / 360, 0.76, 0.56);

  const shaderUniforms: HomunculusShaderUniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0 },
    uValence: { value: valence },
    uSkillFlags: { value: 0 },
    uBioluminescence: { value: 0.45 + morphology.luminescence * 0.4 },
    uVeinColor: {
      value: bioForm
        ? goldColor.clone().lerp(emissiveGlow, 0.45)
        : valence < 0
        ? emissiveGlow.clone()
        : goldColor.clone().lerp(emissiveGlow, 0.55),
    },
  };

  const texSeed = hashSeedNumber(
    `${bioForm?.id || 'base'}:${stage}:${morphology.biologicalGeneration ?? 0}:${Math.round(morphology.primaryHue)}`,
    archetype
  );
  const bioPattern = resolveBiologicalPattern(morphology, bioForm, options?.attributes);
  const primaryTexHex = `#${primaryColor.getHexString()}`;
  const secondaryTexHex = bioForm
    ? bioForm.secondaryHex
    : `#${emissiveGlow.getHexString()}`;

  const {
    colorMap: albedoMap,
    roughnessMap,
    bumpMap,
    normalMap,
  } = createBiologicalTextures(
    texSeed,
    bioPattern,
    primaryTexHex,
    secondaryTexHex,
    maxAnisotropy
  );
  textures.push(albedoMap, roughnessMap, bumpMap, normalMap);

  const somaMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    map: albedoMap,
    roughnessMap,
    bumpMap,
    bumpScale: bioForm?.traits?.armored ? 0.045 : 0.025 + eldritch * 0.02,
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: bioForm?.traits?.armored ? 0.62 : Math.min(1.0, morphology.surfaceRoughness + 0.35),
    metalness: bioForm ? 0.18 : 0.24 + morphology.coreForm * 0.26,
    clearcoat: bioForm?.traits?.feathered ? 0.3 : valence < 0 ? 0.88 : 0.68,
    clearcoatRoughness: valence < 0 ? 0.12 : 0.2,
    iridescence: 0.52 + morphology.luminescence * 0.36,
    iridescenceIOR: 1.44,
    sheen: 0.28,
    sheenRoughness: 0.5,
    sheenColor: goldColor,
    emissive: violetAbyss,
    emissiveIntensity: 0.24 + morphology.luminescence * 0.25 + lucidityGlow,
    flatShading: morphology.coreForm > 0.82 && !bioForm && valence < -0.25,
  });

  // GPU GLSL organic breathing + vascular pulse shader
  somaMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shaderUniforms.uTime;
    shader.uniforms.uPulse = shaderUniforms.uPulse;
    shader.uniforms.uValence = shaderUniforms.uValence;
    shader.uniforms.uSkillFlags = shaderUniforms.uSkillFlags;
    shader.uniforms.uBioluminescence = shaderUniforms.uBioluminescence;
    shader.uniforms.uVeinColor = shaderUniforms.uVeinColor;

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uPulse;
      uniform float uValence;
      varying vec3 vLocalPos;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vLocalPos = position;
        float rippleFreq = mix(6.0, 3.2, clamp(uValence * 0.5 + 0.5, 0.0, 1.0));
        float wave = sin(position.y * rippleFreq + uTime * 2.0) * cos(position.x * 4.5 - uTime * 1.3);
        float dispAmp = (0.014 + uPulse * 0.04) * (1.0 + abs(uValence) * 0.3);
        transformed += normal * wave * dispAmp;
        `
      );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform float uPulse;
      uniform float uValence;
      uniform float uSkillFlags;
      uniform float uBioluminescence;
      uniform vec3 uVeinColor;
      varying vec3 vLocalPos;
      ` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float pattern = sin(vLocalPos.y * 12.0 + sin(vLocalPos.x * 8.0 + uTime * 1.5)) * cos(vLocalPos.z * 10.0 - uTime * 1.0);
        float veins = smoothstep(0.56, 0.95, abs(pattern));
        float bioSkill = step(0.5, mod(floor(uSkillFlags + 0.1), 2.0));
        float pulseGlow = (0.55 + 0.45 * sin(uTime * 2.4 + vLocalPos.y * 3.0) + uPulse * 0.95) * (0.65 + uBioluminescence * 0.5 + bioSkill * 0.35);
        totalEmissiveRadiance += uVeinColor * veins * pulseGlow * 0.7;
        `
      );
  };
  materials.push(somaMat);

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: goldColor,
    roughness: 0.22,
    metalness: 0.45,
    clearcoat: 0.85,
    emissive: emissiveGlow,
    emissiveIntensity: 0.42,
  });
  materials.push(accentMat);

  const membraneMat = new THREE.MeshPhysicalMaterial({
    color: emissiveGlow,
    roughness: 0.25,
    metalness: 0.1,
    emissive: emissiveGlow,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  materials.push(membraneMat);

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.32,
    metalness: 0.08,
    emissive: goldColor,
    emissiveIntensity: 0.14,
  });
  materials.push(boneMat);

  const eyeShellGeo = new THREE.SphereGeometry(1, 18, 18);
  const irisGeo = new THREE.TorusGeometry(0.72, 0.15, 10, 22);
  const pupilGeo = new THREE.SphereGeometry(0.36, 12, 12);
  geometries.push(eyeShellGeo, irisGeo, pupilGeo);

  const irisColor = bioForm ? goldColor : valence < 0 ? emissiveGlow : goldColor;
  const irisFiberTex = createProceduralIrisDiscTexture(
    `#${irisColor.getHexString()}`,
    `#${emissiveGlow.getHexString()}`
  );
  textures.push(irisFiberTex);

  const eyeShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.04,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.44,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: irisColor,
    map: irisFiberTex,
    emissive: irisColor,
    emissiveMap: irisFiberTex,
    emissiveIntensity: 1.45 + morphology.eyeComplexity * 0.85,
    roughness: 0.18,
    metalness: 0.45,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050509 });
  materials.push(eyeShellMat, irisMat, pupilMat);

  const eyeNodes: AnimatedEyeNode[] = [];
  const eyesGroup = new THREE.Group();
  const addEye = (ex: number, ey: number, ez: number, er: number, idx: number) => {
    const eyeNode = new THREE.Group();
    eyeNode.position.set(ex, ey, ez);

    const cornea = new THREE.Mesh(eyeShellGeo, eyeShellMat);
    cornea.scale.setScalar(er);
    cornea.renderOrder = 2;

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.scale.setScalar(er * 0.74);
    iris.position.z = er * 0.25;

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(er * (valence < 0 ? 0.3 : 0.55), er * 0.78, er * 0.4);
    pupil.position.z = er * 0.3;

    eyeNode.add(pupil, iris, cornea);
    eyesGroup.add(eyeNode);
    eyeNodes.push({
      group: eyeNode,
      pupil,
      basePos: new THREE.Vector3(ex, ey, ez),
      blinkOffset: idx * 1.73,
      baseRadius: er,
    });
  };

  const tendrils: ArticulatedTendril[] = [];
  const spireNodes: AnimatedSpireNode[] = [];
  const wingNodes: ArticulatedWingNode[] = [];
  const limbNodes: ArticulatedLimbNode[] = [];
  const crystalGroup = new THREE.Group();
  let tailPivot: THREE.Group | null = null;
  let neckPivot: THREE.Group | null = null;

  let coreMesh: THREE.Mesh;

  const helperLimbGeo = new THREE.CapsuleGeometry(0.11 * stageScale, 0.52 * stageScale, 6, 12);
  const clawConeGeo = new THREE.ConeGeometry(0.06 * stageScale, 0.28 * stageScale, 8);
  const hornGeo = new THREE.ConeGeometry(0.075 * stageScale, 0.52 * stageScale, 10);
  const toothGeo = new THREE.ConeGeometry(0.048 * stageScale, 0.34 * stageScale, 8);
  geometries.push(helperLimbGeo, clawConeGeo, hornGeo, toothGeo);

  const attachPairedLimb = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    side: number,
    isFront: boolean,
    scaleX = 1,
    scaleY = 1,
    scaleZ = 1
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const mesh = new THREE.Mesh(helperLimbGeo, somaMat);
    mesh.position.set(0, -0.28 * scaleY * stageScale, 0);
    mesh.scale.set(scaleX, scaleY, scaleZ);
    mesh.castShadow = true;
    pivot.add(mesh);

    const footGeo = new THREE.SphereGeometry(0.11 * scaleX * stageScale, 10, 10);
    geometries.push(footGeo);
    const foot = new THREE.Mesh(footGeo, accentMat);
    foot.position.set(0, -0.58 * scaleY * stageScale, 0.06 * stageScale);
    foot.scale.set(1.1, 0.65, 1.35);
    pivot.add(foot);

    parent.add(pivot);
    limbNodes.push({
      pivot,
      side,
      isFront,
      phase: (side > 0 ? 0 : Math.PI) + (isFront ? Math.PI * 0.5 : 0),
      baseRotX: 0,
    });
    return pivot;
  };

  if (bodyPlan === 'homunculus_base') {
    // Original cosmic eldritch silhouette
    const lathePoints: THREE.Vector2[] = [];
    const segments = 32;
    const craniumWidth = 0.38 + archetype * 0.18 + eldritch * 0.12;
    const waistTightness = 0.22 + (1 - archetype) * 0.24 * morphology.coreForm;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const y = (t - 0.46) * 2.18 * stageScale;
      const craniumDome = Math.exp(-Math.pow((t - (0.72 + archetype * 0.08)) * 4.1, 2)) * craniumWidth;
      const mantleRibs = Math.sin(t * Math.PI * (4 + Math.round(archetype * 4))) * 0.036 * eldritch;
      const waistTaper = 1 - Math.exp(-Math.pow((t - 0.35) * 4.3, 2)) * waistTightness;
      const lowerSkirt = Math.sin(t * Math.PI) * (0.35 + membrane * 0.1) * waistTaper;
      const r = Math.max(0.02, (lowerSkirt + craniumDome + mantleRibs) * stageScale);
      lathePoints.push(new THREE.Vector2(r, y));
    }

    const radialSegs = morphology.coreForm > 0.7 ? 12 + Math.round(archetype * 8) : 48;
    const somaGeo = new THREE.LatheGeometry(lathePoints, radialSegs);
    somaGeo.computeVertexNormals();
    geometries.push(somaGeo);

    coreMesh = new THREE.Mesh(somaGeo, somaMat);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    coreMesh.rotation.z = morphology.postureTilt;
    root.add(coreMesh);

    if (stage === 'germinal') {
      const veilGeo = new THREE.IcosahedronGeometry(0.95, 2);
      geometries.push(veilGeo);
      const veilMat = new THREE.MeshPhysicalMaterial({
        color: emissiveGlow,
        roughness: 0.15,
        transmission: 0.72,
        transparent: true,
        opacity: 0.24,
        wireframe: archetype > 0.5,
      });
      materials.push(veilMat);
      const veil = new THREE.Mesh(veilGeo, veilMat);
      veil.position.y = 0.2;
      coreMesh.add(veil);
    }

    // Multi-ocular configuration
    const eyeConfigs: Array<[number, number, number, number]> = [];
    if (stage === 'germinal') {
      eyeConfigs.push([0, 0.66 * stageScale, 0.44 * stageScale, 0.145]);
      eyeConfigs.push([-0.14 * stageScale, 0.78 * stageScale, 0.38 * stageScale, 0.065]);
    } else if (valence < -0.15) {
      const extraEyes = Math.min(7, Math.round(3 + morphology.eyeComplexity * 4));
      for (let i = 0; i < extraEyes; i++) {
        const a = (i / extraEyes) * Math.PI * 1.15 - Math.PI * 0.57 + (archetype - 0.5) * 0.25;
        const yOff = 0.54 + Math.sin(i * 2.1 + archetype * 3) * 0.22;
        const radius = i === 0 ? 0.132 : 0.065 + (i % 3) * 0.022;
        eyeConfigs.push([Math.sin(a) * 0.34 * stageScale, yOff * stageScale, Math.cos(a) * 0.44 * stageScale, radius]);
      }
    } else {
      eyeConfigs.push(
        [-0.2 * stageScale, 0.66 * stageScale, 0.42 * stageScale, 0.125],
        [0.2 * stageScale, 0.66 * stageScale, 0.42 * stageScale, 0.125],
        [0, 0.85 * stageScale, 0.36 * stageScale, 0.095]
      );
      if (morphology.eyeComplexity > 0.62) {
        eyeConfigs.push(
          [-0.31 * stageScale, 0.52 * stageScale, 0.34 * stageScale, 0.065],
          [0.31 * stageScale, 0.52 * stageScale, 0.34 * stageScale, 0.065]
        );
      }
    }
    eyeConfigs.forEach(([ex, ey, ez, er], idx) => addEye(ex, ey, ez, er, idx));
    coreMesh.add(eyesGroup);
  } else if (bodyPlan === 'primate_hominid') {
    // Upright Homo sapiens sapiens / Homo neanderthalensis bipedal silhouette
    const torsoGeo = new THREE.CapsuleGeometry(0.32 * stageScale, 0.64 * stageScale, 8, 18);
    geometries.push(torsoGeo);
    coreMesh = new THREE.Mesh(torsoGeo, somaMat);
    coreMesh.scale.set(1.15, 1.0, 0.72);
    coreMesh.position.y = 0.18 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    const nPivot = new THREE.Group();
    nPivot.position.set(0, 0.52 * stageScale, 0);
    const headGeo = new THREE.SphereGeometry(0.26 * stageScale, 20, 20);
    geometries.push(headGeo);
    const head = new THREE.Mesh(headGeo, somaMat);
    head.scale.set(0.88, 1.12, 0.96);
    head.position.set(0, 0.24 * stageScale, 0.03 * stageScale);
    head.castShadow = true;
    nPivot.add(head);

    addEye(-0.085 * stageScale, 0.26 * stageScale, 0.22 * stageScale, 0.055, 0);
    addEye(0.085 * stageScale, 0.26 * stageScale, 0.22 * stageScale, 0.055, 1);
    nPivot.add(eyesGroup);
    coreMesh.add(nPivot);
    neckPivot = nPivot;

    // Two articulated bipedal legs + two bilateral arms
    attachPairedLimb(coreMesh, -0.17 * stageScale, -0.36 * stageScale, 0, -1, false, 0.95, 1.25, 0.95);
    attachPairedLimb(coreMesh, 0.17 * stageScale, -0.36 * stageScale, 0, 1, false, 0.95, 1.25, 0.95);
    attachPairedLimb(coreMesh, -0.44 * stageScale, 0.34 * stageScale, 0, -1, true, 0.72, 1.05, 0.72);
    attachPairedLimb(coreMesh, 0.44 * stageScale, 0.34 * stageScale, 0, 1, true, 0.72, 1.05, 0.72);
  } else if (bodyPlan === 'theropod_apex') {
    // Tyrannosaurus, Spinosaurus, Velociraptor, Therizinosaurus
    const bodyGeo = new THREE.CapsuleGeometry(0.36 * stageScale, 0.85 * stageScale, 8, 18);
    geometries.push(bodyGeo);
    coreMesh = new THREE.Mesh(bodyGeo, somaMat);
    coreMesh.rotation.x = Math.PI * 0.36;
    coreMesh.position.y = 0.28 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    // Muscular neck & sculpted apex skull
    const nPivot = new THREE.Group();
    nPivot.position.set(0, 0.52 * stageScale, 0.28 * stageScale);
    const skullGeo = new THREE.BoxGeometry(0.36 * stageScale, 0.34 * stageScale, 0.74 * stageScale);
    geometries.push(skullGeo);
    const skull = new THREE.Mesh(skullGeo, somaMat);
    skull.position.set(0, 0.32 * stageScale, 0.44 * stageScale);
    skull.castShadow = true;
    nPivot.add(skull);

    const jawGeo = new THREE.BoxGeometry(0.3 * stageScale, 0.14 * stageScale, 0.68 * stageScale);
    geometries.push(jawGeo);
    const jaw = new THREE.Mesh(jawGeo, accentMat);
    jaw.position.set(0, 0.13 * stageScale, 0.42 * stageScale);
    jaw.rotation.x = 0.12;
    nPivot.add(jaw);

    if ((bioForm?.traits?.hornsOrCrest ?? 0) > 0.25) {
      const hL = new THREE.Mesh(hornGeo, accentMat);
      hL.position.set(-0.14 * stageScale, 0.56 * stageScale, 0.35 * stageScale);
      hL.rotation.z = 0.25;
      const hR = new THREE.Mesh(hornGeo, accentMat);
      hR.position.set(0.14 * stageScale, 0.56 * stageScale, 0.35 * stageScale);
      hR.rotation.z = -0.25;
      nPivot.add(hL, hR);
    }

    addEye(-0.18 * stageScale, 0.38 * stageScale, 0.42 * stageScale, 0.068, 0);
    addEye(0.18 * stageScale, 0.38 * stageScale, 0.42 * stageScale, 0.068, 1);
    nPivot.add(eyesGroup);
    root.add(nPivot);
    neckPivot = nPivot;

    // Iconic Spinosaurus neural dorsal sail
    const sailAmp = bioForm?.traits?.dorsalSail ?? 0;
    if (sailAmp > 0.3) {
      const sailShape = new THREE.Shape();
      sailShape.moveTo(-0.58 * stageScale, 0);
      sailShape.quadraticCurveTo(0, (1.15 * sailAmp + 0.35) * stageScale, 0.58 * stageScale, 0);
      sailShape.closePath();
      const sailGeo = new THREE.ExtrudeGeometry(sailShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015 });
      geometries.push(sailGeo);
      const sail = new THREE.Mesh(sailGeo, membraneMat);
      sail.rotation.y = Math.PI / 2;
      sail.position.set(-0.025, 0.46 * stageScale, -0.08 * stageScale);
      sail.castShadow = true;
      root.add(sail);
    }

    // Hind theropod legs & clawed forelimbs
    attachPairedLimb(root, -0.28 * stageScale, 0.12 * stageScale, -0.05 * stageScale, -1, false, 1.15, 1.35, 1.25);
    attachPairedLimb(root, 0.28 * stageScale, 0.12 * stageScale, -0.05 * stageScale, 1, false, 1.15, 1.35, 1.25);

    const clawScale = bioForm?.traits?.feathered || (bioForm?.traits?.clawLength ?? 0) > 0.4 ? 1.05 : 0.58;
    const armL = attachPairedLimb(root, -0.24 * stageScale, 0.38 * stageScale, 0.36 * stageScale, -1, true, 0.65, clawScale, 0.65);
    const armR = attachPairedLimb(root, 0.24 * stageScale, 0.38 * stageScale, 0.36 * stageScale, 1, true, 0.65, clawScale, 0.65);
    if ((bioForm?.traits?.clawLength ?? 0) > 0.45 || bioForm?.traits?.feathered) {
      const cL = new THREE.Mesh(clawConeGeo, boneMat);
      cL.position.set(0, -0.58 * clawScale * stageScale, 0.16 * stageScale);
      cL.rotation.x = Math.PI * 0.45;
      armL.add(cL);
      const cR = new THREE.Mesh(clawConeGeo, boneMat);
      cR.position.set(0, -0.58 * clawScale * stageScale, 0.16 * stageScale);
      cR.rotation.x = Math.PI * 0.45;
      armR.add(cR);
    }

    // Counterbalancing muscular tail
    const tPivot = new THREE.Group();
    tPivot.position.set(0, 0.14 * stageScale, -0.45 * stageScale);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.08 * stageScale, -0.65 * stageScale),
      new THREE.Vector3(0, 0.16 * stageScale, -1.35 * (bioForm?.traits?.tailLength ?? 1) * stageScale),
    ]);
    const tailGeo = new THREE.TubeGeometry(tailCurve, 16, 0.16 * stageScale, 10, false);
    geometries.push(tailGeo);
    const tailMesh = new THREE.Mesh(tailGeo, somaMat);
    tailMesh.castShadow = true;
    tPivot.add(tailMesh);
    root.add(tPivot);
    tailPivot = tPivot;
  } else if (bodyPlan === 'sauropod_colossus') {
    // Argentinosaurus / Brachiosaurus towering long neck + whip tail
    const barrelGeo = new THREE.SphereGeometry(0.56 * stageScale, 24, 18);
    geometries.push(barrelGeo);
    coreMesh = new THREE.Mesh(barrelGeo, somaMat);
    coreMesh.scale.set(0.85, 0.92, 1.48);
    coreMesh.position.y = 0.22 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    attachPairedLimb(root, -0.34 * stageScale, 0.05 * stageScale, 0.44 * stageScale, -1, true, 1.15, 1.35, 1.15);
    attachPairedLimb(root, 0.34 * stageScale, 0.05 * stageScale, 0.44 * stageScale, 1, true, 1.15, 1.35, 1.15);
    attachPairedLimb(root, -0.34 * stageScale, 0.05 * stageScale, -0.44 * stageScale, -1, false, 1.15, 1.35, 1.15);
    attachPairedLimb(root, 0.34 * stageScale, 0.05 * stageScale, -0.44 * stageScale, 1, false, 1.15, 1.35, 1.15);

    const nPivot = new THREE.Group();
    nPivot.position.set(0, 0.42 * stageScale, 0.56 * stageScale);
    const neckH = (bioForm?.traits?.neckLength ?? 1.2) * stageScale;
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.72 * neckH, 0.38 * stageScale),
      new THREE.Vector3(0, 1.45 * neckH, 0.54 * stageScale),
    ]);
    const neckGeo = new THREE.TubeGeometry(neckCurve, 18, 0.14 * stageScale, 12, false);
    geometries.push(neckGeo);
    const neckMesh = new THREE.Mesh(neckGeo, somaMat);
    neckMesh.castShadow = true;
    nPivot.add(neckMesh);

    const smallSkullGeo = new THREE.SphereGeometry(0.19 * stageScale, 14, 14);
    geometries.push(smallSkullGeo);
    const sSkull = new THREE.Mesh(smallSkullGeo, accentMat);
    sSkull.scale.set(0.82, 0.72, 1.35);
    sSkull.position.set(0, 1.48 * neckH, 0.64 * stageScale);
    nPivot.add(sSkull);
    addEye(-0.12 * stageScale, 1.52 * neckH, 0.72 * stageScale, 0.052, 0);
    addEye(0.12 * stageScale, 1.52 * neckH, 0.72 * stageScale, 0.052, 1);
    nPivot.add(eyesGroup);
    root.add(nPivot);
    neckPivot = nPivot;

    const tPivot = new THREE.Group();
    tPivot.position.set(0, 0.2 * stageScale, -0.68 * stageScale);
    const whipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.06 * stageScale, -0.8 * stageScale),
      new THREE.Vector3(0, 0.05 * stageScale, -1.65 * stageScale),
    ]);
    const whipGeo = new THREE.TubeGeometry(whipCurve, 16, 0.11 * stageScale, 8, false);
    geometries.push(whipGeo);
    tPivot.add(new THREE.Mesh(whipGeo, somaMat));
    root.add(tPivot);
    tailPivot = tPivot;
  } else if (bodyPlan === 'pterosaur_soarer') {
    // Quetzalcoatlus, Archaeopteryx, Harpia, Meganeura
    const torsoGeo = new THREE.CapsuleGeometry(0.23 * stageScale, 0.7 * stageScale, 8, 16);
    geometries.push(torsoGeo);
    coreMesh = new THREE.Mesh(torsoGeo, somaMat);
    coreMesh.rotation.x = Math.PI * 0.46;
    coreMesh.position.y = 0.25 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    const nPivot = new THREE.Group();
    nPivot.position.set(0, 0.34 * stageScale, 0.48 * stageScale);
    const beakGeo = new THREE.ConeGeometry(0.13 * stageScale, 0.72 * stageScale, 10);
    geometries.push(beakGeo);
    const beak = new THREE.Mesh(beakGeo, accentMat);
    beak.rotation.x = Math.PI * 0.5;
    beak.position.set(0, 0.16 * stageScale, 0.42 * stageScale);
    nPivot.add(beak);

    if ((bioForm?.traits?.hornsOrCrest ?? 0) > 0.3) {
      const crestGeo = new THREE.ConeGeometry(0.08 * stageScale, 0.56 * stageScale, 6);
      geometries.push(crestGeo);
      const crest = new THREE.Mesh(crestGeo, somaMat);
      crest.rotation.x = -Math.PI * 0.38;
      crest.position.set(0, 0.36 * stageScale, 0.08 * stageScale);
      nPivot.add(crest);
    }

    addEye(-0.14 * stageScale, 0.24 * stageScale, 0.22 * stageScale, 0.058, 0);
    addEye(0.14 * stageScale, 0.24 * stageScale, 0.22 * stageScale, 0.058, 1);
    nPivot.add(eyesGroup);
    root.add(nPivot);
    neckPivot = nPivot;

    // Sweeping articulated wings (2 or 4 wings for Meganeura)
    const span = (bioForm?.traits?.wingSpan ?? 1.2) * stageScale;
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.18 * stageScale);
    wingShape.quadraticCurveTo(span * 0.75, 0.32 * stageScale, span * 1.45, -0.05 * stageScale);
    wingShape.quadraticCurveTo(span * 0.85, -0.38 * stageScale, 0, -0.28 * stageScale);
    wingShape.closePath();
    const wingGeo = new THREE.ShapeGeometry(wingShape);
    geometries.push(wingGeo);

    const wingPairCount = bioForm?.traits?.quadWings ? 2 : 1;
    for (let wp = 0; wp < wingPairCount; wp++) {
      for (const side of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(side * 0.2 * stageScale, 0.32 * stageScale, (0.14 - wp * 0.36) * stageScale);
        const wingMesh = new THREE.Mesh(wingGeo, bioForm?.traits?.feathered ? somaMat : membraneMat);
        wingMesh.rotation.x = -Math.PI * 0.48;
        wingMesh.scale.x = side;
        wingMesh.castShadow = true;
        wPivot.add(wingMesh);
        root.add(wPivot);
        wingNodes.push({
          pivot: wPivot,
          side,
          phase: wp * 0.85,
          baseRotZ: side * 0.12,
        });
      }
    }

    const tPivot = new THREE.Group();
    tPivot.position.set(0, 0.18 * stageScale, -0.45 * stageScale);
    const tailPlaneGeo = new THREE.ConeGeometry(0.24 * stageScale, 0.85 * stageScale, 4);
    geometries.push(tailPlaneGeo);
    const tailFan = new THREE.Mesh(tailPlaneGeo, accentMat);
    tailFan.rotation.x = -Math.PI * 0.5;
    tailFan.scale.set(1.3, 1.0, 0.25);
    tailFan.position.z = -0.35 * stageScale;
    tPivot.add(tailFan);
    root.add(tPivot);
    tailPivot = tPivot;
  } else if (bodyPlan === 'placoderm_leviathan') {
    // Dunkleosteus, Megalodon, Mosasaurus, Ballena Azul, Orca, Tiktaalik
    const fusiformGeo = new THREE.CapsuleGeometry(0.38 * stageScale, 1.15 * stageScale, 10, 20);
    geometries.push(fusiformGeo);
    coreMesh = new THREE.Mesh(fusiformGeo, somaMat);
    coreMesh.rotation.x = Math.PI * 0.5;
    coreMesh.position.y = 0.16 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    if ((bioForm?.traits?.dorsalSail ?? 0) > 0.2) {
      const finGeo = new THREE.ConeGeometry(0.18 * stageScale, 0.65 * stageScale, 4);
      geometries.push(finGeo);
      const fin = new THREE.Mesh(finGeo, accentMat);
      fin.position.set(0, 0.52 * stageScale, -0.05 * stageScale);
      fin.rotation.x = -0.35;
      fin.scale.set(0.35, 1, 1.2);
      root.add(fin);
    }

    // Lateral pectoral hydro-fins
    const pecGeo = new THREE.ConeGeometry(0.22 * stageScale, 0.8 * stageScale, 5);
    geometries.push(pecGeo);
    for (const side of [-1, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.34 * stageScale, 0.08 * stageScale, 0.22 * stageScale);
      const pec = new THREE.Mesh(pecGeo, accentMat);
      pec.rotation.z = -side * Math.PI * 0.55;
      pec.scale.set(0.35, 1, 0.9);
      pec.position.x = side * 0.32 * stageScale;
      wPivot.add(pec);
      root.add(wPivot);
      wingNodes.push({ pivot: wPivot, side, phase: 0, baseRotZ: 0 });
    }

    // Shearing jaw/fangs if apex predator
    if ((bioForm?.traits?.fangs ?? 0) > 0.45) {
      const fL = new THREE.Mesh(toothGeo, boneMat);
      fL.position.set(-0.14 * stageScale, 0.04 * stageScale, 0.9 * stageScale);
      fL.rotation.x = Math.PI * 0.72;
      const fR = new THREE.Mesh(toothGeo, boneMat);
      fR.position.set(0.14 * stageScale, 0.04 * stageScale, 0.9 * stageScale);
      fR.rotation.x = Math.PI * 0.72;
      root.add(fL, fR);
    }

    addEye(-0.26 * stageScale, 0.28 * stageScale, 0.64 * stageScale, 0.072, 0);
    addEye(0.26 * stageScale, 0.28 * stageScale, 0.64 * stageScale, 0.072, 1);
    root.add(eyesGroup);

    const tPivot = new THREE.Group();
    tPivot.position.set(0, 0.16 * stageScale, -0.78 * stageScale);
    const flukeGeo = new THREE.ConeGeometry(0.38 * stageScale, 0.78 * stageScale, 4);
    geometries.push(flukeGeo);
    const fluke = new THREE.Mesh(flukeGeo, accentMat);
    fluke.rotation.x = Math.PI * 0.5;
    fluke.scale.set(0.28, 1.0, 1.35);
    fluke.position.z = -0.35 * stageScale;
    tPivot.add(fluke);
    root.add(tPivot);
    tailPivot = tPivot;
  } else if (bodyPlan === 'armored_megafauna' || bodyPlan === 'saber_predator') {
    // Stegosaurus, Triceratops, Ankylosaurus, Mammuthus, Glyptodon, Dimetrodon, Smilodon, Panthera
    const torsoGeo = new THREE.SphereGeometry(0.48 * stageScale, 22, 18);
    geometries.push(torsoGeo);
    coreMesh = new THREE.Mesh(torsoGeo, somaMat);
    coreMesh.scale.set(bioForm?.traits?.shellSpiral ? 1.18 : 0.88, bioForm?.traits?.shellSpiral ? 1.05 : 0.84, 1.48);
    coreMesh.position.y = 0.22 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    // 4 Quadruped legs
    attachPairedLimb(root, -0.32 * stageScale, 0.04 * stageScale, 0.42 * stageScale, -1, true, 0.92, 0.95, 0.92);
    attachPairedLimb(root, 0.32 * stageScale, 0.04 * stageScale, 0.42 * stageScale, 1, true, 0.92, 0.95, 0.92);
    attachPairedLimb(root, -0.32 * stageScale, 0.04 * stageScale, -0.42 * stageScale, -1, false, 0.95, 0.95, 0.95);
    attachPairedLimb(root, 0.32 * stageScale, 0.04 * stageScale, -0.42 * stageScale, 1, false, 0.95, 0.95, 0.95);

    // Skull & specialized horns / saber canines / mammoth tusks
    const nPivot = new THREE.Group();
    nPivot.position.set(0, 0.26 * stageScale, 0.68 * stageScale);
    const craniumGeo = new THREE.SphereGeometry(0.26 * stageScale, 16, 16);
    geometries.push(craniumGeo);
    const cranium = new THREE.Mesh(craniumGeo, somaMat);
    cranium.scale.set(0.95, 0.88, 1.28);
    cranium.position.set(0, 0.06 * stageScale, 0.22 * stageScale);
    nPivot.add(cranium);

    if ((bioForm?.traits?.hornsOrCrest ?? 0) > 0.5) {
      if ((bioForm?.traits?.tentacles ?? 0) === 1) {
        // Mammuthus trunk + curved ivory tusks
        const trunkCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.02 * stageScale, 0.42 * stageScale),
          new THREE.Vector3(0, -0.34 * stageScale, 0.62 * stageScale),
          new THREE.Vector3(0, -0.42 * stageScale, 0.42 * stageScale),
        ]);
        const trunkGeo = new THREE.TubeGeometry(trunkCurve, 12, 0.075 * stageScale, 8, false);
        geometries.push(trunkGeo);
        nPivot.add(new THREE.Mesh(trunkGeo, somaMat));
        for (const side of [-1, 1]) {
          const tuskCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.14 * stageScale, -0.05 * stageScale, 0.36 * stageScale),
            new THREE.Vector3(side * 0.28 * stageScale, -0.18 * stageScale, 0.72 * stageScale),
            new THREE.Vector3(side * 0.22 * stageScale, 0.12 * stageScale, 0.88 * stageScale),
          ]);
          const tuskGeo = new THREE.TubeGeometry(tuskCurve, 12, 0.045 * stageScale, 8, false);
          geometries.push(tuskGeo);
          nPivot.add(new THREE.Mesh(tuskGeo, boneMat));
        }
      } else {
        // Triceratops bony occipital frill + 3 horns
        const frillGeo = new THREE.CylinderGeometry(0.46 * stageScale, 0.36 * stageScale, 0.08 * stageScale, 16, 1, false, 0, Math.PI);
        geometries.push(frillGeo);
        const frill = new THREE.Mesh(frillGeo, accentMat);
        frill.rotation.y = Math.PI * 0.5;
        frill.rotation.z = Math.PI * 0.35;
        frill.position.set(0, 0.22 * stageScale, 0.04 * stageScale);
        nPivot.add(frill);

        for (const side of [-1, 1]) {
          const horn = new THREE.Mesh(hornGeo, boneMat);
          horn.rotation.x = Math.PI * 0.4;
          horn.position.set(side * 0.16 * stageScale, 0.22 * stageScale, 0.48 * stageScale);
          nPivot.add(horn);
        }
      }
    }

    if ((bioForm?.traits?.fangs ?? 0) >= 0.75) {
      // Dramatic Smilodon curved saber canines
      for (const side of [-1, 1]) {
        const saber = new THREE.Mesh(toothGeo, boneMat);
        saber.scale.set(1.1, 1.45, 1.1);
        saber.rotation.x = Math.PI * 0.92;
        saber.position.set(side * 0.11 * stageScale, -0.14 * stageScale, 0.44 * stageScale);
        nPivot.add(saber);
      }
    }

    if ((bioForm?.traits?.plateCount ?? 0) >= 6 && !bioForm?.traits?.shellSpiral) {
      // Stegosaurus diamond dorsal plates
      const pCount = Math.min(10, bioForm?.traits?.plateCount ?? 8);
      const plateGeo = new THREE.OctahedronGeometry(0.18 * stageScale, 0);
      geometries.push(plateGeo);
      for (let i = 0; i < pCount; i++) {
        const t = i / (pCount - 1);
        const plate = new THREE.Mesh(plateGeo, accentMat);
        plate.scale.set(0.24, 1.45 - Math.abs(t - 0.5) * 0.6, 0.95);
        plate.position.set((i % 2 === 0 ? -1 : 1) * 0.1 * stageScale, 0.62 * stageScale, (0.55 - t * 1.15) * stageScale);
        root.add(plate);
      }
    } else if ((bioForm?.traits?.dorsalSail ?? 0) >= 0.7) {
      // Dimetrodon dorsal thermal sail
      const dimSailGeo = new THREE.CylinderGeometry(0.65 * stageScale, 0.65 * stageScale, 0.05, 18, 1, false, 0, Math.PI);
      geometries.push(dimSailGeo);
      const dimSail = new THREE.Mesh(dimSailGeo, membraneMat);
      dimSail.rotation.z = Math.PI * 0.5;
      dimSail.rotation.y = Math.PI * 0.5;
      dimSail.position.set(0, 0.52 * stageScale, 0);
      root.add(dimSail);
    }

    addEye(-0.18 * stageScale, 0.12 * stageScale, 0.36 * stageScale, 0.056, 0);
    addEye(0.18 * stageScale, 0.12 * stageScale, 0.36 * stageScale, 0.056, 1);
    nPivot.add(eyesGroup);
    root.add(nPivot);
    neckPivot = nPivot;

    const tPivot = new THREE.Group();
    tPivot.position.set(0, 0.16 * stageScale, -0.68 * stageScale);
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.05 * stageScale, -0.6 * stageScale),
    ]);
    const tGeo = new THREE.TubeGeometry(tCurve, 10, 0.09 * stageScale, 8, false);
    geometries.push(tGeo);
    tPivot.add(new THREE.Mesh(tGeo, somaMat));
    if (bioForm?.traits?.armored) {
      const clubGeo = new THREE.DodecahedronGeometry(0.16 * stageScale, 0);
      geometries.push(clubGeo);
      const club = new THREE.Mesh(clubGeo, boneMat);
      club.position.set(0, -0.05 * stageScale, -0.64 * stageScale);
      tPivot.add(club);
    }
    root.add(tPivot);
    tailPivot = tPivot;
  } else if (bodyPlan === 'cambrian_arthropod' || bodyPlan === 'ediacaran_frond') {
    // Anomalocaris, Opabinia, Trilobite, Dickinsonia, Pikaia
    const segCount = Math.min(12, Math.max(6, bioForm?.traits?.plateCount ?? 8));
    const coreGeo = new THREE.SphereGeometry(0.42 * stageScale, 18, 16);
    geometries.push(coreGeo);
    coreMesh = new THREE.Mesh(coreGeo, somaMat);
    coreMesh.scale.set(1.25, 0.36, 1.55);
    coreMesh.position.y = 0.1 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    const segGeo = new THREE.TorusGeometry(0.32 * stageScale, 0.09 * stageScale, 8, 18, Math.PI * 1.2);
    geometries.push(segGeo);
    for (let i = 0; i < segCount; i++) {
      const t = i / (segCount - 1);
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? somaMat : accentMat);
      const taper = 1 - Math.abs(t - 0.35) * 0.65;
      seg.scale.set(taper * 1.2, taper * 0.7, 1.0);
      seg.rotation.x = Math.PI * 0.5;
      seg.position.set(0, 0.14 * stageScale, (0.58 - t * 1.28) * stageScale);
      root.add(seg);

      // Lateral swimming flaps / chitin legs
      for (const side of [-1, 1]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(side * 0.34 * taper * stageScale, 0.06 * stageScale, (0.52 - t * 1.22) * stageScale);
        const flapGeo = new THREE.BoxGeometry(0.32 * taper * stageScale, 0.03 * stageScale, 0.12 * stageScale);
        geometries.push(flapGeo);
        const flap = new THREE.Mesh(flapGeo, membraneMat);
        flap.position.x = side * 0.16 * taper * stageScale;
        wPivot.add(flap);
        root.add(wPivot);
        wingNodes.push({ pivot: wPivot, side, phase: i * 0.45, baseRotZ: 0 });
      }
    }

    const eyeN = Math.min(5, bioForm?.id === 'opabinia_regalis' ? 5 : 2);
    for (let i = 0; i < eyeN; i++) {
      const a = (i - (eyeN - 1) / 2) * 0.38;
      addEye(Math.sin(a) * 0.3 * stageScale, 0.24 * stageScale, (0.62 + Math.cos(a) * 0.14) * stageScale, 0.072, i);
    }
    root.add(eyesGroup);
  } else {
    // cephalopod_mollusk: Ammonite coiled spiral or Squid/Octopus mantle + tentacles
    const mantleGeo = bioForm?.traits?.shellSpiral
      ? new THREE.TorusKnotGeometry(0.42 * stageScale, 0.18 * stageScale, 64, 14, 2, 1)
      : new THREE.CapsuleGeometry(0.36 * stageScale, 0.72 * stageScale, 10, 20);
    geometries.push(mantleGeo);
    coreMesh = new THREE.Mesh(mantleGeo, somaMat);
    coreMesh.position.y = 0.45 * stageScale;
    coreMesh.castShadow = true;
    root.add(coreMesh);

    addEye(-0.24 * stageScale, 0.24 * stageScale, 0.34 * stageScale, 0.095, 0);
    addEye(0.24 * stageScale, 0.24 * stageScale, 0.34 * stageScale, 0.095, 1);
    root.add(eyesGroup);
  }

  // Inner Bioluminescent Cosmic Nucleus Heart (present in every metamorphosis as living soul anchor!)
  const heartDetail = archetype > 0.5 ? 2 : 1;
  const heartGeo = new THREE.IcosahedronGeometry(0.24 * stageScale, heartDetail);
  geometries.push(heartGeo);
  const heartMat = new THREE.MeshStandardMaterial({
    color: emissiveGlow,
    emissive: emissiveGlow,
    emissiveIntensity: 1.7 + morphology.luminescence * 1.4,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  materials.push(heartMat);
  const innerHeart = new THREE.Mesh(heartGeo, heartMat);
  innerHeart.position.set(0, bodyPlan === 'homunculus_base' ? 0.34 * stageScale : 0.28 * stageScale, 0.08 * stageScale);
  root.add(innerHeart);

  // Dorsal Crystalline Spires (full for base homunculus, minimal subtle accents on species forms)
  const crystalCount =
    bodyPlan === 'homunculus_base'
      ? stage === 'germinal'
        ? 2
        : Math.round(4 + morphology.crystalGrowth * 6)
      : 0;
  if (crystalCount > 0) {
    const shardShape = new THREE.Shape();
    shardShape.moveTo(0, 0);
    shardShape.lineTo(0.08 + archetype * 0.04, 0.32);
    shardShape.lineTo(0, 0.72 + membrane * 0.18);
    shardShape.lineTo(-(0.08 + archetype * 0.04), 0.32);
    shardShape.closePath();

    const shardGeo = new THREE.ExtrudeGeometry(shardShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    shardGeo.center();
    geometries.push(shardGeo);

    const shardMat = new THREE.MeshPhysicalMaterial({
      color: valence < 0 ? violetAbyss : emissiveGlow,
      roughness: 0.1,
      metalness: 0.28,
      clearcoat: 1.0,
      emissive: valence < 0 ? emissiveGlow : goldColor,
      emissiveIntensity: 0.68,
      transparent: true,
      opacity: 0.88,
    });
    materials.push(shardMat);

    for (let i = 0; i < crystalCount; i++) {
      const shard = new THREE.Mesh(shardGeo, shardMat);
      const t = crystalCount === 1 ? 0.5 : i / (crystalCount - 1);
      const asymJitter = valence < 0 ? Math.sin(i * 2.7 + archetype * 4) * 0.28 : 0;
      const angle = (t - 0.5) * 1.55 + asymJitter;
      const scale = (0.46 + morphology.crystalGrowth * 0.68) * (1 - Math.abs(t - 0.5) * 0.38) * stageScale;
      shard.scale.set(scale, scale, scale);
      shard.position.set(
        Math.sin(angle) * 0.28 * (1 - morphology.symmetry * 0.35),
        (0.68 - t * 0.9) * stageScale,
        -0.36 * stageScale
      );
      const baseRotX = -0.58 - t * 0.35;
      const baseRotZ = angle * 0.48;
      shard.rotation.x = baseRotX;
      shard.rotation.z = baseRotZ;
      shard.castShadow = true;
      crystalGroup.add(shard);
      spireNodes.push({ mesh: shard, baseRotX, baseRotZ, phase: i * 0.65 });
    }
    coreMesh.add(crystalGroup);
  }

  // Articulated Tentacles (full for homunculus_base & cephalopods; frontal pincers for cambrian arthropods)
  const tendrilMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    map: albedoMap,
    roughnessMap,
    bumpMap,
    bumpScale: 0.02,
    normalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughness: Math.min(0.95, morphology.surfaceRoughness + 0.28),
    metalness: 0.24,
    clearcoat: 0.58,
    iridescence: 0.35,
    emissive: emissiveGlow,
    emissiveIntensity: 0.24 + morphology.luminescence * 0.3,
  });
  materials.push(tendrilMat);

  const tendrilCountToBuild =
    bodyPlan === 'homunculus_base'
      ? Math.max(4, morphology.tendrilCount)
      : bodyPlan === 'cephalopod_mollusk'
      ? Math.max(8, bioForm?.traits?.tentacles ?? 8)
      : bodyPlan === 'cambrian_arthropod'
      ? Math.min(4, bioForm?.traits?.tentacles ?? 2)
      : 0;

  for (let i = 0; i < tendrilCountToBuild; i++) {
    const isCambrian = bodyPlan === 'cambrian_arthropod';
    const radialAngle = isCambrian
      ? (i % 2 === 0 ? -0.45 : 0.45) + (i > 1 ? 0.3 : 0)
      : (i / tendrilCountToBuild) * Math.PI * 2 + archetype * 0.6;
    const isLower = bodyPlan === 'cephalopod_mollusk' ? true : i % 2 === 1;
    const asym = (1 - morphology.symmetry) * Math.sin(i * 1.9 + archetype * 4) * 0.28;
    const reach = (isCambrian ? 0.55 : 0.82 + morphology.branching * 0.72) * stageScale;
    const baseY = bodyPlan === 'cephalopod_mollusk' ? -0.02 * stageScale : isLower ? -0.34 * stageScale : 0.18 * stageScale;

    const cosA = isCambrian ? Math.sin(radialAngle) : Math.cos(radialAngle + asym);
    const sinA = isCambrian ? Math.cos(radialAngle) : Math.sin(radialAngle + asym);

    const rootPivot = new THREE.Group();
    rootPivot.position.set(cosA * 0.22 * stageScale, baseY, (isCambrian ? 0.68 : sinA * 0.22) * stageScale);

    const midPt = new THREE.Vector3(cosA * 0.44 * reach, (isLower ? -0.22 : 0.18) * reach, sinA * 0.44 * reach);
    const proxCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(cosA * 0.22 * reach, (isLower ? -0.1 : 0.12) * reach, sinA * 0.22 * reach),
      midPt,
    ]);
    const proxGeo = new THREE.TubeGeometry(proxCurve, 10, (isLower ? 0.044 : 0.032) * stageScale, 7, false);
    geometries.push(proxGeo);
    const proxMesh = new THREE.Mesh(proxGeo, tendrilMat);
    proxMesh.castShadow = true;
    rootPivot.add(proxMesh);

    const distalPivot = new THREE.Group();
    distalPivot.position.copy(midPt);
    const distalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(cosA * 0.34 * reach - sinA * 0.18 * reach, (isLower ? -0.26 : -0.16) * reach, sinA * 0.34 * reach),
      new THREE.Vector3(cosA * 0.22 * reach + sinA * 0.28 * reach, (isLower ? -0.48 : -0.42) * reach, sinA * 0.22 * reach),
    ]);
    const distalGeo = new THREE.TubeGeometry(distalCurve, 12, (isLower ? 0.028 : 0.02) * stageScale, 6, false);
    geometries.push(distalGeo);
    const distalMesh = new THREE.Mesh(distalGeo, tendrilMat);
    distalMesh.castShadow = true;
    distalPivot.add(distalMesh);

    rootPivot.add(distalPivot);
    root.add(rootPivot);
    tendrils.push({
      rootPivot,
      distalPivot,
      baseRotZ: 0,
      phase: i * 0.72,
      speedMult: isLower ? 1.25 : 1.5,
    });
  }

  // Non-Euclidean Antique Gold Astrolabe Halo (signature soul ring; scaled lighter on animal forms)
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, bodyPlan === 'primate_hominid' ? 1.15 * stageScale : 0.72 * stageScale, 0);

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: goldColor,
    metalness: 0.94,
    roughness: 0.15,
    anisotropy: 0.85,
    clearcoat: 0.65,
    emissive: valence >= 0 ? goldColor : violetAbyss,
    emissiveIntensity: valence >= 0 ? 0.32 : 0.16,
  });
  materials.push(goldMat);

  const ringCount = bioForm
    ? 2
    : (stage === 'germinal' ? 2 : stage === 'larval' ? 3 : stage === 'transcendent' ? 5 : 4) +
      Math.min(3, Math.floor(qCoherence)) +
      mutabilityExtraRings;
  for (let r = 0; r < ringCount; r++) {
    const radius = (bioForm ? 0.56 + r * 0.22 : 0.74 + r * 0.24 + Math.min(0.35, morphology.crownStructure * 0.22)) * stageScale;
    const tube = (bioForm ? 0.011 : 0.017 - r * 0.0016) * stageScale;
    const ringGeo = new THREE.TorusGeometry(radius, Math.max(0.007, tube), 12, 60);
    geometries.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, goldMat);
    ringMesh.rotation.x = Math.PI / 2 + (r - 1.2) * (valence < 0 ? 0.62 : 0.36) + (archetype - 0.5) * 0.25;
    ringMesh.rotation.y = r * 0.78;
    crownGroup.add(ringMesh);
  }
  root.add(crownGroup);

  // Expanding metamorphosis shockwave ring
  const metaRingGeo = new THREE.TorusGeometry(1.25, 0.026, 12, 64);
  geometries.push(metaRingGeo);
  const metaRingMat = new THREE.MeshBasicMaterial({
    color: emissiveGlow,
    transparent: true,
    opacity: 0,
  });
  materials.push(metaRingMat);
  const metamorphosisRing = new THREE.Mesh(metaRingGeo, metaRingMat);
  metamorphosisRing.rotation.x = Math.PI / 2;
  root.add(metamorphosisRing);

  // Ambient Bio-Spore Particle Field
  const particleCount = Math.round(30 + morphology.auraDensity * 42);
  const moteGeo = new THREE.OctahedronGeometry(0.025, 0);
  geometries.push(moteGeo);
  const moteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: emissiveGlow,
    emissiveIntensity: 1.9,
    roughness: 0.18,
  });
  materials.push(moteMat);

  const particlesMesh = new THREE.InstancedMesh(moteGeo, moteMat, particleCount);
  particlesMesh.frustumCulled = false;

  const particleSeeds: HomunculusRig['particleSeeds'] = [];
  const tempColor = new THREE.Color();
  for (let i = 0; i < particleCount; i++) {
    const isGoldMote = valence >= 0 ? i % 3 === 0 : i % 5 === 0;
    tempColor.copy(isGoldMote ? goldColor : emissiveGlow);
    particlesMesh.setColorAt(i, tempColor);
    particleSeeds.push({
      radius: 1.05 + (i % 8) * 0.22,
      speed: (0.2 + (i % 6) * 0.07) * (i % 2 === 0 ? 1 : -1),
      angle: (i / particleCount) * Math.PI * 2,
      yOffset: ((i % 11) - 5) * 0.26,
      scale: 0.65 + (i % 4) * 0.35,
    });
  }
  if (particlesMesh.instanceColor) particlesMesh.instanceColor.needsUpdate = true;
  root.add(particlesMesh);

  return {
    root,
    coreMesh,
    innerHeart,
    crownGroup,
    metamorphosisRing,
    tendrils,
    eyeNodes,
    eyesGroup,
    spireNodes,
    crystalGroup,
    wingNodes,
    limbNodes,
    tailPivot,
    neckPivot,
    locomotionMode,
    bodyPlan,
    particlesMesh,
    particleSeeds,
    shaderUniforms,
    disposables: { geometries, materials, textures },
  };
}

export function disposeHomunculusRig(rig: HomunculusRig | null, scene: THREE.Scene): void {
  if (!rig) return;
  scene.remove(rig.root);
  rig.disposables.geometries.forEach((g) => g.dispose());
  rig.disposables.materials.forEach((m) => m.dispose());
  rig.disposables.textures.forEach((t) => t.dispose());
}
