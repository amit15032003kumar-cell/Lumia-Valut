import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Lock, UploadCloud } from 'lucide-react';
import { ThemeProvider } from './contexts/ThemeContext';
import { SoundProvider } from './contexts/SoundContext';
import { AuthProvider } from './contexts/AuthContext';
import { VaultProvider, useVault } from './contexts/VaultContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { WorkspaceBar } from './components/WorkspaceBar';
import { ClipPathRevealHome } from './components/ClipPathRevealHome';
import { GenieScrollView } from './components/GenieScrollView';
import { CylindricalCarousel } from './components/CylindricalCarousel';
import { CoverflowSlider } from './components/CoverflowSlider';
import { GalleryGrid } from './components/GalleryGrid';
import { AlbumsView } from './components/AlbumsView';
import { PrivateVaultView } from './components/PrivateVaultView';
import { BatchActionBar } from './components/BatchActionBar';
import { UploadModal } from './components/UploadModal';
import { LightboxModal } from './components/LightboxModal';
import { ToastContainer } from './components/ToastContainer';
import { AnimatedBackground } from './components/AnimatedBackground';
import type { PhotoRecord } from './types';

function VaultShell() {
  const {
    isCloudMode,
    loadingData,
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
    selectionMode,
    selectedIds,
    toggleSelectPhoto,
    selectAllVisible,
    clearSelection,
    privateUnlocked,
    setPrivateUnlocked,
    lockPrivateVault,
    uploadQueue,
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
    downloadingBatch,
    toasts,
    dismissToast,
  } = useVault();

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadDefaultPrivate, setUploadDefaultPrivate] = useState(false);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [windowDragActive, setWindowDragActive] = useState(false);
  const dragDepthRef = useRef(0);

  const isInUnlockedPrivate = activeView === 'private' && privateUnlocked;
  const isInLockedPrivate = activeView === 'private' && !privateUnlocked;

  // Close lightbox if Private Vault gets locked while inspecting a private photo
  useEffect(() => {
    if (!privateUnlocked && lightboxPhotoId) {
      const target = photos.find((p) => p.id === lightboxPhotoId);
      if (target?.isPrivate) {
        setLightboxPhotoId(null);
      }
    }
  }, [lightboxPhotoId, photos, privateUnlocked]);

  // Global window drag-and-drop image upload listener
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      if (isInLockedPrivate) return;
      dragDepthRef.current += 1;
      setWindowDragActive(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setWindowDragActive(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.files || e.dataTransfer.files.length === 0) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setWindowDragActive(false);
      if (uploadModalOpen || isInLockedPrivate) return;
      const files = Array.from(e.dataTransfer.files);
      if (isInUnlockedPrivate) {
        void uploadFiles(files, '', true);
      } else {
        const targetAlbum =
          activeAlbumId === 'all' || activeAlbumId === 'uncategorized' ? '' : activeAlbumId;
        void uploadFiles(files, targetAlbum, false);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [activeAlbumId, isInLockedPrivate, isInUnlockedPrivate, uploadFiles, uploadModalOpen]);

  const activeAlbumName = useMemo(() => {
    if (activeAlbumId === 'all') return 'All Photos';
    if (activeAlbumId === 'uncategorized') return 'Unsorted';
    return albums.find((a) => a.id === activeAlbumId)?.name || 'All Photos';
  }, [activeAlbumId, albums]);

  const activeLightboxList = isInUnlockedPrivate ? filteredPrivatePhotos : filteredPhotos;

  const lightboxPhoto: PhotoRecord | null = useMemo(() => {
    if (!lightboxPhotoId) return null;
    const found = photos.find((p) => p.id === lightboxPhotoId) || null;
    if (found?.isPrivate && !privateUnlocked) return null;
    return found;
  }, [lightboxPhotoId, photos, privateUnlocked]);

  const handleOpenAlbum = (albumId: string) => {
    setActiveAlbumId(albumId);
    setActiveView('gallery');
  };

  const openUploadModal = (asPrivate = false) => {
    setUploadDefaultPrivate(asPrivate);
    setUploadModalOpen(true);
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-white dark:bg-black text-black dark:text-white transition-colors duration-200">
      <AnimatedBackground />
      <Navbar onOpenUpload={() => openUploadModal(isInUnlockedPrivate)} />
      <WorkspaceBar />

      {syncError && (
        <div className="relative z-30 max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-2">
          <div className="glass-panel rounded-xl px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 border-rose-500/30">
            Could not sync with Firestore: {syncError}
          </div>
        </div>
      )}

      <main className="relative z-10 flex-1">
        {loadingData ? (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-24 flex flex-col items-center justify-center gap-3 text-neutral-600 dark:text-neutral-400">
            <Loader2 className="w-7 h-7 animate-spin text-black dark:text-white" />
            <p className="text-sm font-medium">Loading your photo vault...</p>
          </div>
        ) : (
          <>
            {activeView === 'home' && (
              <>
                <ClipPathRevealHome
                  photos={filteredPhotos}
                  albums={albums}
                  selectedIds={selectedIds}
                  selectionMode={selectionMode}
                  onToggleSelect={toggleSelectPhoto}
                  onInspect={(photo) => setLightboxPhotoId(photo.id)}
                  onDownload={(photo) => void downloadPhoto(photo)}
                  onDelete={(photoId) => void deletePhotos([photoId])}
                  onTogglePrivate={(photoId, makePrivate) =>
                    void togglePhotosPrivate([photoId], makePrivate)
                  }
                  onOpenUpload={() => openUploadModal(false)}
                  onSwitchView={setActiveView}
                />

                {/* Organized Gallery directly below the Clip-Path Reveal home showcase */}
                <div className="border-t border-black/10 dark:border-white/12 mt-4">
                  <GalleryGrid
                    photos={filteredPhotos}
                    albums={albums}
                    activeAlbumName={activeAlbumName}
                    selectedIds={selectedIds}
                    selectionMode={selectionMode}
                    isCloudMode={isCloudMode}
                    hasAnyPhotos={publicPhotos.length > 0}
                    seedingShowcase={seedingShowcase}
                    onToggleSelect={toggleSelectPhoto}
                    onSelectAll={selectAllVisible}
                    onInspect={(photo) => setLightboxPhotoId(photo.id)}
                    onDownload={(photo) => void downloadPhoto(photo)}
                    onDelete={(photoId) => void deletePhotos([photoId])}
                    onMoveToAlbum={(photoId, albumId) => void movePhotosToAlbum([photoId], albumId)}
                    onTogglePrivate={(photoId, makePrivate) =>
                      void togglePhotosPrivate([photoId], makePrivate)
                    }
                    onOpenUpload={() => openUploadModal(false)}
                    onSeedShowcase={() => void seedShowcaseIntoVault()}
                    embedded
                  />
                </div>
              </>
            )}

            {activeView === 'genie' && (
              <GenieScrollView
                photos={filteredPhotos}
                albums={albums}
                selectedIds={selectedIds}
                selectionMode={selectionMode}
                onToggleSelect={toggleSelectPhoto}
                onInspect={(photo) => setLightboxPhotoId(photo.id)}
                onDownload={(photo) => void downloadPhoto(photo)}
                onDelete={(photoId) => void deletePhotos([photoId])}
                onTogglePrivate={(photoId, makePrivate) =>
                  void togglePhotosPrivate([photoId], makePrivate)
                }
                onOpenUpload={() => openUploadModal(false)}
              />
            )}

            {activeView === 'carousel' && (
              <>
                <CylindricalCarousel
                  photos={filteredPhotos}
                  albums={albums}
                  selectedIds={selectedIds}
                  selectionMode={selectionMode}
                  onToggleSelect={toggleSelectPhoto}
                  onInspect={(photo) => setLightboxPhotoId(photo.id)}
                  onDownload={(photo) => void downloadPhoto(photo)}
                  onDelete={(photoId) => void deletePhotos([photoId])}
                  onTogglePrivate={(photoId, makePrivate) =>
                    void togglePhotosPrivate([photoId], makePrivate)
                  }
                  onOpenUpload={() => openUploadModal(false)}
                />

                {/* Organized Gallery directly below the enlarged 3D cylindrical showcase */}
                <div className="border-t border-black/10 dark:border-white/12 mt-4">
                  <GalleryGrid
                    photos={filteredPhotos}
                    albums={albums}
                    activeAlbumName={activeAlbumName}
                    selectedIds={selectedIds}
                    selectionMode={selectionMode}
                    isCloudMode={isCloudMode}
                    hasAnyPhotos={publicPhotos.length > 0}
                    seedingShowcase={seedingShowcase}
                    onToggleSelect={toggleSelectPhoto}
                    onSelectAll={selectAllVisible}
                    onInspect={(photo) => setLightboxPhotoId(photo.id)}
                    onDownload={(photo) => void downloadPhoto(photo)}
                    onDelete={(photoId) => void deletePhotos([photoId])}
                    onMoveToAlbum={(photoId, albumId) => void movePhotosToAlbum([photoId], albumId)}
                    onTogglePrivate={(photoId, makePrivate) =>
                      void togglePhotosPrivate([photoId], makePrivate)
                    }
                    onOpenUpload={() => openUploadModal(false)}
                    onSeedShowcase={() => void seedShowcaseIntoVault()}
                    embedded
                  />
                </div>
              </>
            )}

            {activeView === 'coverflow' && (
              <CoverflowSlider
                photos={filteredPhotos}
                albums={albums}
                selectedIds={selectedIds}
                selectionMode={selectionMode}
                onToggleSelect={toggleSelectPhoto}
                onInspect={(photo) => setLightboxPhotoId(photo.id)}
                onDownload={(photo) => void downloadPhoto(photo)}
                onDelete={(photoId) => void deletePhotos([photoId])}
                onTogglePrivate={(photoId, makePrivate) =>
                  void togglePhotosPrivate([photoId], makePrivate)
                }
                onOpenUpload={() => openUploadModal(false)}
              />
            )}

            {activeView === 'gallery' && (
              <GalleryGrid
                photos={filteredPhotos}
                albums={albums}
                activeAlbumName={activeAlbumName}
                selectedIds={selectedIds}
                selectionMode={selectionMode}
                isCloudMode={isCloudMode}
                hasAnyPhotos={publicPhotos.length > 0}
                seedingShowcase={seedingShowcase}
                onToggleSelect={toggleSelectPhoto}
                onSelectAll={selectAllVisible}
                onInspect={(photo) => setLightboxPhotoId(photo.id)}
                onDownload={(photo) => void downloadPhoto(photo)}
                onDelete={(photoId) => void deletePhotos([photoId])}
                onMoveToAlbum={(photoId, albumId) => void movePhotosToAlbum([photoId], albumId)}
                onTogglePrivate={(photoId, makePrivate) =>
                  void togglePhotosPrivate([photoId], makePrivate)
                }
                onOpenUpload={() => openUploadModal(false)}
                onSeedShowcase={() => void seedShowcaseIntoVault()}
              />
            )}

            {activeView === 'albums' && (
              <AlbumsView
                albums={albums}
                photos={publicPhotos}
                onOpenAlbum={handleOpenAlbum}
                onCreateAlbum={createAlbum}
                onRenameAlbum={renameAlbum}
                onDeleteAlbum={deleteAlbum}
              />
            )}

            {activeView === 'private' && (
              <PrivateVaultView
                photos={filteredPrivatePhotos}
                totalPrivateCount={privatePhotos.length}
                albums={albums}
                unlocked={privateUnlocked}
                selectedIds={selectedIds}
                selectionMode={selectionMode}
                onUnlock={() => setPrivateUnlocked(true)}
                onLock={lockPrivateVault}
                onToggleSelect={toggleSelectPhoto}
                onSelectAll={selectAllVisible}
                onInspect={(photo) => setLightboxPhotoId(photo.id)}
                onDownload={(photo) => void downloadPhoto(photo)}
                onDelete={(photoId) => void deletePhotos([photoId])}
                onMoveToAlbum={(photoId, albumId) => void movePhotosToAlbum([photoId], albumId)}
                onRestoreToMain={(photoId) => void togglePhotosPrivate([photoId], false)}
                onOpenPrivateUpload={() => openUploadModal(true)}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 border-t border-black/10 dark:border-white/12 py-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <span className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
            Lumina Vault · Private 3D Photo Gallery
          </span>
          <span className="text-xs sm:text-sm font-medium text-black dark:text-white tracking-tight">
            Made by Aman
          </span>
        </div>
      </footer>

      {/* Floating Batch Action Bar */}
      <BatchActionBar
        selectedCount={selectedIds.size}
        totalVisibleCount={activeLightboxList.length}
        albums={albums}
        downloadingBatch={downloadingBatch}
        isPrivateContext={isInUnlockedPrivate}
        onSelectAll={selectAllVisible}
        onClear={clearSelection}
        onMoveSelected={(albumId) => {
          void movePhotosToAlbum(Array.from(selectedIds), albumId);
          clearSelection();
        }}
        onTogglePrivateSelected={(makePrivate) => {
          void togglePhotosPrivate(Array.from(selectedIds), makePrivate);
        }}
        onDownloadSelected={() => void downloadSelectedPhotos()}
        onDeleteSelected={() => void deletePhotos(Array.from(selectedIds))}
      />

      {/* Upload Modal */}
      <UploadModal
        open={uploadModalOpen}
        albums={albums}
        defaultAlbumId={activeAlbumId}
        defaultPrivate={uploadDefaultPrivate}
        uploadQueue={uploadQueue}
        isCloudMode={isCloudMode}
        onClose={() => setUploadModalOpen(false)}
        onUploadFiles={uploadFiles}
        onCreateAlbum={createAlbum}
        onClearCompleted={clearCompletedUploads}
      />

      {/* Fullscreen High-Res Lightbox */}
      <LightboxModal
        photo={lightboxPhoto}
        photos={activeLightboxList}
        albums={albums}
        onClose={() => setLightboxPhotoId(null)}
        onSelectPhoto={(next) => setLightboxPhotoId(next.id)}
        onLoadFullImageUrl={loadFullImageUrl}
        onDownload={(photo) => void downloadPhoto(photo)}
        onDelete={(photoId) => void deletePhotos([photoId])}
        onMoveToAlbum={(photoId, albumId) => void movePhotosToAlbum([photoId], albumId)}
        onTogglePrivate={(photoId, makePrivate) => void togglePhotosPrivate([photoId], makePrivate)}
        onRenameTitle={updatePhotoTitle}
      />

      {/* Global Drag-and-Drop Overlay */}
      <AnimatePresence>
        {windowDragActive && !uploadModalOpen && !isInLockedPrivate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-6 pointer-events-none"
          >
            <div className="glass-panel-strong rounded-3xl border-2 border-dashed border-black/40 dark:border-white/50 px-10 py-12 text-center max-w-md space-y-3 shadow-2xl">
              <div className="w-14 h-14 rounded-2xl bg-black dark:bg-white text-white dark:text-black flex items-center justify-center mx-auto">
                {isInUnlockedPrivate ? <Lock className="w-7 h-7" /> : <UploadCloud className="w-7 h-7" />}
              </div>
              <h2 className="text-2xl font-display font-semibold text-black dark:text-white">
                {isInUnlockedPrivate
                  ? 'Drop to save into Private Vault'
                  : 'Drop photographs to float them in'}
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                {isInUnlockedPrivate ? (
                  'Protected behind your Lock PIN in high resolution.'
                ) : (
                  <>
                    Adding to <span className="font-semibold">{activeAlbumName}</span> in high resolution.
                  </>
                )}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SoundProvider>
          <AuthProvider>
            <VaultProvider>
              <VaultShell />
            </VaultProvider>
          </AuthProvider>
        </SoundProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
