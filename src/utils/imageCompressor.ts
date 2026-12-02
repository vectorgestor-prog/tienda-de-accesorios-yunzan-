import { supabase } from '../lib/supabase';

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

/**
 * Comprime cualquier imagen en el navegador a formato WebP (máx. 800 px de ancho o alto)
 * antes de subirla a Supabase Storage o guardarla localmente.
 */
export async function compressImageToWebP(
  file: File,
  maxDimension = 720,
  quality = 0.78,
  includeDataUrl = true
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
  } finally {
    try {
      bitmap.close();
    } catch {
      // Already closed
    }
    canvas.width = 0;
    canvas.height = 0;
  }

  const dataUrl = includeDataUrl
    ? await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Error leyendo imagen WebP.'));
        reader.readAsDataURL(blob);
      })
    : '';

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
 * Comprime a WebP (máx. 720px) y sube al bucket indicado de Supabase Storage,
 * o devuelve el dataUrl WebP optimizado si se ejecuta en modo vista previa local.
 */
export async function uploadWebPImage(
  file: File,
  bucket: 'product-images' | 'kyc-docs',
  folderPrefix: string
): Promise<{ pathOrUrl: string; compressed: CompressedImageResult }> {
  const compressed = await compressImageToWebP(file, 720, 0.78, !supabase);

  if (!supabase) {
    return { pathOrUrl: compressed.dataUrl, compressed };
  }

  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
  const storagePath = folderPrefix ? `${folderPrefix}/${fileName}` : fileName;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(storagePath, compressed.blob, {
      contentType: 'image/webp',
      cacheControl: '31536000',
      upsert: false,
    });

  if (error) {
    throw new Error(`Error al subir imagen: ${error.message}`);
  }

  if (bucket === 'product-images') {
    const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);
    return { pathOrUrl: data.publicUrl, compressed };
  }

  // Para kyc-docs (bucket privado), guardamos la ruta interna y generamos signed URL bajo demanda
  return { pathOrUrl: storagePath, compressed };
}

export async function getSignedKycUrl(pathOrDataUrl: string): Promise<string> {
  if (!pathOrDataUrl) return '';
  if (pathOrDataUrl.startsWith('data:') || pathOrDataUrl.startsWith('http') || pathOrDataUrl.startsWith('./')) {
    return pathOrDataUrl;
  }
  if (!supabase) return pathOrDataUrl;

  const { data, error } = await supabase.storage
    .from('kyc-docs')
    .createSignedUrl(pathOrDataUrl, 3600);

  if (error || !data?.signedUrl) {
    return '';
  }
  return data.signedUrl;
}
