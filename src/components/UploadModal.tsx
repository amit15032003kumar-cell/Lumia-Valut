import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  FolderPlus,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Mail,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatBytes } from '../lib/imagePipeline';
import type { AlbumRecord, UploadQueueItem } from '../types';

interface UploadModalProps {
  open: boolean;
  albums: AlbumRecord[];
  defaultAlbumId: string;
  defaultPrivate?: boolean;
  uploadQueue: UploadQueueItem[];
  isCloudMode: boolean;
  onClose: () => void;
  onUploadFiles: (files: File[], targetAlbumId: string, isPrivate?: boolean) => Promise<void>;
  onCreateAlbum: (name: string, description: string) => Promise<string>;
  onClearCompleted: () => void;
}

export function UploadModal({
  open,
  albums,
  defaultAlbumId,
  defaultPrivate = false,
  uploadQueue,
  isCloudMode,
  onClose,
  onUploadFiles,
  onCreateAlbum,
  onClearCompleted,
}: UploadModalProps) {
  const { user, signingIn, signInWithGoogle } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState(
    defaultAlbumId === 'all' || defaultAlbumId === 'uncategorized' ? '' : defaultAlbumId
  );
  const [uploadToPrivate, setUploadToPrivate] = useState(defaultPrivate);
  const [isDragHover, setIsDragHover] = useState(false);
  const [creatingAlbum, setCreatingAlbum] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedAlbumId(
        defaultAlbumId === 'all' || defaultAlbumId === 'uncategorized' ? '' : defaultAlbumId
      );
      setUploadToPrivate(defaultPrivate);
    }
  }, [open, defaultAlbumId, defaultPrivate]);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    void onUploadFiles(files, uploadToPrivate ? '' : selectedAlbumId, uploadToPrivate);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragHover(false);
    handleFilesSelected(e.dataTransfer.files);
  };

  const handleQuickCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlbumName.trim()) return;
    const createdId = await onCreateAlbum(newAlbumName.trim(), '');
    setSelectedAlbumId(createdId);
    setNewAlbumName('');
    setCreatingAlbum(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-xl rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-display font-semibold text-black dark:text-white">
                  Upload High-Resolution Photos
                </h2>
                <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                  {isCloudMode
                    ? `Saving full-resolution originals up to 15 MB directly to ${user?.email || 'your Gmail vault'}.`
                    : 'Previewing locally in session. Connect your Gmail below to save permanently across devices.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close upload dialog"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-neutral-500 hover:text-black dark:hover:text-white hover:bg-black/6 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Gmail Account Sync Banner */}
            <div className="rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-black/10 dark:border-white/15 px-4 py-3 flex items-center justify-between gap-3">
              {user ? (
                <div className="min-w-0 flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-black dark:text-white shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-medium">
                      Gmail Storage Account
                    </div>
                    <div className="text-xs font-medium text-black dark:text-white truncate">
                      {user.email}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="min-w-0 flex items-center gap-2.5">
                    <Mail className="w-4 h-4 text-black dark:text-white shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-black dark:text-white">
                        Add your Gmail account
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Store & access all your uploaded photos under your Gmail
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    disabled={signingIn}
                    className="px-3.5 h-8 rounded-lg bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-medium shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {signingIn ? 'Connecting...' : 'Connect Gmail'}
                  </button>
                </>
              )}
            </div>

            {/* Destination Vault Toggle: Main Gallery vs Private PIN Vault */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300 block">
                Save Location
              </span>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/10 dark:border-white/15">
                <button
                  type="button"
                  onClick={() => setUploadToPrivate(false)}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    !uploadToPrivate
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  <span>Main Gallery</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadToPrivate(true)}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    uploadToPrivate
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                  <span>Private (PIN Locked)</span>
                </button>
              </div>
            </div>

            {/* Target Album Selector (only when uploading to Main Gallery) */}
            {!uploadToPrivate && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="upload-album-select"
                    className="text-xs font-medium text-neutral-700 dark:text-neutral-300"
                  >
                    Destination Album
                  </label>
                  <button
                    type="button"
                    onClick={() => setCreatingAlbum((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-black dark:text-white hover:underline cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{creatingAlbum ? 'Cancel' : 'New album'}</span>
                  </button>
                </div>

                {creatingAlbum ? (
                  <form onSubmit={(e) => void handleQuickCreateAlbum(e)} className="flex gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      value={newAlbumName}
                      onChange={(e) => setNewAlbumName(e.target.value)}
                      placeholder="New album name..."
                      autoFocus
                      className="flex-1 h-10 px-3.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/15 dark:border-white/15 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white"
                    />
                    <button
                      type="submit"
                      className="px-4 h-10 rounded-xl bg-black hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-sm font-medium cursor-pointer shrink-0"
                    >
                      Create
                    </button>
                  </form>
                ) : (
                  <select
                    id="upload-album-select"
                    value={selectedAlbumId}
                    onChange={(e) => setSelectedAlbumId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/15 dark:border-white/15 text-sm text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white cursor-pointer"
                  >
                    <option value="" className="bg-white text-black dark:bg-black dark:text-white">
                      All Photos (Unsorted)
                    </option>
                    {albums.map((album) => (
                      <option
                        key={album.id}
                        value={album.id}
                        className="bg-white text-black dark:bg-black dark:text-white"
                      >
                        {album.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Drag and Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragHover(true);
              }}
              onDragLeave={() => setIsDragHover(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all cursor-pointer ${
                isDragHover
                  ? 'border-black dark:border-white bg-black/6 dark:bg-white/10 scale-[1.01]'
                  : 'border-black/20 dark:border-white/20 bg-neutral-50 dark:bg-neutral-950 hover:border-black/50 dark:hover:border-white/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div className="w-12 h-12 rounded-2xl bg-black/8 dark:bg-white/12 text-black dark:text-white flex items-center justify-center mx-auto mb-3">
                {uploadToPrivate ? <Lock className="w-6 h-6" /> : <UploadCloud className="w-6 h-6" />}
              </div>
              <p className="text-sm sm:text-base font-medium text-black dark:text-white">
                {uploadToPrivate
                  ? 'Drop personal photos for your PIN-locked Private Vault'
                  : 'Drag and drop images here, or click to browse'}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5">
                JPG, PNG, WebP, AVIF · Multi-file batch uploads · Up to 15 MB per high-res photo
              </p>
              <div className="mt-4">
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black dark:bg-white text-white dark:text-black text-xs font-medium">
                  <ImagePlus className="w-4 h-4" />
                  Choose Files
                </span>
              </div>
            </div>

            {/* Active Upload Queue */}
            {uploadQueue.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Upload Progress ({uploadQueue.length})
                  </span>
                  <button
                    type="button"
                    onClick={onClearCompleted}
                    className="text-xs text-neutral-500 hover:text-black dark:hover:text-white cursor-pointer"
                  >
                    Clear finished
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {uploadQueue.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-black/10 dark:border-white/12 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-black dark:text-white truncate">
                          {item.fileName}
                        </span>
                        <span className="font-mono-num text-neutral-500 dark:text-neutral-400 shrink-0 flex items-center gap-1.5">
                          {formatBytes(item.sizeBytes)}
                          {item.status === 'done' && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          )}
                          {item.status === 'error' && (
                            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                          )}
                          {(item.status === 'processing' || item.status === 'uploading') && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-black dark:text-white" />
                          )}
                        </span>
                      </div>

                      {item.status === 'error' ? (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">
                          {item.errorMessage || 'Upload failed'}
                        </p>
                      ) : (
                        <div className="w-full h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              item.status === 'done' ? 'bg-emerald-500' : 'bg-black dark:bg-white'
                            }`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
