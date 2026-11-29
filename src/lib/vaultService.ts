import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  waitForPendingWrites,
  where,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  base64ToBlob,
  generateSafeId,
  type ProcessedImagePayload,
} from './imagePipeline';
import {
  cacheHighResBlob,
  deleteCachedHighResBlob,
  getCachedHighResBlob,
} from './localCache';
import type { AlbumRecord, PhotoRecord, PinCredential, ThemeMode } from '../types';

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (typeof val === 'number') {
    return val;
  }
  return Date.now();
}

export interface UserProfileBootstrap {
  theme: ThemeMode;
  pinCredential: PinCredential | null;
  email: string;
}

export async function ensureUserProfile(
  user: User,
  fallbackTheme: ThemeMode
): Promise<UserProfileBootstrap> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeName = (user.displayName || user.email?.split('@')[0] || 'Vault Owner')
    .trim()
    .slice(0, 100);
  const safeEmail = (user.email || '').trim().slice(0, 254);

  try {
    const snap = await getDocFromServer(ref).catch(() => getDoc(ref));
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerUid: user.uid,
        displayName: safeName.length > 0 ? safeName : 'Vault Owner',
        theme: fallbackTheme,
        email: safeEmail,
        privatePinHash: '',
        privatePinSalt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      verifiedProfileUids.add(user.uid);
      return {
        theme: fallbackTheme,
        pinCredential: null,
        email: safeEmail,
      };
    }

    const data = snap.data();
    const storedTheme: ThemeMode = data.theme === 'light' ? 'light' : 'dark';
    const storedPinHash = typeof data.privatePinHash === 'string' ? data.privatePinHash : '';
    const storedPinSalt = typeof data.privatePinSalt === 'string' ? data.privatePinSalt : '';
    const pinCredential: PinCredential | null =
      /^[a-f0-9]{64}$/.test(storedPinHash) && /^[a-f0-9]{32}$/.test(storedPinSalt)
        ? { hash: storedPinHash, salt: storedPinSalt }
        : null;

    const updates: Record<string, unknown> = {};
    if (data.displayName !== safeName && safeName.length > 0) {
      updates.displayName = safeName;
    }
    if (safeEmail && data.email !== safeEmail) {
      updates.email = safeEmail;
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = serverTimestamp();
      await updateDoc(ref, updates);
    }

    verifiedProfileUids.add(user.uid);
    return {
      theme: storedTheme,
      pinCredential,
      email: safeEmail || String(data.email || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserThemePreference(
  uid: string,
  theme: ThemeMode
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserPrivatePin(
  uid: string,
  credential: PinCredential | null
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const hash = credential ? credential.hash : '';
  const salt = credential ? credential.salt : '';

  try {
    await updateDoc(ref, {
      privatePinHash: hash,
      privatePinSalt: salt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const verifiedProfileUids = new Set<string>();

export function clearVerifiedProfiles(): void {
  verifiedProfileUids.clear();
}

async function ensureProfileDocReady(uid: string): Promise<void> {
  if (verifiedProfileUids.has(uid)) return;
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === uid) {
    await ensureUserProfile(currentUser, 'dark');
    verifiedProfileUids.add(uid);
    return;
  }
  const snap = await getDoc(doc(db, 'users', uid));
  if (snap.exists()) {
    verifiedProfileUids.add(uid);
  }
}

function mapAlbumDoc(uid: string, docSnap: QueryDocumentSnapshot): AlbumRecord {
  const d = docSnap.data();
  return {
    id: String(d.id || docSnap.id),
    ownerUid: String(d.ownerUid || uid),
    name: String(d.name || 'Untitled Album'),
    description: String(d.description || ''),
    coverPreviewUrl: String(d.coverPreviewUrl || ''),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
}

function mapPhotoDoc(uid: string, docSnap: QueryDocumentSnapshot): PhotoRecord {
  const d = docSnap.data();
  return {
    id: String(d.id || docSnap.id),
    ownerUid: String(d.ownerUid || uid),
    title: String(d.title || 'Untitled'),
    fileName: String(d.fileName || 'photo.jpg'),
    mimeType: String(d.mimeType || 'image/jpeg'),
    originalSizeBytes: Number(d.originalSizeBytes || 1),
    width: Number(d.width || 1200),
    height: Number(d.height || 900),
    albumId: String(d.albumId || ''),
    previewDataUrl: String(d.previewDataUrl || ''),
    chunkCount: Number(d.chunkCount || 0),
    isPrivate: Boolean(d.isPrivate),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
}

export async function fetchUserVaultFromServer(uid: string): Promise<{
  albums: AlbumRecord[];
  photos: PhotoRecord[];
}> {
  const albumsQuery = query(collection(db, 'users', uid, 'albums'), where('ownerUid', '==', uid));
  const photosQuery = query(collection(db, 'users', uid, 'photos'), where('ownerUid', '==', uid));

  const [albumsSnap, photosSnap] = await Promise.all([
    getDocsFromServer(albumsQuery).catch(() => getDocs(albumsQuery)),
    getDocsFromServer(photosQuery).catch(() => getDocs(photosQuery)),
  ]);

  return {
    albums: albumsSnap.docs
      .map((docSnap) => mapAlbumDoc(uid, docSnap))
      .sort((a, b) => b.createdAtMs - a.createdAtMs),
    photos: photosSnap.docs
      .map((docSnap) => mapPhotoDoc(uid, docSnap))
      .sort((a, b) => b.createdAtMs - a.createdAtMs),
  };
}

export function subscribeUserAlbums(
  uid: string,
  onData: (albums: AlbumRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/albums`;
  const q = query(collection(db, 'users', uid, 'albums'), where('ownerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const albums = snapshot.docs
        .map((docSnap) => mapAlbumDoc(uid, docSnap))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(albums);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserPhotos(
  uid: string,
  onData: (photos: PhotoRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/photos`;
  const q = query(collection(db, 'users', uid, 'photos'), where('ownerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const photos = snapshot.docs
        .map((docSnap) => mapPhotoDoc(uid, docSnap))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(photos);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createCloudAlbum(
  uid: string,
  name: string,
  description: string,
  coverPreviewUrl = ''
): Promise<string> {
  await ensureProfileDocReady(uid);

  const albumId = generateSafeId('alb');
  const path = `users/${uid}/albums/${albumId}`;
  const cleanName = name.trim().slice(0, 80);
  const cleanDesc = description.trim().slice(0, 240);
  const safeCover = coverPreviewUrl.slice(0, 350000);

  if (!cleanName) {
    throw new Error('Album name is required.');
  }

  try {
    await setDoc(doc(db, 'users', uid, 'albums', albumId), {
      id: albumId,
      ownerUid: uid,
      name: cleanName,
      description: cleanDesc,
      coverPreviewUrl: safeCover,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return albumId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudAlbum(
  uid: string,
  albumId: string,
  updates: { name?: string; description?: string; coverPreviewUrl?: string }
): Promise<void> {
  const path = `users/${uid}/albums/${albumId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.name === 'string') {
    const clean = updates.name.trim().slice(0, 80);
    if (!clean) throw new Error('Album name cannot be empty.');
    payload.name = clean;
  }
  if (typeof updates.description === 'string') {
    payload.description = updates.description.trim().slice(0, 240);
  }
  if (typeof updates.coverPreviewUrl === 'string') {
    payload.coverPreviewUrl = updates.coverPreviewUrl.slice(0, 350000);
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'albums', albumId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudAlbum(
  uid: string,
  albumId: string,
  photoIdsInAlbum: string[]
): Promise<void> {
  for (const photoId of photoIdsInAlbum) {
    await updateCloudPhoto(uid, photoId, { albumId: '' });
  }

  const path = `users/${uid}/albums/${albumId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'albums', albumId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadCloudPhoto(
  uid: string,
  payload: ProcessedImagePayload,
  albumId: string,
  onProgress?: (percent: number) => void,
  isPrivate = false
): Promise<string> {
  await ensureProfileDocReady(uid);

  const photoId = generateSafeId('pho');
  const photoPath = `users/${uid}/photos/${photoId}`;
  const safeAlbumId = isPrivate ? '' : albumId.trim().slice(0, 128);

  onProgress?.(12);

  try {
    await setDoc(doc(db, 'users', uid, 'photos', photoId), {
      id: photoId,
      ownerUid: uid,
      title: payload.title.slice(0, 120),
      fileName: payload.fileName.slice(0, 180),
      mimeType: payload.mimeType.slice(0, 64),
      originalSizeBytes: Math.round(payload.originalSizeBytes),
      width: Math.round(payload.width),
      height: Math.round(payload.height),
      albumId: safeAlbumId,
      previewDataUrl: payload.previewDataUrl,
      chunkCount: payload.chunks.length,
      isPrivate: Boolean(isPrivate),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, photoPath);
  }

  onProgress?.(25);

  // Upload high-res chunks in parallel batches of 4 for fast, reliable persistence
  const totalChunks = payload.chunks.length;
  const BATCH_SIZE = 4;
  let completedChunks = 0;

  for (let start = 0; start < totalChunks; start += BATCH_SIZE) {
    const batchIndices = Array.from(
      { length: Math.min(BATCH_SIZE, totalChunks - start) },
      (_, offset) => start + offset
    );

    await Promise.all(
      batchIndices.map(async (idx) => {
        const chunkId = `chunk_${idx}`;
        const chunkPath = `users/${uid}/photos/${photoId}/chunks/${chunkId}`;
        try {
          await setDoc(doc(db, 'users', uid, 'photos', photoId, 'chunks', chunkId), {
            chunkIndex: idx,
            ownerUid: uid,
            photoId,
            data: payload.chunks[idx],
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, chunkPath);
        }
        completedChunks += 1;
        const pct = 25 + Math.round((completedChunks / Math.max(totalChunks, 1)) * 68);
        onProgress?.(pct);
      })
    );
  }

  await cacheHighResBlob(photoId, payload.originalBlob, {
    isPrivate: Boolean(isPrivate),
    scopeUid: uid,
  });
  await waitForPendingWrites(db).catch(() => {
    // Persistent local cache guarantees pending writes flush once network reconnects
  });
  onProgress?.(100);
  return photoId;
}

export async function updateCloudPhoto(
  uid: string,
  photoId: string,
  updates: { title?: string; albumId?: string; isPrivate?: boolean }
): Promise<void> {
  const path = `users/${uid}/photos/${photoId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.title === 'string') {
    const clean = updates.title.trim().slice(0, 120);
    if (!clean) throw new Error('Photo title cannot be empty.');
    payload.title = clean;
  }
  if (typeof updates.albumId === 'string') {
    payload.albumId = updates.albumId.trim().slice(0, 128);
  }
  if (typeof updates.isPrivate === 'boolean') {
    payload.isPrivate = updates.isPrivate;
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'photos', photoId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPhoto(
  uid: string,
  photo: Pick<PhotoRecord, 'id' | 'chunkCount'>
): Promise<void> {
  const count = Math.max(0, photo.chunkCount);
  const chunkDeletes: Promise<void>[] = [];

  for (let i = 0; i < count; i++) {
    const chunkId = `chunk_${i}`;
    const chunkPath = `users/${uid}/photos/${photo.id}/chunks/${chunkId}`;
    chunkDeletes.push(
      deleteDoc(doc(db, 'users', uid, 'photos', photo.id, 'chunks', chunkId)).catch((error) => {
        handleFirestoreError(error, OperationType.DELETE, chunkPath);
      })
    );
  }

  await Promise.all(chunkDeletes);

  const photoPath = `users/${uid}/photos/${photo.id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'photos', photo.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, photoPath);
  }

  await deleteCachedHighResBlob(photo.id, uid);
}

export async function resolvePhotoFullBlob(
  uid: string | null,
  photo: PhotoRecord
): Promise<Blob> {
  const isPrivate = Boolean(photo.isPrivate);
  const cached = await getCachedHighResBlob(photo.id, { isPrivate, scopeUid: uid });
  if (cached) {
    return cached;
  }

  if (photo.localFullUrl) {
    const response = await fetch(photo.localFullUrl);
    if (response.ok) {
      const blob = await response.blob();
      await cacheHighResBlob(photo.id, blob, { isPrivate, scopeUid: uid });
      return blob;
    }
  }

  if (uid && photo.chunkCount > 0) {
    const chunkPromises = Array.from({ length: photo.chunkCount }, (_, i) => {
      const chunkId = `chunk_${i}`;
      const chunkPath = `users/${uid}/photos/${photo.id}/chunks/${chunkId}`;
      return getDoc(doc(db, 'users', uid, 'photos', photo.id, 'chunks', chunkId)).catch((error) => {
        handleFirestoreError(error, OperationType.GET, chunkPath);
      });
    });

    const snapshots = await Promise.all(chunkPromises);
    const parts: string[] = [];
    for (const snap of snapshots) {
      if (snap.exists()) {
        parts.push(String(snap.data().data || ''));
      }
    }

    if (parts.length > 0) {
      const blob = base64ToBlob(parts.join(''), photo.mimeType);
      await cacheHighResBlob(photo.id, blob, { isPrivate, scopeUid: uid });
      return blob;
    }
  }

  const res = await fetch(photo.previewDataUrl);
  return res.blob();
}
