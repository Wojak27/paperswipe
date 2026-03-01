-- Automated Blog System
-- Tables for keyword research, article generation, and blog post management

-- 1. Blog Keywords table - keyword research queue
CREATE TABLE IF NOT EXISTS public.blog_keywords (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  keyword TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'autocomplete'
    CHECK (source IN ('autocomplete', 'search_console', 'dataforseo', 'manual')),
  search_volume INTEGER,
  difficulty_score NUMERIC(5,2),
  priority_score NUMERIC(5,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'generating', 'generated', 'published', 'rejected', 'duplicate')),
  seed_keyword TEXT,
  category TEXT,
  notes TEXT,
  normalized_keyword TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_blog_keywords_normalized
  ON public.blog_keywords(normalized_keyword);
CREATE INDEX IF NOT EXISTS idx_blog_keywords_status_priority
  ON public.blog_keywords(status, priority_score DESC);

-- 2. Blog Posts table - stores generated articles
CREATE TABLE IF NOT EXISTS public.blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  author TEXT NOT NULL DEFAULT 'PaperSwipe Team',
  read_time TEXT,
  published_at TIMESTAMPTZ,
  tags TEXT[] DEFAULT '{}',
  excerpt TEXT,
  source_url TEXT,
  content TEXT NOT NULL,
  group_id TEXT,
  image_url TEXT,

  -- SEO metadata
  meta_title TEXT,
  meta_description TEXT,
  target_keyword TEXT,
  secondary_keywords TEXT[] DEFAULT '{}',

  -- Citations stored as JSONB array
  -- Each: { marker: "[1]", authors: "...", title: "...", journal: "...", year: 2024, doi: "...", paperId: "..." }
  citations JSONB DEFAULT '[]'::jsonb,

  -- Status workflow
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'review', 'approved', 'published', 'rejected')),

  -- Generation tracking
  keyword_id UUID REFERENCES public.blog_keywords(id) ON DELETE SET NULL,
  llm_model TEXT,
  llm_cost NUMERIC(10,6) DEFAULT 0,
  generation_tokens INTEGER DEFAULT 0,

  -- Internal links tracking
  internal_links JSONB DEFAULT '[]'::jsonb,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blog_posts_slug ON public.blog_posts(slug);
CREATE INDEX IF NOT EXISTS idx_blog_posts_status ON public.blog_posts(status);
CREATE INDEX IF NOT EXISTS idx_blog_posts_published_at ON public.blog_posts(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_posts_target_keyword ON public.blog_posts(target_keyword);

-- 3. Blog Generation Jobs table - tracks multi-step generation
CREATE TABLE IF NOT EXISTS public.blog_generation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  keyword_id UUID REFERENCES public.blog_keywords(id) ON DELETE SET NULL,
  blog_post_id UUID REFERENCES public.blog_posts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'outline', 'writing', 'citations', 'images', 'review', 'completed', 'failed')),
  current_step TEXT,
  steps_completed JSONB DEFAULT '[]'::jsonb,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  total_tokens INTEGER DEFAULT 0,
  total_cost NUMERIC(10,6) DEFAULT 0,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blog_gen_jobs_status ON public.blog_generation_jobs(status);

-- RLS Policies

-- Blog Posts: Public read for published, service_role for all
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read published blog posts" ON public.blog_posts
  FOR SELECT USING (status = 'published');

CREATE POLICY "Service role full access on blog_posts" ON public.blog_posts
  FOR ALL USING (auth.role() = 'service_role');

-- Blog Keywords: Service role only
ALTER TABLE public.blog_keywords ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on blog_keywords" ON public.blog_keywords
  FOR ALL USING (auth.role() = 'service_role');

-- Blog Generation Jobs: Service role only
ALTER TABLE public.blog_generation_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on blog_generation_jobs" ON public.blog_generation_jobs
  FOR ALL USING (auth.role() = 'service_role');

-- Updated_at triggers
CREATE OR REPLACE FUNCTION update_blog_posts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER blog_posts_updated_at
  BEFORE UPDATE ON public.blog_posts
  FOR EACH ROW
  EXECUTE FUNCTION update_blog_posts_updated_at();

CREATE OR REPLACE FUNCTION update_blog_keywords_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER blog_keywords_updated_at
  BEFORE UPDATE ON public.blog_keywords
  FOR EACH ROW
  EXECUTE FUNCTION update_blog_keywords_updated_at();

-- Storage bucket for blog images
INSERT INTO storage.buckets (id, name, public)
VALUES ('blog-images', 'blog-images', true)
ON CONFLICT (id) DO NOTHING;

-- Allow public read access to blog images
CREATE POLICY "Public read access for blog images" ON storage.objects
  FOR SELECT USING (bucket_id = 'blog-images');

-- Allow service role to upload blog images
CREATE POLICY "Service role upload blog images" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'blog-images' AND auth.role() = 'service_role');

CREATE POLICY "Service role delete blog images" ON storage.objects
  FOR DELETE USING (bucket_id = 'blog-images' AND auth.role() = 'service_role');
