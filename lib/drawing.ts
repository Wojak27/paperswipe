export interface StrokePoint {
  x: number; // Normalized 0-1 relative to page width
  y: number; // Normalized 0-1 relative to page height
  pressure: number; // 0-1 from PointerEvent.pressure
}

export interface Stroke {
  id: string;
  points: StrokePoint[];
  color: string;
  width: number; // Base width in px
  tool: 'pen' | 'highlighter' | 'eraser';
  pageNumber: number;
}

export interface InkAnnotationData {
  type: 'ink';
  id: string;
  strokes: Stroke[];
  pageWidth: number;
  pageHeight: number;
}

export function generateStrokeId(): string {
  return `stroke-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Smooth a set of points using Catmull-Rom interpolation.
 * Returns a denser set of points for smoother rendering.
 */
export function smoothPoints(points: StrokePoint[], segments = 4): StrokePoint[] {
  if (points.length < 3) return points;

  const result: StrokePoint[] = [points[0]];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[Math.min(points.length - 1, i + 1)];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    for (let t = 1; t <= segments; t++) {
      const s = t / segments;
      const s2 = s * s;
      const s3 = s2 * s;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * s +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * s2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * s3);

      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * s +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * s2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * s3);

      const pressure = p1.pressure + (p2.pressure - p1.pressure) * s;

      result.push({ x, y, pressure });
    }
  }

  return result;
}

/**
 * Render a single stroke onto a canvas context.
 * Coordinates should be pre-scaled to canvas dimensions.
 */
export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  canvasWidth: number,
  canvasHeight: number,
) {
  if (stroke.points.length < 2) return;

  const smoothed = smoothPoints(stroke.points);

  ctx.save();

  if (stroke.tool === 'highlighter') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.35;
  } else if (stroke.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
  }

  ctx.strokeStyle = stroke.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();

  for (let i = 0; i < smoothed.length; i++) {
    const p = smoothed[i];
    const px = p.x * canvasWidth;
    const py = p.y * canvasHeight;

    // Vary width by pressure
    const pressureWidth = stroke.width * (0.5 + p.pressure * 0.5);
    ctx.lineWidth = pressureWidth;

    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }

  ctx.stroke();
  ctx.restore();
}

/**
 * Simplify a stroke by removing points that are very close together.
 * This reduces storage size while maintaining visual quality.
 */
export function simplifyStroke(points: StrokePoint[], tolerance = 0.001): StrokePoint[] {
  if (points.length < 3) return points;

  const result: StrokePoint[] = [points[0]];

  for (let i = 1; i < points.length - 1; i++) {
    const prev = result[result.length - 1];
    const curr = points[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist >= tolerance) {
      result.push(curr);
    }
  }

  result.push(points[points.length - 1]);
  return result;
}
