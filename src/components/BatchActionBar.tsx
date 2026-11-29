import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckSquare, Download, FolderInput, Loader2, Lock, Trash2, Unlock, X } from 'lucide-react';
import type { AlbumRecord } from '../types';

interface BatchActionBarProps {
  selectedCount: number;
  totalVisibleCount: number;
  albums: AlbumRecord[];
  downloadingBatch: boolean;
  isPrivateContext?: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onMoveSelected: (albumId: string) => void;
  onTogglePrivateSelected?: (makePrivate: boolean) => void;
  onDownloadSelected: () => void;
  onDeleteSelected: () => void;
}

export function BatchActionBar({
  selectedCount,
  totalVisibleCount,
  albums,
  downloadingBatch,
  isPrivateContext = false,
  onSelectAll,
  onClear,
  onMoveSelected,
  onTogglePrivateSelected,
  onDownloadSelected,
  onDeleteSelected,
}: BatchActionBarProps) {
  const [showAlbumPicker, setShowAlbumPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <AnimatePresence>
      {selectedCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 28, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 28, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 320, damping: 26 }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl"
        >
          <div className="glass-panel-strong rounded-2xl px-3.5 py-2.5 shadow-2xl flex flex-wrap items-center justify-between gap-2.5 border border-black/20 dark:border-white/25">
            <div className="flex items-center gap-2.5">
              <span className="font-mono-num text-sm font-semibold text-black dark:text-white pl-1">
                {selectedCount} selected
              </span>
              {selectedCount < totalVisibleCount && (
                <button
                  type="button"
                  onClick={onSelectAll}
                  className="inline-flex items-center gap-1 text-xs font-medium text-black dark:text-white underline-offset-2 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>Select all ({totalVisibleCount})</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Batch Move to Album (only in Main Gallery context) */}
              {!isPrivateContext && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(false);
                      setShowAlbumPicker((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FolderInput className="w-4 h-4" />
                    <span>Move</span>
                  </button>

                  {showAlbumPicker && (
                    <div className="absolute bottom-11 right-0 z-50 w-52 glass-panel-strong rounded-xl p-1.5 shadow-2xl">
                      <div className="px-2.5 py-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Assign to album
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onMoveSelected('');
                          setShowAlbumPicker(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-neutral-700 dark:text-neutral-200 hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer"
                      >
                        Unsorted
                      </button>
                      {albums.map((album) => (
                        <button
                          key={album.id}
                          type="button"
                          onClick={() => {
                            onMoveSelected(album.id);
                            setShowAlbumPicker(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-neutral-700 dark:text-neutral-200 hover:bg-black/6 dark:hover:bg-white/10 truncate cursor-pointer"
                        >
                          {album.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Batch Move to Private / Restore to Main */}
              {onTogglePrivateSelected && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    setShowAlbumPicker(false);
                    onTogglePrivateSelected(!isPrivateContext);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isPrivateContext ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  <span>{isPrivateContext ? 'To Main' : 'Private'}</span>
                </button>
              )}

              {/* Batch Download */}
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  setShowAlbumPicker(false);
                  onDownloadSelected();
                }}
                disabled={downloadingBatch}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {downloadingBatch ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {downloadingBatch
                    ? 'Bundling...'
                    : selectedCount > 1
                    ? 'Download ZIP'
                    : 'Download'}
                </span>
              </button>

              {/* Batch Delete */}
              {confirmDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteSelected();
                    setConfirmDelete(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Confirm Delete ({selectedCount})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowAlbumPicker(false);
                    setConfirmDelete(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-rose-600/12 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Remove</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  setShowAlbumPicker(false);
                  onClear();
                }}
                aria-label="Clear selection"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-500 hover:text-black dark:hover:text-white hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
