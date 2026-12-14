import * as THREE from 'three';

const MUTATION_CLONES_GROUP_NAME = '__homunculusMutationClones';

export interface NormalizedLoadedModelInfo {
  storedMeshes: THREE.Mesh[];
  normalizedScale: number;
}

export function computeEffectiveBloomConfig(
  baseStrength: number,
  hasExternalModel: boolean
): { strength: number; threshold: number; radius: number } {
  if (!hasExternalModel) {
    return {
      strength: baseStrength,
      threshold: 0.78,
      radius: 0.52,
    };
  }
  // Reduce bloom noticeably when a Sketchfab/GLTF biological model is loaded
  // so anatomy, textures, and silhouette remain sharp with subtle bioluminescence.
  return {
    strength: Math.min(0.15, Math.max(0.05, baseStrength * 0.28)),
    threshold: 0.88,
    radius: 0.34,
  };
}

function deterministicHash(index: number, seed: number): number {
  const x = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function collectAndNormalizeLoadedModel(
  model: THREE.Object3D,
  targetSize = 2.15,
  verticalOffset = 0.12
): NormalizedLoadedModelInfo {
  const storedMeshes: THREE.Mesh[] = [];

  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      storedMeshes.push(child);

      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as THREE.MeshStandardMaterial;
        if ('emissiveIntensity' in std && typeof std.emissiveIntensity === 'number') {
          if (std.userData.__baseEmissiveIntensity === undefined) {
            std.userData.__baseEmissiveIntensity = std.emissiveIntensity;
          }
          // Soften overly bright emissive channels on imported models for crisp silhouettes
          std.emissiveIntensity = Math.min(std.emissiveIntensity, 0.42);
        }
      }
    }
  });

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const normalizedScale = targetSize / maxDim;

  model.position.sub(center);
  model.scale.multiplyScalar(normalizedScale);
  model.position.multiplyScalar(normalizedScale);
  model.position.y += verticalOffset;

  for (const mesh of storedMeshes) {
    if (!mesh.userData.__baseScale) {
      mesh.userData.__baseScale = mesh.scale.clone();
    }
    if (!mesh.userData.__basePosition) {
      mesh.userData.__basePosition = mesh.position.clone();
    }
  }

  return { storedMeshes, normalizedScale };
}

function disposeCloneGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      // Geometry is shared with the original stored mesh, so only dispose cloned materials
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}

export function applyMutationToStoredMeshes(
  wrapper: THREE.Group,
  storedMeshes: THREE.Mesh[],
  options: {
    mutationLevel: number;
    accentHex: string;
    seed: number;
  }
): number {
  const existingClones = wrapper.getObjectByName(MUTATION_CLONES_GROUP_NAME);
  if (existingClones instanceof THREE.Group) {
    wrapper.remove(existingClones);
    disposeCloneGroup(existingClones);
  }

  if (storedMeshes.length === 0) return 0;

  const level = Math.max(0, Math.floor(options.mutationLevel));
  const accentColor = new THREE.Color(options.accentHex || '#38bdf8');

  // 1. Apply subtle anatomical scaling & bioluminescent adaptation directly on stored meshes
  for (let i = 0; i < storedMeshes.length; i++) {
    const mesh = storedMeshes[i];
    const baseScale = mesh.userData.__baseScale as THREE.Vector3 | undefined;
    if (baseScale) {
      const variance = deterministicHash(i, options.seed) - 0.35;
      const growthFactor =
        level === 0 ? 1 : 1 + Math.min(0.28, level * 0.035) * (0.45 + variance * 0.6);
      mesh.scale.set(
        baseScale.x * growthFactor,
        baseScale.y * (1 + (growthFactor - 1) * 0.72),
        baseScale.z * growthFactor
      );
    }
  }

  if (level <= 0) {
    return 0;
  }

  // 2. Clone secondary anatomical sub-meshes as symbiotic mutated extensions
  const candidateMeshes = storedMeshes.slice().sort((a, b) => {
    const ra = a.geometry.boundingSphere?.radius ?? 1;
    const rb = b.geometry.boundingSphere?.radius ?? 1;
    return ra - rb;
  });

  const maxClonePairs = Math.min(3, Math.ceil(level / 2));
  const cloneGroup = new THREE.Group();
  cloneGroup.name = MUTATION_CLONES_GROUP_NAME;

  let createdClones = 0;
  for (let p = 0; p < maxClonePairs; p++) {
    const sourceMesh = candidateMeshes[p % candidateMeshes.length];
    if (!sourceMesh) continue;

    // Compute source center & scale strictly in wrapper's local space
    wrapper.updateWorldMatrix(true, false);
    sourceMesh.updateWorldMatrix(true, false);
    const sourceWorldBox = new THREE.Box3().setFromObject(sourceMesh);
    const sourceCenterWorld = sourceWorldBox.getCenter(new THREE.Vector3());
    const relPos = wrapper.worldToLocal(sourceCenterWorld.clone());
    const sourceSize = sourceWorldBox.getSize(new THREE.Vector3());
    const wrapperWorldScale = wrapper.getWorldScale(new THREE.Vector3());
    const safeWrapperScale = new THREE.Vector3(
      Math.max(0.001, wrapperWorldScale.x),
      Math.max(0.001, wrapperWorldScale.y),
      Math.max(0.001, wrapperWorldScale.z)
    );
    const relScale = sourceMesh.getWorldScale(new THREE.Vector3()).divide(safeWrapperScale);
    const radius = Math.max(
      0.16,
      (Math.max(sourceSize.x, sourceSize.y, sourceSize.z) / Math.max(0.001, safeWrapperScale.x)) * 0.45
    );

    const sides = [-1, 1];
    for (const side of sides) {
      const clonedMat = Array.isArray(sourceMesh.material)
        ? sourceMesh.material[0]?.clone()
        : sourceMesh.material?.clone();
      if (clonedMat && 'emissive' in clonedMat) {
        const stdMat = clonedMat as THREE.MeshStandardMaterial;
        stdMat.emissive.copy(accentColor);
        stdMat.emissiveIntensity = 0.24;
      }

      const clone = new THREE.Mesh(sourceMesh.geometry, clonedMat);
      clone.castShadow = true;
      clone.receiveShadow = true;

      const spread = 0.28 + p * 0.14;
      const h = deterministicHash(p * 3 + (side > 0 ? 1 : 2), options.seed);
      const scaleMul = (0.34 + h * 0.16) * (1 + Math.min(0.32, level * 0.045));

      clone.position.set(
        relPos.x * 0.65 + side * (radius * 0.68 + spread),
        relPos.y * 0.72 + (p % 2 === 0 ? 0.16 : -0.05),
        relPos.z * 0.65 - 0.1 * p
      );
      clone.scale.copy(relScale).multiplyScalar(scaleMul);
      clone.rotation.set(0.25 * (p + 1), side * (0.45 + h * 0.4), side * 0.32);

      cloneGroup.add(clone);
      createdClones++;
    }
  }

  wrapper.add(cloneGroup);
  return createdClones;
}
