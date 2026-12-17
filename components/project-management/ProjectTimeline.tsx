"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { chronological, citationIndex, compareWorks, workKey, yearOf, type TimelineWork } from "@/lib/projectTimeline";

interface Props {
  projectId: string;
  papers: TimelineWork[];
  onOpen: (id: string) => void;
}

const rowHeight = 84;

export default function ProjectTimeline({ projectId, papers, onOpen }: Props) {
  const [outside, setOutside] = useState<TimelineWork[]>([]);
  const [status, setStatus] = useState("Loading outside citations…");
  const [attempt, setAttempt] = useState(0);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [localOnly, setLocalOnly] = useState(false);
  const [details, setDetails] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("Loading outside citations…");
    fetch(`/api/projects/${projectId}/timeline`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        setOutside(data.works);
        setStatus(data.partial ? "Some outside citations could not be included." : "");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("Outside lookup failed. Showing saved references.");
      });
    return () => controller.abort();
  }, [projectId, attempt, papers]);

  const index = useMemo(() => citationIndex(papers, outside), [papers, outside]);
  const collection = useMemo(() => chronological([...index.members].map(id => index.works.get(id)!)), [index]);
  const graph = useMemo(() => {
    if (!localOnly) return index;
    const internal = (edges: Map<string, Set<string>>) => new Map(collection.map(({ id }) =>
      [id, new Set([...(edges.get(id) ?? [])].filter(key => index.members.has(key)))] as const));
    return { ...index, outgoing: internal(index.outgoing), incoming: internal(index.incoming) };
  }, [index, collection, localOnly]);
  const result = useMemo(() => first && second ? compareWorks(graph, first, second) : null,
    [graph, first, second]);

  // Resolve only the external IDs visible in the comparison, never the entire bibliography.
  useEffect(() => {
    if (!result || status.startsWith("Loading")) return;
    const ids = [...new Set([...result.path, ...result.references, ...result.citers])]
      .filter(id => /^W\d+$/.test(id) && !index.works.get(id)?.title);
    const controller = new AbortController();
    async function resolve() {
      for (let i = 0; i < ids.length; i += 50) {
        const response = await fetch("/api/works/batch", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: ids.slice(i, i + 50) }), signal: controller.signal,
        });
        if (!response.ok) return;
        const { works } = await response.json() as { works: TimelineWork[] };
        if (controller.signal.aborted) return;
        setTitles(prev => ({ ...prev, ...Object.fromEntries(works.map(w => [workKey(w.id), w.title || w.id])) }));
      }
    }
    void resolve().catch(() => {}); // The linked ID remains usable without the title service.
    return () => controller.abort();
  }, [result, index, status]);

  const path = result?.path ?? [];
  const steps = new Map(path.map((id, i) => [id, i]));
  const visible = chronological([...collection, ...path.filter(id => !index.members.has(id)).map(id => index.works.get(id)!)]);
  const positions = new Map(visible.map((work, i) => [work.id, i]));
  const edges = visible.flatMap(({ id }, i) => [...(graph.outgoing.get(id) ?? [])]
    .filter(target => positions.has(target))
    .map(target => {
      const j = positions.get(target)!;
      const k = steps.get(id);
      const next = steps.get(target);
      const highlighted = result ? k !== undefined && next !== undefined && Math.abs(k - next) === 1
        : first === id || first === target;
      return { i, j, highlighted };
    })).sort((a, b) => Number(a.highlighted) - Number(b.highlighted));

  function choose(id: string) {
    if (!first || second) {
      setFirst(id);
      setSecond("");
    } else if (first === id) {
      setFirst("");
    } else {
      setSecond(id);
      setDetails(true);
    }
  }

  function title(id: string) {
    return index.works.get(id)?.title || titles[id] || id;
  }

  function label(id: string) {
    if (index.members.has(id)) {
      return <button className="text-left hover:underline" onClick={() => onOpen(id)}>{title(id)}</button>;
    }
    return <span>
      {/^W\d+$/.test(id) ? (
        <a className="underline underline-offset-2" href={`https://openalex.org/${id}`} target="_blank" rel="noopener noreferrer">{title(id)} ↗</a>
      ) : title(id)}
      <small className="ml-2 text-muted-foreground">Outside collection</small>
    </span>;
  }

  if (!papers.length) return <p className="p-8 text-center text-muted-foreground">Add papers to this collection to see their publication timeline.</p>;

  return (
    <section aria-label="Publication timeline" className="flex min-h-0 flex-1 flex-col rounded-md border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="font-serif text-2xl">Publication timeline</h2>
          <p className="text-xs text-muted-foreground">{collection.length} in collection · Oldest first · Arrows point to cited papers</p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <button className="text-primary md:hidden" onClick={() => setDetails(!details)}>{details ? "Show timeline" : "Compare papers"}</button>
          <button className="flex items-center gap-1 disabled:opacity-40" disabled={!first} onClick={() => { setFirst(""); setSecond(""); setDetails(false); }}>
            <RotateCcw size={14} /> Clear
          </button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1 md:grid-cols-[minmax(0,1fr)_minmax(20rem,35%)]">
        <div className={`min-h-0 min-w-0 overflow-auto ${details ? "hidden md:block" : ""}`}>
          <div className="relative">
            <div aria-hidden className="absolute left-[64px] w-px bg-border" style={{ top: rowHeight / 2, bottom: rowHeight / 2 }} />
            <svg width="66" height={visible.length * rowHeight} aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
              <defs>
                <marker id="citation-tip" markerWidth="5" markerHeight="5" refX="5" refY="2.5" orient="auto">
                  <path d="M0 0 L5 2.5 L0 5Z" fill="currentColor" />
                </marker>
              </defs>
              {edges.map(({ i, j, highlighted }) => {
                const y = (i + 0.5) * rowHeight;
                const end = (j + 0.5) * rowHeight;
                const x = Math.max(3, 43 - 12 * Math.log2(Math.abs(i - j)));
                return <path key={i + "-" + j} d={`M60 ${y} C${x} ${y} ${x} ${end} 56 ${end}`}
                  fill="none" stroke="currentColor" strokeWidth={highlighted ? 2.5 : 1.5}
                  opacity={highlighted ? 1 : first ? 0.18 : 0.55}
                  className={highlighted ? "text-primary" : "text-muted-foreground"} markerEnd="url(#citation-tip)" />;
              })}
            </svg>
            {visible.map(work => {
              const { id } = work;
              const selected = id === first || id === second;
              const external = !index.members.has(id);
              return (
                <div key={id} style={{ height: rowHeight }} className={`flex items-center pl-[60px] pr-2 ${selected ? "bg-primary/10" : ""}`}>
                  <span className={`relative size-2.5 shrink-0 rounded-full border ${selected || steps.has(id) ? "border-primary bg-primary" : "border-muted-foreground bg-card"}`} />
                  <button disabled={external} aria-pressed={selected} title={title(id)} onClick={() => choose(id)}
                    className="ml-3 flex h-full min-w-0 flex-1 flex-col justify-center border-b pr-2 text-left enabled:hover:text-primary">
                    <span className="font-mono text-xs text-muted-foreground">
                      {yearOf(work)}{external ? " · Outside collection" : id === first ? " · A" : id === second ? " · B" : ""}
                    </span>
                    <span className="line-clamp-2 break-words text-sm font-medium leading-5">{title(id)}</span>
                  </button>
                  {!external && <button className="shrink-0 p-2 text-muted-foreground hover:text-primary" onClick={() => onOpen(id)} aria-label={`Open ${title(id)}`}><ArrowUpRight size={17} /></button>}
                </div>
              );
            })}
          </div>
        </div>
        <aside className={`min-h-0 min-w-0 overflow-y-auto p-4 text-sm [overflow-wrap:anywhere] md:border-l ${details ? "" : "hidden md:block"}`}>
          <h3 className="mb-3 font-semibold">Compare two papers</h3>
          {["A", "B"].map((letter, i) => (
            <label key={letter} className="mb-3 flex items-center gap-2">
              {letter}
              <select aria-label={`Paper ${letter}`} value={i ? second : first} disabled={i === 1 && !first}
                onChange={e => {
                  if (i) setSecond(e.target.value);
                  else {
                    setFirst(e.target.value);
                    setSecond("");
                  }
                }}
                className="h-10 min-w-0 flex-1 rounded border bg-background px-2">
                <option value="">Select a paper</option>
                {collection.filter(w => !i || w.id !== first).map(w => <option key={w.id} value={w.id}>{yearOf(w)} · {title(w.id)}</option>)}
              </select>
            </label>
          ))}
          <label className="flex items-center gap-2"><input type="checkbox" checked={!localOnly} onChange={e => setLocalOnly(!e.target.checked)} /> Include outside papers</label>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Based on saved references{!localOnly && " and indexed citations"}. Coverage may be incomplete.
            {!localOnly && status && <span role="status"> {status} {status.includes("failed") && <button className="underline" onClick={() => setAttempt(n => n + 1)}>Retry</button>}</span>}
          </p>
          {!result ? (
            <p className="mt-6 border-t pt-4">{first ? "Select a second paper to trace a connection." : "Select two papers on the timeline or use the menus above."}</p>
          ) : (
            <div className="mt-5 border-t pt-4" aria-live="polite">
              <h3 className="font-semibold">{result.directed ? "Shortest known citation chain" : path.length ? "Mixed-direction connection" : "Citation path"}</h3>
              <p className="mt-1 text-muted-foreground">{!path.length ? "No connection found in these records." : path.length === 2 ? "Direct citation · 0 intermediate papers" : `${path.length - 2} intermediate paper${path.length === 3 ? "" : "s"} · ${path.length - 1} links`}</p>
              <ol className="mt-3">
                {path.map((id, i) => <li key={id}>
                  {i > 0 && <p className="my-1 text-xs font-medium text-primary">{graph.outgoing.get(path[i-1])?.has(id) ? "↓ cites" : "↑ is cited by"}</p>}
                  {label(id)}
                </li>)}
              </ol>
              {([["Shared references", result.references], ["Papers citing both", result.citers]] as const).map(([name, list]) => (
                <details open key={name} className="mt-5 border-t pt-3">
                  <summary className="cursor-pointer font-semibold">{name} ({list.length})</summary>
                  <ul className="mt-2 list-disc space-y-2 pl-4">{list.map(id => <li key={id}>{label(id)}</li>)}</ul>
                </details>
              ))}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
