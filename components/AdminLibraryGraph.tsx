'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';

const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center border border-border rounded-lg bg-secondary/20">
      <p className="text-muted-foreground">Loading graph...</p>
    </div>
  ),
});

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
  citationCount?: number;
  publishedAt?: string;
}

interface GraphLink {
  source: string;
  target: string;
  value: number;
  similarity?: number;
}

interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

interface AdminLibraryGraphProps {
  graphData: GraphData;
  mode: 'citations' | 'similarity';
  timeBasedLayout: boolean;
  selectedNodeId?: string | null;
  onNodeClick?: (workId: string) => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [155, 163, 175];
  return [
    parseInt(result[1], 16),
    parseInt(result[2], 16),
    parseInt(result[3], 16),
  ];
}

export default function AdminLibraryGraph({
  graphData,
  mode,
  timeBasedLayout,
  selectedNodeId,
  onNodeClick,
}: AdminLibraryGraphProps) {
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const graphRef = useRef<any>();
  const containerRef = useRef<HTMLDivElement>(null);
  const hasZoomedRef = useRef(false);
  const hoveredNodeRef = useRef<string | null>(null);

  // Responsive sizing
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const width = containerRef.current.offsetWidth;
        const height = containerRef.current.offsetHeight;
        setDimensions({ width, height: Math.max(height, 400) });
      }
    };

    updateDimensions();
    window.addEventListener('resize', updateDimensions);

    const resizeObserver = new ResizeObserver(() => {
      updateDimensions();
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener('resize', updateDimensions);
      resizeObserver.disconnect();
    };
  }, []);

  // Reset zoom when data changes
  useEffect(() => {
    hasZoomedRef.current = false;
  }, [graphData]);

  const handleEngineTick = useCallback(() => {
    if (!timeBasedLayout) return;

    const nodes = graphData.nodes.filter(n => n.publishedAt);
    if (nodes.length === 0) return;

    const dates = nodes.map(n => new Date(n.publishedAt!).getTime());
    const minDate = Math.min(...dates);
    const maxDate = Math.max(...dates);
    const dateRange = maxDate - minDate || 1;

    graphData.nodes.forEach((node: any) => {
      if (node.publishedAt && node.x !== undefined) {
        const nodeDate = new Date(node.publishedAt).getTime();
        const targetX = ((nodeDate - minDate) / dateRange) * (dimensions.width - 100) + 50;
        node.x += (targetX - node.x) * 0.1;
      }
    });
  }, [timeBasedLayout, graphData, dimensions.width]);

  if (graphData.nodes.length === 0) {
    return (
      <div ref={containerRef} className="w-full h-full flex items-center justify-center border border-border rounded-lg bg-secondary/20">
        <div className="text-center">
          <p className="text-muted-foreground mb-2">No papers to visualize</p>
          <p className="text-sm text-muted-foreground">
            {mode === 'similarity'
              ? 'No embeddings available yet. Run the embedding generation job to enable similarity view.'
              : 'No citation data found for the selected papers.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full border border-border rounded-lg overflow-hidden bg-background">
      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        width={dimensions.width}
        height={dimensions.height}
        onEngineTick={timeBasedLayout ? handleEngineTick : undefined}
        nodeLabel={(node: any) => {
          if (typeof node.name === 'string') return node.name;
          return 'Unknown';
        }}
        nodeRelSize={8}
        nodeColor={(node: any) => node.color}
        linkWidth={(link: any) => {
          if (mode === 'similarity' && link.similarity) {
            return Math.max((link.similarity - 0.8) * 10, 0.5);
          }
          return Math.max(link.value, 1);
        }}
        linkDirectionalArrowLength={mode === 'citations' ? 6 : 0}
        linkDirectionalArrowRelPos={1}
        linkDirectionalParticles={mode === 'citations' ? 1 : 0}
        linkDirectionalParticleSpeed={0.002}
        linkDirectionalParticleWidth={(link: any) => Math.max(link.value * 2, 2)}
        linkColor={(link: any) => {
          if (mode === 'similarity' && link.similarity) {
            const alpha = Math.min(Math.max((link.similarity - 0.8) * 3, 0.1), 0.6);
            return `rgba(139, 92, 246, ${alpha})`;
          }
          return 'rgba(100, 100, 100, 0.4)';
        }}
        onNodeHover={(node: any) => {
          hoveredNodeRef.current = node ? node.id : null;
        }}
        nodeCanvasObject={(node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
          const label = typeof node.name === 'string' ? node.name : 'Unknown';
          const fontSize = 12 / globalScale;
          ctx.font = `${fontSize}px Sans-Serif`;

          const isSelected = selectedNodeId && node.id === selectedNodeId;
          const isHovered = hoveredNodeRef.current === node.id;
          const nodeRadius = node.val || 8;

          // Selection ring
          if (isSelected) {
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(node.x, node.y, nodeRadius + 3, 0, 2 * Math.PI, false);
            ctx.stroke();
          }

          // Node circle
          const nodeOpacity = isHovered ? 1.0 : 0.8;
          const color = node.color || '#3b82f6';
          const [r, g, b] = hexToRgb(color);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${nodeOpacity})`;
          ctx.beginPath();
          ctx.arc(node.x, node.y, nodeRadius, 0, 2 * Math.PI, false);
          ctx.fill();

          // Label: show when zoomed in enough
          if (globalScale > 1.2 || isHovered || isSelected) {
            const textWidth = ctx.measureText(label).width;
            const bckgDimensions = [textWidth, fontSize].map(n => n + fontSize * 0.2);
            const labelOffset = nodeRadius + 4;

            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.fillRect(
              node.x - bckgDimensions[0] / 2,
              node.y + labelOffset,
              bckgDimensions[0],
              bckgDimensions[1]
            );

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#000';
            ctx.fillText(label, node.x, node.y + labelOffset + bckgDimensions[1] / 2);
          }
        }}
        onNodeClick={(node: any) => {
          if (onNodeClick) {
            onNodeClick(node.id);
          }
        }}
        cooldownTicks={200}
        d3AlphaMin={0.001}
        d3AlphaDecay={0.02}
        d3VelocityDecay={0.4}
        warmupTicks={100}
        onEngineStop={() => {
          if (!hasZoomedRef.current) {
            setTimeout(() => {
              graphRef.current?.zoomToFit(400, 50);
              hasZoomedRef.current = true;
            }, 100);
          }
        }}
        enableNodeDrag={true}
        enableZoomInteraction={true}
        enablePanInteraction={true}
      />
      <div className="absolute bottom-4 left-4 bg-background/90 backdrop-blur-sm border border-border rounded-lg p-3 text-xs">
        <p className="font-semibold mb-1">
          {mode === 'citations' ? 'Citation Graph' : 'Similarity Graph'}
        </p>
        <p className="text-muted-foreground">
          {mode === 'citations'
            ? 'Arrows show citation relationships'
            : 'Lines show content similarity'}
        </p>
        <p className="text-muted-foreground">
          Showing {graphData.nodes.length} papers, {graphData.links.length} connections
        </p>
        <p className="text-muted-foreground">Click nodes to view details</p>
      </div>
    </div>
  );
}
