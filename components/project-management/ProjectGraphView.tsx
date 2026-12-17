'use client';

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Minus, Pause, Play, Plus } from 'lucide-react';
import { useToast } from '@/components/ui/toast';

interface GraphNode {
  id: string;
  name: string;
  title?: string;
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
  onNodeClick?: (paperId: string, isExternal: boolean, nodeData?: GraphNode) => void;
}

// ─── Layout ────────────────────────────────────────────────────────────────

const COL_W = 190; // horizontal distance between consecutive years
const GAP_EXTRA = 56; // extra space when years are skipped
const ROW_PROJECT = 58; // vertical slot for a collection paper (room for its label)
const ROW_EXTERNAL = 24; // vertical slot for an external reference
const UNDATED = -1;

interface LaidOutNode extends GraphNode {
  x: number;
  y: number;
  r: number;
  col: number;
  year: number;
}

interface LaidOutEdge {
  id: string;
  source: string;
  target: string;
  d: string;
  internal: boolean; // both ends are collection papers
  col: number; // column at which this edge becomes visible (the citing paper's)
}

interface Column {
  year: number;
  x: number;
  gapBefore: number; // years skipped before this column (0 = consecutive)
}

interface Layout {
  nodes: LaidOutNode[];
  nodeById: Map<string, LaidOutNode>;
  edges: LaidOutEdge[];
  columns: Column[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  cites: Map<string, string[]>; // id -> ids it cites (older)
  citedBy: Map<string, string[]>; // id -> ids citing it (newer)
}

function yearOf(node: GraphNode): number {
  if (!node.publishedAt) return UNDATED;
  const y = new Date(node.publishedAt).getUTCFullYear();
  return Number.isFinite(y) ? y : UNDATED;
}

function radiusOf(node: GraphNode): number {
  return node.inProject ? Math.min(7 + (node.val - 12) * 0.6 + 2, 16) : Math.min(3.5 + (node.val - 6) * 0.45, 9);
}

function edgePath(sx: number, sy: number, tx: number, ty: number): string {
  if (Math.abs(sx - tx) < 1) {
    // Same year: bow out to the right so the edge doesn't overlap the column
    const bow = 40 + Math.min(Math.abs(sy - ty) * 0.25, 80);
    return `M${sx},${sy} C${sx + bow},${sy} ${tx + bow},${ty} ${tx},${ty}`;
  }
  const mx = (sx + tx) / 2;
  return `M${sx},${sy} C${mx},${sy} ${mx},${ty} ${tx},${ty}`;
}

function computeLayout(data: GraphData): Layout {
  const idOf = (v: any) => (typeof v === 'string' ? v : v?.id);
  const nodeIds = new Set(data.nodes.map((n) => n.id));
  const links = data.links
    .map((l) => ({ source: idOf(l.source), target: idOf(l.target) }))
    .filter((l) => nodeIds.has(l.source) && nodeIds.has(l.target) && l.source !== l.target);

  const cites = new Map<string, string[]>();
  const citedBy = new Map<string, string[]>();
  for (const l of links) {
    (cites.get(l.source) ?? cites.set(l.source, []).get(l.source)!).push(l.target);
    (citedBy.get(l.target) ?? citedBy.set(l.target, []).get(l.target)!).push(l.source);
  }

  // Columns: one per distinct year, undated papers in a leading column
  const years = Array.from(new Set(data.nodes.map(yearOf))).sort((a, b) => a - b);
  const columns: Column[] = [];
  let x = 0;
  years.forEach((year, i) => {
    let gapBefore = 0;
    if (i > 0) {
      const prev = years[i - 1];
      gapBefore = prev === UNDATED ? 0 : year - prev - 1;
      x += COL_W + (gapBefore > 0 ? GAP_EXTRA : 0) + (prev === UNDATED ? GAP_EXTRA : 0);
    }
    columns.push({ year, x, gapBefore });
  });
  const colIndex = new Map(years.map((y, i) => [y, i]));

  // Bucket nodes per column, initial order: collection papers first, then most-cited
  const buckets: GraphNode[][] = columns.map(() => []);
  for (const n of data.nodes) buckets[colIndex.get(yearOf(n))!].push(n);
  for (const b of buckets) {
    b.sort(
      (a, c) =>
        Number(c.inProject) - Number(a.inProject) ||
        (c.citationCount ?? 0) - (a.citationCount ?? 0) ||
        a.name.localeCompare(c.name),
    );
  }

  const rowH = (n: GraphNode) => (n.inProject ? ROW_PROJECT : ROW_EXTERNAL);
  const posY = new Map<string, number>();
  const stack = (b: GraphNode[]) => {
    const total = b.reduce((s, n) => s + rowH(n), 0);
    let y = -total / 2;
    for (const n of b) {
      posY.set(n.id, y + rowH(n) / 2);
      y += rowH(n);
    }
  };
  buckets.forEach(stack);

  // Barycentric sweeps to reduce edge crossings (classic layered-graph heuristic)
  const neighbours = (id: string) => [...(cites.get(id) ?? []), ...(citedBy.get(id) ?? [])];
  const sweep = (order: number[]) => {
    for (const ci of order) {
      const b = buckets[ci];
      const bary = new Map<string, number>();
      for (const n of b) {
        const ys = neighbours(n.id).map((m) => posY.get(m)!).filter((v) => v !== undefined);
        bary.set(n.id, ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : posY.get(n.id)!);
      }
      b.sort((a, c) => bary.get(a.id)! - bary.get(c.id)!);
      stack(b);
    }
  };
  const forward = columns.map((_, i) => i);
  const backward = [...forward].reverse();
  for (let i = 0; i < 6; i++) sweep(i % 2 === 0 ? forward : backward);

  const nodes: LaidOutNode[] = [];
  buckets.forEach((b, ci) => {
    for (const n of b) {
      nodes.push({
        ...n,
        x: columns[ci].x,
        y: posY.get(n.id)!,
        r: radiusOf(n),
        col: ci,
        year: columns[ci].year,
      });
    }
  });
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const edges: LaidOutEdge[] = links.map((l) => {
    const s = nodeById.get(l.source)!;
    const t = nodeById.get(l.target)!;
    return {
      id: `${l.source}→${l.target}`,
      source: l.source,
      target: l.target,
      d: edgePath(s.x, s.y, t.x, t.y),
      internal: s.inProject && t.inProject,
      col: Math.max(s.col, t.col),
    };
  });
  // Draw collection-internal edges on top
  edges.sort((a, b) => Number(a.internal) - Number(b.internal));

  const bounds = nodes.reduce(
    (acc, n) => ({
      minX: Math.min(acc.minX, n.x - 40),
      maxX: Math.max(acc.maxX, n.x + 110),
      minY: Math.min(acc.minY, n.y - 30),
      maxY: Math.max(acc.maxY, n.y + 40),
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
  );

  return { nodes, nodeById, edges, columns, bounds, cites, citedBy };
}

function walk(start: string, adj: Map<string, string[]>, into: Set<string>) {
  const queue = [start];
  while (queue.length) {
    const id = queue.pop()!;
    for (const next of adj.get(id) ?? []) {
      if (!into.has(next)) {
        into.add(next);
        queue.push(next);
      }
    }
  }
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

function labelOf(node: GraphNode): string {
  const name: any = node.title || node.name;
  if (typeof name === 'string') return name;
  if (name && typeof name === 'object') return name.title || name.id || 'Unknown';
  return 'Unknown';
}

// ─── Scene (memoised: panning/zooming never re-renders it) ─────────────────

type Highlight = {
  focus: string;
  ancestors: Set<string>; // papers the focus builds on
  descendants: Set<string>; // papers building on the focus
} | null;

const spring = { type: 'spring', stiffness: 170, damping: 24, mass: 0.9 } as const;

const EdgeView = memo(function EdgeView({
  edge,
  visible,
  state,
}: {
  edge: LaidOutEdge;
  visible: boolean;
  state: 'normal' | 'dim' | 'past' | 'future';
}) {
  const stroke =
    state === 'past'
      ? 'hsl(var(--primary))'
      : state === 'future'
        ? '#f59e0b'
        : edge.internal
          ? 'hsl(var(--primary))'
          : 'hsl(var(--muted-foreground))';
  const opacity = !visible
    ? 0
    : state === 'dim'
      ? 0.05
      : state === 'past' || state === 'future'
        ? 0.95
        : edge.internal
          ? 0.6
          : 0.2;
  return (
    <>
      <motion.path
        fill="none"
        stroke={stroke}
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0, d: edge.d }}
        animate={{
          pathLength: visible ? 1 : 0,
          opacity,
          d: edge.d,
          strokeWidth: state === 'past' || state === 'future' ? 2 : edge.internal ? 1.6 : 0.9,
        }}
        exit={{ opacity: 0, pathLength: 0 }}
        transition={{
          d: spring,
          pathLength: { duration: 0.7, ease: [0.22, 1, 0.36, 1] },
          opacity: { duration: 0.3 },
          strokeWidth: { duration: 0.2 },
        }}
      />
      {visible && (state === 'past' || state === 'future') && (
        // Flowing dashes show the direction of influence: older → newer
        <path
          d={edge.d}
          fill="none"
          stroke={stroke}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeDasharray="2 14"
          className="citation-flow"
        />
      )}
    </>
  );
});

const NodeView = memo(function NodeView({
  node,
  visible,
  state,
  selected,
  showLabel,
  onEnter,
  onLeave,
  onSelect,
}: {
  node: LaidOutNode;
  visible: boolean;
  state: 'normal' | 'dim' | 'focus' | 'lineage';
  selected: boolean;
  showLabel: boolean;
  onEnter: (id: string) => void;
  onLeave: () => void;
  onSelect: (id: string) => void;
}) {
  const external = !node.inProject;
  const label = labelOf(node);
  const opacity = !visible ? 0 : state === 'dim' ? 0.15 : external && state === 'normal' ? 0.55 : 1;
  const scale = !visible ? 0.2 : state === 'focus' ? 1.35 : 1;

  return (
    <motion.g
      initial={{ x: node.x, y: node.y, opacity: 0, scale: 0.2 }}
      animate={{ x: node.x, y: node.y, opacity, scale }}
      exit={{ opacity: 0, scale: 0.2, transition: { duration: 0.25 } }}
      transition={{ x: spring, y: spring, scale: { type: 'spring', stiffness: 320, damping: 18 }, opacity: { duration: 0.35 } }}
      style={{ cursor: visible ? 'pointer' : 'default', pointerEvents: visible ? 'auto' : 'none' }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerEnter={() => onEnter(node.id)}
      onPointerLeave={onLeave}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(node.id);
      }}
    >
      {selected && (
        <>
          <motion.circle
            r={node.r + 4}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth={2}
            initial={{ opacity: 0.8, scale: 1 }}
            animate={{ opacity: 0, scale: 2.1 }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
          />
          <circle r={node.r + 4} fill="none" stroke="hsl(var(--primary))" strokeWidth={2} />
        </>
      )}
      {/* generous invisible hit target for small reference dots */}
      <circle r={Math.max(node.r + 4, 10)} fill="transparent" />
      <circle
        r={node.r}
        fill={external ? 'hsl(var(--muted-foreground))' : node.color}
        stroke="hsl(var(--background))"
        strokeWidth={external ? 1 : 2}
      />
      {showLabel && (
        <text
          y={node.r + 13}
          textAnchor="middle"
          fontSize={external ? 9.5 : 11}
          fontWeight={external ? 400 : 500}
          fill={external ? 'hsl(var(--muted-foreground))' : 'hsl(var(--foreground))'}
          stroke="hsl(var(--background))"
          strokeWidth={3}
          paintOrder="stroke"
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {truncate(label, external ? 30 : 34)}
        </text>
      )}
    </motion.g>
  );
});

const Scene = memo(function Scene({
  layout,
  highlight,
  selectedId,
  playhead,
  zoomedIn,
  onEnter,
  onLeave,
  onSelect,
}: {
  layout: Layout;
  highlight: Highlight;
  selectedId: string | null;
  playhead: number;
  zoomedIn: boolean;
  onEnter: (id: string) => void;
  onLeave: () => void;
  onSelect: (id: string) => void;
}) {
  const { bounds, columns } = layout;
  const nodeState = (id: string) => {
    if (!highlight) return 'normal' as const;
    if (id === highlight.focus) return 'focus' as const;
    if (highlight.ancestors.has(id) || highlight.descendants.has(id)) return 'lineage' as const;
    return 'dim' as const;
  };
  const edgeState = (e: LaidOutEdge) => {
    if (!highlight) return 'normal' as const;
    const { focus, ancestors, descendants } = highlight;
    // Edge lies on the focus's ancestry: citing end is focus/ancestor, cited end is ancestor
    if ((e.source === focus || ancestors.has(e.source)) && ancestors.has(e.target)) return 'past' as const;
    // Edge lies on the focus's descendants: cited end is focus/descendant
    if ((e.target === focus || descendants.has(e.target)) && descendants.has(e.source)) return 'future' as const;
    return 'dim' as const;
  };

  return (
    <>
      {/* Year gridlines */}
      {columns.map((c, i) => (
        <motion.line
          key={`grid-${c.year}`}
          x1={c.x}
          x2={c.x}
          y1={bounds.minY - 2000}
          y2={bounds.maxY + 2000}
          stroke="hsl(var(--border))"
          strokeDasharray="3 6"
          initial={{ opacity: 0 }}
          animate={{ opacity: i <= playhead ? 1 : 0.25 }}
          transition={{ duration: 0.4 }}
        />
      ))}

      {/* Playhead sweep */}
      {playhead >= 0 && playhead < columns.length && (
        <motion.g
          initial={false}
          animate={{ x: columns[playhead].x }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        >
          <rect
            x={-60}
            y={bounds.minY - 2000}
            width={60}
            height={bounds.maxY - bounds.minY + 4000}
            fill="url(#playhead-glow)"
          />
          <line
            y1={bounds.minY - 2000}
            y2={bounds.maxY + 2000}
            stroke="hsl(var(--primary))"
            strokeWidth={1.5}
            opacity={0.7}
          />
        </motion.g>
      )}

      <AnimatePresence>
        {layout.edges.map((e) => (
          <EdgeView key={e.id} edge={e} visible={e.col <= playhead} state={edgeState(e)} />
        ))}
      </AnimatePresence>

      <AnimatePresence>
        {layout.nodes.map((n) => {
          const state = nodeState(n.id);
          return (
            <NodeView
              key={n.id}
              node={n}
              visible={n.col <= playhead}
              state={state}
              selected={n.id === selectedId}
              showLabel={n.inProject || state === 'focus' || (zoomedIn && state !== 'dim')}
              onEnter={onEnter}
              onLeave={onLeave}
              onSelect={onSelect}
            />
          );
        })}
      </AnimatePresence>
    </>
  );
});

// ─── Main component ────────────────────────────────────────────────────────

interface View {
  x: number;
  y: number;
  k: number;
}

const MIN_K = 0.15;
const MAX_K = 3;
const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k));

export default function ProjectGraphView({
  projectId,
  selectedPaperId,
  filterMode = 2,
  onNodeClick,
}: ProjectGraphViewProps) {
  const [rawGraphData, setRawGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [loading, setLoading] = useState(true);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [view, setView] = useState<View>({ x: 400, y: 300, k: 1 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const { showToast } = useToast();

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const animRef = useRef<number | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; k: number } | null>(null);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Data ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const response = await fetch(`/api/projects/${projectId}/graph`);
        if (!response.ok) throw new Error('Failed to fetch graph data');
        const data = await response.json();
        if (!cancelled) setRawGraphData(data);
      } catch (error) {
        console.error('Error fetching graph data:', error);
        showToast({ message: 'Failed to load citation tree', type: 'error' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const graphData = useMemo<GraphData>(() => {
    const idOf = (v: any) => (typeof v === 'string' ? v : v?.id);
    const projectNodes = rawGraphData.nodes.filter((n) => n.inProject);
    const projectIds = new Set(projectNodes.map((n) => n.id));
    if (filterMode === 1) {
      return {
        nodes: projectNodes,
        links: rawGraphData.links.filter((l) => projectIds.has(idOf(l.source)) && projectIds.has(idOf(l.target))),
      };
    }
    if (filterMode === 2) {
      // External references cited by at least 2 collection papers
      const counts = new Map<string, number>();
      for (const l of rawGraphData.links) {
        const s = idOf(l.source);
        const t = idOf(l.target);
        if (projectIds.has(s) && !projectIds.has(t)) counts.set(t, (counts.get(t) || 0) + 1);
      }
      const nodes = [
        ...projectNodes,
        ...rawGraphData.nodes.filter((n) => !n.inProject && (counts.get(n.id) || 0) >= 2),
      ];
      const ids = new Set(nodes.map((n) => n.id));
      return { nodes, links: rawGraphData.links.filter((l) => ids.has(idOf(l.source)) && ids.has(idOf(l.target))) };
    }
    return rawGraphData;
  }, [rawGraphData, filterMode]);

  const layout = useMemo(() => computeLayout(graphData), [graphData]);

  // ── Sizing ──
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  // ── View animation ──
  const animateTo = useCallback((target: View, duration = 650) => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    const from = viewRef.current;
    const start = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const e = ease(t);
      setView({
        x: from.x + (target.x - from.x) * e,
        y: from.y + (target.y - from.y) * e,
        k: from.k + (target.k - from.k) * e,
      });
      animRef.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    animRef.current = requestAnimationFrame(step);
  }, []);

  const fitView = useCallback(
    (animate = true) => {
      const { bounds } = layout;
      if (!Number.isFinite(bounds.minX) || size.width === 0) return;
      const pad = 48;
      const topBand = 36; // year axis
      const bw = bounds.maxX - bounds.minX;
      const bh = bounds.maxY - bounds.minY;
      const k = clampK(Math.min((size.width - pad * 2) / bw, (size.height - pad * 2 - topBand) / bh, 1.4));
      const target = {
        k,
        x: size.width / 2 - ((bounds.minX + bounds.maxX) / 2) * k,
        y: topBand + (size.height - topBand) / 2 - ((bounds.minY + bounds.maxY) / 2) * k,
      };
      if (animate) animateTo(target);
      else setView(target);
    },
    [layout, size.width, size.height, animateTo],
  );

  // Refit when the data/filter changes or the panel resizes significantly
  const fittedFor = useRef<{ layout: Layout | null; w: number; h: number }>({ layout: null, w: 0, h: 0 });
  useEffect(() => {
    const f = fittedFor.current;
    const first = f.layout === null;
    if (f.layout !== layout || Math.abs(f.w - size.width) > 40 || Math.abs(f.h - size.height) > 40) {
      fitView(!first);
      fittedFor.current = { layout, w: size.width, h: size.height };
    }
  }, [layout, size.width, size.height, fitView]);

  // ── Playback: reveal the tree year by year ──
  const prevNodeCount = useRef(0);
  useEffect(() => {
    // First load: quick sweep. Filter change: show everything (positions animate instead).
    if (prevNodeCount.current === 0 && layout.nodes.length > 0) {
      setPlayhead(-1);
      setPlaying(true);
    } else if (!playing) {
      setPlayhead(layout.columns.length - 1);
    }
    prevNodeCount.current = layout.nodes.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  const isFirstSweep = useRef(true);
  useEffect(() => {
    if (!playing) return;
    const last = layout.columns.length - 1;
    if (playhead >= last) {
      setPlaying(false);
      isFirstSweep.current = false;
      return;
    }
    const speed = isFirstSweep.current ? Math.max(60, Math.min(160, 1600 / Math.max(1, last))) : 550;
    const t = setTimeout(() => setPlayhead((p) => p + 1), playhead < 0 ? 150 : speed);
    return () => clearTimeout(t);
  }, [playing, playhead, layout.columns.length]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (playhead >= layout.columns.length - 1) setPlayhead(-1);
    setPlaying(true);
  };

  // ── Highlight lineage of hovered (or selected) paper ──
  const focusId = hoveredId ?? (selectedPaperId && layout.nodeById.has(selectedPaperId) ? selectedPaperId : null);
  const highlight = useMemo<Highlight>(() => {
    if (!focusId) return null;
    const ancestors = new Set<string>();
    const descendants = new Set<string>();
    walk(focusId, layout.cites, ancestors);
    walk(focusId, layout.citedBy, descendants);
    return { focus: focusId, ancestors, descendants };
  }, [focusId, layout]);

  const onEnter = useCallback((id: string) => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    setHoveredId(id);
  }, []);
  const onLeave = useCallback(() => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    // Small grace period so moving between adjacent dots doesn't flicker
    hoverTimeout.current = setTimeout(() => setHoveredId(null), 80);
  }, []);

  const onSelectRef = useRef(onNodeClick);
  onSelectRef.current = onNodeClick;
  const onSelect = useCallback(
    (id: string) => {
      const node = layout.nodeById.get(id);
      if (!node) return;
      if (onSelectRef.current) onSelectRef.current(node.id, !node.inProject, node);
      else if (node.inProject) window.location.href = `/paper/${node.id}`;
    },
    [layout],
  );

  // ── Pan / zoom ──
  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    setView((v) => {
      const k = clampK(v.k * factor);
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      // Trackpad two-finger scroll pans; pinch (ctrlKey) and mouse wheel zoom
      const isTrackpadPan = !e.ctrlKey && e.deltaMode === 0 && Math.abs(e.deltaX) > 0;
      if (isTrackpadPan) {
        if (animRef.current) cancelAnimationFrame(animRef.current);
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
        return;
      }
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt, loading]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (animRef.current) cancelAnimationFrame(animRef.current);
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), k: viewRef.current.k };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);
    if (pointers.current.size === 2 && pinchRef.current) {
      const [a, b] = Array.from(pointers.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const rect = svgRef.current!.getBoundingClientRect();
      const target = clampK((pinchRef.current.k * dist) / pinchRef.current.dist);
      zoomAt(target / viewRef.current.k, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      return;
    }
    setView((v) => ({ ...v, x: v.x + next.x - prev.x, y: v.y + next.y - prev.y }));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;
  };

  // ── Render ──
  if (loading) {
    return (
      <div className="w-full h-full min-h-[420px] flex items-center justify-center rounded-lg border border-border bg-secondary/20">
        <div className="flex flex-col items-center gap-3">
          <div className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="h-2 w-2 rounded-full bg-primary"
                animate={{ opacity: [0.2, 1, 0.2], y: [0, -4, 0] }}
                transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
              />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">Tracing citations…</p>
        </div>
      </div>
    );
  }

  if (layout.nodes.length === 0) {
    return (
      <div className="w-full h-full min-h-[420px] flex items-center justify-center rounded-lg border border-border bg-secondary/20">
        <div className="text-center">
          <p className="text-muted-foreground mb-2">No papers to visualize</p>
          <p className="text-sm text-muted-foreground">Add papers to this project to see how they build on each other</p>
        </div>
      </div>
    );
  }

  // Year axis labels in screen space, thinned so they never overlap
  const axisLabels: { key: string; x: number; text: string; gap: number; active: boolean }[] = [];
  let lastX = -Infinity;
  layout.columns.forEach((c, i) => {
    const sx = view.x + c.x * view.k;
    if (sx < -40 || sx > size.width + 40) return;
    if (sx - lastX < 44) return;
    lastX = sx;
    axisLabels.push({
      key: String(c.year),
      x: sx,
      text: c.year === UNDATED ? 'Undated' : String(c.year),
      gap: c.gapBefore,
      active: i <= playhead,
    });
  });

  const hovered = hoveredId ? layout.nodeById.get(hoveredId) : null;
  const tooltip = hovered && {
    node: hovered,
    x: view.x + hovered.x * view.k,
    y: view.y + hovered.y * view.k,
    cites: layout.cites.get(hovered.id)?.length ?? 0,
    citedBy: layout.citedBy.get(hovered.id)?.length ?? 0,
    ancestors: highlight?.ancestors.size ?? 0,
    descendants: highlight?.descendants.size ?? 0,
  };

  const firstYear = layout.columns.find((c) => c.year !== UNDATED)?.year;
  const lastYear = layout.columns[layout.columns.length - 1]?.year;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[420px] rounded-lg border border-border overflow-hidden bg-background select-none touch-none"
    >
      <style>{`
        @keyframes citation-flow { to { stroke-dashoffset: 32; } }
        .citation-flow { animation: citation-flow 0.9s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .citation-flow { animation: none; } }
      `}</style>

      <svg
        ref={svgRef}
        width={size.width}
        height={size.height}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <defs>
          <pattern id="tree-dots" width={22} height={22} patternUnits="userSpaceOnUse">
            <circle cx={1} cy={1} r={1} fill="hsl(var(--border))" />
          </pattern>
          <linearGradient id="playhead-glow" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0} />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.12} />
          </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#tree-dots)" opacity={0.6} />
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          <Scene
            layout={layout}
            highlight={highlight}
            selectedId={selectedPaperId ?? null}
            playhead={playhead}
            zoomedIn={view.k > 1.15}
            onEnter={onEnter}
            onLeave={onLeave}
            onSelect={onSelect}
          />
        </g>
      </svg>

      {/* Year axis */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-9 bg-gradient-to-b from-background via-background/90 to-transparent">
        {axisLabels.map((l) => (
          <div key={l.key} className="absolute top-2 -translate-x-1/2" style={{ left: l.x }}>
            {l.gap > 0 && (
              <span
                className="absolute right-full mr-2 top-0.5 text-[10px] text-muted-foreground/60 whitespace-nowrap"
                title={`${l.gap} year gap`}
              >
                ⋯
              </span>
            )}
            <motion.span
              className="block rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
              animate={{
                opacity: l.active ? 1 : 0.35,
                scale: l.active ? 1 : 0.92,
              }}
              style={{
                background: l.active ? 'hsl(var(--secondary))' : 'transparent',
                color: 'hsl(var(--foreground))',
              }}
            >
              {l.text}
            </motion.span>
          </div>
        ))}
      </div>

      {/* Tooltip */}
      <AnimatePresence>
        {tooltip && (
          <motion.div
            key={tooltip.node.id}
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute z-10 w-64 rounded-lg border border-border bg-popover/95 p-3 text-xs shadow-lg backdrop-blur-sm"
            style={{
              left: Math.min(Math.max(tooltip.x - 128, 8), size.width - 264),
              top:
                tooltip.y - tooltip.node.r * view.k - 12 > 140
                  ? undefined
                  : tooltip.y + tooltip.node.r * view.k + 12,
              bottom:
                tooltip.y - tooltip.node.r * view.k - 12 > 140
                  ? size.height - (tooltip.y - tooltip.node.r * view.k - 12)
                  : undefined,
            }}
          >
            <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: tooltip.node.inProject ? tooltip.node.color : 'hsl(var(--muted-foreground))' }}
              />
              {tooltip.node.inProject ? 'In collection' : 'Reference'}
              <span className="ml-auto tabular-nums">
                {tooltip.node.year === UNDATED ? 'Undated' : tooltip.node.year}
              </span>
            </div>
            <p className="font-medium leading-snug text-popover-foreground line-clamp-3">{labelOf(tooltip.node)}</p>
            <div className="mt-2 flex gap-3 text-muted-foreground">
              <span>
                <span className="text-primary">●</span> builds on {tooltip.ancestors}
              </span>
              <span>
                <span className="text-amber-500">●</span> built on by {tooltip.descendants}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Controls */}
      <div className="absolute right-3 top-11 flex flex-col gap-1 rounded-lg border border-border bg-background/90 p-1 shadow-sm backdrop-blur-sm">
        <ControlButton label={playing ? 'Pause' : 'Replay through time'} onClick={togglePlay}>
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </ControlButton>
        <div className="mx-1 h-px bg-border" />
        <ControlButton label="Zoom in" onClick={() => zoomAt(1.3, size.width / 2, size.height / 2)}>
          <Plus className="h-3.5 w-3.5" />
        </ControlButton>
        <ControlButton label="Zoom out" onClick={() => zoomAt(1 / 1.3, size.width / 2, size.height / 2)}>
          <Minus className="h-3.5 w-3.5" />
        </ControlButton>
        <ControlButton label="Fit to view" onClick={() => fitView(true)}>
          <Maximize2 className="h-3.5 w-3.5" />
        </ControlButton>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 rounded-lg border border-border bg-background/90 p-2.5 text-[11px] backdrop-blur-sm space-y-1">
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <LegendDot color="#22c55e" label="Liked" />
          <LegendDot color="#f59e0b" label="Bookmarked" />
          <LegendDot color="#3b82f6" label="Unseen" />
          <LegendDot color="#ef4444" label="Disliked" />
          {filterMode >= 2 && (
            <LegendDot color="hsl(var(--muted-foreground))" label={filterMode === 2 ? 'Shared ref.' : 'Reference'} small />
          )}
        </div>
        <div className="flex gap-3 text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="inline-block w-4 border-t-2 border-primary" /> builds on
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-4 border-t-2 border-amber-500" /> built on by
          </span>
        </div>
        {firstYear !== undefined && lastYear !== undefined && firstYear !== lastYear && (
          <p className="text-muted-foreground/80">
            {firstYear} → {lastYear} · {layout.nodes.length} papers · {layout.edges.length} citations
          </p>
        )}
      </div>
    </div>
  );
}

function ControlButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
    >
      {children}
    </button>
  );
}

function LegendDot({ color, label, small }: { color: string; label: string; small?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <span
        className={`inline-block rounded-full ${small ? 'h-2 w-2 opacity-70' : 'h-2.5 w-2.5'}`}
        style={{ background: color }}
      />
      {label}
    </span>
  );
}
