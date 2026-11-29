import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  ImageOff,
  Lock,
  Pause,
  Play,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { formatBytes, formatDateShort } from '../lib/imagePipeline';
import type { AlbumRecord, PhotoRecord } from '../types';

interface CylindricalCarouselProps {
  photos: PhotoRecord[];
  albums: AlbumRecord[];
  selectedIds: Set<string>;
  selectionMode: boolean;
  onToggleSelect: (id: string) => void;
  onInspect: (photo: PhotoRecord) => void;
  onDownload: (photo: PhotoRecord) => void;
  onDelete: (photoId: string) => void;
  onTogglePrivate?: (photoId: string, makePrivate: boolean) => void;
  isPrivateVault?: boolean;
  onOpenUpload: () => void;
  heading?: string;
  subtitle?: string;
}

export function CylindricalCarousel({
  photos,
  albums,
  selectedIds,
  selectionMode,
  onToggleSelect,
  onInspect,
  onDownload,
  onDelete,
  onTogglePrivate,
  isPrivateVault = false,
  onOpenUpload,
  heading = '3D Cylindrical Gallery',
  subtitle = 'Drag, swipe, or click any floating frame to orbit your high-resolution collection.',
}: CylindricalCarouselProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(1180);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragAngleOffset, setDragAngleOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [autoDrift, setAutoDrift] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set());

  const dragStartRef = useRef<{ x: number; moved: boolean }>({ x: 0, moved: false });
  const isCenterHoveredRef = useRef(false);
  const hoverRawX = useMotionValue(0);
  const hoverRawY = useMotionValue(0);
  const hoverRawScale = useMotionValue(1.01);
  const hoverX = useSpring(hoverRawX, { stiffness: 250, damping: 24 });
  const hoverY = useSpring(hoverRawY, { stiffness: 250, damping: 24 });
  const hoverScale = useSpring(hoverRawScale, { stiffness: 250, damping: 24 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setStageWidth(el.clientWidth || 1180);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const count = photos.length;
  const safeActiveIndex = count > 0 ? ((activeIndex % count) + count) % count : 0;

  useEffect(() => {
    setConfirmDeleteId(null);
    isCenterHoveredRef.current = false;
    hoverRawX.set(0);
    hoverRawY.set(0);
    hoverRawScale.set(1.01);
  }, [safeActiveIndex, count, hoverRawX, hoverRawY, hoverRawScale]);

  const stepBy = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      setActiveIndex((prev) => prev + delta);
    },
    [count]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        stepBy(1);
      } else if (e.key === 'ArrowLeft') {
        stepBy(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepBy]);

  useEffect(() => {
    if (!autoDrift || count <= 1 || isDragging) return;
    const timer = window.setInterval(() => {
      if (isCenterHoveredRef.current) return;
      setActiveIndex((prev) => prev + 1);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [autoDrift, count, isDragging]);

  const albumMap = useMemo(() => {
    const map = new Map<string, string>();
    albums.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [albums]);

  if (count === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="glass-panel rounded-3xl p-10 space-y-4">
          <h2 className="text-2xl font-display font-semibold text-black dark:text-white">
            Your 3D Cylindrical Stage Awaits
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
            Drag and drop photographs anywhere on this page or upload high-resolution images to orbit them in 3D space.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload Your First Photos
          </button>
        </div>
      </div>
    );
  }

  // Compact 3D cylinder section with large, bold picture frames inside
  const isCompact = stageWidth < 640;
  const isMedium = stageWidth >= 640 && stageWidth < 1024;

  const cardWidth = isCompact
    ? Math.min(315, stageWidth - 34)
    : isMedium
    ? Math.min(410, Math.round(stageWidth * 0.56))
    : Math.min(490, Math.round(stageWidth * 0.42));

  const cardHeight = isCompact
    ? Math.round(cardWidth * 0.94)
    : isMedium
    ? Math.round(cardWidth * 0.85)
    : Math.round(cardWidth * 0.82);

  const effectiveSlots = Math.max(count, 6);
  const angleStep = 360 / effectiveSlots;
  const rawRadius = Math.round(
    (cardWidth + (isCompact ? 26 : 52)) / (2 * Math.tan(Math.PI / effectiveSlots))
  );
  const radius = Math.max(
    isCompact ? 250 : 440,
    Math.min(rawRadius, isCompact ? 410 : 760)
  );

  const stageHeight = isCompact
    ? Math.max(380, cardHeight + 76)
    : isMedium
    ? Math.max(430, cardHeight + 84)
    : Math.min(500, Math.max(450, cardHeight + 86));

  const targetCylinderRotation = -activeIndex * angleStep + dragAngleOffset;
  const activePhoto = photos[safeActiveIndex];
  const activeAlbumName = activePhoto?.albumId ? albumMap.get(activePhoto.albumId) : undefined;
  const isActiveSelected = activePhoto ? selectedIds.has(activePhoto.id) : false;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    if (Math.abs(dx) > 6) {
      dragStartRef.current.moved = true;
    }
    const degreesPerPixel = 0.14;
    setDragAngleOffset(dx * degreesPerPixel);
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    const threshold = angleStep * 0.28;
    if (dragAngleOffset <= -threshold) {
      const steps = Math.max(1, Math.round(Math.abs(dragAngleOffset) / angleStep));
      setActiveIndex((prev) => prev + steps);
    } else if (dragAngleOffset >= threshold) {
      const steps = Math.max(1, Math.round(Math.abs(dragAngleOffset) / angleStep));
      setActiveIndex((prev) => prev - steps);
    }
    setDragAngleOffset(0);
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 22) {
      stepBy(e.deltaX > 0 ? 1 : -1);
    }
  };

  const rotateToIndex = (targetIdx: number) => {
    if (count <= 1) return;
    let diff = targetIdx - safeActiveIndex;
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
    setActiveIndex((prev) => prev + diff);
  };

  return (
    <section
      aria-label={heading}
      className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-8"
    >
      {/* Editorial Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-semibold tracking-tight text-black dark:text-white">
            {heading}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoDrift((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              autoDrift
                ? 'bg-black border-black text-white dark:bg-white dark:border-white dark:text-black'
                : 'glass-panel text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
          >
            {autoDrift ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoDrift ? 'Pause Orbit' : 'Auto Orbit'}</span>
          </button>

          <div className="flex items-center gap-1 glass-panel rounded-xl p-1">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              aria-label="Previous photograph"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono-num text-xs text-neutral-700 dark:text-neutral-300 px-2 select-none">
              {String(safeActiveIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => stepBy(1)}
              aria-label="Next photograph"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Expanded 3D Curved Cylindrical Viewport */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className={`relative w-full overflow-hidden rounded-3xl glass-panel select-none touch-pan-y transition-[height] duration-300 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ height: stageHeight }}
      >
        {/* Side quick-orbit arrows on larger screens */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                stepBy(-1);
              }}
              aria-label="Orbit left"
              className="hidden md:flex absolute left-5 top-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-full glass-panel-strong items-center justify-center text-black dark:text-white hover:scale-105 transition-transform cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                stepBy(1);
              }}
              aria-label="Orbit right"
              className="hidden md:flex absolute right-5 top-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-full glass-panel-strong items-center justify-center text-black dark:text-white hover:scale-105 transition-transform cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        <div className="stage-3d w-full h-full flex items-center justify-center">
          <motion.div
            className="preserve-3d relative"
            style={{ width: cardWidth, height: cardHeight }}
            animate={{
              rotateY: targetCylinderRotation,
              z: -radius + (isCompact ? 48 : 90),
            }}
            transition={
              isDragging
                ? { type: 'tween', duration: 0.04 }
                : { type: 'spring', stiffness: 110, damping: 22, mass: 0.95 }
            }
          >
            {photos.map((photo, idx) => {
              const cardAngle = idx * angleStep;
              let relativeSteps = idx - safeActiveIndex;
              if (relativeSteps > count / 2) relativeSteps -= count;
              if (relativeSteps < -count / 2) relativeSteps += count;
              const isFront = idx === safeActiveIndex;
              const absSteps = Math.abs(relativeSteps);
              const opacity = Math.max(0.3, 1 - absSteps * 0.2);
              const isSelected = selectedIds.has(photo.id);
              const floatDuration = 5.4 + (idx % 4) * 0.65;
              const floatDelay = -(idx * 0.9);

              return (
                <div
                  key={photo.id}
                  className="preserve-3d backface-visible absolute inset-0"
                  style={{
                    transform: `rotateY(${cardAngle}deg) translateZ(${radius}px)`,
                  }}
                >
                  <div
                    className="w-full h-full ambient-float"
                    style={{
                      animationDuration: `${floatDuration}s`,
                      animationDelay: `${floatDelay}s`,
                    }}
                  >
                    <motion.div
                      onPointerMove={(e) => {
                        if (!isFront || e.pointerType === 'touch') return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const rx = (e.clientX - rect.left) / rect.width - 0.5;
                        const ry = (e.clientY - rect.top) / rect.height - 0.5;
                        isCenterHoveredRef.current = true;
                        hoverRawX.set(rx * 12);
                        hoverRawY.set(ry * 8 - 6);
                        hoverRawScale.set(1.03);
                      }}
                      onPointerLeave={() => {
                        if (isFront) {
                          isCenterHoveredRef.current = false;
                          hoverRawX.set(0);
                          hoverRawY.set(0);
                          hoverRawScale.set(1.01);
                        }
                      }}
                      style={
                        isFront
                          ? { x: hoverX, y: hoverY, scale: hoverScale }
                          : undefined
                      }
                      animate={
                        isFront
                          ? { opacity }
                          : { opacity, scale: 0.9, x: 0, y: 0 }
                      }
                      transition={{ type: 'spring', stiffness: 250, damping: 24 }}
                      onClick={() => {
                        if (dragStartRef.current.moved) return;
                        if (isFront) {
                          if (selectionMode) {
                            onToggleSelect(photo.id);
                          } else {
                            onInspect(photo);
                          }
                        } else {
                          rotateToIndex(idx);
                        }
                      }}
                      className={`relative w-full h-full rounded-2xl p-[2px] glass-panel-strong photo-stage-frame glass-card-shadow cursor-pointer transition-colors ${
                        isSelected
                          ? 'ring-2 ring-black ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-black'
                          : isFront
                          ? 'dark:ring-1 dark:ring-white/40'
                          : ''
                      }`}
                    >
                      {/* Selection Toggle on Card */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSelect(photo.id);
                        }}
                        aria-label={isSelected ? `Deselect ${photo.title}` : `Select ${photo.title}`}
                        className={`absolute top-3.5 left-3.5 z-20 w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-black text-white dark:bg-white dark:text-black shadow-md'
                            : isFront || selectionMode
                            ? 'bg-black/75 text-white border border-white/30 hover:bg-black/90'
                            : 'opacity-0 pointer-events-none'
                        }`}
                      >
                        {isSelected ? (
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        ) : (
                          <span className="w-3.5 h-3.5 rounded-[4px] border border-white/80" />
                        )}
                      </button>

                      <div className="relative w-full h-full rounded-[12px] overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                        {!brokenIds.has(photo.id) ? (
                          <img
                            src={photo.previewDataUrl}
                            alt={photo.title}
                            draggable={false}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenIds((prev) => new Set(prev).add(photo.id))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-neutral-500 dark:text-neutral-400">
                            <ImageOff className="w-6 h-6" />
                            <span className="text-xs font-medium text-center">{photo.title}</span>
                          </div>
                        )}

                        <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 bg-gradient-to-t from-black/85 via-black/35 to-transparent text-white">
                          <div className="text-sm sm:text-base font-medium truncate">{photo.title}</div>
                          <div className="text-[11px] sm:text-xs text-white/75 font-mono-num mt-0.5">
                            {photo.width}×{photo.height} · {formatBytes(photo.originalSizeBytes)}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                </div>
              );
            })}
          </motion.div>
        </div>
      </div>

      {/* Active Spotlight Action & Metadata Bar */}
      {activePhoto && (
        <div className="max-w-[1440px] mx-auto mt-4 glass-panel rounded-2xl px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-display font-semibold text-black dark:text-white truncate">
              {activePhoto.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-600 dark:text-neutral-400 mt-1">
              <span className="font-mono-num">
                {activePhoto.width} × {activePhoto.height} px
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{formatBytes(activePhoto.originalSizeBytes)}</span>
              {activeAlbumName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeAlbumName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{formatDateShort(activePhoto.createdAtMs)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onInspect(activePhoto)}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Expand className="w-4 h-4 shrink-0" />
              <span>Inspect HD</span>
            </button>

            <button
              type="button"
              onClick={() => onDownload(activePhoto)}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download</span>
            </button>

            {onTogglePrivate && (
              <button
                type="button"
                onClick={() => onTogglePrivate(activePhoto.id, !isPrivateVault)}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                {isPrivateVault ? <Unlock className="w-4 h-4 shrink-0" /> : <Lock className="w-4 h-4 shrink-0" />}
                <span>{isPrivateVault ? 'Move to Main' : 'Move to Private'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleSelect(activePhoto.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                isActiveSelected
                  ? 'bg-black border-black text-white dark:bg-white dark:border-white dark:text-black'
                  : 'bg-white dark:bg-black border-black/15 dark:border-white/20 text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{isActiveSelected ? 'Selected' : 'Select'}</span>
            </button>

            {confirmDeleteId === activePhoto.id ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(activePhoto.id);
                  setConfirmDeleteId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                Confirm Remove
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activePhoto.id)}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-black hover:bg-rose-600 hover:text-white hover:border-rose-600 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick Index Scrubber */}
      {count > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
          {photos.map((photo, idx) => {
            const active = idx === safeActiveIndex;
            return (
              <button
                key={photo.id}
                type="button"
                onClick={() => rotateToIndex(idx)}
                aria-label={`Jump to ${photo.title}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  active
                    ? 'w-8 bg-black dark:bg-white'
                    : 'w-2 bg-neutral-400/50 dark:bg-neutral-700 hover:bg-neutral-500'
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
