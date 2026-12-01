import type { SheetCell } from '../domain/cardSheet';
import { AssetValidationError, sniffImageMime } from './assetValidation';
import { MAX_IMAGE_SIDE } from './imageResize';
import { repo } from './repository';

/** A sheet is only read, never stored (its cut pieces are), so it may be larger than a single uploaded image. */
export const MAX_SHEET_BYTES = 50 * 1024 * 1024;

const LOSSY_QUALITY = 0.92;

export interface SheetImage {
  file: File;
  /** File name without its extension, used to name the cards. */
  name: string;
  width: number;
  height: number;
  /** Object URL of the file for previews; revoke it when done. */
  url: string;
}

/** Checks that `file` is a PNG / JPEG / WebP image of an accepted size and reads its pixel size. */
export async function readSheetImage(file: File): Promise<SheetImage> {
  if (file.size > MAX_SHEET_BYTES) {
    throw new AssetValidationError(
      `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit for a sheet is ${MAX_SHEET_BYTES / 1024 / 1024} MB.`,
    );
  }
  if (!sniffImageMime(new Uint8Array(await file.slice(0, 16).arrayBuffer()))) {
    throw new AssetValidationError(`"${file.name}" is not a PNG, JPEG or WebP image.`);
  }
  const bitmap = await decode(file);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return { file, name: file.name.replace(/\.[^.]+$/, ''), ...size, url: URL.createObjectURL(file) };
}

async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new AssetValidationError('The image could not be read (it may be damaged or too large for this browser).');
  }
}

function encode(canvas: HTMLCanvasElement | OffscreenCanvas, mime: string): Promise<Blob | null> {
  const quality = mime === 'image/png' ? undefined : LOSSY_QUALITY;
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: mime, quality });
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

function makeCanvas(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Cuts the `cells` out of the sheet and stores each as an image asset (same type as the sheet, so PNG keeps its
 * transparency; pieces larger than the upload limit are shrunk). Returns the asset ids in the order of `cells`.
 * `onProgress` gets the number of pieces done.
 */
export async function cutSheet(sheet: SheetImage, cells: readonly SheetCell[], onProgress?: (done: number) => void): Promise<string[]> {
  const mime = sniffImageMime(new Uint8Array(await sheet.file.slice(0, 16).arrayBuffer())) ?? 'image/png';
  const ext = mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'webp';
  const bitmap = await decode(sheet.file);
  try {
    const ids: string[] = [];
    for (const cell of cells) {
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(cell.width, cell.height));
      const w = Math.max(1, Math.round(cell.width * scale));
      const h = Math.max(1, Math.round(cell.height * scale));
      const canvas = makeCanvas(w, h);
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
      if (!ctx) throw new Error('Images cannot be drawn in this browser.');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, cell.x, cell.y, cell.width, cell.height, 0, 0, w, h);
      const blob = await encode(canvas, mime);
      if (!blob) throw new Error('A piece of the sheet could not be saved.');
      ids.push(await repo.addAsset(new File([blob], `${sheet.name} ${cell.index + 1}.${ext}`, { type: mime })));
      onProgress?.(ids.length);
    }
    return ids;
  } finally {
    bitmap.close();
  }
}
