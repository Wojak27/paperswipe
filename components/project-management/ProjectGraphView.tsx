'use client';

import { useEffect, useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useToast } from '@/components/ui/toast';

// Dynamically import ForceGraph2D to avoid SSR issues
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[600px] flex items-center justify-center border border-border rounded-lg bg-secondary/20">
      <p className="text-muted-foreground">Loading graph...</p>
    </div>
  ),
});

interface GraphNode {
  id: string;
  name: string;
  val: number;
  color: string;
  inProject: boolean;
  citationCount?: number;
  publishedAt?: string;
  interactionStatus?: 'hot' | 'skip' | 'bookmark' | null;
}

interface GraphLink {
  source: string;
  target: string;
  value: number;
}

interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

interface ProjectGraphViewProps {
  projectId: string;
  papers?: any[];
  selectedPaperId?: string | null;
  filterMode?: 1 | 2 | 3;
  timeBasedLayout?: boolean;
  onNodeClick?: (paperId: string, isExternal: boolean, nodeData?: GraphNode) => void;
}

// Helper function to convert hex color to RGB values
function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [155, 163, 175]; // fallback grey
  return [
    parseInt(result[1], 16),
    parseInt(result[2], 16),
    parseInt(result[3], 16),
  ];
}

export default function ProjectGraphView({ projectId, selectedPaperId, filterMode = 2, timeBasedLayout = false, onNodeClick }: ProjectGraphViewProps) {
  const [rawGraphData, setRawGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [loading, setLoading] = useState(true);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const prevFilterMode = useRef(filterMode);
  const { showToast } = useToast();
  const graphRef = useRef<any>();
  const containerRef = useRef<HTMLDivElement>(null);
  const hasZoomedRef = useRef(false); // Track if we've done initial zoom
  const hoveredNodeRef = useRef<string | null>(null); // Track hovered node for transparency

  useEffect(() => {
    fetchGraphData();
    hasZoomedRef.current = false; // Reset zoom flag when project changes
  }, [projectId]);

  // Configure D3 forces: uniform spacing, links don't pull nodes closer
  useEffect(() => {
    if (graphRef.current) {
      // Moderate repulsion for uniform spacing
      graphRef.current.d3Force('charge')?.strength(-120).distanceMax(300);
      // All links same distance so connection count doesn't affect spacing
      graphRef.current.d3Force('link')?.distance(80).strength(0.1);
    }
  }, [graphData]);

  // Filter graph data based on filterMode
  useEffect(() => {
    const projectNodes = rawGraphData.nodes.filter(node => node.inProject);
    const projectNodeIds = new Set(projectNodes.map(node => node.id));

    if (filterMode === 1) {
      // Mode 1: Only show project papers and their direct connections
      const projectLinks = rawGraphData.links.filter(link =>
        projectNodeIds.has(typeof link.source === 'string' ? link.source : (link.source as any).id) &&
        projectNodeIds.has(typeof link.target === 'string' ? link.target : (link.target as any).id)
      );
      setGraphData({ nodes: projectNodes, links: projectLinks });
    } else if (filterMode === 2) {
      // Mode 2: Show external references that connect at least 2 project papers
      // Count how many project papers cite each external reference
      const externalCitationCounts = new Map<string, number>();

      rawGraphData.links.forEach(link => {
        const sourceId = typeof link.source === 'string' ? link.source : (link.source as any).id;
        const targetId = typeof link.target === 'string' ? link.target : (link.target as any).id;

        // If source is a project paper and target is external
        if (projectNodeIds.has(sourceId) && !projectNodeIds.has(targetId)) {
          externalCitationCounts.set(targetId, (externalCitationCounts.get(targetId) || 0) + 1);
        }
      });

      // Filter external nodes: only keep those cited by 2+ papers
      const connectingExternalNodes = rawGraphData.nodes.filter(node =>
        !node.inProject && (externalCitationCounts.get(node.id) || 0) >= 2
      );

      // Combine project nodes with connecting external nodes
      const filteredNodes = [...projectNodes, ...connectingExternalNodes];
      const filteredNodeIds = new Set(filteredNodes.map(node => node.id));

      // Filter links: include internal links and links to/from connecting external nodes
      const filteredLinks = rawGraphData.links.filter(link => {
        const sourceId = typeof link.source === 'string' ? link.source : (link.source as any).id;
        const targetId = typeof link.target === 'string' ? link.target : (link.target as any).id;
        return filteredNodeIds.has(sourceId) && filteredNodeIds.has(targetId);
      });

      setGraphData({ nodes: filteredNodes, links: filteredLinks });
    } else {
      // Mode 3: Show all references
      setGraphData(rawGraphData);
    }
    // Reheat simulation for smooth transition when filter mode changes
    if (prevFilterMode.current !== filterMode) {
      prevFilterMode.current = filterMode;
      // Brief delay to let React update the graph data, then reheat
      setTimeout(() => {
        if (graphRef.current) {
          graphRef.current.d3ReheatSimulation?.();
          // Zoom to fit after the new layout settles
          setTimeout(() => {
            graphRef.current?.zoomToFit(400, 50);
          }, 800);
        }
      }, 50);
    }
  }, [filterMode, rawGraphData]);

  // Handle responsive sizing
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const width = containerRef.current.offsetWidth;
        const height = typeof window !== 'undefined' && window.innerWidth < 768
          ? Math.min(window.innerHeight * 0.6, 500) // Mobile: 60% viewport height, max 500px
          : 600; // Desktop: fixed 600px
        setDimensions({ width, height });
      }
    };

    updateDimensions();
    window.addEventListener('resize', updateDimensions);

    // Use ResizeObserver to detect when the panel is resized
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

  const fetchGraphData = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/projects/${projectId}/graph`);

      if (!response.ok) {
        throw new Error('Failed to fetch graph data');
      }

      const data = await response.json();
      setRawGraphData(data);
    } catch (error) {
      console.error('Error fetching graph data:', error);
      showToast({
        message: 'Failed to load graph visualization',
        type: 'error'
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div ref={containerRef} className="w-full" style={{ height: `${dimensions.height}px` }}>
        <div className="w-full h-full flex items-center justify-center border border-border rounded-lg bg-secondary/20">
          <p className="text-muted-foreground">Loading graph...</p>
        </div>
      </div>
    );
  }

  if (graphData.nodes.length === 0) {
    return (
      <div ref={containerRef} className="w-full" style={{ height: `${dimensions.height}px` }}>
        <div className="w-full h-full flex items-center justify-center border border-border rounded-lg bg-secondary/20">
          <div className="text-center">
            <p className="text-muted-foreground mb-2">No papers to visualize</p>
            <p className="text-sm text-muted-foreground">Add papers to this project to see connections</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full border border-border rounded-lg overflow-hidden bg-background" style={{ height: `${dimensions.height}px` }}>
      <ForceGraph2D
        ref={graphRef}
        graphData={graphData}
        width={dimensions.width}
        height={dimensions.height}
        onEngineTick={timeBasedLayout ? () => {
          // When time-based layout is enabled, constrain X position by publication date
          const nodes = graphData.nodes.filter(n => n.publishedAt);
          if (nodes.length === 0) return;

          const dates = nodes.map(n => new Date(n.publishedAt!).getTime());
          const minDate = Math.min(...dates);
          const maxDate = Math.max(...dates);
          const dateRange = maxDate - minDate || 1;

          // Pull nodes toward their time-based X position
          graphData.nodes.forEach((node: any) => {
            if (node.publishedAt && node.x !== undefined) {
              const nodeDate = new Date(node.publishedAt).getTime();
              const targetX = ((nodeDate - minDate) / dateRange) * (dimensions.width - 100) + 50;
              // Gradually move toward target X position
              node.x += (targetX - node.x) * 0.1;
            }
          });
        } : undefined}
        nodeLabel={(node: any) => {
          // Format label for hover tooltip - handle all formats defensively
          const name = node.name;

          // Already a string - return as is
          if (typeof name === 'string') {
            return name;
          }

          // CitationMetadata object - extract title or id
          if (name && typeof name === 'object') {
            if ('title' in name && name.title) {
              return name.title;
            }
            if ('id' in name) {
              return name.id;
            }
          }

          // Fallback for any other case
          return 'Unknown';
        }}
        nodeRelSize={12}
        nodeColor={(node: any) => node.color}
        linkWidth={(link: any) => Math.max(link.value, 1)}
        linkDirectionalArrowLength={6}
        linkDirectionalArrowRelPos={1}
        linkDirectionalParticles={1}
        linkDirectionalParticleSpeed={0.002}
        linkDirectionalParticleWidth={(link: any) => Math.max(link.value * 2, 2)}
        linkColor={() => 'rgba(100, 100, 100, 0.4)'}
        onNodeHover={(node: any) => {
          hoveredNodeRef.current = node ? node.id : null;
        }}
        nodeCanvasObject={(node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
          // Defensive: ensure label is always a string (in case node.name is an object)
          let label: string;
          if (typeof node.name === 'string') {
            label = node.name;
          } else if (node.name && typeof node.name === 'object' && 'id' in node.name) {
            // If it's a CitationMetadata object, extract the title or use the id
            label = (node.name as any).title || (node.name as any).id || 'Unknown';
          } else {
            label = String(node.name || 'Unknown');
          }

          const fontSize = 12 / globalScale;
          ctx.font = `${fontSize}px Sans-Serif`;

          const isProjectPaper = node.inProject;
          const isSelected = selectedPaperId && node.id === selectedPaperId;
          const isHovered = hoveredNodeRef.current === node.id;

          // Use node.val for dynamic sizing (logarithmically scaled based on citations)
          const nodeRadius = node.val || 8;

          // Draw selection ring if selected
          if (isSelected) {
            ctx.strokeStyle = 'hsl(var(--primary))';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(node.x, node.y, nodeRadius + 3, 0, 2 * Math.PI, false);
            ctx.stroke();
          }

          // Draw node circle with conditional transparency
          let nodeOpacity = 1;
          if (!isProjectPaper) {
            // External nodes: default to transparent, opaque on hover
            nodeOpacity = isHovered ? 1.0 : 0.3;
          }

          const color = node.color || '#3b82f6';
          const [r, g, b] = hexToRgb(color);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${nodeOpacity})`;
          ctx.beginPath();
          ctx.arc(node.x, node.y, nodeRadius, 0, 2 * Math.PI, false);
          ctx.fill();

          // Label rendering: project papers in black above nodes, external in grey behind
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          if (isProjectPaper) {
            // Project papers: always show label in black, positioned above node
            const textWidth = ctx.measureText(label).width;
            const bckgDimensions = [textWidth + fontSize * 0.4, fontSize + fontSize * 0.2];
            const labelOffset = -(nodeRadius + 6);

            // White background for readability
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.fillRect(
              node.x - bckgDimensions[0] / 2,
              node.y + labelOffset - bckgDimensions[1] / 2,
              bckgDimensions[0],
              bckgDimensions[1]
            );

            ctx.fillStyle = '#000';
            ctx.fillText(label, node.x, node.y + labelOffset);
          } else if (globalScale > 1.5 || isHovered) {
            // External: show grey text below node only when zoomed in or hovered
            const labelOffset = nodeRadius + 4;
            ctx.fillStyle = 'rgba(156, 163, 175, 0.7)';
            ctx.fillText(label, node.x, node.y + labelOffset + fontSize / 2);
          }
        }}
        onNodeClick={(node: any) => {
          if (onNodeClick) {
            // Use callback to update paper preview
            // Pass whether this is an external citation (not in project) and full node data
            onNodeClick(node.id, !node.inProject, node as GraphNode);
          } else {
            // Fallback: Navigate to paper detail page only for project papers
            if (node.inProject) {
              window.location.href = `/paper/${node.id}`;
            }
          }
        }}
        cooldownTicks={200}
        d3AlphaMin={0.001}
        d3AlphaDecay={0.02}
        d3VelocityDecay={0.4}
        warmupTicks={100}
        onEngineStop={() => {
          // Only zoom to fit on initial project load, not on every interaction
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
      <div className="absolute bottom-4 left-4 bg-background/90 backdrop-blur-sm border border-border rounded-lg p-3 text-xs space-y-1.5">
        <p className="font-semibold mb-2">Legend</p>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-[#22c55e]" />
          <span className="text-muted-foreground">Liked</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-[#ef4444]" />
          <span className="text-muted-foreground">Disliked</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-[#3b82f6]" />
          <span className="text-muted-foreground">Unseen</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-[#f59e0b]" />
          <span className="text-muted-foreground">Bookmarked</span>
        </div>
        {filterMode >= 2 && (
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#9ca3af] opacity-60" />
            <span className="text-muted-foreground">
              {filterMode === 2 ? 'Connecting ref.' : 'External ref.'}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <span className="inline-block w-4 border-t border-muted-foreground" />
          <span className="text-muted-foreground">Citation link</span>
        </div>
      </div>
    </div>
  );
}
