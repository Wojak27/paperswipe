export interface TimelineWork {
  id: string;
  title?: string | null;
  publication_date?: string | null;
  publication_year?: number | null;
  referenced_works?: unknown;
}

export function workKey(value: string) {
  const id = value.trim().replace(/^https?:\/\/(?:www\.)?openalex\.org\//i, "");
  return /^w\d+$/i.test(id) ? id.toUpperCase() : id;
}

export function references(value: unknown): TimelineWork[] {
  if (!Array.isArray(value)) return [];
  const result: TimelineWork[] = [];
  for (let entry of value) {
    if (typeof entry === "string" && entry.trim().startsWith("{")) {
      try { entry = JSON.parse(entry); } catch { continue; }
    }
    const raw = typeof entry === "string" ? entry : entry?.id;
    if (typeof raw !== "string" || !raw.trim()) continue;
    const title = entry?.title;
    result.push({ id: workKey(raw), title: typeof title === "string" ? title : undefined });
  }
  return result;
}

export function yearOf(work: TimelineWork) {
  return work.publication_date?.match(/^\d{4}/)?.[0] || String(work.publication_year || "Undated");
}

export function citationIndex(collection: TimelineWork[], extra: TimelineWork[] = []) {
  const works = new Map<string, TimelineWork>();
  const members = new Set(collection.map(w => workKey(w.id)));
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();
  for (const work of [...collection, ...extra]) {
    const id = workKey(work.id);
    if (!works.has(id)) works.set(id, { ...work, id });
  }
  for (const work of [...collection, ...extra]) {
    const id = workKey(work.id);
    for (const ref of references(work.referenced_works)) {
      if (id === ref.id) continue;
      if (!works.has(ref.id) || (!works.get(ref.id)?.title && ref.title)) {
        works.set(ref.id, { ...works.get(ref.id), ...ref });
      }
      if (!outgoing.has(id)) outgoing.set(id, new Set());
      if (!incoming.has(ref.id)) incoming.set(ref.id, new Set());
      outgoing.get(id)!.add(ref.id);
      incoming.get(ref.id)!.add(id);
    }
  }
  return { works, members, outgoing, incoming };
}

export type CitationIndex = ReturnType<typeof citationIndex>;

function shortest(index: CitationIndex, start: string, end: string, mixed = false) {
  const queue = [start];
  const parent = new Map([[start, ""]]);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    const neighbors = [...(index.outgoing.get(id) ?? [])];
    if (mixed) neighbors.push(...(index.incoming.get(id) ?? []));
    for (const next of neighbors) {
      if (parent.has(next)) continue;
      parent.set(next, id);
      if (next === end) {
        const path = [end];
        for (let p = id; p; p = parent.get(p)!) path.push(p);
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return [];
}

export function compareWorks(index: CitationIndex, a: string, b: string) {
  const shared = (edges: Map<string, Set<string>>) =>
    [...(edges.get(a) ?? [])].filter(id => edges.get(b)?.has(id));
  const forward = shortest(index, a, b);
  const reverse = shortest(index, b, a);
  const direct = reverse.length && (!forward.length || reverse.length < forward.length) ? reverse : forward;
  return {
    path: direct.length ? direct : shortest(index, a, b, true),
    directed: direct.length > 0,
    references: shared(index.outgoing),
    citers: shared(index.incoming),
  };
}

export function chronological(works: TimelineWork[]) {
  return [...works].sort((a, b) => yearOf(a).localeCompare(yearOf(b))
    || (a.publication_date || "").localeCompare(b.publication_date || "")
    || (a.title || a.id).localeCompare(b.title || b.id));
}
