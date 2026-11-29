import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  ImageOff,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes, formatDateShort } from '../lib/imagePipeline';
import type { AlbumRecord, PhotoRecord } from '../types';

interface GenieScrollViewProps {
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

const STICKY_TRIGGER_OFFSET = 150;

/**
 * Computes a smooth 14-point curved Genie bottleneck polygon clip-path.
 * When progress = 0 -> full rectangle.
 * As progress -> 1 -> card curves smoothly into a narrow Genie funnel aimed at its dock slot.
 */
function buildGenieFunnelClip(
  progress: number,
  direction: 'bottom' | 'top',
  dockBias: number
): string {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0.004) {
    return 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
  }

  const steps = 6;
  const leftEdge: string[] = [];
  const rightEdge: string[] = [];

  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const t = direction === 'bottom' ? s : 1 - s;
    const sCurve = t * t * (3 - 2 * t);
    const pinch = p * (0.08 + 0.84 * sCurve);
    const halfWidth = Math.max(3.5, (1 - pinch) * 50);
    const center = Math.max(
      halfWidth + 1,
      Math.min(99 - halfWidth, 50 + dockBias * sCurve * p * 34)
    );

    const yPct = (s * 100).toFixed(2);
    const lx = (center - halfWidth).toFixed(2);
    const rx = (center + halfWidth).toFixed(2);

    leftEdge.push(`${lx}% ${yPct}%`);
    rightEdge.unshift(`${rx}% ${yPct}%`);
  }

  return `polygon(${[...leftEdge, ...rightEdge].join(', ')})`;
}

export function GenieScrollView(props: GenieScrollViewProps) {
  if (props.photos.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="glass-panel rounded-3xl p-10 space-y-4">
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-black dark:text-white">
            Genie Scroll Gallery
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
            Upload photographs to watch them materialize smoothly out of the Genie dock as you scroll.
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

  return <GenieScrollStage {...props} />;
}

function GenieScrollStage({
  photos,
  albums,
  selectedIds,
  selectionMode,
  onToggleSelect,
  onInspect,
  onDownload,
  onDelete,
  onTogglePrivate,
}: GenieScrollViewProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const count = photos.length;
  const maxIndex = Math.max(0, count - 1);

  const [continuousIndex, setContinuousIndex] = useState(0);
  const [autoFlow, setAutoFlow] = useState(false);
  const [minimizedToDock, setMinimizedToDock] = useState(false);
  const [dockTuckProgress, setDockTuckProgress] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set());
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipeDeltaIndex, setSwipeDeltaIndex] = useState(0);
  const [hoveredDockIdx, setHoveredDockIdx] = useState<number | null>(null);
  const swipeStartRef = useRef<{ x: number; moved: boolean }>({ x: 0, moved: false });
  const tuckRafRef = useRef<number>(0);
  const lastScrollIdxRef = useRef(0);

  // Smooth spring-like animation for interactive Minimize-to-Dock / Restore Genie funnel
  useEffect(() => {
    window.cancelAnimationFrame(tuckRafRef.current);
    const target = minimizedToDock ? 1 : 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDockTuckProgress(target);
      return;
    }

    const startVal = dockTuckProgress;
    const startTime = performance.now();
    const duration = 560;

    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setDockTuckProgress(startVal + (target - startVal) * eased);
      if (t < 1) {
        tuckRafRef.current = window.requestAnimationFrame(animate);
      }
    };

    tuckRafRef.current = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(tuckRafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimizedToDock]);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: [`start ${STICKY_TRIGGER_OFFSET}px`, 'end end'],
  });

  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 135,
    damping: 25,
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
  }, [activeIndex, count]);

  const scrollToPhotoIndex = useCallback(
    (targetIdx: number) => {
      setMinimizedToDock(false);
      const clamped = Math.max(0, Math.min(maxIndex, targetIdx));
      const track = trackRef.current;
      if (!track || maxIndex === 0) {
        setContinuousIndex(clamped);
        return;
      }
      const rect = track.getBoundingClientRect();
      const trackTop = window.scrollY + rect.top;
      const startScroll = Math.max(0, trackTop - STICKY_TRIGGER_OFFSET);
      const endScroll = Math.max(startScroll + 1, trackTop + track.offsetHeight - window.innerHeight);
      const targetScrollY = startScroll + (clamped / maxIndex) * (endScroll - startScroll);
      window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
    },
    [maxIndex]
  );

  // Auto Genie flow
  useEffect(() => {
    if (!autoFlow || count <= 1 || isSwiping) return;
    const timer = window.setInterval(() => {
      const next = activeIndex >= maxIndex ? 0 : activeIndex + 1;
      scrollToPhotoIndex(next);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [activeIndex, autoFlow, count, isSwiping, maxIndex, scrollToPhotoIndex]);

  // Keyboard navigation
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
    if ((e.target as HTMLElement).closest('button')) return;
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
    setSwipeDeltaIndex(-dx / 230);
  };

  const handlePointerUp = () => {
    if (!isSwiping) return;
    const target = Math.round(effectiveIndex);
    setIsSwiping(false);
    setSwipeDeltaIndex(0);
    scrollToPhotoIndex(target);
  };

  const trackHeightVh = count > 1 ? Math.min(310, 140 + count * 36) : 95;

  return (
    <section
      ref={trackRef}
      aria-label="Genie Scroll Photo Gallery"
      className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-10"
      style={{ minHeight: `${trackHeightVh}vh` }}
    >
      <div className="sticky top-[112px] md:top-[72px] flex flex-col gap-3">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-display font-semibold tracking-tight text-black dark:text-white">
              Genie Scroll Gallery
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-0.5">
              Scroll down, swipe, or click any frame in the Genie Dock to funnel photos cleanly into view.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setMinimizedToDock((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 h-9 sm:h-10 rounded-xl glass-panel text-xs font-medium text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              {minimizedToDock ? (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Restore Frame</span>
                </>
              ) : (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Genie to Dock</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAutoFlow((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 h-9 sm:h-10 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                autoFlow
                  ? 'bg-black border-black text-white dark:bg-white dark:border-white dark:text-black'
                  : 'glass-panel text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              {autoFlow ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoFlow ? 'Pause Genie' : 'Auto Genie'}</span>
            </button>

            <div className="flex items-center gap-1 glass-panel rounded-xl p-1">
              <button
                type="button"
                onClick={() => scrollToPhotoIndex(activeIndex - 1)}
                disabled={activeIndex <= 0}
                aria-label="Previous genie photo"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono-num text-xs text-neutral-700 dark:text-neutral-300 px-1.5 select-none whitespace-nowrap">
                {String(activeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => scrollToPhotoIndex(activeIndex + 1)}
                disabled={activeIndex >= maxIndex}
                aria-label="Next genie photo"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Viewport-Adaptive Genie Funnel 3D Stage */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative w-full h-[clamp(290px,50vh,455px)] rounded-3xl glass-panel overflow-hidden select-none touch-pan-y flex flex-col justify-between ${
            isSwiping ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Animated Genie Photo Layers */}
          <div className="relative flex-1 w-full flex items-center justify-center stage-3d overflow-hidden px-4 pt-3 pb-20">
            {photos.map((photo, idx) => {
              const delta = idx - effectiveIndex;
              const absDelta = Math.abs(delta);
              if (absDelta > 1.35) return null;

              const isFront = idx === activeIndex;
              // Combine scroll progress with interactive Minimize-to-Dock Genie tuck on active card
              const scrollProgress = Math.min(1, absDelta);
              const useTuck = isFront && dockTuckProgress > scrollProgress;
              const progress = useTuck ? dockTuckProgress : scrollProgress;
              const direction: 'bottom' | 'top' = useTuck ? 'bottom' : delta >= 0 ? 'bottom' : 'top';

              const dockNorm = count > 1 ? (idx / (count - 1)) * 2 - 1 : 0;
              const dockBias = direction === 'bottom' ? dockNorm : -dockNorm * 0.45;

              const eased = progress * progress * (3 - 2 * progress);
              const translateX = dockBias * eased * 220;
              const translateY = direction === 'bottom' ? eased * 215 : -eased * 205;
              const translateZ = -eased * 150;
              const rotateX = direction === 'bottom' ? eased * 22 : -eased * 18;
              const scaleY = 1 + Math.sin(progress * Math.PI) * 0.14 - eased * 0.64;
              const scaleX = 1 - eased * 0.56;
              const opacity = Math.max(0, 1 - Math.pow(progress, 1.55) * 0.96);
              const zIndex = Math.round(40 - absDelta * 20);
              const isSelected = selectedIds.has(photo.id);
              const clipPath = buildGenieFunnelClip(progress, direction, dockBias);

              return (
                <div
                  key={photo.id}
                  onClick={() => {
                    if (swipeStartRef.current.moved || progress > 0.45) return;
                    if (isFront) {
                      if (selectionMode) {
                        onToggleSelect(photo.id);
                      } else {
                        onInspect(photo);
                      }
                    } else {
                      scrollToPhotoIndex(idx);
                    }
                  }}
                  style={{
                    zIndex,
                    opacity,
                    transform: `translate3d(${translateX.toFixed(1)}px, ${translateY.toFixed(1)}px, ${translateZ.toFixed(1)}px) rotateX(${rotateX.toFixed(1)}deg) scaleX(${scaleX.toFixed(3)}) scaleY(${scaleY.toFixed(3)})`,
                    clipPath,
                    WebkitClipPath: clipPath,
                    transformOrigin: direction === 'bottom' ? '50% 92%' : '50% 8%',
                    pointerEvents: progress > 0.75 ? 'none' : 'auto',
                  }}
                  className={`absolute w-[90%] sm:w-[76%] lg:w-[66%] max-w-[740px] h-[calc(100%-84px)] min-h-[195px] max-h-[345px] rounded-2xl p-[2px] glass-panel-strong photo-stage-frame glass-card-shadow cursor-pointer ${
                    progress > 0.004 ? 'will-change-transform' : ''
                  } ${
                    isSelected
                      ? 'ring-2 ring-black ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-black'
                      : ''
                  }`}
                >
                  {/* Selection Checkbox */}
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
                        onError={() => setBrokenIds((prev) => new Set(prev).add(photo.id))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-neutral-500 dark:text-neutral-400">
                        <ImageOff className="w-6 h-6" />
                        <span className="text-xs font-medium">{photo.title}</span>
                      </div>
                    )}

                    <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4 bg-gradient-to-t from-black/85 via-black/35 to-transparent text-white">
                      <div className="text-sm sm:text-base font-medium truncate">{photo.title}</div>
                      <div className="text-[11px] sm:text-xs text-white/75 font-mono-num mt-0.5">
                        {photo.width}×{photo.height} · {formatBytes(photo.originalSizeBytes)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {minimizedToDock && dockTuckProgress > 0.85 && (
              <button
                type="button"
                onClick={() => setMinimizedToDock(false)}
                className="relative z-30 px-4 py-2 rounded-xl glass-panel-strong text-xs sm:text-sm font-medium text-black dark:text-white hover:scale-105 transition-transform cursor-pointer"
              >
                Click any dock thumbnail to restore
              </button>
            )}
          </div>

          {/* Interactive Genie Dock at Bottom of Stage */}
          <div className="absolute inset-x-0 bottom-2.5 z-40 flex justify-center px-3 pointer-events-none">
            <div
              onMouseLeave={() => setHoveredDockIdx(null)}
              className="pointer-events-auto inline-flex items-end gap-1.5 sm:gap-2 px-3 py-1.5 rounded-2xl glass-panel-strong shadow-xl max-w-full overflow-x-auto no-scrollbar"
            >
              {photos.map((photo, idx) => {
                const isActive = idx === activeIndex;
                const distFromHover = hoveredDockIdx === null ? 99 : Math.abs(idx - hoveredDockIdx);
                const magScale =
                  distFromHover === 0 ? 1.2 : distFromHover === 1 ? 1.08 : 1;
                const magY =
                  distFromHover === 0 ? -6 : distFromHover === 1 ? -2.5 : 0;

                return (
                  <motion.button
                    key={photo.id}
                    type="button"
                    onMouseEnter={() => setHoveredDockIdx(idx)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isActive) {
                        setMinimizedToDock((v) => !v);
                      } else {
                        scrollToPhotoIndex(idx);
                      }
                    }}
                    animate={{ scale: magScale, y: magY }}
                    transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                    aria-label={
                      isActive
                        ? minimizedToDock
                          ? `Restore ${photo.title}`
                          : `Minimize ${photo.title} to dock`
                        : `Genie launch ${photo.title}`
                    }
                    className="relative flex flex-col items-center gap-1 shrink-0 cursor-pointer focus-visible:outline-none"
                  >
                    <div
                      className={`w-11 h-8 sm:w-13 sm:h-9 rounded-lg overflow-hidden photo-image-frame transition-all ${
                        isActive
                          ? 'ring-2 ring-black dark:ring-white opacity-100'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={photo.previewDataUrl}
                        alt={photo.title}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span
                      aria-hidden="true"
                      className={`h-1 rounded-full transition-all ${
                        isActive
                          ? 'w-4 bg-black dark:bg-white'
                          : 'w-1 bg-transparent'
                      }`}
                    />
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Active Spotlight Metadata & Action Bar */}
        {activePhoto && (
          <div className="glass-panel rounded-2xl px-4 sm:px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-display font-semibold text-black dark:text-white truncate">
                {activePhoto.title}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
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
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Expand className="w-3.5 h-3.5 shrink-0" />
                <span>Inspect HD</span>
              </button>

              <button
                type="button"
                onClick={() => onDownload(activePhoto)}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Download</span>
              </button>

              {onTogglePrivate && (
                <button
                  type="button"
                  onClick={() => onTogglePrivate(activePhoto.id, true)}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Move to Private</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleSelect(activePhoto.id)}
                className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  isActiveSelected
                    ? 'bg-black border-black text-white dark:bg-white dark:border-white dark:text-black'
                    : 'bg-white dark:bg-black border-black/15 dark:border-white/20 text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{isActiveSelected ? 'Selected' : 'Select'}</span>
              </button>

              {confirmDeleteId === activePhoto.id ? (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(activePhoto.id);
                    setConfirmDeleteId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  Confirm Remove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(activePhoto.id)}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white dark:bg-black hover:bg-rose-600 hover:text-white hover:border-rose-600 border border-black/15 dark:border-white/20 text-xs font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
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
