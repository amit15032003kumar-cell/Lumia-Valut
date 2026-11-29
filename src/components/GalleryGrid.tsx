import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, CheckSquare, ChevronDown, Sparkles, Upload } from 'lucide-react';
import { FloatingPhotoCard } from './FloatingPhotoCard';
import type { AlbumRecord, PhotoRecord } from '../types';

export type SortOption = 'newest' | 'oldest' | 'title-asc' | 'title-desc' | 'largest';

const SORT_OPTIONS: { value: SortOption; label: string; shortLabel: string }[] = [
  { value: 'newest', label: 'Date uploaded: Newest first', shortLabel: 'Newest first' },
  { value: 'oldest', label: 'Date uploaded: Oldest first', shortLabel: 'Oldest first' },
  { value: 'title-asc', label: 'Title: A to Z', shortLabel: 'Title A–Z' },
  { value: 'title-desc', label: 'Title: Z to A', shortLabel: 'Title Z–A' },
  { value: 'largest', label: 'File size: Largest first', shortLabel: 'Largest file' },
];

interface GalleryGridProps {
  photos: PhotoRecord[];
  albums: AlbumRecord[];
  activeAlbumName: string;
  selectedIds: Set<string>;
  selectionMode: boolean;
  isCloudMode: boolean;
  hasAnyPhotos: boolean;
  seedingShowcase: boolean;
  onToggleSelect: (id: string) => void;
  onSelectAll: () => void;
  onInspect: (photo: PhotoRecord) => void;
  onDownload: (photo: PhotoRecord) => void;
  onDelete: (photoId: string) => void;
  onMoveToAlbum: (photoId: string, albumId: string) => void;
  onTogglePrivate?: (photoId: string, makePrivate: boolean) => void;
  onOpenUpload: () => void;
  onSeedShowcase: () => void;
  embedded?: boolean;
}

export function GalleryGrid({
  photos,
  albums,
  activeAlbumName,
  selectedIds,
  selectionMode,
  isCloudMode,
  hasAnyPhotos,
  seedingShowcase,
  onToggleSelect,
  onSelectAll,
  onInspect,
  onDownload,
  onDelete,
  onMoveToAlbum,
  onTogglePrivate,
  onOpenUpload,
  onSeedShowcase,
  embedded = false,
}: GalleryGridProps) {
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sortMenuOpen]);

  const albumNameById = useMemo(() => {
    const map = new Map<string, string>();
    albums.forEach((a) => map.set(a.id, a.name));
    return map;
  }, [albums]);

  const sortedPhotos = useMemo(() => {
    const copy = [...photos];
    switch (sortBy) {
      case 'oldest':
        return copy.sort((a, b) => a.createdAtMs - b.createdAtMs);
      case 'title-asc':
        return copy.sort((a, b) =>
          a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
        );
      case 'title-desc':
        return copy.sort((a, b) =>
          b.title.localeCompare(a.title, undefined, { sensitivity: 'base' })
        );
      case 'largest':
        return copy.sort((a, b) => b.originalSizeBytes - a.originalSizeBytes);
      case 'newest':
      default:
        return copy.sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
  }, [photos, sortBy]);

  const activeSortOption =
    SORT_OPTIONS.find((o) => o.value === sortBy) ?? SORT_OPTIONS[0];

  return (
    <section
      aria-label="Organized Photo Gallery"
      className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28"
    >
      {/* Header Row with Sorting Dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          {embedded ? (
            <h2 className="text-xl sm:text-2xl font-display font-semibold tracking-tight text-black dark:text-white">
              Organized Gallery · {activeAlbumName}
            </h2>
          ) : (
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-semibold tracking-tight text-black dark:text-white">
              {activeAlbumName}
            </h1>
          )}
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            <span className="font-mono-num">{sortedPhotos.length}</span>{' '}
            {sortedPhotos.length === 1 ? 'photograph' : 'photographs'} · Hover or touch any card for magnetic spring lift and quick controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {sortedPhotos.length > 0 && (
            <button
              type="button"
              onClick={onSelectAll}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl glass-panel text-xs sm:text-sm font-medium text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              <CheckSquare className="w-4 h-4 shrink-0" />
              <span>Select All</span>
            </button>
          )}

          {/* Accessible Sorting Dropdown */}
          <div ref={sortMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSortMenuOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={sortMenuOpen}
              aria-label={`Sort photos: ${activeSortOption.label}`}
              className="inline-flex items-center gap-2 px-3.5 h-10 rounded-xl glass-panel text-xs sm:text-sm font-medium text-black dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400 shrink-0" />
              <span className="text-neutral-500 dark:text-neutral-400 font-normal">Sort:</span>
              <span>{activeSortOption.shortLabel}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-neutral-500 transition-transform duration-150 shrink-0 ${
                  sortMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {sortMenuOpen && (
              <div
                role="listbox"
                aria-label="Sort photographs by"
                className="absolute right-0 mt-2 z-40 w-60 rounded-2xl glass-panel-strong p-1.5 shadow-2xl border border-black/15 dark:border-white/20"
              >
                {SORT_OPTIONS.map((option) => {
                  const isActive = option.value === sortBy;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        setSortBy(option.value);
                        setSortMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-black text-white dark:bg-white dark:text-black'
                          : 'text-neutral-700 dark:text-neutral-200 hover:bg-black/6 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{option.label}</span>
                      {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Empty States */}
      {sortedPhotos.length === 0 ? (
        <div className="glass-panel rounded-3xl p-10 sm:p-12 text-center max-w-2xl mx-auto space-y-5">
          <h3 className="text-xl font-display font-semibold text-black dark:text-white">
            {isCloudMode && !hasAnyPhotos
              ? 'Your private cloud vault is ready'
              : 'No photographs match this filter'}
          </h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto leading-relaxed">
            {isCloudMode && !hasAnyPhotos
              ? 'Drag and drop high-resolution images anywhere on the screen to save them privately to your account, or import our curated sample set to explore the 3D views immediately.'
              : 'Try clearing your search query, switching albums, or dropping new photographs into this collection.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload High-Res Photos</span>
            </button>

            {isCloudMode && !hasAnyPhotos && (
              <button
                type="button"
                onClick={onSeedShowcase}
                disabled={seedingShowcase}
                className="inline-flex items-center gap-2 px-5 h-11 rounded-xl glass-panel hover:bg-neutral-100 dark:hover:bg-neutral-900 text-black dark:text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-black dark:text-white" />
                <span>{seedingShowcase ? 'Importing samples...' : 'Import Sample Gallery'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 items-start">
          {sortedPhotos.map((photo, index) => (
            <FloatingPhotoCard
              key={photo.id}
              photo={photo}
              index={index}
              albums={albums}
              albumName={photo.albumId ? albumNameById.get(photo.albumId) : undefined}
              selected={selectedIds.has(photo.id)}
              selectionMode={selectionMode}
              onToggleSelect={onToggleSelect}
              onInspect={onInspect}
              onDownload={onDownload}
              onDelete={onDelete}
              onMoveToAlbum={onMoveToAlbum}
              onTogglePrivate={onTogglePrivate}
            />
          ))}
        </div>
      )}
    </section>
  );
}
