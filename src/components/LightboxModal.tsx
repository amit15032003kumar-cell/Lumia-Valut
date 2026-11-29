import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  Lock,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatBytes, formatDateShort, triggerBlobDownload } from '../lib/imagePipeline';
import type { AlbumRecord, PhotoRecord } from '../types';

type FilterPresetId =
  | 'original'
  | 'grayscale'
  | 'noir'
  | 'sepia'
  | 'vivid'
  | 'cinema'
  | 'warm'
  | 'frost'
  | 'fade';

interface FilterPreset {
  id: FilterPresetId;
  label: string;
  buildCssFilter: (intensity: number) => string;
  vignetteOpacity?: number;
  tintOverlay?: string;
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'original',
    label: 'Original',
    buildCssFilter: () => 'none',
  },
  {
    id: 'grayscale',
    label: 'Grayscale',
    buildCssFilter: (t) =>
      `grayscale(${Math.round(t * 100)}%) contrast(${lerp(1, 1.08, t).toFixed(2)})`,
  },
  {
    id: 'noir',
    label: 'Noir B&W',
    buildCssFilter: (t) =>
      `grayscale(${Math.round(t * 100)}%) contrast(${lerp(1, 1.36, t).toFixed(2)}) brightness(${lerp(1, 0.94, t).toFixed(2)})`,
    vignetteOpacity: 0.48,
  },
  {
    id: 'sepia',
    label: 'Sepia',
    buildCssFilter: (t) =>
      `sepia(${Math.round(t * 86)}%) contrast(${lerp(1, 1.06, t).toFixed(2)}) brightness(${lerp(1, 0.98, t).toFixed(2)})`,
    vignetteOpacity: 0.25,
  },
  {
    id: 'vivid',
    label: 'Vivid',
    buildCssFilter: (t) =>
      `saturate(${lerp(1, 1.58, t).toFixed(2)}) contrast(${lerp(1, 1.13, t).toFixed(2)}) brightness(${lerp(1, 1.03, t).toFixed(2)})`,
  },
  {
    id: 'cinema',
    label: 'Cinema',
    buildCssFilter: (t) =>
      `contrast(${lerp(1, 1.2, t).toFixed(2)}) saturate(${lerp(1, 0.84, t).toFixed(2)}) sepia(${Math.round(t * 16)}%) brightness(${lerp(1, 0.96, t).toFixed(2)})`,
    vignetteOpacity: 0.42,
    tintOverlay: 'rgba(18, 34, 46, 0.14)',
  },
  {
    id: 'warm',
    label: 'Warm Glow',
    buildCssFilter: (t) =>
      `sepia(${Math.round(t * 32)}%) saturate(${lerp(1, 1.35, t).toFixed(2)}) brightness(${lerp(1, 1.05, t).toFixed(2)})`,
    tintOverlay: 'rgba(255, 168, 76, 0.10)',
  },
  {
    id: 'frost',
    label: 'Cool Frost',
    buildCssFilter: (t) =>
      `saturate(${lerp(1, 0.9, t).toFixed(2)}) hue-rotate(${Math.round(t * 14)}deg) contrast(${lerp(1, 1.1, t).toFixed(2)}) brightness(${lerp(1, 1.04, t).toFixed(2)})`,
    tintOverlay: 'rgba(120, 175, 255, 0.10)',
  },
  {
    id: 'fade',
    label: 'Fade Film',
    buildCssFilter: (t) =>
      `contrast(${lerp(1, 0.86, t).toFixed(2)}) brightness(${lerp(1, 1.08, t).toFixed(2)}) saturate(${lerp(1, 0.86, t).toFixed(2)}) sepia(${Math.round(t * 14)}%)`,
    vignetteOpacity: 0.2,
  },
];

interface LightboxModalProps {
  photo: PhotoRecord | null;
  photos: PhotoRecord[];
  albums: AlbumRecord[];
  onClose: () => void;
  onSelectPhoto: (photo: PhotoRecord) => void;
  onLoadFullImageUrl: (photo: PhotoRecord) => Promise<string>;
  onDownload: (photo: PhotoRecord) => void;
  onDelete: (photoId: string) => void;
  onMoveToAlbum: (photoId: string, albumId: string) => void;
  onTogglePrivate?: (photoId: string, makePrivate: boolean) => void;
  onRenameTitle: (photoId: string, title: string) => Promise<void>;
}

export function LightboxModal({
  photo,
  photos,
  albums,
  onClose,
  onSelectPhoto,
  onLoadFullImageUrl,
  onDownload,
  onDelete,
  onMoveToAlbum,
  onTogglePrivate,
  onRenameTitle,
}: LightboxModalProps) {
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [loadingFull, setLoadingFull] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  // Post-processing filter overlay state
  const [showFilters, setShowFilters] = useState(true);
  const [activeFilterId, setActiveFilterId] = useState<FilterPresetId>('original');
  const [filterIntensity, setFilterIntensity] = useState(100);
  const [comparingOriginal, setComparingOriginal] = useState(false);
  const [exportingFiltered, setExportingFiltered] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const currentIdx = photo ? photos.findIndex((p) => p.id === photo.id) : -1;

  useEffect(() => {
    if (!photo) return;
    setZoomed(false);
    setConfirmDelete(false);
    setEditingTitle(false);
    setTitleDraft(photo.title);
    setFullUrl(null);
    setActiveFilterId('original');
    setFilterIntensity(100);
    setComparingOriginal(false);

    let revoked = false;
    let objectUrlToRevoke: string | null = null;
    setLoadingFull(true);

    onLoadFullImageUrl(photo)
      .then((url) => {
        if (revoked) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        if (url.startsWith('blob:')) objectUrlToRevoke = url;
        setFullUrl(url);
      })
      .catch(() => {
        // Preview fallback remains visible
      })
      .finally(() => {
        if (!revoked) setLoadingFull(false);
      });

    return () => {
      revoked = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [photo, onLoadFullImageUrl]);

  useEffect(() => {
    if (!photo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingTitle) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && currentIdx >= 0 && currentIdx < photos.length - 1) {
        onSelectPhoto(photos[currentIdx + 1]);
      } else if (e.key === 'ArrowLeft' && currentIdx > 0) {
        onSelectPhoto(photos[currentIdx - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photo, currentIdx, photos, onClose, onSelectPhoto, editingTitle]);

  const activePreset = useMemo(
    () => FILTER_PRESETS.find((f) => f.id === activeFilterId) ?? FILTER_PRESETS[0],
    [activeFilterId]
  );

  const intensityRatio = filterIntensity / 100;
  const isFilterActive = activeFilterId !== 'original' && filterIntensity > 0;
  const effectiveCssFilter =
    !comparingOriginal && isFilterActive
      ? activePreset.buildCssFilter(intensityRatio)
      : 'none';

  const handleSaveTitle = async () => {
    if (!photo) return;
    if (titleDraft.trim() && titleDraft.trim() !== photo.title) {
      await onRenameTitle(photo.id, titleDraft.trim());
    }
    setEditingTitle(false);
  };

  const handleDownloadFiltered = async () => {
    if (!photo || !imgRef.current || !isFilterActive) return;
    setExportingFiltered(true);
    try {
      const sourceImg = imgRef.current;
      const w = sourceImg.naturalWidth || photo.width || 1200;
      const h = sourceImg.naturalHeight || photo.height || 900;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.filter = activePreset.buildCssFilter(intensityRatio);
      ctx.drawImage(sourceImg, 0, 0, w, h);
      ctx.filter = 'none';

      if (activePreset.tintOverlay) {
        ctx.fillStyle = activePreset.tintOverlay;
        ctx.globalAlpha = intensityRatio;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }

      if (activePreset.vignetteOpacity) {
        const grad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.28,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.72
        );
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${(activePreset.vignetteOpacity * intensityRatio).toFixed(2)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (blob) {
        const baseName = photo.fileName.replace(/\.[^/.]+$/, '');
        triggerBlobDownload(blob, `${baseName}-${activePreset.id}.jpg`);
      }
    } catch {
      onDownload(photo);
    } finally {
      setExportingFiltered(false);
    }
  };

  return (
    <AnimatePresence>
      {photo && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-3 sm:p-5 gap-2.5"
        >
          {/* Top bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-3 text-white max-w-[1440px] w-full mx-auto shrink-0"
          >
            <div className="min-w-0 flex items-center gap-2">
              {editingTitle ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSaveTitle();
                      if (e.key === 'Escape') setEditingTitle(false);
                    }}
                    autoFocus
                    className="h-9 px-3 rounded-lg bg-white/12 border border-white/30 text-sm text-white focus:outline-none focus:ring-2 focus:ring-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveTitle()}
                    aria-label="Save title"
                    className="w-9 h-9 rounded-lg bg-white hover:bg-neutral-200 text-black flex items-center justify-center cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <h2 className="text-base sm:text-lg font-display font-semibold truncate">
                    {photo.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(true)}
                    aria-label="Rename photo"
                    className="w-8 h-8 rounded-lg hover:bg-white/12 flex items-center justify-center text-white/75 hover:text-white cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              {loadingFull && (
                <span className="inline-flex items-center gap-1 text-xs text-white/65 ml-1 shrink-0">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="hidden sm:inline">Loading full resolution</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-pressed={showFilters}
                className={`inline-flex items-center gap-1.5 px-3 h-9 sm:h-10 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  showFilters || isFilterActive
                    ? 'bg-white text-black'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {isFilterActive ? `Filter: ${activePreset.label}` : 'Filters'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
              >
                {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close fullscreen viewer"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Image Stage with Post-Processing Overlay */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
            {currentIdx > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPhoto(photos[currentIdx - 1]);
                }}
                aria-label="Previous photo"
                className="absolute left-2 sm:left-4 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/14 hover:bg-white/24 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <motion.div
              key={photo.id}
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((z) => !z);
              }}
              animate={{ scale: zoomed ? 1.65 : 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              className={`relative inline-flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl select-none ${
                zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            >
              <img
                ref={imgRef}
                src={fullUrl || photo.previewDataUrl}
                alt={photo.title}
                referrerPolicy="no-referrer"
                style={{ filter: effectiveCssFilter }}
                className="max-h-[58vh] sm:max-h-[62vh] max-w-[90vw] object-contain block transition-[filter] duration-150"
              />

              {/* Post-processing color tint overlay */}
              {!comparingOriginal && isFilterActive && activePreset.tintOverlay && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: activePreset.tintOverlay,
                    opacity: intensityRatio,
                    mixBlendMode: 'soft-light',
                  }}
                />
              )}

              {/* Post-processing vignette overlay */}
              {!comparingOriginal && isFilterActive && activePreset.vignetteOpacity && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle at center, transparent 42%, rgba(0,0,0,${(
                      activePreset.vignetteOpacity * intensityRatio
                    ).toFixed(2)}) 100%)`,
                  }}
                />
              )}

              {/* Subtle live comparison indicator when holding Compare */}
              {comparingOriginal && (
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 text-white text-xs font-medium pointer-events-none">
                  Original
                </div>
              )}
            </motion.div>

            {currentIdx >= 0 && currentIdx < photos.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPhoto(photos[currentIdx + 1]);
                }}
                aria-label="Next photo"
                className="absolute right-2 sm:right-4 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/14 hover:bg-white/24 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Post-Processing Filter Overlay Dock */}
          {showFilters && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-[1440px] w-full mx-auto rounded-2xl bg-neutral-950/95 border border-white/15 px-3.5 sm:px-5 py-3 text-white space-y-2.5 shrink-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
                  {FILTER_PRESETS.map((preset) => {
                    const active = activeFilterId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setActiveFilterId(preset.id);
                          if (preset.id !== 'original' && filterIntensity === 0) {
                            setFilterIntensity(100);
                          }
                        }}
                        className={`px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-black'
                            : 'bg-white/10 text-white/80 hover:bg-white/18 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {isFilterActive && (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <label className="flex items-center gap-2 text-xs text-white/75">
                      <span className="whitespace-nowrap">Strength</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={filterIntensity}
                        onChange={(e) => setFilterIntensity(Number(e.target.value))}
                        aria-label="Filter strength"
                        className="w-24 sm:w-28 accent-white cursor-pointer h-1.5"
                      />
                      <span className="font-mono-num w-8 text-right">{filterIntensity}%</span>
                    </label>

                    <button
                      type="button"
                      onPointerDown={() => setComparingOriginal(true)}
                      onPointerUp={() => setComparingOriginal(false)}
                      onPointerLeave={() => setComparingOriginal(false)}
                      onPointerCancel={() => setComparingOriginal(false)}
                      title="Hold to preview original photo"
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-white/12 hover:bg-white/22 text-xs font-medium text-white whitespace-nowrap cursor-pointer select-none"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Compare</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveFilterId('original');
                        setFilterIntensity(100);
                      }}
                      title="Reset filter"
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white/80 hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bottom Metadata & Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-[1440px] w-full mx-auto rounded-2xl bg-neutral-950/95 border border-white/15 px-4 sm:px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-white shrink-0"
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/75">
              <span className="font-mono-num">
                {photo.width} × {photo.height} px
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{formatBytes(photo.originalSizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[200px]">{photo.fileName}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDateShort(photo.createdAtMs)}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!photo.isPrivate && (
                <select
                  value={photo.albumId}
                  onChange={(e) => onMoveToAlbum(photo.id, e.target.value)}
                  aria-label="Assign photo to album"
                  className="h-9 px-3 rounded-xl bg-black border border-white/20 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-white cursor-pointer"
                >
                  <option value="" className="bg-black text-white">
                    Unsorted
                  </option>
                  {albums.map((a) => (
                    <option key={a.id} value={a.id} className="bg-black text-white">
                      {a.name}
                    </option>
                  ))}
                </select>
              )}

              {onTogglePrivate && (
                <button
                  type="button"
                  onClick={() => {
                    onTogglePrivate(photo.id, !photo.isPrivate);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white/12 hover:bg-white/22 text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  {photo.isPrivate ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  <span>{photo.isPrivate ? 'Move to Main' : 'Move to Private'}</span>
                </button>
              )}

              {isFilterActive && (
                <button
                  type="button"
                  disabled={exportingFiltered}
                  onClick={() => void handleDownloadFiltered()}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-white/16 hover:bg-white/26 border border-white/25 text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{exportingFiltered ? 'Saving...' : `Save ${activePreset.label}`}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onDownload(photo)}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-white hover:bg-neutral-200 text-xs font-medium text-black transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Original</span>
              </button>

              {confirmDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(photo.id);
                    onClose();
                  }}
                  className="px-3.5 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white cursor-pointer"
                >
                  Confirm Remove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white/12 hover:bg-rose-600 text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
