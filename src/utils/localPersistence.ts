import type { LocalUserWorkspace } from '../types/homunculus';

export const HOMUNCULUS_IDB_NAME = 'homunculo_local_db';
export const HOMUNCULUS_IDB_VERSION = 1;
export const IDB_STORE_ACCOUNTS = 'accounts';
export const IDB_STORE_WORKSPACES = 'workspaces';

const LOCAL_STORAGE_WORKSPACE_PREFIX = 'homunculo_workspace_v2_';

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function openHomunculusIdb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(HOMUNCULUS_IDB_NAME, HOMUNCULUS_IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_ACCOUNTS)) {
          const accStore = db.createObjectStore(IDB_STORE_ACCOUNTS, { keyPath: 'uid' });
          accStore.createIndex('by_username', 'username', { unique: true });
        }
        if (!db.objectStoreNames.contains(IDB_STORE_WORKSPACES)) {
          db.createObjectStore(IDB_STORE_WORKSPACES, { keyPath: 'uid' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGetRecord<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openHomunculusIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function idbGetAllRecords<T>(storeName: string): Promise<T[]> {
  const db = await openHomunculusIdb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function idbPutRecord<T>(storeName: string, value: T): Promise<boolean> {
  const db = await openHomunculusIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(value);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function idbDeleteRecord(storeName: string, key: string): Promise<boolean> {
  const db = await openHomunculusIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export function saveLocalWorkspaceMirror(uid: string, workspace: LocalUserWorkspace): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(`${LOCAL_STORAGE_WORKSPACE_PREFIX}${uid}`, JSON.stringify(workspace));
  } catch {
    // Storage quota exceeded: try saving trimmed copy without bulky log tails
    try {
      const compact: LocalUserWorkspace = {
        ...workspace,
        messages: workspace.messages.slice(-40),
        accessLogs: workspace.accessLogs.slice(0, 20),
        notifications: workspace.notifications.slice(0, 20),
      };
      localStorage.setItem(`${LOCAL_STORAGE_WORKSPACE_PREFIX}${uid}`, JSON.stringify(compact));
    } catch {
      // Non-fatal fallback
    }
  }
}

export function loadLocalWorkspaceMirror(uid: string): LocalUserWorkspace | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_WORKSPACE_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as LocalUserWorkspace;
  } catch {
    return null;
  }
}

export function removeLocalWorkspaceMirror(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.removeItem(`${LOCAL_STORAGE_WORKSPACE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}
