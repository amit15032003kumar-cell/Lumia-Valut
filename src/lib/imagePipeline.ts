import JSZip from 'jszip';

export const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB (<= 39 base64 chunks at 540k chars)
export const MAX_PREVIEW_DATA_URL_LENGTH = 320_000; // safely below 350,000 schema bound
export const CHUNK_CHAR_SIZE = 540_000; // safely below 550,000 schema bound
export const MAX_CHUNKS = 40;

const VALID_MIME_REGEX = /^image\/[a-zA-Z0-9.+-]+$/;

export interface ProcessedImagePayload {
  title: string;
  fileName: string;
  mimeType: string;
  originalSizeBytes: number;
  width: number;
  height: number;
  previewDataUrl: string;
  chunks: string[];
  originalBlob: Blob;
}

export function sanitizeTitle(raw: string): string {
  const withoutExt = raw.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const fallback = withoutExt.length > 0 ? withoutExt : 'Untitled Photograph';
  return fallback.slice(0, 120);
}

export function sanitizeFileName(raw: string, mimeType: string): string {
  const clean = raw.replace(/[/\\?%*:|"<>]/g, '_').trim();
  if (clean.length > 0) {
    return clean.slice(0, 180);
  }
  const ext = mimeType.split('/')[1]?.split('+')[0] || 'jpg';
  return `photo.${ext}`;
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

function readFileAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image bytes.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This image format could not be decoded by your browser.'));
    img.src = src;
  });
}

function createOptimizedPreview(img: HTMLImageElement): string {
  const maxDimOptions = [1280, 960, 720, 520, 380, 280];
  const qualityOptions = [0.84, 0.72, 0.58, 0.45];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering context unavailable.');
  }

  for (const maxDim of maxDimOptions) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const quality of qualityOptions) {
      let dataUrl = canvas.toDataURL('image/webp', quality);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length <= MAX_PREVIEW_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }
  }

  canvas.width = 240;
  canvas.height = Math.max(1, Math.round((240 * img.naturalHeight) / Math.max(img.naturalWidth, 1)));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.45);
}

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return ext in EXT_TO_MIME;
}

function resolveImageMimeType(file: File): string {
  if (file.type && VALID_MIME_REGEX.test(file.type)) {
    return file.type;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_MIME[ext] || 'image/jpeg';
}

export async function processUploadedImage(file: File): Promise<ProcessedImagePayload> {
  if (!isSupportedImageFile(file)) {
    throw new Error(`"${file.name}" is not a supported image file.`);
  }
  const mimeType = resolveImageMimeType(file);
  if (file.size <= 0) {
    throw new Error(`"${file.name}" appears to be empty.`);
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 15 MB high-resolution limit.`);
  }

  const objectUrl = URL.createObjectURL(file);
  let width = 1200;
  let height = 900;
  let previewDataUrl = '';

  try {
    const img = await loadImageElement(objectUrl);
    width = Math.min(20000, Math.max(1, Math.round(img.naturalWidth || 1200)));
    height = Math.min(20000, Math.max(1, Math.round(img.naturalHeight || 900)));
    previewDataUrl = createOptimizedPreview(img);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const fullDataUrl = await readFileAsDataUrl(file);
  const commaIdx = fullDataUrl.indexOf(',');
  const base64Body = commaIdx >= 0 ? fullDataUrl.slice(commaIdx + 1) : fullDataUrl;

  const chunks: string[] = [];
  for (let offset = 0; offset < base64Body.length; offset += CHUNK_CHAR_SIZE) {
    chunks.push(base64Body.slice(offset, offset + CHUNK_CHAR_SIZE));
  }

  if (chunks.length > MAX_CHUNKS) {
    throw new Error(`"${file.name}" is too large to chunk into Firestore.`);
  }

  return {
    title: sanitizeTitle(file.name),
    fileName: sanitizeFileName(file.name, mimeType),
    mimeType,
    originalSizeBytes: file.size,
    width,
    height,
    previewDataUrl,
    chunks,
    originalBlob: file,
  };
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const byteChars = atob(base64);
  const byteArrays: Uint8Array<ArrayBuffer>[] = [];
  const sliceSize = 32768;

  for (let offset = 0; offset < byteChars.length; offset += sliceSize) {
    const slice = byteChars.slice(offset, offset + sliceSize);
    const bytes = new Uint8Array(new ArrayBuffer(slice.length));
    for (let i = 0; i < slice.length; i++) {
      bytes[i] = slice.charCodeAt(i);
    }
    byteArrays.push(bytes);
  }

  return new Blob(byteArrays, { type: mimeType });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatDateShort(ms: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ms));
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadPhotosAsZip(
  items: { blob: Blob; fileName: string }[],
  zipName: string
): Promise<void> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of items) {
    const count = usedNames.get(item.fileName) ?? 0;
    usedNames.set(item.fileName, count + 1);
    let finalName = item.fileName;
    if (count > 0) {
      const dotIdx = item.fileName.lastIndexOf('.');
      finalName =
        dotIdx > 0
          ? `${item.fileName.slice(0, dotIdx)}_${count}${item.fileName.slice(dotIdx)}`
          : `${item.fileName}_${count}`;
    }
    zip.file(finalName, item.blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, zipName);
}
