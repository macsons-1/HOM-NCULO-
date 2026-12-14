import * as THREE from 'three';

export type DinosaurSpeciesType =
  | 'apatosaurus'
  | 'parasaurolophus'
  | 'stegosaurus'
  | 'trex'
  | 'triceratops'
  | 'velociraptor';

export const ALL_DINOSAUR_SPECIES: readonly DinosaurSpeciesType[] = [
  'trex',
  'triceratops',
  'stegosaurus',
  'parasaurolophus',
  'apatosaurus',
  'velociraptor',
] as const;

export interface FootContactAnchor {
  x: number;
  z: number;
  radius: number;
}

export interface ProceduralDinosaurRig {
  root: THREE.Group;
  dinosaurType: DinosaurSpeciesType;
  footAnchors: FootContactAnchor[];
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}

export function isDinosaurSpecies(idOrName?: string | null): DinosaurSpeciesType | null {
  if (!idOrName) return null;
  const s = idOrName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (s.includes('trex') || s.includes('t-rex') || s.includes('tiranosaur') || s.includes('tyrannosaur')) {
    return 'trex';
  }
  if (s.includes('tricerat') || s.includes('triceratop')) {
    return 'triceratops';
  }
  if (s.includes('stego') || s.includes('estegosaur')) {
    return 'stegosaurus';
  }
  if (s.includes('parasaur') || s.includes('parasaurlophus') || s.includes('parasaurolofo')) {
    return 'parasaurolophus';
  }
  if (s.includes('apato') || s.includes('bronto') || s.includes('cuello largo') || s.includes('sauropod')) {
    return 'apatosaurus';
  }
  if (s.includes('velociraptor') || s.includes('raptor') || s.includes('deinonychus')) {
    return 'velociraptor';
  }
  if (s.includes('dinosaur') || s.includes('dino')) {
    return 'trex';
  }
  return null;
}

function computeFootContactAnchors(
  root: THREE.Group,
  footObjects: Array<{ obj: THREE.Object3D; radius: number }>
): FootContactAnchor[] {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  return footObjects.map(({ obj, radius }) => {
    obj.getWorldPosition(v);
    root.worldToLocal(v);
    const localToRootX = v.x * root.scale.x + root.position.x;
    const localToRootZ = v.z * root.scale.z + root.position.z;
    return {
      x: localToRootX,
      z: localToRootZ,
      radius: Math.max(0.14, radius * root.scale.x),
    };
  });
}

function normalizeAndGroundModel(group: THREE.Group, targetHeight = 1.6, groundY = 0.2): void {
  group.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Centrar en X y Z
  group.position.x -= center.x;
  group.position.z -= center.z;

  // Escalar altura exactamente a targetHeight (1.6)
  const currentHeight = Math.max(size.y, 0.001);
  const scaleRatio = targetHeight / currentHeight;
  if (Number.isFinite(scaleRatio) && scaleRatio > 0) {
    group.scale.multiplyScalar(scaleRatio);
  }

  // Recalcular bounding box con matrices actualizadas
  group.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(group);
  box.getCenter(center);
  group.position.x -= center.x;
  group.position.z -= center.z;
  // Apoyar la base inferior (box.min.y) exactamente en groundY (Y = 0.2)
  group.position.y += (groundY - box.min.y);

  group.updateMatrixWorld(true);
}

/**
 * 1. Apatosaurus:
 * - Cuerpo marrón tierra (#4A3C2C)
 * - Cuello muy largo, cola larga
 * - Patas gruesas (#6B563E)
 */
export function buildApatosaurusRig(): ProceduralDinosaurRig {
  const root = new THREE.Group();
  root.name = 'Apatosaurus_Rig';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#4A3C2C',
    roughness: 0.65,
    metalness: 0.1,
    transparent: false,
    opacity: 1.0,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: '#6B563E',
    roughness: 0.68,
    metalness: 0.08,
    transparent: false,
    opacity: 1.0,
  });
  materials.push(bodyMat, legMat);

  // Torso
  const torsoGeo = new THREE.SphereGeometry(1.0, 32, 24);
  torsoGeo.computeVertexNormals();
  geometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.scale.set(1.15, 1.0, 2.1);
  torso.position.set(0, 1.35, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // Cuello muy largo curvado hacia arriba y adelante
  const neckPoints = [
    new THREE.Vector3(0, 1.45, 1.7),
    new THREE.Vector3(0, 1.95, 2.5),
    new THREE.Vector3(0, 2.7, 3.2),
    new THREE.Vector3(0, 3.5, 3.7),
    new THREE.Vector3(0, 4.1, 4.0),
  ];
  const neckCurve = new THREE.CatmullRomCurve3(neckPoints);
  const neckGeo = new THREE.TubeGeometry(neckCurve, 24, 0.32, 16, false);
  neckGeo.computeVertexNormals();
  geometries.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, bodyMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  root.add(neckMesh);

  // Cabeza de saurópodo
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 4.15, 4.05);

  const headGeo = new THREE.SphereGeometry(0.32, 20, 16);
  headGeo.computeVertexNormals();
  geometries.push(headGeo);
  const headMesh = new THREE.Mesh(headGeo, bodyMat);
  headMesh.scale.set(0.7, 0.65, 1.3);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Hocico y ojos sutiles
  const snoutGeo = new THREE.BoxGeometry(0.34, 0.28, 0.42);
  snoutGeo.computeVertexNormals();
  geometries.push(snoutGeo);
  const snoutMesh = new THREE.Mesh(snoutGeo, bodyMat);
  snoutMesh.position.set(0, -0.06, 0.38);
  snoutMesh.castShadow = true;
  headGroup.add(snoutMesh);
  root.add(headGroup);

  // Cola muy larga látigo extendida hacia atrás
  const tailPoints = [
    new THREE.Vector3(0, 1.3, -1.9),
    new THREE.Vector3(0, 1.15, -2.9),
    new THREE.Vector3(0, 0.9, -4.1),
    new THREE.Vector3(0, 0.7, -5.2),
  ];
  const tailCurve = new THREE.CatmullRomCurve3(tailPoints);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 24, 0.26, 14, false);
  tailGeo.computeVertexNormals();
  geometries.push(tailGeo);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.castShadow = true;
  tailMesh.receiveShadow = true;
  root.add(tailMesh);

  // 4 patas gruesas (#6B563E)
  const legGeo = new THREE.CylinderGeometry(0.24, 0.29, 1.25, 16);
  legGeo.computeVertexNormals();
  geometries.push(legGeo);

  const footGeo = new THREE.CylinderGeometry(0.31, 0.35, 0.22, 16);
  footGeo.computeVertexNormals();
  geometries.push(footGeo);

  const makeLeg = (x: number, z: number) => {
    const legG = new THREE.Group();
    legG.position.set(x, 0.62, z);
    const col = new THREE.Mesh(legGeo, legMat);
    col.castShadow = true;
    col.receiveShadow = true;
    const foot = new THREE.Mesh(footGeo, legMat);
    foot.position.y = -0.56;
    foot.castShadow = true;
    foot.receiveShadow = true;
    legG.add(col, foot);
    root.add(legG);
    return legG;
  };

  const legFL = makeLeg(-0.72, 1.15);
  const legFR = makeLeg(0.72, 1.15);
  const legRL = makeLeg(-0.76, -1.15);
  const legRR = makeLeg(0.76, -1.15);

  normalizeAndGroundModel(root, 1.6, 0.2);
  const footAnchors = computeFootContactAnchors(root, [
    { obj: legFL, radius: 0.42 },
    { obj: legFR, radius: 0.42 },
    { obj: legRL, radius: 0.44 },
    { obj: legRR, radius: 0.44 },
  ]);

  const initialHeadY = headGroup.position.y;
  const update = (elapsed: number) => {
    const breath = Math.sin(elapsed * 1.5) * 0.012;
    torso.scale.x = 1.15 + breath;
    headGroup.position.y = initialHeadY + Math.sin(elapsed * 1.1) * 0.02;
    tailMesh.rotation.y = Math.sin(elapsed * 0.9) * 0.04;
    neckMesh.rotation.z = Math.sin(elapsed * 0.7) * 0.015;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { root, dinosaurType: 'apatosaurus', footAnchors, update, dispose };
}

/**
 * 2. Parasaurolophus:
 * - Cuerpo verde oliva (#4B5940)
 * - Lomo verde claro (#7A997C)
 * - Vientre amarillo pálido (#999C6E)
 * - Cresta trasera roja (#A82028)
 */
export function buildParasaurolophusRig(): ProceduralDinosaurRig {
  const root = new THREE.Group();
  root.name = 'Parasaurolophus_Rig';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#4B5940',
    roughness: 0.65,
    metalness: 0.08,
  });
  const backMat = new THREE.MeshStandardMaterial({
    color: '#7A997C',
    roughness: 0.62,
    metalness: 0.08,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: '#999C6E',
    roughness: 0.7,
    metalness: 0.06,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: '#A82028',
    roughness: 0.52,
    metalness: 0.12,
  });
  materials.push(bodyMat, backMat, bellyMat, crestMat);

  // Torso verde oliva
  const torsoGeo = new THREE.SphereGeometry(0.85, 32, 24);
  torsoGeo.computeVertexNormals();
  geometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.scale.set(0.92, 1.1, 1.6);
  torso.position.set(0, 1.45, 0);
  torso.rotation.x = -0.18;
  torso.castShadow = true;
  root.add(torso);

  // Lomo verde claro (cresta dorsal suave)
  const backGeo = new THREE.BoxGeometry(0.38, 0.32, 1.7);
  backGeo.computeVertexNormals();
  geometries.push(backGeo);
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.set(0, 2.05, 0);
  backMesh.rotation.x = -0.18;
  backMesh.castShadow = true;
  root.add(backMesh);

  // Vientre amarillo pálido
  const bellyGeo = new THREE.SphereGeometry(0.72, 24, 18);
  bellyGeo.computeVertexNormals();
  geometries.push(bellyGeo);
  const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
  bellyMesh.scale.set(0.8, 0.75, 1.4);
  bellyMesh.position.set(0, 1.15, 0.12);
  root.add(bellyMesh);

  // Cuello
  const neckGeo = new THREE.CylinderGeometry(0.24, 0.36, 0.95, 16);
  neckGeo.computeVertexNormals();
  geometries.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, bodyMat);
  neckMesh.position.set(0, 2.05, 0.85);
  neckMesh.rotation.x = 0.52;
  neckMesh.castShadow = true;
  root.add(neckMesh);

  // Cabeza con pico de pato
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.48, 1.25);

  const headGeo = new THREE.SphereGeometry(0.28, 20, 16);
  headGeo.computeVertexNormals();
  geometries.push(headGeo);
  const headMesh = new THREE.Mesh(headGeo, bodyMat);
  headMesh.scale.set(0.78, 0.85, 1.2);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Pico hadrosaurio (amarillo pálido / oliva)
  const billGeo = new THREE.BoxGeometry(0.34, 0.16, 0.42);
  billGeo.computeVertexNormals();
  geometries.push(billGeo);
  const billMesh = new THREE.Mesh(billGeo, bellyMat);
  billMesh.position.set(0, -0.1, 0.36);
  billMesh.castShadow = true;
  headGroup.add(billMesh);

  // CRESTA TRASERA ROJA (#A82028): Larga y curvada hacia atrás
  const crestCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.18, 0.1),
    new THREE.Vector3(0, 0.46, -0.45),
    new THREE.Vector3(0, 0.62, -1.05),
    new THREE.Vector3(0, 0.68, -1.55),
  ]);
  const crestGeo = new THREE.TubeGeometry(crestCurve, 20, 0.11, 14, false);
  crestGeo.computeVertexNormals();
  geometries.push(crestGeo);
  const crestMesh = new THREE.Mesh(crestGeo, crestMat);
  crestMesh.castShadow = true;
  headGroup.add(crestMesh);
  root.add(headGroup);

  // Cola hadrosáurida comprimida lateralmente
  const tailPoints = [
    new THREE.Vector3(0, 1.45, -1.2),
    new THREE.Vector3(0, 1.35, -2.1),
    new THREE.Vector3(0, 1.2, -3.1),
    new THREE.Vector3(0, 1.05, -4.0),
  ];
  const tailCurve = new THREE.CatmullRomCurve3(tailPoints);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 20, 0.22, 12, false);
  tailGeo.computeVertexNormals();
  geometries.push(tailGeo);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.castShadow = true;
  root.add(tailMesh);

  // Patas traseras fuertes (bípedas/cuadrúpedas)
  const legThighGeo = new THREE.SphereGeometry(0.32, 16, 14);
  const legShinGeo = new THREE.CylinderGeometry(0.16, 0.18, 1.15, 14);
  const legFootGeo = new THREE.BoxGeometry(0.34, 0.12, 0.52);
  geometries.push(legThighGeo, legShinGeo, legFootGeo);

  const makeHindLeg = (x: number) => {
    const legG = new THREE.Group();
    legG.position.set(x, 0.85, -0.15);
    const thigh = new THREE.Mesh(legThighGeo, bodyMat);
    thigh.scale.set(0.9, 1.3, 1.1);
    const shin = new THREE.Mesh(legShinGeo, bodyMat);
    shin.position.set(0, -0.5, 0);
    const foot = new THREE.Mesh(legFootGeo, bodyMat);
    foot.position.set(0, -1.05, 0.12);
    thigh.castShadow = true;
    shin.castShadow = true;
    foot.castShadow = true;
    legG.add(thigh, shin, foot);
    root.add(legG);
    return foot;
  };
  const hindL = makeHindLeg(-0.58);
  const hindR = makeHindLeg(0.58);

  // Patas delanteras más cortas
  const armGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.82, 12);
  geometries.push(armGeo);
  const makeForeArm = (x: number) => {
    const arm = new THREE.Mesh(armGeo, bodyMat);
    arm.position.set(x, 1.05, 0.72);
    arm.rotation.x = -0.32;
    arm.castShadow = true;
    root.add(arm);
  };
  makeForeArm(-0.46);
  makeForeArm(0.46);

  normalizeAndGroundModel(root, 1.6, 0.2);
  const footAnchors = computeFootContactAnchors(root, [
    { obj: hindL, radius: 0.42 },
    { obj: hindR, radius: 0.42 },
  ]);

  const update = (elapsed: number) => {
    torso.scale.x = 0.92 + Math.sin(elapsed * 1.4) * 0.015;
    headGroup.rotation.y = Math.sin(elapsed * 1.0) * 0.04;
    tailMesh.rotation.y = Math.sin(elapsed * 1.2) * 0.05;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { root, dinosaurType: 'parasaurolophus', footAnchors, update, dispose };
}

/**
 * 3. Stegosaurus:
 * - Cuerpo marrón medio (#5C4327)
 * - Patas marrón oscuro (#3D2C19)
 * - Placas dorsales marrón claro (#6B563E)
 */
export function buildStegosaurusRig(): ProceduralDinosaurRig {
  const root = new THREE.Group();
  root.name = 'Stegosaurus_Rig';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#5C4327',
    roughness: 0.66,
    metalness: 0.09,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: '#3D2C19',
    roughness: 0.72,
    metalness: 0.08,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: '#6B563E',
    roughness: 0.6,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  materials.push(bodyMat, legMat, plateMat);

  // Cuerpo redondeado con arco alto
  const bodyGeo = new THREE.SphereGeometry(1.0, 32, 24);
  bodyGeo.computeVertexNormals();
  geometries.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.scale.set(1.05, 1.25, 2.0);
  body.position.set(0, 1.35, 0);
  body.castShadow = true;
  root.add(body);

  // Cabeza pequeña y baja
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 2.25);
  const headGeo = new THREE.ConeGeometry(0.24, 0.75, 12);
  headGeo.rotateX(Math.PI / 2);
  headGeo.computeVertexNormals();
  geometries.push(headGeo);
  const headMesh = new THREE.Mesh(headGeo, bodyMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);
  root.add(headGroup);

  // Cuello bajo
  const neckGeo = new THREE.CylinderGeometry(0.26, 0.42, 0.95, 14);
  neckGeo.rotateX(0.7);
  neckGeo.computeVertexNormals();
  geometries.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, bodyMat);
  neckMesh.position.set(0, 0.95, 1.6);
  neckMesh.castShadow = true;
  root.add(neckMesh);

  // Placas dorsales marrón claro (#6B563E): dos hileras alternadas
  const plateGeo = new THREE.ConeGeometry(0.38, 0.75, 5);
  plateGeo.scale(0.18, 1.0, 0.85);
  plateGeo.computeVertexNormals();
  geometries.push(plateGeo);

  const plateZCoords = [1.6, 1.2, 0.75, 0.3, -0.15, -0.6, -1.05, -1.5, -1.95, -2.4];
  plateZCoords.forEach((z, idx) => {
    const isLeft = idx % 2 === 0;
    const x = isLeft ? -0.22 : 0.22;
    // Curved height profile along back
    const heightFactor = 1.0 - Math.pow(Math.abs(z + 0.3) / 2.3, 1.8);
    const pScale = Math.max(0.45, heightFactor * 1.35);
    const y = 1.95 + heightFactor * 0.45;

    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.set(x, y, z);
    plate.scale.set(pScale, pScale, pScale);
    plate.rotation.z = isLeft ? -0.18 : 0.18;
    plate.rotation.y = ((idx % 3) - 1) * 0.06;
    plate.castShadow = true;
    root.add(plate);
  });

  // Cola muscular con púas terminales (Thagomizer)
  const tailPoints = [
    new THREE.Vector3(0, 1.2, -1.7),
    new THREE.Vector3(0, 1.05, -2.6),
    new THREE.Vector3(0, 0.95, -3.6),
    new THREE.Vector3(0, 0.9, -4.4),
  ];
  const tailCurve = new THREE.CatmullRomCurve3(tailPoints);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 20, 0.25, 12, false);
  tailGeo.computeVertexNormals();
  geometries.push(tailGeo);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.castShadow = true;
  root.add(tailMesh);

  // 4 Púas del thagomizer (#6B563E)
  const spikeGeo = new THREE.ConeGeometry(0.09, 0.62, 8);
  spikeGeo.computeVertexNormals();
  geometries.push(spikeGeo);

  const addSpike = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    const sp = new THREE.Mesh(spikeGeo, plateMat);
    sp.position.set(x, y, z);
    sp.rotation.set(rx, ry, rz);
    sp.castShadow = true;
    root.add(sp);
  };
  addSpike(-0.35, 0.96, -4.1, 0.2, -0.6, -1.2);
  addSpike(0.35, 0.96, -4.1, 0.2, 0.6, 1.2);
  addSpike(-0.32, 1.08, -4.3, 0.4, -0.8, -1.3);
  addSpike(0.32, 1.08, -4.3, 0.4, 0.8, 1.3);

  // Patas marrón oscuro (#3D2C19): traseras más altas que delanteras
  const legFrontGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.95, 14);
  const legBackGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.25, 14);
  geometries.push(legFrontGeo, legBackGeo);

  const legFL = new THREE.Mesh(legFrontGeo, legMat);
  legFL.position.set(-0.68, 0.48, 1.0);
  legFL.castShadow = true;
  const legFR = new THREE.Mesh(legFrontGeo, legMat);
  legFR.position.set(0.68, 0.48, 1.0);
  legFR.castShadow = true;

  const legRL = new THREE.Mesh(legBackGeo, legMat);
  legRL.position.set(-0.72, 0.62, -0.95);
  legRL.castShadow = true;
  const legRR = new THREE.Mesh(legBackGeo, legMat);
  legRR.position.set(0.72, 0.62, -0.95);
  legRR.castShadow = true;

  root.add(legFL, legFR, legRL, legRR);

  normalizeAndGroundModel(root, 1.6, 0.2);
  const footAnchors = computeFootContactAnchors(root, [
    { obj: legFL, radius: 0.38 },
    { obj: legFR, radius: 0.38 },
    { obj: legRL, radius: 0.42 },
    { obj: legRR, radius: 0.42 },
  ]);

  const update = (elapsed: number) => {
    body.scale.x = 1.05 + Math.sin(elapsed * 1.3) * 0.015;
    headGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.035;
    tailMesh.rotation.y = Math.sin(elapsed * 1.1) * 0.045;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { root, dinosaurType: 'stegosaurus', footAnchors, update, dispose };
}

/**
 * 4. T-Rex:
 * - Cuerpo verde oscuro (#333D30)
 * - Franja verde claro (#8A824A)
 * - Vientre ocre (#B86F29)
 * - Ojos / boca roja (#A82028)
 * - Garras negras (#1A1A1A)
 */
export function buildTRexRig(): ProceduralDinosaurRig {
  const root = new THREE.Group();
  root.name = 'TRex_Rig';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#333D30',
    roughness: 0.62,
    metalness: 0.1,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#8A824A',
    roughness: 0.65,
    metalness: 0.08,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: '#B86F29',
    roughness: 0.7,
    metalness: 0.06,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: '#A82028',
    roughness: 0.45,
    metalness: 0.1,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: '#1A1A1A',
    roughness: 0.35,
    metalness: 0.3,
  });
  const toothMat = new THREE.MeshStandardMaterial({
    color: '#F0ECE1',
    roughness: 0.3,
    metalness: 0.05,
  });
  materials.push(bodyMat, stripeMat, bellyMat, redMat, clawMat, toothMat);

  // Torso verde oscuro
  const torsoGeo = new THREE.SphereGeometry(1.0, 32, 24);
  torsoGeo.computeVertexNormals();
  geometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.scale.set(0.95, 1.15, 1.8);
  torso.position.set(0, 1.75, 0.1);
  torso.rotation.x = 0.22;
  torso.castShadow = true;
  root.add(torso);

  // Vientre ocre (#B86F29)
  const bellyGeo = new THREE.SphereGeometry(0.82, 24, 18);
  bellyGeo.computeVertexNormals();
  geometries.push(bellyGeo);
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.scale.set(0.85, 0.8, 1.6);
  belly.position.set(0, 1.45, 0.25);
  belly.rotation.x = 0.22;
  root.add(belly);

  // Franjas verde claro (#8A824A) en flancos
  const stripeGeo = new THREE.BoxGeometry(0.08, 0.24, 1.5);
  stripeGeo.computeVertexNormals();
  geometries.push(stripeGeo);
  const stripeL = new THREE.Mesh(stripeGeo, stripeMat);
  stripeL.position.set(-0.88, 1.85, 0.1);
  const stripeR = new THREE.Mesh(stripeGeo, stripeMat);
  stripeR.position.set(0.88, 1.85, 0.1);
  root.add(stripeL, stripeR);

  // Cuello robusto
  const neckGeo = new THREE.CylinderGeometry(0.42, 0.58, 0.95, 16);
  neckGeo.computeVertexNormals();
  geometries.push(neckGeo);
  const neck = new THREE.Mesh(neckGeo, bodyMat);
  neck.position.set(0, 2.3, 1.15);
  neck.rotation.x = -0.55;
  neck.castShadow = true;
  root.add(neck);

  // Cabeza masiva con boca roja (#A82028)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.65, 1.65);

  // Cráneo superior
  const skullGeo = new THREE.BoxGeometry(0.68, 0.56, 1.15);
  skullGeo.computeVertexNormals();
  geometries.push(skullGeo);
  const skull = new THREE.Mesh(skullGeo, bodyMat);
  skull.position.set(0, 0.22, 0.35);
  skull.castShadow = true;
  headGroup.add(skull);

  // Mandíbula inferior
  const jawGeo = new THREE.BoxGeometry(0.56, 0.24, 1.05);
  jawGeo.computeVertexNormals();
  geometries.push(jawGeo);
  const jaw = new THREE.Mesh(jawGeo, bodyMat);
  jaw.position.set(0, -0.18, 0.38);
  jaw.rotation.x = 0.14; // Ligeramente abierta
  jaw.castShadow = true;
  headGroup.add(jaw);

  // Interior de boca / lengua roja (#A82028)
  const mouthInnerGeo = new THREE.BoxGeometry(0.46, 0.08, 0.75);
  geometries.push(mouthInnerGeo);
  const mouthInner = new THREE.Mesh(mouthInnerGeo, redMat);
  mouthInner.position.set(0, -0.05, 0.42);
  headGroup.add(mouthInner);

  // Dientes
  const toothGeo = new THREE.ConeGeometry(0.04, 0.14, 6);
  toothGeo.rotateX(Math.PI);
  geometries.push(toothGeo);
  for (let t = -0.22; t <= 0.22; t += 0.11) {
    const tooth = new THREE.Mesh(toothGeo, toothMat);
    tooth.position.set(t, -0.05, 0.72);
    headGroup.add(tooth);
  }

  // Ojos rojos feroces (#A82028)
  const eyeGeo = new THREE.SphereGeometry(0.09, 14, 12);
  geometries.push(eyeGeo);
  const eyeL = new THREE.Mesh(eyeGeo, redMat);
  eyeL.position.set(-0.36, 0.26, 0.48);
  const eyeR = new THREE.Mesh(eyeGeo, redMat);
  eyeR.position.set(0.36, 0.26, 0.48);
  headGroup.add(eyeL, eyeR);
  root.add(headGroup);

  // Brazos reducidos de 2 dedos con garras negras (#1A1A1A)
  const armGeo = new THREE.CylinderGeometry(0.08, 0.07, 0.48, 10);
  const fingerClawGeo = new THREE.ConeGeometry(0.04, 0.14, 6);
  geometries.push(armGeo, fingerClawGeo);

  const makeArm = (x: number) => {
    const armG = new THREE.Group();
    armG.position.set(x, 1.82, 0.95);
    armG.rotation.x = -0.65;
    const armM = new THREE.Mesh(armGeo, bodyMat);
    const claw1 = new THREE.Mesh(fingerClawGeo, clawMat);
    claw1.position.set(-0.04, -0.24, 0.08);
    claw1.rotation.x = 0.5;
    const claw2 = new THREE.Mesh(fingerClawGeo, clawMat);
    claw2.position.set(0.04, -0.24, 0.08);
    claw2.rotation.x = 0.5;
    armG.add(armM, claw1, claw2);
    root.add(armG);
  };
  makeArm(-0.46);
  makeArm(0.46);

  // Piernas bípedas musculosas
  const thighGeo = new THREE.SphereGeometry(0.52, 20, 16);
  thighGeo.scale(0.8, 1.4, 1.1);
  const shinGeo = new THREE.CylinderGeometry(0.24, 0.2, 1.35, 14);
  const footGeo = new THREE.BoxGeometry(0.48, 0.14, 0.72);
  const talonGeo = new THREE.ConeGeometry(0.08, 0.28, 8);
  talonGeo.rotateX(Math.PI / 2);
  geometries.push(thighGeo, shinGeo, footGeo, talonGeo);

  const makeLeg = (x: number) => {
    const legG = new THREE.Group();
    legG.position.set(x, 1.15, -0.1);
    const thigh = new THREE.Mesh(thighGeo, bodyMat);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(shinGeo, bodyMat);
    shin.position.set(0, -0.68, 0.08);
    shin.rotation.x = -0.16;
    shin.castShadow = true;
    const foot = new THREE.Mesh(footGeo, bodyMat);
    foot.position.set(0, -1.35, 0.26);
    foot.castShadow = true;

    // 3 Garras negras (#1A1A1A) en el pie
    for (let f = -0.16; f <= 0.16; f += 0.16) {
      const talon = new THREE.Mesh(talonGeo, clawMat);
      talon.position.set(f, -1.34, 0.65);
      talon.castShadow = true;
      legG.add(talon);
    }

    legG.add(thigh, shin, foot);
    root.add(legG);
    return foot;
  };
  const legL = makeLeg(-0.68);
  const legR = makeLeg(0.68);

  // Cola pesada horizontal
  const tailPoints = [
    new THREE.Vector3(0, 1.7, -1.4),
    new THREE.Vector3(0, 1.6, -2.6),
    new THREE.Vector3(0, 1.48, -3.9),
    new THREE.Vector3(0, 1.38, -5.1),
  ];
  const tailCurve = new THREE.CatmullRomCurve3(tailPoints);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 20, 0.32, 14, false);
  tailGeo.computeVertexNormals();
  geometries.push(tailGeo);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.castShadow = true;
  root.add(tailMesh);

  normalizeAndGroundModel(root, 1.6, 0.2);
  const footAnchors = computeFootContactAnchors(root, [
    { obj: legL, radius: 0.48 },
    { obj: legR, radius: 0.48 },
  ]);

  const update = (elapsed: number) => {
    torso.scale.x = 0.95 + Math.sin(elapsed * 1.5) * 0.015;
    headGroup.rotation.y = Math.sin(elapsed * 0.95) * 0.045;
    jaw.rotation.x = 0.14 + Math.sin(elapsed * 2.0) * 0.04;
    tailMesh.rotation.y = Math.sin(elapsed * 1.1) * 0.045;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { root, dinosaurType: 'trex', footAnchors, update, dispose };
}

/**
 * 5. Triceratops:
 * - Cuerpo marrón (#5C4327)
 * - Cabeza / cuernos marrón claro (#786047)
 * - Volante / gorguera púrpura oscuro (#363542)
 */
export function buildTriceratopsRig(): ProceduralDinosaurRig {
  const root = new THREE.Group();
  root.name = 'Triceratops_Rig';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#5C4327',
    roughness: 0.68,
    metalness: 0.08,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: '#786047',
    roughness: 0.62,
    metalness: 0.1,
  });
  const frillMat = new THREE.MeshStandardMaterial({
    color: '#363542',
    roughness: 0.58,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  materials.push(bodyMat, headMat, frillMat);

  // Cuerpo robusto marrón (#5C4327)
  const bodyGeo = new THREE.SphereGeometry(1.0, 32, 24);
  bodyGeo.computeVertexNormals();
  geometries.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.scale.set(1.15, 1.1, 1.85);
  body.position.set(0, 1.35, 0);
  body.castShadow = true;
  root.add(body);

  // Cabeza marrón claro (#786047)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.35, 1.55);

  const skullGeo = new THREE.BoxGeometry(0.72, 0.65, 0.95);
  skullGeo.computeVertexNormals();
  geometries.push(skullGeo);
  const skull = new THREE.Mesh(skullGeo, headMat);
  skull.position.set(0, 0, 0.4);
  skull.castShadow = true;
  headGroup.add(skull);

  // Pico rostral
  const beakGeo = new THREE.ConeGeometry(0.24, 0.45, 8);
  beakGeo.rotateX(Math.PI / 2);
  beakGeo.computeVertexNormals();
  geometries.push(beakGeo);
  const beak = new THREE.Mesh(beakGeo, headMat);
  beak.position.set(0, -0.16, 0.98);
  beak.castShadow = true;
  headGroup.add(beak);

  // VOLANTE / GORGUERA PÚRPURA OSCURO (#363542)
  const frillGeo = new THREE.CylinderGeometry(1.08, 0.72, 0.14, 24, 1, false, 0, Math.PI);
  frillGeo.rotateZ(Math.PI / 2);
  frillGeo.computeVertexNormals();
  geometries.push(frillGeo);
  const frill = new THREE.Mesh(frillGeo, frillMat);
  frill.position.set(0, 0.55, -0.05);
  frill.rotation.x = -0.52;
  frill.castShadow = true;
  frill.receiveShadow = true;
  headGroup.add(frill);

  // Borde festoneado del volante en marrón claro (#786047)
  const rimGeo = new THREE.TorusGeometry(0.95, 0.06, 8, 24, Math.PI);
  geometries.push(rimGeo);
  const rim = new THREE.Mesh(rimGeo, headMat);
  rim.position.set(0, 0.55, -0.04);
  rim.rotation.x = -0.52;
  headGroup.add(rim);

  // 2 Cuernos supraorbitales largos (#786047)
  const hornGeo = new THREE.ConeGeometry(0.11, 1.05, 10);
  hornGeo.computeVertexNormals();
  geometries.push(hornGeo);

  const hornL = new THREE.Mesh(hornGeo, headMat);
  hornL.position.set(-0.28, 0.48, 0.65);
  hornL.rotation.set(0.95, -0.15, -0.15);
  hornL.castShadow = true;

  const hornR = new THREE.Mesh(hornGeo, headMat);
  hornR.position.set(0.28, 0.48, 0.65);
  hornR.rotation.set(0.95, 0.15, 0.15);
  hornR.castShadow = true;

  // 1 Cuerno nasal más corto (#786047)
  const noseHornGeo = new THREE.ConeGeometry(0.09, 0.48, 8);
  noseHornGeo.computeVertexNormals();
  geometries.push(noseHornGeo);
  const noseHorn = new THREE.Mesh(noseHornGeo, headMat);
  noseHorn.position.set(0, 0.28, 0.88);
  noseHorn.rotation.x = 0.58;
  noseHorn.castShadow = true;

  headGroup.add(hornL, hornR, noseHorn);
  root.add(headGroup);

  // 4 Patas robustas marrón (#5C4327)
  const legGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.1, 16);
  geometries.push(legGeo);

  const makeLeg = (x: number, z: number) => {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(x, 0.55, z);
    leg.castShadow = true;
    root.add(leg);
    return leg;
  };
  const legFL = makeLeg(-0.72, 0.95);
  const legFR = makeLeg(0.72, 0.95);
  const legRL = makeLeg(-0.76, -0.95);
  const legRR = makeLeg(0.76, -0.95);

  // Cola cónica
  const tailGeo = new THREE.ConeGeometry(0.32, 1.8, 12);
  tailGeo.rotateX(-Math.PI / 2);
  geometries.push(tailGeo);
  const tail = new THREE.Mesh(tailGeo, bodyMat);
  tail.position.set(0, 1.15, -1.95);
  tail.castShadow = true;
  root.add(tail);

  normalizeAndGroundModel(root, 1.6, 0.2);
  const footAnchors = computeFootContactAnchors(root, [
    { obj: legFL, radius: 0.4 },
    { obj: legFR, radius: 0.4 },
    { obj: legRL, radius: 0.42 },
    { obj: legRR, radius: 0.42 },
  ]);

  const update = (elapsed: number) => {
    body.scale.x = 1.15 + Math.sin(elapsed * 1.3) * 0.015;
    headGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.035;
    tail.rotation.y = Math.sin(elapsed * 1.2) * 0.045;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { root, dinosaurType: 'triceratops', footAnchors, update, dispose };
}

/**
 * 6. Velociraptor:
 * - Cuerpo marrón caoba oscuro (#4A3026)
 * - Vientre y plumas secundarias (#6B4737)
 * - Ojos / boca roja (#A82028) y garras falciformes negras (#1A1A1A)
 */
export function buildVelociraptorRig(): ProceduralDinosaurRig {
  const root = new THREE.Group();
  root.name = 'Velociraptor_Rig';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#4A3026',
    roughness: 0.6,
    metalness: 0.1,
    transparent: false,
    opacity: 1.0,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: '#6B4737',
    roughness: 0.68,
    metalness: 0.08,
    transparent: false,
    opacity: 1.0,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: '#A82028',
    roughness: 0.45,
    metalness: 0.1,
    transparent: false,
    opacity: 1.0,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: '#1A1A1A',
    roughness: 0.32,
    metalness: 0.3,
    transparent: false,
    opacity: 1.0,
  });
  const toothMat = new THREE.MeshStandardMaterial({
    color: '#F2EDE2',
    roughness: 0.32,
    metalness: 0.05,
    transparent: false,
    opacity: 1.0,
  });
  materials.push(bodyMat, bellyMat, redMat, clawMat, toothMat);

  // Torso ágil horizontal (#4A3026)
  const torsoGeo = new THREE.SphereGeometry(0.68, 28, 20);
  torsoGeo.computeVertexNormals();
  geometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.scale.set(0.76, 0.88, 1.75);
  torso.position.set(0, 1.38, 0.05);
  torso.rotation.x = 0.08;
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // Pecho / vientre (#6B4737)
  const bellyGeo = new THREE.SphereGeometry(0.56, 20, 16);
  bellyGeo.computeVertexNormals();
  geometries.push(bellyGeo);
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.scale.set(0.68, 0.65, 1.5);
  belly.position.set(0, 1.2, 0.18);
  root.add(belly);

  // Cuello curvado en S hacia adelante
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.48, 0.92),
    new THREE.Vector3(0, 1.82, 1.28),
    new THREE.Vector3(0, 2.08, 1.58),
  ]);
  const neckGeo = new THREE.TubeGeometry(neckCurve, 16, 0.2, 12, false);
  neckGeo.computeVertexNormals();
  geometries.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, bodyMat);
  neckMesh.castShadow = true;
  root.add(neckMesh);

  // Cabeza estrecha y alargada con cresta de plumas
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.12, 1.64);

  const skullGeo = new THREE.BoxGeometry(0.36, 0.34, 0.92);
  skullGeo.computeVertexNormals();
  geometries.push(skullGeo);
  const skull = new THREE.Mesh(skullGeo, bodyMat);
  skull.position.set(0, 0.08, 0.36);
  skull.castShadow = true;
  headGroup.add(skull);

  const jawGeo = new THREE.BoxGeometry(0.3, 0.14, 0.84);
  jawGeo.computeVertexNormals();
  geometries.push(jawGeo);
  const jaw = new THREE.Mesh(jawGeo, bellyMat);
  jaw.position.set(0, -0.14, 0.34);
  jaw.rotation.x = 0.12;
  jaw.castShadow = true;
  headGroup.add(jaw);

  // Boca roja interior y ojos de depredador
  const mouthGeo = new THREE.BoxGeometry(0.24, 0.05, 0.56);
  geometries.push(mouthGeo);
  const mouth = new THREE.Mesh(mouthGeo, redMat);
  mouth.position.set(0, -0.05, 0.36);
  headGroup.add(mouth);

  const eyeGeo = new THREE.SphereGeometry(0.058, 12, 10);
  geometries.push(eyeGeo);
  const eyeL = new THREE.Mesh(eyeGeo, redMat);
  eyeL.position.set(-0.19, 0.14, 0.25);
  const eyeR = new THREE.Mesh(eyeGeo, redMat);
  eyeR.position.set(0.19, 0.14, 0.25);
  headGroup.add(eyeL, eyeR);

  // Plumas occipitales
  const crestGeo = new THREE.ConeGeometry(0.06, 0.38, 6);
  crestGeo.rotateX(-Math.PI * 0.62);
  geometries.push(crestGeo);
  for (let c = -1; c <= 1; c++) {
    const feather = new THREE.Mesh(crestGeo, bellyMat);
    feather.position.set(c * 0.07, 0.22, -0.08);
    headGroup.add(feather);
  }

  // Dientes afilados
  const toothGeo = new THREE.ConeGeometry(0.024, 0.09, 5);
  toothGeo.rotateX(Math.PI);
  geometries.push(toothGeo);
  for (let t = 0.22; t <= 0.72; t += 0.12) {
    const tL = new THREE.Mesh(toothGeo, toothMat);
    tL.position.set(-0.12, -0.07, t);
    const tR = new THREE.Mesh(toothGeo, toothMat);
    tR.position.set(0.12, -0.07, t);
    headGroup.add(tL, tR);
  }
  root.add(headGroup);

  // Brazos largos emplumados con 3 garras
  const armUpperGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.56, 10);
  const plumeWingGeo = new THREE.BoxGeometry(0.05, 0.24, 0.42);
  const handClawGeo = new THREE.ConeGeometry(0.028, 0.16, 6);
  geometries.push(armUpperGeo, plumeWingGeo, handClawGeo);

  const makeArm = (x: number) => {
    const armG = new THREE.Group();
    armG.position.set(x, 1.38, 0.78);
    armG.rotation.x = -0.45;
    const armM = new THREE.Mesh(armUpperGeo, bodyMat);
    const plume = new THREE.Mesh(plumeWingGeo, bellyMat);
    plume.position.set(x < 0 ? -0.03 : 0.03, -0.1, -0.14);
    for (let f = -1; f <= 1; f++) {
      const claw = new THREE.Mesh(handClawGeo, clawMat);
      claw.position.set(f * 0.035, -0.32, 0.08);
      claw.rotation.x = 0.65;
      armG.add(claw);
    }
    armG.add(armM, plume);
    root.add(armG);
  };
  makeArm(-0.42);
  makeArm(0.42);

  // Patas bípedas veloces con garra falciforme levantada (#1A1A1A)
  const thighGeo = new THREE.SphereGeometry(0.34, 16, 14);
  thighGeo.scale(0.75, 1.35, 1.15);
  const shinGeo = new THREE.CylinderGeometry(0.12, 0.1, 1.05, 12);
  const footGeo = new THREE.BoxGeometry(0.26, 0.1, 0.48);
  const sickleClawGeo = new THREE.TorusGeometry(0.13, 0.032, 8, 14, Math.PI * 0.78);
  geometries.push(thighGeo, shinGeo, footGeo, sickleClawGeo);

  const makeLeg = (x: number) => {
    const legG = new THREE.Group();
    legG.position.set(x, 1.08, -0.08);
    const thigh = new THREE.Mesh(thighGeo, bodyMat);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(shinGeo, bodyMat);
    shin.position.set(0, -0.58, 0.06);
    shin.rotation.x = -0.14;
    shin.castShadow = true;
    const foot = new THREE.Mesh(footGeo, bodyMat);
    foot.position.set(0, -1.08, 0.22);
    foot.castShadow = true;

    // Garra en hoz característica del Velociraptor
    const sickle = new THREE.Mesh(sickleClawGeo, clawMat);
    sickle.rotation.y = Math.PI / 2;
    sickle.rotation.z = 0.45;
    sickle.position.set(x < 0 ? 0.12 : -0.12, -0.96, 0.36);
    sickle.castShadow = true;

    legG.add(thigh, shin, foot, sickle);
    root.add(legG);
    return foot;
  };
  const legL = makeLeg(-0.44);
  const legR = makeLeg(0.44);

  // Cola rígida equilibradora larga con abanico terminal
  const tailPoints = [
    new THREE.Vector3(0, 1.42, -1.05),
    new THREE.Vector3(0, 1.45, -2.2),
    new THREE.Vector3(0, 1.46, -3.5),
    new THREE.Vector3(0, 1.44, -4.6),
  ];
  const tailCurve = new THREE.CatmullRomCurve3(tailPoints);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 20, 0.16, 12, false);
  tailGeo.computeVertexNormals();
  geometries.push(tailGeo);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.castShadow = true;

  const fanGeo = new THREE.ConeGeometry(0.28, 0.85, 8);
  fanGeo.rotateX(-Math.PI / 2);
  fanGeo.scale(1.0, 0.25, 1.0);
  geometries.push(fanGeo);
  const tailFan = new THREE.Mesh(fanGeo, bellyMat);
  tailFan.position.set(0, 1.44, -4.45);
  tailFan.castShadow = true;
  root.add(tailMesh, tailFan);

  normalizeAndGroundModel(root, 1.6, 0.2);
  const footAnchors = computeFootContactAnchors(root, [
    { obj: legL, radius: 0.36 },
    { obj: legR, radius: 0.36 },
  ]);

  const update = (elapsed: number) => {
    torso.scale.x = 0.76 + Math.sin(elapsed * 1.8) * 0.014;
    headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.065;
    jaw.rotation.x = 0.12 + Math.sin(elapsed * 2.4) * 0.035;
    tailMesh.rotation.y = Math.sin(elapsed * 1.5) * 0.04;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { root, dinosaurType: 'velociraptor', footAnchors, update, dispose };
}

export function buildDinosaurProceduralRig(type: DinosaurSpeciesType): ProceduralDinosaurRig {
  switch (type) {
    case 'apatosaurus':
      return buildApatosaurusRig();
    case 'parasaurolophus':
      return buildParasaurolophusRig();
    case 'stegosaurus':
      return buildStegosaurusRig();
    case 'trex':
      return buildTRexRig();
    case 'triceratops':
      return buildTriceratopsRig();
    case 'velociraptor':
      return buildVelociraptorRig();
  }
}
