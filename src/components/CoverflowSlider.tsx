import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useMotionValue, useScroll, useSpring } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  ImageOff,
  Lock,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes, formatDateShort } from '../lib/imagePipeline';
import type { AlbumRecord, PhotoRecord } from '../types';

interface CoverflowSliderProps {
  photos: PhotoRecord[];
  albums: AlbumRecord[];
  selectedIds: Set<string>;
  selectionMode: boolean;
  onToggleSelect: (id: string) => void;
  onInspect: (photo: PhotoRecord) => void;
  onDownload: (photo: PhotoRecord) => void;
  onDelete: (photoId: string) => void;
  onTogglePrivate?: (photoId: string, makePrivate: boolean) => void;
  onOpenUpload: () => void;
}

export function CoverflowSlider(props: CoverflowSliderProps) {
  if (props.photos.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="glass-panel rounded-3xl p-10 space-y-4">
          <h2 className="text-2xl font-display font-semibold text-black dark:text-white">
            No Photos in 3D Coverflow Yet
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
            Upload photographs to experience the scroll-driven 3D coverflow swipe slider.
          </p>
          <button
            type="button"
            onClick={props.onOpenUpload}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload Photos
          </button>
        </div>
      </div>
    );
  }

  return <CoverflowStage {...props} />;
}

function CoverflowStage({
  photos,
  albums,
  selectedIds,
  selectionMode,
  onToggleSelect,
  onInspect,
  onDownload,
  onDelete,
  onTogglePrivate,
}: CoverflowSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const count = photos.length;
  const maxIndex = Math.max(0, count - 1);

  const [continuousIndex, setContinuousIndex] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set());
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipeDeltaIndex, setSwipeDeltaIndex] = useState(0);
  const swipeStartRef = useRef<{ x: number; moved: boolean }>({ x: 0, moved: false });
  const lastScrollIdxRef = useRef(0);
  const hoverRawX = useMotionValue(0);
  const hoverRawY = useMotionValue(0);
  const hoverRawScale = useMotionValue(1);
  const hoverX = useSpring(hoverRawX, { stiffness: 280, damping: 24 });
  const hoverY = useSpring(hoverRawY, { stiffness: 280, damping: 24 });
  const hoverScale = useSpring(hoverRawScale, { stiffness: 280, damping: 24 });

  // Scroll-driven animation progress across the vertical coverflow track (always hydrated)
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start 150px', 'end end'],
  });
  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 150,
    damping: 26,
    mass: 0.45,
  });

  useEffect(() => {
    const unsubscribe = smoothScrollProgress.on('change', (latest) => {
      if (maxIndex === 0) {
        if (lastScrollIdxRef.current !== 0) {
          lastScrollIdxRef.current = 0;
          setContinuousIndex(0);
        }
        return;
      }
      const next = Math.max(0, Math.min(maxIndex, latest * maxIndex));
      if (
        Math.abs(next - lastScrollIdxRef.current) < 0.0025 &&
        next !== 0 &&
        next !== maxIndex
      ) {
        return;
      }
      lastScrollIdxRef.current = next;
      setContinuousIndex(next);
    });
    return () => unsubscribe();
  }, [smoothScrollProgress, maxIndex]);

  const effectiveIndex = Math.max(0, Math.min(maxIndex, continuousIndex + swipeDeltaIndex));
  const activeIndex = Math.round(effectiveIndex);

  useEffect(() => {
    setConfirmDeleteId(null);
    hoverRawX.set(0);
    hoverRawY.set(0);
    hoverRawScale.set(1);
  }, [activeIndex, count, hoverRawX, hoverRawY, hoverRawScale]);

  const scrollToPhotoIndex = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(maxIndex, targetIdx));
      const track = trackRef.current;
      if (!track || maxIndex === 0) {
        setContinuousIndex(clamped);
        return;
      }
      const rect = track.getBoundingClientRect();
      const trackTop = window.scrollY + rect.top;
      const startScroll = Math.max(0, trackTop - 150);
      const endScroll = Math.max(startScroll + 1, trackTop + track.offsetHeight - window.innerHeight);
      const targetScrollY = startScroll + (clamped / maxIndex) * (endScroll - startScroll);
      window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
    },
    [maxIndex]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') {
        scrollToPhotoIndex(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        scrollToPhotoIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToPhotoIndex]);

  const albumMap = useMemo(() => {
    const map = new Map<string, string>();
    albums.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [albums]);

  const activePhoto = photos[activeIndex] ?? photos[0];
  const activeAlbumName = activePhoto?.albumId ? albumMap.get(activePhoto.albumId) : undefined;
  const isActiveSelected = activePhoto ? selectedIds.has(activePhoto.id) : false;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input')) {
      return;
    }
    setIsSwiping(true);
    swipeStartRef.current = { x: e.clientX, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSwiping) return;
    const dx = e.clientX - swipeStartRef.current.x;
    if (Math.abs(dx) > 6) {
      swipeStartRef.current.moved = true;
    }
    setSwipeDeltaIndex(-dx / 220);
  };

  const handlePointerUp = () => {
    if (!isSwiping) return;
    const target = Math.round(effectiveIndex);
    setIsSwiping(false);
    setSwipeDeltaIndex(0);
    scrollToPhotoIndex(target);
  };

  const trackHeightVh = count > 1 ? Math.min(340, 130 + count * 36) : 100;

  return (
    <section
      ref={trackRef}
      aria-label="Scroll-Driven 3D Coverflow Slider"
      className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12"
      style={{ minHeight: `${trackHeightVh}vh` }}
    >
      {/* Sticky 3D Coverflow Stage driven by scroll progress AND horizontal swipe */}
      <div className="sticky top-[112px] md:top-[72px] flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-semibold tracking-tight text-black dark:text-white">
              Scroll-Driven 3D Coverflow
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
              Scroll down or swipe horizontally to glide through floating frames in 3D depth.
            </p>
          </div>

          <div className="flex items-center gap-1 glass-panel rounded-xl p-1 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => scrollToPhotoIndex(activeIndex - 1)}
              disabled={activeIndex <= 0}
              aria-label="Previous coverflow photo"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono-num text-xs text-neutral-700 dark:text-neutral-300 px-2.5 select-none whitespace-nowrap">
              {String(activeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => scrollToPhotoIndex(activeIndex + 1)}
              disabled={activeIndex >= maxIndex}
              aria-label="Next coverflow photo"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Coverflow 3D Deck */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative w-full h-[clamp(285px,48vh,455px)] rounded-3xl glass-panel overflow-hidden select-none touch-pan-y ${
            isSwiping ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div className="stage-3d w-full h-full relative flex items-center justify-center">
            {photos.map((photo, idx) => {
              const delta = idx - effectiveIndex;
              const absDelta = Math.abs(delta);
              if (absDelta > 4.5) return null;

              const sign = Math.sign(delta);
              const rotateY = -Math.tanh(delta * 0.9) * 44;
              const translateX = delta * 185 + sign * Math.min(absDelta, 1) * 58;
              const translateZ = 95 - Math.min(absDelta, 3.5) * 105;
              const scale = Math.max(0.68, 1 - absDelta * 0.13);
              const opacity = Math.max(0.18, 1 - absDelta * 0.24);
              const zIndex = Math.round(50 - absDelta * 10);
              const isCenter = idx === activeIndex;
              const isSelected = selectedIds.has(photo.id);
              const floatDuration = 5.4 + (idx % 4) * 0.6;
              const floatDelay = -(idx * 0.85);

              return (
                <div
                  key={photo.id}
                  style={{
                    zIndex,
                    transform: `translate3d(${translateX}px, 0px, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                    opacity,
                    transition: isSwiping ? 'none' : 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                  className="preserve-3d absolute w-[250px] sm:w-[320px] lg:w-[370px] h-[300px] sm:h-[365px] lg:h-[410px]"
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
                        if (!isCenter || e.pointerType === 'touch') return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const rx = (e.clientX - rect.left) / rect.width - 0.5;
                        const ry = (e.clientY - rect.top) / rect.height - 0.5;
                        hoverRawX.set(rx * 14);
                        hoverRawY.set(ry * 10 - 10);
                        hoverRawScale.set(1.035);
                      }}
                      onPointerLeave={() => {
                        if (isCenter) {
                          hoverRawX.set(0);
                          hoverRawY.set(0);
                          hoverRawScale.set(1);
                        }
                      }}
                      style={
                        isCenter
                          ? { x: hoverX, y: hoverY, scale: hoverScale }
                          : undefined
                      }
                      animate={
                        isCenter
                          ? undefined
                          : { x: 0, y: 0, scale: 1 }
                      }
                      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                      onClick={() => {
                        if (swipeStartRef.current.moved) return;
                        if (isCenter) {
                          if (selectionMode) {
                            onToggleSelect(photo.id);
                          } else {
                            onInspect(photo);
                          }
                        } else {
                          scrollToPhotoIndex(idx);
                        }
                      }}
                      className={`relative w-full h-full rounded-2xl p-[2px] glass-panel-strong photo-stage-frame glass-card-shadow cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-black ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-black'
                          : isCenter
                          ? 'dark:ring-1 dark:ring-white/40'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSelect(photo.id);
                        }}
                        aria-label={isSelected ? `Deselect ${photo.title}` : `Select ${photo.title}`}
                        className={`absolute top-4 left-4 z-20 w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-black text-white dark:bg-white dark:text-black shadow-md'
                            : isCenter || selectionMode
                            ? 'bg-black/75 text-white border border-white/30'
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

                        <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/85 via-black/35 to-transparent text-white">
                          <div className="text-sm font-medium truncate">{photo.title}</div>
                          <div className="text-[11px] text-white/75 font-mono-num mt-0.5">
                            {photo.width}×{photo.height} · {formatBytes(photo.originalSizeBytes)}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Coverflow Scrubber Rail */}
          {count > 1 && (
            <div className="absolute inset-x-6 bottom-3.5 z-30 flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={maxIndex}
                step={0.01}
                value={effectiveIndex}
                onChange={(e) => scrollToPhotoIndex(Math.round(Number(e.target.value)))}
                aria-label="Scrub through 3D coverflow"
                className="w-full accent-black dark:accent-white cursor-pointer h-1.5 rounded-full"
              />
            </div>
          )}
        </div>

        {/* Focused Coverflow Caption & Controls */}
        {activePhoto && (
          <div className="glass-panel rounded-2xl px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-display font-semibold text-black dark:text-white truncate">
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
                  onClick={() => onTogglePrivate(activePhoto.id, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs sm:text-sm font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Move to Private</span>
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
      </div>
    </section>
  );
}
