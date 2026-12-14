import { isAllowedAnimalOrCreatureSketchfabModel } from '../utils/creatureDownloadFilter';

export interface CachedSketchfabZipRecord {
  uid: string;
  name: string;
  author: string;
  faceCount: number;
  keyword: string;
  speciesHints: string[];
  zipBytes: ArrayBuffer;
  sizeBytes: number;
  cachedAt: number;
  lastUsedAt: number;
}

const DB_NAME = 'homunculus_sketchfab_cache_v1';
const DB_VERSION = 1;
const STORE_MODELS = 'models';
const LAST_ACTIVE_UID_KEY = 'homunculus_last_sketchfab_uid_v1';

const MAX_CACHED_MODELS = 24;
const MAX_CACHE_BYTES = 120 * 1024 * 1024; // 120 MB cap for mobile IndexedDB safety

function normalizeHint(raw?: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openSketchfabCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_MODELS)) {
          const store = db.createObjectStore(STORE_MODELS, { keyPath: 'uid' });
          store.createIndex('by_keyword', 'keyword', { unique: false });
          store.createIndex('by_lastUsedAt', 'lastUsedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function getAllCachedRecordsFromDb(db: IDBDatabase): Promise<CachedSketchfabZipRecord[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_MODELS, 'readonly');
      const store = tx.objectStore(STORE_MODELS);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function putCachedRecordToDb(db: IDBDatabase, record: CachedSketchfabZipRecord): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_MODELS, 'readwrite');
      const store = tx.objectStore(STORE_MODELS);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function deleteCachedRecordFromDb(db: IDBDatabase, uid: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_MODELS, 'readwrite');
      tx.objectStore(STORE_MODELS).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function selectCachedCandidate(
  records: CachedSketchfabZipRecord[],
  options: {
    uid?: string;
    keyword?: string;
    speciesHint?: string;
    excludeUids?: string[];
  }
): CachedSketchfabZipRecord | null {
  const allowedRecords = records.filter((r) =>
    isAllowedAnimalOrCreatureSketchfabModel({
      name: r.name,
      queryKeyword: r.keyword,
    })
  );
  if (allowedRecords.length === 0) return null;

  if (options.uid) {
    const exactUid = allowedRecords.find((r) => r.uid === options.uid);
    if (exactUid) return exactUid;
  }

  const excludeSet = new Set(options.excludeUids || []);
  const normHint = normalizeHint(options.speciesHint);
  const normKw = normalizeHint(options.keyword);

  let matches = allowedRecords.filter((r) => {
    const hintMatch =
      normHint.length > 0 &&
      Array.isArray(r.speciesHints) &&
      r.speciesHints.some((h) => normalizeHint(h) === normHint);
    const kwMatch = normKw.length > 0 && normalizeHint(r.keyword) === normKw;
    return hintMatch || kwMatch;
  });

  if (matches.length === 0) return null;

  const nonExcluded = matches.filter((r) => !excludeSet.has(r.uid));
  if (nonExcluded.length > 0) {
    matches = nonExcluded;
  }

  // Prefer species-hint match first, then least recently used so repeated species cycle naturally
  matches.sort((a, b) => {
    const aExact = normHint && a.speciesHints?.some((h) => normalizeHint(h) === normHint) ? 1 : 0;
    const bExact = normHint && b.speciesHints?.some((h) => normalizeHint(h) === normHint) ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return a.lastUsedAt - b.lastUsedAt;
  });

  return matches[0] ?? null;
}

export function computeEvictionUidsForCache(
  records: CachedSketchfabZipRecord[],
  incomingSizeBytes: number,
  maxModels = MAX_CACHED_MODELS,
  maxBytes = MAX_CACHE_BYTES
): string[] {
  const sortedOldestFirst = [...records].sort((a, b) => a.lastUsedAt - b.lastUsedAt);
  let totalCount = sortedOldestFirst.length;
  let totalBytes = sortedOldestFirst.reduce((sum, r) => sum + (r.sizeBytes || 0), 0);

  const toEvict: string[] = [];
  for (const rec of sortedOldestFirst) {
    if (totalCount < maxModels && totalBytes + incomingSizeBytes <= maxBytes) {
      break;
    }
    toEvict.push(rec.uid);
    totalCount -= 1;
    totalBytes -= rec.sizeBytes || 0;
  }
  return toEvict;
}

export function rememberLastActiveSketchfabUid(uid: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_ACTIVE_UID_KEY, uid);
    }
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function getLastActiveSketchfabUid(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(LAST_ACTIVE_UID_KEY);
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function saveSketchfabZipToCache(entry: {
  uid: string;
  name: string;
  author: string;
  faceCount: number;
  keyword: string;
  speciesHint?: string;
  zipBytes: ArrayBuffer;
}): Promise<void> {
  if (
    !isAllowedAnimalOrCreatureSketchfabModel({
      name: entry.name,
      queryKeyword: entry.keyword,
    })
  ) {
    return;
  }

  const db = await openSketchfabCacheDb();
  if (!db) return;

  const now = Date.now();
  const normalizedHint = normalizeHint(entry.speciesHint);
  const existing = await getAllCachedRecordsFromDb(db);
  const existingSameUid = existing.find((r) => r.uid === entry.uid);

  const mergedHints = Array.from(
    new Set([
      ...(existingSameUid?.speciesHints || []),
      ...(normalizedHint ? [normalizedHint] : []),
    ])
  ).slice(0, 12);

  // Clone buffer so external callers detaching/transferring won't corrupt stored record
  const clonedBytes = entry.zipBytes.slice(0);
  const sizeBytes = clonedBytes.byteLength;

  const others = existing.filter((r) => r.uid !== entry.uid);
  const evictUids = computeEvictionUidsForCache(others, sizeBytes);
  for (const uid of evictUids) {
    await deleteCachedRecordFromDb(db, uid);
  }

  const record: CachedSketchfabZipRecord = {
    uid: entry.uid,
    name: entry.name,
    author: entry.author,
    faceCount: entry.faceCount,
    keyword: normalizeHint(entry.keyword) || 'opabinia',
    speciesHints: mergedHints,
    zipBytes: clonedBytes,
    sizeBytes,
    cachedAt: existingSameUid?.cachedAt ?? now,
    lastUsedAt: now,
  };

  await putCachedRecordToDb(db, record);
  rememberLastActiveSketchfabUid(entry.uid);
}

export async function findCachedSketchfabZip(options: {
  uid?: string;
  keyword?: string;
  speciesHint?: string;
  excludeUids?: string[];
}): Promise<CachedSketchfabZipRecord | null> {
  const db = await openSketchfabCacheDb();
  if (!db) return null;

  const records = await getAllCachedRecordsFromDb(db);
  const match = selectCachedCandidate(records, options);
  if (!match) return null;

  const updated: CachedSketchfabZipRecord = {
    ...match,
    lastUsedAt: Date.now(),
  };
  void putCachedRecordToDb(db, updated);
  rememberLastActiveSketchfabUid(match.uid);
  return updated;
}

export async function findCachedSketchfabForReopen(
  speciesHint?: string,
  fallbackKeyword?: string
): Promise<CachedSketchfabZipRecord | null> {
  const db = await openSketchfabCacheDb();
  if (!db) return null;

  const allRecords = await getAllCachedRecordsFromDb(db);
  const records = allRecords.filter((r) =>
    isAllowedAnimalOrCreatureSketchfabModel({
      name: r.name,
      queryKeyword: r.keyword,
    })
  );
  if (records.length === 0) return null;

  const lastUid = getLastActiveSketchfabUid();
  if (lastUid) {
    const exactLast = records.find((r) => r.uid === lastUid);
    if (exactLast) {
      const updated = { ...exactLast, lastUsedAt: Date.now() };
      void putCachedRecordToDb(db, updated);
      return updated;
    }
  }

  const bySpecies = selectCachedCandidate(records, {
    speciesHint,
    keyword: fallbackKeyword,
  });
  if (bySpecies) {
    const updated = { ...bySpecies, lastUsedAt: Date.now() };
    void putCachedRecordToDb(db, updated);
    rememberLastActiveSketchfabUid(bySpecies.uid);
    return updated;
  }

  // Fallback to most recently used discovered animal/creature organism
  const sortedNewestFirst = [...records].sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  const latest = sortedNewestFirst[0] ?? null;
  if (latest) {
    rememberLastActiveSketchfabUid(latest.uid);
  }
  return latest;
}
