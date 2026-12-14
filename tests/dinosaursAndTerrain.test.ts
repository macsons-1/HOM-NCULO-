import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ALL_DINOSAUR_SPECIES,
  buildDinosaurProceduralRig,
  isDinosaurSpecies,
  type DinosaurSpeciesType,
} from '../src/three/dinosaurProceduralBuilder';
import {
  findSpeciesById,
  resolveBioFormFromQuery,
} from '../src/engine/metamorphosisCatalog';
import { AutonomousCreatureMind, buildSensoryInputFromWorld } from '../src/engine/autonomousMindEngine';

const EXPECTED_SPECIES_COLORS: Record<DinosaurSpeciesType, string[]> = {
  trex: ['#333d30', '#b86f29', '#a82028'],
  triceratops: ['#5c4327', '#786047', '#363542'],
  stegosaurus: ['#5c4327', '#3d2c19', '#6b563e'],
  parasaurolophus: ['#4b5940', '#7a997c', '#999c6e', '#a82028'],
  apatosaurus: ['#4a3c2c', '#6b563e'],
  velociraptor: ['#4a3026', '#6b4737', '#a82028', '#1a1a1a'],
};

const EXPECTED_FOOT_COUNTS: Record<DinosaurSpeciesType, number> = {
  trex: 2,
  parasaurolophus: 2,
  velociraptor: 2,
  triceratops: 4,
  stegosaurus: 4,
  apatosaurus: 4,
};

test('Virtual 3D Emulation: All 6 procedural dinosaurs build, normalize to 1.6 height at Y=0.2, use exact opaque colors, and animate cleanly', () => {
  assert.deepEqual([...ALL_DINOSAUR_SPECIES], [
    'trex',
    'triceratops',
    'stegosaurus',
    'parasaurolophus',
    'apatosaurus',
    'velociraptor',
  ]);

  for (const species of ALL_DINOSAUR_SPECIES) {
    const rig = buildDinosaurProceduralRig(species);
    assert.equal(rig.dinosaurType, species);

    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    assert.ok(Number.isFinite(size.x) && size.x > 0.2, `${species} invalid width: ${size.x}`);
    assert.ok(Math.abs(size.y - 1.6) < 0.01, `${species} expected height 1.6, got ${size.y}`);
    assert.ok(Number.isFinite(size.z) && size.z > 0.4, `${species} invalid depth: ${size.z}`);
    assert.ok(Math.abs(box.min.y - 0.2) < 0.01, `${species} expected min.y 0.2, got ${box.min.y}`);
    assert.ok(Math.abs(center.x) < 0.01, `${species} expected centered X, got ${center.x}`);
    assert.ok(Math.abs(center.z) < 0.01, `${species} expected centered Z, got ${center.z}`);

    // Verify foot anchors match bipedal vs quadruped stance and fall within XZ footprint
    assert.equal(
      rig.footAnchors.length,
      EXPECTED_FOOT_COUNTS[species],
      `${species} footAnchor count mismatch`
    );
    for (const anchor of rig.footAnchors) {
      assert.ok(Number.isFinite(anchor.x) && Number.isFinite(anchor.z), `${species} NaN foot anchor`);
      assert.ok(anchor.radius > 0.1, `${species} foot radius too small: ${anchor.radius}`);
      assert.ok(
        anchor.x >= box.min.x - 0.2 && anchor.x <= box.max.x + 0.2,
        `${species} foot X=${anchor.x} outside [${box.min.x}, ${box.max.x}]`
      );
      assert.ok(
        anchor.z >= box.min.z - 0.2 && anchor.z <= box.max.z + 0.2,
        `${species} foot Z=${anchor.z} outside [${box.min.z}, ${box.max.z}]`
      );
    }

    // Verify solid opaque materials and expected palette colors
    const foundHexes = new Set<string>();
    let meshCount = 0;
    rig.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          assert.equal(m.transparent, false, `${species} material must be opaque`);
          assert.equal(m.opacity, 1.0, `${species} material opacity must be 1.0`);
          if ('color' in m && m.color instanceof THREE.Color) {
            foundHexes.add(`#${m.color.getHexString()}`);
          }
        }
      }
    });
    assert.ok(meshCount >= 6, `${species} expected >= 6 meshes, got ${meshCount}`);
    for (const hex of EXPECTED_SPECIES_COLORS[species]) {
      assert.ok(
        foundHexes.has(hex.toLowerCase()),
        `${species} missing expected color ${hex}; found: ${[...foundHexes].join(', ')}`
      );
    }

    // Emulate 180 frames (3 seconds at 60fps) of procedural animation
    for (let f = 0; f < 180; f++) {
      rig.update(f * (1 / 60), 1 / 60);
      rig.root.updateMatrixWorld(true);
    }
    const afterBox = new THREE.Box3().setFromObject(rig.root);
    assert.ok(Number.isFinite(afterBox.min.y) && Math.abs(afterBox.min.y - 0.2) < 0.08);

    rig.dispose();
  }
});

test('Virtual Catalog & Detection Emulation: all 6 dinosaurs resolve cleanly from queries, aliases, and IDs', () => {
  const queries: Array<{ q: string; expectedType: DinosaurSpeciesType; expectedId: string }> = [
    { q: 'Tyrannosaurus rex', expectedType: 'trex', expectedId: 'tyrannosaurus_rex' },
    { q: 'Triceratops', expectedType: 'triceratops', expectedId: 'triceratops_horridus' },
    { q: 'Stegosaurus', expectedType: 'stegosaurus', expectedId: 'stegosaurus_stenops' },
    { q: 'Parasaurolophus', expectedType: 'parasaurolophus', expectedId: 'parasaurolophus_walkeri' },
    { q: 'Apatosaurus', expectedType: 'apatosaurus', expectedId: 'apatosaurus_ajax' },
    { q: 'Velociraptor', expectedType: 'velociraptor', expectedId: 'velociraptor_mongoliensis' },
  ];

  for (const item of queries) {
    const bioForm = resolveBioFormFromQuery(item.q);
    assert.equal(bioForm.id, item.expectedId);
    assert.equal(isDinosaurSpecies(bioForm.id), item.expectedType);
    assert.equal(isDinosaurSpecies(bioForm.commonName), item.expectedType);
    assert.ok(findSpeciesById(item.expectedId));
  }

  const trexAlias = resolveBioFormFromQuery('T-Rex');
  assert.equal(isDinosaurSpecies(trexAlias.id) || isDinosaurSpecies(trexAlias.commonName), 'trex');

  const raptor = findSpeciesById('velociraptor_mongoliensis');
  assert.equal(raptor?.primaryHex.toLowerCase(), '#4a3026');
});

test('Virtual Locomotion Emulation: AutonomousCreatureMind walks calmly toward waypoints within 3.5-unit arena and pauses to rest', () => {
  const mind = new AutonomousCreatureMind(12345);
  let sawRestPause = false;
  let sawWalking = false;

  for (let step = 0; step < 1500; step++) {
    const dt = 0.05;
    const t = step * dt;
    const sensors = buildSensoryInputFromWorld({
      creatureX: mind.posX,
      creatureZ: mind.posZ,
      arenaRadius: 3.5,
      foodPositions: [],
      noveltyHint: 0.4,
    });
    const snap = mind.thinkAndAct(dt, t, sensors, {
      arenaLimit: 3.5,
      allowLocomotion: true,
      isResting: false,
    });
    assert.ok(Number.isFinite(snap.posX) && Number.isFinite(snap.posZ));
    assert.ok(snap.speed <= 0.3, `Speed should remain calm, got ${snap.speed}`);
    if (snap.speed === 0) sawRestPause = true;
    if (snap.speed > 0.05) sawWalking = true;
    assert.ok(
      Math.hypot(snap.posX, snap.posZ) <= 3.501,
      `Creature wandered outside 3.5 arena: (${snap.posX}, ${snap.posZ})`
    );
  }

  assert.equal(sawWalking, true, 'Creature should walk calmly toward waypoints');
  assert.equal(sawRestPause, true, 'Creature should pause to rest between walks');
});

test('Virtual Emulation: activeCreatureGroup enforces strict 1-creature container across all 6 dinosaur evolutions', () => {
  const activeCreatureGroup = new THREE.Group();
  activeCreatureGroup.name = 'activeCreatureGroup';
  const footShadowGroup = new THREE.Group();
  footShadowGroup.name = 'footShadowGroup';
  const footGeo = new THREE.PlaneGeometry(1, 1);
  const footMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.86 });

  let previousRig: ReturnType<typeof buildDinosaurProceduralRig> | null = null;
  for (const species of ALL_DINOSAUR_SPECIES) {
    if (previousRig) {
      previousRig.dispose();
    }
    while (activeCreatureGroup.children.length > 0) {
      activeCreatureGroup.remove(activeCreatureGroup.children[0]);
    }
    while (footShadowGroup.children.length > 0) {
      footShadowGroup.remove(footShadowGroup.children[0]);
    }

    const nextRig = buildDinosaurProceduralRig(species);
    activeCreatureGroup.add(nextRig.root);
    for (const anchor of nextRig.footAnchors) {
      const fMesh = new THREE.Mesh(footGeo, footMat);
      fMesh.position.set(anchor.x, 0.205, anchor.z);
      footShadowGroup.add(fMesh);
    }

    assert.equal(activeCreatureGroup.children.length, 1, `${species} must have exactly 1 active child`);
    assert.equal(footShadowGroup.children.length, EXPECTED_FOOT_COUNTS[species]);

    previousRig = nextRig;
  }

  previousRig?.dispose();
  footGeo.dispose();
  footMat.dispose();
});

test('Virtual Emulation: local OBJ without UVs/MTL gets computed normals, solid opaque material, 1.6 height, and Y=0.2 grounding', async () => {
  const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
  const { analyzeCustomModelAndCenter } = await import('../src/services/customModelService');

  // Synthetic pyramid/dino mesh with NO vt UV coordinates and NO mtllib
  const rawObj = [
    'v -1 0 -1',
    'v 1 0 -1',
    'v 1 0 1',
    'v -1 0 1',
    'v 0 4 0',
    'f 1 2 5',
    'f 2 3 5',
    'f 3 4 5',
    'f 4 1 5',
    'f 1 4 3',
    'f 1 3 2',
  ].join('\n');

  const objScene = new OBJLoader().parse(rawObj);
  const solidMat = new THREE.MeshStandardMaterial({
    color: '#556b2f',
    roughness: 0.6,
    metalness: 0.1,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  objScene.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.computeVertexNormals();
      child.material = solidMat.clone();
    }
  });

  const stats = analyzeCustomModelAndCenter(objScene);
  assert.ok(stats.vertexCount > 0 && stats.faceCount > 0);
  assert.ok(Math.abs(stats.size.y - 1.6) < 0.02, `Expected height 1.6, got ${stats.size.y}`);
  assert.ok(Math.abs(stats.box.min.y - 0.2) < 0.02, `Expected min.y 0.2, got ${stats.box.min.y}`);

  let normalCount = 0;
  objScene.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      assert.ok(child.geometry.attributes.normal, 'OBJ mesh must have computed vertex normals');
      normalCount += child.geometry.attributes.normal.count;
      const mat = child.material as THREE.MeshStandardMaterial;
      assert.equal(mat.transparent, false);
      assert.equal(mat.opacity, 1.0);
    }
  });
  assert.ok(normalCount > 0);
  solidMat.dispose();
});
