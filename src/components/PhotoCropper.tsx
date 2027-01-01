import React, { useEffect, useRef } from 'react';
import type { PhotoCrop } from '../types';
import { computeCoverDrawRect, DEFAULT_CROP } from '../utils/image';

interface PhotoCropperProps {
  source: string;
  crop: PhotoCrop;
  onChange: (next: PhotoCrop) => void;
  onDone: () => void;
}

const PREVIEW_CSS_SIZE = 168;
const CANVAS_SIZE = 256;

export const PhotoCropper: React.FC<PhotoCropperProps> = ({
  source,
  crop,
  onChange,
  onDone,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origCrop: PhotoCrop;
  } | null>(null);

  const draw = (img: HTMLImageElement, activeCrop: PhotoCrop) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const { drawX, drawY, drawW, drawH } = computeCoverDrawRect(
      img.width,
      img.height,
      CANVAS_SIZE,
      activeCrop,
    );
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  };

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      draw(img, crop);
    };
    img.src = source;
    return () => {
      cancelled = true;
    };
  }, [source]);

  useEffect(() => {
    if (imgRef.current) {
      draw(imgRef.current, crop);
    }
  }, [crop]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origCrop: crop,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const img = imgRef.current;
    if (!drag || !img) return;
    const ratio = CANVAS_SIZE / PREVIEW_CSS_SIZE;
    const dx = (e.clientX - drag.startX) * ratio;
    const dy = (e.clientY - drag.startY) * ratio;

    const { overflowX, overflowY } = computeCoverDrawRect(
      img.width,
      img.height,
      CANVAS_SIZE,
      drag.origCrop,
    );

    const nextX =
      overflowX > 1
        ? Math.max(0, Math.min(100, drag.origCrop.x - (dx / overflowX) * 100))
        : drag.origCrop.x;
    const nextY =
      overflowY > 1
        ? Math.max(0, Math.min(100, drag.origCrop.y - (dy / overflowY) * 100))
        : drag.origCrop.y;

    onChange({
      x: Math.round(nextX * 10) / 10,
      y: Math.round(nextY * 10) / 10,
      zoom: drag.origCrop.zoom,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div className="photo-cropper">
      <div className="cropper-stage">
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="cropper-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        />
      </div>
      <span className="cropper-hint">Görseli sürükleyerek hizalayın</span>
      <label className="cropper-zoom" htmlFor="photo-zoom-slider">
        <span>Yakınlaştır</span>
        <input
          id="photo-zoom-slider"
          name="photoZoom"
          type="range"
          min={1}
          max={2.5}
          step={0.05}
          value={crop.zoom}
          onChange={(e) => onChange({ ...crop, zoom: Number(e.target.value) })}
        />
        <span>{crop.zoom.toFixed(1)}x</span>
      </label>
      <div className="cropper-actions">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onChange(DEFAULT_CROP)}
        >
          Ortala
        </button>
        <button type="button" className="btn-primary" onClick={onDone}>
          Tamam
        </button>
      </div>
    </div>
  );
};
