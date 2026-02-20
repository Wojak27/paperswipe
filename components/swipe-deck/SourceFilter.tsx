'use client';

import { useMemo } from 'react';
import { Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DBPaper } from '@/lib/papers';

/** Determines the provider/source label for a paper */
export function getPaperSource(paper: DBPaper): string {
  const indexedIn = paper.indexed_in || [];
  if (indexedIn.includes('arxiv')) return 'arXiv';
  if (indexedIn.includes('pubmed')) return 'PubMed';

  const sourceName = paper.primary_location?.source?.display_name?.toLowerCase() || '';
  if (sourceName.includes('biorxiv')) return 'bioRxiv';
  if (sourceName.includes('medrxiv')) return 'medRxiv';
  if (sourceName.includes('arxiv')) return 'arXiv';

  const host = paper.primary_location?.source?.host_organization?.toLowerCase() || '';
  if (host.includes('springer')) return 'Springer';
  if (host.includes('elsevier')) return 'Elsevier';
  if (host.includes('wiley')) return 'Wiley';
  if (host.includes('ieee')) return 'IEEE';

  return 'Other';
}

interface SourceFilterProps {
  papers: DBPaper[];
  selectedSources: Set<string>;
  onSourcesChange: (sources: Set<string>) => void;
}

export default function SourceFilter({
  papers,
  selectedSources,
  onSourcesChange,
}: SourceFilterProps) {
  // Count papers per source
  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const paper of papers) {
      const source = getPaperSource(paper);
      counts.set(source, (counts.get(source) || 0) + 1);
    }
    // Sort: most papers first, "Other" always last
    return Array.from(counts.entries()).sort((a, b) => {
      if (a[0] === 'Other') return 1;
      if (b[0] === 'Other') return -1;
      return b[1] - a[1];
    });
  }, [papers]);

  const allSources = useMemo(() => sourceCounts.map(([name]) => name), [sourceCounts]);
  const isFiltering = selectedSources.size > 0;

  const toggleSource = (source: string) => {
    const next = new Set(selectedSources);
    if (next.has(source)) {
      next.delete(source);
    } else {
      next.add(source);
    }
    onSourcesChange(next);
  };

  const selectAll = () => {
    onSourcesChange(new Set(allSources));
  };

  const clearAll = () => {
    onSourcesChange(new Set());
  };

  if (sourceCounts.length <= 1) return null; // No point filtering with 1 source

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={`h-8 gap-1.5 bg-muted/20 border-muted-foreground/10 hover:bg-muted/30 transition-colors ${
            isFiltering ? 'border-primary/50 bg-primary/5' : ''
          }`}
        >
          <Filter className={`h-3.5 w-3.5 ${isFiltering ? 'text-primary' : 'text-muted-foreground'}`} />
          <span className="font-semibold text-xs">
            {isFiltering ? `Sources (${selectedSources.size})` : 'Sources'}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[260px] p-3" onCloseAutoFocus={(e) => e.preventDefault()}>
        {/* Header with All/None */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-muted-foreground">Filter by source</span>
          <div className="flex items-center gap-2">
            <button
              onClick={selectAll}
              className="text-[11px] text-primary hover:underline font-medium"
            >
              All
            </button>
            <span className="text-muted-foreground/40">|</span>
            <button
              onClick={clearAll}
              className="text-[11px] text-primary hover:underline font-medium"
            >
              None
            </button>
          </div>
        </div>

        {/* Checkbox grid */}
        <div className="grid grid-cols-2 gap-1">
          {sourceCounts.map(([source, count]) => {
            const checked = isFiltering ? selectedSources.has(source) : true;
            return (
              <label
                key={source}
                className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50 cursor-pointer select-none"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => {
                    if (!isFiltering) {
                      // First click when no filter active: select only this source
                      onSourcesChange(new Set([source]));
                    } else {
                      toggleSource(source);
                    }
                  }}
                  className="h-3.5 w-3.5"
                />
                <span className="text-xs text-foreground truncate">{source}</span>
                <span className="text-[10px] text-muted-foreground ml-auto tabular-nums">{count}</span>
              </label>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
