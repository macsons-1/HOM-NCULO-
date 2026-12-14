import * as THREE from 'three';
import type { ArtisticStyleMode } from '../graphics/GraphicsProfileManager';
import type { WorldSeedBlueprint } from '../graphics/director/DirectorState';
import {
  createSeededPrng,
  getProceduralTerrainHeight,
} from '../graphics/director/WorldGenerationDirector';
import type {
  DefenseSystemEntry,
  DefenseSystemKind,
  EcosystemSupervisorState,
  OffspringEntity,
  WorldStructureNode,
} from '../types/homunculus';
import { createInitialEcosystemState } from '../engine/ecosystemEngine';

export interface AnimatedOffspringRig {
  group: THREE.Group;
  orbitRadius: number;
  orbitSpeed: number;
  baseAngle: number;
  phase: number;
  ring: THREE.Mesh;
}

export interface AnimatedFloraRig {
  group: THREE.Group;
  bulb: THREE.Mesh;
  petals: THREE.Mesh[];
  baseY: number;
  phase: number;
}

export interface AnimatedArachnidRig {
  group: THREE.Group;
  legs: THREE.Group[];
  eye: THREE.Mesh;
  phase: number;
}

export interface AnimatedCommunityRig {
  group: THREE.Group;
  core: THREE.Mesh;
  orbiters: THREE.Mesh[];
  orbitSpeed: number;
  ring: THREE.Mesh;
}

export interface AnimatedPredatorRig {
  group: THREE.Group;
  core: THREE.Mesh;
  spines: THREE.Mesh[];
  eye: THREE.Mesh;
  halo: THREE.Mesh;
  phase: number;
  isEvaded: boolean;
}

export interface AnimatedDefenseRig {
  group: THREE.Group;
  core: THREE.Mesh;
  shieldRing: THREE.Mesh;
  orbitRadius: number;
  orbitSpeed: number;
  baseAngle: number;
  kind: DefenseSystemKind;
  phase: number;
}

export interface WorldEnvironmentRig {
  root: THREE.Group;
  limboGroup: THREE.Group;
  quantumGyros: THREE.Mesh[];
  worldStructuresGroup: THREE.Group;
  animatedLanterns: THREE.Mesh[];
  offspringRigs: AnimatedOffspringRig[];
  floraRigs: AnimatedFloraRig[];
  arachnidRigs: AnimatedArachnidRig[];
  communityRigs: AnimatedCommunityRig[];
  predatorRigs: AnimatedPredatorRig[];
  defenseRigs: AnimatedDefenseRig[];
  update: (elapsed: number, delta: number, tension?: number, voicePulse?: number) => void;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures?: THREE.Texture[];
  };
}

function createBasaltMyceliumTextures(
  chamberColor: THREE.Color,
  goldColor: THREE.Color,
  inLimbo: boolean,
  size: 256 | 512 = 512,
  retroNearest = false
): {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const emissiveCanvas = document.createElement('canvas');
  for (const c of [colorCanvas, roughCanvas, bumpCanvas, emissiveCanvas]) {
    c.width = c.height = size;
  }

  const cCtx = colorCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const bg = cCtx.createRadialGradient(256, 256, 16, 256, 256, 256);
  bg.addColorStop(0, inLimbo ? '#0e1628' : '#0a0d18');
  bg.addColorStop(0.55, '#070911');
  bg.addColorStop(1, '#030407');
  cCtx.fillStyle = bg;
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = inLimbo ? 'rgb(68,74,92)' : 'rgb(120,126,140)';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = 'rgb(0,0,0)';
  eCtx.fillRect(0, 0, size, size);

  let seed = 8191;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 7 + rand() * 32;

    const shade = Math.floor(10 + rand() * 22);
    cCtx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 14}, 0.28)`;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();

    const hVal = Math.floor(80 + rand() * 88);
    bCtx.fillStyle = `rgba(${hVal},${hVal},${hVal},0.35)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
    bCtx.fill();

    const rVal = Math.floor(70 + rand() * 110);
    rCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.32)`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad * 0.75, 0, Math.PI * 2);
    rCtx.fill();
  }

  const chamberHex = `#${chamberColor.getHexString()}`;
  const goldHex = `#${goldColor.getHexString()}`;

  for (let ray = 0; ray < 16; ray++) {
    let px = 256;
    let py = 256;
    let angle = (ray / 16) * Math.PI * 2 + (rand() - 0.5) * 0.2;

    eCtx.beginPath();
    cCtx.beginPath();
    bCtx.beginPath();
    eCtx.moveTo(px, py);
    cCtx.moveTo(px, py);
    bCtx.moveTo(px, py);

    for (let step = 0; step < 9; step++) {
      angle += (rand() - 0.5) * 0.5;
      const dist = 14 + rand() * 20;
      px += Math.cos(angle) * dist;
      py += Math.sin(angle) * dist;
      eCtx.lineTo(px, py);
      cCtx.lineTo(px, py);
      bCtx.lineTo(px, py);
    }

    const isGold = ray % 3 === 0;
    const strokeHex = isGold ? goldHex : chamberHex;

    eCtx.strokeStyle = strokeHex;
    eCtx.globalAlpha = inLimbo ? 0.65 : 0.42;
    eCtx.lineWidth = isGold ? 2.2 : 1.4;
    eCtx.stroke();

    cCtx.strokeStyle = strokeHex;
    cCtx.globalAlpha = 0.28;
    cCtx.lineWidth = 2.4;
    cCtx.stroke();

    bCtx.strokeStyle = 'rgb(210,210,210)';
    bCtx.globalAlpha = 0.45;
    bCtx.lineWidth = 2.0;
    bCtx.stroke();
  }

  eCtx.globalAlpha = 1;
  cCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  for (const t of [colorMap, roughnessMap, bumpMap, emissiveMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (retroNearest) {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
    }
  }

  return { colorMap, roughnessMap, bumpMap, emissiveMap };
}

function buildCompositeStructure(
  node: WorldStructureNode,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[]
): THREE.Group {
  const g = new THREE.Group();
  const safePrimary =
    typeof node.primaryHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(node.primaryHex.trim())
      ? node.primaryHex.trim()
      : '#38bdf8';
  const safeSecondary =
    typeof node.secondaryHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(node.secondaryHex.trim())
      ? node.secondaryHex.trim()
      : '#d4af37';
  const primary = new THREE.Color(safePrimary);
  const secondary = new THREE.Color(safeSecondary);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: primary,
    roughness: 0.24,
    metalness: 0.48,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
    emissive: primary,
    emissiveIntensity: 0.25,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: secondary,
    emissive: secondary,
    emissiveIntensity: 1.8,
    roughness: 0.12,
    metalness: 0.4,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: primary.clone().multiplyScalar(0.28),
    roughness: 0.76,
    metalness: 0.22,
  });
  materials.push(bodyMat, glowMat, baseMat);

  const plinthGeo = new THREE.CylinderGeometry(0.38, 0.52, 0.16, 8);
  geometries.push(plinthGeo);
  const plinth = new THREE.Mesh(plinthGeo, baseMat);
  plinth.position.y = 0.08;
  plinth.receiveShadow = true;
  g.add(plinth);

  if (node.kind === 'obelisk' || node.kind === 'spire') {
    const shaftGeo = new THREE.CylinderGeometry(0.08, 0.26, 1.45, node.kind === 'obelisk' ? 4 : 6);
    const tipGeo = new THREE.OctahedronGeometry(0.16, 0);
    const collarGeo = new THREE.TorusGeometry(0.24, 0.025, 8, 24);
    geometries.push(shaftGeo, tipGeo, collarGeo);

    const shaft = new THREE.Mesh(shaftGeo, bodyMat);
    shaft.position.y = 0.85;
    shaft.castShadow = true;
    const tip = new THREE.Mesh(tipGeo, glowMat);
    tip.position.y = 1.72;
    const collar = new THREE.Mesh(collarGeo, glowMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.25;
    g.add(shaft, tip, collar);
  } else if (node.kind === 'arch' || node.kind === 'sanctuary') {
    const archGeo = new THREE.TorusGeometry(0.58, 0.075, 10, 32, Math.PI);
    const orbGeo = new THREE.IcosahedronGeometry(0.18, 1);
    const pillarGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.6, 8);
    geometries.push(archGeo, orbGeo, pillarGeo);

    const arch = new THREE.Mesh(archGeo, bodyMat);
    arch.position.y = 0.7;
    arch.castShadow = true;
    const leftP = new THREE.Mesh(pillarGeo, baseMat);
    leftP.position.set(-0.58, 0.4, 0);
    const rightP = new THREE.Mesh(pillarGeo, baseMat);
    rightP.position.set(0.58, 0.4, 0);
    const orb = new THREE.Mesh(orbGeo, glowMat);
    orb.position.y = 0.72;
    g.add(arch, leftP, rightP, orb);
  } else if (node.kind === 'flora' || node.kind === 'lantern') {
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.14, 0),
      new THREE.Vector3(0.08, 0.55, 0.04),
      new THREE.Vector3(-0.04, 1.05, -0.02),
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 10, 0.045, 7, false);
    const bulbGeo = new THREE.DodecahedronGeometry(0.19, 1);
    const petalGeo = new THREE.ConeGeometry(0.12, 0.34, 5);
    geometries.push(stemGeo, bulbGeo, petalGeo);

    const stem = new THREE.Mesh(stemGeo, baseMat);
    const bulb = new THREE.Mesh(bulbGeo, glowMat);
    bulb.position.set(-0.04, 1.12, -0.02);
    g.add(stem, bulb);
    for (let p = 0; p < 4; p++) {
      const petal = new THREE.Mesh(petalGeo, bodyMat);
      const a = (p / 4) * Math.PI * 2;
      petal.position.set(-0.04 + Math.cos(a) * 0.18, 1.08, -0.02 + Math.sin(a) * 0.18);
      petal.rotation.z = -Math.cos(a) * 0.7;
      petal.rotation.x = Math.sin(a) * 0.7;
      g.add(petal);
    }
  } else {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const a = t * Math.PI * 3.2;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.24, 0.16 + t * 1.35, Math.sin(a) * 0.24));
    }
    const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.04, 8, false);
    const crownGeo = new THREE.OctahedronGeometry(0.16, 1);
    geometries.push(helixGeo, crownGeo);
    const helix = new THREE.Mesh(helixGeo, bodyMat);
    const crown = new THREE.Mesh(crownGeo, glowMat);
    crown.position.y = 1.62;
    g.add(helix, crown);
  }

  g.position.set(node.posX, -1.6, node.posZ);
  g.rotation.y = node.rotationY;
  g.scale.setScalar(node.scale || 1);
  return g;
}

export function buildWorldEnvironmentRig(
  worldNodes: WorldStructureNode[],
  offspring: OffspringEntity[],
  quantumModules: string[],
  inLimbo: boolean,
  valence: number,
  worldTintHex?: string,
  ecosystemInput?: EcosystemSupervisorState,
  creatureDefenseState?: {
    worldArenaRadius?: number;
    worldExpansionTier?: number;
    defenseSystems?: DefenseSystemEntry[];
    dynamicMutationCount?: number;
    worldGraphics?: {
      particleDensity?: number;
      detailLevel?: 'low' | 'medium' | 'high' | 'ultra';
      volumetricsEnabled?: boolean;
      artisticStyle?: ArtisticStyleMode;
      directorBlueprint?: WorldSeedBlueprint;
      lodDistanceBias?: number;
    };
  }
): WorldEnvironmentRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const gfx = creatureDefenseState?.worldGraphics;
  const detailLevel = gfx?.detailLevel ?? 'high';
  const particleDensity = Math.min(1.5, Math.max(0.2, gfx?.particleDensity ?? 1.0));
  const volumetricsEnabled = gfx?.volumetricsEnabled ?? true;
  const artisticStyle = gfx?.artisticStyle ?? 'cinematic_realism';

  const ecosystem = ecosystemInput || createInitialEcosystemState();
  const effectiveArenaRadius = Math.max(
    8.6,
    creatureDefenseState?.worldArenaRadius ?? ecosystem.worldArenaRadius ?? 8.6
  );
  const arenaScale = Math.min(3.5, effectiveArenaRadius / 8.6);
  const expansionTier = Math.max(
    1,
    creatureDefenseState?.worldExpansionTier ?? ecosystem.worldExpansionTier ?? 1
  );

  const limboGroup = new THREE.Group();
  const quantumGyros: THREE.Mesh[] = [];

  const chamberColor = new THREE.Color(worldTintHex || (valence < 0 ? '#7c3aed' : '#38bdf8'));
  const goldColor = new THREE.Color('#d4af37');

  const floorTexSize: 256 | 512 =
    detailLevel === 'low' || artisticStyle === 'retro_ps1' ? 256 : 512;
  const floorMaps = createBasaltMyceliumTextures(
    chamberColor,
    goldColor,
    inLimbo,
    floorTexSize,
    artisticStyle === 'retro_ps1'
  );
  textures.push(floorMaps.colorMap, floorMaps.roughnessMap, floorMaps.bumpMap, floorMaps.emissiveMap);

  const circleSegments = detailLevel === 'low' ? 36 : detailLevel === 'medium' ? 48 : 72;
  const floorRingGeo = new THREE.RingGeometry(1.15, 1.21, circleSegments);
  const outerRingGeo = new THREE.RingGeometry(
    2.45 * Math.min(1.6, arenaScale),
    2.51 * Math.min(1.6, arenaScale),
    circleSegments
  );
  const gridCircleGeo = new THREE.CircleGeometry((inLimbo ? 11.2 : 8.6) * arenaScale, circleSegments);
  geometries.push(floorRingGeo, outerRingGeo, gridCircleGeo);

  const floorDiscMat = new THREE.MeshPhysicalMaterial({
    map: floorMaps.colorMap,
    roughnessMap: floorMaps.roughnessMap,
    bumpMap: floorMaps.bumpMap,
    bumpScale: 0.042,
    emissiveMap: floorMaps.emissiveMap,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: inLimbo ? 0.16 : 0.05,
    roughness: inLimbo ? 0.62 : 0.85,
    metalness: inLimbo ? 0.22 : 0.08,
    clearcoat: inLimbo ? 0.25 : 0.05,
    clearcoatRoughness: 0.45,
    transparent: true,
    opacity: inLimbo ? 0.42 : 0.16,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: inLimbo ? chamberColor : goldColor,
    transparent: true,
    opacity: inLimbo ? 0.65 : 0.32,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  materials.push(floorDiscMat, ringMat);

  const floorDisc = new THREE.Mesh(gridCircleGeo, floorDiscMat);
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.y = -1.62;
  floorDisc.receiveShadow = true;
  limboGroup.add(floorDisc);

  const innerRing = new THREE.Mesh(floorRingGeo, ringMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = -1.6;
  const outerRing = new THREE.Mesh(outerRingGeo, ringMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = -1.59;
  limboGroup.add(innerRing, outerRing);

  const expRingCount = Math.min(5, Math.max(0, expansionTier - 1));
  for (let r = 0; r < expRingCount; r++) {
    const rInner = 4.2 * Math.pow(1.25, r);
    const eGeo = new THREE.RingGeometry(rInner, rInner + 0.055, 64);
    const eMat = new THREE.MeshBasicMaterial({
      color: r % 2 === 0 ? chamberColor : goldColor,
      transparent: true,
      opacity: Math.max(0.14, 0.4 - r * 0.05),
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    geometries.push(eGeo);
    materials.push(eMat);
    const eMesh = new THREE.Mesh(eGeo, eMat);
    eMesh.rotation.x = -Math.PI / 2;
    eMesh.position.y = -1.585;
    limboGroup.add(eMesh);
  }

  const outcropCount = detailLevel === 'low' ? 14 : detailLevel === 'medium' ? 20 : 28;
  const basaltColGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.4, 6);
  basaltColGeo.translate(0, 0.7, 0);
  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#1b2234',
    roughness: 0.76,
    metalness: 0.22,
  });
  const crystalTipGeo = new THREE.OctahedronGeometry(0.14, 0);
  crystalTipGeo.translate(0, 1.48, 0);
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: chamberColor,
    emissive: chamberColor,
    emissiveIntensity: inLimbo ? 1.25 : 0.7,
    roughness: 0.12,
    metalness: 0.22,
    clearcoat: 0.95,
  });
  geometries.push(basaltColGeo, crystalTipGeo);
  materials.push(basaltMat, crystalMat);

  const basaltInstanced = new THREE.InstancedMesh(basaltColGeo, basaltMat, outcropCount);
  const crystalInstanced = new THREE.InstancedMesh(crystalTipGeo, crystalMat, outcropCount);
  basaltInstanced.receiveShadow = true;

  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _e = new THREE.Euler();
  const _col = new THREE.Color();

  for (let i = 0; i < outcropCount; i++) {
    const a = (i / outcropCount) * Math.PI * 2 + (i % 3) * 0.08;
    const rad = ((inLimbo ? 7.4 : 6.2) + (i % 4) * 0.72) * Math.min(2.6, arenaScale);
    const hScale = (0.58 + (i % 5) * 0.22) * Math.min(1.65, 0.85 + arenaScale * 0.2);
    const wScale = 0.82 + ((i * 7) % 4) * 0.14;
    _p.set(Math.cos(a) * rad, -1.62, Math.sin(a) * rad);
    _e.set(((i % 3) - 1) * 0.08, a, ((i % 2) - 0.5) * 0.09);
    _q.setFromEuler(_e);
    _s.set(wScale, hScale, wScale);
    _m.compose(_p, _q, _s);
    basaltInstanced.setMatrixAt(i, _m);
    crystalInstanced.setMatrixAt(i, _m);

    _col.set('#1b2234').lerp(chamberColor, (i % 5) * 0.045);
    basaltInstanced.setColorAt(i, _col);
    _col.copy(i % 3 === 0 ? goldColor : chamberColor);
    crystalInstanced.setColorAt(i, _col);
  }
  basaltInstanced.instanceMatrix.needsUpdate = true;
  if (basaltInstanced.instanceColor) basaltInstanced.instanceColor.needsUpdate = true;
  basaltInstanced.computeBoundingSphere();
  crystalInstanced.instanceMatrix.needsUpdate = true;
  if (crystalInstanced.instanceColor) crystalInstanced.instanceColor.needsUpdate = true;
  crystalInstanced.computeBoundingSphere();
  limboGroup.add(basaltInstanced, crystalInstanced);

  // Autonomous Game Director Procedural 3D World Layer (Navigable Terrain, Instanced Biome Flora/Rocks, LOD Ruins & Interactive Nodes)
  const directorBp = gfx?.directorBlueprint;
  const lodBias = Math.max(0.5, Math.min(1.5, gfx?.lodDistanceBias ?? 1.0));
  const interactiveOrbMeshes: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const lodNodes: THREE.LOD[] = [];

  if (directorBp) {
    const dRand = createSeededPrng(directorBp.seed + directorBp.revision * 17);
    const biomePrimary = new THREE.Color(directorBp.primaryTintHex);
    const biomeSecondary = new THREE.Color(directorBp.secondaryTintHex);

    // 1. Displaced undulating navigable horizon terrain fading seamlessly into scene.fog
    const terrainSize = Math.max(36, directorBp.terrainRadius * 2);
    const terrainSegs = detailLevel === 'low' ? 28 : detailLevel === 'medium' ? 42 : 56;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vz = tPos.getZ(i);
      const h = getProceduralTerrainHeight(vx, vz, directorBp);
      tPos.setY(i, h);
    }
    terrainGeo.computeVertexNormals();
    terrainGeo.computeBoundingSphere();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: biomePrimary.clone().multiplyScalar(0.16).lerp(new THREE.Color('#090d16'), 0.65),
      roughness: artisticStyle === 'retro_ps1' ? 0.94 : 0.84,
      metalness: 0.14,
      flatShading: artisticStyle === 'retro_ps1',
    });
    geometries.push(terrainGeo);
    materials.push(terrainMat);
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.y = -1.68;
    terrainMesh.receiveShadow = true;
    root.add(terrainMesh);

    const placeOnTerrainRing = (minR: number, maxR: number) => {
      const ang = dRand() * Math.PI * 2;
      const rad = minR + dRand() * (maxR - minR);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const y = -1.63 + getProceduralTerrainHeight(x, z, directorBp);
      return { x, y, z, ang };
    };

    // 2. Instanced Organic Flora (stems + bioluminescent bulbs)
    const floraCount = Math.max(4, directorBp.floraCount);
    const fStemGeo = new THREE.CylinderGeometry(0.035, 0.085, 0.72, artisticStyle === 'retro_ps1' ? 5 : 7);
    fStemGeo.translate(0, 0.36, 0);
    const fCapGeo = new THREE.DodecahedronGeometry(0.16, artisticStyle === 'retro_ps1' ? 0 : 1);
    fCapGeo.translate(0, 0.78, 0);
    const fStemMat = new THREE.MeshStandardMaterial({
      color: '#132a24',
      roughness: 0.78,
      metalness: 0.12,
      flatShading: artisticStyle === 'retro_ps1',
    });
    const fCapMat = new THREE.MeshStandardMaterial({
      color: biomePrimary,
      emissive: biomePrimary,
      emissiveIntensity: artisticStyle === 'retro_ps1' ? 0.45 : 0.95,
      roughness: 0.28,
      metalness: 0.18,
    });
    geometries.push(fStemGeo, fCapGeo);
    materials.push(fStemMat, fCapMat);

    const floraStemInst = new THREE.InstancedMesh(fStemGeo, fStemMat, floraCount);
    const floraCapInst = new THREE.InstancedMesh(fCapGeo, fCapMat, floraCount);
    for (let i = 0; i < floraCount; i++) {
      const { x, y, z, ang } = placeOnTerrainRing(3.4, 15.5);
      const s = 0.72 + dRand() * 0.65;
      _p.set(x, y, z);
      _e.set((dRand() - 0.5) * 0.16, ang, (dRand() - 0.5) * 0.16);
      _q.setFromEuler(_e);
      _s.set(s, s * (0.85 + dRand() * 0.35), s);
      _m.compose(_p, _q, _s);
      floraStemInst.setMatrixAt(i, _m);
      floraCapInst.setMatrixAt(i, _m);

      _col.copy(biomePrimary).lerp(biomeSecondary, dRand() * 0.48);
      floraCapInst.setColorAt(i, _col);
    }
    floraStemInst.instanceMatrix.needsUpdate = true;
    floraCapInst.instanceMatrix.needsUpdate = true;
    if (floraCapInst.instanceColor) floraCapInst.instanceColor.needsUpdate = true;
    floraStemInst.computeBoundingSphere();
    floraCapInst.computeBoundingSphere();
    root.add(floraStemInst, floraCapInst);

    // 3. Instanced Geographic Rock Formations
    const rockCount = Math.max(4, directorBp.rockCount);
    const rockGeo = new THREE.DodecahedronGeometry(0.45, 0);
    rockGeo.translate(0, 0.22, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#1b2232',
      roughness: 0.88,
      metalness: 0.16,
      flatShading: true,
    });
    geometries.push(rockGeo);
    materials.push(rockMat);
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const { x, y, z, ang } = placeOnTerrainRing(4.1, 17.5);
      const sx = 0.75 + dRand() * 1.15;
      const sy = 0.55 + dRand() * 0.9;
      _p.set(x, y, z);
      _e.set((dRand() - 0.5) * 0.25, ang, (dRand() - 0.5) * 0.25);
      _q.setFromEuler(_e);
      _s.set(sx, sy, sx * (0.8 + dRand() * 0.3));
      _m.compose(_p, _q, _s);
      rockInst.setMatrixAt(i, _m);
      _col.set('#1b2232').lerp(biomePrimary, dRand() * 0.18);
      rockInst.setColorAt(i, _col);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    root.add(rockInst);

    // 4. Instanced Crystal Monoliths
    const crysCount = Math.max(3, directorBp.crystalCount);
    const crysGeo = new THREE.ConeGeometry(0.18, 1.15, 5);
    crysGeo.translate(0, 0.55, 0);
    const crysMat = new THREE.MeshPhysicalMaterial({
      color: biomeSecondary,
      emissive: biomeSecondary,
      emissiveIntensity: artisticStyle === 'retro_ps1' ? 0.35 : 0.78,
      roughness: 0.16,
      metalness: 0.32,
      clearcoat: artisticStyle === 'retro_ps1' ? 0 : 0.9,
      flatShading: artisticStyle === 'retro_ps1',
    });
    geometries.push(crysGeo);
    materials.push(crysMat);
    const crysInst = new THREE.InstancedMesh(crysGeo, crysMat, crysCount);
    for (let i = 0; i < crysCount; i++) {
      const { x, y, z, ang } = placeOnTerrainRing(4.8, 16.5);
      const s = 0.7 + dRand() * 0.95;
      _p.set(x, y, z);
      _e.set((dRand() - 0.5) * 0.32, ang, (dRand() - 0.5) * 0.32);
      _q.setFromEuler(_e);
      _s.set(s * 0.85, s * 1.25, s * 0.85);
      _m.compose(_p, _q, _s);
      crysInst.setMatrixAt(i, _m);
      _col.copy(i % 2 === 0 ? biomePrimary : biomeSecondary);
      crysInst.setColorAt(i, _col);
    }
    crysInst.instanceMatrix.needsUpdate = true;
    if (crysInst.instanceColor) crysInst.instanceColor.needsUpdate = true;
    crysInst.computeBoundingSphere();
    root.add(crysInst);

    // 5. True THREE.LOD Composite Architectural Ruins / Sanctum Monoliths
    const ruinCount = Math.max(1, Math.min(8, directorBp.ruinCount));
    const ruinBaseGeo = new THREE.BoxGeometry(0.62, 0.18, 0.62);
    const ruinPillarGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.45, 6);
    const ruinCapGeo = new THREE.OctahedronGeometry(0.22, 0);
    const ruinLowProxyGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.65, 5);
    const ruinMat = new THREE.MeshStandardMaterial({
      color: '#1e2536',
      roughness: 0.72,
      metalness: 0.28,
      flatShading: artisticStyle === 'retro_ps1',
    });
    const ruinAccentMat = new THREE.MeshStandardMaterial({
      color: biomeSecondary,
      emissive: biomeSecondary,
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.45,
    });
    geometries.push(ruinBaseGeo, ruinPillarGeo, ruinCapGeo, ruinLowProxyGeo);
    materials.push(ruinMat, ruinAccentMat);

    for (let i = 0; i < ruinCount; i++) {
      const { x, y, z, ang } = placeOnTerrainRing(7.2, 16.2);
      const lod = new THREE.LOD();

      const highGroup = new THREE.Group();
      const plinth = new THREE.Mesh(ruinBaseGeo, ruinMat);
      plinth.position.y = 0.09;
      const shaft = new THREE.Mesh(ruinPillarGeo, ruinMat);
      shaft.position.y = 0.88;
      const crown = new THREE.Mesh(ruinCapGeo, ruinAccentMat);
      crown.position.y = 1.78;
      highGroup.add(plinth, shaft, crown);

      const lowMesh = new THREE.Mesh(ruinLowProxyGeo, ruinMat);
      lowMesh.position.y = 0.82;

      lod.addLevel(highGroup, 0);
      lod.addLevel(lowMesh, 11.5 * lodBias);
      lod.position.set(x, y, z);
      lod.rotation.y = ang;
      root.add(lod);
      lodNodes.push(lod);
    }

    // 6. Interactive Seeded Resonance Nodes (reactive energy condensers on terrain)
    const spotPedestalGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.32, 6);
    const spotOrbGeo = new THREE.OctahedronGeometry(0.16, 1);
    const spotMat = new THREE.MeshPhysicalMaterial({
      color: biomePrimary,
      emissive: biomePrimary,
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.35,
      clearcoat: 0.9,
    });
    geometries.push(spotPedestalGeo, spotOrbGeo);
    materials.push(spotMat);

    for (let i = 0; i < directorBp.interactiveSpots.length; i++) {
      const spot = directorBp.interactiveSpots[i];
      const ty = -1.62 + getProceduralTerrainHeight(spot.x, spot.z, directorBp);
      const ped = new THREE.Mesh(spotPedestalGeo, rockMat);
      ped.position.set(spot.x, ty + 0.16, spot.z);
      ped.scale.setScalar(spot.scale);
      root.add(ped);

      const orb = new THREE.Mesh(spotOrbGeo, spotMat);
      const baseY = ty + 0.56 * spot.scale;
      orb.position.set(spot.x, baseY, spot.z);
      orb.scale.setScalar(spot.scale);
      root.add(orb);
      interactiveOrbMeshes.push({ mesh: orb, baseY, phase: i * 1.35 });
    }
  }

  const gyroCount = inLimbo ? Math.max(2, quantumModules.length + 1) : quantumModules.length;
  const gyroMat = new THREE.MeshStandardMaterial({
    color: chamberColor,
    emissive: chamberColor,
    emissiveIntensity: inLimbo ? 1.25 : 0.55,
    metalness: 0.88,
    roughness: 0.16,
    transparent: true,
    opacity: inLimbo ? 0.82 : 0.38,
  });
  materials.push(gyroMat);

  for (let i = 0; i < gyroCount; i++) {
    const gGeo = new THREE.TorusGeometry(1.75 + i * 0.34, 0.015, 10, 72);
    geometries.push(gGeo);
    const gyro = new THREE.Mesh(gGeo, gyroMat);
    gyro.position.y = 0.15;
    gyro.rotation.x = Math.PI * 0.35 + i * 0.42;
    gyro.rotation.y = i * 0.65;
    limboGroup.add(gyro);
    quantumGyros.push(gyro);
  }

  if (inLimbo) {
    const pillarGeo = new THREE.CylinderGeometry(0.055, 0.11, 4.4, 6);
    const pillarMat = new THREE.MeshPhysicalMaterial({
      color: '#111827',
      emissive: chamberColor,
      emissiveIntensity: 0.4,
      metalness: 0.72,
      roughness: 0.22,
      transparent: true,
      opacity: 0.82,
    });
    geometries.push(pillarGeo);
    materials.push(pillarMat);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(Math.cos(a) * 4.4, 0.55, Math.sin(a) * 4.4);
      limboGroup.add(p);
    }
  }
  root.add(limboGroup);

  // Cinematic Volumetric Light Cones (God Rays radiating softly downward)
  const volUniforms = {
    uTime: { value: 0 },
    uColor: { value: chamberColor.clone() },
    uGold: { value: goldColor.clone() },
    uVoicePulse: { value: 0 },
  };
  const volConeMat = new THREE.ShaderMaterial({
    uniforms: volUniforms,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uGold;
      uniform float uVoicePulse;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        float heightFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        float radial = sin(vUv.x * 6.28318 * 3.0 + uTime * 0.4) * 0.5 + 0.5;
        float shimmer = sin(vWorldPos.y * 4.0 - uTime * 1.5 + vWorldPos.x * 2.0) * 0.5 + 0.5;
        float alpha = heightFade * (0.04 + shimmer * 0.03 + radial * 0.02) * (1.0 + uVoicePulse * 0.4);
        vec3 col = mix(uColor, uGold, shimmer * 0.45);
        gl_FragColor = vec4(col, alpha * 0.25);
      }
    `,
  });
  materials.push(volConeMat);

  const coneGeo1 = new THREE.ConeGeometry(3.6, 6.2, detailLevel === 'low' ? 16 : 32, 1, true);
  coneGeo1.translate(0, -3.1, 0);
  geometries.push(coneGeo1);
  const volCone1 = new THREE.Mesh(coneGeo1, volConeMat);
  volCone1.position.set(0, 4.4, 0);
  volCone1.visible = volumetricsEnabled;
  root.add(volCone1);

  const coneGeo2 = new THREE.ConeGeometry(2.4, 5.0, detailLevel === 'low' ? 14 : 24, 1, true);
  coneGeo2.translate(0, -2.5, 0);
  geometries.push(coneGeo2);
  const volCone2 = new THREE.Mesh(coneGeo2, volConeMat);
  volCone2.position.set(1.4, 3.6, -1.2);
  volCone2.rotation.z = -0.18;
  volCone2.rotation.x = 0.14;
  volCone2.visible = volumetricsEnabled;
  root.add(volCone2);

  // Atmospheric Fog & Floating Dust Motes (Multi-layered subtle particulate volume)
  const motesCount = Math.max(28, Math.round(140 * particleDensity));
  const motesPos = new Float32Array(motesCount * 3);
  const motesPhase = new Float32Array(motesCount);
  let pSeed = 424242;
  const pRand = () => {
    pSeed = (pSeed * 1664525 + 1013904223) >>> 0;
    return pSeed / 4294967296;
  };
  for (let i = 0; i < motesCount; i++) {
    motesPos[i * 3] = (pRand() - 0.5) * 12;
    motesPos[i * 3 + 1] = -1.5 + pRand() * 5.0;
    motesPos[i * 3 + 2] = (pRand() - 0.5) * 12;
    motesPhase[i] = pRand() * Math.PI * 2;
  }
  const motesGeo = new THREE.BufferGeometry();
  motesGeo.setAttribute('position', new THREE.BufferAttribute(motesPos, 3));
  motesGeo.setAttribute('aPhase', new THREE.BufferAttribute(motesPhase, 1));
  geometries.push(motesGeo);

  const motesUniforms = {
    uTime: { value: 0 },
    uColor: { value: chamberColor.clone() },
    uGold: { value: goldColor.clone() },
    uVoicePulse: { value: 0 },
  };
  const motesMat = new THREE.ShaderMaterial({
    uniforms: motesUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      uniform float uVoicePulse;
      varying float vAlpha;
      varying vec3 vColorMix;
      void main() {
        vec3 pos = position;
        pos.y += sin(uTime * 0.45 + aPhase) * 0.35;
        pos.x += cos(uTime * 0.3 + aPhase * 1.5) * 0.25;
        pos.z += sin(uTime * 0.25 + aPhase * 2.0) * 0.25;
        if (pos.y < -1.55) pos.y += 5.0;
        if (pos.y > 3.45) pos.y -= 5.0;

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = (14.0 / -mvPos.z) * (1.0 + sin(uTime * 1.8 + aPhase) * 0.35 + uVoicePulse * 0.6);
        gl_Position = projectionMatrix * mvPos;

        vAlpha = 0.35 + 0.35 * sin(uTime * 1.2 + aPhase);
        vColorMix = vec3(sin(aPhase) * 0.5 + 0.5);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uGold;
      uniform float uVoicePulse;
      varying float vAlpha;
      varying vec3 vColorMix;
      void main() {
        vec2 coord = gl_PointCoord - vec2(0.5);
        float dist = length(coord);
        if (dist > 0.5) discard;
        float soft = smoothstep(0.5, 0.0, dist);
        vec3 col = mix(uColor, uGold, vColorMix.r);
        gl_FragColor = vec4(col, soft * vAlpha * (0.65 + uVoicePulse * 0.4));
      }
    `,
  });
  materials.push(motesMat);
  const motesPoints = new THREE.Points(motesGeo, motesMat);
  root.add(motesPoints);

  // Procedural Bioluminescent Aurora & Nebula Sky Dome + Starfield
  const auroraUniforms = {
    uTime: { value: 0 },
    uPrimaryColor: { value: chamberColor.clone() },
    uAccentColor: { value: goldColor.clone() },
    uTension: { value: (ecosystem.globalTension ?? 40) / 100 },
    uVoicePulse: { value: 0 },
  };
  const skyDomeGeo = new THREE.SphereGeometry(42, 24, 16);
  const skyDomeMat = new THREE.ShaderMaterial({
    uniforms: auroraUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimaryColor;
      uniform vec3 uAccentColor;
      uniform float uTension;
      uniform float uVoicePulse;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float horizon = smoothstep(-0.22, 0.45, dir.y);
        float zenith = smoothstep(0.18, 0.95, dir.y);

        vec3 baseAbyss = vec3(0.016, 0.022, 0.042);
        vec3 horizonTint = mix(baseAbyss, uPrimaryColor * 0.28, 0.58);
        vec3 col = mix(horizonTint, baseAbyss * 0.65, zenith);

        float angle = atan(dir.z, dir.x);
        float band1 = sin(angle * 3.0 + uTime * 0.16 + dir.y * 5.0) * 0.5 + 0.5;
        float band2 = sin(angle * 5.0 - uTime * 0.11 + sin(dir.y * 6.5) * 1.6) * 0.5 + 0.5;
        float ribbonMask = smoothstep(0.05, 0.55, dir.y) * (1.0 - smoothstep(0.55, 0.96, dir.y));
        float auroraIntensity = pow(band1 * band2, 1.45) * ribbonMask * (0.42 + uVoicePulse * 0.42 + uTension * 0.14);

        vec3 auroraColor = mix(uPrimaryColor, uAccentColor, band2 * 0.55);
        col += auroraColor * auroraIntensity * 0.72;

        float mist = exp(-abs(dir.y + 0.08) * 5.2);
        col += mix(uPrimaryColor, uAccentColor, 0.22) * mist * (0.16 + uVoicePulse * 0.14);

        vec2 starUv = vec2(angle * 7.5, dir.y * 16.0);
        vec2 gv = fract(starUv) - 0.5;
        vec2 id = floor(starUv);
        float rnd = hash21(id);
        float star = smoothstep(0.91, 0.995, rnd) * smoothstep(0.24, 0.02, length(gv)) * horizon;
        float twinkle = 0.6 + 0.4 * sin(uTime * (1.5 + rnd * 3.0) + rnd * 18.0);
        col += mix(vec3(0.85, 0.92, 1.0), uAccentColor, rnd * 0.5) * star * twinkle * 0.85;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  geometries.push(skyDomeGeo);
  materials.push(skyDomeMat);
  root.add(skyDome);

  const starCount = Math.max(32, Math.round(96 * particleDensity));
  const starPositions = new Float32Array(starCount * 3);
  let sSeed = 31337;
  const sRand = () => {
    sSeed = (sSeed * 1664525 + 1013904223) >>> 0;
    return sSeed / 4294967296;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = sRand() * Math.PI * 2;
    const phi = 0.18 + sRand() * 1.15;
    const rad = 16 + sRand() * 14;
    starPositions[i * 3] = Math.cos(theta) * Math.cos(phi) * rad;
    starPositions[i * 3 + 1] = Math.sin(phi) * rad - 0.8;
    starPositions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * rad;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: goldColor.clone().lerp(new THREE.Color('#e0f2fe'), 0.6),
    size: 0.16,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  geometries.push(starGeo);
  materials.push(starMat);
  root.add(starPoints);

  const worldStructuresGroup = new THREE.Group();
  const animatedLanterns: THREE.Mesh[] = [];
  const leyLineMaterials: THREE.MeshBasicMaterial[] = [];

  for (const node of worldNodes.slice(0, 32)) {
    const struct = buildCompositeStructure(node, geometries, materials);
    worldStructuresGroup.add(struct);
  }

  for (let i = 0; i < Math.min(10, worldNodes.length); i++) {
    const node = worldNodes[i];
    const safeColor =
      typeof node.primaryHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(node.primaryHex.trim())
        ? node.primaryHex.trim()
        : '#38bdf8';
    const angle = Math.atan2(node.posZ, node.posX);
    const startPt = new THREE.Vector3(Math.cos(angle) * 1.18, -1.56, Math.sin(angle) * 1.18);
    const endPt = new THREE.Vector3(node.posX, -1.48, node.posZ);
    const midPt = new THREE.Vector3(
      (startPt.x + endPt.x) * 0.5,
      -1.22 + (i % 3) * 0.14,
      (startPt.z + endPt.z) * 0.5
    );
    const arcCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
    const arcGeo = new THREE.TubeGeometry(arcCurve, 14, 0.013, 5, false);
    const arcMat = new THREE.MeshBasicMaterial({
      color: safeColor,
      transparent: true,
      opacity: inLimbo ? 0.38 : 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    geometries.push(arcGeo);
    materials.push(arcMat);
    leyLineMaterials.push(arcMat);
    const arcMesh = new THREE.Mesh(arcGeo, arcMat);
    worldStructuresGroup.add(arcMesh);
  }
  root.add(worldStructuresGroup);

  const offspringRigs: AnimatedOffspringRig[] = [];
  const coreGeo = new THREE.OctahedronGeometry(0.19, 1);
  const auraGeo = new THREE.SphereGeometry(0.28, 14, 14);
  const haloGeo = new THREE.TorusGeometry(0.29, 0.016, 8, 32);
  const eyeGeo = new THREE.SphereGeometry(0.045, 10, 10);
  geometries.push(coreGeo, auraGeo, haloGeo, eyeGeo);

  offspring.slice(0, 18).forEach((child, idx) => {
    const group = new THREE.Group();
    const pColor = new THREE.Color(child.primaryHex || '#38bdf8');
    const sColor = new THREE.Color(child.secondaryHex || '#d4af37');

    const cMat = new THREE.MeshPhysicalMaterial({
      color: pColor,
      emissive: pColor,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.38,
      clearcoat: 0.75,
    });
    const aMat = new THREE.MeshPhysicalMaterial({
      color: sColor,
      transparent: true,
      opacity: 0.14,
      roughness: 0.2,
      depthWrite: false,
    });
    const hMat = new THREE.MeshStandardMaterial({
      color: sColor,
      emissive: sColor,
      emissiveIntensity: 0.45,
      metalness: 0.82,
      roughness: 0.18,
    });
    const eMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    materials.push(cMat, aMat, hMat, eMat);

    const core = new THREE.Mesh(coreGeo, cMat);
    const aura = new THREE.Mesh(auraGeo, aMat);
    const ring = new THREE.Mesh(haloGeo, hMat);
    ring.rotation.x = Math.PI / 2;
    const eye = new THREE.Mesh(eyeGeo, eMat);
    eye.position.set(0, 0.04, 0.16);

    group.add(core, aura, ring, eye);
    const orbitRadius = 2.0 + (idx % 4) * 0.62;
    const baseAngle = (idx / Math.max(1, offspring.length)) * Math.PI * 2;
    group.position.set(
      Math.cos(baseAngle) * orbitRadius,
      -0.45 + (idx % 3) * 0.35,
      Math.sin(baseAngle) * orbitRadius
    );

    root.add(group);
    offspringRigs.push({
      group,
      orbitRadius,
      orbitSpeed: 0.16 + (idx % 3) * 0.06,
      baseAngle,
      phase: idx * 1.1,
      ring,
    });
  });

  const floraRigs: AnimatedFloraRig[] = [];
  const sentientFloraList = ecosystem.consciousEntities.filter((e) => e.kind === 'flora_sentient');

  const fRootGeo = new THREE.CylinderGeometry(0.08, 0.22, 0.14, 7);
  const fStemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.12, 0),
    new THREE.Vector3(0.05, 0.52, 0.03),
    new THREE.Vector3(0, 0.96, 0),
  ]);
  const fStemGeo = new THREE.TubeGeometry(fStemCurve, 10, 0.048, 8, false);
  const fBulbGeo = new THREE.DodecahedronGeometry(0.18, 1);
  const fPetalGeo = new THREE.ConeGeometry(0.095, 0.32, 6);
  const fHaloGeo = new THREE.TorusGeometry(0.22, 0.012, 6, 24);
  geometries.push(fRootGeo, fStemGeo, fBulbGeo, fPetalGeo, fHaloGeo);

  sentientFloraList.forEach((plant, idx) => {
    const fGroup = new THREE.Group();
    const pColor = new THREE.Color(plant.primaryHex || '#10b981');

    const fStemMat = new THREE.MeshStandardMaterial({
      color: '#064e3b',
      roughness: 0.6,
      metalness: 0.16,
    });
    const fBulbMat = new THREE.MeshPhysicalMaterial({
      color: pColor,
      emissive: pColor,
      emissiveIntensity: 1.5,
      clearcoat: 0.95,
      roughness: 0.18,
    });
    const fPetalMat = new THREE.MeshPhysicalMaterial({
      color: pColor.clone().offsetHSL(0.05, 0.1, 0.1),
      emissive: pColor,
      emissiveIntensity: 0.32,
      roughness: 0.32,
      metalness: 0.18,
      clearcoat: 0.5,
    });
    materials.push(fStemMat, fBulbMat, fPetalMat);

    const rootFlare = new THREE.Mesh(fRootGeo, fStemMat);
    rootFlare.position.y = 0.07;
    fGroup.add(rootFlare);

    const stem = new THREE.Mesh(fStemGeo, fStemMat);
    stem.castShadow = true;
    fGroup.add(stem);

    const bulb = new THREE.Mesh(fBulbGeo, fBulbMat);
    bulb.position.y = 1.02;
    fGroup.add(bulb);

    const calyxRing = new THREE.Mesh(fHaloGeo, fBulbMat);
    calyxRing.rotation.x = Math.PI / 2;
    calyxRing.position.y = 0.92;
    fGroup.add(calyxRing);

    const petals: THREE.Mesh[] = [];
    for (let p = 0; p < 5; p++) {
      const petal = new THREE.Mesh(fPetalGeo, fPetalMat);
      const angle = (p / 5) * Math.PI * 2;
      petal.position.set(Math.cos(angle) * 0.16, 0.96, Math.sin(angle) * 0.16);
      petal.rotation.x = Math.sin(angle) * 0.72;
      petal.rotation.z = -Math.cos(angle) * 0.72;
      fGroup.add(petal);
      petals.push(petal);
    }

    fGroup.position.set(plant.posX, -1.6, plant.posZ);
    root.add(fGroup);
    floraRigs.push({
      group: fGroup,
      bulb,
      petals,
      baseY: -1.6,
      phase: idx * 1.3,
    });
  });

  const arachnidRigs: AnimatedArachnidRig[] = [];
  const arachnidList = ecosystem.consciousEntities.filter((e) => e.kind === 'arachnid_weaver');

  const aThoraxGeo = new THREE.OctahedronGeometry(0.14, 1);
  const aAbdomenGeo = new THREE.SphereGeometry(0.17, 12, 12);
  const aFemurGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.24, 6);
  aFemurGeo.translate(0, 0.12, 0);
  const aTibiaGeo = new THREE.CylinderGeometry(0.008, 0.016, 0.26, 6);
  aTibiaGeo.translate(0, -0.13, 0);
  const aEyeGeo = new THREE.SphereGeometry(0.024, 8, 8);
  geometries.push(aThoraxGeo, aAbdomenGeo, aFemurGeo, aTibiaGeo, aEyeGeo);

  arachnidList.forEach((arachnid, idx) => {
    const aGroup = new THREE.Group();
    const aColor = new THREE.Color(arachnid.primaryHex || '#a855f7');

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#181826',
      roughness: 0.26,
      metalness: 0.68,
      clearcoat: 0.85,
      iridescence: 0.55,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: aColor,
      emissive: aColor,
      emissiveIntensity: 1.6,
      roughness: 0.12,
    });
    const legMat = new THREE.MeshStandardMaterial({
      color: '#2b2c3d',
      metalness: 0.58,
      roughness: 0.35,
    });
    materials.push(bodyMat, eyeMat, legMat);

    const thorax = new THREE.Mesh(aThoraxGeo, bodyMat);
    thorax.scale.set(1.1, 0.68, 1.3);
    thorax.position.y = 0.22;
    thorax.castShadow = true;
    aGroup.add(thorax);

    const abdomen = new THREE.Mesh(aAbdomenGeo, bodyMat);
    abdomen.scale.set(1.25, 0.84, 1.42);
    abdomen.position.set(0, 0.26, -0.24);
    abdomen.castShadow = true;
    aGroup.add(abdomen);

    const eye = new THREE.Mesh(aEyeGeo, eyeMat);
    eye.position.set(0, 0.27, 0.17);
    aGroup.add(eye);
    const leftEye = new THREE.Mesh(aEyeGeo, eyeMat);
    leftEye.scale.setScalar(0.75);
    leftEye.position.set(-0.045, 0.26, 0.15);
    const rightEye = new THREE.Mesh(aEyeGeo, eyeMat);
    rightEye.scale.setScalar(0.75);
    rightEye.position.set(0.045, 0.26, 0.15);
    aGroup.add(leftEye, rightEye);

    const legs: THREE.Group[] = [];
    for (let l = 0; l < 8; l++) {
      const side = l < 4 ? 1 : -1;
      const indexOnSide = l % 4;
      const spread = (indexOnSide - 1.5) * 0.15;

      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.1, 0.22, spread);
      hipPivot.rotation.y = side * (0.25 + (indexOnSide - 1.5) * 0.22);

      const femur = new THREE.Mesh(aFemurGeo, legMat);
      femur.rotation.z = -side * 0.95;

      const kneePivot = new THREE.Group();
      kneePivot.position.set(side * 0.19, 0.14, 0);
      const tibia = new THREE.Mesh(aTibiaGeo, legMat);
      tibia.rotation.z = side * 0.28;
      kneePivot.add(tibia);

      hipPivot.add(femur, kneePivot);
      aGroup.add(hipPivot);
      legs.push(hipPivot);
    }

    aGroup.position.set(arachnid.posX, -1.6, arachnid.posZ);
    root.add(aGroup);
    arachnidRigs.push({
      group: aGroup,
      legs,
      eye,
      phase: idx * 1.7,
    });
  });

  const communityRigs: AnimatedCommunityRig[] = [];
  const cOrbGeo = new THREE.SphereGeometry(0.075, 12, 12);
  const cMonumentGeo = new THREE.IcosahedronGeometry(0.28, 1);
  const cBaseRingGeo = new THREE.RingGeometry(0.8, 0.86, 36);
  const cPlinthGeo = new THREE.CylinderGeometry(0.45, 0.62, 0.12, 8);
  const cArchGeo = new THREE.TorusGeometry(0.56, 0.045, 8, 28, Math.PI);
  geometries.push(cOrbGeo, cMonumentGeo, cBaseRingGeo, cPlinthGeo, cArchGeo);

  ecosystem.communities.forEach((comm) => {
    const cGroup = new THREE.Group();
    const primary = new THREE.Color(comm.primaryHex);
    const secondary = new THREE.Color(comm.secondaryHex);

    const monumentMat = new THREE.MeshPhysicalMaterial({
      color: primary,
      emissive: primary,
      emissiveIntensity: 0.95,
      metalness: 0.58,
      roughness: 0.2,
      clearcoat: 0.85,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#171d2c',
      roughness: 0.68,
      metalness: 0.24,
    });
    const cRingMat = new THREE.MeshBasicMaterial({
      color: secondary,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const orbMat = new THREE.MeshStandardMaterial({
      color: secondary,
      emissive: secondary,
      emissiveIntensity: 1.35,
      roughness: 0.18,
    });
    materials.push(monumentMat, stoneMat, cRingMat, orbMat);

    const basePlinth = new THREE.Mesh(cPlinthGeo, stoneMat);
    basePlinth.position.y = 0.06;
    basePlinth.receiveShadow = true;
    cGroup.add(basePlinth);

    const sanctuaryArch = new THREE.Mesh(cArchGeo, stoneMat);
    sanctuaryArch.position.y = 0.12;
    sanctuaryArch.castShadow = true;
    cGroup.add(sanctuaryArch);

    const baseRing = new THREE.Mesh(cBaseRingGeo, cRingMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.02;
    cGroup.add(baseRing);

    const core = new THREE.Mesh(cMonumentGeo, monumentMat);
    core.position.y = 0.58;
    cGroup.add(core);

    const orbiters: THREE.Mesh[] = [];
    const orbiterCount = Math.min(6, Math.max(3, Math.round(comm.population / 10)));
    for (let o = 0; o < orbiterCount; o++) {
      const orb = new THREE.Mesh(cOrbGeo, orbMat);
      orb.position.y = 0.48 + (o % 2) * 0.22;
      cGroup.add(orb);
      orbiters.push(orb);
    }

    cGroup.position.set(comm.posX, -1.6, comm.posZ);
    root.add(cGroup);
    communityRigs.push({
      group: cGroup,
      core,
      orbiters,
      orbitSpeed: 0.35 + (comm.resonanceLevel / 100) * 0.8,
      ring: baseRing,
    });
  });

  const predatorRigs: AnimatedPredatorRig[] = [];
  const pSpineGeo = new THREE.ConeGeometry(0.065, 0.46, 5);
  const pBodyGeo = new THREE.DodecahedronGeometry(0.28, 0);
  const pInnerFissureGeo = new THREE.IcosahedronGeometry(0.21, 1);
  const pEyeGeo = new THREE.SphereGeometry(0.06, 12, 12);
  const pHaloGeo = new THREE.RingGeometry(0.55, 0.62, 36);
  geometries.push(pSpineGeo, pBodyGeo, pInnerFissureGeo, pEyeGeo, pHaloGeo);

  ecosystem.dangerousCreatures.forEach((danger, idx) => {
    const pGroup = new THREE.Group();
    const isApex = danger.threatLevel >= 4;
    const threatColor = danger.isEvaded ? '#34d399' : isApex ? '#ef4444' : '#a855f7';

    const pBodyMat = new THREE.MeshPhysicalMaterial({
      color: isApex ? '#18080a' : '#140c1e',
      roughness: 0.32,
      metalness: 0.74,
      clearcoat: 0.6,
    });
    const pFissureMat = new THREE.MeshStandardMaterial({
      color: threatColor,
      emissive: threatColor,
      emissiveIntensity: danger.isEvaded ? 0.6 : 1.6,
      roughness: 0.18,
    });
    const pEyeMat = new THREE.MeshBasicMaterial({
      color: threatColor,
    });
    const pHaloMat = new THREE.MeshBasicMaterial({
      color: threatColor,
      transparent: true,
      opacity: danger.isEvaded ? 0.25 : 0.65,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    materials.push(pBodyMat, pFissureMat, pEyeMat, pHaloMat);

    const core = new THREE.Mesh(pBodyGeo, pBodyMat);
    core.position.y = 0.56;
    core.castShadow = true;
    pGroup.add(core);

    const fissure = new THREE.Mesh(pInnerFissureGeo, pFissureMat);
    fissure.position.y = 0.56;
    fissure.scale.setScalar(1.06);
    pGroup.add(fissure);

    const eye = new THREE.Mesh(pEyeGeo, pEyeMat);
    eye.position.set(0, 0.58, 0.27);
    pGroup.add(eye);
    const lEye = new THREE.Mesh(pEyeGeo, pEyeMat);
    lEye.scale.setScalar(0.65);
    lEye.position.set(-0.11, 0.62, 0.23);
    const rEye = new THREE.Mesh(pEyeGeo, pEyeMat);
    rEye.scale.setScalar(0.65);
    rEye.position.set(0.11, 0.62, 0.23);
    pGroup.add(lEye, rEye);

    const halo = new THREE.Mesh(pHaloGeo, pHaloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.04;
    pGroup.add(halo);

    const spines: THREE.Mesh[] = [];
    for (let s = 0; s < 6; s++) {
      const spine = new THREE.Mesh(pSpineGeo, pBodyMat);
      const angle = (s / 6) * Math.PI * 2;
      spine.position.set(Math.cos(angle) * 0.22, 0.56, Math.sin(angle) * 0.22);
      spine.rotation.z = -Math.cos(angle) * 1.1;
      spine.rotation.x = Math.sin(angle) * 1.1;
      pGroup.add(spine);
      spines.push(spine);
    }

    pGroup.position.set(danger.posX, -1.6, danger.posZ);
    root.add(pGroup);
    predatorRigs.push({
      group: pGroup,
      core,
      spines,
      eye,
      halo,
      phase: idx * 1.9,
      isEvaded: danger.isEvaded,
    });
  });

  const defenseRigs: AnimatedDefenseRig[] = [];
  const activeDefenses = (creatureDefenseState?.defenseSystems || []).filter((d) => d.active).slice(0, 16);
  if (activeDefenses.length > 0) {
    const defPrismGeo = new THREE.OctahedronGeometry(0.2, 0);
    const defSpikeGeo = new THREE.ConeGeometry(0.11, 0.42, 5);
    const defRingGeo = new THREE.TorusGeometry(0.32, 0.022, 8, 28);
    const defDomeGeo = new THREE.IcosahedronGeometry(0.28, 1);
    geometries.push(defPrismGeo, defSpikeGeo, defRingGeo, defDomeGeo);

    activeDefenses.forEach((def, idx) => {
      const dGroup = new THREE.Group();
      const dColor = new THREE.Color(def.primaryHex || '#38bdf8');
      const dCoreMat = new THREE.MeshPhysicalMaterial({
        color: dColor,
        emissive: dColor,
        emissiveIntensity: 1.05 + Math.min(0.8, (def.level ?? 1) * 0.08),
        roughness: 0.16,
        metalness: 0.68,
        clearcoat: 0.95,
      });
      const dRingMat = new THREE.MeshBasicMaterial({
        color: dColor,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
      });
      materials.push(dCoreMat, dRingMat);

      const dCoreGeo =
        def.kind === 'thorny_spines'
          ? defSpikeGeo
          : def.kind === 'aegis_barrier' || def.kind === 'quantum_decoy'
            ? defDomeGeo
            : defPrismGeo;
      const core = new THREE.Mesh(dCoreGeo, dCoreMat);
      if (def.kind === 'aegis_barrier') {
        core.scale.setScalar(1.05);
      }
      const shieldRing = new THREE.Mesh(defRingGeo, dRingMat);
      shieldRing.rotation.x = Math.PI / 2;
      dGroup.add(core, shieldRing);

      if (def.kind === 'thorny_spines' || def.kind === 'prism_turret') {
        const tip = new THREE.Mesh(defSpikeGeo, dCoreMat);
        tip.scale.setScalar(0.65);
        tip.rotation.x = Math.PI / 2;
        tip.position.z = 0.22;
        dGroup.add(tip);
      }

      const orbitRadius = Math.max(1.85, Math.min(4.8, def.orbitRadius || 2.3 + (idx % 3) * 0.55));
      const baseAngle = (idx / Math.max(1, activeDefenses.length)) * Math.PI * 2;
      dGroup.position.set(
        Math.cos(baseAngle) * orbitRadius,
        -0.35 + (idx % 3) * 0.32,
        Math.sin(baseAngle) * orbitRadius
      );
      root.add(dGroup);

      defenseRigs.push({
        group: dGroup,
        core,
        shieldRing,
        orbitRadius,
        orbitSpeed: 0.35 + ((def.level ?? 1) % 4) * 0.09,
        baseAngle,
        kind: def.kind,
        phase: idx * 1.4,
      });
    });
  }

  const update = (elapsed: number, delta: number, tension = 50, voicePulse = 0) => {
    auroraUniforms.uTime.value = elapsed;
    auroraUniforms.uTension.value = Math.min(1, Math.max(0, tension / 100));
    auroraUniforms.uVoicePulse.value = THREE.MathUtils.damp(
      auroraUniforms.uVoicePulse.value,
      Math.min(1, Math.max(0, voicePulse)),
      6.0,
      delta
    );

    volUniforms.uTime.value = elapsed;
    volUniforms.uVoicePulse.value = auroraUniforms.uVoicePulse.value;

    motesUniforms.uTime.value = elapsed;
    motesUniforms.uVoicePulse.value = auroraUniforms.uVoicePulse.value;

    volCone1.rotation.y += delta * 0.05;
    volCone2.rotation.y -= delta * 0.04;
    starPoints.rotation.y += delta * 0.012;

    for (let i = 0; i < leyLineMaterials.length; i++) {
      const baseOp = inLimbo ? 0.32 : 0.2;
      leyLineMaterials[i].opacity =
        baseOp + Math.sin(elapsed * 2.1 + i * 0.9) * 0.09 + auroraUniforms.uVoicePulse.value * 0.18;
    }

    for (let i = 0; i < quantumGyros.length; i++) {
      const gyro = quantumGyros[i];
      gyro.rotation.z += delta * (0.22 + i * 0.08) * (i % 2 === 0 ? 1 : -1);
      gyro.rotation.y += delta * 0.14;
    }

    for (let i = 0; i < interactiveOrbMeshes.length; i++) {
      const item = interactiveOrbMeshes[i];
      item.mesh.position.y =
        item.baseY + Math.sin(elapsed * 2.1 + item.phase) * (0.07 + auroraUniforms.uVoicePulse.value * 0.08);
      item.mesh.rotation.y += delta * 1.15;
    }

    for (let i = 0; i < offspringRigs.length; i++) {
      const child = offspringRigs[i];
      const a = child.baseAngle + elapsed * child.orbitSpeed;
      child.group.position.x = Math.cos(a) * child.orbitRadius;
      child.group.position.z = Math.sin(a) * child.orbitRadius;
      child.group.position.y = -0.3 + Math.sin(elapsed * 1.4 + child.phase) * 0.28;
      child.group.lookAt(0, 0.2, 0);
      child.ring.rotation.z += delta * 0.8;
    }

    for (let i = 0; i < floraRigs.length; i++) {
      const f = floraRigs[i];
      const breath = 1 + Math.sin(elapsed * 1.6 + f.phase) * 0.12;
      f.bulb.scale.setScalar(breath);
      for (let p = 0; p < f.petals.length; p++) {
        f.petals[p].scale.y = 1 + Math.sin(elapsed * 1.6 + f.phase + p * 0.4) * 0.18;
      }
    }

    for (let i = 0; i < arachnidRigs.length; i++) {
      const a = arachnidRigs[i];
      for (let l = 0; l < a.legs.length; l++) {
        const tap = Math.sin(elapsed * 3.8 + a.phase + l * 0.8) * 0.12;
        a.legs[l].rotation.z = tap;
      }
    }

    for (let i = 0; i < communityRigs.length; i++) {
      const c = communityRigs[i];
      c.core.rotation.y += delta * c.orbitSpeed * 0.7;
      c.core.rotation.x = Math.sin(elapsed * 0.8 + i) * 0.12;
      for (let o = 0; o < c.orbiters.length; o++) {
        const orb = c.orbiters[o];
        const a = elapsed * c.orbitSpeed + (o / c.orbiters.length) * Math.PI * 2;
        const r = 0.55 + Math.sin(elapsed * 0.5 + o) * 0.1;
        orb.position.x = Math.cos(a) * r;
        orb.position.z = Math.sin(a) * r;
      }
    }

    const tensionRate = 0.8 + (tension / 100) * 1.2;
    for (let i = 0; i < predatorRigs.length; i++) {
      const p = predatorRigs[i];
      if (p.isEvaded) {
        p.core.rotation.y += delta * 0.4;
        p.halo.scale.setScalar(1 + Math.sin(elapsed * 1.2) * 0.05);
      } else {
        p.core.rotation.y += delta * 1.8 * tensionRate;
        p.core.rotation.z = Math.sin(elapsed * 2.5 + p.phase) * 0.15;
        p.group.position.y = -1.6 + Math.sin(elapsed * 2.0 * tensionRate + p.phase) * 0.14;
        for (let s = 0; s < p.spines.length; s++) {
          p.spines[s].scale.y = 1 + Math.sin(elapsed * 4.2 + s) * 0.22;
        }
      }
    }

    for (let i = 0; i < defenseRigs.length; i++) {
      const d = defenseRigs[i];
      const a = d.baseAngle + elapsed * d.orbitSpeed * (tension > 65 ? 1.35 : 1.0);
      d.group.position.x = Math.cos(a) * d.orbitRadius;
      d.group.position.z = Math.sin(a) * d.orbitRadius;
      d.group.position.y = -0.35 + Math.sin(elapsed * 2.2 + d.phase) * 0.22;
      d.core.rotation.y += delta * 1.5;
      d.core.rotation.x = Math.sin(elapsed * 1.6 + d.phase) * 0.18;
      const ringPulse =
        d.kind === 'sonic_disruptor'
          ? 0.9 + ((elapsed * 1.5 + d.phase) % 1) * 0.65
          : 1 + Math.sin(elapsed * 3.0 + d.phase) * 0.12;
      d.shieldRing.scale.setScalar(ringPulse);
      d.shieldRing.rotation.z += delta * 1.1;
    }
  };

  return {
    root,
    limboGroup,
    quantumGyros,
    worldStructuresGroup,
    animatedLanterns,
    offspringRigs,
    floraRigs,
    arachnidRigs,
    communityRigs,
    predatorRigs,
    defenseRigs,
    update,
    disposables: { geometries, materials, textures },
  };
}

export function disposeWorldEnvironmentRig(rig: WorldEnvironmentRig | null, scene: THREE.Scene): void {
  if (!rig) return;
  scene.remove(rig.root);
  rig.disposables.geometries.forEach((g) => g.dispose());
  rig.disposables.materials.forEach((m) => m.dispose());
  rig.disposables.textures?.forEach((t) => t.dispose());
}
