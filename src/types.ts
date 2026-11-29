export type ThemeMode = 'light' | 'dark';

export type ActiveView = 'home' | 'genie' | 'carousel' | 'coverflow' | 'gallery' | 'albums' | 'private';

export interface PinCredential {
  hash: string;
  salt: string;
}

export interface AlbumRecord {
  id: string;
  ownerUid: string;
  name: string;
  description: string;
  coverPreviewUrl: string;
  createdAtMs: number;
  updatedAtMs: number;
  isSample?: boolean;
}

export interface PhotoRecord {
  id: string;
  ownerUid: string;
  title: string;
  fileName: string;
  mimeType: string;
  originalSizeBytes: number;
  width: number;
  height: number;
  albumId: string;
  previewDataUrl: string;
  chunkCount: number;
  isPrivate?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  isSample?: boolean;
  /** Optional local URL for showcase samples or immediate in-session previews */
  localFullUrl?: string;
}

export interface UploadQueueItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  progress: number;
  status: 'processing' | 'uploading' | 'done' | 'error';
  errorMessage?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'error';
}
