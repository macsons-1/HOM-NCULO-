import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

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

  const mtlFile = fileArray.find((f) => /\.mtl$/i.test(f.name));
  const textureFiles = fileArray.filter((f) => /\.(png|jpg|jpeg|webp|ktx2|gif|bmp)$/i.test(f.name));

  const urlMap = new Map<string, string>();
  const createdUrls: string[] = [];

  for (const f of textureFiles) {
    const url = URL.createObjectURL(f);
    createdUrls.push(url);
    const lowerName = f.name.toLowerCase();
    const baseName = lowerName.split('/').pop() || lowerName;
    urlMap.set(lowerName, url);
    urlMap.set(baseName, url);
  }

  if (mtlFile) {
    const mtlUrl = URL.createObjectURL(mtlFile);
    createdUrls.push(mtlUrl);
    urlMap.set(mtlFile.name.toLowerCase(), mtlUrl);
  }

  const fallbackPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgAB/6X99wAAAABJRU5ErkJggg==';
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (!url) return url;
    if (url.startsWith('data:')) return url;
    let clean = url.replace(/^blob:[^/]*\/\/[^/]+\//i, '').replace(/^blob:[^/]+\//i, '');
    clean = clean.split('?')[0].split('#')[0].toLowerCase();
    const base = clean.split('/').pop() || clean;
    const mapped = urlMap.get(base) || urlMap.get(clean);
    if (mapped) return mapped;
    const ext = base.split('.').pop() || '';
    if (['png', 'jpg', 'jpeg', 'webp', 'ktx2', 'gif', 'bmp', 'tga'].includes(ext) || clean.includes('texture')) {
      return fallbackPng;
    }
    return url;
  });
  manager.onError = () => {};

  let materials: MTLLoader.MaterialCreator | null = null;
  if (mtlFile) {
    try {
      const mtlLoader = new MTLLoader(manager);
      const mtlText = await mtlFile.text();
      materials = mtlLoader.parse(mtlText, '');
      materials.preload();
    } catch {
      // Proceed without MTL if parsing fails
    }
  }

  const objLoader = new OBJLoader(manager);
  if (materials) {
    objLoader.setMaterials(materials);
  }

  const objText = await objFile.text();
  const objScene = objLoader.parse(objText);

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

  for (const u of createdUrls) {
    try {
      URL.revokeObjectURL(u);
    } catch {}
  }

  const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  return URL.createObjectURL(blob);
}
