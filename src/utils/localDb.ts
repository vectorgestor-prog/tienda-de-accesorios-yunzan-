const DB_NAME = 'yunzan_store_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'collections';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openStoreDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openStoreDb();
  if (!db) return undefined;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

export async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openStoreDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function safeReadLocalStorage<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function mergeArrayById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  for (const item of primary) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Hidrata colecciones con ID desde IndexedDB + migración no destructiva desde localStorage
 * (conservando siempre tanto productos/registros anteriores como nuevos, sin sobrescribir ni borrar).
 */
export async function hydrateLocalArray<T extends { id: string }>(
  primaryKey: string,
  legacyKeys: string[],
  seedFallback: T[]
): Promise<T[]> {
  const idbData = await idbGet<T[]>(primaryKey);
  const lsPrimary = safeReadLocalStorage<T[]>(primaryKey);

  let legacyMerged: T[] = [];
  for (const legacyKey of legacyKeys) {
    const legacyArr = safeReadLocalStorage<T[]>(legacyKey);
    if (Array.isArray(legacyArr)) {
      legacyMerged = mergeArrayById(legacyArr, legacyMerged);
    }
  }

  let merged: T[] | undefined;

  if (Array.isArray(idbData)) {
    merged = idbData;
    if (Array.isArray(lsPrimary)) {
      merged = mergeArrayById(merged, lsPrimary);
    }
    if (legacyMerged.length > 0) {
      merged = mergeArrayById(merged, legacyMerged);
    }
  } else if (Array.isArray(lsPrimary)) {
    merged = mergeArrayById(lsPrimary, legacyMerged);
  } else if (legacyMerged.length > 0) {
    merged = legacyMerged;
  }

  if (merged !== undefined) {
    const savedToIdb = await idbSet(primaryKey, merged);
    if (savedToIdb) {
      try {
        localStorage.removeItem(primaryKey);
        for (const legacyKey of legacyKeys) {
          localStorage.removeItem(legacyKey);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
    return merged;
  }

  await idbSet(primaryKey, seedFallback);
  return seedFallback;
}

export async function hydrateLocalObject<T>(
  primaryKey: string,
  legacyKeys: string[],
  fallback: T
): Promise<T> {
  const idbData = await idbGet<T>(primaryKey);
  if (idbData !== undefined && idbData !== null) {
    return idbData;
  }

  const lsPrimary = safeReadLocalStorage<T>(primaryKey);
  if (lsPrimary !== undefined && lsPrimary !== null) {
    await idbSet(primaryKey, lsPrimary);
    return lsPrimary;
  }

  for (const legacyKey of legacyKeys) {
    const legacyObj = safeReadLocalStorage<T>(legacyKey);
    if (legacyObj !== undefined && legacyObj !== null) {
      await idbSet(primaryKey, legacyObj);
      return legacyObj;
    }
  }

  await idbSet(primaryKey, fallback);
  return fallback;
}

export async function persistLocalCollection<T>(key: string, value: T): Promise<void> {
  const ok = await idbSet(key, value);
  if (!ok) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota errors if IndexedDB and localStorage are both unavailable
    }
  }
}
