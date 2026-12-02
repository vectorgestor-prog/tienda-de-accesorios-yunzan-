export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

// Presupuesto por imagen para garantizar que hasta 6 fotos por producto
// quepan cómodamente dentro del límite de 1 MB por documento en Firestore.
const DEFAULT_PRODUCT_MAX_DATA_URL_BYTES = 120_000;
const HARD_MAX_DATA_URL_BYTES = 280_000;

async function canvasToOptimizedBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  const tryEncode = (mimeType: 'image/webp' | 'image/jpeg', q: number) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('No se pudo codificar la imagen optimizada.'));
        },
        mimeType,
        q
      );
    });

  let blob = await tryEncode('image/webp', quality);
  // Safari/WebKit antiguo en iOS/Mac devuelve image/png sin soporte WebP; usar JPEG en ese caso.
  if (blob.type === 'image/png') {
    blob = await tryEncode('image/jpeg', Math.min(0.84, quality + 0.04));
  }
  return blob;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Error leyendo la imagen comprimida.'));
    reader.readAsDataURL(blob);
  });
}

async function compressSourceToBudget(
  source: ImageBitmap,
  maxDimension: number,
  initialQuality: number,
  maxDataUrlBytes: number
): Promise<Omit<CompressedImageResult, 'originalBytes'>> {
  const steps = [
    { dim: maxDimension, quality: initialQuality },
    { dim: Math.min(maxDimension, 640), quality: Math.min(initialQuality, 0.7) },
    { dim: Math.min(maxDimension, 540), quality: 0.6 },
    { dim: Math.min(maxDimension, 440), quality: 0.52 },
  ];

  const canvas = document.createElement('canvas');
  let lastBlob: Blob | null = null;
  let lastDataUrl = '';
  let lastWidth = source.width;
  let lastHeight = source.height;

  try {
    for (const step of steps) {
      const scale = Math.min(1, step.dim / Math.max(source.width, source.height));
      const targetWidth = Math.max(1, Math.round(source.width * scale));
      const targetHeight = Math.max(1, Math.round(source.height * scale));

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo inicializar el lienzo de compresión.');
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

      const blob = await canvasToOptimizedBlob(canvas, step.quality);
      const dataUrl = await blobToDataUrl(blob);

      lastBlob = blob;
      lastDataUrl = dataUrl;
      lastWidth = targetWidth;
      lastHeight = targetHeight;

      if (dataUrl.length <= maxDataUrlBytes) {
        return {
          blob,
          dataUrl,
          width: targetWidth,
          height: targetHeight,
          compressedBytes: blob.size,
        };
      }
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }

  if (!lastBlob || !lastDataUrl || lastDataUrl.length > HARD_MAX_DATA_URL_BYTES) {
    throw new Error('La imagen es demasiado pesada incluso optimizada. Usa otra fotografía.');
  }

  return {
    blob: lastBlob,
    dataUrl: lastDataUrl,
    width: lastWidth,
    height: lastHeight,
    compressedBytes: lastBlob.size,
  };
}

/**
 * Comprime cualquier imagen en el navegador a WebP (o JPEG si el navegador no codifica WebP)
 * garantizando que quepa en caché offline y documentos Firestore multi-imagen.
 */
export async function compressImageToWebP(
  file: File,
  maxDimension = 720,
  quality = 0.78,
  maxDataUrlBytes = DEFAULT_PRODUCT_MAX_DATA_URL_BYTES
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo seleccionado no es una imagen válida.');
  }

  const bitmap = await createImageBitmap(file);
  try {
    const result = await compressSourceToBudget(bitmap, maxDimension, quality, maxDataUrlBytes);
    return {
      ...result,
      originalBytes: file.size,
    };
  } finally {
    try {
      bitmap.close();
    } catch {
      // Already closed
    }
  }
}

/**
 * Re-optimiza un dataURL heredado si supera el presupuesto seguro de Firestore.
 */
export async function recompressDataUrlIfNeeded(
  url: string,
  maxDataUrlBytes = DEFAULT_PRODUCT_MAX_DATA_URL_BYTES
): Promise<string> {
  if (!url || !url.startsWith('data:image/') || url.length <= maxDataUrlBytes) {
    return url;
  }
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);
    try {
      const res = await compressSourceToBudget(bitmap, 640, 0.72, maxDataUrlBytes);
      return res.dataUrl;
    } finally {
      try {
        bitmap.close();
      } catch {
        // Already closed
      }
    }
  } catch {
    return url;
  }
}

/**
 * Comprime a WebP/JPEG optimizado listo para guardarse en catálogo offline y Firestore.
 */
export async function uploadWebPImage(
  file: File,
  bucket: 'product-images' | 'kyc-docs',
  folderPrefix: string
): Promise<{ pathOrUrl: string; compressed: CompressedImageResult }> {
  const isBanner = folderPrefix === 'banners' || bucket === 'kyc-docs';
  const maxDim = isBanner ? 960 : 720;
  const maxBytes = isBanner ? 210_000 : DEFAULT_PRODUCT_MAX_DATA_URL_BYTES;
  const compressed = await compressImageToWebP(file, maxDim, 0.78, maxBytes);
  return { pathOrUrl: compressed.dataUrl, compressed };
}

export async function getSignedKycUrl(pathOrDataUrl: string): Promise<string> {
  if (!pathOrDataUrl) return '';
  return pathOrDataUrl;
}
