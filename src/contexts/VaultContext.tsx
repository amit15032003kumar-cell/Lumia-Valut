import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
  createCloudAlbum,
  deleteCloudAlbum,
  deleteCloudPhoto,
  fetchUserVaultFromServer,
  resolvePhotoFullBlob,
  subscribeUserAlbums,
  subscribeUserPhotos,
  updateCloudAlbum,
  updateCloudPhoto,
  uploadCloudPhoto,
} from '../lib/vaultService';
import {
  downloadPhotosAsZip,
  generateSafeId,
  isSupportedImageFile,
  processUploadedImage,
  triggerBlobDownload,
} from '../lib/imagePipeline';
import {
  cacheHighResBlob,
  clearGuestUploadsState,
  clearPrivateMemoryCache,
  clearUserSessionCaches,
  deleteCachedHighResBlob,
  getCachedHighResBlob,
  loadGuestUploadsState,
  saveGuestUploadsState,
} from '../lib/localCache';
import { SHOWCASE_ALBUMS, SHOWCASE_PHOTOS } from '../lib/showcaseData';
import type {
  ActiveView,
  AlbumRecord,
  PhotoRecord,
  ToastMessage,
  UploadQueueItem,
} from '../types';

interface VaultContextValue {
  isCloudMode: boolean;
  loadingData: boolean;
  syncError: string | null;
  albums: AlbumRecord[];
  photos: PhotoRecord[];
  publicPhotos: PhotoRecord[];
  privatePhotos: PhotoRecord[];
  filteredPhotos: PhotoRecord[];
  filteredPrivatePhotos: PhotoRecord[];
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  activeAlbumId: string;
  setActiveAlbumId: (albumId: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectionMode: boolean;
  setSelectionMode: (enabled: boolean) => void;
  selectedIds: Set<string>;
  toggleSelectPhoto: (photoId: string) => void;
  selectAllVisible: () => void;
  clearSelection: () => void;
  privateUnlocked: boolean;
  setPrivateUnlocked: (unlocked: boolean) => void;
  lockPrivateVault: () => void;
  uploadQueue: UploadQueueItem[];
  activeUploadsCount: number;
  clearCompletedUploads: () => void;
  uploadFiles: (files: File[], targetAlbumId: string, isPrivate?: boolean) => Promise<void>;
  createAlbum: (name: string, description: string) => Promise<string>;
  renameAlbum: (albumId: string, name: string, description: string) => Promise<void>;
  deleteAlbum: (albumId: string) => Promise<void>;
  updatePhotoTitle: (photoId: string, title: string) => Promise<void>;
  movePhotosToAlbum: (photoIds: string[], targetAlbumId: string) => Promise<void>;
  togglePhotosPrivate: (photoIds: string[], makePrivate: boolean) => Promise<void>;
  deletePhotos: (photoIds: string[]) => Promise<void>;
  downloadPhoto: (photo: PhotoRecord) => Promise<void>;
  downloadSelectedPhotos: () => Promise<void>;
  loadFullImageUrl: (photo: PhotoRecord) => Promise<string>;
  seedShowcaseIntoVault: () => Promise<void>;
  seedingShowcase: boolean;
  pendingLocalUploadsCount: number;
  syncingLocalUploads: boolean;
  syncLocalUploadsToGmail: () => Promise<void>;
  dismissPendingLocalUploads: () => void;
  downloadingBatch: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const isCloudMode = Boolean(user);

  const [cloudAlbums, setCloudAlbums] = useState<AlbumRecord[]>([]);
  const [cloudPhotos, setCloudPhotos] = useState<PhotoRecord[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [guestAlbums, setGuestAlbums] = useState<AlbumRecord[]>(() => SHOWCASE_ALBUMS);
  const [guestPhotos, setGuestPhotos] = useState<PhotoRecord[]>(() => SHOWCASE_PHOTOS);
  const [guestHydrated, setGuestHydrated] = useState(false);

  const [activeView, setActiveViewState] = useState<ActiveView>('carousel');
  const [activeAlbumId, setActiveAlbumId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [privateUnlocked, setPrivateUnlocked] = useState(false);

  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [seedingShowcase, setSeedingShowcase] = useState(false);
  const [syncingLocalUploads, setSyncingLocalUploads] = useState(false);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const autoSyncedUidRef = useRef<string | null>(null);

  // Restore any pre-login local uploads from IndexedDB so they survive reloads
  useEffect(() => {
    let active = true;
    void loadGuestUploadsState().then(({ photos: savedPhotos, albums: savedAlbums }) => {
      if (!active) return;
      if (savedPhotos.length > 0) {
        setGuestPhotos([...savedPhotos, ...SHOWCASE_PHOTOS]);
      }
      if (savedAlbums.length > 0) {
        setGuestAlbums([...savedAlbums, ...SHOWCASE_ALBUMS]);
      }
      setGuestHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep pre-login local uploads saved in IndexedDB
  useEffect(() => {
    if (!guestHydrated) return;
    void saveGuestUploadsState(guestPhotos, guestAlbums);
  }, [guestAlbums, guestHydrated, guestPhotos]);

  const activeUploadsCount = useMemo(
    () =>
      uploadQueue.filter((item) => item.status === 'processing' || item.status === 'uploading')
        .length,
    [uploadQueue]
  );

  // Warn before accidental reload while photos are actively saving to Firestore
  useEffect(() => {
    if (activeUploadsCount === 0 && !syncingLocalUploads) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [activeUploadsCount, syncingLocalUploads]);

  const pushToast = useCallback(
    (title: string, description?: string, variant: ToastMessage['variant'] = 'info') => {
      const id = generateSafeId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setActiveView = useCallback((view: ActiveView) => {
    setActiveViewState((prev) => {
      if (prev === 'private' && view !== 'private') {
        setPrivateUnlocked(false);
        clearPrivateMemoryCache();
        setSelectedIds(new Set());
        setSelectionMode(false);
      } else if (prev !== 'private' && view === 'private') {
        setSelectedIds(new Set());
        setSelectionMode(false);
      }
      return view;
    });
  }, []);

  const lockPrivateVault = useCallback(() => {
    setPrivateUnlocked(false);
    clearPrivateMemoryCache();
    setSelectedIds(new Set());
    setSelectionMode(false);
    pushToast('Private Vault locked', 'Enter your PIN anytime to view personal photos.', 'info');
  }, [pushToast]);

  // Strict privacy guard: auto-lock Private Vault & clear RAM cache when tab is hidden or idle for 3 min
  useEffect(() => {
    if (!privateUnlocked) return;

    const lockQuietly = () => {
      setPrivateUnlocked(false);
      clearPrivateMemoryCache();
      setSelectedIds(new Set());
      setSelectionMode(false);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        lockQuietly();
      }
    };

    let idleTimer = window.setTimeout(lockQuietly, 180_000);
    const resetIdleTimer = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(lockQuietly, 180_000);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pointerdown', resetIdleTimer, { passive: true });
    window.addEventListener('keydown', resetIdleTimer, { passive: true });

    return () => {
      window.clearTimeout(idleTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointerdown', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
    };
  }, [privateUnlocked]);

  // Real-time Firestore listeners + immediate server sync strictly when authReady && user
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setCloudAlbums([]);
      setCloudPhotos([]);
      setLoadingCloud(false);
      setSyncError(null);
      autoSyncedUidRef.current = null;
      return;
    }

    let cancelled = false;
    setLoadingCloud(true);
    setSyncError(null);
    let albumsLoaded = false;
    let photosLoaded = false;

    const finishIfReady = () => {
      if (!cancelled && albumsLoaded && photosLoaded) {
        setLoadingCloud(false);
      }
    };

    // Fetch authoritative server snapshot on mount/reopen so stored Gmail photos always appear immediately
    void fetchUserVaultFromServer(user.uid)
      .then(({ albums: serverAlbums, photos: serverPhotos }) => {
        if (cancelled) return;
        setCloudAlbums(serverAlbums);
        setCloudPhotos(serverPhotos);
        albumsLoaded = true;
        photosLoaded = true;
        finishIfReady();
      })
      .catch(() => {
        // Real-time onSnapshot listeners below will populate and report any error
      });

    const unsubAlbums = subscribeUserAlbums(
      user.uid,
      (list) => {
        if (cancelled) return;
        setCloudAlbums(list);
        albumsLoaded = true;
        finishIfReady();
      },
      (err) => {
        if (cancelled) return;
        setSyncError(err.message);
        setLoadingCloud(false);
      }
    );

    const unsubPhotos = subscribeUserPhotos(
      user.uid,
      (list) => {
        if (cancelled) return;
        setCloudPhotos(list);
        photosLoaded = true;
        finishIfReady();
      },
      (err) => {
        if (cancelled) return;
        setSyncError(err.message);
        setLoadingCloud(false);
      }
    );

    return () => {
      cancelled = true;
      unsubAlbums();
      unsubPhotos();
    };
  }, [authReady, user]);

  // Clear selection, search query, local caches, and auto-lock private vault when switching Gmail accounts or signing out
  const prevUidRef = useRef<string | null>(null);
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (prevUidRef.current && prevUidRef.current !== nextUid) {
      void clearUserSessionCaches();
    }
    prevUidRef.current = nextUid;
    clearPrivateMemoryCache();
    setSelectedIds(new Set());
    setSelectionMode(false);
    setActiveAlbumId('all');
    setSearchQuery('');
    setPrivateUnlocked(false);
  }, [user?.uid]);

  const albums = isCloudMode ? cloudAlbums : guestAlbums;
  const photos = isCloudMode ? cloudPhotos : guestPhotos;

  const publicPhotos = useMemo(() => photos.filter((p) => !p.isPrivate), [photos]);
  const privatePhotos = useMemo(() => photos.filter((p) => Boolean(p.isPrivate)), [photos]);

  const albumNameById = useMemo(() => {
    const map = new Map<string, string>();
    albums.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [albums]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publicPhotos.filter((photo) => {
      if (activeAlbumId !== 'all') {
        if (activeAlbumId === 'uncategorized') {
          if (photo.albumId !== '') return false;
        } else if (photo.albumId !== activeAlbumId) {
          return false;
        }
      }
      if (!q) return true;
      const albumName = albumNameById.get(photo.albumId)?.toLowerCase() || '';
      return (
        photo.title.toLowerCase().includes(q) ||
        photo.fileName.toLowerCase().includes(q) ||
        albumName.includes(q)
      );
    });
  }, [publicPhotos, activeAlbumId, searchQuery, albumNameById]);

  const filteredPrivatePhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return privatePhotos;
    return privatePhotos.filter(
      (photo) =>
        photo.title.toLowerCase().includes(q) || photo.fileName.toLowerCase().includes(q)
    );
  }, [privatePhotos, searchQuery]);

  const pendingLocalUploads = useMemo(
    () => guestPhotos.filter((p) => !p.isSample),
    [guestPhotos]
  );

  const toggleSelectPhoto = useCallback((photoId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) {
        next.delete(photoId);
      } else {
        next.add(photoId);
      }
      return next;
    });
  }, []);

  const selectAllVisible = useCallback(() => {
    setSelectionMode(true);
    const list =
      activeView === 'private' && privateUnlocked ? filteredPrivatePhotos : filteredPhotos;
    setSelectedIds(new Set(list.map((p) => p.id)));
  }, [activeView, filteredPhotos, filteredPrivatePhotos, privateUnlocked]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setSelectionMode(false);
  }, []);

  const clearCompletedUploads = useCallback(() => {
    setUploadQueue((prev) =>
      prev.filter((item) => item.status === 'processing' || item.status === 'uploading')
    );
  }, []);

  const createAlbum = useCallback(
    async (name: string, description: string): Promise<string> => {
      const cleanName = name.trim().slice(0, 80);
      const cleanDesc = description.trim().slice(0, 240);
      if (!cleanName) throw new Error('Please enter an album name.');

      if (user) {
        const id = await createCloudAlbum(user.uid, cleanName, cleanDesc);
        pushToast('Album created', `"${cleanName}" saved to ${user.email || 'your Gmail vault'}.`, 'success');
        return id;
      }

      const id = generateSafeId('alb');
      const now = Date.now();
      const newAlbum: AlbumRecord = {
        id,
        ownerUid: 'showcase',
        name: cleanName,
        description: cleanDesc,
        coverPreviewUrl: '',
        createdAtMs: now,
        updatedAtMs: now,
      };
      setGuestAlbums((prev) => [newAlbum, ...prev]);
      pushToast('Album created', `"${cleanName}" added to your preview session.`, 'success');
      return id;
    },
    [pushToast, user]
  );

  const renameAlbum = useCallback(
    async (albumId: string, name: string, description: string) => {
      const cleanName = name.trim().slice(0, 80);
      const cleanDesc = description.trim().slice(0, 240);
      if (!cleanName) throw new Error('Please enter an album name.');

      if (user) {
        await updateCloudAlbum(user.uid, albumId, { name: cleanName, description: cleanDesc });
        pushToast('Album updated', `Saved changes to "${cleanName}".`, 'success');
        return;
      }

      setGuestAlbums((prev) =>
        prev.map((a) =>
          a.id === albumId
            ? { ...a, name: cleanName, description: cleanDesc, updatedAtMs: Date.now() }
            : a
        )
      );
      pushToast('Album updated', `Saved changes to "${cleanName}".`, 'success');
    },
    [pushToast, user]
  );

  const deleteAlbum = useCallback(
    async (albumId: string) => {
      const photoIdsInAlbum = photos.filter((p) => p.albumId === albumId).map((p) => p.id);
      if (activeAlbumId === albumId) {
        setActiveAlbumId('all');
      }

      if (user) {
        await deleteCloudAlbum(user.uid, albumId, photoIdsInAlbum);
        pushToast('Album removed', 'Photos inside were kept in All Photos.', 'info');
        return;
      }

      setGuestPhotos((prev) =>
        prev.map((p) => (p.albumId === albumId ? { ...p, albumId: '' } : p))
      );
      setGuestAlbums((prev) => prev.filter((a) => a.id !== albumId));
      pushToast('Album removed', 'Photos inside were kept in All Photos.', 'info');
    },
    [activeAlbumId, photos, pushToast, user]
  );

  const uploadFiles = useCallback(
    async (files: File[], targetAlbumId: string, isPrivate = false) => {
      const imageFiles = files.filter((f) => isSupportedImageFile(f));
      if (imageFiles.length === 0) {
        pushToast('No image files found', 'Drop JPG, PNG, WebP, or AVIF images to upload.', 'error');
        return;
      }

      const safeAlbumId =
        isPrivate || !targetAlbumId || targetAlbumId === 'all' || targetAlbumId === 'uncategorized'
          ? ''
          : targetAlbumId;

      const queueEntries: UploadQueueItem[] = imageFiles.map((file) => ({
        id: generateSafeId('upl'),
        fileName: file.name,
        sizeBytes: file.size,
        progress: 4,
        status: 'processing',
      }));

      setUploadQueue((prev) => [...queueEntries, ...prev.slice(0, 12)]);

      let successCount = 0;
      let failCount = 0;
      let firstErrorMessage = '';
      let latestPreviewForAlbum = '';

      for (let i = 0; i < imageFiles.length; i++) {
        const file = imageFiles[i];
        const entry = queueEntries[i];

        try {
          const processed = await processUploadedImage(file);
          latestPreviewForAlbum = processed.previewDataUrl;

          setUploadQueue((prev) =>
            prev.map((item) =>
              item.id === entry.id ? { ...item, status: 'uploading', progress: 18 } : item
            )
          );

          if (user) {
            await uploadCloudPhoto(
              user.uid,
              processed,
              safeAlbumId,
              (pct) => {
                setUploadQueue((prev) =>
                  prev.map((item) =>
                    item.id === entry.id ? { ...item, progress: pct } : item
                  )
                );
              },
              isPrivate
            );
          } else {
            const localId = generateSafeId('pho');
            const now = Date.now();
            await cacheHighResBlob(localId, processed.originalBlob, { isPrivate });
            const newPhoto: PhotoRecord = {
              id: localId,
              ownerUid: 'showcase',
              title: processed.title,
              fileName: processed.fileName,
              mimeType: processed.mimeType,
              originalSizeBytes: processed.originalSizeBytes,
              width: processed.width,
              height: processed.height,
              albumId: safeAlbumId,
              previewDataUrl: processed.previewDataUrl,
              chunkCount: 0,
              isPrivate,
              createdAtMs: now,
              updatedAtMs: now,
            };
            setGuestPhotos((prev) => [newPhoto, ...prev]);
          }

          setUploadQueue((prev) =>
            prev.map((item) =>
              item.id === entry.id ? { ...item, status: 'done', progress: 100 } : item
            )
          );
          successCount++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed.';
          failCount++;
          if (!firstErrorMessage) firstErrorMessage = msg;
          setUploadQueue((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? { ...item, status: 'error', errorMessage: msg }
                : item
            )
          );
        }
      }

      if (!isPrivate && safeAlbumId && latestPreviewForAlbum) {
        const targetAlbum = albums.find((a) => a.id === safeAlbumId);
        if (targetAlbum && !targetAlbum.coverPreviewUrl) {
          if (user) {
            void updateCloudAlbum(user.uid, safeAlbumId, {
              coverPreviewUrl: latestPreviewForAlbum,
            });
          } else {
            setGuestAlbums((prev) =>
              prev.map((a) =>
                a.id === safeAlbumId ? { ...a, coverPreviewUrl: latestPreviewForAlbum } : a
              )
            );
          }
        }
      }

      if (successCount > 0) {
        const destinationLabel = isPrivate ? 'Private PIN Vault' : 'Main Gallery';
        pushToast(
          successCount === 1
            ? `Saved permanently to ${destinationLabel}`
            : `${successCount} photos saved permanently to ${destinationLabel}`,
          user
            ? `Stored safely under ${user.email || 'your Gmail account'}. Reload anytime and your photos stay here.`
            : 'Saved on this device. Connect your Gmail to sync permanently across all devices.',
          'success'
        );
      }

      if (failCount > 0) {
        pushToast(
          failCount === 1 ? 'Could not save photograph' : `${failCount} photographs failed to save`,
          firstErrorMessage.includes('permission') || firstErrorMessage.includes('PERMISSION_DENIED')
            ? 'Please reconnect your Gmail account and try uploading again.'
            : firstErrorMessage.slice(0, 140),
          'error'
        );
      }
    },
    [albums, pushToast, user]
  );

  const updatePhotoTitle = useCallback(
    async (photoId: string, title: string) => {
      const clean = title.trim().slice(0, 120);
      if (!clean) return;
      if (user) {
        await updateCloudPhoto(user.uid, photoId, { title: clean });
      } else {
        setGuestPhotos((prev) =>
          prev.map((p) => (p.id === photoId ? { ...p, title: clean, updatedAtMs: Date.now() } : p))
        );
      }
      pushToast('Title saved', `Renamed to "${clean}".`, 'success');
    },
    [pushToast, user]
  );

  const movePhotosToAlbum = useCallback(
    async (photoIds: string[], targetAlbumId: string) => {
      if (photoIds.length === 0) return;
      const safeAlbumId =
        targetAlbumId === 'all' || targetAlbumId === 'uncategorized' ? '' : targetAlbumId;
      const targetName = safeAlbumId ? albumNameById.get(safeAlbumId) || 'Album' : 'Uncategorized';

      if (user) {
        await Promise.all(
          photoIds.map((id) => updateCloudPhoto(user.uid, id, { albumId: safeAlbumId }))
        );
        if (safeAlbumId) {
          const targetAlbum = albums.find((a) => a.id === safeAlbumId);
          const firstPhoto = photos.find((p) => p.id === photoIds[0]);
          if (targetAlbum && !targetAlbum.coverPreviewUrl && firstPhoto && !firstPhoto.isPrivate) {
            void updateCloudAlbum(user.uid, safeAlbumId, {
              coverPreviewUrl: firstPhoto.previewDataUrl,
            });
          }
        }
      } else {
        const idSet = new Set(photoIds);
        setGuestPhotos((prev) =>
          prev.map((p) => (idSet.has(p.id) ? { ...p, albumId: safeAlbumId } : p))
        );
      }

      pushToast(
        photoIds.length === 1 ? 'Moved to album' : `Moved ${photoIds.length} photos`,
        `Organized into "${targetName}".`,
        'success'
      );
    },
    [albumNameById, albums, photos, pushToast, user]
  );

  const togglePhotosPrivate = useCallback(
    async (photoIds: string[], makePrivate: boolean) => {
      if (photoIds.length === 0) return;

      if (user) {
        await Promise.all(
          photoIds.map((id) =>
            updateCloudPhoto(user.uid, id, makePrivate ? { isPrivate: true, albumId: '' } : { isPrivate: false })
          )
        );
      } else {
        const idSet = new Set(photoIds);
        setGuestPhotos((prev) =>
          prev.map((p) =>
            idSet.has(p.id)
              ? {
                  ...p,
                  isPrivate: makePrivate,
                  albumId: makePrivate ? '' : p.albumId,
                  updatedAtMs: Date.now(),
                }
              : p
          )
        );
      }

      setSelectedIds((prev) => {
        const next = new Set(prev);
        photoIds.forEach((id) => next.delete(id));
        if (next.size === 0) setSelectionMode(false);
        return next;
      });

      pushToast(
        makePrivate
          ? photoIds.length === 1
            ? 'Moved to Private Vault'
            : `Moved ${photoIds.length} photos to Private Vault`
          : photoIds.length === 1
          ? 'Restored to Main Gallery'
          : `Restored ${photoIds.length} photos to Main Gallery`,
        makePrivate
          ? 'Hidden from main views behind your Lock PIN.'
          : 'Now visible again in your 3D Carousel and Gallery.',
        'success'
      );
    },
    [pushToast, user]
  );

  const deletePhotos = useCallback(
    async (photoIds: string[]) => {
      if (photoIds.length === 0) return;
      const targets = photos.filter((p) => photoIds.includes(p.id));

      if (user) {
        await Promise.all(targets.map((photo) => deleteCloudPhoto(user.uid, photo)));
      } else {
        const idSet = new Set(photoIds);
        setGuestPhotos((prev) => prev.filter((p) => !idSet.has(p.id)));
        await Promise.all(photoIds.map((id) => deleteCachedHighResBlob(id)));
      }

      setSelectedIds((prev) => {
        const next = new Set(prev);
        photoIds.forEach((id) => next.delete(id));
        if (next.size === 0) setSelectionMode(false);
        return next;
      });

      pushToast(
        photoIds.length === 1 ? 'Photograph removed' : `${photoIds.length} photographs removed`,
        user ? 'Deleted permanently from your Gmail vault.' : 'Removed from preview session.',
        'info'
      );
    },
    [photos, pushToast, user]
  );

  const downloadPhoto = useCallback(
    async (photo: PhotoRecord) => {
      try {
        const blob = await resolvePhotoFullBlob(user?.uid ?? null, photo);
        triggerBlobDownload(blob, photo.fileName);
        pushToast('Download started', `${photo.fileName} (full resolution)`, 'success');
      } catch {
        pushToast('Download failed', 'Could not retrieve the full-resolution image.', 'error');
      }
    },
    [pushToast, user]
  );

  const downloadSelectedPhotos = useCallback(async () => {
    const selectedList = photos.filter((p) => selectedIds.has(p.id));
    if (selectedList.length === 0) return;

    if (selectedList.length === 1) {
      await downloadPhoto(selectedList[0]);
      return;
    }

    setDownloadingBatch(true);
    try {
      const items = await Promise.all(
        selectedList.map(async (photo) => ({
          blob: await resolvePhotoFullBlob(user?.uid ?? null, photo),
          fileName: photo.fileName,
        }))
      );
      const stamp = new Date().toISOString().slice(0, 10);
      await downloadPhotosAsZip(items, `lumina-vault-${stamp}.zip`);
      pushToast(
        'Archive downloaded',
        `Bundled ${items.length} high-resolution photos into a ZIP file.`,
        'success'
      );
    } catch {
      pushToast('Batch download failed', 'Could not bundle selected photos.', 'error');
    } finally {
      setDownloadingBatch(false);
    }
  }, [downloadPhoto, photos, pushToast, selectedIds, user]);

  const loadFullImageUrl = useCallback(
    async (photo: PhotoRecord): Promise<string> => {
      if (photo.localFullUrl) {
        return photo.localFullUrl;
      }
      const blob = await resolvePhotoFullBlob(user?.uid ?? null, photo);
      return URL.createObjectURL(blob);
    },
    [user]
  );

  const syncLocalUploadsToGmail = useCallback(async () => {
    if (!user || syncingLocalUploads || pendingLocalUploads.length === 0) return;
    setSyncingLocalUploads(true);
    let migrated = 0;

    try {
      for (const localPhoto of pendingLocalUploads) {
        const cachedBlob = await getCachedHighResBlob(localPhoto.id);
        let blob: Blob | null = cachedBlob;
        if (!blob) {
          const res = await fetch(localPhoto.previewDataUrl);
          if (res.ok) blob = await res.blob();
        }
        if (!blob) continue;

        const file = new File([blob], localPhoto.fileName, {
          type: localPhoto.mimeType || 'image/jpeg',
        });
        const processed = await processUploadedImage(file);
        processed.title = localPhoto.title;
        await uploadCloudPhoto(user.uid, processed, '', undefined, Boolean(localPhoto.isPrivate));
        migrated++;
      }

      setGuestPhotos(SHOWCASE_PHOTOS);
      setGuestAlbums(SHOWCASE_ALBUMS);
      await clearGuestUploadsState();

      if (migrated > 0) {
        pushToast(
          `Saved ${migrated} upload${migrated === 1 ? '' : 's'} to Gmail`,
          `Stored permanently under ${user.email || 'your Gmail account'}.`,
          'success'
        );
      }
    } catch {
      pushToast('Sync incomplete', 'Some local uploads could not be transferred to Gmail.', 'error');
    } finally {
      setSyncingLocalUploads(false);
    }
  }, [pendingLocalUploads, pushToast, syncingLocalUploads, user]);

  // Automatically save any pre-login local uploads into Gmail once the user signs in
  useEffect(() => {
    if (
      authReady &&
      guestHydrated &&
      user &&
      pendingLocalUploads.length > 0 &&
      !syncingLocalUploads &&
      autoSyncedUidRef.current !== user.uid
    ) {
      autoSyncedUidRef.current = user.uid;
      void syncLocalUploadsToGmail();
    }
  }, [authReady, guestHydrated, pendingLocalUploads.length, syncLocalUploadsToGmail, syncingLocalUploads, user]);

  const dismissPendingLocalUploads = useCallback(() => {
    setGuestPhotos(SHOWCASE_PHOTOS);
    setGuestAlbums(SHOWCASE_ALBUMS);
    void clearGuestUploadsState();
  }, []);

  const seedShowcaseIntoVault = useCallback(async () => {
    if (!user || seedingShowcase) return;
    setSeedingShowcase(true);
    try {
      const albumMap = new Map<string, string>();
      for (const sampleAlbum of SHOWCASE_ALBUMS) {
        const createdId = await createCloudAlbum(
          user.uid,
          sampleAlbum.name,
          sampleAlbum.description,
          ''
        );
        albumMap.set(sampleAlbum.id, createdId);
      }

      for (const samplePhoto of SHOWCASE_PHOTOS) {
        const res = await fetch(samplePhoto.localFullUrl || samplePhoto.previewDataUrl);
        if (!res.ok) continue;
        const blob = await res.blob();
        const file = new File([blob], samplePhoto.fileName, {
          type: samplePhoto.mimeType || 'image/jpeg',
        });
        const processed = await processUploadedImage(file);
        processed.title = samplePhoto.title;
        const targetAlbumId = albumMap.get(samplePhoto.albumId) || '';
        await uploadCloudPhoto(user.uid, processed, targetAlbumId, undefined, false);

        if (targetAlbumId) {
          void updateCloudAlbum(user.uid, targetAlbumId, {
            coverPreviewUrl: processed.previewDataUrl,
          });
        }
      }

      pushToast(
        'Sample gallery imported',
        `5 curated photographs and 3 albums saved to ${user.email || 'your Gmail vault'}.`,
        'success'
      );
    } catch {
      pushToast('Import failed', 'Could not import sample photographs.', 'error');
    } finally {
      setSeedingShowcase(false);
    }
  }, [pushToast, seedingShowcase, user]);

  return (
    <VaultContext.Provider
      value={{
        isCloudMode,
        loadingData: !authReady || loadingCloud,
        syncError,
        albums,
        photos,
        publicPhotos,
        privatePhotos,
        filteredPhotos,
        filteredPrivatePhotos,
        activeView,
        setActiveView,
        activeAlbumId,
        setActiveAlbumId,
        searchQuery,
        setSearchQuery,
        selectionMode,
        setSelectionMode,
        selectedIds,
        toggleSelectPhoto,
        selectAllVisible,
        clearSelection,
        privateUnlocked,
        setPrivateUnlocked,
        lockPrivateVault,
        uploadQueue,
        activeUploadsCount,
        clearCompletedUploads,
        uploadFiles,
        createAlbum,
        renameAlbum,
        deleteAlbum,
        updatePhotoTitle,
        movePhotosToAlbum,
        togglePhotosPrivate,
        deletePhotos,
        downloadPhoto,
        downloadSelectedPhotos,
        loadFullImageUrl,
        seedShowcaseIntoVault,
        seedingShowcase,
        pendingLocalUploadsCount: isCloudMode ? pendingLocalUploads.length : 0,
        syncingLocalUploads,
        syncLocalUploadsToGmail,
        dismissPendingLocalUploads,
        downloadingBatch,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used inside VaultProvider');
  }
  return ctx;
}
