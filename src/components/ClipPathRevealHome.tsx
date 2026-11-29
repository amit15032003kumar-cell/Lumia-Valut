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
  Orbit,
  Pause,
  Play,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { formatBytes, formatDateShort } from '../lib/imagePipeline';
import type { ActiveView, AlbumRecord, PhotoRecord } from '../types';

export type RevealShape = 'auto' | 'iris' | 'shutter' | 'curtain' | 'diamond';

interface ClipPathRevealHomeProps {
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
  onSwitchView: (view: ActiveView) => void;
}

const SHAPE_OPTIONS: { id: RevealShape; label: string }[] = [
  { id: 'auto', label: 'Auto Mix' },
  { id: 'iris', label: 'Iris' },
  { id: 'shutter', label: 'Shutter' },
  { id: 'curtain', label: 'Curtain' },
  { id: 'diamond', label: 'Diamond' },
];

const AUTO_SEQUENCE: Exclude<RevealShape, 'auto'>[] = ['iris', 'shutter', 'curtain', 'diamond'];
const STICKY_TRIGGER_OFFSET = 150;

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function computeClipPath(
  shape: Exclude<RevealShape, 'auto'>,
  rawProgress: number,
  originX: number,
  originY: number
): string {
  const p = easeInOutCubic(rawProgress);

  switch (shape) {
    case 'iris': {
      const radius = (p * 118).toFixed(2);
      return `circle(${radius}% at ${originX.toFixed(1)}% ${originY.toFixed(1)}%)`;
    }
    case 'shutter': {
      const lead = p * 145;
      const trail = Math.max(0, lead - 45);
      const topX = Math.min(100, lead).toFixed(2);
      const botX = Math.min(100, trail).toFixed(2);
      return `polygon(0% 0%, ${topX}% 0%, ${botX}% 100%, 0% 100%)`;
    }
    case 'curtain': {
      const insetY = ((1 - p) * 46).toFixed(2);
      const insetX = ((1 - p) * 24).toFixed(2);
      const radius = Math.round((1 - p) * 28);
      return `inset(${insetY}% ${insetX}% ${insetY}% ${insetX}% round ${radius}px)`;
    }
    case 'diamond': {
      const spread = p * 112;
      const top = (50 - spread).toFixed(2);
      const right = (50 + spread).toFixed(2);
      const bottom = (50 + spread).toFixed(2);
      const left = (50 - spread).toFixed(2);
      return `polygon(50% ${top}%, ${right}% 50%, 50% ${bottom}%, ${left}% 50%)`;
    }
  }
}

export function ClipPathRevealHome(props: ClipPathRevealHomeProps) {
  if (props.photos.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="glass-panel rounded-3xl p-10 space-y-4">
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-black dark:text-white">
            Clip-Path Reveal Home
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
            Upload or drag and drop high-resolution photographs anywhere to experience smooth scroll-driven clip-path reveals.
          </p>
          <button
            type="button"
            onClick={props.onOpenUpload}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload Your First Photos
          </button>
        </div>
      </div>
    );
  }

  return <ClipPathRevealStage {...props} />;
}

function ClipPathRevealStage({
  photos,
  albums,
  selectedIds,
  selectionMode,
  onToggleSelect,
  onInspect,
  onDownload,
  onDelete,
  onTogglePrivate,
  onSwitchView,
}: ClipPathRevealHomeProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const count = photos.length;
  const maxIndex = Math.max(0, count - 1);

  const [revealShape, setRevealShape] = useState<RevealShape>('auto');
  const [continuousIndex, setContinuousIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set());
  const [pointerOrigin, setPointerOrigin] = useState({ x: 50, y: 50 });
  const [isSwiping, setIsSwiping] = useState(false);
  const [swipeDeltaIndex, setSwipeDeltaIndex] = useState(0);
  const swipeStartRef = useRef<{ x: number; moved: boolean }>({ x: 0, moved: false });
  const lastScrollIdxRef = useRef(0);
  const pointerOriginRef = useRef({ x: 50, y: 50 });

  // Live clip-path entrance / shape-switch replay progress (0 -> 1)
  const [introProgress, setIntroProgress] = useState(1);
  const introRafRef = useRef<number>(0);

  const triggerShapeReplay = useCallback(() => {
    window.cancelAnimationFrame(introRafRef.current);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setIntroProgress(1);
      return;
    }
    const start = performance.now();
    const duration = 760;
    setIntroProgress(0);

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      setIntroProgress(elapsed);
      if (elapsed < 1) {
        introRafRef.current = window.requestAnimationFrame(step);
      }
    };
    introRafRef.current = window.requestAnimationFrame(step);
  }, []);

  // Run crisp clip-path entrance reveal when Home mounts
  useEffect(() => {
    triggerShapeReplay();
    return () => window.cancelAnimationFrame(introRafRef.current);
  }, [triggerShapeReplay]);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: [`start ${STICKY_TRIGGER_OFFSET}px`, 'end end'],
  });

  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 145,
    damping: 26,
    mass: 0.42,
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
  const baseIdx = Math.min(maxIndex, Math.floor(effectiveIndex));
  const nextIdx = Math.min(maxIndex, baseIdx + 1);
  const transitionT = effectiveIndex - baseIdx;
  const activeIndex = Math.round(effectiveIndex);

  useEffect(() => {
    setConfirmDeleteId(null);
  }, [activeIndex, count]);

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
      const startScroll = Math.max(0, trackTop - STICKY_TRIGGER_OFFSET);
      const endScroll = Math.max(startScroll + 1, trackTop + track.offsetHeight - window.innerHeight);
      const targetScrollY = startScroll + (clamped / maxIndex) * (endScroll - startScroll);
      window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
    },
    [maxIndex]
  );

  // Auto-reveal gentle playback
  useEffect(() => {
    if (!autoPlay || count <= 1 || isSwiping) return;
    const timer = window.setInterval(() => {
      const next = activeIndex >= maxIndex ? 0 : activeIndex + 1;
      scrollToPhotoIndex(next);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [activeIndex, autoPlay, count, isSwiping, maxIndex, scrollToPhotoIndex]);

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

  const basePhoto = photos[baseIdx] ?? photos[0];
  const nextPhoto = photos[nextIdx] ?? basePhoto;
  const activePhoto = photos[activeIndex] ?? photos[0];
  const activeAlbumName = activePhoto?.albumId ? albumMap.get(activePhoto.albumId) : undefined;
  const isActiveSelected = activePhoto ? selectedIds.has(activePhoto.id) : false;

  const resolvedShape: Exclude<RevealShape, 'auto'> =
    revealShape === 'auto'
      ? AUTO_SEQUENCE[baseIdx % AUTO_SEQUENCE.length]
      : revealShape;

  const activeClipPath = computeClipPath(
    resolvedShape,
    transitionT,
    pointerOrigin.x,
    pointerOrigin.y
  );

  const introClipPath =
    introProgress < 0.998
      ? computeClipPath(resolvedShape, introProgress, 50, 50)
      : undefined;

  const handleSelectShape = (shape: RevealShape) => {
    setRevealShape(shape);
    triggerShapeReplay();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsSwiping(true);
    swipeStartRef.current = { x: e.clientX, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      e.pointerType !== 'touch' &&
      transitionT > 0.002 &&
      resolvedShape === 'iris'
    ) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const px = ((e.clientX - rect.left) / rect.width) * 100;
        const py = ((e.clientY - rect.top) / rect.height) * 100;
        const nx = 35 + px * 0.3;
        const ny = 35 + py * 0.3;
        if (
          Math.abs(nx - pointerOriginRef.current.x) >= 1.2 ||
          Math.abs(ny - pointerOriginRef.current.y) >= 1.2
        ) {
          pointerOriginRef.current = { x: nx, y: ny };
          setPointerOrigin({ x: nx, y: ny });
        }
      }
    }

    if (!isSwiping) return;
    const dx = e.clientX - swipeStartRef.current.x;
    if (Math.abs(dx) > 6) {
      swipeStartRef.current.moved = true;
    }
    setSwipeDeltaIndex(-dx / 240);
  };

  const handlePointerUp = () => {
    if (!isSwiping) return;
    const target = Math.round(effectiveIndex);
    setIsSwiping(false);
    setSwipeDeltaIndex(0);
    scrollToPhotoIndex(target);
  };

  const trackHeightVh = count > 1 ? Math.min(265, 130 + count * 28) : 95;
  const shapeLabel =
    resolvedShape === 'iris'
      ? 'Iris Aperture'
      : resolvedShape === 'shutter'
      ? 'Diagonal Shutter'
      : resolvedShape === 'curtain'
      ? 'Cinema Curtain'
      : 'Diamond Lens';

  return (
    <section
      ref={trackRef}
      aria-label="Clip-Path Reveal Home Showcase"
      className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-8"
      style={{ minHeight: `${trackHeightVh}vh` }}
    >
      <div className="sticky top-[112px] md:top-[72px] flex flex-col gap-3">
        {/* Editorial Header + Reveal Mode Selector */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-display font-semibold tracking-tight text-black dark:text-white">
              Clip-Path Reveal Showcase
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-0.5">
              Scroll down, swipe, or choose a clip-path mask to reveal each photograph.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Clip-Path Shape Switcher */}
            <div
              role="group"
              aria-label="Clip-path reveal shape"
              className="inline-flex items-center p-1 rounded-xl glass-panel overflow-x-auto no-scrollbar"
            >
              {SHAPE_OPTIONS.map((opt) => {
                const active = revealShape === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectShape(opt.id)}
                    className={`px-2.5 sm:px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 h-9 sm:h-10 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                autoPlay
                  ? 'bg-black border-black text-white dark:bg-white dark:border-white dark:text-black'
                  : 'glass-panel text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPlay ? 'Pause' : 'Auto Reveal'}</span>
            </button>

            <div className="flex items-center gap-1 glass-panel rounded-xl p-1">
              <button
                type="button"
                onClick={() => scrollToPhotoIndex(activeIndex - 1)}
                disabled={activeIndex <= 0}
                aria-label="Previous photograph"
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
                aria-label="Next photograph"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-black dark:text-white hover:bg-black/6 dark:hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Viewport-Adaptive Clip-Path Reveal Frame */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (pointerOriginRef.current.x !== 50 || pointerOriginRef.current.y !== 50) {
              pointerOriginRef.current = { x: 50, y: 50 };
              setPointerOrigin({ x: 50, y: 50 });
            }
          }}
          onClick={() => {
            if (swipeStartRef.current.moved || !activePhoto) return;
            if (selectionMode) {
              onToggleSelect(activePhoto.id);
            } else {
              onInspect(activePhoto);
            }
          }}
          className={`relative w-full h-[clamp(250px,46vh,430px)] rounded-3xl p-[2px] glass-panel-strong photo-stage-frame glass-card-shadow overflow-hidden select-none touch-pan-y ${
            isSwiping ? 'cursor-grabbing' : 'cursor-pointer'
          } ${
            isActiveSelected
              ? 'ring-2 ring-black ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-black'
              : ''
          }`}
        >
          <div className="relative w-full h-full rounded-[18px] overflow-hidden bg-black">
            {/* Grounded Base Photograph (also replays clip-path on mount & shape switch) */}
            <div
              className={`absolute inset-0 ${
                introProgress < 0.998 || transitionT > 0.002
                  ? 'will-change-[clip-path,transform]'
                  : ''
              }`}
              style={{
                clipPath: introClipPath,
                WebkitClipPath: introClipPath,
                transform: `scale(${(
                  1 +
                  (1 - easeInOutCubic(introProgress)) * 0.08 -
                  transitionT * 0.04
                ).toFixed(4)})`,
                opacity: 1 - transitionT * 0.25,
              }}
            >
              {!brokenIds.has(basePhoto.id) ? (
                <img
                  src={basePhoto.previewDataUrl}
                  alt={basePhoto.title}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenIds((prev) => new Set(prev).add(basePhoto.id))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-neutral-400">
                  <ImageOff className="w-7 h-7" />
                  <span className="text-xs font-medium">{basePhoto.title}</span>
                </div>
              )}
            </div>

            {/* Incoming Scroll-Driven Clip-Path Revealed Photograph */}
            {nextIdx !== baseIdx && transitionT > 0.002 && (
              <div
                className="absolute inset-0 will-change-[clip-path,transform]"
                style={{
                  clipPath: activeClipPath,
                  WebkitClipPath: activeClipPath,
                  transform: `scale(${(1.09 - easeInOutCubic(transitionT) * 0.09).toFixed(4)})`,
                }}
              >
                {!brokenIds.has(nextPhoto.id) ? (
                  <img
                    src={nextPhoto.previewDataUrl}
                    alt={nextPhoto.title}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenIds((prev) => new Set(prev).add(nextPhoto.id))}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-neutral-950 text-neutral-400">
                    <ImageOff className="w-7 h-7" />
                    <span className="text-xs font-medium">{nextPhoto.title}</span>
                  </div>
                )}
              </div>
            )}

            {/* Measured Bottom Scrim + Title & Reveal Progress */}
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 bg-gradient-to-t from-black/88 via-black/42 to-transparent text-white flex flex-col sm:flex-row sm:items-end justify-between gap-3 pointer-events-none">
              <div className="min-w-0">
                <div className="text-xs text-white/75 font-mono-num">
                  {shapeLabel} · {String(activeIndex + 1).padStart(2, '0')} of {String(count).padStart(2, '0')}
                </div>
                <h2 className="text-lg sm:text-2xl font-display font-semibold tracking-tight truncate mt-0.5">
                  {activePhoto.title}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-white/75 mt-1">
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

              {count > 1 && (
                <div className="w-full sm:w-44 shrink-0 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-white/75">
                    <span>Reveal progress</span>
                    <span>{Math.round((effectiveIndex / maxIndex) * 100)}%</span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-white rounded-full transition-[width] duration-75"
                      style={{ width: `${(effectiveIndex / maxIndex) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Selection Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(activePhoto.id);
              }}
              aria-label={isActiveSelected ? `Deselect ${activePhoto.title}` : `Select ${activePhoto.title}`}
              className={`absolute top-3.5 left-3.5 z-20 w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                isActiveSelected
                  ? 'bg-white text-black shadow-md'
                  : 'bg-black/75 text-white border border-white/30 hover:bg-black/90'
              }`}
            >
              {isActiveSelected ? (
                <Check className="w-4 h-4 stroke-[2.5]" />
              ) : (
                <span className="w-3.5 h-3.5 rounded-[4px] border border-white/80" />
              )}
            </button>
          </div>
        </div>

        {/* Filmstrip Reveal Rail + Quick Actions */}
        <div className="glass-panel rounded-2xl px-3.5 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            {photos.map((photo, idx) => {
              const isActive = idx === activeIndex;
              return (
                <motion.button
                  key={photo.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => scrollToPhotoIndex(idx)}
                  aria-label={`Reveal ${photo.title}`}
                  className={`relative w-12 h-9 sm:w-14 sm:h-10 rounded-lg overflow-hidden shrink-0 photo-image-frame transition-all cursor-pointer ${
                    isActive
                      ? 'ring-2 ring-black ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-black opacity-100'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={photo.previewDataUrl}
                    alt={photo.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </motion.button>
              );
            })}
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
                <span>Private</span>
              </button>
            )}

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

            <span aria-hidden="true" className="hidden sm:inline-block w-px h-5 bg-black/12 dark:bg-white/15 mx-0.5" />

            <button
              type="button"
              onClick={() => onSwitchView('genie')}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span>Genie Scroll</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchView('carousel')}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-900 border border-black/15 dark:border-white/20 text-xs font-medium text-black dark:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Orbit className="w-3.5 h-3.5 shrink-0" />
              <span>3D Carousel</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
