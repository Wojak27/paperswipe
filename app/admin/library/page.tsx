'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, Grid, List as ListIcon, Loader2, BookOpen } from 'lucide-react';


// Dynamic import for Graph to avoid SSR
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false });

export default function LibraryPage() {
  const [activeTab, setActiveTab] = useState('graph');
  const [searchQuery, setSearchQuery] = useState('');
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  const [papers, setPapers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [squares, setSquares] = useState(false); // unused
  const [selectedPaper, setSelectedPaper] = useState<any>(null);
  const graphRef = useRef<any>();
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const containerRef = useRef<HTMLDivElement>(null);
  
  // New States
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [isIngesting, setIsIngesting] = useState(false);

  // Responsive graph
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: window.innerHeight - 250 // Adjust for header
        });
      }
    };

    window.addEventListener('resize', updateDimensions);
    updateDimensions();

    return () => window.removeEventListener('resize', updateDimensions);
  }, [activeTab]);

  // Configure Graph Physics to reflect similarity as distance
  useEffect(() => {
    // Give it a moment to mount
    const timer = setTimeout(() => {
        if (graphRef.current) {
            const fg = graphRef.current;
            
            // 1. Link Force: Distance inversely proportional to similarity
            // High sim (1.0) -> Short distance (close)
            // Low sim (0.8) -> Long distance (far)
            // We use a steep multiplier because similarity range is narrow [0.82, 1.0]
            fg.d3Force('link').distance((link: any) => {
                const sim = link.similarity || 0;
                return 1000 * (1 - sim) + 20; 
            });
    
            // 2. Charge Force: Strong repulsion to reduce overlap
            fg.d3Force('charge').strength(-100); 
            
            // Re-heat simulation to apply new forces
            fg.d3ReheatSimulation();
        }
    }, 200);
    return () => clearTimeout(timer);
  }, [graphData, activeTab]);

  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const LIMIT = 50;

  // Fetch data
  useEffect(() => {
    // Reset offset when query changes or tab changes
    setOffset(0);
    setPapers([]);
    setHasMore(true);
    loadData(0, true);
    
    // Fetch stats
    fetch('/api/papers/search?stats=true')
        .then(res => res.json())
        .then(data => {
            if (data.totalPapers) setTotalCount(data.totalPapers);
        })
        .catch(err => console.error("Failed to fetch stats", err));
        
  }, [searchQuery, activeTab]);

  const loadData = async (currentOffset = 0, reset = false) => {
    setIsLoading(true);
    try {
      
      // Always fetch list for search or list view
      const searchRes = await fetch(`/api/papers/search?q=${encodeURIComponent(searchQuery)}&offset=${currentOffset}&limit=${LIMIT}`);
      const searchData = await searchRes.json();
      
      if (!Array.isArray(searchData)) {
        console.error("Invalid response from search API", searchData);
        // If it was a reset, strictly clear papers to be safe/empty
        if (reset) setPapers([]);
        return;
      }
      
      if (searchData.length < LIMIT) {
        setHasMore(false);
      }

      setPapers(prev => {
        // Defensive check for prev
        const currentPapers = Array.isArray(prev) ? prev : [];
        return reset ? searchData : [...currentPapers, ...searchData]
      });

      // Only fetch graph data if on graph tab and resetting (initial load)
      // Otherwise graph can get heavy if we keep re-fetching on search
      if (activeTab === 'graph' && reset) {
        const graphRes = await fetch('/api/papers/graph');
        const graphJson = await graphRes.json();
        setGraphData(graphJson);
      }

    } catch (error) {
      console.error("Failed to load library data", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadMore = () => {
    const nextOffset = offset + LIMIT;
    setOffset(nextOffset);
    loadData(nextOffset, false);
  };
  
  const handleIngest = async () => {
      setIsIngesting(true);
      try {
          const res = await fetch('/api/admin/ingest', { method: 'POST' });
          if (!res.ok) throw new Error('Ingestion failed');
          const data = await res.json();
          alert(`Ingest started! ${data.message}`);
          
          // Refresh stats
           fetch('/api/papers/search?stats=true')
                .then(res => res.json())
                .then(data => {
                    if (data.totalPapers) setTotalCount(data.totalPapers);
                });
                
      } catch (err) {
          console.error(err);
          alert('Failed to trigger ingestion');
      } finally {
          setIsIngesting(false);
      }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] w-full">
      <div className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Library</h1>
            <p className="text-sm text-muted-foreground">
              Manage and explore your collection of {totalCount !== null ? totalCount : '...'} papers
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search papers..."
                className="pl-8"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Button variant="outline" size="sm" onClick={handleIngest} disabled={isIngesting}>
                {isIngesting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {isIngesting ? 'Ingesting...' : 'Ingest New Papers'}
            </Button>
          </div>
        </div>
        <div className="px-4">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList>
              <TabsTrigger value="graph" className="flex items-center gap-2">
                <Grid className="h-4 w-4" />
                Graph View
              </TabsTrigger>
              <TabsTrigger value="list" className="flex items-center gap-2">
                <ListIcon className="h-4 w-4" />
                List View
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 border rounded-lg overflow-hidden bg-muted/10 relative">
        {isLoading && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/50 backdrop-blur-sm">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        )}

        {activeTab === 'graph' ? (
          <div ref={containerRef} className="w-full h-full bg-background">
             <ForceGraph2D
                ref={graphRef}
                width={dimensions.width}
                height={dimensions.height}
                graphData={graphData}
                nodeLabel="name"
                nodeColor={node => node.color || '#666'}
                nodeRelSize={6}
                
                d3VelocityDecay={0.3} // Lower damping for more movement settling
                warmupTicks={100} // More ticks to settle
                cooldownTicks={0} // Freeze after warmup if desired, or let it float
                
                nodeCanvasObject={(node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
                  const label = node.name;
                  const fontSize = 12 / globalScale;
                  ctx.font = `${fontSize}px Sans-Serif`;

                  ctx.beginPath();
                  ctx.fillStyle = node.color;
                  ctx.arc(node.x, node.y, 5, 0, 2 * Math.PI, false);
                  ctx.fill();

                  if (node.id === selectedPaper?.id) {
                     ctx.lineWidth = 2;
                     ctx.strokeStyle = '#fff';
                     ctx.stroke();
                  }

                  // Only draw label if zoomed in
                  if (globalScale > 1.5) {
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = '#000';
                    ctx.fillText(label, node.x, node.y + 8);
                  }
                }}
                linkColor={() => 'rgba(150,150,150,0.2)'}
                onNodeClick={node => setSelectedPaper(node)}
             />
             <div className="absolute bottom-4 left-4 bg-background/90 p-3 rounded border text-xs pointer-events-none">
               <p className="font-bold">Visualization</p>
               <p>Showing recent {graphData.nodes.length} papers</p>
               <p>Links represent content similarity</p>
               <p className="mt-1 text-muted-foreground">Click a node to preview</p>
             </div>
             
             {/* Paper Preview Side Panel */}
             {selectedPaper && (
                <div className="absolute top-0 right-0 w-96 h-full bg-background border-l shadow-xl overflow-y-auto p-6 z-10 transition-transform duration-300">
                    <div className="flex justify-between items-start mb-4">
                        <h2 className="text-xl font-bold leading-tight">{selectedPaper.name}</h2>
                        <Button variant="ghost" size="sm" onClick={() => setSelectedPaper(null)}>✕</Button>
                    </div>
                    
                    <div className="space-y-4 text-sm">
                        <div className="flex flex-wrap gap-2">
                             {(selectedPaper as any).categories?.map((cat: string) => (
                                <span key={cat} className="px-2 py-1 bg-muted rounded text-xs">{cat}</span>
                             ))}
                        </div>
                        
                        <div className="text-muted-foreground">
                            {(selectedPaper as any).authors && (
                                <p><strong>Authors:</strong> {(selectedPaper as any).authors.join(', ')}</p>
                            )}
                            <p className="mt-1">
                                <strong>Published:</strong> {new Date((selectedPaper as any).publishedAt).toLocaleDateString()}
                            </p>
                        </div>
                        
                        <div className="pt-4 border-t">
                            <Button className="w-full" onClick={() => window.open(`/paper/${selectedPaper.id}`, '_blank')}>
                                View Full Paper
                            </Button>
                        </div>
                    </div>
                </div>
             )}
          </div>
        ) : (
          <div className="h-full overflow-y-auto p-4 space-y-2">
            {papers.map((paper: any) => (
              <div key={paper.id} className="bg-background border rounded-lg p-4 hover:shadow-md transition-shadow">
                 <div className="flex justify-between items-start">
                    <h3 className="font-semibold text-lg hover:text-primary cursor-pointer">
                      <a href={`/paper/${paper.id}`} target="_blank">{paper.title}</a>
                    </h3>
                    <span className="text-xs bg-muted px-2 py-1 rounded">{paper.categories?.[0]}</span>
                 </div>
                 <p className="text-sm text-foreground/80 line-clamp-2 mt-2">{paper.abstract}</p>
                 <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                    <span>{paper.authors?.slice(0, 2).join(', ')}</span>
                    <span>{new Date(paper.published_at).toLocaleDateString()}</span>
                    {paper.pdf_path && <span className="text-green-600 font-medium flex items-center gap-1">• PDF Available</span>}
                 </div>
              </div>
            ))}
            {papers.length === 0 && !isLoading && (
              <div className="text-center py-12 text-muted-foreground">
                No papers found matching your search.
              </div>
            )}

            {papers.length > 0 && hasMore && (
              <div className="flex justify-center py-4">
                <Button 
                    variant="outline" 
                    onClick={handleLoadMore} 
                    disabled={isLoading}
                >
                    {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2"/> : null}
                    Load More
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
