import type { AlbumRecord, PhotoRecord } from '../types';

const DB_NAME = 'lumina-vault-highres-cache';
const BLOB_STORE = 'blobs';
const STATE_STORE = 'guest_state';
const DB_VERSION = 2;

const GUEST_PHOTOS_KEY = 'guest_uploads_v1';
const GUEST_ALBUMS_KEY = 'guest_albums_v1';

// Volatile RAM caches: private photo blobs NEVER touch persistent IndexedDB
const memoryFallback = new Map<string, Blob>();
const privateMemoryCache = new Map<string, Blob>();

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(BLOB_STORE)) {
          db.createObjectStore(BLOB_STORE);
        }
        if (!db.objectStoreNames.contains(STATE_STORE)) {
          db.createObjectStore(STATE_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function makeBlobKey(photoId: string, scopeUid?: string | null): string {
  return scopeUid ? `${scopeUid}:${photoId}` : photoId;
}

export async function cacheHighResBlob(
  photoId: string,
  blob: Blob,
  options?: { isPrivate?: boolean; scopeUid?: string | null }
): Promise<void> {
  const key = makeBlobKey(photoId, options?.scopeUid);

  // Strict privacy: private vault photos stay in volatile RAM only (never written to disk cache)
  if (options?.isPrivate) {
    privateMemoryCache.set(key, blob);
    return;
  }

  memoryFallback.set(key, blob);
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCachedHighResBlob(
  photoId: string,
  options?: { isPrivate?: boolean; scopeUid?: string | null }
): Promise<Blob | null> {
  const key = makeBlobKey(photoId, options?.scopeUid);

  if (options?.isPrivate) {
    return privateMemoryCache.get(key) ?? null;
  }

  const inMemory = memoryFallback.get(key) ?? memoryFallback.get(photoId);
  if (inMemory) return inMemory;

  const db = await openCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const store = tx.objectStore(BLOB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const result = req.result instanceof Blob ? req.result : null;
        if (result) {
          memoryFallback.set(key, result);
          resolve(result);
          return;
        }
        // Fallback check for unscoped guest upload blobs
        if (key !== photoId) {
          const fallbackReq = store.get(photoId);
          fallbackReq.onsuccess = () => {
            const fb = fallbackReq.result instanceof Blob ? fallbackReq.result : null;
            if (fb) memoryFallback.set(key, fb);
            resolve(fb);
          };
          fallbackReq.onerror = () => resolve(null);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteCachedHighResBlob(
  photoId: string,
  scopeUid?: string | null
): Promise<void> {
  const key = makeBlobKey(photoId, scopeUid);
  memoryFallback.delete(key);
  memoryFallback.delete(photoId);
  privateMemoryCache.delete(key);
  privateMemoryCache.delete(photoId);

  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      const store = tx.objectStore(BLOB_STORE);
      store.delete(key);
      if (key !== photoId) {
        store.delete(photoId);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Immediately wipes volatile RAM cache for Private Vault photos when locking or switching tabs */
export function clearPrivateMemoryCache(): void {
  privateMemoryCache.clear();
}

/** Wipes all cached user photo blobs from RAM and IndexedDB on sign-out or account switch */
export async function clearUserSessionCaches(): Promise<void> {
  memoryFallback.clear();
  privateMemoryCache.clear();
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveGuestUploadsState(
  photos: PhotoRecord[],
  albums: AlbumRecord[]
): Promise<void> {
  const customPhotos = photos.filter((p) => !p.isSample);
  const customAlbums = albums.filter((a) => a.ownerUid !== 'showcase' || !a.id.startsWith('sample_'));
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STATE_STORE, 'readwrite');
      tx.objectStore(STATE_STORE).put(customPhotos, GUEST_PHOTOS_KEY);
      tx.objectStore(STATE_STORE).put(customAlbums, GUEST_ALBUMS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadGuestUploadsState(): Promise<{
  photos: PhotoRecord[];
  albums: AlbumRecord[];
}> {
  const db = await openCacheDb();
  if (!db) return { photos: [], albums: [] };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STATE_STORE, 'readonly');
      const store = tx.objectStore(STATE_STORE);
      const photosReq = store.get(GUEST_PHOTOS_KEY);
      const albumsReq = store.get(GUEST_ALBUMS_KEY);
      tx.oncomplete = () => {
        const loadedPhotos = Array.isArray(photosReq.result)
          ? (photosReq.result as PhotoRecord[])
          : [];
        const loadedAlbums = Array.isArray(albumsReq.result)
          ? (albumsReq.result as AlbumRecord[])
          : [];
        resolve({ photos: loadedPhotos, albums: loadedAlbums });
      };
      tx.onerror = () => resolve({ photos: [], albums: [] });
    } catch {
      resolve({ photos: [], albums: [] });
    }
  });
}

export async function clearGuestUploadsState(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STATE_STORE, 'readwrite');
      tx.objectStore(STATE_STORE).delete(GUEST_PHOTOS_KEY);
      tx.objectStore(STATE_STORE).delete(GUEST_ALBUMS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
