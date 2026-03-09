import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getBlogLLM, ArticleOutline } from './content-llm';
import { researchTopic } from './web-research';
import type { WebSource } from './web-research';
import { formatWebCitations } from './citations';
import { generateAndUploadHeroImage } from './image-generator';
import { injectInternalLinks, stripBrokenBlogLinks } from './internal-links';
import { generateSlug, estimateReadTime, generateMetaDescription } from './seo-utils';
import { getAllBlogPosts } from './unified-posts';

export type JobStatus =
  | 'pending'
  | 'outline'
  | 'writing'
  | 'citations'
  | 'images'
  | 'review'
  | 'completed'
  | 'failed';

interface GenerationJob {
  id: string;
  keyword_id: string;
  blog_post_id: string | null;
  status: JobStatus;
  model: string | null;
  steps_completed: { step: string; completedAt: string; tokens?: number; cost?: number; sources?: WebSource[] }[];
  total_tokens: number;
  total_cost: number;
  retry_count: number;
  error_message: string | null;
}

function getAdminClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** Get the next pending job, or the oldest in-progress job to continue. */
async function getNextJob(supabase: SupabaseClient): Promise<GenerationJob | null> {
  // First check for in-progress jobs (resume interrupted work)
  const { data: inProgress } = await supabase
    .from('blog_generation_jobs')
    .select('*')
    .in('status', ['outline', 'writing', 'citations', 'images'])
    .order('created_at', { ascending: true })
    .limit(1);

  if (inProgress && inProgress.length > 0) {
    return inProgress[0] as GenerationJob;
  }

  // Then check for pending jobs
  const { data: pending } = await supabase
    .from('blog_generation_jobs')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1);

  if (pending && pending.length > 0) {
    return pending[0] as GenerationJob;
  }

  return null;
}

/** Update job status and record step completion. */
async function updateJobStatus(
  supabase: SupabaseClient,
  jobId: string,
  status: JobStatus,
  stepInfo?: { step: string; tokens?: number; cost?: number; sources?: WebSource[] },
  extras?: Record<string, unknown>,
) {
  const updates: Record<string, unknown> = { status, ...extras };

  if (stepInfo) {
    // Append to steps_completed array
    const { data: current } = await supabase
      .from('blog_generation_jobs')
      .select('steps_completed, total_tokens, total_cost')
      .eq('id', jobId)
      .single();

    const steps = current?.steps_completed || [];
    steps.push({ ...stepInfo, completedAt: new Date().toISOString() });
    updates.steps_completed = steps;
    updates.total_tokens = (current?.total_tokens || 0) + (stepInfo.tokens || 0);
    updates.total_cost = (current?.total_cost || 0) + (stepInfo.cost || 0);
  }

  await supabase.from('blog_generation_jobs').update(updates).eq('id', jobId);
}

/** Fail a job with an error message and increment retry count. */
async function failJob(supabase: SupabaseClient, jobId: string, error: string) {
  const { data: current } = await supabase
    .from('blog_generation_jobs')
    .select('retry_count')
    .eq('id', jobId)
    .single();

  const retryCount = (current?.retry_count || 0) + 1;

  // Allow up to 3 retries — reset to pending status
  if (retryCount < 3) {
    await supabase
      .from('blog_generation_jobs')
      .update({ retry_count: retryCount, error_message: error })
      .eq('id', jobId);
  } else {
    await supabase
      .from('blog_generation_jobs')
      .update({ status: 'failed', retry_count: retryCount, error_message: error })
      .eq('id', jobId);
  }
}

/** Step 1: Generate article outline. */
async function stepOutline(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'outline');

  // Get keyword
  const { data: keyword } = await supabase
    .from('blog_keywords')
    .select('keyword')
    .eq('id', job.keyword_id)
    .single();

  if (!keyword) throw new Error('Keyword not found');

  // Get existing posts for internal linking context
  const allPosts = await getAllBlogPosts();
  const existingSlugs = allPosts.map((p) => ({ slug: p.slug, title: p.title }));

  const llm = getBlogLLM(job.model || undefined);
  const { outline, tokens, cost } = await llm.generateOutline(keyword.keyword, existingSlugs);

  // Get existing DB slugs for dedup
  const { data: dbSlugs } = await supabase.from('blog_posts').select('slug');
  const existingDbSlugs = (dbSlugs || []).map((r: { slug: string }) => r.slug);
  const slug = generateSlug(outline.title, existingDbSlugs);

  // Create the blog post draft
  const { data: post, error: postError } = await supabase
    .from('blog_posts')
    .insert({
      slug,
      title: outline.title,
      subtitle: outline.angle,
      author: 'PaperSwipe Team',
      status: 'draft',
      tags: ['research', 'academic'],
      excerpt: '',
      content: '',
      group_id: 'automated',
      target_keyword: keyword.keyword,
      keyword_id: job.keyword_id,
      llm_model: llm.getModel(),
      meta_title: outline.title,
      meta_description: '',
      generation_tokens: tokens,
      llm_cost: cost,
    })
    .select('id')
    .single();

  if (postError) throw new Error(`Failed to create post: ${postError.message}`);

  // Store outline in job metadata via steps_completed
  await updateJobStatus(supabase, job.id, 'outline', { step: 'outline', tokens, cost }, {
    blog_post_id: post.id,
  });

  // Store outline JSON for next step
  await supabase
    .from('blog_posts')
    .update({ content: JSON.stringify(outline) })
    .eq('id', post.id);

  // Update keyword status
  await supabase
    .from('blog_keywords')
    .update({ status: 'generating' })
    .eq('id', job.keyword_id);
}

/** Step 2: Research topic on the web, then write the full article. */
async function stepWriting(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'writing');

  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  // Get the post with outline stored in content
  const { data: post } = await supabase
    .from('blog_posts')
    .select('content, target_keyword')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  const outline: ArticleOutline = JSON.parse(post.content);
  const allPosts = await getAllBlogPosts();
  const existingSlugs = allPosts.map((p) => ({ slug: p.slug, title: p.title }));

  // Research the topic using Gemini + Google Search grounding
  const outlineText = outline.sections.map((s) => s.heading).join(', ');
  const research = await researchTopic(post.target_keyword, outlineText);

  console.log(`[ArticleGenerator] Research found ${research.sources.length} sources for "${post.target_keyword}"`);

  // Generate the article with research context
  const llm = getBlogLLM(job.model || undefined);
  const { content, tokens, cost } = await llm.generateArticle(
    post.target_keyword,
    outline,
    existingSlugs,
    research,
  );

  // Update the blog post with the article content
  const readTime = estimateReadTime(content);
  const excerpt = content.split('\n\n').find((p) => p.length > 50)?.slice(0, 200) || '';
  const metaDescription = generateMetaDescription(excerpt, content);

  await supabase
    .from('blog_posts')
    .update({
      content,
      read_time: readTime,
      excerpt,
      meta_description: metaDescription,
      generation_tokens: tokens,
    })
    .eq('id', job.blog_post_id);

  // Store sources in step metadata so citations step can access them
  await updateJobStatus(supabase, job.id, 'writing', {
    step: 'writing',
    tokens,
    cost,
    sources: research.sources,
  });
}

/** Step 3: Format web citations / clean up references. */
async function stepCitations(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'citations');

  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('content')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  // Retrieve sources from the writing step metadata
  const { data: jobData } = await supabase
    .from('blog_generation_jobs')
    .select('steps_completed')
    .eq('id', job.id)
    .single();

  const steps = jobData?.steps_completed || [];
  const writingStep = steps.find((s: { step: string }) => s.step === 'writing');
  const sources: WebSource[] = writingStep?.sources || [];

  // Format web citations (cleans up [CITE:] markers, ensures References section)
  const { citations, contentWithCitations } = formatWebCitations(post.content, sources);

  await supabase
    .from('blog_posts')
    .update({ content: contentWithCitations })
    .eq('id', job.blog_post_id);

  await updateJobStatus(supabase, job.id, 'citations', {
    step: 'citations',
    tokens: 0,
    cost: 0,
  });

  console.log(`[ArticleGenerator] Formatted ${citations.length} web citations`);
}

/** Step 4: Generate hero image (graceful — failure does NOT block the article). */
async function stepImages(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'images');

  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('slug, title, target_keyword')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  const imagePrompt = `Abstract illustration representing ${post.target_keyword}. Related to academic research and paper discovery.`;

  // generateAndUploadHeroImage returns null on failure (non-throwing)
  const imageUrl = await generateAndUploadHeroImage(imagePrompt, post.slug);

  if (imageUrl) {
    await supabase
      .from('blog_posts')
      .update({ image_url: imageUrl })
      .eq('id', job.blog_post_id);
    console.log(`[ArticleGenerator] Hero image saved for "${post.slug}"`);
  } else {
    console.warn(`[ArticleGenerator] No hero image for "${post.slug}" — continuing without image`);
  }

  await updateJobStatus(supabase, job.id, 'images', { step: 'images' });
}

/** Step 5: Post-processing and finalize. */
async function stepFinalize(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  // Get the post for internal link injection
  const { data: post } = await supabase
    .from('blog_posts')
    .select('content')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  // Strip any hallucinated /blog/ links the LLM may have invented
  const allPosts = await getAllBlogPosts();
  const validSlugs = new Set(allPosts.map((p) => p.slug));
  const cleanedContent = stripBrokenBlogLinks(post.content, validSlugs);

  // Inject real internal links
  const existingPosts = allPosts
    .filter((p) => p.id !== job.blog_post_id)
    .map((p) => ({ slug: p.slug, title: p.title }));

  const { content: linkedContent, injectedLinks } = injectInternalLinks(
    cleanedContent,
    existingPosts,
  );

  // Update post to review status
  await supabase
    .from('blog_posts')
    .update({
      content: linkedContent,
      status: 'review',
      internal_links: injectedLinks,
    })
    .eq('id', job.blog_post_id);

  // Mark job as completed
  await updateJobStatus(supabase, job.id, 'completed', { step: 'finalize' });

  // Update keyword status
  await supabase
    .from('blog_keywords')
    .update({ status: 'generated' })
    .eq('id', job.keyword_id);
}

/** The step map: each status maps to its execution function. */
const STEP_FLOW: Record<string, {
  execute: (supabase: SupabaseClient, job: GenerationJob) => Promise<void>;
}> = {
  pending: { execute: stepOutline },
  outline: { execute: stepWriting },
  writing: { execute: stepCitations },
  citations: { execute: stepImages },
  images: { execute: stepFinalize },
};

/**
 * Process one step of one article generation job.
 * Designed to be called from a cron job every 15 minutes.
 * Returns a summary of what was done.
 */
export async function processOneStep(): Promise<{
  processed: boolean;
  jobId?: string;
  step?: string;
  error?: string;
}> {
  const supabase = getAdminClient();

  const job = await getNextJob(supabase);
  if (!job) {
    return { processed: false };
  }

  const stepHandler = STEP_FLOW[job.status];
  if (!stepHandler) {
    return { processed: false, jobId: job.id, step: job.status, error: 'Unknown step' };
  }

  try {
    await stepHandler.execute(supabase, job);
    return { processed: true, jobId: job.id, step: job.status };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[ArticleGenerator] Step ${job.status} failed for job ${job.id}:`, errorMessage);
    await failJob(supabase, job.id, errorMessage);
    return { processed: true, jobId: job.id, step: job.status, error: errorMessage };
  }
}

/** Create a new generation job for a keyword. */
export async function createGenerationJob(keywordId: string, model?: string): Promise<string> {
  const supabase = getAdminClient();

  const { data, error } = await supabase
    .from('blog_generation_jobs')
    .insert({
      keyword_id: keywordId,
      status: 'pending',
      model: model || null,
      steps_completed: [],
      total_tokens: 0,
      total_cost: 0,
      retry_count: 0,
    })
    .select('id')
    .single();

  if (error) throw new Error(`Failed to create job: ${error.message}`);
  return data.id;
}
