import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import {
  Check,
  Download,
  Expand,
  FolderInput,
  ImageOff,
  Lock,
  Trash2,
  Unlock,
} from 'lucide-react';
import { formatBytes } from '../lib/imagePipeline';
import type { AlbumRecord, PhotoRecord } from '../types';

interface FloatingPhotoCardProps {
  photo: PhotoRecord;
  index: number;
  albums: AlbumRecord[];
  albumName?: string;
  selected: boolean;
  selectionMode: boolean;
  onToggleSelect: (id: string) => void;
  onInspect: (photo: PhotoRecord) => void;
  onDownload: (photo: PhotoRecord) => void;
  onDelete: (photoId: string) => void;
  onMoveToAlbum: (photoId: string, albumId: string) => void;
  onTogglePrivate?: (photoId: string, makePrivate: boolean) => void;
  isPrivateCard?: boolean;
  compact?: boolean;
}

export const FloatingPhotoCard = React.memo(function FloatingPhotoCard({
  photo,
  index,
  albums,
  albumName,
  selected,
  selectionMode,
  onToggleSelect,
  onInspect,
  onDownload,
  onDelete,
  onMoveToAlbum,
  onTogglePrivate,
  isPrivateCard = false,
  compact = false,
}: FloatingPhotoCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [imgError, setImgError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAlbumMenu, setShowAlbumMenu] = useState(false);
  const [isActiveTouch, setIsActiveTouch] = useState(false);

  // Magnetic spring lift physics
  const magX = useMotionValue(0);
  const magY = useMotionValue(0);
  const springX = useSpring(magX, { stiffness: 260, damping: 22, mass: 0.5 });
  const springY = useSpring(magY, { stiffness: 260, damping: 22, mass: 0.5 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    magX.set(relX * 14);
    magY.set(relY * 10 - 8);
  };

  const handlePointerLeave = () => {
    magX.set(0);
    magY.set(0);
    setConfirmDelete(false);
    setShowAlbumMenu(false);
  };

  // Deterministic staggered ambient float timings
  const floatDuration = 5.6 + (index % 5) * 0.65;
  const floatDelay = -((index * 1.15) % 5.5);

  const handleCardClick = () => {
    if (selectionMode) {
      onToggleSelect(photo.id);
    } else {
      onInspect(photo);
    }
  };

  return (
    <div
      className="ambient-float"
      style={{
        animationDuration: `${floatDuration}s`,
        animationDelay: `${floatDelay}s`,
      }}
    >
      <motion.article
        ref={cardRef}
        style={{ x: springX, y: springY }}
        whileHover={{ scale: 1.028 }}
        whileTap={{ scale: 0.99 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onTouchStart={() => setIsActiveTouch(true)}
        className={`group relative rounded-2xl p-2.5 glass-panel photo-card-frame glass-card-shadow transition-colors ${
          selected
            ? 'ring-2 ring-black ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-black bg-black/5 dark:bg-white/10'
            : 'dark:hover:border-white/35'
        }`}
      >
        {/* Selection Checkbox */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(photo.id);
          }}
          aria-label={selected ? `Deselect ${photo.title}` : `Select ${photo.title}`}
          aria-pressed={selected}
          className={`absolute top-4 left-4 z-20 w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
            selected
              ? 'bg-black text-white dark:bg-white dark:text-black shadow-md opacity-100 scale-100'
              : selectionMode
              ? 'bg-black/75 text-white border border-white/35 opacity-100'
              : 'bg-black/70 text-white border border-white/25 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          {selected ? <Check className="w-4 h-4 stroke-[2.5]" /> : <span className="w-3.5 h-3.5 rounded-[4px] border border-white/80" />}
        </button>

        {/* Image Stage */}
        <div
          onClick={handleCardClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleCardClick();
            }
          }}
          className="relative overflow-hidden rounded-[12px] photo-image-frame bg-neutral-100 dark:bg-neutral-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
          style={{
            aspectRatio: compact
              ? '4 / 3'
              : `${Math.max(0.65, Math.min(1.65, photo.width / Math.max(photo.height, 1)))}`,
          }}
        >
          {!imgError ? (
            <img
              src={photo.previewDataUrl}
              alt={photo.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full min-h-[180px] flex flex-col items-center justify-center gap-2 p-4 bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300">
              <ImageOff className="w-6 h-6 opacity-70" />
              <span className="text-xs font-medium text-center line-clamp-2">{photo.title}</span>
            </div>
          )}

          {/* Measured contrast scrim on hover/touch for quick actions */}
          <div
            className={`absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-end justify-end gap-1.5 transition-opacity duration-200 ${
              isActiveTouch || showAlbumMenu || confirmDelete
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspect(photo);
              }}
              aria-label={`Inspect ${photo.title}`}
              title="Inspect fullscreen"
              className="w-9 h-9 rounded-lg bg-black/65 hover:bg-black/90 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Expand className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDownload(photo);
              }}
              aria-label={`Download ${photo.title}`}
              title="Download original"
              className="w-9 h-9 rounded-lg bg-black/65 hover:bg-black/90 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>

            {!isPrivateCard && (
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDelete(false);
                    setShowAlbumMenu((v) => !v);
                  }}
                  aria-label={`Move ${photo.title} to album`}
                  title="Move to album"
                  className="w-9 h-9 rounded-lg bg-black/65 hover:bg-black/90 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <FolderInput className="w-4 h-4" />
                </button>

                {showAlbumMenu && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 bottom-11 z-30 w-48 rounded-xl glass-panel-strong p-1.5 shadow-xl text-left"
                  >
                    <div className="px-2.5 py-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Move to album
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveToAlbum(photo.id, '');
                        setShowAlbumMenu(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        photo.albumId === ''
                          ? 'bg-black text-white dark:bg-white dark:text-black'
                          : 'text-neutral-700 dark:text-neutral-200 hover:bg-black/6 dark:hover:bg-white/10'
                      }`}
                    >
                      Unsorted
                    </button>
                    {albums.map((album) => (
                      <button
                        key={album.id}
                        type="button"
                        onClick={() => {
                          onMoveToAlbum(photo.id, album.id);
                          setShowAlbumMenu(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs truncate transition-colors cursor-pointer ${
                          photo.albumId === album.id
                            ? 'bg-black text-white dark:bg-white dark:text-black'
                            : 'text-neutral-700 dark:text-neutral-200 hover:bg-black/6 dark:hover:bg-white/10'
                        }`}
                      >
                        {album.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {onTogglePrivate && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAlbumMenu(false);
                  setConfirmDelete(false);
                  onTogglePrivate(photo.id, !isPrivateCard);
                }}
                aria-label={isPrivateCard ? `Move ${photo.title} to Main Gallery` : `Move ${photo.title} to Private Vault`}
                title={isPrivateCard ? 'Move to Main Gallery' : 'Move to Private Vault'}
                className="w-9 h-9 rounded-lg bg-black/65 hover:bg-black/90 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                {isPrivateCard ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              </button>
            )}

            {confirmDelete ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(photo.id);
                  setConfirmDelete(false);
                }}
                className="px-2.5 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                Confirm
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAlbumMenu(false);
                  setConfirmDelete(true);
                }}
                aria-label={`Remove ${photo.title}`}
                title="Remove photo"
                className="w-9 h-9 rounded-lg bg-black/65 hover:bg-rose-600 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Clean Unboxed Metadata (Zero-Pill Discipline) */}
        <div className="pt-2.5 px-1 pb-0.5 space-y-1">
          <h3 className="text-sm font-medium text-black dark:text-white truncate">
            {photo.title}
          </h3>
          <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 truncate">
            <span className="font-mono-num shrink-0">
              {photo.width}×{photo.height}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num shrink-0">{formatBytes(photo.originalSizeBytes)}</span>
            {albumName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{albumName}</span>
              </>
            )}
          </div>
        </div>
      </motion.article>
    </div>
  );
});
