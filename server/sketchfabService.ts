import { URL } from 'node:url';
import {
  isAllowedAnimalOrCreatureSketchfabModel,
  isHumanOrNonCreatureText,
} from '../src/utils/creatureDownloadFilter.ts';

export const SKETCHFAB_DEFAULT_KEYWORDS = [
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

export class SketchfabBlockedModelError extends Error {
  constructor(message = 'Solo se permiten descargas 3D de animales y criaturas; los modelos humanos están bloqueados.') {
    super(message);
    this.name = 'SketchfabBlockedModelError';
  }
}

const SKETCHFAB_API_BASE = 'https://api.sketchfab.com/v3';
const MAX_ALLOWED_ARCHIVE_BYTES = 32 * 1024 * 1024; // 32 MB cap for mobile GPU/memory safety
const SEARCH_TIMEOUT_MS = 7000;
const DOWNLOAD_INFO_TIMEOUT_MS = 7000;
const ARCHIVE_FETCH_TIMEOUT_MS = 14000;

export interface SketchfabModelCandidate {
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

const ALLOWED_ARCHIVE_HOST_SUFFIXES = [
  '.sketchfab.com',
  'sketchfab.com',
  '.amazonaws.com',
  '.cloudfront.net',
  '.googleapis.com',
  '.sketchfab-prod-media.s3.amazonaws.com',
];

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  // Block raw IPv4 private / link-local / loopback ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return true; // Reject raw IP literals for archive downloads altogether
  }

  if (lower.includes(':')) {
    return true; // Reject IPv6 literals
  }
  return false;
}

export function isValidSketchfabUid(uid: unknown): uid is string {
  return typeof uid === 'string' && /^[a-zA-Z0-9]{16,48}$/.test(uid.trim());
}

export function sanitizeSketchfabKeyword(raw: unknown): string {
  if (typeof raw !== 'string') {
    return SKETCHFAB_DEFAULT_KEYWORDS[0];
  }
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 48)
    .trim();
  if (!cleaned || isHumanOrNonCreatureText(cleaned)) {
    return SKETCHFAB_DEFAULT_KEYWORDS[0];
  }
  return cleaned;
}

export function isAllowedSketchfabArchiveUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || isPrivateOrLoopbackHost(host)) return false;
    return ALLOWED_ARCHIVE_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix
    );
  } catch {
    return false;
  }
}

export function getConfiguredSketchfabToken(): string | null {
  const token = (process.env.SKETCHFAB_API_TOKEN || '').trim();
  return token.length >= 12 ? token : null;
}

interface RawSketchfabResult {
  uid?: unknown;
  name?: unknown;
  description?: unknown;
  faceCount?: unknown;
  vertexCount?: unknown;
  categories?: Array<{ name?: unknown; slug?: unknown }> | unknown;
  tags?: Array<{ name?: unknown; slug?: unknown }> | unknown;
  user?: { displayName?: unknown; username?: unknown } | null;
  license?: { label?: unknown; slug?: unknown } | null;
  archives?: {
    gltf?: { size?: unknown } | null;
  } | null;
}

function extractSlugOrNameList(items: unknown, limit = 10): string[] {
  if (!Array.isArray(items)) return [];
  const out: string[] = [];
  for (const item of items) {
    if (typeof item === 'string') {
      out.push(item.slice(0, 40));
    } else if (item && typeof item === 'object') {
      const obj = item as { slug?: unknown; name?: unknown };
      if (typeof obj.slug === 'string') out.push(obj.slug.slice(0, 40));
      else if (typeof obj.name === 'string') out.push(obj.name.slice(0, 40));
    }
    if (out.length >= limit) break;
  }
  return out;
}

export async function searchSketchfabModels(options: {
  keyword?: string;
  maxFaces?: number;
  count?: number;
}): Promise<{ keyword: string; models: SketchfabModelCandidate[] }> {
  if (typeof options.keyword === 'string' && isHumanOrNonCreatureText(options.keyword)) {
    return { keyword: 'blocked_human_query', models: [] };
  }

  const keyword = sanitizeSketchfabKeyword(options.keyword);
  const maxFaces = Math.min(80000, Math.max(2500, Number(options.maxFaces || 42000)));
  const count = Math.min(24, Math.max(4, Number(options.count || 18)));

  const params = new URLSearchParams({
    type: 'models',
    downloadable: 'true',
    q: keyword,
    max_face_count: String(maxFaces),
    sort_by: '-likeCount',
    count: String(count),
  });

  const token = getConfiguredSketchfabToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (token) {
    headers.Authorization = `Token ${token}`;
  }

  const res = await fetch(`${SKETCHFAB_API_BASE}/search?${params.toString()}`, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`Sketchfab search responded with status ${res.status}`);
  }

  const payload = (await res.json()) as { results?: RawSketchfabResult[] };
  const rawResults = Array.isArray(payload.results) ? payload.results : [];

  const models: SketchfabModelCandidate[] = [];
  for (const item of rawResults) {
    if (!isValidSketchfabUid(item.uid)) continue;
    if (
      !isAllowedAnimalOrCreatureSketchfabModel({
        name: item.name,
        description: item.description,
        tags: item.tags,
        categories: item.categories,
        queryKeyword: keyword,
      })
    ) {
      continue;
    }

    const faceCount = Number(item.faceCount || 0);
    const vertexCount = Number(item.vertexCount || 0);
    const gltfSizeRaw = item.archives?.gltf?.size;
    const gltfSizeBytes = typeof gltfSizeRaw === 'number' && Number.isFinite(gltfSizeRaw) ? gltfSizeRaw : null;

    if (faceCount > maxFaces) continue;
    if (gltfSizeBytes !== null && gltfSizeBytes > MAX_ALLOWED_ARCHIVE_BYTES) continue;

    models.push({
      uid: item.uid.trim(),
      name: typeof item.name === 'string' ? item.name.slice(0, 96) : 'Organismo 3D',
      faceCount: Number.isFinite(faceCount) ? faceCount : 0,
      vertexCount: Number.isFinite(vertexCount) ? vertexCount : 0,
      author:
        typeof item.user?.displayName === 'string'
          ? item.user.displayName.slice(0, 64)
          : typeof item.user?.username === 'string'
            ? item.user.username.slice(0, 64)
            : 'Sketchfab',
      license:
        typeof item.license?.label === 'string'
          ? item.license.label.slice(0, 64)
          : typeof item.license?.slug === 'string'
            ? item.license.slug.slice(0, 40)
            : 'CC',
      gltfSizeBytes,
      categories: extractSlugOrNameList(item.categories, 6),
      tags: extractSlugOrNameList(item.tags, 10),
    });
  }

  return { keyword, models };
}

async function readStreamWithLimit(res: Response, maxBytes: number): Promise<Buffer> {
  const contentLength = Number(res.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    throw new Error('El archivo 3D supera el límite seguro de memoria móvil.');
  }
  if (!res.body) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new Error('El archivo 3D supera el límite seguro de memoria móvil.');
    }
    return Buffer.from(ab);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error('El archivo 3D supera el límite seguro de memoria móvil.');
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks, total);
}

export async function fetchSketchfabGltfZipBuffer(uid: string): Promise<{
  buffer: Buffer;
  sizeBytes: number;
}> {
  if (!isValidSketchfabUid(uid)) {
    throw new Error('Identificador de modelo Sketchfab inválido.');
  }

  const token = getConfiguredSketchfabToken();
  if (!token) {
    throw new Error('SKETCHFAB_API_TOKEN no está configurado en el servidor.');
  }

  // Enforce animal & creature rule on model metadata before downloading archive
  const metaRes = await fetch(`${SKETCHFAB_API_BASE}/models/${uid.trim()}`, {
    method: 'GET',
    headers: {
      Authorization: `Token ${token}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(DOWNLOAD_INFO_TIMEOUT_MS),
  });
  if (!metaRes.ok) {
    throw new Error(`No se pudo verificar el modelo Sketchfab (${metaRes.status}).`);
  }
  const meta = (await metaRes.json()) as RawSketchfabResult;
  if (
    !isAllowedAnimalOrCreatureSketchfabModel({
      name: meta.name,
      description: meta.description,
      tags: meta.tags,
      categories: meta.categories,
    })
  ) {
    throw new SketchfabBlockedModelError();
  }

  const infoRes = await fetch(`${SKETCHFAB_API_BASE}/models/${uid.trim()}/download`, {
    method: 'GET',
    headers: {
      Authorization: `Token ${token}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(DOWNLOAD_INFO_TIMEOUT_MS),
  });

  if (!infoRes.ok) {
    throw new Error(`Sketchfab download endpoint responded with status ${infoRes.status}`);
  }

  const downloadData = (await infoRes.json()) as {
    gltf?: { url?: unknown; size?: unknown };
  };

  const rawArchiveUrl = typeof downloadData.gltf?.url === 'string' ? downloadData.gltf.url : '';
  if (!rawArchiveUrl || !isAllowedSketchfabArchiveUrl(rawArchiveUrl)) {
    throw new Error('URL temporal de paquete glTF no válida o no permitida.');
  }

  const declaredSize = Number(downloadData.gltf?.size || 0);
  if (declaredSize > MAX_ALLOWED_ARCHIVE_BYTES) {
    throw new Error('Paquete glTF demasiado pesado para GPU móvil.');
  }

  let currentUrl = rawArchiveUrl;
  let archiveRes: Response | null = null;
  for (let hop = 0; hop < 3; hop++) {
    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(ARCHIVE_FETCH_TIMEOUT_MS),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || !isAllowedSketchfabArchiveUrl(location)) {
        throw new Error('Redirección de paquete glTF rechazada por seguridad.');
      }
      currentUrl = location;
      continue;
    }

    archiveRes = res;
    break;
  }

  if (!archiveRes || !archiveRes.ok) {
    throw new Error(`Error descargando archivo ZIP de Sketchfab (${archiveRes?.status ?? 'network'})`);
  }

  const buffer = await readStreamWithLimit(archiveRes, MAX_ALLOWED_ARCHIVE_BYTES);
  return { buffer, sizeBytes: buffer.byteLength };
}
