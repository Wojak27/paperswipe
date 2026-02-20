"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AdminLibraryGraph from "@/components/admin-tools/AdminLibraryGraph";
import {
  Search,
  Grid,
  List as ListIcon,
  FileText,
  Loader2,
  BookOpen,
  Database,
  Brain,
  Calendar,
} from "lucide-react";

interface Stats {
  totalWorks: number;
  totalPdfs: number;
  totalWithEmbeddings: number;
  totalReferences: number;
  recentWorksLast7Days: number;
}

interface Work {
  id: string;
  title: string;
  abstract: string | null;
  publication_date: string | null;
  cited_by_count: number;
  has_pdf: boolean;
}

interface PdfEntry {
  work_id: string;
  title: string;
  pdf_hash: string;
  file_size: number;
  original_size: number;
  uploaded_by: string | null;
  is_primary: boolean;
  created_at: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  icon: any;
}) {
  return (
    <div className="border rounded-lg p-4 bg-background">
      <div className="flex items-center gap-2 text-muted-foreground mb-1">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}

export default function LibraryPage() {
  const [activeTab, setActiveTab] = useState("graph");
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  // Graph state
  const [graphMode, setGraphMode] = useState<"citations" | "similarity">(
    "citations",
  );
  const [timeBasedLayout, setTimeBasedLayout] = useState(true);
  const [graphLimit, setGraphLimit] = useState(200);
  const [graphData, setGraphData] = useState({
    nodes: [] as any[],
    links: [] as any[],
  });
  const [graphLoading, setGraphLoading] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState<any>(null);

  // Works state
  const [works, setWorks] = useState<Work[]>([]);
  const [worksLoading, setWorksLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [worksOffset, setWorksOffset] = useState(0);
  const [hasMoreWorks, setHasMoreWorks] = useState(true);

  // PDFs state
  const [pdfs, setPdfs] = useState<PdfEntry[]>([]);
  const [pdfsLoading, setPdfsLoading] = useState(false);
  const [pdfsOffset, setPdfsOffset] = useState(0);
  const [hasMorePdfs, setHasMorePdfs] = useState(true);

  // Ingest state
  const [isIngesting, setIsIngesting] = useState(false);

  // Fetch stats on mount
  useEffect(() => {
    fetchStats();
  }, []);

  // Fetch graph data when graph tab is active or settings change
  useEffect(() => {
    if (activeTab === "graph") {
      fetchGraph();
    }
  }, [activeTab, graphMode, graphLimit]);

  // Fetch works when works tab is active or search changes
  useEffect(() => {
    if (activeTab === "works") {
      setWorksOffset(0);
      setHasMoreWorks(true);
      fetchWorks(0, true);
    }
  }, [activeTab, searchQuery]);

  // Fetch PDFs when PDFs tab is active
  useEffect(() => {
    if (activeTab === "pdfs") {
      setPdfsOffset(0);
      setHasMorePdfs(true);
      fetchPdfs(0, true);
    }
  }, [activeTab]);

  async function fetchStats() {
    try {
      setStatsLoading(true);
      const res = await fetch("/api/admin/library/stats");
      if (res.ok) {
        setStats(await res.json());
      }
    } catch (err) {
      console.error("Failed to fetch stats:", err);
    } finally {
      setStatsLoading(false);
    }
  }

  async function fetchGraph() {
    try {
      setGraphLoading(true);
      setSelectedPaper(null);
      const params = new URLSearchParams({
        mode: graphMode,
        limit: String(graphLimit),
      });
      if (graphMode === "similarity") {
        params.set("threshold", "0.82");
      }
      const res = await fetch(`/api/admin/library/graph?${params}`);
      if (res.ok) {
        setGraphData(await res.json());
      }
    } catch (err) {
      console.error("Failed to fetch graph:", err);
    } finally {
      setGraphLoading(false);
    }
  }

  async function fetchWorks(offset: number, reset: boolean) {
    try {
      setWorksLoading(true);
      const params = new URLSearchParams({
        offset: String(offset),
        limit: "50",
      });
      if (searchQuery) params.set("q", searchQuery);
      const res = await fetch(`/api/admin/library/works?${params}`);
      if (res.ok) {
        const data = await res.json();
        if (data.length < 50) setHasMoreWorks(false);
        setWorks((prev) => (reset ? data : [...prev, ...data]));
      }
    } catch (err) {
      console.error("Failed to fetch works:", err);
    } finally {
      setWorksLoading(false);
    }
  }

  async function fetchPdfs(offset: number, reset: boolean) {
    try {
      setPdfsLoading(true);
      const res = await fetch(
        `/api/admin/library/pdfs?offset=${offset}&limit=50`,
      );
      if (res.ok) {
        const data = await res.json();
        if (data.length < 50) setHasMorePdfs(false);
        setPdfs((prev) => (reset ? data : [...prev, ...data]));
      }
    } catch (err) {
      console.error("Failed to fetch PDFs:", err);
    } finally {
      setPdfsLoading(false);
    }
  }

  async function handleIngest() {
    setIsIngesting(true);
    try {
      const res = await fetch("/api/admin/ingest", { method: "POST" });
      if (!res.ok) throw new Error("Ingestion failed");
      const data = await res.json();
      alert(`Ingest started! ${data.message}`);
      fetchStats();
    } catch (err) {
      console.error(err);
      alert("Failed to trigger ingestion");
    } finally {
      setIsIngesting(false);
    }
  }

  function handleLoadMoreWorks() {
    const next = worksOffset + 50;
    setWorksOffset(next);
    fetchWorks(next, false);
  }

  function handleLoadMorePdfs() {
    const next = pdfsOffset + 50;
    setPdfsOffset(next);
    fetchPdfs(next, false);
  }

  function handleNodeClick(workId: string) {
    const node = graphData.nodes.find((n: any) => n.id === workId);
    setSelectedPaper(node || { id: workId, name: workId });
  }

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] w-full">
      {/* Header + Stats */}
      <div className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Library</h1>
            <p className="text-sm text-muted-foreground">
              Explore and manage your paper collection
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleIngest}
            disabled={isIngesting}
          >
            {isIngesting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isIngesting ? "Ingesting..." : "Ingest New Papers"}
          </Button>
        </div>

        {/* Stats cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 px-4 pb-4">
          <StatCard
            label="Total Papers"
            value={
              statsLoading ? "..." : (stats?.totalWorks ?? 0).toLocaleString()
            }
            icon={Database}
          />
          <StatCard
            label="PDFs Uploaded"
            value={
              statsLoading ? "..." : (stats?.totalPdfs ?? 0).toLocaleString()
            }
            icon={FileText}
          />
          <StatCard
            label="With Embeddings"
            value={
              statsLoading
                ? "..."
                : (stats?.totalWithEmbeddings ?? 0).toLocaleString()
            }
            icon={Brain}
          />
          <StatCard
            label="New This Week"
            value={
              statsLoading
                ? "..."
                : (stats?.recentWorksLast7Days ?? 0).toLocaleString()
            }
            icon={Calendar}
          />
        </div>

        {/* Tabs */}
        <div className="px-4">
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full"
          >
            <TabsList>
              <TabsTrigger value="graph" className="flex items-center gap-2">
                <Grid className="h-4 w-4" />
                Graph
              </TabsTrigger>
              <TabsTrigger value="works" className="flex items-center gap-2">
                <ListIcon className="h-4 w-4" />
                Works
              </TabsTrigger>
              <TabsTrigger value="pdfs" className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                PDFs
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {/* ---- GRAPH TAB ---- */}
        {activeTab === "graph" && (
          <div className="flex flex-col h-full">
            {/* Graph controls */}
            <div className="flex flex-wrap items-center gap-3 p-3 border-b bg-muted/30">
              {/* Mode toggle */}
              <div className="flex rounded-md border overflow-hidden">
                <button
                  onClick={() => setGraphMode("citations")}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                    graphMode === "citations"
                      ? "bg-primary text-primary-foreground"
                      : "bg-background hover:bg-accent"
                  }`}
                >
                  Citations
                </button>
                <button
                  onClick={() => setGraphMode("similarity")}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                    graphMode === "similarity"
                      ? "bg-primary text-primary-foreground"
                      : "bg-background hover:bg-accent"
                  }`}
                >
                  Relevance
                </button>
              </div>

              {/* Time-based layout (citations mode) */}
              {graphMode === "citations" && (
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={timeBasedLayout}
                    onChange={(e) => setTimeBasedLayout(e.target.checked)}
                    className="rounded border-border"
                  />
                  <span className="text-xs text-muted-foreground">
                    Time-based layout
                  </span>
                </label>
              )}

              {/* Paper limit */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Papers:</span>
                <select
                  value={graphLimit}
                  onChange={(e) => setGraphLimit(Number(e.target.value))}
                  className="text-xs border rounded px-2 py-1 bg-background"
                >
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={200}>200</option>
                  <option value={500}>500</option>
                </select>
              </div>

              {graphLoading && (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
            </div>

            {/* Graph + side panel */}
            <div className="flex-1 min-h-0 relative flex">
              <div className="flex-1 min-h-0">
                <AdminLibraryGraph
                  graphData={graphData}
                  mode={graphMode}
                  timeBasedLayout={graphMode === "citations" && timeBasedLayout}
                  selectedNodeId={selectedPaper?.id}
                  onNodeClick={handleNodeClick}
                />
              </div>

              {/* Paper preview side panel */}
              {selectedPaper && (
                <div className="w-80 border-l bg-background overflow-y-auto p-4 flex-shrink-0">
                  <div className="flex justify-between items-start mb-3">
                    <h3 className="text-sm font-semibold leading-tight">
                      {selectedPaper.name}
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedPaper(null)}
                      className="h-6 w-6 p-0"
                    >
                      ✕
                    </Button>
                  </div>
                  <div className="space-y-3 text-xs text-muted-foreground">
                    {selectedPaper.publishedAt && (
                      <p>
                        Published:{" "}
                        {new Date(
                          selectedPaper.publishedAt,
                        ).toLocaleDateString()}
                      </p>
                    )}
                    {selectedPaper.citationCount != null && (
                      <p>
                        Citations:{" "}
                        {selectedPaper.citationCount.toLocaleString()}
                      </p>
                    )}
                    <Button
                      size="sm"
                      className="w-full"
                      onClick={() =>
                        window.open(`/paper/${selectedPaper.id}`, "_blank")
                      }
                    >
                      <BookOpen className="h-3.5 w-3.5 mr-1.5" />
                      View Paper
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ---- WORKS TAB ---- */}
        {activeTab === "works" && (
          <div className="flex flex-col h-full">
            <div className="p-3 border-b">
              <div className="relative w-full md:w-72">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search papers by title..."
                  className="pl-8 h-9 text-sm"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {works.map((w) => (
                <div
                  key={w.id}
                  className="bg-background border rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => window.open(`/paper/${w.id}`, "_blank")}
                >
                  <div className="flex justify-between items-start gap-2">
                    <h3 className="font-semibold text-sm line-clamp-2">
                      {w.title}
                    </h3>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {w.has_pdf && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300 rounded font-medium">
                          PDF
                        </span>
                      )}
                    </div>
                  </div>
                  {w.abstract && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                      {w.abstract}
                    </p>
                  )}
                  <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                    {w.publication_date && (
                      <span>
                        {new Date(w.publication_date).toLocaleDateString()}
                      </span>
                    )}
                    {w.cited_by_count > 0 && (
                      <span>{w.cited_by_count.toLocaleString()} citations</span>
                    )}
                  </div>
                </div>
              ))}

              {works.length === 0 && !worksLoading && (
                <div className="text-center py-12 text-muted-foreground">
                  No papers found.
                </div>
              )}

              {worksLoading && (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              )}

              {works.length > 0 && hasMoreWorks && !worksLoading && (
                <div className="flex justify-center py-4">
                  <Button variant="outline" onClick={handleLoadMoreWorks}>
                    Load More
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ---- PDFS TAB ---- */}
        {activeTab === "pdfs" && (
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {pdfs.map((p, i) => (
              <div
                key={`${p.work_id}-${p.pdf_hash}-${i}`}
                className="bg-background border rounded-lg p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-semibold text-sm line-clamp-2">
                    {p.title}
                  </h3>
                  {p.is_primary && (
                    <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300 rounded font-medium flex-shrink-0">
                      Primary
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                  <span>{formatFileSize(p.file_size)}</span>
                  {p.original_size > p.file_size && (
                    <span className="text-green-600">
                      {Math.round((1 - p.file_size / p.original_size) * 100)}%
                      compressed
                    </span>
                  )}
                  <span>{new Date(p.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            ))}

            {pdfs.length === 0 && !pdfsLoading && (
              <div className="text-center py-12 text-muted-foreground">
                No uploaded PDFs found.
              </div>
            )}

            {pdfsLoading && (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            )}

            {pdfs.length > 0 && hasMorePdfs && !pdfsLoading && (
              <div className="flex justify-center py-4">
                <Button variant="outline" onClick={handleLoadMorePdfs}>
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
