import type { PhotoCrop } from '../types';

export const DEFAULT_CROP: PhotoCrop = { x: 50, y: 50, zoom: 1 };

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeCoverDrawRect(
  imgW: number,
  imgH: number,
  boxSize: number,
  crop: PhotoCrop,
): {
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  overflowX: number;
  overflowY: number;
} {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const baseScale = Math.max(boxSize / safeW, boxSize / safeH);
  const zoom = clamp(crop.zoom, 1, 3);
  const scale = baseScale * zoom;
  const drawW = safeW * scale;
  const drawH = safeH * scale;
  const overflowX = Math.max(0, drawW - boxSize);
  const overflowY = Math.max(0, drawH - boxSize);
  const drawX = -(clamp(crop.x, 0, 100) / 100) * overflowX;
  const drawY = -(clamp(crop.y, 0, 100) / 100) * overflowY;
  return { drawX, drawY, drawW, drawH, overflowX, overflowY };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel yüklenemedi'));
    img.src = src;
  });
}

export async function resizeSourcePhoto(
  file: File,
  maxDim = 640,
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderCroppedAvatar(
  sourceDataUrl: string,
  crop: PhotoCrop,
  outSize = 256,
): Promise<string> {
  const img = await loadImage(sourceDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  const { drawX, drawY, drawW, drawH } = computeCoverDrawRect(
    img.width,
    img.height,
    outSize,
    crop,
  );
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  return canvas.toDataURL('image/jpeg', 0.84);
}
