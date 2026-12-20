"use client";

export interface ImageOptimizationOptions {
  /** Max width or height in pixels (aspect ratio preserved). Default: 1400 */
  maxDimension?: number;
  /** Output WebP/JPEG quality between 0 and 1. Default: 0.82 */
  quality?: number;
}

const DEFAULT_MAX_DIMENSION = 1400;
const DEFAULT_QUALITY = 0.82;

const SKIPPED_MIME_TYPES = new Set([
  "image/svg+xml",
  "image/gif",
]);

function replaceExtension(filename: string, newExt: string): string {
  const lastDot = filename.lastIndexOf(".");
  if (lastDot <= 0) return `${filename}.${newExt}`;
  return `${filename.slice(0, lastDot)}.${newExt}`;
}

export function getWebpFilename(filename: string): string {
  return replaceExtension(filename, "webp");
}

function loadImageElement(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file).then((bitmap) => ({
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    }));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Resizes and compresses an image File in the browser to WebP (with JPEG fallback)
 * before uploading to Supabase Storage. Never throws: falls back to the original
 * file if decoding or canvas encoding fails.
 */
export async function optimizeImageForUpload(
  file: File,
  options: ImageOptimizationOptions = {}
): Promise<File> {
  if (typeof window === "undefined") return file;
  if (!file.type || !file.type.startsWith("image/") || SKIPPED_MIME_TYPES.has(file.type)) {
    return file;
  }

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = options.quality ?? DEFAULT_QUALITY;

  let loaded: Awaited<ReturnType<typeof loadImageElement>> | null = null;
  let canvas: HTMLCanvasElement | null = null;

  try {
    loaded = await loadImageElement(file);
    const { source, width, height } = loaded;
    if (!width || !height) return file;

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const wasResized = scale < 1;

    canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

    let blob = await canvasToBlob(canvas, "image/webp", quality);
    let outputMime = "image/webp";
    let outputExt = "webp";

    // Older Safari may fall back to image/png when image/webp is unsupported
    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
      outputMime = "image/jpeg";
      outputExt = "jpg";
    }

    if (!blob) return file;

    // If image was not resized and output is not smaller than original, keep original
    if (!wasResized && blob.size >= file.size) {
      return file;
    }

    const optimizedName = replaceExtension(file.name, outputExt);
    return new File([blob], optimizedName, {
      type: outputMime,
      lastModified: file.lastModified,
    });
  } catch (err) {
    console.warn(`Image optimization fallback for ${file.name}:`, err);
    return file;
  } finally {
    loaded?.cleanup();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
