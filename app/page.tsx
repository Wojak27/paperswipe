"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Flame,
  CheckCircle,
  X,
  ChevronRight,
  ChevronLeft,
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
  Globe,
  Cloud,
  Check,
} from "lucide-react";
import SwipeCard from "@/components/SwipeCard";
import SimpleSwipeCard, {
  SimpleSwipeCardRef,
} from "@/components/SimpleSwipeCard";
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
    abstract_inverted_index: null,
    abstract,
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
    "Researchers spend a great deal of time reading research papers, but this skill is rarely taught. This article outlines a practical three-pass method for reading research papers.\n\n**THE THREE-PASS APPROACH**\n\n**The First Pass** gives you a general idea about the paper. Scan the title, abstract, and section headings to decide if it's worth reading further (5-10 minutes).\n\n*PaperSwipe's **Deck** makes the first pass instant—swipe through papers in seconds.*\n\n**The Second Pass** lets you grasp the paper's content. Read with care, examine figures and diagrams (up to 1 hour).\n\n*Use **Hot** to review papers you liked with more attention.*\n\n**The Third Pass** helps you understand the paper in depth. Virtually re-implement it and challenge every assumption (4-5 hours).\n\n*Organize deep-dive papers in **Projects** to manage your research.*",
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
  const [activeSlide, setActiveSlide] = useState(0);
  const [slidePaused, setSlidePaused] = useState(false);
  const slideTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cardRef = useRef<SimpleSwipeCardRef>(null);
  const searchRef = useRef<SmartSearchInputHandle>(null);

  // Deck creation preview state
  const [pendingTag, setPendingTag] = useState<SearchTag | null>(null);
  const [pendingMode, setPendingMode] = useState<FeedMode>('new');
  const [previewResults, setPreviewResults] = useState<any[]>([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewTotalCount, setPreviewTotalCount] = useState<number | null>(null);

  const SLIDES = [
    { title: "Save Anywhere, Work Everywhere", description: "Save papers on your phone, pick up where you left off on desktop. Your library syncs across all your devices.", image: "/paperswipeflow.png" },
    { title: "Mobile-First Discovery", description: "Swipe through papers on your phone during your commute, in the lab, or between meetings. Research fits your life.", image: "/mobilefocus.png" },
    { title: "Your Research Library", description: "Sync your papers across devices and view PDFs instantly — no downloads, no file transfers.", image: "/librarymac.png" },
    { title: "Reading Lists", description: "Create and share curated reading lists of papers effortlessly with your team or the world.", image: "/readinglist.png" },
  ];

  const startTimer = useCallback(() => {
    if (slideTimerRef.current) clearInterval(slideTimerRef.current);
    slideTimerRef.current = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 4000);
  }, [SLIDES.length]);

  useEffect(() => {
    if (!slidePaused) {
      startTimer();
    } else {
      if (slideTimerRef.current) clearInterval(slideTimerRef.current);
    }
    return () => {
      if (slideTimerRef.current) clearInterval(slideTimerRef.current);
    };
  }, [slidePaused, startTimer]);

  const goToSlide = (index: number) => {
    setActiveSlide(index);
    if (!slidePaused) startTimer();
  };

  const prevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
    if (!slidePaused) startTimer();
  };

  const nextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    if (!slidePaused) startTimer();
  };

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

    if (nextCard === 0 && currentCard === DEMO_PAPERS.length - 1) {
      setShowFinalCTA(true);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-[#0a0a0a] dark:to-[#0a0a0a] text-foreground">
      {/* ── Section 1: Hero & Bento Grid ── */}
      <section className="relative overflow-hidden pt-10 pb-16">
        {/* Background glow blobs */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[600px] w-[800px] rounded-full bg-violet-600/10 blur-[120px]" />
          <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-fuchsia-600/10 blur-[100px]" />
        </div>

        <div className="mx-auto max-w-6xl px-4">
          {/* Headline */}
          <div className="text-center mb-16">
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-tight mb-6">
              The only tool you{" "}
              <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
                need for research.
              </span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Discover, save, annotate, and organize papers — all in one place.
              Replace your messy stack of tools with PaperSwipe.
            </p>
          </div>

          {/* Feature Slideshow */}
          <div
            className="max-w-5xl mx-auto"
            onMouseEnter={() => setSlidePaused(true)}
            onMouseLeave={() => setSlidePaused(false)}
          >
            {/* Image area */}
            <div className="relative h-[240px] sm:h-[480px] overflow-hidden group">
              {SLIDES.map((slide, i) => (
                <div
                  key={slide.title}
                  className={`absolute inset-0 transition-opacity duration-500 ${
                    i === activeSlide ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                >
                  <Image
                    src={slide.image}
                    alt={slide.title}
                    fill
                    className="object-contain"
                  />
                </div>
              ))}
              {/* Prev/Next buttons */}
              <button
                onClick={prevSlide}
                className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white dark:hover:bg-gray-700 shadow-sm"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={nextSlide}
                className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white dark:hover:bg-gray-700 shadow-sm"
                aria-label="Next slide"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Caption + controls */}
            <div className="p-6">
              <div className="text-center mb-4 min-h-[72px] flex flex-col items-center justify-center">
                <h3 className="text-lg font-semibold mb-1">{SLIDES[activeSlide].title}</h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  {SLIDES[activeSlide].description}
                </p>
              </div>

              {/* Dot indicators */}
              <div className="flex items-center justify-center gap-2">
                {SLIDES.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => goToSlide(i)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      i === activeSlide
                        ? "w-6 bg-violet-500"
                        : "w-2 bg-gray-300 dark:bg-gray-600 hover:bg-gray-400 dark:hover:bg-gray-500"
                    }`}
                    aria-label={`Go to slide ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* CTA buttons */}
          <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/deck"
              className="group inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold shadow-lg shadow-pink-500/25 hover:shadow-xl hover:shadow-pink-500/30 hover:scale-105 transition-all"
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
              className="group inline-flex items-center gap-2 px-8 py-3.5 border border-gray-300 dark:border-gray-700 rounded-xl text-gray-600 dark:text-gray-300 font-semibold hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-white hover:shadow-lg transition-all"
            >
              See how it works
              <ChevronDown className="h-5 w-5 group-hover:translate-y-1 transition-transform animate-bounce" />
            </button>
          </div>
        </div>
      </section>

      {/* ── Interactive Swipe Demo ── */}
      <section id="demo-section" className="relative py-16 bg-gray-50 dark:bg-[#0d1117]">
        <div className="mx-auto max-w-6xl px-4">
          <div className="text-center mb-8">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Try it yourself
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Swipe through papers just like you would in the app. Right for interesting, left to skip.
            </p>
          </div>

          {/* Search */}
          <div className="max-w-2xl mx-auto mb-8">
            {!pendingTag ? (
              <>
                <SmartSearchInput ref={searchRef} variant="hero" singleSelectMode={true} onSearch={handleTagSelect} />
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Try:</span>
                  {EXAMPLE_TAGS.map(tag => (
                    <button
                      key={tag.id}
                      onClick={() => searchRef.current?.setInput(tag.label)}
                      className={`
                        flex items-center gap-1 px-2.5 py-1 rounded-full border transition-all duration-200
                        hover:-translate-y-0.5 hover:shadow-sm
                        ${tag.type === 'author'
                          ? 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900'
                          : 'bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900'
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
              <div className="bg-white dark:bg-[#111827] rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
                {/* Header with tag, sorting, and create button */}
                <div className="flex flex-wrap items-center gap-3 p-3 bg-gray-50 dark:bg-[#0d1117] border-b border-gray-200 dark:border-gray-700">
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

                  {previewTotalCount !== null && (
                    <span className="text-xs text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded-full">
                      {previewTotalCount >= 1000000
                        ? `${(previewTotalCount / 1000000).toFixed(1)}M papers`
                        : previewTotalCount >= 1000
                        ? `${(previewTotalCount / 1000).toFixed(1)}K papers`
                        : `${previewTotalCount} papers`}
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">Sort by:</span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 gap-2 bg-white dark:bg-[#111827] border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                        >
                          {(() => {
                            const modes = getSortingModes(pendingTag.type);
                            const currentModeConfig = modes.find(m => m.value === pendingMode) || modes[0];
                            const ModeIcon = currentModeConfig.icon;
                            return (
                              <>
                                <ModeIcon className="h-3.5 w-3.5 text-violet-400" />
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
                              <Icon className={`h-4 w-4 ${pendingMode === modeConfig.value ? "text-violet-400" : "text-muted-foreground"}`} />
                              <div className="flex flex-col">
                                <span className={`text-sm ${pendingMode === modeConfig.value ? "font-semibold" : ""}`}>
                                  {modeConfig.label}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  {modeConfig.description}
                                </span>
                              </div>
                              {pendingMode === modeConfig.value && (
                                <span className="h-1.5 w-1.5 rounded-full bg-violet-400 ml-auto" />
                              )}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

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
                            className="p-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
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

          {/* Card stack */}
          <div className="relative max-w-7xl mx-auto h-[450px] sm:h-[500px] md:h-[550px] lg:h-[70vh] flex flex-col overflow-visible">
            <PDFCacheProvider>
              <div className="relative w-full h-full mb-6">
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
                    <span className="pointer-events-auto text-muted-foreground">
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
              <p className="text-xs text-gray-500 text-center mb-2 italic">*Not real abstract</p>
              <div className="sticky bottom-2 right-0 z-30 px-4 max-w-2xl m-auto">
                <div className="bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border border-gray-200 dark:border-gray-700 rounded-2xl">
                  <div className="flex items-stretch justify-center gap-3">
                    <button
                      onClick={handleSkip}
                      className="group flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border border-gray-200 dark:border-gray-700 hover:bg-red-50 dark:hover:bg-red-950 hover:border-red-500 hover:text-red-500 dark:hover:text-red-400 transition-all rounded-xl bg-white dark:bg-[#111827] text-gray-500 dark:text-gray-400"
                      aria-label="Skip paper"
                    >
                      <X className="h-8 w-8 transition-transform group-hover:rotate-90 group-hover:scale-110 group-active:scale-90 group-active:rotate-180" />
                      <div className="flex-col items-center gap-0.5 hidden md:flex">
                        <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                          SKIP
                        </span>
                      </div>
                    </button>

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
      </section>

      {/* ── Section 2: Replace Your Stack ── */}
      <section className="py-20 bg-white dark:bg-[#0a0a0a]">
        <div className="mx-auto max-w-5xl px-4">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mt-24 mb-16">
            Replace your entire messy{" "}
            <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 dark:from-violet-200 dark:to-fuchsia-200 bg-clip-text text-transparent">
              research stack.
            </span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            {/* Left: Messy stack */}
            <div className="relative glow-card p-8 border-red-500/20 hover:border-red-500/30" style={{ boxShadow: '0 0 20px rgba(239,68,68,0.1)' }}>
              <h3 className="text-lg font-semibold text-gray-600 dark:text-gray-300 mb-6 text-center">Your current workflow</h3>
              <div className="space-y-4">
                {[
                  { icon: Search, label: "Google Scholar", color: "text-blue-500" },
                  { icon: Globe, label: "Browser tabs", color: "text-blue-400" },
                  { icon: BookOpen, label: "Zotero", color: "text-red-400" },
                  { icon: X, label: "Easy library sync", color: "text-red-400" },
                  { icon: X, label: "Adapted for mobile", color: "text-red-400" },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/5 border border-red-500/20">
                    <item.icon className={`w-5 h-5 ${item.color} flex-shrink-0`} />
                    <span className="text-gray-700 dark:text-gray-200 font-medium">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: PaperSwipe */}
            <div className="glow-card p-8">
              <h3 className="text-lg font-semibold text-gray-600 dark:text-gray-300 mb-6 text-center flex items-center justify-center gap-2">
                <Image src="/icon-96.png" alt="PaperSwipe" width={32} height={32} className="rounded dark:invert" />
                With PaperSwipe
              </h3>
              <div className="space-y-4">
                {[
                  "Gamified Discovery",
                  "Graph Discovery",
                  "Library Management",
                  "Cloud Sync",
                  "Notes in Markdown",
                  "iPad Annotations",
                ].map((feature) => (
                  <div key={feature} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-green-500/5 border border-green-500/20">
                    <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0" />
                    <span className="text-gray-700 dark:text-gray-200 font-medium">{feature}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 3: How It Works ── */}
      <section className="py-20 bg-gray-50 dark:bg-[#0d1117]">
        <div className="mx-auto max-w-5xl px-4">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            How It Works
          </h2>
          <p className="text-muted-foreground text-center mb-16 max-w-2xl mx-auto">
            Inspired by &quot;How to Read a Paper&quot; — a proven 3-pass approach to efficient research
          </p>

          {/* Timeline */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
            {/* Connector lines (desktop only) */}
            <div className="hidden md:block absolute top-[120px] left-[33%] right-[33%] h-px bg-gradient-to-r from-violet-500/30 via-fuchsia-500/30 to-violet-500/30 z-0" />

            {/* Step 1 */}
            <div className="glow-card p-6 relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-violet-400">
                  1
                </div>
                <h3 className="text-lg font-semibold">Explore Papers</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Search by topic, author, or journal to build a custom deck — or browse our library of over <strong>474 million</strong> papers. Read abstracts and swipe right to add interesting papers to your Hot list, or left to skip.
              </p>
              <p className="text-sm text-muted-foreground">
                Hot is your 24-hour reading queue — a shortlist of papers worth a closer look. Quick triage means you spend less time searching and more time reading.
              </p>
            </div>

            {/* Step 2 */}
            <div className="glow-card p-6 relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-fuchsia-400">
                  2
                </div>
                <h3 className="text-lg font-semibold">Review in Hot</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Open the full PDF, skim the introduction, and decide if a paper is worth saving. Preview without downloading — everything loads instantly in the app.
              </p>
              <p className="text-sm text-muted-foreground">
                Papers expire from Hot after 24 hours. This gentle urgency keeps your queue fresh and prevents the endless &quot;I&apos;ll read it later&quot; backlog.
              </p>
            </div>

            {/* Step 3 */}
            <div className="glow-card p-6 relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-violet-400">
                  3
                </div>
                <h3 className="text-lg font-semibold">Deep Dive</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Save papers to projects for in-depth study. Organize by topic, highlight PDFs, draw on figures, and take notes — all synced across your devices.
              </p>
              <p className="text-sm text-muted-foreground">
                Share your curated reading lists with collaborators or make them public. Everything you need to go from discovery to deep understanding in one place.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 4: Pricing ── */}
      <section id="pricing" className="py-20 bg-white dark:bg-[#0a0a0a]">
        <div className="mx-auto max-w-4xl px-4">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            Simple, transparent pricing
          </h2>
          <p className="text-muted-foreground text-center mb-12 max-w-xl mx-auto">
            Start free forever. Upgrade to Alpha Lifetime for unlimited saves and AI features.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Free Card */}
            <div className="glow-card p-8 flex flex-col" style={{ borderColor: 'rgba(107,114,128,0.3)', boxShadow: 'none' }}>
              <h3 className="text-2xl font-bold mb-2">Free Forever</h3>
              <p className="text-muted-foreground text-sm mb-6">Perfect to get started</p>
              <div className="text-4xl font-bold mb-6">
                &euro;0
                <span className="text-base font-normal text-gray-500 ml-2">/ month</span>
              </div>
              <ul className="space-y-3 flex-1 mb-8">
                {[
                  "10 paper saves per day",
                  "5 bookmarks per day",
                  "2 projects",
                  "New & Relevant feeds",
                ].map((feature) => (
                  <li key={feature} className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-300">
                    <Check className="w-4 h-4 text-gray-400 dark:text-gray-500 flex-shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href="/deck"
                className="block w-full text-center py-3 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-semibold hover:border-gray-400 dark:hover:border-gray-500 hover:text-gray-900 dark:hover:text-white transition-all"
              >
                Get Started Free
              </Link>
            </div>

            {/* Alpha Card (Hero) */}
            <div className="glow-card-intense p-8 flex flex-col relative overflow-hidden">
              {/* Badge */}
              <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 text-xs font-bold text-white">
                Limited Time Alpha Offer
              </div>

              <h3 className="text-2xl font-bold mb-2">Alpha Lifetime</h3>
              <p className="text-muted-foreground text-sm mb-6">Everything, forever</p>
              <div className="mb-6">
                <span className="text-4xl font-bold bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
                  &euro;29
                </span>
                <span className="text-base font-normal text-gray-500 ml-2">one-time</span>
              </div>
              <ul className="space-y-3 flex-1 mb-8">
                {[
                  "Unlimited saves & bookmarks",
                  "Unlimited notes",
                  "PDF paper upload",
                  "Zotero imports/exports",
                  "Graph exploration",
                  "Web access on all devices",
                ].map((feature) => (
                  <li key={feature} className="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-200">
                    <CheckCircle className="w-4 h-4 text-violet-400 flex-shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href="/pricing"
                className="block w-full text-center py-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold shadow-lg shadow-pink-500/25 hover:shadow-xl hover:scale-[1.02] transition-all"
              >
                Get Alpha Access — &euro;29
              </Link>
              <p className="text-xs text-muted-foreground text-center mt-3">
                After Alpha: &euro;19/month subscription
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer & Trust ── */}
      <footer className="relative py-20 bg-gray-50 dark:bg-[#0a0a0a] dot-grid-pattern">
        <div className="mx-auto max-w-5xl px-4">
          {/* Trust badges */}
          <div className="text-center mb-12">
            <p className="text-sm text-muted-foreground uppercase tracking-wide mb-6">Trusted by researchers at</p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              {["MIT", "Stanford", "Oxford", "ETH Zurich", "Cambridge", "Harvard"].map((uni) => (
                <span key={uni} className="px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700/50 text-sm text-gray-600 dark:text-gray-400 font-medium">
                  {uni}
                </span>
              ))}
            </div>
          </div>

          {/* Final CTA */}
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Start discovering smarter today
            </h2>
            <p className="text-muted-foreground mb-8 max-w-lg mx-auto">
              Join researchers worldwide who use PaperSwipe to stay current with the latest research.
            </p>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 px-10 py-4 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold text-lg shadow-lg shadow-pink-500/25 hover:shadow-xl hover:shadow-pink-500/30 hover:scale-105 transition-all"
            >
              Get Alpha Access — &euro;29
            </Link>
            <p className="mt-4 text-sm text-muted-foreground">
              No credit card required for free tier
            </p>
          </div>

          {/* Links */}
          <div className="border-t border-gray-200 dark:border-gray-800 pt-8">
            <div className="flex flex-wrap items-center justify-center gap-6 text-sm mb-6">
              <Link href="/faq" className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
                FAQ
              </Link>
              <Link href="/privacy" className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
                Privacy Policy
              </Link>
              <Link href="/terms" className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
                Terms of Service
              </Link>
              <Link href="/sitemap.xml" className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
                Sitemap
              </Link>
              <a
                href="https://www.reddit.com/r/PaperSwipe/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Community
              </a>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-muted-foreground text-center">
              <p>&copy; {new Date().getFullYear()} PaperSwipe</p>
              <span className="hidden sm:inline">&middot;</span>
              <p className="max-w-md text-xs">
                This product uses the arXiv API but is not endorsed by arXiv. All rights to papers remain with their authors and publishers.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
