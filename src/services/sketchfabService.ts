import JSZip from 'jszip';
import * as THREE from 'three';
import { getCurrentLocalSession } from './localAuthService';

export const SKETCHFAB_ORGANIC_KEYWORDS = [
  'opabinia',
  'jellyfish',
  'trilobite',
  'cell',
  'microorganism',
  'crustacean',
] as const;

export interface SketchfabSearchCandidate {
  uid: string;
  name: string;
  faceCount: number;
  vertexCount: number;
  author: string;
  license: string;
  gltfSizeBytes: number | null;
}

export interface ExtractedGltfArchive {
  rootObjectUrl: string;
  rootFileName: string;
  isBinaryGlb: boolean;
  fileCount: number;
  resolveAssetUrl: (requestedUrl: string) => string;
  createLoadingManager: () => THREE.LoadingManager;
  cleanup: () => void;
}

export interface LoadedSketchfabEvolutionModel {
  uid: string;
  name: string;
  author: string;
  faceCount: number;
  keyword: string;
  mutationSeed: number;
  archive: ExtractedGltfArchive;
}

function getMimeTypeForEntry(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.bin')) return 'application/octet-stream';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.ktx2')) return 'image/ktx2';
  return 'application/octet-stream';
}

function normalizeZipPath(rawPath: string): string {
  const cleaned = rawPath
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
  const parts = cleaned.split('/').filter(Boolean);
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

export function pickSketchfabKeyword(hint?: string, rng: () => number = Math.random): string {
  const h = (hint || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (h.includes('opabinia') || h.includes('anomalocaris') || h.includes('cambric')) {
    return 'opabinia';
  }
  if (h.includes('medusa') || h.includes('jelly') || h.includes('cnidar') || h.includes('abyss')) {
    return 'jellyfish';
  }
  if (h.includes('trilobit') || h.includes('fos') || h.includes('arthropod') || h.includes('carapace')) {
    return 'trilobite';
  }
  if (h.includes('celul') || h.includes('cell') || h.includes('germinal') || h.includes('amoeb')) {
    return 'cell';
  }
  if (h.includes('micro') || h.includes('bacteria') || h.includes('radiolar') || h.includes('tardig')) {
    return 'microorganism';
  }
  if (h.includes('crustac') || h.includes('cangrej') || h.includes('crab') || h.includes('shrimp') || h.includes('nautil')) {
    return 'crustacean';
  }

  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * SKETCHFAB_ORGANIC_KEYWORDS.length);
  return SKETCHFAB_ORGANIC_KEYWORDS[idx];
}

export async function extractGltfArchiveFromZip(
  zipBytes: ArrayBuffer | Uint8Array
): Promise<ExtractedGltfArchive> {
  const zip = await JSZip.loadAsync(zipBytes);
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);

  if (entries.length === 0) {
    throw new Error('El archivo ZIP de Sketchfab está vacío.');
  }

  // Pick root .gltf or .glb file (prefer scene.gltf / shallowest path)
  const modelEntries = entries
    .filter((entry) => {
      const lower = entry.name.toLowerCase();
      return lower.endsWith('.gltf') || lower.endsWith('.glb');
    })
    .sort((a, b) => {
      const aName = a.name.toLowerCase();
      const bName = b.name.toLowerCase();
      const aScore = (aName.endsWith('scene.gltf') ? -100 : aName.endsWith('.gltf') ? -10 : 0) + a.name.split('/').length;
      const bScore = (bName.endsWith('scene.gltf') ? -100 : bName.endsWith('.gltf') ? -10 : 0) + b.name.split('/').length;
      return aScore - bScore;
    });

  const rootEntry = modelEntries[0];
  if (!rootEntry) {
    throw new Error('El paquete descargado no contiene ningún modelo .gltf o .glb.');
  }

  const normalizedRootPath = normalizeZipPath(rootEntry.name);
  const rootDir = normalizedRootPath.includes('/')
    ? normalizedRootPath.slice(0, normalizedRootPath.lastIndexOf('/'))
    : '';

  const exactPathToUrl = new Map<string, string>();
  const baseNameToUrl = new Map<string, string>();
  const createdUrls: string[] = [];

  try {
    for (const entry of entries) {
      const data = await entry.async('uint8array');
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      const blob = new Blob([copy], { type: getMimeTypeForEntry(entry.name) });
      const objectUrl = URL.createObjectURL(blob);
      createdUrls.push(objectUrl);

      const normalized = normalizeZipPath(entry.name);
      exactPathToUrl.set(normalized, objectUrl);
      exactPathToUrl.set(normalized.toLowerCase(), objectUrl);

      const base = normalized.split('/').pop() || normalized;
      if (!baseNameToUrl.has(base)) {
        baseNameToUrl.set(base, objectUrl);
        baseNameToUrl.set(base.toLowerCase(), objectUrl);
      }
    }
  } catch (err) {
    for (const url of createdUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    throw err;
  }

  const rootObjectUrl = exactPathToUrl.get(normalizedRootPath);
  if (!rootObjectUrl) {
    for (const url of createdUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    throw new Error('No se pudo asignar URL de memoria al archivo raíz glTF.');
  }

  const resolveAssetUrl = (requestedUrl: string): string => {
    if (!requestedUrl) return requestedUrl;
    if (requestedUrl.startsWith('blob:') || requestedUrl.startsWith('data:')) {
      return requestedUrl;
    }

    let decoded = requestedUrl;
    try {
      decoded = decodeURIComponent(requestedUrl);
    } catch {
      // Keep original string if percent-encoding is malformed
    }

    const withoutQuery = decoded.split('#')[0].split('?')[0];
    const cleanRel = normalizeZipPath(withoutQuery);

    // 1. Direct normalized path match
    const direct = exactPathToUrl.get(cleanRel) || exactPathToUrl.get(cleanRel.toLowerCase());
    if (direct) return direct;

    // 2. Relative to root .gltf directory
    if (rootDir) {
      const joined = normalizeZipPath(`${rootDir}/${cleanRel}`);
      const joinedMatch = exactPathToUrl.get(joined) || exactPathToUrl.get(joined.toLowerCase());
      if (joinedMatch) return joinedMatch;
    }

    // 3. Basename fallback for nested texture folders
    const base = cleanRel.split('/').pop() || cleanRel;
    const baseMatch = baseNameToUrl.get(base) || baseNameToUrl.get(base.toLowerCase());
    if (baseMatch) return baseMatch;

    return requestedUrl;
  };

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    for (const url of createdUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
  };

  const createLoadingManager = () => {
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => resolveAssetUrl(url));
    return manager;
  };

  return {
    rootObjectUrl,
    rootFileName: normalizedRootPath,
    isBinaryGlb: normalizedRootPath.toLowerCase().endsWith('.glb'),
    fileCount: createdUrls.length,
    resolveAssetUrl,
    createLoadingManager,
    cleanup,
  };
}

async function getSessionHeaders(): Promise<HeadersInit | null> {
  const session = await getCurrentLocalSession();
  if (!session) return null;
  return {
    'x-homunculus-uid': session.uid,
    'x-homunculus-username': session.username,
  };
}

export async function fetchRandomSketchfabEvolutionModel(options: {
  keywordHint?: string;
  excludeUids?: string[];
  maxFaces?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<LoadedSketchfabEvolutionModel | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const headers = await getSessionHeaders();
  if (!headers) return null;

  const timeoutMs = options.timeoutMs ?? 12000;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const keyword = pickSketchfabKeyword(options.keywordHint);
    const maxFaces = options.maxFaces ?? 36000;
    const searchParams = new URLSearchParams({
      q: keyword,
      maxFaces: String(maxFaces),
    });

    const searchRes = await fetch(`/api/sketchfab/search?${searchParams.toString()}`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!searchRes.ok) {
      return null;
    }

    const searchPayload = (await searchRes.json()) as {
      keyword?: string;
      models?: SketchfabSearchCandidate[];
    };

    const candidates = Array.isArray(searchPayload.models) ? searchPayload.models : [];
    if (candidates.length === 0) {
      return null;
    }

    const excludeSet = new Set(options.excludeUids || []);
    const filtered = candidates.filter((c) => !excludeSet.has(c.uid));
    const pool = filtered.length > 0 ? filtered : candidates;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (!picked) return null;

    const downloadRes = await fetch(`/api/sketchfab/model/${encodeURIComponent(picked.uid)}/download`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!downloadRes.ok) {
      return null;
    }

    const zipBuffer = await downloadRes.arrayBuffer();
    if (controller.signal.aborted || zipBuffer.byteLength < 64) {
      return null;
    }

    const archive = await extractGltfArchiveFromZip(zipBuffer);
    if (controller.signal.aborted) {
      archive.cleanup();
      return null;
    }

    return {
      uid: picked.uid,
      name: picked.name,
      author: picked.author,
      faceCount: picked.faceCount,
      keyword: searchPayload.keyword || keyword,
      mutationSeed: Math.floor(Math.random() * 100000),
      archive,
    };
  } catch {
    // Offline fallback: never throw or block rendering if Sketchfab times out or fails
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}
