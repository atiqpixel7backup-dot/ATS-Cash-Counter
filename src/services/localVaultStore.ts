import {
  AppPreferences,
  DrawerCounts,
  EncryptedBlob,
  INITIAL_COUNTS,
  TransactionEntry,
} from '../types/cash';
import { decryptJson, encryptJson, generateVaultKeyBase64 } from './cryptoService';

const DB_NAME = 'takavault_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'vault_kv';

const KEY_LOCAL_AES = 'takavault_local_aes_key';
const KEY_ENCRYPTED_STATE = 'takavault_encrypted_state';
const KEY_PREFS = 'takavault_prefs';

export interface StoredVaultPayload {
  counts: DrawerCounts;
  transactions: TransactionEntry[];
  version: number;
  pendingSync: boolean;
  updatedAt: number;
}

const DEFAULT_PREFS: AppPreferences = {
  language: 'bn',
  theme: 'dark',
  soundEnabled: true,
  hapticsEnabled: true,
};

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, val: T): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage quota errors
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOrCreateLocalAesKey(): Promise<string> {
  const existing = await idbGet<string>(KEY_LOCAL_AES);
  if (existing && typeof existing === 'string' && existing.length >= 16) {
    return existing;
  }
  const fresh = await generateVaultKeyBase64();
  await idbSet(KEY_LOCAL_AES, fresh);
  return fresh;
}

export async function setLocalAesKey(keyBase64: string): Promise<void> {
  await idbSet(KEY_LOCAL_AES, keyBase64);
}

export async function saveLocalEncryptedVault(
  payload: StoredVaultPayload,
  keyBase64: string
): Promise<void> {
  const blob = await encryptJson(payload, keyBase64);
  await idbSet(KEY_ENCRYPTED_STATE, blob);
}

export async function loadLocalEncryptedVault(
  keyBase64: string
): Promise<StoredVaultPayload> {
  const blob = await idbGet<EncryptedBlob>(KEY_ENCRYPTED_STATE);
  if (!blob || !blob.ciphertext || !blob.iv) {
    return {
      counts: { ...INITIAL_COUNTS },
      transactions: [],
      version: 1,
      pendingSync: false,
      updatedAt: Date.now(),
    };
  }
  try {
    const decoded = await decryptJson<StoredVaultPayload>(
      blob.ciphertext,
      blob.iv,
      keyBase64
    );
    return {
      counts: { ...INITIAL_COUNTS, ...decoded.counts },
      transactions: Array.isArray(decoded.transactions) ? decoded.transactions : [],
      version: typeof decoded.version === 'number' ? decoded.version : 1,
      pendingSync: Boolean(decoded.pendingSync),
      updatedAt: typeof decoded.updatedAt === 'number' ? decoded.updatedAt : Date.now(),
    };
  } catch {
    return {
      counts: { ...INITIAL_COUNTS },
      transactions: [],
      version: 1,
      pendingSync: false,
      updatedAt: Date.now(),
    };
  }
}

export async function loadPreferences(): Promise<AppPreferences> {
  const stored = await idbGet<Partial<AppPreferences>>(KEY_PREFS);
  return {
    ...DEFAULT_PREFS,
    ...(stored || {}),
  };
}

export async function savePreferences(prefs: AppPreferences): Promise<void> {
  await idbSet(KEY_PREFS, prefs);
}
