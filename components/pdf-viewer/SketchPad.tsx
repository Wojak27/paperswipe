'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { Pen, Highlighter, Eraser, Undo2, Trash2, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DrawingCanvas from './DrawingCanvas';
import { type Stroke } from '@/lib/drawing';

interface SketchPadProps {
  strokes: Stroke[];
  onStrokesChange: (strokes: Stroke[]) => void;
  className?: string;
}

const INK_COLORS = ['#000000', '#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6'];

const WIDTHS = [
  { label: 'Fine', value: 2 },
  { label: 'Medium', value: 4 },
  { label: 'Thick', value: 8 },
];

export default function SketchPad({ strokes, onStrokesChange, className = '' }: SketchPadProps) {
  const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [color, setColor] = useState('#000000');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 400, height: 300 });

  // Measure container width to set canvas dimensions
  useEffect(() => {
    const measure = () => {
      if (containerRef.current) {
        const w = containerRef.current.clientWidth;
        setDimensions({ width: w, height: Math.min(400, Math.max(250, w * 0.6)) });
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const handleUndo = useCallback(() => {
    if (strokes.length === 0) return;
    onStrokesChange(strokes.slice(0, -1));
  }, [strokes, onStrokesChange]);

  const handleClear = useCallback(() => {
    if (strokes.length === 0) return;
    onStrokesChange([]);
  }, [strokes, onStrokesChange]);

  const handleExportImage = useCallback(() => {
    const canvas = containerRef.current?.querySelector('canvas');
    if (!canvas) return;

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = 'sketch.png';
    link.href = dataUrl;
    link.click();
  }, []);

  return (
    <div className={`flex flex-col gap-2 ${className}`} ref={containerRef}>
      {/* Toolbar */}
      <div className="flex items-center gap-1 flex-wrap">
        {/* Tool selection */}
        <Button
          variant={tool === 'pen' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setTool('pen')}
          className={`h-8 px-2 ${tool === 'pen' ? 'bg-primary/10 text-primary' : ''}`}
          title="Pen"
        >
          <Pen className="h-4 w-4" />
        </Button>
        <Button
          variant={tool === 'highlighter' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setTool('highlighter')}
          className={`h-8 px-2 ${tool === 'highlighter' ? 'bg-primary/10 text-primary' : ''}`}
          title="Highlighter"
        >
          <Highlighter className="h-4 w-4" />
        </Button>
        <Button
          variant={tool === 'eraser' ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => setTool('eraser')}
          className={`h-8 px-2 ${tool === 'eraser' ? 'bg-primary/10 text-primary' : ''}`}
          title="Eraser"
        >
          <Eraser className="h-4 w-4" />
        </Button>

        <div className="w-px h-5 bg-border mx-1" />

        {/* Colors */}
        {tool !== 'eraser' && (
          <div className="flex items-center gap-1">
            {INK_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${
                  color === c ? 'border-primary scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        )}

        {/* Stroke widths */}
        <div className="flex items-center gap-0.5 ml-1">
          {WIDTHS.map((w) => (
            <Button
              key={w.label}
              variant={strokeWidth === w.value ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setStrokeWidth(w.value)}
              className="h-8 px-2"
              title={w.label}
            >
              <div
                className="rounded-full bg-current"
                style={{ width: w.value + 2, height: w.value + 2 }}
              />
            </Button>
          ))}
        </div>

        <div className="flex-1" />

        {/* Actions */}
        <Button
          variant="ghost"
          size="sm"
          onClick={handleUndo}
          disabled={strokes.length === 0}
          className="h-8 px-2"
          title="Undo"
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleClear}
          disabled={strokes.length === 0}
          className="h-8 px-2 text-destructive"
          title="Clear all"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleExportImage}
          disabled={strokes.length === 0}
          className="h-8 px-2"
          title="Download as image"
        >
          <Download className="h-4 w-4" />
        </Button>
      </div>

      {/* Canvas */}
      <div className="border border-border rounded-lg overflow-hidden bg-white dark:bg-zinc-900">
        <DrawingCanvas
          width={dimensions.width}
          height={dimensions.height}
          strokes={strokes}
          onStrokesChange={onStrokesChange}
          tool={tool}
          color={color}
          strokeWidth={strokeWidth}
          pageNumber={0}
        />
      </div>
    </div>
  );
}
