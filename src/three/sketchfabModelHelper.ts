import * as THREE from 'three';

const MUTATION_CLONES_GROUP_NAME = '__homunculusMutationClones';
const ORGANIC_GPU_CACHE_KEY = 'homunculus-organic-gpu-v1';

export interface OrganicGpuUniforms {
  uOrgTime: { value: number };
  uOrgHeart: { value: number };
  uOrgBreath: { value: number };
  uOrgSwimAmp: { value: number };
  uOrgFloatAmp: { value: number };
}

export interface ChimeraDonorPart {
  id: string;
  geometry: THREE.BufferGeometry;
  colorHex: string;
  roughness: number;
  metalness: number;
  aspectRatio: number;
  dispose: () => void;
}

export interface NormalizedLoadedModelInfo {
  storedMeshes: THREE.Mesh[];
  normalizedScale: number;
}

export function createOrganicGpuUniforms(): OrganicGpuUniforms {
  return {
    uOrgTime: { value: 0 },
    uOrgHeart: { value: 0 },
    uOrgBreath: { value: 0 },
    uOrgSwimAmp: { value: 0.045 },
    uOrgFloatAmp: { value: 0.018 },
  };
}

export const ORGANIC_VERTEX_UNIFORMS_GLSL = `
uniform float uOrgTime;
uniform float uOrgHeart;
uniform float uOrgBreath;
uniform float uOrgSwimAmp;
uniform float uOrgFloatAmp;
`;

export const ORGANIC_VERTEX_DEFORM_GLSL = `
#include <begin_vertex>
float orgRadial = length(transformed.xz);
float orgHeightFactor = clamp(abs(transformed.y) * 0.45 + 0.35, 0.2, 1.25);
float orgPulse = (uOrgBreath * 0.032 + uOrgHeart * 0.052) * orgHeightFactor;
transformed.xz *= (1.0 + orgPulse);
transformed.y *= (1.0 + uOrgBreath * 0.022 + uOrgHeart * 0.03);

float orgSwimPhase = uOrgTime * 2.4 - transformed.z * 3.1 + transformed.y * 1.6;
float orgTailMask = smoothstep(0.05, 1.15, abs(transformed.z) + orgRadial * 0.55);
transformed.x += sin(orgSwimPhase) * uOrgSwimAmp * orgTailMask;
transformed.z += cos(orgSwimPhase * 0.72) * (uOrgSwimAmp * 0.38) * orgTailMask;
transformed.y += sin(uOrgTime * 1.55 + transformed.x * 2.2) * uOrgFloatAmp;
`;

export function patchMaterialWithOrganicGpu(
  mat: THREE.Material,
  uniforms: OrganicGpuUniforms
): boolean {
  if (!mat || mat.userData.__organicGpuPatched) {
    return false;
  }

  const prevCompile = mat.onBeforeCompile;
  const prevKeyFn = mat.customProgramCacheKey;

  mat.userData.__organicGpuPatched = true;
  mat.customProgramCacheKey = () => {
    const baseKey = prevKeyFn ? prevKeyFn.call(mat) : '';
    return baseKey ? `${baseKey}|${ORGANIC_GPU_CACHE_KEY}` : ORGANIC_GPU_CACHE_KEY;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }
    shader.uniforms.uOrgTime = uniforms.uOrgTime;
    shader.uniforms.uOrgHeart = uniforms.uOrgHeart;
    shader.uniforms.uOrgBreath = uniforms.uOrgBreath;
    shader.uniforms.uOrgSwimAmp = uniforms.uOrgSwimAmp;
    shader.uniforms.uOrgFloatAmp = uniforms.uOrgFloatAmp;

    if (!shader.vertexShader.includes('uOrgTime')) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>\n${ORGANIC_VERTEX_UNIFORMS_GLSL}`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        ORGANIC_VERTEX_DEFORM_GLSL
      );
    }
  };

  mat.needsUpdate = true;
  return true;
}

export function attachOrganicGpuDeformation(
  root: THREE.Object3D,
  uniforms: OrganicGpuUniforms
): number {
  let patchedCount = 0;
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (mat && patchMaterialWithOrganicGpu(mat, uniforms)) {
          patchedCount++;
        }
      }
    }
  });
  return patchedCount;
}

export function computeEffectiveBloomConfig(
  baseStrength: number,
  hasExternalModel: boolean
): { strength: number; threshold: number; radius: number } {
  const reducedBase = baseStrength * 0.5;
  if (!hasExternalModel) {
    return {
      strength: reducedBase,
      threshold: 0.82,
      radius: 0.45,
    };
  }
  return {
    strength: Math.min(0.1, Math.max(0.03, reducedBase * 0.25)),
    threshold: 0.92,
    radius: 0.28,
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

  if (!Number.isFinite(size.x) || !Number.isFinite(size.y) || !Number.isFinite(size.z) || size.y < 0.001) {
    model.scale.set(1, 1, 1);
    box.setFromObject(model);
    box.getSize(size);
  }

  const targetHeight = 1.6;
  const heightDim = Math.max(size.y, 0.001);
  const normalizedScale = targetHeight / heightDim;

  model.position.sub(center);
  if (Number.isFinite(normalizedScale) && normalizedScale > 0) {
    model.scale.multiplyScalar(normalizedScale);
    model.position.multiplyScalar(normalizedScale);
  }

  box.setFromObject(model);
  model.position.y += (0.2 - box.min.y);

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

export function extractDonorPartsForChimera(
  wrapper: THREE.Group,
  storedMeshes: THREE.Mesh[],
  sourceTag: string,
  maxParts = 3
): ChimeraDonorPart[] {
  if (storedMeshes.length === 0) return [];

  wrapper.updateWorldMatrix(true, true);
  const wrapperBox = new THREE.Box3().setFromObject(wrapper);
  const wrapperCenter = wrapperBox.getCenter(new THREE.Vector3());

  const scored = storedMeshes
    .map((mesh, idx) => {
      mesh.updateWorldMatrix(true, false);
      const box = new THREE.Box3().setFromObject(mesh);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const minDim = Math.max(0.001, Math.min(size.x, size.y, size.z));
      const aspectRatio = Math.min(12, maxDim / minDim);
      const eccentricity = center.distanceTo(wrapperCenter);
      // Favor elongated peripheral appendages/spines over central bulbous torso
      const extremityScore = eccentricity * 1.4 + aspectRatio * 0.45 - maxDim * 0.35;
      return { mesh, idx, extremityScore, aspectRatio };
    })
    .sort((a, b) => b.extremityScore - a.extremityScore);

  const selected = scored.slice(0, Math.min(maxParts, scored.length));
  const donors: ChimeraDonorPart[] = [];

  for (const item of selected) {
    const srcGeo = item.mesh.geometry;
    if (!srcGeo || !srcGeo.attributes?.position) continue;

    const clonedGeo = srcGeo.clone();
    clonedGeo.computeBoundingBox();
    const bbox = clonedGeo.boundingBox;
    if (bbox) {
      const geoCenter = bbox.getCenter(new THREE.Vector3());
      const geoSize = bbox.getSize(new THREE.Vector3());
      const maxGeoDim = Math.max(geoSize.x, geoSize.y, geoSize.z, 0.001);
      clonedGeo.translate(-geoCenter.x, -geoCenter.y, -geoCenter.z);
      // Pre-normalize donor appendage to ~0.52 world units for clean symmetric grafting
      const normFactor = 0.52 / maxGeoDim;
      clonedGeo.scale(normFactor, normFactor, normFactor);
      clonedGeo.computeBoundingBox();
      clonedGeo.computeBoundingSphere();
    }

    const firstMat = Array.isArray(item.mesh.material)
      ? item.mesh.material[0]
      : item.mesh.material;
    const stdMat = firstMat as THREE.MeshStandardMaterial | undefined;
    const colorHex =
      stdMat && stdMat.color instanceof THREE.Color
        ? `#${stdMat.color.getHexString()}`
        : '#64748b';
    const roughness = typeof stdMat?.roughness === 'number' ? stdMat.roughness : 0.45;
    const metalness = typeof stdMat?.metalness === 'number' ? stdMat.metalness : 0.15;

    let disposed = false;
    donors.push({
      id: `${sourceTag}-part-${item.idx}`,
      geometry: clonedGeo,
      colorHex,
      roughness,
      metalness,
      aspectRatio: item.aspectRatio,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        clonedGeo.dispose();
      },
    });
  }

  return donors;
}

function disposeCloneGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      // Geometry is shared with stored meshes or owned by ChimeraDonorPart bank, so dispose cloned materials only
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
    donorParts?: ChimeraDonorPart[];
    organicUniforms?: OrganicGpuUniforms;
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
  const donors = options.donorParts || [];

  // 1. Scale stored body meshes proportionally with current mutation tier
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

  if (level <= 0 && donors.length === 0) {
    return 0;
  }

  wrapper.updateWorldMatrix(true, true);
  const bodyBoxWorld = new THREE.Box3().setFromObject(wrapper);
  const bodyCenterLocal = wrapper.worldToLocal(bodyBoxWorld.getCenter(new THREE.Vector3()));
  const bodySizeWorld = bodyBoxWorld.getSize(new THREE.Vector3());
  const wrapperWorldScale = wrapper.getWorldScale(new THREE.Vector3());
  const safeScaleX = Math.max(0.001, wrapperWorldScale.x);
  const safeScaleY = Math.max(0.001, wrapperWorldScale.y);
  const safeScaleZ = Math.max(0.001, wrapperWorldScale.z);
  const halfWidth = (bodySizeWorld.x / safeScaleX) * 0.44;
  const halfHeight = (bodySizeWorld.y / safeScaleY) * 0.42;
  const halfDepth = (bodySizeWorld.z / safeScaleZ) * 0.38;

  const cloneGroup = new THREE.Group();
  cloneGroup.name = MUTATION_CLONES_GROUP_NAME;
  let createdClones = 0;

  // 2. Combined Anatomical Chimera: symmetrically graft donor extremities/spines from prior models onto new body
  if (donors.length > 0) {
    const donorPairsToMount = Math.min(donors.length, 4);
    for (let d = 0; d < donorPairsToMount; d++) {
      const donor = donors[d];
      const h = deterministicHash(d * 7 + 3, options.seed);
      const bioScale = (0.72 + h * 0.55) * (1 + Math.min(0.42, level * 0.05));
      const baseColor = new THREE.Color(donor.colorHex);
      const graftedColor = baseColor.clone().lerp(accentColor, 0.35 + (d % 2) * 0.15);

      const sides = [-1, 1] as const;
      for (const side of sides) {
        const graftedMat = new THREE.MeshStandardMaterial({
          color: graftedColor,
          roughness: Math.max(0.24, donor.roughness * 0.88),
          metalness: Math.min(0.45, donor.metalness + 0.08),
          emissive: accentColor.clone().offsetHSL((d * 0.07) % 1, 0, 0),
          emissiveIntensity: 0.38 + (d % 3) * 0.08,
          side: THREE.DoubleSide,
        });
        if (options.organicUniforms) {
          patchMaterialWithOrganicGpu(graftedMat, options.organicUniforms);
        }

        const graftedMesh = new THREE.Mesh(donor.geometry, graftedMat);
        graftedMesh.castShadow = true;
        graftedMesh.receiveShadow = true;

        const yOffset =
          d === 0
            ? halfHeight * 0.25
            : d === 1
              ? halfHeight * 0.62
              : -halfHeight * 0.12;
        const zOffset = ((d % 3) - 1) * halfDepth * 0.52;
        const xSpread = halfWidth * (0.78 + d * 0.14);

        graftedMesh.position.set(
          bodyCenterLocal.x + side * xSpread,
          bodyCenterLocal.y + yOffset,
          bodyCenterLocal.z + zOffset
        );
        // Mirror horizontally across left/right symmetry plane
        graftedMesh.scale.set(
          side * bioScale,
          bioScale * (0.92 + h * 0.18),
          bioScale
        );
        graftedMesh.rotation.set(
          0.18 * (d + 1),
          side * (0.55 + h * 0.35),
          side * (0.42 + d * 0.16)
        );

        cloneGroup.add(graftedMesh);
        createdClones++;
      }
    }
  }

  // 3. Also sprout secondary homologous protrusions from the current organism meshes on higher mutation tiers
  const candidateMeshes = storedMeshes.slice().sort((a, b) => {
    const ra = a.geometry.boundingSphere?.radius ?? 1;
    const rb = b.geometry.boundingSphere?.radius ?? 1;
    return ra - rb;
  });

  const maxSelfPairs = donors.length > 0 ? Math.min(2, Math.floor(level / 2)) : Math.min(3, Math.ceil(level / 2));
  for (let p = 0; p < maxSelfPairs; p++) {
    const sourceMesh = candidateMeshes[p % candidateMeshes.length];
    if (!sourceMesh) continue;

    sourceMesh.updateWorldMatrix(true, false);
    const sourceWorldBox = new THREE.Box3().setFromObject(sourceMesh);
    const sourceCenterWorld = sourceWorldBox.getCenter(new THREE.Vector3());
    const relPos = wrapper.worldToLocal(sourceCenterWorld.clone());
    const sourceSize = sourceWorldBox.getSize(new THREE.Vector3());
    const relScale = sourceMesh.getWorldScale(new THREE.Vector3()).divide(
      new THREE.Vector3(safeScaleX, safeScaleY, safeScaleZ)
    );
    const radius = Math.max(
      0.16,
      (Math.max(sourceSize.x, sourceSize.y, sourceSize.z) / safeScaleX) * 0.45
    );

    const sides = [-1, 1] as const;
    for (const side of sides) {
      const clonedMat = Array.isArray(sourceMesh.material)
        ? sourceMesh.material[0]?.clone()
        : sourceMesh.material?.clone();
      if (clonedMat && 'emissive' in clonedMat) {
        const stdMat = clonedMat as THREE.MeshStandardMaterial;
        stdMat.emissive.copy(accentColor);
        stdMat.emissiveIntensity = 0.28;
        stdMat.side = THREE.DoubleSide;
      } else if (clonedMat) {
        clonedMat.side = THREE.DoubleSide;
      }
      if (clonedMat && options.organicUniforms) {
        patchMaterialWithOrganicGpu(clonedMat, options.organicUniforms);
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
      clone.scale.set(
        side * relScale.x * scaleMul,
        relScale.y * scaleMul,
        relScale.z * scaleMul
      );
      clone.rotation.set(0.25 * (p + 1), side * (0.45 + h * 0.4), side * 0.32);

      cloneGroup.add(clone);
      createdClones++;
    }
  }

  wrapper.add(cloneGroup);
  return createdClones;
}
