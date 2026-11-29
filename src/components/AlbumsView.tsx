import React, { useState } from 'react';
import { motion } from 'motion/react';
import { FolderOpen, FolderPlus, Pencil, Trash2, X } from 'lucide-react';
import { formatBytes } from '../lib/imagePipeline';
import type { AlbumRecord, PhotoRecord } from '../types';

interface AlbumsViewProps {
  albums: AlbumRecord[];
  photos: PhotoRecord[];
  onOpenAlbum: (albumId: string) => void;
  onCreateAlbum: (name: string, description: string) => Promise<string>;
  onRenameAlbum: (albumId: string, name: string, description: string) => Promise<void>;
  onDeleteAlbum: (albumId: string) => Promise<void>;
}

export function AlbumsView({
  albums,
  photos,
  onOpenAlbum,
  onCreateAlbum,
  onRenameAlbum,
  onDeleteAlbum,
}: AlbumsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState<AlbumRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingAlbum(null);
    setName('');
    setDescription('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (album: AlbumRecord) => {
    setEditingAlbum(album);
    setName(album.name);
    setDescription(album.description);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Please provide an album name.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingAlbum) {
        await onRenameAlbum(editingAlbum.id, name, description);
      } else {
        await onCreateAlbum(name, description);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save album.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Custom Albums"
      className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-28"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-semibold tracking-tight text-black dark:text-white">
            Custom Albums
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Organize your photographs into curated private collections accessible in every 3D view.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 h-11 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderPlus className="w-4 h-4" />
          <span>New Album</span>
        </button>
      </div>

      {albums.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center max-w-xl mx-auto space-y-4">
          <h2 className="text-xl font-display font-semibold text-black dark:text-white">
            No custom albums yet
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Create an album to group trips, shoots, or favorite moments together.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Create First Album</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {albums.map((album, idx) => {
            const albumPhotos = photos.filter((p) => p.albumId === album.id);
            const coverSrc = albumPhotos[0]?.previewDataUrl || album.coverPreviewUrl;
            const totalSize = albumPhotos.reduce((acc, p) => acc + p.originalSizeBytes, 0);

            return (
              <motion.article
                key={album.id}
                whileHover={{ y: -6 }}
                transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                className="group glass-panel glass-card-shadow rounded-2xl p-3 flex flex-col justify-between"
              >
                <div
                  onClick={() => onOpenAlbum(album.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenAlbum(album.id);
                    }
                  }}
                  className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white rounded-xl"
                >
                  <div className="relative aspect-[16/10] rounded-[12px] overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                    {coverSrc ? (
                      <img
                        src={coverSrc}
                        alt={album.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-neutral-500 dark:text-neutral-400 gap-2">
                        <FolderOpen className="w-7 h-7 opacity-60" />
                        <span className="text-xs">Empty album</span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-white text-xs font-mono-num">
                      <span>
                        {albumPhotos.length} {albumPhotos.length === 1 ? 'photo' : 'photos'}
                      </span>
                      {totalSize > 0 && <span>{formatBytes(totalSize)}</span>}
                    </div>
                  </div>

                  <div className="pt-3.5 px-1 space-y-1">
                    <h2 className="text-lg font-display font-semibold text-black dark:text-white truncate">
                      {String(idx + 1).padStart(2, '0')}. {album.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 min-h-[2.4rem]">
                      {album.description || 'Custom photo collection'}
                    </p>
                  </div>
                </div>

                <div className="pt-3 mt-2 border-t border-black/8 dark:border-white/12 flex items-center justify-between gap-2 px-1">
                  <button
                    type="button"
                    onClick={() => onOpenAlbum(album.id)}
                    className="text-xs sm:text-sm font-medium text-black dark:text-white hover:underline cursor-pointer"
                  >
                    Open Collection
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(album)}
                      aria-label={`Edit ${album.name}`}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-black/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    {confirmDeleteId === album.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteAlbum(album.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(album.id)}
                        aria-label={`Delete ${album.name}`}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-rose-600/12 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Album Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-3xl p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-display font-semibold text-black dark:text-white">
                {editingAlbum ? 'Edit Album' : 'Create Custom Album'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-500 hover:text-black dark:hover:text-white hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="album-name"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
                >
                  Album Name
                </label>
                <input
                  id="album-name"
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kyoto Autumn, Studio Portraits"
                  autoFocus
                  className="w-full h-11 px-3.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/15 dark:border-white/15 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white"
                />
              </div>

              <div>
                <label
                  htmlFor="album-desc"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5"
                >
                  Description (optional)
                </label>
                <textarea
                  id="album-desc"
                  rows={3}
                  maxLength={240}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="A brief note about this collection..."
                  className="w-full p-3.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/15 dark:border-white/15 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white resize-none"
                />
              </div>

              {formError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{formError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 h-10 rounded-xl text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 h-10 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingAlbum ? 'Save Changes' : 'Create Album'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
