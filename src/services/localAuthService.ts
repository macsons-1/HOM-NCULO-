import type { LocalAuthSession, LocalUserAccount } from '../types/homunculus';
import {
  IDB_STORE_ACCOUNTS,
  idbDeleteRecord,
  idbGetAllRecords,
  idbGetRecord,
  idbPutRecord,
} from '../utils/localPersistence';

const ACCOUNTS_MIRROR_KEY = 'homunculo_local_accounts_v2';
const ACTIVE_SESSION_KEY = 'homunculo_active_session_v2';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(lengthBytes = 16): string {
  const bytes = new Uint8Array(lengthBytes);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function fallbackSha256(message: string): string {
  // Compact pure-JS SHA-256 fallback only when crypto.subtle is unavailable
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export async function hashPasswordWithSalt(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }
  return fallbackSha256(input);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '');
}

function readMirrorAccounts(): LocalUserAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_MIRROR_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalUserAccount[]) : [];
  } catch {
    return [];
  }
}

function writeMirrorAccounts(accounts: LocalUserAccount[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCOUNTS_MIRROR_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota issue
  }
}

async function loadAllAccounts(): Promise<LocalUserAccount[]> {
  const idbAccounts = await idbGetAllRecords<LocalUserAccount>(IDB_STORE_ACCOUNTS);
  const mirrorAccounts = readMirrorAccounts();
  const byUid = new Map<string, LocalUserAccount>();
  for (const acc of mirrorAccounts) {
    if (acc?.uid) byUid.set(acc.uid, acc);
  }
  for (const acc of idbAccounts) {
    if (acc?.uid) byUid.set(acc.uid, acc);
  }
  return Array.from(byUid.values());
}

async function saveAccountRecord(account: LocalUserAccount): Promise<void> {
  await idbPutRecord(IDB_STORE_ACCOUNTS, account);
  const existing = readMirrorAccounts().filter((a) => a.uid !== account.uid);
  existing.push(account);
  writeMirrorAccounts(existing);
}

function saveActiveSession(session: LocalAuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
    } else {
      localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export async function getCurrentLocalSession(): Promise<LocalAuthSession | null> {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAuthSession>;
    if (!parsed.uid || !parsed.username) return null;
    const idbMatch = await idbGetRecord<LocalUserAccount>(IDB_STORE_ACCOUNTS, parsed.uid);
    const mirrorMatch = readMirrorAccounts().find((a) => a.uid === parsed.uid);
    const account = idbMatch || mirrorMatch;
    if (!account) {
      saveActiveSession(null);
      return null;
    }
    return {
      uid: account.uid,
      username: account.username,
      displayName: account.displayName,
      loggedInAt: parsed.loggedInAt || account.lastLoginAt,
    };
  } catch {
    return null;
  }
}

export async function listLocalAccountUsernames(): Promise<string[]> {
  const all = await loadAllAccounts();
  return all.map((a) => a.username);
}

export async function registerLocalUser(params: {
  username: string;
  displayName?: string;
  password: string;
}): Promise<LocalAuthSession> {
  const cleanUsername = normalizeUsername(params.username);
  if (cleanUsername.length < 3 || cleanUsername.length > 32) {
    throw new Error('El nombre de usuario debe tener entre 3 y 32 caracteres válidos (letras, números, ".", "_" o "-").');
  }
  if (!params.password || params.password.length < 4) {
    throw new Error('La contraseña local debe tener al menos 4 caracteres.');
  }

  const accounts = await loadAllAccounts();
  if (accounts.some((a) => a.username === cleanUsername)) {
    throw new Error(`El usuario "${cleanUsername}" ya existe en este dispositivo. Inicia sesión o elige otro nombre.`);
  }

  const nowIso = new Date().toISOString();
  const uid = `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const salt = generateSaltHex(16);
  const passwordHash = await hashPasswordWithSalt(params.password, salt);
  const displayName =
    (params.displayName || cleanUsername).trim().slice(0, 60) || cleanUsername;

  const account: LocalUserAccount = {
    uid,
    username: cleanUsername,
    displayName,
    passwordHash,
    salt,
    createdAt: nowIso,
    lastLoginAt: nowIso,
  };

  await saveAccountRecord(account);

  const session: LocalAuthSession = {
    uid,
    username: cleanUsername,
    displayName,
    loggedInAt: nowIso,
  };
  saveActiveSession(session);
  return session;
}

export async function loginLocalUser(params: {
  username: string;
  password: string;
}): Promise<LocalAuthSession> {
  const cleanUsername = normalizeUsername(params.username);
  if (!cleanUsername || !params.password) {
    throw new Error('Ingresa tu usuario y contraseña local.');
  }

  const accounts = await loadAllAccounts();
  const account = accounts.find((a) => a.username === cleanUsername);
  if (!account) {
    throw new Error(`No existe ninguna cuenta local con el usuario "${cleanUsername}" en este dispositivo.`);
  }

  const candidateHash = await hashPasswordWithSalt(params.password, account.salt);
  if (!constantTimeEqual(candidateHash, account.passwordHash)) {
    throw new Error('Contraseña incorrecta para este usuario.');
  }

  const nowIso = new Date().toISOString();
  const updated: LocalUserAccount = {
    ...account,
    lastLoginAt: nowIso,
  };
  await saveAccountRecord(updated);

  const session: LocalAuthSession = {
    uid: updated.uid,
    username: updated.username,
    displayName: updated.displayName,
    loggedInAt: nowIso,
  };
  saveActiveSession(session);
  return session;
}

export function logoutLocalUser(): void {
  saveActiveSession(null);
}

export async function deleteLocalAccount(uid: string): Promise<void> {
  await idbDeleteRecord(IDB_STORE_ACCOUNTS, uid);
  const remaining = readMirrorAccounts().filter((a) => a.uid !== uid);
  writeMirrorAccounts(remaining);
  const active = await getCurrentLocalSession();
  if (active?.uid === uid) {
    saveActiveSession(null);
  }
}
