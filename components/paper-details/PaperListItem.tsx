'use client';

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { FolderPlus, Trash2, Bookmark, Copy, Quote, Tag, Pin, Sparkles, Loader2, ExternalLink, Check } from 'lucide-react';
import { timeAgo, timeRemaining, getTimeRemainingColor } from '@/lib/time';
import { lookupFromOpenAlex, S2Paper, S2RateLimitError } from '@/lib/semantic-scholar';
import { generateBadges, getBadgeClasses } from '@/lib/badges';
import { UserSavedDBPaper } from '@/components/saved-papers/HotPapersList';
import type { Tag as TagType } from '@/hooks/useTags';

interface PaperListItemProps {
  paper: UserSavedDBPaper;
  isSelected: boolean;
  onClick: () => void;
  onAddToProject: (paper: UserSavedDBPaper) => void;
  onAddToBookmarks?: (paper: UserSavedDBPaper) => void;
  onDelete: (paper: UserSavedDBPaper) => void;
  deletingPaper: string | null;
  /** Hide project/bookmark buttons and time info (for project paper listing) */
  hideProjectActions?: boolean;
  /** Hide time remaining info (for both hot and project views) */
  hideTimeRemaining?: boolean;
  /** Tags assigned to this paper */
  paperTags?: TagType[];
  /** All available user tags */
  allTags?: TagType[];
  /** Toggle tag assignment on a paper */
  onToggleTag?: (tagId: string, workId: string, assigned: boolean) => void;
  /** Whether this paper is pinned (has __show__ tag) */
  isPinned?: boolean;
  /** Toggle pin (show tag) for this paper */
  onTogglePin?: (paperId: string) => void;
  /** Reading progress for this paper */
  readingProgress?: { maxPageReached: number; totalPages: number } | null;
}

export default function PaperListItem({
  paper,
  isSelected,
  onClick,
  onAddToProject,
  onAddToBookmarks,
  onDelete,
  deletingPaper,
  hideProjectActions = false,
  hideTimeRemaining = false,
  paperTags,
  allTags,
  onToggleTag,
  isPinned,
  onTogglePin,
  readingProgress,
}: PaperListItemProps) {
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const tagDropdownRef = useRef<HTMLDivElement>(null);
  const [s2Data, setS2Data] = useState<S2Paper | null>(null);
  const [s2Loading, setS2Loading] = useState(false);
  const [s2Error, setS2Error] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCopyLink() {
    const url = `${process.env.NEXT_PUBLIC_APP_URL}/paper/${paper.id}`;
    const text = `${paper.title}\n\n${url}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  async function fetchS2() {
    setS2Loading(true);
    setS2Error(null);
    try {
      const result = await lookupFromOpenAlex(paper);
      if (result) {
        setS2Data(result);
      } else {
        setS2Error('Not found on S2');
      }
    } catch (e) {
      setS2Error(e instanceof S2RateLimitError ? 'Rate limited — try again in a few minutes' : 'Lookup failed');
    } finally {
      setS2Loading(false);
    }
  }

  useEffect(() => {
    if (!showTagDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (tagDropdownRef.current && !tagDropdownRef.current.contains(e.target as Node)) {
        setShowTagDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showTagDropdown]);
  const badges = generateBadges(paper);

  const progressPercent = readingProgress
    ? Math.round((readingProgress.maxPageReached / readingProgress.totalPages) * 100)
    : 0;

  // Collapsed = not selected; show compact single-line summary
  const isExpanded = isSelected;

  // Venue info (used in both compact and expanded views)
  const loc = paper.primary_location || paper.locations?.[0];
  const venue = loc?.source?.display_name || loc?.raw_source_name;
  const venueColorClasses = (() => {
    if (!venue) return '';
    const lower = venue.toLowerCase();
    if (lower.includes('arxiv')) return 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300';
    if (lower.includes('biorxiv')) return 'bg-orange-100 text-blue-700 dark:bg-orange-900/50 dark:text-blue-300';
    if (lower.includes('medrxiv')) return 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300';
    if (lower.includes('nature')) return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300';
    if (lower.includes('science')) return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300';
    if (lower.includes('ieee') || lower.includes('cvpr') || lower.includes('iccv') || lower.includes('eccv') || lower.includes('icml') || lower.includes('neurips') || lower.includes('nips') || lower.includes('iclr') || lower.includes('aaai') || lower.includes('acl')) return 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300';
    if (lower.includes('plos')) return 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300';
    if (lower.includes('cell')) return 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300';
    if (lower.includes('lancet') || lower.includes('bmj') || lower.includes('jama')) return 'bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300';
    return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
  })();

  const visibleTags = paperTags?.filter(t => t.name !== '__show__') || [];

  return (
    <div
      className={`relative overflow-hidden border rounded-lg transition-colors ${
        isExpanded ? 'border-primary bg-primary/5 p-3 space-y-2' : 'border-border hover:bg-accent p-2'
      }`}
    >
      {/* Reading progress underlay — layered: darker toward the current position */}
      {progressPercent > 0 && (
        <>
          <div
            className="absolute inset-y-0 left-0 bg-foreground/[0.02] dark:bg-foreground/[0.03] transition-all duration-500 rounded-l-lg"
            style={{ width: `${progressPercent}%` }}
          />
          <div
            className="absolute inset-y-0 bg-foreground/[0.02] dark:bg-foreground/[0.03] transition-all duration-500"
            style={{ left: `${progressPercent * 0.25}%`, width: `${progressPercent * 0.75}%` }}
          />
          <div
            className="absolute inset-y-0 bg-foreground/[0.02] dark:bg-foreground/[0.03] transition-all duration-500"
            style={{ left: `${progressPercent * 0.5}%`, width: `${progressPercent * 0.5}%` }}
          />
          <div
            className="absolute inset-y-0 bg-foreground/[0.025] dark:bg-foreground/[0.035] transition-all duration-500"
            style={{ left: `${progressPercent * 0.75}%`, width: `${progressPercent * 0.25}%` }}
          />
        </>
      )}

      {/* Collapsed (compact) view */}
      {!isExpanded && (
        <div onClick={onClick} className="cursor-pointer relative">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-sm line-clamp-1">{paper.title}</h3>
              <div className="flex items-center gap-x-2 text-xs text-muted-foreground mt-0.5">
                {paper.publication_year && <span>{paper.publication_year}</span>}
                {paper.cited_by_count > 0 && (
                  <span className="flex items-center gap-0.5">
                    <Quote className="h-3 w-3" />
                    {paper.cited_by_count >= 1000
                      ? `${(paper.cited_by_count / 1000).toFixed(1).replace(/\.0$/, '')}k`
                      : paper.cited_by_count}
                  </span>
                )}
                {venue && (
                  <span className={`px-1.5 py-0 rounded-full text-[10px] font-medium truncate ${venueColorClasses}`}>
                    {venue}
                  </span>
                )}
                {s2Data?.venue && !venue?.toLowerCase().includes(s2Data.venue.toLowerCase().slice(0, 10)) && (
                  <span className="px-1.5 py-0 rounded-full text-[10px] font-medium truncate bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300">
                    {s2Data.venueShort || s2Data.venue}
                  </span>
                )}
              </div>
            </div>
            {visibleTags.length > 0 && (
              <div className="flex gap-0.5 flex-shrink-0">
                {visibleTags.slice(0, 3).map(tag => (
                  <div
                    key={tag.id}
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: tag.color }}
                    title={tag.name}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expanded (selected) view */}
      {isExpanded && (
        <>
          <div onClick={onClick} className="cursor-pointer relative">
            {onTogglePin && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePin(paper.id);
                }}
                className={`absolute -top-1 -right-1 p-1 rounded-full transition-colors ${
                  isPinned
                    ? 'text-primary bg-primary/10'
                    : 'text-muted-foreground/40 hover:text-muted-foreground hover:bg-muted/50'
                }`}
                title={isPinned ? "Unpin from notes" : "Pin to notes"}
              >
                <Pin className={`h-3.5 w-3.5 ${isPinned ? 'fill-current' : ''}`} />
              </button>
            )}
            <h3 className="font-semibold text-sm line-clamp-2 pr-6">{paper.title}</h3>
            <p className="text-xs text-muted-foreground">
              {(paper.authorships || [])
                .map((authorship) => authorship?.author?.display_name)
                .filter(Boolean)
                .slice(0, 2)
                .join(', ')}
              {(paper.authorships?.length || 0) > 2 && ` +${paper.authorships.length - 2}`}
            </p>

            {/* Year, citations */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {paper.publication_year && (
                <span>{paper.publication_year}</span>
              )}
              {paper.cited_by_count > 0 && (
                <span className="flex items-center gap-0.5">
                  <Quote className="h-3 w-3" />
                  {paper.cited_by_count >= 1000
                    ? `${(paper.cited_by_count / 1000).toFixed(1).replace(/\.0$/, '')}k`
                    : paper.cited_by_count}
                </span>
              )}
            </div>
            {venue && (
              <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium truncate max-w-full ${venueColorClasses}`}>
                {venue}
              </span>
            )}

            {/* Tag pills */}
            {visibleTags.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {visibleTags.map(tag => (
                  <span
                    key={tag.id}
                    className="px-1.5 py-0.5 rounded text-[10px] font-medium text-white"
                    style={{ backgroundColor: tag.color }}
                  >
                    {tag.name}
                  </span>
                ))}
              </div>
            )}

            {/* Badges */}
            {badges.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {badges.map((badge, idx) => (
                  <span key={idx} className={getBadgeClasses(badge.variant) + ' text-xs'}>
                    {badge.text}
                  </span>
                ))}
              </div>
            )}

            {/* Time remaining - only show if saved_at exists and not hidden */}
            {paper.saved_at && !hideTimeRemaining && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Saved {timeAgo(paper.saved_at)}</span>
                <span>•</span>
                <span className={getTimeRemainingColor(paper.saved_at)}>
                  {timeRemaining(paper.saved_at)}
                </span>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="relative flex flex-wrap gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
            {!hideProjectActions && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onAddToProject(paper)}
                className="h-7 px-2 gap-1"
                title="Add to Project"
              >
                <FolderPlus className="h-3 w-3" />
                <span className="text-xs">Project</span>
              </Button>
            )}
            {!hideProjectActions && onAddToBookmarks && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onAddToBookmarks(paper)}
                className="h-7 px-2 gap-1"
                title="Add to Bookmarks"
              >
                <Bookmark className="h-3 w-3" />
                <span className="text-xs">Bookmark</span>
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={handleCopyLink}
              className="h-7 px-2 gap-1"
              title="Copy link to clipboard"
            >
              {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
              <span className="text-xs">{copied ? 'Copied' : 'Copy'}</span>
            </Button>
            {allTags && allTags.filter(t => t.name !== '__show__').length > 0 && onToggleTag && (
              <div className="relative" ref={tagDropdownRef}>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowTagDropdown(!showTagDropdown)}
                  className="h-7 px-2 gap-1"
                  title="Assign tags"
                >
                  <Tag className="h-3 w-3" />
                  <span className="text-xs">Tag</span>
                </Button>
                {showTagDropdown && (
                  <div className="absolute bottom-full mb-1 left-0 z-50 bg-background border rounded-lg p-1.5 shadow-lg min-w-[160px]">
                    {allTags.filter(t => t.name !== '__show__').map(tag => {
                      const assigned = paperTags?.some(t => t.id === tag.id) ?? false;
                      return (
                        <label
                          key={tag.id}
                          className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-accent cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={assigned}
                            onChange={() => onToggleTag(tag.id, paper.id, assigned)}
                            className="rounded border-border"
                          />
                          <div
                            className="w-3 h-3 rounded-full flex-shrink-0"
                            style={{ backgroundColor: tag.color }}
                          />
                          <span className="text-xs truncate">{tag.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={fetchS2}
              disabled={s2Loading || !!s2Data}
              className="h-7 px-2 gap-1"
              title="Fetch from Semantic Scholar"
            >
              {s2Loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              <span className="text-xs">{s2Data ? 'S2' : 'S2 Lookup'}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onDelete(paper)}
              disabled={deletingPaper === paper.id}
              className="h-7 px-2 gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
              title="Remove"
            >
              <Trash2 className="h-3 w-3" />
              <span className="text-xs">Remove</span>
            </Button>
          </div>

          {/* Semantic Scholar data */}
          {s2Error && (
            <p className="text-xs text-muted-foreground italic">{s2Error}</p>
          )}
          {s2Data && (
            <div className="rounded-md bg-muted/50 px-2.5 py-2 space-y-1.5 text-xs">
              {/* Conference / venue — prominent */}
              {(s2Data.venue || s2Data.venueShort) && (
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full font-medium bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300">
                    {s2Data.venue || s2Data.venueShort}
                  </span>
                  {s2Data.venueType && (
                    <span className="text-muted-foreground capitalize">{s2Data.venueType}</span>
                  )}
                </div>
              )}
              <div className="flex items-center gap-3 text-muted-foreground">
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <Quote className="h-3 w-3" />
                  {s2Data.citationCount.toLocaleString()} citations
                </span>
                {s2Data.year && <span>{s2Data.year}</span>}
              </div>
              {s2Data.tldr && (
                <p className="text-muted-foreground leading-relaxed">{s2Data.tldr.text}</p>
              )}
              <a
                href={s2Data.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                Semantic Scholar <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </>
      )}
    </div>
  );
}
