'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import {
  type Stroke,
  type StrokePoint,
  generateStrokeId,
  renderStroke,
  simplifyStroke,
} from '@/lib/drawing';

export interface DrawingCanvasProps {
  width: number;
  height: number;
  strokes: Stroke[];
  onStrokesChange: (strokes: Stroke[]) => void;
  tool: 'pen' | 'highlighter' | 'eraser';
  color: string;
  strokeWidth: number;
  pageNumber: number;
  disabled?: boolean;
  className?: string;
}

export default function DrawingCanvas({
  width,
  height,
  strokes,
  onStrokesChange,
  tool,
  color,
  strokeWidth,
  pageNumber,
  disabled = false,
  className = '',
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  // Initialize offscreen canvas for completed strokes
  useEffect(() => {
    const offscreen = document.createElement('canvas');
    offscreen.width = width * dpr;
    offscreen.height = height * dpr;
    offscreenCanvasRef.current = offscreen;
  }, [width, height, dpr]);

  // Render completed strokes to offscreen canvas
  const renderCompletedStrokes = useCallback(() => {
    const offscreen = offscreenCanvasRef.current;
    if (!offscreen) return;

    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, offscreen.width, offscreen.height);
    ctx.scale(dpr, dpr);

    const pageStrokes = strokes.filter((s) => s.pageNumber === pageNumber);
    for (const stroke of pageStrokes) {
      renderStroke(ctx, stroke, width, height);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset transform
  }, [strokes, pageNumber, width, height, dpr]);

  // Re-render offscreen canvas when strokes change
  useEffect(() => {
    renderCompletedStrokes();
    renderFrame();
  }, [strokes, renderCompletedStrokes]);

  // Composite offscreen + active stroke onto visible canvas
  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const offscreen = offscreenCanvasRef.current;
    if (!canvas || !offscreen) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw completed strokes from offscreen
    ctx.drawImage(offscreen, 0, 0);

    // Draw active stroke
    const active = activeStrokeRef.current;
    if (active && active.points.length > 1) {
      ctx.save();
      ctx.scale(dpr, dpr);
      renderStroke(ctx, active, width, height);
      ctx.restore();
    }
  }, [width, height, dpr]);

  const getPointerPosition = useCallback(
    (e: React.PointerEvent): StrokePoint | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;

      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;

      // Clamp to 0-1
      return {
        x: Math.max(0, Math.min(1, x)),
        y: Math.max(0, Math.min(1, y)),
        pressure: e.pressure || 0.5,
      };
    },
    [],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();

      const point = getPointerPosition(e);
      if (!point) return;

      // Capture pointer for reliable tracking
      (e.target as HTMLElement).setPointerCapture(e.pointerId);

      if (tool === 'eraser') {
        // Eraser: find and remove strokes near this point
        const threshold = 0.02; // 2% of canvas dimension
        const pageStrokes = strokes.filter((s) => s.pageNumber === pageNumber);
        const remaining = strokes.filter((s) => {
          if (s.pageNumber !== pageNumber) return true;
          // Check if any point in the stroke is near the eraser
          return !s.points.some(
            (p) =>
              Math.abs(p.x - point.x) < threshold &&
              Math.abs(p.y - point.y) < threshold,
          );
        });
        if (remaining.length !== strokes.length) {
          onStrokesChange(remaining);
        }
        return;
      }

      const newStroke: Stroke = {
        id: generateStrokeId(),
        points: [point],
        color,
        width: strokeWidth,
        tool,
        pageNumber,
      };

      activeStrokeRef.current = newStroke;
      setIsDrawing(true);
    },
    [disabled, tool, color, strokeWidth, pageNumber, strokes, onStrokesChange, getPointerPosition],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDrawing || disabled) return;
      e.preventDefault();
      e.stopPropagation();

      const point = getPointerPosition(e);
      if (!point || !activeStrokeRef.current) return;

      activeStrokeRef.current.points.push(point);
      renderFrame();
    },
    [isDrawing, disabled, getPointerPosition, renderFrame],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!isDrawing || disabled) return;
      e.preventDefault();

      const active = activeStrokeRef.current;
      if (active && active.points.length > 1) {
        // Simplify stroke to reduce storage size
        active.points = simplifyStroke(active.points);
        onStrokesChange([...strokes, active]);
      }

      activeStrokeRef.current = null;
      setIsDrawing(false);
    },
    [isDrawing, disabled, strokes, onStrokesChange],
  );

  // Handle eraser drag
  const handleEraserMove = useCallback(
    (e: React.PointerEvent) => {
      if (tool !== 'eraser' || disabled) return;
      if (e.buttons === 0) return; // Not pressed

      const point = getPointerPosition(e);
      if (!point) return;

      const threshold = 0.02;
      const remaining = strokes.filter((s) => {
        if (s.pageNumber !== pageNumber) return true;
        return !s.points.some(
          (p) =>
            Math.abs(p.x - point.x) < threshold &&
            Math.abs(p.y - point.y) < threshold,
        );
      });
      if (remaining.length !== strokes.length) {
        onStrokesChange(remaining);
      }
    },
    [tool, disabled, pageNumber, strokes, onStrokesChange, getPointerPosition],
  );

  return (
    <canvas
      ref={canvasRef}
      width={width * dpr}
      height={height * dpr}
      style={{
        width,
        height,
        touchAction: 'none',
        cursor: disabled
          ? 'default'
          : tool === 'eraser'
            ? 'crosshair'
            : 'crosshair',
      }}
      className={`${className}`}
      onPointerDown={handlePointerDown}
      onPointerMove={tool === 'eraser' ? handleEraserMove : handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    />
  );
}
