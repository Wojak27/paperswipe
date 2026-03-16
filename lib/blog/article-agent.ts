/**
 * LangGraph-based article generation agent.
 *
 * Graph:
 *   START → plan → research → shouldContinueResearch?
 *     → yes → research (loop, up to 5)
 *     → no  → write → findImages → cite → illustrate → finalize → END
 *
 * Runs the full pipeline in a single invocation (~2-3 min).
 * Updates the DB after each node so the admin UI can poll progress.
 */

import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getBlogLLM, ArticleOutline } from './content-llm';
import { researchTopic } from './web-research';
import type { WebSource } from './web-research';
import { formatWebCitations } from './citations';
import { generateAndUploadHeroImage, generateSectionImages } from './image-generator';
import type { SectionImage } from './image-generator';
import { injectInternalLinks, stripBrokenBlogLinks } from './internal-links';
import { generateSlug, estimateReadTime, generateMetaDescription } from './seo-utils';
import { getAllBlogPosts } from './unified-posts';

// ─── Types ──────────────────────────────────────────────────────────────────

export type JobStatus =
  | 'pending'
  | 'planning'
  | 'researching'
  | 'researched'
  | 'writing'
  | 'finding_images'
  | 'citing'
  | 'illustrating'
  | 'completed'
  | 'failed';

interface StepEntry {
  step: string;
  completedAt: string;
  tokens?: number;
  cost?: number;
  sources?: WebSource[];
  output?: string;
  researchText?: string;
  failed?: boolean;
  error?: string;
}

const MAX_RESEARCH_LOOPS = 5;

// ─── State ──────────────────────────────────────────────────────────────────

const ArticleAgentState = Annotation.Root({
  // Job context (set once at start)
  jobId: Annotation<string>({
    reducer: (_, r) => r,
    default: () => '',
  }),
  keywordId: Annotation<string>({
    reducer: (_, r) => r,
    default: () => '',
  }),
  keyword: Annotation<string>({
    reducer: (_, r) => r,
    default: () => '',
  }),
  model: Annotation<string>({
    reducer: (_, r) => r,
    default: () => '',
  }),
  blogPostId: Annotation<string>({
    reducer: (_, r) => r,
    default: () => '',
  }),

  // Planning
  outline: Annotation<ArticleOutline | null>({
    reducer: (_, r) => r,
    default: () => null,
  }),

  // Research (accumulated across loops)
  researchLoop: Annotation<number>({
    reducer: (_, r) => r,
    default: () => 0,
  }),
  researchTexts: Annotation<string[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  allSources: Annotation<WebSource[]>({
    reducer: (left, right) => {
      const seen = new Set(left.map((s) => s.url));
      const newOnes = right.filter((s) => !seen.has(s.url));
      return [...left, ...newOnes];
    },
    default: () => [],
  }),
  newSourcesThisLoop: Annotation<number>({
    reducer: (_, r) => r,
    default: () => 0,
  }),
  researchDone: Annotation<boolean>({
    reducer: (_, r) => r,
    default: () => false,
  }),

  // Article images (AI-generated)
  articleImages: Annotation<SectionImage[]>({
    reducer: (_, r) => r,
    default: () => [],
  }),

  // Accumulated step log
  stepsCompleted: Annotation<StepEntry[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  totalTokens: Annotation<number>({
    reducer: (_, r) => r,
    default: () => 0,
  }),
  totalCost: Annotation<number>({
    reducer: (_, r) => r,
    default: () => 0,
  }),
});

type AgentState = typeof ArticleAgentState.State;

// ─── DB Helpers ─────────────────────────────────────────────────────────────

function getAdminClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

async function updateJobInDB(
  supabase: SupabaseClient,
  jobId: string,
  status: JobStatus,
  steps: StepEntry[],
  totalTokens: number,
  totalCost: number,
  extras?: Record<string, unknown>,
) {
  const { error } = await supabase
    .from('blog_generation_jobs')
    .update({
      status,
      steps_completed: steps,
      total_tokens: totalTokens,
      total_cost: totalCost,
      ...extras,
    })
    .eq('id', jobId);

  if (error) {
    console.error(`[ArticleAgent] DB update failed for job ${jobId}:`, error.message);
    throw new Error(`DB update failed: ${error.message}`);
  }
}

// ─── Research Query Strategy ────────────────────────────────────────────────

interface ReflectionResult {
  query: string;
  focus: string;
  reasoning: string;
  gaps: string[];
}

/**
 * First loop: broad keyword search.
 * Subsequent loops: LLM reflects on accumulated research, identifies gaps,
 * and generates a targeted follow-up query.
 */
async function getResearchQuery(
  keyword: string,
  sections: string[],
  loopNum: number,
  accumulatedResearch: string[],
  existingSources: WebSource[],
  model?: string,
): Promise<ReflectionResult> {
  // First loop is always a broad search
  if (loopNum === 1) {
    return {
      query: keyword,
      focus: sections.join(', '),
      reasoning: 'Initial broad research on the topic.',
      gaps: sections,
    };
  }

  // Use Gemini to reflect on what we have and what's missing
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Fallback to simple query if no API key
    return { query: `${keyword} latest research ${new Date().getFullYear()}`, focus: sections.join(', '), reasoning: 'No API key for reflection.', gaps: [] };
  }

  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });

    const researchSummary = accumulatedResearch
      .map((t, i) => `--- Research Loop ${i + 1} ---\n${t.slice(0, 1500)}`)
      .join('\n\n');

    const sourceList = existingSources.slice(0, 20).map((s) => `- ${s.title}`).join('\n');

    const prompt = `You are a research strategist planning the next web search for a blog article about "${keyword}".

The article will cover these sections:
${sections.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Here is what we've found so far (${loopNum - 1} search${loopNum > 2 ? 'es' : ''}, ${existingSources.length} sources):

${researchSummary}

Sources found:
${sourceList}

Reflect on the research gathered so far:
1. Which sections have strong evidence and data?
2. Which sections are still lacking concrete facts, statistics, or expert perspectives?
3. What specific angles, subtopics, or questions haven't been explored yet?

Based on your analysis, generate the SINGLE BEST follow-up search query that would fill the biggest gap.

Respond in JSON only (no markdown):
{
  "reasoning": "Brief explanation of what's covered well and what's missing",
  "gaps": ["list of specific topics or sections that need more research"],
  "query": "the search query to run next",
  "focus": "which section(s) this query targets"
}`;

    const response = await ai.models.generateContent({
      model: model || 'gemini-2.5-flash-preview-05-20',
      contents: prompt,
    });

    const text = (response.text || '').replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();
    const parsed = JSON.parse(text) as ReflectionResult;

    console.log(`[ArticleAgent:reflect] Loop ${loopNum} reasoning: ${parsed.reasoning.slice(0, 120)}`);
    console.log(`[ArticleAgent:reflect] Gaps: ${parsed.gaps.join(', ')}`);
    console.log(`[ArticleAgent:reflect] Next query: "${parsed.query}"`);

    return parsed;
  } catch (err) {
    console.warn('[ArticleAgent:reflect] Reflection failed, using fallback:', err);
    const year = new Date().getFullYear();
    return {
      query: `${keyword} ${sections[loopNum % sections.length]} research ${year}`,
      focus: sections[loopNum % sections.length],
      reasoning: 'Reflection failed — using section-based fallback.',
      gaps: [],
    };
  }
}

// ─── Nodes ──────────────────────────────────────────────────────────────────

/** Plan: generate outline, create draft blog post. */
async function planNode(state: AgentState): Promise<Partial<AgentState>> {
  const supabase = getAdminClient();
  const steps = [...state.stepsCompleted];
  let tokens = state.totalTokens;
  let cost = state.totalCost;

  // Mark as planning in DB
  await updateJobInDB(supabase, state.jobId, 'planning', steps, tokens, cost);

  const allPosts = await getAllBlogPosts();
  const existingSlugs = allPosts.map((p) => ({ slug: p.slug, title: p.title }));

  const llm = getBlogLLM(state.model || undefined);
  const result = await llm.generateOutline(state.keyword, existingSlugs);

  const { data: dbSlugs } = await supabase.from('blog_posts').select('slug');
  const existingDbSlugs = (dbSlugs || []).map((r: { slug: string }) => r.slug);
  const slug = generateSlug(result.outline.title, existingDbSlugs);

  const { data: post, error: postError } = await supabase
    .from('blog_posts')
    .insert({
      slug,
      title: result.outline.title,
      subtitle: result.outline.angle,
      author: 'PaperSwipe Team',
      status: 'draft',
      tags: ['research', 'academic'],
      excerpt: '',
      content: JSON.stringify(result.outline),
      group_id: 'automated',
      target_keyword: state.keyword,
      keyword_id: state.keywordId,
      llm_model: llm.getModel(),
      meta_title: result.outline.title,
      meta_description: '',
      generation_tokens: result.tokens,
      llm_cost: result.cost,
    })
    .select('id')
    .single();

  if (postError) throw new Error(`Failed to create post: ${postError.message}`);

  await supabase
    .from('blog_keywords')
    .update({ status: 'generating' })
    .eq('id', state.keywordId);

  const sectionNames = result.outline.sections.map((s) => s.heading);
  const output = `Planned "${result.outline.title}" with ${sectionNames.length} sections: ${sectionNames.join(', ')}. Target: ${result.outline.targetWordCount} words.`;

  tokens += result.tokens;
  cost += result.cost;

  const stepEntry: StepEntry = {
    step: 'planning',
    completedAt: new Date().toISOString(),
    tokens: result.tokens,
    cost: result.cost,
    output,
  };
  steps.push(stepEntry);

  await updateJobInDB(supabase, state.jobId, 'planning', steps, tokens, cost, {
    blog_post_id: post.id,
  });

  console.log(`[ArticleAgent:plan] Outline created — ${sectionNames.length} sections`);

  return {
    outline: result.outline,
    blogPostId: post.id,
    stepsCompleted: [stepEntry],
    totalTokens: tokens,
    totalCost: cost,
  };
}

/** Research: one loop of web research. Called up to MAX_RESEARCH_LOOPS times. */
async function researchNode(state: AgentState): Promise<Partial<AgentState>> {
  const supabase = getAdminClient();
  const loopNum = state.researchLoop + 1;

  // Mark as researching in DB
  const currentSteps = [...state.stepsCompleted];
  await updateJobInDB(supabase, state.jobId, 'researching', currentSteps, state.totalTokens, state.totalCost);

  if (!state.outline) throw new Error('No outline available for research');

  const sections = state.outline.sections.map((s) => s.heading);
  const reflection = await getResearchQuery(state.keyword, sections, loopNum, state.researchTexts, state.allSources, state.model);
  const { query, focus } = reflection;

  console.log(`[ArticleAgent:research] Loop ${loopNum}/${MAX_RESEARCH_LOOPS} — query: "${query}"`);

  const result = await researchTopic(query, focus);

  const prevUrls = new Set(state.allSources.map((s) => s.url));
  const newSources = result.sources.filter((s) => !prevUrls.has(s.url));
  const allUniqueCount = new Set([...prevUrls, ...result.sources.map((s) => s.url)]).size;

  const outputParts = [
    `Loop ${loopNum}: Searched "${query}"`,
    loopNum > 1 ? `Reasoning: ${reflection.reasoning}` : null,
    reflection.gaps.length > 0 ? `Gaps: ${reflection.gaps.join(', ')}` : null,
    `Found ${result.sources.length} sources (${newSources.length} new, ${allUniqueCount} total unique)`,
    newSources.length > 0
      ? `New: ${newSources.slice(0, 3).map((s) => s.title).join('; ')}${newSources.length > 3 ? ` +${newSources.length - 3} more` : ''}`
      : 'No new sources found',
  ].filter(Boolean);
  const output = outputParts.join('. ');

  // Decide whether to stop
  const shouldStop =
    loopNum >= MAX_RESEARCH_LOOPS ||
    (loopNum >= 2 && newSources.length === 0) ||
    (loopNum >= 2 && reflection.gaps.length === 0) ||
    (result.sources.length === 0 && !result.research.trim());

  const stepEntry: StepEntry = {
    step: `research_${loopNum}`,
    completedAt: new Date().toISOString(),
    tokens: 0,
    cost: 0,
    sources: result.sources,
    output,
    researchText: result.research,
  };

  const updatedSteps = [...currentSteps, stepEntry];
  const nextDbStatus: JobStatus = shouldStop ? 'researched' : 'researching';
  await updateJobInDB(supabase, state.jobId, nextDbStatus, updatedSteps, state.totalTokens, state.totalCost);

  if (shouldStop) {
    console.log(`[ArticleAgent:research] Done after ${loopNum} loops — ${allUniqueCount} unique sources`);
  } else {
    console.log(`[ArticleAgent:research] Loop ${loopNum} done — ${newSources.length} new sources, continuing`);
  }

  return {
    researchLoop: loopNum,
    researchTexts: [result.research],
    allSources: result.sources, // reducer deduplicates
    newSourcesThisLoop: newSources.length,
    researchDone: shouldStop,
    stepsCompleted: [stepEntry],
  };
}

/** Write: draft the full article using accumulated research. */
async function writeNode(state: AgentState): Promise<Partial<AgentState>> {
  const supabase = getAdminClient();

  await updateJobInDB(supabase, state.jobId, 'writing', [...state.stepsCompleted], state.totalTokens, state.totalCost);

  if (!state.blogPostId) throw new Error('No blog post associated with job');
  if (!state.outline) throw new Error('No outline available');

  const allPosts = await getAllBlogPosts();
  const existingSlugs = allPosts.map((p) => ({ slug: p.slug, title: p.title }));

  // Combine all research texts
  const researchText = state.researchTexts.filter(Boolean).join('\n\n---\n\n');
  const research = { research: researchText, sources: state.allSources };

  console.log(`[ArticleAgent:write] Writing article with ${state.allSources.length} sources from ${state.researchLoop} research loops`);

  const llm = getBlogLLM(state.model || undefined);
  const { content, tokens, cost } = await llm.generateArticle(
    state.keyword,
    state.outline,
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
    .eq('id', state.blogPostId);

  const output = `Drafted ${wordCount.toLocaleString()}-word article. Read time: ${readTime}. Used ${state.allSources.length} sources from ${state.researchLoop} research loops.`;

  const newTokens = state.totalTokens + tokens;
  const newCost = state.totalCost + cost;

  const stepEntry: StepEntry = {
    step: 'writing',
    completedAt: new Date().toISOString(),
    tokens,
    cost,
    sources: state.allSources,
    output,
  };

  const updatedSteps = [...state.stepsCompleted, stepEntry];
  await updateJobInDB(supabase, state.jobId, 'writing', updatedSteps, newTokens, newCost);

  console.log(`[ArticleAgent:write] Article written — ${wordCount} words, ${readTime}`);

  return {
    stepsCompleted: [stepEntry],
    totalTokens: newTokens,
    totalCost: newCost,
  };
}

/** Find Images: generate AI images for article sections and inject into content. */
async function findImagesNode(state: AgentState): Promise<Partial<AgentState>> {
  const supabase = getAdminClient();

  await updateJobInDB(supabase, state.jobId, 'finding_images', [...state.stepsCompleted], state.totalTokens, state.totalCost);

  if (!state.blogPostId) throw new Error('No blog post associated with job');
  if (!state.outline) throw new Error('No outline available');

  const { data: postData } = await supabase
    .from('blog_posts')
    .select('slug')
    .eq('id', state.blogPostId)
    .single();

  if (!postData) throw new Error('Blog post not found');

  const images = await generateSectionImages(
    postData.slug,
    state.keyword,
    state.outline.sections,
  );

  let output: string;

  if (images.length > 0) {
    const { data: post } = await supabase
      .from('blog_posts')
      .select('content')
      .eq('id', state.blogPostId)
      .single();

    if (post) {
      let content = post.content;

      // Insert each image after its matching section heading
      // Process in reverse to preserve string positions
      const insertions: { pos: number; block: string }[] = [];

      for (const img of images) {
        // Find the heading in the content
        const headingPattern = new RegExp(`^## ${img.section.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'gm');
        const match = headingPattern.exec(content);
        if (!match) continue;

        // Insert after the first paragraph following the heading
        const afterHeading = match.index + match[0].length;
        const nextParaEnd = content.indexOf('\n\n', afterHeading + 1);
        const pos = nextParaEnd !== -1 ? nextParaEnd : afterHeading;
        const block = `\n\n![${img.caption}](${img.url})\n*${img.caption}*\n`;
        insertions.push({ pos, block });
      }

      insertions.sort((a, b) => b.pos - a.pos);
      for (const ins of insertions) {
        content = content.slice(0, ins.pos) + ins.block + content.slice(ins.pos);
      }

      await supabase
        .from('blog_posts')
        .update({ content })
        .eq('id', state.blogPostId);
    }

    output = `Generated ${images.length} section images: ${images.map((img) => img.section).join(', ')}`;
  } else {
    output = 'No section images generated — continuing without inline images.';
  }

  console.log(`[ArticleAgent:findImages] ${images.length} images generated for "${state.keyword}"`);

  const stepEntry: StepEntry = {
    step: 'finding_images',
    completedAt: new Date().toISOString(),
    output,
  };

  const updatedSteps = [...state.stepsCompleted, stepEntry];
  await updateJobInDB(supabase, state.jobId, 'finding_images', updatedSteps, state.totalTokens, state.totalCost);

  return {
    articleImages: images,
    stepsCompleted: [stepEntry],
  };
}

/** Cite: format web citations and add References section. */
async function citeNode(state: AgentState): Promise<Partial<AgentState>> {
  const supabase = getAdminClient();

  await updateJobInDB(supabase, state.jobId, 'citing', [...state.stepsCompleted], state.totalTokens, state.totalCost);

  if (!state.blogPostId) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('content')
    .eq('id', state.blogPostId)
    .single();

  if (!post) throw new Error('Blog post not found');

  const { citations, contentWithCitations } = formatWebCitations(post.content, state.allSources);

  await supabase
    .from('blog_posts')
    .update({ content: contentWithCitations })
    .eq('id', state.blogPostId);

  const output = `Formatted ${citations.length} web citations from ${state.allSources.length} available sources.${citations.length > 0 ? ' Added References section.' : ''}`;

  const stepEntry: StepEntry = {
    step: 'citing',
    completedAt: new Date().toISOString(),
    tokens: 0,
    cost: 0,
    output,
  };

  const updatedSteps = [...state.stepsCompleted, stepEntry];
  await updateJobInDB(supabase, state.jobId, 'citing', updatedSteps, state.totalTokens, state.totalCost);

  console.log(`[ArticleAgent:cite] Formatted ${citations.length} web citations`);

  return { stepsCompleted: [stepEntry] };
}

/** Illustrate: generate hero image. */
async function illustrateNode(state: AgentState): Promise<Partial<AgentState>> {
  const supabase = getAdminClient();

  await updateJobInDB(supabase, state.jobId, 'illustrating', [...state.stepsCompleted], state.totalTokens, state.totalCost);

  if (!state.blogPostId) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('slug, title, target_keyword')
    .eq('id', state.blogPostId)
    .single();

  if (!post) throw new Error('Blog post not found');

  const imagePrompt = `Abstract illustration representing ${post.target_keyword}. Related to academic research and paper discovery.`;
  const imageUrl = await generateAndUploadHeroImage(imagePrompt, post.slug);

  let output: string;
  if (imageUrl) {
    await supabase
      .from('blog_posts')
      .update({ image_url: imageUrl })
      .eq('id', state.blogPostId);
    output = `Generated hero image for "${post.slug}".`;
    console.log(`[ArticleAgent:illustrate] Hero image saved for "${post.slug}"`);
  } else {
    output = `No hero image generated — continuing without image.`;
    console.warn(`[ArticleAgent:illustrate] No hero image for "${post.slug}"`);
  }

  const stepEntry: StepEntry = {
    step: 'illustrating',
    completedAt: new Date().toISOString(),
    output,
  };

  const updatedSteps = [...state.stepsCompleted, stepEntry];
  await updateJobInDB(supabase, state.jobId, 'illustrating', updatedSteps, state.totalTokens, state.totalCost);

  return { stepsCompleted: [stepEntry] };
}

/** Finalize: internal links, cleanup, mark for review. */
async function finalizeNode(state: AgentState): Promise<Partial<AgentState>> {
  const supabase = getAdminClient();

  if (!state.blogPostId) throw new Error('No blog post associated with job');

  const { data: post } = await supabase
    .from('blog_posts')
    .select('content')
    .eq('id', state.blogPostId)
    .single();

  if (!post) throw new Error('Blog post not found');

  const allPosts = await getAllBlogPosts();
  const validSlugs = new Set(allPosts.map((p) => p.slug));
  const cleanedContent = stripBrokenBlogLinks(post.content, validSlugs);

  const existingPosts = allPosts
    .filter((p) => p.id !== state.blogPostId)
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
    .eq('id', state.blogPostId);

  const output = `Injected ${injectedLinks.length} internal links. Article ready for review.`;

  const stepEntry: StepEntry = {
    step: 'finalizing',
    completedAt: new Date().toISOString(),
    output,
  };

  const updatedSteps = [...state.stepsCompleted, stepEntry];
  await updateJobInDB(supabase, state.jobId, 'completed', updatedSteps, state.totalTokens, state.totalCost);

  await supabase
    .from('blog_keywords')
    .update({ status: 'generated' })
    .eq('id', state.keywordId);

  console.log(`[ArticleAgent:finalize] Done — ${injectedLinks.length} internal links`);

  return { stepsCompleted: [stepEntry] };
}

// ─── Routing ────────────────────────────────────────────────────────────────

function shouldContinueResearch(state: AgentState): string {
  if (state.researchDone) return 'write';
  return 'research';
}

// ─── Graph ──────────────────────────────────────────────────────────────────

function buildArticleGraph() {
  return new StateGraph(ArticleAgentState)
    .addNode('plan', planNode)
    .addNode('research', researchNode)
    .addNode('write', writeNode)
    .addNode('findImages', findImagesNode)
    .addNode('cite', citeNode)
    .addNode('illustrate', illustrateNode)
    .addNode('finalize', finalizeNode)
    .addEdge(START, 'plan')
    .addEdge('plan', 'research')
    .addConditionalEdges('research', shouldContinueResearch, {
      research: 'research',
      write: 'write',
    })
    .addEdge('write', 'findImages')
    .addEdge('findImages', 'cite')
    .addEdge('cite', 'illustrate')
    .addEdge('illustrate', 'finalize')
    .addEdge('finalize', END)
    .compile();
}

// ─── Public API ─────────────────────────────────────────────────────────────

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

/**
 * Run the full article generation pipeline for a single job.
 * The LangGraph agent handles planning, iterative research, writing,
 * citations, illustration, and finalization in one invocation.
 */
export async function runArticlePipeline(jobId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = getAdminClient();

  // Load job
  const { data: job, error: jobError } = await supabase
    .from('blog_generation_jobs')
    .select('*')
    .eq('id', jobId)
    .single();

  if (jobError || !job) {
    return { success: false, error: `Job not found: ${jobError?.message || 'unknown'}` };
  }

  if (job.status === 'completed' || job.status === 'failed') {
    return { success: false, error: `Job already ${job.status}` };
  }

  // Load keyword
  const { data: keyword } = await supabase
    .from('blog_keywords')
    .select('keyword')
    .eq('id', job.keyword_id)
    .single();

  if (!keyword) {
    return { success: false, error: 'Keyword not found' };
  }

  console.log(`[ArticleAgent] Starting pipeline for job ${jobId} — keyword: "${keyword.keyword}"`);

  try {
    const graph = buildArticleGraph();

    await graph.invoke({
      jobId,
      keywordId: job.keyword_id,
      keyword: keyword.keyword,
      model: job.model || '',
      blogPostId: job.blog_post_id || '',
      outline: null,
      researchLoop: 0,
      researchTexts: [],
      allSources: [],
      newSourcesThisLoop: 0,
      researchDone: false,
      stepsCompleted: job.steps_completed || [],
      totalTokens: job.total_tokens || 0,
      totalCost: job.total_cost || 0,
    });

    console.log(`[ArticleAgent] Pipeline completed for job ${jobId}`);
    return { success: true };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[ArticleAgent] Pipeline failed for job ${jobId}:`, errorMessage);

    // Mark job as failed
    const retryCount = (job.retry_count || 0) + 1;
    await supabase
      .from('blog_generation_jobs')
      .update({
        status: retryCount >= 3 ? 'failed' : job.status,
        error_message: errorMessage,
        retry_count: retryCount,
      })
      .eq('id', jobId);

    return { success: false, error: errorMessage };
  }
}

/**
 * Find the next pending job and run it.
 * Used by the cron job and the admin "generate" button.
 */
export async function runNextJob(): Promise<{
  processed: boolean;
  jobId?: string;
  error?: string;
}> {
  const supabase = getAdminClient();

  // Find next pending job (don't pick up in-progress ones — they're being handled)
  const { data: pending } = await supabase
    .from('blog_generation_jobs')
    .select('id')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1);

  if (!pending || pending.length === 0) {
    return { processed: false };
  }

  const jobId = pending[0].id;
  const result = await runArticlePipeline(jobId);

  return {
    processed: true,
    jobId,
    error: result.error,
  };
}
