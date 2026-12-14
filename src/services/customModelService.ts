import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { SafeTextureLoader } from './sketchfabService';

export async function convertCustomFilesToGlbUrl(files: FileList | File[]): Promise<string> {
  const fileArray = Array.from(files);
  const objFile = fileArray.find((f) => /\.obj$/i.test(f.name));
  const glbFile = fileArray.find((f) => /\.(glb|gltf)$/i.test(f.name));

  if (glbFile && !objFile) {
    return URL.createObjectURL(glbFile);
  }

  if (!objFile) {
    throw new Error('Selecciona al menos un archivo .obj o .glb/.gltf.');
  }

  // Para archivos .obj: ignorar archivos .mtl y texturas UV para evitar texturas faltantes o materiales negros.
  // En su lugar, cargar la geometría limpia, calcular normales y aplicar un material sólido orgánico.
  const objLoader = new OBJLoader();
  const objText = await objFile.text();
  const objScene = objLoader.parse(objText);

  const organicMaterial = new THREE.MeshStandardMaterial({
    color: '#556b2f', // Verde/marrón orgánico
    roughness: 0.6,
    metalness: 0.1,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  objScene.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry) {
        child.geometry.computeVertexNormals();
      }
      child.material = organicMaterial.clone();
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  // Centrar y apoyar en Y = 0.2 con escala normalizada
  analyzeCustomModelAndCenter(objScene);

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      objScene,
      (gltf) => {
        if (gltf instanceof ArrayBuffer) {
          resolve(gltf);
        } else {
          const output = JSON.stringify(gltf);
          resolve(new TextEncoder().encode(output).buffer);
        }
      },
      (error) => reject(error),
      { binary: true }
    );
  });

  const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  return URL.createObjectURL(blob);
}

export interface CustomModelAnalysisStats {
  vertexCount: number;
  faceCount: number;
  materialCount: number;
  box: THREE.Box3;
  size: THREE.Vector3;
  center: THREE.Vector3;
}

export function analyzeCustomModelAndCenter(object: THREE.Object3D, targetMaxDimension = 2.15): CustomModelAnalysisStats {
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Center object at origin
  object.position.sub(center);

  // Scale object so its largest dimension matches targetMaxDimension
  const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
  const scaleFactor = targetMaxDimension / maxDim;
  object.scale.multiplyScalar(scaleFactor);

  // Recompute box after normalization
  box.setFromObject(object);
  box.getSize(size);
  box.getCenter(center);

  let vertexCount = 0;
  let faceCount = 0;
  const materialsSet = new Set<string>();

  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const geom = child.geometry;
      if (geom) {
        geom.computeVertexNormals();
        if (geom.index) {
          faceCount += geom.index.count / 3;
        } else if (geom.attributes.position) {
          faceCount += geom.attributes.position.count / 3;
        }
        if (geom.attributes.position) {
          vertexCount += geom.attributes.position.count;
        }
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m: any) => {
          materialsSet.add(m.name || m.type);
          if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial || m instanceof THREE.MeshPhongMaterial || m instanceof THREE.MeshBasicMaterial) {
            m.transparent = false;
            m.opacity = 1.0;
            m.depthWrite = true;
            if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
              m.roughness = THREE.MathUtils.clamp(m.roughness ?? 0.6, 0.4, 0.8);
              m.metalness = THREE.MathUtils.clamp(m.metalness ?? 0.1, 0.05, 0.3);
            }
          }
        });
      } else {
        child.material = new THREE.MeshStandardMaterial({
          color: '#556b2f',
          roughness: 0.6,
          metalness: 0.1,
          transparent: false,
          opacity: 1.0,
          depthWrite: true,
        });
        materialsSet.add('ForcedStandardMaterial');
      }
    }
  });

  // Re-evaluate box and center in world space
  box.setFromObject(object);
  box.getSize(size);
  box.getCenter(center);

  // If dimensions are invalid, tiny or NaN, apply a safe default scale
  if (!Number.isFinite(size.x) || !Number.isFinite(size.y) || !Number.isFinite(size.z) || size.y < 0.001) {
    object.scale.set(1, 1, 1);
    box.setFromObject(object);
    box.getSize(size);
  }

  // Scale height to exactly 1.6 units
  const targetHeight = 1.6;
  const heightDim = Math.max(size.y, 0.0001);
  const scaleRatio = targetHeight / heightDim;
  if (Number.isFinite(scaleRatio) && scaleRatio > 0) {
    object.scale.multiplyScalar(scaleRatio);
  }

  // Re-evaluate box and place base (min.y) exactly at Y = 0.2
  box.setFromObject(object);
  box.getCenter(center);
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y += (0.2 - box.min.y);

  box.setFromObject(object);
  box.getSize(size);
  box.getCenter(center);

  const stats: CustomModelAnalysisStats = {
    vertexCount,
    faceCount: Math.round(faceCount),
    materialCount: materialsSet.size,
    box,
    size,
    center,
  };

  console.group('📊 [Analizador Técnico de Modelo 3D]');
  console.log(`• Vértices: ${stats.vertexCount.toLocaleString()}`);
  console.log(`• Caras / Triángulos: ${stats.faceCount.toLocaleString()}`);
  console.log(`• Materiales Detectados: ${stats.materialCount}`);
  console.log(`• Dimensiones (Ancho x Alto x Profundidad): ${stats.size.x.toFixed(2)} x ${stats.size.y.toFixed(2)} x ${stats.size.z.toFixed(2)}`);
  console.log(`• Centro de BoundingBox:`, stats.center);
  console.groupEnd();

  return stats;
}

