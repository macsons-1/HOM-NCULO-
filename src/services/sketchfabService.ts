import JSZip from 'jszip';
import * as THREE from 'three';
import { getCurrentLocalSession } from './localAuthService';
import {
  findCachedSketchfabForReopen,
  findCachedSketchfabZip,
  rememberLastActiveSketchfabUid,
  saveSketchfabZipToCache,
} from './sketchfabCacheService';

import {
  isAllowedAnimalOrCreatureSketchfabModel,
  isHumanOrNonCreatureText,
} from '../utils/creatureDownloadFilter';

export const SKETCHFAB_ORGANIC_KEYWORDS = [
  'opabinia',
  'jellyfish',
  'trilobite',
  'microorganism',
  'crustacean',
  'octopus',
  'shark',
  'dinosaur',
  'creature',
  'animal',
] as const;

export interface SketchfabSearchCandidate {
  uid: string;
  name: string;
  faceCount: number;
  vertexCount: number;
  author: string;
  license: string;
  gltfSizeBytes: number | null;
  categories?: string[];
  tags?: string[];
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
  fromCache?: boolean;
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

  if (!isHumanOrNonCreatureText(h)) {
    if (h.includes('opabinia') || h.includes('anomalocaris') || h.includes('cambric')) {
      return 'opabinia';
    }
    if (h.includes('medusa') || h.includes('jelly') || h.includes('cnidar') || h.includes('abyss')) {
      return 'jellyfish';
    }
    if (h.includes('trilobit') || h.includes('fos') || h.includes('arthropod') || h.includes('carapace')) {
      return 'trilobite';
    }
    if (
      h.includes('celul') ||
      h.includes('germinal') ||
      h.includes('amoeb') ||
      h.includes('micro') ||
      h.includes('bacteria') ||
      h.includes('radiolar') ||
      h.includes('tardig')
    ) {
      return 'microorganism';
    }
    if (h.includes('crustac') || h.includes('cangrej') || h.includes('crab') || h.includes('shrimp') || h.includes('nautil')) {
      return 'crustacean';
    }
    if (h.includes('pulpo') || h.includes('octopus') || h.includes('calamar') || h.includes('squid') || h.includes('kraken')) {
      return 'octopus';
    }
    if (h.includes('tiburon') || h.includes('shark') || h.includes('orca') || h.includes('ballena') || h.includes('whale') || h.includes('delfin')) {
      return 'shark';
    }
    if (h.includes('dino') || h.includes('rex') || h.includes('raptor') || h.includes('saur')) {
      return 'dinosaur';
    }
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
  const createdUrlsSet = new Set<string>();

  try {
    for (const entry of entries) {
      let data = await entry.async('uint8array');

      if (entry === rootEntry && normalizedRootPath.toLowerCase().endsWith('.gltf')) {
        try {
          let gltfText = await entry.async('text');
          const gltfJson = JSON.parse(gltfText) as { images?: Array<{ uri?: string }> };
          const fallbackDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgAB/6X99wAAAABJRU5ErkJggg==';

          const zipPathSet = new Set<string>();
          const zipBaseSet = new Set<string>();
          for (const ent of entries) {
            const norm = normalizeZipPath(ent.name);
            zipPathSet.add(norm.toLowerCase());
            const base = norm.split('/').pop();
            if (base) zipBaseSet.add(base.toLowerCase());
          }

          if (Array.isArray(gltfJson.images)) {
            for (const img of gltfJson.images) {
              if (img && typeof img.uri === 'string' && img.uri.trim().length > 0) {
                const rawUri = img.uri.trim();
                const normUri = normalizeZipPath(rawUri).toLowerCase();
                const joinedUri = rootDir ? normalizeZipPath(`${rootDir}/${rawUri}`).toLowerCase() : normUri;
                const base = (rawUri.split('/').pop() || rawUri).toLowerCase();

                const found = zipPathSet.has(normUri) || zipPathSet.has(joinedUri) || zipBaseSet.has(base);
                if (!found) {
                  gltfText = gltfText.replaceAll(`"${img.uri}"`, `"${fallbackDataUri}"`);
                  gltfText = gltfText.replaceAll(`'${img.uri}'`, `'${fallbackDataUri}'`);
                }
              }
            }
          }

          // Broad regex pass to catch any other image path references in gltf json
          const imageUriRegex = /"([^"]+\.(?:png|jpg|jpeg|webp|ktx2|gif|bmp))"/gi;
          gltfText = gltfText.replace(imageUriRegex, (match, uriPath) => {
            const norm = normalizeZipPath(uriPath).toLowerCase();
            const base = (uriPath.split('/').pop() || uriPath).toLowerCase();
            const found = zipPathSet.has(norm) || zipBaseSet.has(base);
            if (!found) {
              return `"${fallbackDataUri}"`;
            }
            return match;
          });

          data = new TextEncoder().encode(gltfText);
        } catch {}
      }

      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      const blob = new Blob([copy], { type: getMimeTypeForEntry(entry.name) });
      const objectUrl = URL.createObjectURL(blob);
      createdUrls.push(objectUrl);
      createdUrlsSet.add(objectUrl);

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

  const FALLBACK_1X1_PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgAB/6X99wAAAABJRU5ErkJggg==';

  const resolveAssetUrl = (requestedUrl: string): string => {
    if (!requestedUrl) return requestedUrl;
    if (createdUrlsSet.has(requestedUrl) || requestedUrl.startsWith('data:')) {
      return requestedUrl;
    }

    let clean = requestedUrl;
    if (clean.startsWith('blob:')) {
      clean = clean.replace(/^blob:[^/]*\/\/[^/]+\//i, '').replace(/^blob:[^/]+\//i, '');
      clean = clean.replace(/^[0-9a-f-]{32,36}\//i, '');
    } else if (clean.startsWith('http://') || clean.startsWith('https://')) {
      clean = clean.replace(/^https?:\/\/[^/]+\//i, '');
      clean = clean.replace(/^[0-9a-f-]{32,36}\//i, '');
    }

    try {
      clean = decodeURIComponent(clean);
    } catch {
      // Keep original string if percent-encoding is malformed
    }

    const withoutQuery = clean.split('#')[0].split('?')[0];
    const cleanRel = normalizeZipPath(withoutQuery);
    const cleanRelLower = cleanRel.toLowerCase();

    // 1. Direct normalized path match
    const direct = exactPathToUrl.get(cleanRel) || exactPathToUrl.get(cleanRelLower);
    if (direct) return direct;

    // 2. Relative to root .gltf directory
    if (rootDir) {
      const joined = normalizeZipPath(`${rootDir}/${cleanRel}`);
      const joinedMatch = exactPathToUrl.get(joined) || exactPathToUrl.get(joined.toLowerCase());
      if (joinedMatch) return joinedMatch;
    }

    // 3. Suffix / subpath matching (e.g. textures/foo.jpg matching scene/textures/foo.jpg)
    for (const [entryPath, url] of exactPathToUrl.entries()) {
      if (entryPath.endsWith(cleanRelLower) || cleanRelLower.endsWith(entryPath)) {
        return url;
      }
    }

    // 4. Basename fallback for nested texture folders
    const base = cleanRel.split('/').pop() || cleanRel;
    const baseLower = base.toLowerCase();
    const baseMatch = baseNameToUrl.get(base) || baseNameToUrl.get(baseLower);
    if (baseMatch) return baseMatch;

    // 5. If it's an image texture that wasn't found in zip, return 1x1 fallback data URI to prevent loader errors
    const lowerExt = baseLower.split('.').pop() || '';
    if (
      ['png', 'jpg', 'jpeg', 'webp', 'ktx2', 'gif', 'bmp', 'tga', 'dds', 'svg'].includes(lowerExt) ||
      cleanRelLower.includes('texture')
    ) {
      return FALLBACK_1X1_PNG;
    }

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
    const safeLoader = new SafeTextureLoader(manager);
    manager.addHandler(
      /(?:textures\/|\.(png|jpe?g|webp|ktx2|gif|bmp|tga|dds|svg)|^data:image\/)/i,
      safeLoader
    );
    manager.onError = () => {
      // Gracefully prevent missing optional texture errors from halting the application
    };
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

export class SafeTextureLoader extends THREE.Loader {
  load(
    url: string,
    onLoad?: (texture: THREE.Texture) => void,
    onProgress?: (event: ProgressEvent) => void,
    _onError?: (err: unknown) => void
  ): THREE.Texture {
    const texture = new THREE.Texture();
    const fallbackPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/w8AAgAB/6X99wAAAABJRU5ErkJggg==';

    const resolvedUrl = this.manager.resolveURL(url);

    if (typeof Image === 'undefined') {
      if (onLoad) setTimeout(() => onLoad(texture), 0);
      return texture;
    }

    const fallbackImage = new Image();
    fallbackImage.src = fallbackPng;

    const useFallback = () => {
      texture.image = fallbackImage;
      texture.needsUpdate = true;
      if (onLoad) onLoad(texture);
    };

    if (!resolvedUrl || resolvedUrl === fallbackPng) {
      useFallback();
      return texture;
    }

    const image = new Image();
    image.crossOrigin = this.crossOrigin || 'anonymous';

    this.manager.itemStart(resolvedUrl);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      this.manager.itemEnd(resolvedUrl);
    };

    image.onload = () => {
      texture.image = image;
      texture.needsUpdate = true;
      finish();
      if (onLoad) onLoad(texture);
    };

    image.onerror = () => {
      finish();
      useFallback();
    };

    image.src = resolvedUrl;
    return texture;
  }
}

async function getSessionHeaders(): Promise<HeadersInit | null> {
  const session = await getCurrentLocalSession();
  if (!session) return null;
  return {
    'x-homunculus-uid': session.uid,
    'x-homunculus-username': session.username,
  };
}

export async function loadCachedSketchfabOnStartup(
  speciesHint?: string
): Promise<LoadedSketchfabEvolutionModel | null> {
  if (speciesHint && isHumanOrNonCreatureText(speciesHint)) {
    return null;
  }
  try {
    const fallbackKeyword = speciesHint ? pickSketchfabKeyword(speciesHint) : undefined;
    const cached = await findCachedSketchfabForReopen(speciesHint, fallbackKeyword);
    if (!cached || cached.zipBytes.byteLength < 64) {
      return null;
    }
    const archive = await extractGltfArchiveFromZip(cached.zipBytes);
    return {
      uid: cached.uid,
      name: cached.name,
      author: cached.author,
      faceCount: cached.faceCount,
      keyword: cached.keyword,
      mutationSeed: Math.floor(Math.random() * 100000),
      fromCache: true,
      archive,
    };
  } catch {
    return null;
  }
}

export async function fetchRandomSketchfabEvolutionModel(options: {
  keywordHint?: string;
  excludeUids?: string[];
  maxFaces?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<LoadedSketchfabEvolutionModel | null> {
  if (options.keywordHint && isHumanOrNonCreatureText(options.keywordHint)) {
    return null;
  }

  const keyword = pickSketchfabKeyword(options.keywordHint);

  // 1. Instant IndexedDB cache hit when mutating toward an already-discovered species/keyword
  try {
    const cached = await findCachedSketchfabZip({
      keyword,
      speciesHint: options.keywordHint,
      excludeUids: options.excludeUids,
    });
    if (cached && cached.zipBytes.byteLength >= 64) {
      if (options.signal?.aborted) return null;
      const archive = await extractGltfArchiveFromZip(cached.zipBytes);
      if (options.signal?.aborted) {
        archive.cleanup();
        return null;
      }
      return {
        uid: cached.uid,
        name: cached.name,
        author: cached.author,
        faceCount: cached.faceCount,
        keyword: cached.keyword,
        mutationSeed: Math.floor(Math.random() * 100000),
        fromCache: true,
        archive,
      };
    }
  } catch {
    // Proceed to network fetch if cache read fails
  }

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

    const rawCandidates = Array.isArray(searchPayload.models) ? searchPayload.models : [];
    const candidates = rawCandidates.filter((c) =>
      isAllowedAnimalOrCreatureSketchfabModel({
        name: c.name,
        categories: c.categories,
        tags: c.tags,
        queryKeyword: searchPayload.keyword || keyword,
      })
    );
    if (candidates.length === 0) {
      return null;
    }

    const excludeSet = new Set(options.excludeUids || []);
    const filtered = candidates.filter((c) => !excludeSet.has(c.uid));
    const pool = filtered.length > 0 ? filtered : candidates;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (!picked) return null;

    // Double-check cache by exact UID in case the picked model was previously stored under another keyword
    try {
      const uidCached = await findCachedSketchfabZip({ uid: picked.uid });
      if (uidCached && uidCached.zipBytes.byteLength >= 64) {
        const archive = await extractGltfArchiveFromZip(uidCached.zipBytes);
        if (controller.signal.aborted) {
          archive.cleanup();
          return null;
        }
        return {
          uid: uidCached.uid,
          name: uidCached.name,
          author: uidCached.author,
          faceCount: uidCached.faceCount,
          keyword: searchPayload.keyword || keyword,
          mutationSeed: Math.floor(Math.random() * 100000),
          fromCache: true,
          archive,
        };
      }
    } catch {
      // Continue with download
    }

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

    const resolvedKeyword = searchPayload.keyword || keyword;
    // Save raw ZIP into IndexedDB for instant offline/reopen/mutation reuse
    void saveSketchfabZipToCache({
      uid: picked.uid,
      name: picked.name,
      author: picked.author,
      faceCount: picked.faceCount,
      keyword: resolvedKeyword,
      speciesHint: options.keywordHint,
      zipBytes: zipBuffer,
    });
    rememberLastActiveSketchfabUid(picked.uid);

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
      keyword: resolvedKeyword,
      mutationSeed: Math.floor(Math.random() * 100000),
      fromCache: false,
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
