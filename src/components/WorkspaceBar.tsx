import { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  CloudUpload,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSound } from '../contexts/SoundContext';
import { useVault } from '../contexts/VaultContext';

export function WorkspaceBar() {
  const { sfxEnabled, toggleSfx } = useSound();
  const {
    user,
    signingIn,
    authError,
    signInWithGoogle,
    switchGmailAccount,
    signOutVault,
    clearAuthError,
  } = useAuth();
  const {
    isCloudMode,
    albums,
    publicPhotos,
    privatePhotos,
    activeAlbumId,
    setActiveAlbumId,
    searchQuery,
    setSearchQuery,
    selectionMode,
    setSelectionMode,
    clearSelection,
    activeView,
    setActiveView,
    privateUnlocked,
    pendingLocalUploadsCount,
    syncingLocalUploads,
    syncLocalUploadsToGmail,
    dismissPendingLocalUploads,
    activeUploadsCount,
  } = useVault();

  const [gmailMenuOpen, setGmailMenuOpen] = useState(false);
  const gmailMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!gmailMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (gmailMenuRef.current && !gmailMenuRef.current.contains(e.target as Node)) {
        setGmailMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [gmailMenuOpen]);

  const uncategorizedCount = publicPhotos.filter((p) => !p.albumId).length;
  const isPrivateView = activeView === 'private';

  const handleToggleSelectMode = () => {
    if (selectionMode) {
      clearSelection();
    } else {
      setSelectionMode(true);
    }
  };

  return (
    <section
      aria-label="Workspace controls"
      className="relative z-30 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2 space-y-3"
    >
      <div className="glass-panel rounded-2xl p-2.5 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left side: Album filter tabs OR Private Vault status */}
        {isPrivateView ? (
          <div className="flex items-center gap-2.5 px-2 py-1 text-xs sm:text-sm font-medium text-black dark:text-white">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Private Personal Vault ·{' '}
              <span className="text-neutral-500 dark:text-neutral-400">
                {privateUnlocked ? `${privatePhotos.length} unlocked` : 'PIN Locked'}
              </span>
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0">
            <button
              type="button"
              onClick={() => {
                setActiveAlbumId('all');
                if (activeView === 'albums') setActiveView('gallery');
              }}
              className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeAlbumId === 'all' && activeView !== 'albums'
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/6 dark:hover:bg-white/10'
              }`}
            >
              All Photos <span className="font-mono-num opacity-75 ml-1">{publicPhotos.length}</span>
            </button>

            {albums.map((album) => {
              const count = publicPhotos.filter((p) => p.albumId === album.id).length;
              const isSelected = activeAlbumId === album.id && activeView !== 'albums';
              return (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => {
                    setActiveAlbumId(album.id);
                    if (activeView === 'albums') setActiveView('gallery');
                  }}
                  className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/6 dark:hover:bg-white/10'
                  }`}
                >
                  <span className="max-w-[140px] inline-block truncate align-bottom">{album.name}</span>
                  <span className="font-mono-num opacity-75 ml-1.5">{count}</span>
                </button>
              );
            })}

            {uncategorizedCount > 0 && albums.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveAlbumId('uncategorized');
                  if (activeView === 'albums') setActiveView('gallery');
                }}
                className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeAlbumId === 'uncategorized' && activeView !== 'albums'
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/6 dark:hover:bg-white/10'
                }`}
              >
                Unsorted <span className="font-mono-num opacity-75 ml-1">{uncategorizedCount}</span>
              </button>
            )}
          </div>
        )}

        {/* Right utilities: Search, Batch Select, Theme Toggle, Gmail Account */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 w-full lg:w-auto">
          {(!isPrivateView || privateUnlocked) && (
            <div className="relative w-full sm:w-48 lg:w-52">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isPrivateView ? 'Search private...' : 'Search photos...'}
                aria-label="Search photographs"
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/12 dark:border-white/15 text-sm text-black dark:text-white placeholder:text-neutral-500 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white transition-shadow"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {(!isPrivateView || privateUnlocked) && (
            <button
              type="button"
              onClick={handleToggleSelectMode}
              aria-pressed={selectionMode}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 h-10 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectionMode
                  ? 'bg-black border-black text-white dark:bg-white dark:border-white dark:text-black'
                  : 'bg-white dark:bg-black border-black/15 dark:border-white/20 text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              <CheckSquare className="w-4 h-4 shrink-0" />
              <span>{selectionMode ? 'Done' : 'Select'}</span>
            </button>
          )}

          <button
            type="button"
            data-sound="custom"
            onClick={toggleSfx}
            aria-label={sfxEnabled ? 'Mute click sound effects' : 'Enable click sound effects'}
            title={sfxEnabled ? 'Click SFX On' : 'Click SFX Off'}
            className="inline-flex items-center justify-center gap-1.5 px-3 h-10 min-w-[40px] rounded-xl bg-white dark:bg-black border border-black/15 dark:border-white/20 text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {sfxEnabled ? (
              <>
                <Volume2 className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline text-xs font-medium">SFX</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-neutral-500 shrink-0" />
                <span className="hidden xl:inline text-xs font-medium text-neutral-500">Muted</span>
              </>
            )}
          </button>

          {/* Gmail Account Connection & Switcher */}
          {user ? (
            <div ref={gmailMenuRef} className="relative pl-2 border-l border-black/12 dark:border-white/15 shrink-0">
              <button
                type="button"
                onClick={() => setGmailMenuOpen((v) => !v)}
                aria-expanded={gmailMenuOpen}
                className="inline-flex items-center gap-2 h-10 px-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-black/10 dark:border-white/15 transition-colors cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Gmail account'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover border border-black/15 dark:border-white/25"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-black dark:bg-white text-white dark:text-black text-[11px] font-semibold flex items-center justify-center">
                    {(user.email || user.displayName || 'G').charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="hidden sm:inline text-xs font-medium text-black dark:text-white max-w-[140px] truncate">
                  {user.email || user.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              </button>

              {gmailMenuOpen && (
                <div className="absolute right-0 top-12 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl glass-panel-strong p-3 shadow-2xl space-y-3 border border-black/15 dark:border-white/20">
                  <div className="space-y-1 pb-2.5 border-b border-black/10 dark:border-white/12">
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-medium">
                      <Mail className="w-3.5 h-3.5" />
                      <span>Connected Gmail Vault</span>
                    </div>
                    <div className="text-sm font-semibold text-black dark:text-white truncate">
                      {user.displayName || 'Gmail Owner'}
                    </div>
                    <div className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
                      {user.email}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 p-2.5">
                      <div className="font-mono-num text-base font-semibold text-black dark:text-white">
                        {publicPhotos.length}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Main Gallery
                      </div>
                    </div>
                    <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 p-2.5">
                      <div className="font-mono-num text-base font-semibold text-black dark:text-white">
                        {privatePhotos.length}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Private Vault
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-neutral-100/80 dark:bg-neutral-900/90 border border-black/8 dark:border-white/10 px-3 py-2 text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    Strict owner-only privacy: only your verified Gmail account can access your photos. Local cache clears automatically on sign-out.
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setGmailMenuOpen(false);
                        void switchGmailAccount();
                      }}
                      disabled={signingIn}
                      className="w-full h-9 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-xs font-medium text-black dark:text-white flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Switch Gmail Account</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setGmailMenuOpen(false);
                        void signOutVault();
                      }}
                      className="w-full h-9 px-3 rounded-xl hover:bg-rose-600/12 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out & Clear Cache</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>{signingIn ? 'Connecting...' : 'Connect Gmail'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Auth Error Banner */}
      {authError && (
        <div className="glass-panel rounded-xl px-4 py-2.5 flex items-center justify-between gap-4 text-xs sm:text-sm text-rose-700 dark:text-rose-300 border-rose-500/35">
          <span>{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            className="text-xs font-medium underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Upload Progress Banner (Visible for Drag-and-Drop & Auto-Sync) */}
      {(activeUploadsCount > 0 || syncingLocalUploads) && (
        <div className="glass-panel rounded-xl px-4 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm text-black dark:text-white">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>
            {syncingLocalUploads
              ? `Saving your uploaded photos permanently to ${user?.email || 'your Gmail account'}...`
              : `Saving ${activeUploadsCount} ${activeUploadsCount === 1 ? 'photo' : 'photos'} permanently to ${user?.email || 'your vault'}... Please wait before reloading.`}
          </span>
        </div>
      )}

      {/* Sync Local Preview Uploads into Connected Gmail */}
      {user && pendingLocalUploadsCount > 0 && (
        <div className="glass-panel rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-black dark:text-white">
            <CloudUpload className="w-4 h-4 shrink-0" />
            <span>
              You uploaded <strong className="font-mono-num">{pendingLocalUploadsCount}</strong>{' '}
              {pendingLocalUploadsCount === 1 ? 'photo' : 'photos'} before connecting Gmail. Save{' '}
              {pendingLocalUploadsCount === 1 ? 'it' : 'them'} to{' '}
              <span className="font-medium">{user.email}</span>?
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void syncLocalUploadsToGmail()}
              disabled={syncingLocalUploads}
              className="px-3.5 h-8 rounded-lg bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              {syncingLocalUploads ? 'Saving to Gmail...' : 'Save to Gmail'}
            </button>
            <button
              type="button"
              onClick={dismissPendingLocalUploads}
              disabled={syncingLocalUploads}
              className="px-2.5 h-8 rounded-lg text-xs text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Subtle Context Strip for Guest Mode */}
      {!isCloudMode && (
        <div className="px-1 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
          <span>
            Connect your Gmail account so every uploaded photo and your PIN-locked Private Vault are automatically saved and synced to your Gmail.
          </span>
        </div>
      )}
    </section>
  );
}
