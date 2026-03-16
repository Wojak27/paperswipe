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
  | 'planning'
  | 'researching'
  | 'researched'
  | 'writing'
  | 'citing'
  | 'illustrating'
  | 'completed'
  | 'failed';

const MAX_RESEARCH_LOOPS = 5;

interface StepInfo {
  step: string;
  tokens?: number;
  cost?: number;
  sources?: WebSource[];
  output?: string;
  researchText?: string;
}

interface StepEntry extends StepInfo {
  completedAt: string;
  failed?: boolean;
  error?: string;
}

interface GenerationJob {
  id: string;
  keyword_id: string;
  blog_post_id: string | null;
  status: JobStatus;
  model: string | null;
  steps_completed: StepEntry[];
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
  const { data: inProgress, error: ipError } = await supabase
    .from('blog_generation_jobs')
    .select('*')
    .in('status', ['planning', 'researching', 'researched', 'writing', 'citing', 'illustrating'])
    .order('created_at', { ascending: true })
    .limit(1);

  if (ipError) console.error('[getNextJob] Error querying in-progress jobs:', ipError.message);

  if (inProgress && inProgress.length > 0) {
    console.log(`[getNextJob] Resuming in-progress job ${inProgress[0].id} (status: ${inProgress[0].status})`);
    return inProgress[0] as GenerationJob;
  }

  const { data: pending, error: pError } = await supabase
    .from('blog_generation_jobs')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1);

  if (pError) console.error('[getNextJob] Error querying pending jobs:', pError.message);

  if (pending && pending.length > 0) {
    console.log(`[getNextJob] Found pending job ${pending[0].id}`);
    return pending[0] as GenerationJob;
  }

  console.log('[getNextJob] No jobs found');
  return null;
}

/** Update job status and record step completion. */
async function updateJobStatus(
  supabase: SupabaseClient,
  jobId: string,
  status: JobStatus,
  stepInfo?: StepInfo,
  extras?: Record<string, unknown>,
) {
  const updates: Record<string, unknown> = { status, ...extras };

  if (stepInfo) {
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

  const { error } = await supabase.from('blog_generation_jobs').update(updates).eq('id', jobId);
  if (error) {
    console.error(`[updateJobStatus] Failed to update job ${jobId} to "${status}":`, error.message);
    throw new Error(`Failed to update job status to "${status}": ${error.message}`);
  }
}

/** Fail a job with an error message and increment retry count. */
async function failJob(supabase: SupabaseClient, jobId: string, error: string, failedStep?: string) {
  const { data: current } = await supabase
    .from('blog_generation_jobs')
    .select('retry_count, steps_completed')
    .eq('id', jobId)
    .single();

  const retryCount = (current?.retry_count || 0) + 1;
  const steps = current?.steps_completed || [];

  if (failedStep) {
    steps.push({
      step: failedStep,
      completedAt: new Date().toISOString(),
      failed: true,
      error,
    });
  }

  if (retryCount < 3) {
    await supabase
      .from('blog_generation_jobs')
      .update({ retry_count: retryCount, error_message: error, steps_completed: steps })
      .eq('id', jobId);
  } else {
    await supabase
      .from('blog_generation_jobs')
      .update({ status: 'failed', retry_count: retryCount, error_message: error, steps_completed: steps })
      .eq('id', jobId);
  }
}

// ─── Step Functions ──────────────────────────────────────────────────────────

/** Step 1: Planning — Generate article outline and create draft post. */
async function stepPlanning(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'planning');

  const { data: keyword } = await supabase
    .from('blog_keywords')
    .select('keyword')
    .eq('id', job.keyword_id)
    .single();

  if (!keyword) throw new Error('Keyword not found');

  const allPosts = await getAllBlogPosts();
  const existingSlugs = allPosts.map((p) => ({ slug: p.slug, title: p.title }));

  const llm = getBlogLLM(job.model || undefined);
  const { outline, tokens, cost } = await llm.generateOutline(keyword.keyword, existingSlugs);

  const { data: dbSlugs } = await supabase.from('blog_posts').select('slug');
  const existingDbSlugs = (dbSlugs || []).map((r: { slug: string }) => r.slug);
  const slug = generateSlug(outline.title, existingDbSlugs);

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

  const sectionNames = outline.sections.map((s) => s.heading);
  const output = `Planned "${outline.title}" with ${sectionNames.length} sections: ${sectionNames.join(', ')}. Target: ${outline.targetWordCount} words.`;

  await updateJobStatus(supabase, job.id, 'planning', { step: 'planning', tokens, cost, output }, {
    blog_post_id: post.id,
  });

  await supabase
    .from('blog_posts')
    .update({ content: JSON.stringify(outline) })
    .eq('id', post.id);

  await supabase
    .from('blog_keywords')
    .update({ status: 'generating' })
    .eq('id', job.keyword_id);

  console.log(`[stepPlanning] Outline created for "${keyword.keyword}" — ${sectionNames.length} sections`);
}

/** Build a focused research query for a specific loop iteration. */
function getResearchQuery(keyword: string, sections: string[], loopNum: number): { query: string; focus: string } {
  const year = new Date().getFullYear();

  switch (loopNum) {
    case 1:
      return {
        query: keyword,
        focus: sections.join(', '),
      };
    case 2:
      return {
        query: `${keyword} latest research findings ${year}`,
        focus: sections.slice(0, Math.ceil(sections.length / 2)).join(', '),
      };
    case 3:
      return {
        query: `${keyword} statistics data evidence`,
        focus: sections.slice(Math.ceil(sections.length / 2)).join(', '),
      };
    case 4:
      return {
        query: `${keyword} expert analysis review`,
        focus: sections.join(', '),
      };
    case 5:
      return {
        query: `${keyword} practical applications challenges`,
        focus: sections.join(', '),
      };
    default:
      return { query: keyword, focus: sections.join(', ') };
  }
}

/** Step 2: Researching — One web research loop per call, up to 5 loops. */
async function stepResearch(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  if (job.status !== 'researching') {
    await updateJobStatus(supabase, job.id, 'researching');
  }

  // Re-read job to get latest steps_completed
  const { data: currentJob } = await supabase
    .from('blog_generation_jobs')
    .select('steps_completed, blog_post_id')
    .eq('id', job.id)
    .single();

  const steps: StepEntry[] = currentJob?.steps_completed || [];
  const researchSteps = steps.filter((s) => s.step.startsWith('research_') && !s.failed);
  const loopNum = researchSteps.length + 1;
  const blogPostId = currentJob?.blog_post_id || job.blog_post_id;

  if (loopNum > MAX_RESEARCH_LOOPS) {
    console.log(`[stepResearch] All ${MAX_RESEARCH_LOOPS} research loops done. Moving to writing.`);
    await supabase.from('blog_generation_jobs').update({ status: 'researched' }).eq('id', job.id);
    return;
  }

  if (!blogPostId) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('content, target_keyword')
    .eq('id', blogPostId)
    .single();

  if (!post) throw new Error('Blog post not found');

  const outline: ArticleOutline = JSON.parse(post.content);
  const sections = outline.sections.map((s) => s.heading);
  const { query, focus } = getResearchQuery(post.target_keyword, sections, loopNum);

  // Collect previously found source URLs for dedup
  const prevSources = researchSteps.flatMap((s) => s.sources || []);
  const prevUrls = new Set(prevSources.map((s) => s.url));

  console.log(`[stepResearch] Loop ${loopNum}/${MAX_RESEARCH_LOOPS} — query: "${query}"`);

  const result = await researchTopic(query, focus);

  const newSources = result.sources.filter((s) => !prevUrls.has(s.url));
  const allUniqueCount = new Set([...prevUrls, ...result.sources.map((s) => s.url)]).size;

  const output = [
    `Loop ${loopNum}: Searched "${query}"`,
    `Found ${result.sources.length} sources (${newSources.length} new, ${allUniqueCount} total unique)`,
    newSources.length > 0
      ? `New: ${newSources.slice(0, 3).map((s) => s.title).join('; ')}${newSources.length > 3 ? ` +${newSources.length - 3} more` : ''}`
      : 'No new sources found',
  ].join('. ');

  // Stop early if: max loops reached, no new sources (after at least 2 loops), or API returned nothing
  const shouldStop = loopNum >= MAX_RESEARCH_LOOPS
    || (loopNum >= 2 && newSources.length === 0)
    || (result.sources.length === 0 && !result.research.trim());

  const nextStatus: JobStatus = shouldStop ? 'researched' : 'researching';

  await updateJobStatus(supabase, job.id, nextStatus, {
    step: `research_${loopNum}`,
    tokens: 0,
    cost: 0,
    sources: result.sources,
    output,
    researchText: result.research,
  });

  if (shouldStop) {
    console.log(`[stepResearch] Research complete after ${loopNum} loops — ${allUniqueCount} unique sources.`);
  } else {
    console.log(`[stepResearch] Loop ${loopNum} done — ${newSources.length} new sources. Continuing.`);
  }
}

/** Step 3: Writing — Draft the full article using accumulated research. */
async function stepWriteArticle(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'writing');

  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('content, target_keyword')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  const outline: ArticleOutline = JSON.parse(post.content);
  const allPosts = await getAllBlogPosts();
  const existingSlugs = allPosts.map((p) => ({ slug: p.slug, title: p.title }));

  // Gather all research from all loops
  const { data: jobData } = await supabase
    .from('blog_generation_jobs')
    .select('steps_completed')
    .eq('id', job.id)
    .single();

  const steps: StepEntry[] = jobData?.steps_completed || [];
  const researchSteps = steps.filter((s) => s.step.startsWith('research_') && !s.failed);

  // Deduplicate sources across all loops
  const seenUrls = new Set<string>();
  const allSources: WebSource[] = [];
  for (const rs of researchSteps) {
    for (const src of rs.sources || []) {
      if (!seenUrls.has(src.url)) {
        seenUrls.add(src.url);
        allSources.push(src);
      }
    }
  }

  // Combine research texts from all loops
  const researchText = researchSteps
    .map((s) => s.researchText || '')
    .filter(Boolean)
    .join('\n\n---\n\n');

  const research = { research: researchText, sources: allSources };

  console.log(`[stepWriteArticle] Writing article with ${allSources.length} sources from ${researchSteps.length} research loops`);

  const llm = getBlogLLM(job.model || undefined);
  const { content, tokens, cost } = await llm.generateArticle(
    post.target_keyword,
    outline,
    existingSlugs,
    research,
  );

  const readTime = estimateReadTime(content);
  const wordCount = content.split(/\s+/).length;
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

  const output = `Drafted ${wordCount.toLocaleString()}-word article. Read time: ${readTime} min. Used ${allSources.length} sources from ${researchSteps.length} research loops.`;

  await updateJobStatus(supabase, job.id, 'writing', {
    step: 'writing',
    tokens,
    cost,
    sources: allSources,
    output,
  });

  console.log(`[stepWriteArticle] Article written — ${wordCount} words, ${readTime} min read`);
}

/** Step 4: Citing — Format web citations and add References section. */
async function stepCiting(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'citing');

  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('content')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  // Gather all sources from all steps
  const { data: jobData } = await supabase
    .from('blog_generation_jobs')
    .select('steps_completed')
    .eq('id', job.id)
    .single();

  const steps: StepEntry[] = jobData?.steps_completed || [];
  const seenUrls = new Set<string>();
  const allSources: WebSource[] = [];
  for (const s of steps) {
    for (const src of s.sources || []) {
      if (!seenUrls.has(src.url)) {
        seenUrls.add(src.url);
        allSources.push(src);
      }
    }
  }

  const { citations, contentWithCitations } = formatWebCitations(post.content, allSources);

  await supabase
    .from('blog_posts')
    .update({ content: contentWithCitations })
    .eq('id', job.blog_post_id);

  const output = `Formatted ${citations.length} web citations from ${allSources.length} available sources.${citations.length > 0 ? ' Added References section.' : ''}`;

  await updateJobStatus(supabase, job.id, 'citing', {
    step: 'citing',
    tokens: 0,
    cost: 0,
    output,
  });

  console.log(`[stepCiting] Formatted ${citations.length} web citations`);
}

/** Step 5: Illustrating — Generate hero image. */
async function stepIllustrating(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  await updateJobStatus(supabase, job.id, 'illustrating');

  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('slug, title, target_keyword')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  const imagePrompt = `Abstract illustration representing ${post.target_keyword}. Related to academic research and paper discovery.`;

  const imageUrl = await generateAndUploadHeroImage(imagePrompt, post.slug);

  let output: string;
  if (imageUrl) {
    await supabase
      .from('blog_posts')
      .update({ image_url: imageUrl })
      .eq('id', job.blog_post_id);
    output = `Generated hero image for "${post.slug}".`;
    console.log(`[stepIllustrating] Hero image saved for "${post.slug}"`);
  } else {
    output = `No hero image generated — continuing without image.`;
    console.warn(`[stepIllustrating] No hero image for "${post.slug}"`);
  }

  await updateJobStatus(supabase, job.id, 'illustrating', { step: 'illustrating', output });
}

/** Step 6: Finalizing — Internal links, cleanup, mark for review. */
async function stepFinalizing(supabase: SupabaseClient, job: GenerationJob): Promise<void> {
  if (!job.blog_post_id) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('content')
    .eq('id', job.blog_post_id)
    .single();

  if (!post) throw new Error('Blog post not found');

  const allPosts = await getAllBlogPosts();
  const validSlugs = new Set(allPosts.map((p) => p.slug));
  const cleanedContent = stripBrokenBlogLinks(post.content, validSlugs);

  const existingPosts = allPosts
    .filter((p) => p.id !== job.blog_post_id)
    .map((p) => ({ slug: p.slug, title: p.title }));

  const { content: linkedContent, injectedLinks } = injectInternalLinks(
    cleanedContent,
    existingPosts,
  );

  await supabase
    .from('blog_posts')
    .update({
      content: linkedContent,
      status: 'review',
      internal_links: injectedLinks,
    })
    .eq('id', job.blog_post_id);

  const output = `Injected ${injectedLinks.length} internal links. Article ready for review.`;

  await updateJobStatus(supabase, job.id, 'completed', { step: 'finalizing', output });

  await supabase
    .from('blog_keywords')
    .update({ status: 'generated' })
    .eq('id', job.keyword_id);

  console.log(`[stepFinalizing] Done — ${injectedLinks.length} internal links.`);
}

// ─── Step Flow ──────────────────────────────────────────────────────────────

const STEP_FLOW: Record<string, {
  execute: (supabase: SupabaseClient, job: GenerationJob) => Promise<void>;
}> = {
  pending:       { execute: stepPlanning },
  planning:      { execute: stepResearch },
  researching:   { execute: stepResearch },
  researched:    { execute: stepWriteArticle },
  writing:       { execute: stepCiting },
  citing:        { execute: stepIllustrating },
  illustrating:  { execute: stepFinalizing },
};

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Process one step of one article generation job.
 * Each research loop counts as one step.
 * Returns a summary of what was done.
 */
export async function processOneStep(): Promise<{
  processed: boolean;
  jobId?: string;
  step?: string;
  error?: string;
}> {
  const supabase = getAdminClient();

  console.log('[ArticleGenerator] Looking for next job...');
  const job = await getNextJob(supabase);
  if (!job) {
    console.log('[ArticleGenerator] No pending or in-progress jobs found');
    return { processed: false };
  }

  console.log(`[ArticleGenerator] Found job ${job.id} (keyword: ${job.keyword_id}) at step "${job.status}"`);

  const stepHandler = STEP_FLOW[job.status];
  if (!stepHandler) {
    console.warn(`[ArticleGenerator] Unknown step "${job.status}" for job ${job.id}`);
    return { processed: false, jobId: job.id, step: job.status, error: 'Unknown step' };
  }

  const prevStatus = job.status;
  try {
    console.log(`[ArticleGenerator] Executing step "${prevStatus}" for job ${job.id}...`);
    await stepHandler.execute(supabase, job);

    // Re-read job to get the new status after the step executed
    const { data: updated } = await supabase
      .from('blog_generation_jobs')
      .select('status')
      .eq('id', job.id)
      .single();
    const newStatus = updated?.status || prevStatus;
    console.log(`[ArticleGenerator] Step "${prevStatus}" → "${newStatus}" for job ${job.id}`);
    return { processed: true, jobId: job.id, step: newStatus };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[ArticleGenerator] Step "${prevStatus}" failed for job ${job.id}:`, errorMessage);
    await failJob(supabase, job.id, errorMessage, prevStatus);
    return { processed: true, jobId: job.id, step: prevStatus, error: errorMessage };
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
