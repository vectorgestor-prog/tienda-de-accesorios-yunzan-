export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

const MAX_DATA_URL_BYTES = 280000;

/**
 * Comprime cualquier imagen en el navegador a formato WebP optimizado
 * para mantenerse liviana en caché offline y documentos en la nube.
 */
export async function compressImageToWebP(
  file: File,
  maxDimension = 640,
  quality = 0.76
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo seleccionado no es una imagen válida.');
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  let blob: Blob;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el lienzo de compresión.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('No se pudo generar la imagen WebP.'));
        },
        'image/webp',
        quality
      );
    });

    // Re-compress slightly if output exceeds Firestore-safe per-image budget
    if (blob.size > 180000 && quality > 0.55) {
      blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error('No se pudo optimizar la imagen WebP.'));
          },
          'image/webp',
          0.55
        );
      });
    }
  } finally {
    try {
      bitmap.close();
    } catch {
      // Already closed
    }
    canvas.width = 0;
    canvas.height = 0;
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Error leyendo imagen WebP.'));
    reader.readAsDataURL(blob);
  });

  if (dataUrl.length > MAX_DATA_URL_BYTES) {
    throw new Error('La imagen es demasiado pesada incluso comprimida. Usa una foto más ligera.');
  }

  return {
    blob,
    dataUrl,
    width: targetWidth,
    height: targetHeight,
    originalBytes: file.size,
    compressedBytes: blob.size,
  };
}

/**
 * Comprime a WebP optimizado (máx. 640px) listo para guardarse en catálogo offline y nube.
 */
export async function uploadWebPImage(
  file: File,
  _bucket: 'product-images' | 'kyc-docs',
  _folderPrefix: string
): Promise<{ pathOrUrl: string; compressed: CompressedImageResult }> {
  const compressed = await compressImageToWebP(file, 640, 0.76);
  return { pathOrUrl: compressed.dataUrl, compressed };
}

export async function getSignedKycUrl(pathOrDataUrl: string): Promise<string> {
  if (!pathOrDataUrl) return '';
  return pathOrDataUrl;
}
