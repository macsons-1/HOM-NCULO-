export interface FileMetadataResult {
  name: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  lastModifiedIso: string;
  widthPx?: number;
  heightPx?: number;
  durationSec?: number;
}

export async function extractFileMetadata(file: File): Promise<FileMetadataResult> {
  const name = file.name || 'archivo_desconocido';
  const parts = name.split('.');
  const extension = parts.length > 1 ? parts.pop()!.toLowerCase() : '';
  const mimeType = file.type || 'application/octet-stream';
  const sizeBytes = file.size || 0;
  const lastModifiedIso = file.lastModified ? new Date(file.lastModified).toISOString() : new Date().toISOString();

  let widthPx: number | undefined;
  let heightPx: number | undefined;
  let durationSec: number | undefined;

  const isImage = mimeType.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif|avif|bmp|svg)$/i.test(name);
  const isVideo = mimeType.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(name);
  const isAudio = mimeType.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(name);

  if (isImage) {
    try {
      if (typeof createImageBitmap === 'function') {
        const bitmap = await createImageBitmap(file);
        widthPx = bitmap.width;
        heightPx = bitmap.height;
        bitmap.close();
      } else {
        await new Promise<void>((resolve) => {
          const img = new Image();
          const url = URL.createObjectURL(file);
          const timer = setTimeout(() => {
            URL.revokeObjectURL(url);
            resolve();
          }, 2000);
          img.onload = () => {
            clearTimeout(timer);
            widthPx = img.naturalWidth;
            heightPx = img.naturalHeight;
            URL.revokeObjectURL(url);
            resolve();
          };
          img.onerror = () => {
            clearTimeout(timer);
            URL.revokeObjectURL(url);
            resolve();
          };
          img.src = url;
        });
      }
    } catch {
      // Ignorar error si el bitmap falla
    }
  } else if (isVideo || isAudio) {
    try {
      const mediaEl = isVideo ? document.createElement('video') : document.createElement('audio');
      mediaEl.preload = 'metadata';
      const url = URL.createObjectURL(file);
      mediaEl.src = url;

      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          URL.revokeObjectURL(url);
          resolve();
        }, 2500);

        mediaEl.onloadedmetadata = () => {
          clearTimeout(timer);
          durationSec = Number.isFinite(mediaEl.duration) ? Math.round(mediaEl.duration * 10) / 10 : undefined;
          if (isVideo) {
            const v = mediaEl as HTMLVideoElement;
            widthPx = v.videoWidth || undefined;
            heightPx = v.videoHeight || undefined;
          }
          URL.revokeObjectURL(url);
          resolve();
        };

        mediaEl.onerror = () => {
          clearTimeout(timer);
          URL.revokeObjectURL(url);
          resolve();
        };
      });
    } catch {
      // Ignorar timeout o fallo de metadatos
    }
  }

  return {
    name,
    extension,
    mimeType,
    sizeBytes,
    lastModifiedIso,
    widthPx,
    heightPx,
    durationSec,
  };
}

export function describeMetadata(meta: FileMetadataResult): string {
  const sizeKb = Math.max(1, Math.round(meta.sizeBytes / 1024));
  const sizeLabel = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
  const dimLabel = meta.widthPx && meta.heightPx ? ` [${meta.widthPx}×${meta.heightPx}px]` : '';
  const durLabel = typeof meta.durationSec === 'number' ? ` [${meta.durationSec}s]` : '';
  const typeLabel = meta.extension ? `.${meta.extension.toUpperCase()}` : meta.mimeType;
  return `${meta.name} (${typeLabel}, ${sizeLabel}${dimLabel}${durLabel})`;
}
