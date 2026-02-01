"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Flame,
  Bookmark,
  Zap,
  CheckCircle,
  Brain,
  X,
  ChevronRight,
  ChevronDown,
  User,
  Hash,
  BookOpen,
  Building,
  FileText,
  Search,
  Quote,
  Clock,
  Sparkles,
  Share2,
  Layers,
} from "lucide-react";
import SwipeCard from "@/components/SwipeCard";
import SimpleSwipeCard, {
  SimpleSwipeCardRef,
} from "@/components/SimpleSwipeCard";
import AnimatedText from "@/components/AnimatedText";
import SmartSearchInput, { SmartSearchInputHandle, SearchTag } from "@/components/SmartSearchInput";
import { DBPaper } from "@/lib/papers";
import { PDFCacheProvider } from "@/lib/pdfCache";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type FeedMode = 'new' | 'relevant' | 'citations' | 'references' | 'related';

const getTagIcon = (type: string) => {
  switch (type) {
    case 'author': return User;
    case 'topic': return Hash;
    case 'source': return BookOpen;
    case 'institution': return Building;
    case 'work': return FileText;
    default: return Search;
  }
};

const getTagColor = (type: string) => {
  switch (type) {
    case 'author': return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    case 'topic': return 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 border-purple-200 dark:border-purple-800';
    case 'source': return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'institution': return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'work': return 'bg-pink-100 text-pink-800 dark:bg-pink-900/30 dark:text-pink-300 border-pink-200 dark:border-pink-800';
    default: return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300 border-gray-200 dark:border-gray-700';
  }
};

const getSortingModes = (tagType: string) => {
  if (tagType === 'work') {
    return [
      { value: 'references' as FeedMode, label: 'References', icon: BookOpen, description: 'Papers referenced by this one' },
      { value: 'citations' as FeedMode, label: 'Citations', icon: Quote, description: 'Papers that cite this one' },
      { value: 'related' as FeedMode, label: 'Related', icon: Share2, description: 'Similar papers' },
    ];
  }
  if (tagType === 'keyword') {
    return [
      { value: 'relevant' as FeedMode, label: 'Relevance', icon: Sparkles, description: 'Most relevant papers' },
      { value: 'new' as FeedMode, label: 'Newest', icon: Clock, description: 'Latest papers' },
      { value: 'citations' as FeedMode, label: 'Citations', icon: Quote, description: 'Most cited papers' },
    ];
  }
  return [
    { value: 'new' as FeedMode, label: 'Newest', icon: Clock, description: 'Latest papers' },
    { value: 'citations' as FeedMode, label: 'Citations', icon: Quote, description: 'Most cited papers' },
  ];
};

const EXAMPLE_TAGS: SearchTag[] = [
  { id: 'C119857082', label: 'Machine Learning', type: 'topic' },
  { id: 'C138885662', label: 'Computer Vision', type: 'topic' },
  { id: 'A5003403567', label: 'Yann LeCun', type: 'author' },
  { id: 'A6690558', label: 'Geoffrey Hinton', type: 'author' },
];

// Helper to create valid OpenAlex Paper from minimal data
const createDemoPaper = (
  id: string,
  title: string,
  abstract: string,
  authors: string[],
  published_at: string,
  pdf_url: string,
  abs_url: string,
  categories: string[],
  cited_by_count: number = 100,
  sourceName: string = "arXiv",
  sourceType: "metadata" | "other" | "repository" | "journal" | "conference" | "ebook platform" | "book series" = "repository"
): DBPaper => {
  return {
    id,
    doi: null,
    ids: { openalex: id },
    title,
    display_name: title,
    publication_year: new Date(published_at).getFullYear(),
    publication_date: published_at.split("T")[0],
    type: "article",
    language: "en",
    indexed_in: [],
    is_retracted: false,
    is_paratext: false,
    is_xpac: false,
    abstract_inverted_index: null, // Not needed for demo
    abstract, // Added by Paper interface
    authorships: authors.map((name, i) => ({
      author_position: i === 0 ? "first" : "middle",
      author: { id: "", display_name: name, orcid: null },
      institutions: [],
      is_corresponding: i === 0,
      raw_author_name: name,
      raw_affiliation_string: "",
    })),
    corresponding_author_ids: [],
    corresponding_institution_ids: [],
    countries_distinct_count: 0,
    institutions_distinct_count: 0,
    open_access: {
      is_oa: true,
      oa_status: "gold",
      oa_url: pdf_url,
      any_repository_has_fulltext: true,
    },
    primary_location: {
        is_oa: true,
        landing_page_url: abs_url,
        pdf_url: pdf_url,
        source: {
            id: "src-1",
            display_name: sourceName,
            type: sourceType,
            issn_l: null,
            issn: null,
            host_organization: null
        },
        license: null,
        version: "publishedVersion",
        is_accepted: true,
        is_published: true
    },
    best_oa_location: {
      is_oa: true,
      landing_page_url: abs_url,
      pdf_url: pdf_url,
      source: {
          id: "src-1",
          display_name: "Demo Source",
          type: "repository",
          issn_l: null,
          issn: null,
          host_organization: null
      },
      license: null,
      version: "publishedVersion",
      is_accepted: true,
      is_published: true
    },
    locations: [],
    locations_count: 0,
    primary_topic: {
        id: categories[0],
        display_name: categories[0],
        subfield: { id: "", display_name: "" },
        field: { id: "", display_name: "" },
        domain: { id: "", display_name: "" }
    },
    topics: categories.map(c => ({
        id: c,
        display_name: c,
        score: 1,
        subfield: { id: "", display_name: "" },
        field: { id: "", display_name: "" },
        domain: { id: "", display_name: "" }
    })),
    keywords: [],
    concepts: [],
    mesh: [],
    sustainable_development_goals: [],
    cited_by_count,
    counts_by_year: [],
    citation_normalized_percentile: null,
    fwci: null,
    funders: [],
    awards: [],
    referenced_works_count: 0,
    referenced_works: [],
    related_works: [],
    biblio: {
        volume: null,
        issue: null,
        first_page: null,
        last_page: null
    },
    updated_date: new Date().toISOString(),
    created_date: new Date().toISOString(),
    has_content: {
        pdf: true,
        grobid_xml: false
    }
  };
};

const DEMO_PAPERS: DBPaper[] = [
  createDemoPaper(
    "demo-how-to-read",
    "How to Read a Paper",
    "Researchers spend a great deal of time reading research papers, but this skill is rarely taught. This article outlines a practical three-pass method for reading research papers.\n\n**THE THREE-PASS APPROACH**\n\n**The First Pass** gives you a general idea about the paper. Scan the title, abstract, and section headings to decide if it's worth reading further (5-10 minutes).\n\n*PaperSwipe's **Deck** makes the first pass instant—swipe through papers in seconds.*\n\n**The Second Pass** lets you grasp the paper's content. Read with care, examine figures and diagrams (up to 1 hour).\n\n*Use **Today's Hot** to review papers you liked with more attention.*\n\n**The Third Pass** helps you understand the paper in depth. Virtually re-implement it and challenge every assumption (4-5 hours).\n\n*Organize deep-dive papers in **Projects** to manage your research.*",
    ["S. Keshav"],
    "2007-07-01T00:00:00Z",
    "/HowtoReadPaper.pdf",
    "https://dl.acm.org/doi/10.1145/1273445.1273458",
    ["cs.DL"],
    242,
    "ACM SIGCOMM Computer Communication Review",
    "journal"
  ),
  createDemoPaper(
    "demo-attention",
    "Attention Is All You Need",
    "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. The best performing models also connect the encoder and decoder through an attention mechanism. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely. Experiments on two machine translation tasks show these models to be superior in quality while being more parallelizable and requiring significantly less time to train. Our model achieves 28.4 BLEU on the WMT 2014 English-to-German translation task, improving over the existing best results, including ensembles, by over 2 BLEU. On the WMT 2014 English-to-French translation task, our model establishes a new single-model state-of-the-art BLEU score of 41.0 after training for 3.5 days on eight GPUs, a small fraction of the training costs of the best models from the literature",
    [
      "Ashish Vaswani",
      "Noam Shazeer",
      "Niki Parmar",
      "Jakob Uszkoreit",
      "Llion Jones",
      "Aidan N. Gomez",
      "Lukasz Kaiser",
      "Illia Polosukhin",
    ],
    "2017-06-12T17:57:34Z",
    "/NIPS-2017-attention-is-all-you-need-Paper.pdf",
    "https://arxiv.org/abs/1706.03762",
    ["cs.CL", "cs.LG"],
    160981,
    "Advances in Neural Information Processing Systems",
    "journal"
  ),
  createDemoPaper(
    "demo-unet",
    "U-Net: Convolutional Networks for Biomedical Image Segmentation",
    "There is large consent that successful training of deep networks requires many thousand annotated training samples. In this paper, we present a network and training strategy that relies on the strong use of data augmentation to use the available annotated samples more efficiently. The architecture consists of a contracting path to capture context and a symmetric expanding path that enables precise localization. We show that such a network can be trained end-to-end from very few images and outperforms the prior best method (a sliding-window convolutional network) on the ISBI challenge for segmentation of neuronal structures in electron microscopic stacks. Using the same network trained on transmitted light microscopy images (phase contrast and DIC) we won the ISBI cell tracking challenge 2015 in these categories by a large margin. Moreover, the network is fast. Segmentation of a 512x512 image takes less than a second on a recent GPU. The full implementation (based on Caffe) and the trained networks are available at http://lmb.informatik.uni-freiburg.de/people/ronneber/u-net",
    ["Olaf Ronneberger", "Philipp Fischer", "Thomas Brox"],
    "2015-05-18T20:32:03Z",
    "/1505.04597v1.pdf",
    "https://arxiv.org/abs/1505.04597",
    ["cs.CV"],
    88770,
    "Medical Image Computing and Computer-Assisted Intervention – MICCAI 2015",
    "journal"
  )
];

export default function LandingPage() {
  const router = useRouter();
  const [currentCard, setCurrentCard] = useState(0);
  const [showFinalCTA, setShowFinalCTA] = useState(false);
  const cardRef = useRef<SimpleSwipeCardRef>(null);
  const searchRef = useRef<SmartSearchInputHandle>(null);

  // Deck creation preview state
  const [pendingTag, setPendingTag] = useState<SearchTag | null>(null);
  const [pendingMode, setPendingMode] = useState<FeedMode>('new');
  const [previewResults, setPreviewResults] = useState<any[]>([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewTotalCount, setPreviewTotalCount] = useState<number | null>(null);

  const fetchPreviewResults = useCallback(async (tag: SearchTag, mode: FeedMode) => {
    setIsLoadingPreview(true);
    setPreviewResults([]);
    setPreviewTotalCount(null);

    try {
      let papers: any[] = [];
      let totalCount: number | null = null;
      const sortBy = mode === 'new' ? 'date' : mode === 'citations' ? 'citations' : 'relevance';

      if (tag.type === 'work') {
        let query = `related_to:${tag.id}`;
        if (mode === 'references') query = `cited_by:${tag.id}`;
        const response = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, maxResults: 20, sortBy: 'relevance' }),
        });
        if (response.ok) {
          const data = await response.json();
          papers = data.papers || [];
          totalCount = data.totalCount || data.count || papers.length;
        }
      } else if (tag.type === 'keyword') {
        const response = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: tag.label, maxResults: 20, sortBy }),
        });
        if (response.ok) {
          const data = await response.json();
          papers = data.papers || [];
          totalCount = data.totalCount || data.count || papers.length;
        }
      } else {
        if (mode === 'new') {
          const prefixMap: Record<string, string> = { author: 'author', topic: 'topic', source: 'source', institution: 'institution' };
          const prefix = prefixMap[tag.type];
          if (prefix) {
            const response = await fetch('/api/search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ query: `${prefix}:${tag.id}`, maxResults: 20, sortBy: 'date' }),
            });
            if (response.ok) {
              const data = await response.json();
              papers = data.papers || [];
              totalCount = data.totalCount || data.count || papers.length;
            }
          }
        } else {
          const response = await fetch(`/api/entities/${tag.type}/${tag.id}/works?per_page=20`);
          if (response.ok) {
            const data = await response.json();
            papers = data.works || [];
            totalCount = data.meta?.count || papers.length;
          }
        }
      }

      if (totalCount === null || totalCount === papers.length) {
        totalCount = tag.worksCount || papers.length;
      }

      setPreviewResults(papers);
      setPreviewTotalCount(totalCount);
    } catch (error) {
      console.error('Error fetching preview:', error);
      setPreviewResults([]);
      setPreviewTotalCount(null);
    } finally {
      setIsLoadingPreview(false);
    }
  }, []);

  const handleTagSelect = useCallback((tags: SearchTag[]) => {
    if (tags.length > 0) {
      const tag = tags[0];
      setPendingTag(tag);
      const defaultMode = tag.type === 'work' ? 'related' : tag.type === 'keyword' ? 'relevant' : 'citations';
      setPendingMode(defaultMode);
      fetchPreviewResults(tag, defaultMode);
    }
  }, [fetchPreviewResults]);

  const handleModeChange = useCallback((newMode: FeedMode) => {
    setPendingMode(newMode);
    if (pendingTag) {
      fetchPreviewResults(pendingTag, newMode);
    }
  }, [pendingTag, fetchPreviewResults]);

  const clearPendingTag = useCallback(() => {
    setPendingTag(null);
    setPendingMode('new');
    setPreviewResults([]);
    setIsLoadingPreview(false);
    setPreviewTotalCount(null);
  }, []);

  const handleCreateDeck = useCallback(() => {
    if (!pendingTag) return;
    let query: string;
    switch (pendingTag.type) {
      case 'author': query = `author:${pendingTag.id}`; break;
      case 'topic': query = `topic:${pendingTag.id}`; break;
      case 'source': query = `source:${pendingTag.id}`; break;
      case 'institution': query = `institution:${pendingTag.id}`; break;
      case 'work': query = `related_to:${pendingTag.id}`; break;
      default: query = pendingTag.label;
    }
    router.push(`/deck?q=${encodeURIComponent(query)}&name=${encodeURIComponent(pendingTag.label)}&mode=${pendingMode}`);
  }, [pendingTag, pendingMode, router]);

  const handleSkip = () => {
    cardRef.current?.swipeLeft();
  };

  const handleHot = () => {
    cardRef.current?.swipeRight();
  };

  const handleCardSwipe = () => {
    const nextCard = (currentCard + 1) % DEMO_PAPERS.length;
    setCurrentCard(nextCard);

    // Show CTA after completing one full cycle (all 3 papers swiped)
    if (nextCard === 0 && currentCard === DEMO_PAPERS.length - 1) {
      setShowFinalCTA(true);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-background dark:to-background">
      {/* Hero with Interactive Demo */}
      <section className="relative overflow-visible min-h-[90vh] flex items-center">
        {/* Background decoration */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute top-1/4 right-[-10%] h-96 w-96 rounded-full bg-fuchsia-400/10 blur-3xl" />
          <div className="absolute bottom-1/4 left-[-10%] h-96 w-96 rounded-full bg-indigo-400/10 blur-3xl" />
        </div>

        <div className="mx-auto px-4 py-12 max-w-screen-xl">
          <div className="grid gap-10 items-center">
            {/* Left: Text content */}
            <div className="text-center lg:text-left space-y-5">
              <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-tight text-center">
                Make your research
                <br />
                <AnimatedText
                  words={["10x faster", "effortless", "smarter"]}
                  className="bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-rose-500 bg-clip-text text-transparent"
                  typingSpeed={80}
                  deletingSpeed={40}
                  pauseDuration={1500}
                />
              </h1>

              <p className="text-lg text-muted-foreground max-w-xl m-auto text-justify">
                Swipe through new papers in seconds. Curate your daily reading
                with Today&apos;s Hot. Organize deep dives into projects with
                annotations, notes, and PDF uploads — all in one place.
              </p>

              <div className="pt-3 max-w-2xl mx-auto">
                {/* Search or Preview */}
                {!pendingTag ? (
                  <>
                    <SmartSearchInput ref={searchRef} variant="hero" singleSelectMode={true} onSearch={handleTagSelect} />

                    {/* Example Tags */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
                        <span className="text-xs font-semibold uppercase tracking-wide opacity-70">Try:</span>
                        {EXAMPLE_TAGS.map(tag => (
                            <button
                                key={tag.id}
                                onClick={() => searchRef.current?.setInput(tag.label)}
                                className={`
                                    flex items-center gap-1 px-2.5 py-1 rounded-full border transition-all duration-200
                                    hover:-translate-y-0.5 hover:shadow-sm
                                    ${tag.type === 'author'
                                        ? 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900'
                                        : 'bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 border-purple-100 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900'
                                    }
                                `}
                            >
                                {tag.type === 'author' ? <User className="w-3 h-3" /> : <Hash className="w-3 h-3" />}
                                {tag.label}
                            </button>
                        ))}
                    </div>
                  </>
                ) : (
                  <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
                    {/* Header with tag, sorting, and create button */}
                    <div className="flex flex-wrap items-center gap-3 p-3 bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
                      {/* Tag badge */}
                      <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium border ${getTagColor(pendingTag.type)}`}>
                        {(() => {
                          const TagIcon = getTagIcon(pendingTag.type);
                          return <TagIcon className="w-4 h-4" />;
                        })()}
                        <span className="truncate max-w-[200px]">{pendingTag.label}</span>
                        <button
                          onClick={clearPendingTag}
                          className="hover:bg-black/10 dark:hover:bg-white/10 rounded-full p-0.5 transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Total count */}
                      {previewTotalCount !== null && (
                        <span className="text-xs text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded-full">
                          {previewTotalCount >= 1000000
                            ? `${(previewTotalCount / 1000000).toFixed(1)}M papers`
                            : previewTotalCount >= 1000
                            ? `${(previewTotalCount / 1000).toFixed(1)}K papers`
                            : `${previewTotalCount} papers`}
                        </span>
                      )}

                      {/* Sort dropdown */}
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-500">Sort by:</span>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 gap-2 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700"
                            >
                              {(() => {
                                const modes = getSortingModes(pendingTag.type);
                                const currentModeConfig = modes.find(m => m.value === pendingMode) || modes[0];
                                const ModeIcon = currentModeConfig.icon;
                                return (
                                  <>
                                    <ModeIcon className="h-3.5 w-3.5 text-primary" />
                                    <span className="font-medium text-xs">{currentModeConfig.label}</span>
                                  </>
                                );
                              })()}
                              <ChevronDown className="h-3 w-3 opacity-50" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-[200px]">
                            {getSortingModes(pendingTag.type).map((modeConfig) => {
                              const Icon = modeConfig.icon;
                              return (
                                <DropdownMenuItem
                                  key={modeConfig.value}
                                  onClick={() => handleModeChange(modeConfig.value)}
                                  className="flex items-center gap-2 py-2 cursor-pointer"
                                >
                                  <Icon className={`h-4 w-4 ${pendingMode === modeConfig.value ? "text-primary" : "text-muted-foreground"}`} />
                                  <div className="flex flex-col">
                                    <span className={`text-sm ${pendingMode === modeConfig.value ? "font-semibold" : ""}`}>
                                      {modeConfig.label}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                      {modeConfig.description}
                                    </span>
                                  </div>
                                  {pendingMode === modeConfig.value && (
                                    <span className="h-1.5 w-1.5 rounded-full bg-primary ml-auto" />
                                  )}
                                </DropdownMenuItem>
                              );
                            })}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      {/* Create Deck button */}
                      <Button
                        onClick={handleCreateDeck}
                        size="sm"
                        className="h-8 gap-2 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white ml-auto"
                      >
                        <Layers className="w-4 h-4" />
                        Create Deck
                      </Button>
                    </div>

                    {/* Preview results */}
                    <div className="max-h-[300px] overflow-y-auto">
                      {isLoadingPreview ? (
                        <div className="divide-y divide-gray-100 dark:divide-gray-700">
                          {[...Array(5)].map((_, i) => (
                            <div key={i} className="p-3 animate-pulse">
                              <div className="flex items-start gap-2">
                                <div className="h-4 w-4 rounded bg-gray-200 dark:bg-gray-700 flex-shrink-0 mt-0.5" />
                                <div className="flex-1 space-y-2">
                                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-[90%]" />
                                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-[60%]" />
                                  <div className="flex gap-2">
                                    <div className="h-5 w-16 bg-gray-200 dark:bg-gray-700 rounded-full" />
                                    <div className="h-5 w-12 bg-gray-200 dark:bg-gray-700 rounded-full" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : previewResults.length > 0 ? (
                        <div className="divide-y divide-gray-100 dark:divide-gray-700">
                          {previewResults.map((paper, index) => {
                            const sourceName = paper.primary_location?.source?.display_name
                              || paper.primary_location?.raw_source_name
                              || paper.locations?.find((loc: any) => loc.source?.display_name || loc.raw_source_name)?.source?.display_name
                              || paper.locations?.find((loc: any) => loc.raw_source_name)?.raw_source_name;
                            let sourceColor = 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
                            if (sourceName) {
                              const lower = sourceName.toLowerCase();
                              if (lower.includes('arxiv')) sourceColor = 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300';
                              else if (lower.includes('biorxiv')) sourceColor = 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300';
                              else if (lower.includes('medrxiv')) sourceColor = 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300';
                              else if (lower.includes('nature')) sourceColor = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300';
                              else if (lower.includes('science')) sourceColor = 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300';
                              else if (lower.includes('ieee') || lower.includes('cvpr') || lower.includes('iccv') || lower.includes('eccv') || lower.includes('icml') || lower.includes('neurips') || lower.includes('nips') || lower.includes('iclr') || lower.includes('aaai') || lower.includes('acl')) sourceColor = 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300';
                              else if (lower.includes('plos')) sourceColor = 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300';
                              else if (lower.includes('cell')) sourceColor = 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300';
                              else if (lower.includes('lancet') || lower.includes('bmj') || lower.includes('jama')) sourceColor = 'bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300';
                            }
                            const citationCount = paper.citedByCount || paper.cited_by_count;
                            return (
                              <div
                                key={paper.id || index}
                                className="p-3 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                              >
                                <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100 line-clamp-2 mb-1">
                                  {paper.title}
                                </h4>
                                {sourceName && (
                                  <div className={`inline-block px-2.5 py-0.5 mb-1.5 rounded-full text-[11px] font-medium truncate max-w-full ${sourceColor}`} title={sourceName}>
                                    {sourceName}
                                  </div>
                                )}
                                <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                                  {paper.authorships?.length > 0 ? (
                                    <span className="truncate max-w-[200px]">
                                      {paper.authorships.slice(0, 2).map((a: any) => a.author?.display_name || a.display_name).join(', ')}
                                      {paper.authorships.length > 2 && ` +${paper.authorships.length - 2}`}
                                    </span>
                                  ) : paper.authors?.length > 0 && (
                                    <span className="truncate max-w-[200px]">
                                      {paper.authors.slice(0, 2).map((a: any) => a.name || a.display_name).join(', ')}
                                      {paper.authors.length > 2 && ` +${paper.authors.length - 2}`}
                                    </span>
                                  )}
                                  {(paper.publicationYear || paper.publication_year) && (
                                    <span className="flex-shrink-0">
                                      {paper.publicationYear || paper.publication_year}
                                    </span>
                                  )}
                                  {citationCount > 0 && (
                                    <span className="flex-shrink-0 flex items-center gap-1">
                                      <Quote className="w-3 h-3" />
                                      {citationCount >= 1000
                                        ? `${(citationCount / 1000).toFixed(1).replace(/\.0$/, '')}k`
                                        : citationCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex items-center justify-center py-12">
                          <span className="text-sm text-gray-500">No papers found</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* CTAs */}
              <div className="pt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href="/deck"
                  className="group inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all"
                >
                  <Flame className="h-5 w-5" />
                  Try it — start swiping
                  <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </Link>
                <button
                  onClick={() => {
                    const demoSection = document.getElementById("demo-section");
                    demoSection?.scrollIntoView({
                      behavior: "smooth",
                      block: "center",
                    });
                  }}
                  className="group inline-flex items-center gap-2 px-6 py-3 bg-background border-2 border-border rounded-xl text-foreground font-semibold hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:shadow-lg transition-all"
                >
                  See how it works
                  <ChevronDown className="h-5 w-5 group-hover:translate-y-1 transition-transform animate-bounce" />
                </button>
              </div>
            </div>

            {/* Right: Interactive card demo */}
            <div
              id="demo-section"
              className="relative max-w-7xl h-[450px] sm:h-[500px] md:h-[550px] lg:h-[70vh] flex flex-col overflow-visible"
            >
              <PDFCacheProvider>
                {/* Card stack - 3 cards like /deck */}
                <div className="relative w-full h-full mb-6" style={{}}>
                  {/* Render stack of 3 cards (current + 2 behind) */}
                  {[2, 1, 0].map((offset) => {
                    const index = (currentCard + offset) % DEMO_PAPERS.length;
                    const isTopCard = offset === 0;
                    const zIndex = 30 - offset * 10;
                    const scale = 1 - offset * 0.03;
                    const translateY = offset * 12;

                    return (
                      <div
                        key={index}
                        className={
                          isTopCard
                            ? "relative h-full"
                            : "absolute top-0 left-0 right-0 h-full"
                        }
                        style={{
                          zIndex,
                          transform: !isTopCard
                            ? `scale(${scale}) translateY(${translateY}px)`
                            : undefined,
                          pointerEvents: isTopCard ? "auto" : "none",
                          transition: "transform 0.3s ease-out",
                          minHeight: isTopCard ? "auto" : "500px",
                          maxHeight: "none",
                          overflow: !isTopCard ? "hidden" : "visible",
                        }}
                      >
                        <SimpleSwipeCard
                          ref={isTopCard ? cardRef : null}
                          onSwipeLeft={isTopCard ? handleCardSwipe : undefined}
                          onSwipeRight={isTopCard ? handleCardSwipe : undefined}
                        >
                          <SwipeCard
                            paper={DEMO_PAPERS[index]}
                            onDetail={() => {}}
                            fontScale={0.85}
                            abstractLabel={index === 0 ? "Abstract*" : undefined}
                          />
                        </SimpleSwipeCard>
                      </div>
                    );
                  })}
                  {showFinalCTA && (
                    <div className="absolute top-[50%] left-0 right-0 w-full flex flex-col items-center gap-4 justify-center z-30 pointer-events-none">
                      <b className="pointer-events-auto">You Catch the Gist!</b>
                      <span className="pointer-events-auto">
                        Start swiping with PaperSwipe for free!
                      </span>
                      <Link
                        href="/deck"
                        className="group inline-flex items-center gap-2 rounded-2xl bg-slate-900 dark:bg-white px-6 py-3 text-white dark:text-slate-900 font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all pointer-events-auto"
                      >
                        <Flame className="h-5 w-5" />
                        Show me the NEWEST papers!
                        <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                      </Link>
                    </div>
                  )}
                </div>
              </PDFCacheProvider>

              <div className="relative mt-4 mb-8">
                {/* Abstract disclaimer */}
                <p className="text-xs text-muted-foreground text-center mb-2 italic">*Not real abstract</p>
                {/* Manual swipe controls - matching /deck style */}
                <div className="sticky bottom-2 right-0 z-30 px-4 max-w-2xl m-auto">
                  <div className="bg-background/95 backdrop-blur-sm border-2 border-border rounded-2xl">
                    <div className="flex items-stretch justify-center gap-3">
                      {/* Skip Button */}
                      <button
                        onClick={handleSkip}
                        className="group flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 border-border hover:bg-red-50 dark:hover:bg-red-950 hover:border-red-500 hover:text-red-500 transition-all rounded-xl bg-background"
                        aria-label="Skip paper"
                      >
                        <X className="h-8 w-8 transition-transform group-hover:rotate-90 group-hover:scale-110 group-active:scale-90 group-active:rotate-180" />
                        <div className="flex-col items-center gap-0.5 hidden md:flex">
                          <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                            SKIP
                          </span>
                        </div>
                      </button>

                      {/* Interested Button */}
                      <button
                        onClick={handleHot}
                        className="group flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 dark:from-pink-600 dark:to-rose-600 dark:hover:from-pink-700 dark:hover:to-rose-700 text-white shadow-lg hover:shadow-xl transition-all rounded-xl border-0"
                        aria-label="Interested in paper"
                      >
                        <Image
                          src="/hot-paper-icon.ico"
                          alt="Interested"
                          width={32}
                          height={32}
                          className="brightness-0 invert transition-transform group-hover:scale-125 group-hover:rotate-12 group-active:scale-75 group-active:rotate-0"
                        />
                        <div className="flex-col items-center gap-0.5 hidden md:flex">
                          <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                            INTERESTED
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="pt-56 pb-20 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Stay ahead in your research field
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Fast, intelligent, and designed for how researchers actually work
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            <FeatureCard
              icon={<Brain className="h-6 w-6" />}
              title="AI-Powered Discovery"
              gradient="from-purple-500 to-indigo-500"
            >
              Smart algorithms learn from your swipes to surface papers that
              match your research interests—helping you discover relevant work
              you might otherwise miss.
            </FeatureCard>

            <FeatureCard
              icon={<Zap className="h-6 w-6" />}
              title="Save Hours Every Week"
              gradient="from-amber-500 to-orange-500"
            >
              Triage 50+ papers in minutes instead of hours. Swipe, save, and
              move on— no more drowning in endless paper feeds.
            </FeatureCard>

            <FeatureCard
              icon={<Bookmark className="h-6 w-6" />}
              title="Stay Up to Date"
              gradient="from-blue-500 to-cyan-500"
            >
              Never miss important papers in your field. Get daily feeds
              tailored to your interests and build your personal research
              library as you swipe.
            </FeatureCard>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 bg-gradient-to-b from-background to-slate-50 dark:to-secondary">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              How It Works
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Inspired by &quot;How to Read a Paper&quot; — a proven 3-pass
              approach to efficient research
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <StepCard
              number={1}
              title="First Pass: Swipe & Skim"
              description="Swipe through papers and read abstracts. Right = Hot (interesting), Left = Skip. Quick triage to identify promising research in seconds."
            />
            <StepCard
              number={2}
              title="Second Pass: Today's Hot"
              description="Sift through your curated 'Today's Hot' collection. Preview PDFs, read introductions, assess relevance. Papers stay in Hot for 24 hours only."
            />
            <StepCard
              number={3}
              title="Third Pass: Deep Dive"
              description="Save papers to projects for in-depth study. Organize by topic, add bookmarks. Papers are automatically removed from Hot after 24h if not saved."
            />
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <div className="inline-block px-4 py-2 bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900 dark:to-pink-900 rounded-full text-purple-700 dark:text-purple-300 text-sm font-semibold mb-4">
              🎉 Alpha Launch Special
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Get Lifetime Access for €29
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Start free forever. Upgrade to Alpha Lifetime for unlimited saves
              and AI features.
            </p>
          </div>

          <div className="max-w-4xl mx-auto">
            <div className="rounded-3xl border-2 border-border bg-gradient-to-br from-slate-50 to-white dark:from-secondary dark:to-background p-8 md:p-12 shadow-xl">
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div>
                  <h3 className="text-3xl font-bold mb-4">
                    Start free, upgrade when ready
                  </h3>
                  <ul className="space-y-3 text-muted-foreground">
                    <li className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0 mt-0.5" />
                      <span>
                        <strong>Free Forever:</strong> Save 10 papers daily,
                        bookmark 5 papers per day, access New & Relevant
                        discovery modes
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0 mt-0.5" />
                      <span>
                        <strong>Alpha Lifetime (€29):</strong> Unlimited saves
                        and bookmarks, Smart AI recommendations, advanced vector
                        search, 5GB PDF storage
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="text-center">
                  <div className="inline-block rounded-2xl bg-gradient-to-br from-purple-600 to-pink-600 p-8 text-white shadow-2xl">
                    <p className="text-sm uppercase tracking-wide text-purple-200 mb-2">
                      🚀 Alpha Special
                    </p>
                    <p className="text-4xl font-bold mb-1">
                      €29
                      <span className="text-xl font-normal ml-2 line-through opacity-60">
                        €99
                      </span>
                    </p>
                    <p className="text-sm text-purple-100 mb-2">
                      One-time • Lifetime access
                    </p>
                    <p className="text-xs text-amber-300 mb-4">
                      After Alpha: €19/month subscription
                    </p>
                    <Link
                      href="/pricing"
                      className="inline-block w-full px-6 py-3 bg-white text-purple-600 font-semibold rounded-xl hover:bg-purple-50 dark:hover:bg-purple-100 transition-colors"
                    >
                      Grab Lifetime Access
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 bg-gradient-to-br from-indigo-600 via-fuchsia-600 to-rose-600 text-white">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl sm:text-5xl font-bold mb-6">
            Start discovering smarter today
          </h2>
          <p className="text-xl text-white/90 mb-8 max-w-2xl mx-auto">
            Join researchers worldwide who use PaperSwipe to stay current with
            the latest research in their fields.
          </p>
          <div className="max-w-3xl mx-auto">
            <SmartSearchInput variant="hero" singleSelectMode={true} onSearch={(tags) => {
              handleTagSelect(tags);
              // Scroll to top to show the preview
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }} />
          </div>
          <p className="mt-6 text-sm text-white/80">
            No credit card required • Free forever tier
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-background">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col items-center gap-6">
            {/* Links */}
            <div className="flex flex-wrap items-center justify-center gap-6 text-sm">
              <Link
                href="/faq"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                FAQ
              </Link>
              <Link
                href="/privacy"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Terms of Service
              </Link>
              <Link
                href="/sitemap.xml"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Sitemap
              </Link>
              <a
                href="https://www.reddit.com/r/PaperSwipe/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Community
              </a>
            </div>

            {/* Copyright and disclaimer */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-muted-foreground text-center">
              <p>
                © {new Date().getFullYear()} PaperSwipe • Fast research triage
              </p>
              <span className="hidden sm:inline">•</span>
              <p className="max-w-md text-xs">
                This product uses the arXiv API but is not endorsed by arXiv.
                All rights to papers remain with their authors and publishers.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}

function FeatureCard({
  icon,
  title,
  children,
  gradient,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  gradient: string;
}) {
  return (
    <div className="group relative rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-xl transition-all">
      <div
        className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${gradient} opacity-0 group-hover:opacity-5 transition-opacity`}
      />
      <div
        className={`inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} text-white mb-4`}
      >
        {icon}
      </div>
      <h3 className="text-lg font-bold mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function StepCard({
  number,
  title,
  description,
}: {
  number: number;
  title: string;
  description: string;
}) {
  return (
    <div className="relative">
      <div className="flex flex-col items-center text-center">
        <div className="w-24 h-24 mb-4 flex items-center justify-center">
          <img
            src={`/how${number}.png`}
            alt={`Step ${number}`}
            className="w-full h-full object-contain dark:brightness-0 dark:invert"
          />
        </div>
        <h3 className="text-xl font-bold mb-2">{title}</h3>
        <p className="text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}
