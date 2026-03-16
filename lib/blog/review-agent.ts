/**
 * LangGraph-based review agent for the blog editor.
 *
 * Graph:  START → analyze → (search | suggest | respond) → ...
 *
 * The analyze node classifies the request and decides which path:
 *   - needs_search + needs_edits → search → suggest → respond → END
 *   - needs_search only          → search → respond → END
 *   - needs_edits only           → suggest → respond → END
 *   - needs_clarification        → respond → END  (asks user a question)
 *   - neither                    → respond → END
 *
 * The search node does iterative research (up to 5 rounds):
 *   search → evaluate → refine queries → search again → ...
 */

import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { GoogleGenAI } from '@google/genai';
import {
  BaseMessage,
  HumanMessage,
  AIMessage,
  SystemMessage,
} from '@langchain/core/messages';

// ─── Types ───────────────────────────────────────────────────────────────────

export type AgentStatus =
  | 'thinking'
  | 'analyzing'
  | 'searching_articles'
  | 'suggesting'
  | 'responding'
  | 'done';

export interface EditSuggestion {
  original: string;
  replacement: string;
  reason: string;
}

export interface Reference {
  marker: string;
  title: string;
  url: string;
}

export interface MetadataUpdate {
  field: 'title' | 'excerpt' | 'tags' | 'slug';
  value: string | string[];
  reason: string;
}

// ─── State ───────────────────────────────────────────────────────────────────

const ReviewState = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  articleContent: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  targetKeyword: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  edits: Annotation<EditSuggestion[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  agentStatus: Annotation<AgentStatus>({
    reducer: (_, right) => right,
    default: () => 'thinking' as AgentStatus,
  }),
  needsEdits: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => false,
  }),
  needsSearch: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => false,
  }),
  needsClarification: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => false,
  }),
  clarificationQuestion: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  analysisSummary: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  searchQueries: Annotation<string[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  webResearch: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  webSources: Annotation<{ title: string; url: string }[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  searchLog: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  existingReferences: Annotation<Reference[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  newReferences: Annotation<Reference[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  metadataUpdates: Annotation<MetadataUpdate[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  articleTitle: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  articleExcerpt: Annotation<string>({
    reducer: (_, right) => right,
    default: () => '',
  }),
  articleTags: Annotation<string[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
});

type ReviewStateType = typeof ReviewState.State;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeLLM(model: string, apiKey: string) {
  return new ChatGoogleGenerativeAI({
    model,
    apiKey,
    temperature: 0.3,
    maxOutputTokens: 8192,
  });
}

function getLastUserText(messages: BaseMessage[]): string {
  const lastUserMsg = [...messages]
    .reverse()
    .find((m) => m.getType() === 'human');
  return typeof lastUserMsg?.content === 'string' ? lastUserMsg.content : '';
}

// ─── Nodes ───────────────────────────────────────────────────────────────────

/**
 * Analyze: understand the user's request, classify intent, and decide the path.
 * Can produce "edit", "question", or "clarify" intent.
 */
function createAnalyzeNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    const userText = getLastUserText(state.messages);

    const refsContext = state.existingReferences.length > 0
      ? `\n\nExisting references:\n${state.existingReferences.map((r) => `${r.marker} ${r.title} — ${r.url}`).join('\n')}`
      : '\n\nNo existing references.';

    const metaContext = `\nArticle title: "${state.articleTitle}"${state.articleExcerpt ? `\nExcerpt: "${state.articleExcerpt}"` : ''}${state.articleTags.length > 0 ? `\nTags: ${state.articleTags.join(', ')}` : ''}`;

    const analyzePrompt = `You are an expert editorial assistant analyzing a user's request about a blog article.

Target keyword: "${state.targetKeyword}"${metaContext}

Article excerpt (first 3000 chars):
---
${state.articleContent.slice(0, 3000)}
---
${refsContext}

The user said: "${userText}"

Analyze this request and respond with ONLY a JSON object (no markdown fences):
{
  "intent": "edit" or "question" or "clarify",
  "needs_search": true or false,
  "needs_metadata_change": true or false,
  "summary": "1-2 sentence summary of what the user wants",
  "search_queries": ["query1", "query2"],
  "clarification_question": "question to ask the user"
}

Rules:
- "intent": "edit" if the user wants changes to the article content, title, excerpt, tags, or references. "question" if asking for information or feedback. "clarify" if the request is too vague or ambiguous to act on (e.g. "improve this", "make it better", "fix it" without specifying what).
- "needs_search": true if the request involves finding references, adding links, fact-checking, adding statistics, or anything requiring external information. false for pure grammar/style/formatting or questions about the article itself.
- "needs_metadata_change": true if the user wants to change the title, excerpt, tags, or slug. false otherwise.
- "clarification_question": only when intent is "clarify" — ask a specific question to understand what the user wants. Be direct and offer 2-3 concrete options.
- "search_queries": 2-4 targeted queries. Only include if needs_search is true, otherwise [].
- Return valid JSON only`;

    const response = await llm.invoke([new HumanMessage(analyzePrompt)]);
    const raw = typeof response.content === 'string' ? response.content : '';

    let intent = 'question';
    let needsSearch = false;
    let summary = '';
    let queries: string[] = [];
    let clarificationQuestion = '';

    try {
      const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();
      const parsed = JSON.parse(cleaned);
      intent = ['edit', 'question', 'clarify'].includes(parsed.intent) ? parsed.intent : 'question';
      needsSearch = parsed.needs_search === true;
      summary = parsed.summary || '';
      queries = Array.isArray(parsed.search_queries) ? parsed.search_queries : [];
      clarificationQuestion = parsed.clarification_question || '';
    } catch {
      intent = raw.toLowerCase().includes('edit') ? 'edit' : 'question';
      summary = `User request: ${userText.slice(0, 100)}`;
    }

    return {
      agentStatus: 'analyzing' as AgentStatus,
      needsEdits: intent === 'edit',
      needsSearch: intent !== 'clarify' && needsSearch,
      needsClarification: intent === 'clarify',
      clarificationQuestion,
      analysisSummary: summary,
      searchQueries: queries,
    };
  };
}

/**
 * Search: iterative web search (up to 5 rounds).
 */
function createSearchNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || state.searchQueries.length === 0) {
      return {
        agentStatus: 'searching_articles' as AgentStatus,
        webResearch: '',
        webSources: [],
        searchLog: 'No queries to search.',
      };
    }

    const ai = new GoogleGenAI({ apiKey });
    const MAX_ITERATIONS = 5;

    const allSources: { title: string; url: string }[] = [];
    const allResearch: string[] = [];
    let currentQueries = [...state.searchQueries];
    const logParts: string[] = [];

    for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
      const searchResult = await doWebSearch(ai, currentQueries, state);

      if (searchResult.research) {
        allResearch.push(searchResult.research);
      }

      const seenUrls = new Set(allSources.map((s) => s.url));
      for (const src of searchResult.sources) {
        if (!seenUrls.has(src.url)) {
          allSources.push(src);
          seenUrls.add(src.url);
        }
      }

      logParts.push(
        `Round ${iteration + 1}: searched "${currentQueries.join('", "')}" → ${searchResult.sources.length} new source(s)`,
      );

      if (iteration >= MAX_ITERATIONS - 1) break;

      const evalPrompt = `You are evaluating web search results for a blog article about "${state.targetKeyword}".

User's goal: ${state.analysisSummary}

Sources found so far (${allSources.length} total):
${allSources.map((s) => `• ${s.title} — ${s.url}`).join('\n')}

Research summary so far:
${allResearch.join('\n---\n').slice(0, 3000)}

Do we have enough high-quality, relevant sources and information?

Respond with ONLY a JSON object (no markdown fences):
{
  "sufficient": true or false,
  "reason": "brief explanation",
  "new_queries": ["refined query 1", "refined query 2"]
}

Rules:
- "sufficient": true if we have 3+ good sources with solid information
- "new_queries": 2-3 NEW, DIFFERENT queries (only if sufficient is false)
- Return valid JSON only`;

      try {
        const evalResponse = await llm.invoke([new HumanMessage(evalPrompt)]);
        const evalRaw = typeof evalResponse.content === 'string' ? evalResponse.content : '';
        const evalCleaned = evalRaw.replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();
        const evalParsed = JSON.parse(evalCleaned);

        if (evalParsed.sufficient === true) {
          logParts.push(`Evaluation: sufficient (${evalParsed.reason})`);
          break;
        }

        const newQueries = Array.isArray(evalParsed.new_queries) ? evalParsed.new_queries : [];
        if (newQueries.length === 0) break;

        logParts.push(`Evaluation: need more — refining queries`);
        currentQueries = newQueries;
      } catch {
        break;
      }
    }

    return {
      agentStatus: 'searching_articles' as AgentStatus,
      webResearch: allResearch.join('\n\n---\n\n'),
      webSources: allSources,
      searchLog: logParts.join('\n'),
    };
  };
}

async function doWebSearch(
  ai: GoogleGenAI,
  queries: string[],
  state: ReviewStateType,
): Promise<{ research: string; sources: { title: string; url: string }[] }> {
  try {
    const querySummary = queries.join(', ');

    const prompt = `Research the following for a blog article about "${state.targetKeyword}":

Search queries: ${querySummary}

Context: ${state.analysisSummary}

Provide key facts, data points, and expert insights. Include specific URLs, studies, or authoritative references when available. Be concise — bullet points only.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || '';

    const sources: { title: string; url: string }[] = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (chunks) {
      for (const chunk of chunks) {
        if (chunk.web?.uri) {
          sources.push({
            title: chunk.web.title || chunk.web.uri,
            url: chunk.web.uri,
          });
        }
      }
    }

    return { research: text, sources };
  } catch (error) {
    console.warn('[ReviewAgent] Web search round failed:', error);
    return { research: '', sources: [] };
  }
}

function createSuggestNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    const userText = getLastUserText(state.messages);

    const webContext = state.webResearch
      ? `\n\nWeb research findings:\n${state.webResearch.slice(0, 5000)}`
      : '';

    const webSourcesList = state.webSources.length > 0
      ? `\n\nVerified sources (from Google Search grounding — these URLs are confirmed working):\n${state.webSources.map((s) => `• ${s.title} — ${s.url}`).join('\n')}`
      : '';

    const existingRefsContext = state.existingReferences.length > 0
      ? `\n\nExisting references in the article:\n${state.existingReferences.map((r) => `${r.marker} ${r.title} — ${r.url}`).join('\n')}`
      : '';

    const metaContext = `\nArticle title: "${state.articleTitle}"${state.articleExcerpt ? `\nExcerpt: "${state.articleExcerpt}"` : ''}${state.articleTags.length > 0 ? `\nTags: ${state.articleTags.join(', ')}` : ''}`;

    // Provide full article (up to 20k chars) for large edit support
    const articleText = state.articleContent.slice(0, 20000);

    const suggestPrompt = `You are an expert editorial assistant. The user wants you to edit a blog article.

Target keyword: "${state.targetKeyword}"${metaContext}

Current article:
---
${articleText}
---
${existingRefsContext}

User request: "${userText}"

Your analysis: ${state.analysisSummary}${webContext}${webSourcesList}

Generate a JSON response with edit suggestions and optionally new references and metadata changes.

Respond with ONLY this JSON format (no markdown fences):

{
  "edits": [
    {
      "original": "exact text from the article to replace",
      "replacement": "the new text",
      "reason": "brief explanation"
    }
  ],
  "new_references": [
    {
      "title": "Page Title",
      "url": "https://verified-url.com/page"
    }
  ],
  "metadata_updates": [
    {
      "field": "title" or "excerpt" or "tags" or "slug",
      "value": "new value (string for title/excerpt/slug, comma-separated for tags)",
      "reason": "brief explanation"
    }
  ]
}

Rules:
- "edits": The "original" field MUST be an exact substring of the article content — copy it precisely. You can suggest edits of any size.
- "new_references": ONLY use URLs from the "Verified sources" list above — these come from Google Search grounding and are confirmed working. NEVER invent or hallucinate URLs. NEVER add a URL that already exists in the existing references. Each reference gets an auto-assigned marker like [1], [2], etc.
- "metadata_updates": Only include if the user asked to change the title, excerpt, tags, or slug. For tags, provide comma-separated string.
- When adding inline citations in article text, reference the marker number (e.g. "according to a recent study [3]") and add the corresponding entry in new_references.
- Return valid JSON only`;

    const response = await llm.invoke([new HumanMessage(suggestPrompt)]);
    const raw = typeof response.content === 'string' ? response.content : '';

    let edits: EditSuggestion[] = [];
    const newReferences: Reference[] = [];
    let metadataUpdates: MetadataUpdate[] = [];

    try {
      const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();
      const parsed = JSON.parse(cleaned);

      // Handle both old format (plain array) and new format (object with edits/new_references/metadata_updates)
      const rawEdits = Array.isArray(parsed) ? parsed : (parsed.edits || []);
      edits = rawEdits.filter(
        (e: EditSuggestion) =>
          typeof e.original === 'string' &&
          typeof e.replacement === 'string' &&
          typeof e.reason === 'string' &&
          e.original.length > 0,
      );

      // Parse new references — assign markers based on existing count
      const existingUrls = new Set(state.existingReferences.map((r) => r.url));
      const rawRefs = parsed.new_references || [];
      let nextMarker = state.existingReferences.length + 1;
      for (const ref of rawRefs) {
        if (ref.url && ref.title && !existingUrls.has(ref.url)) {
          newReferences.push({
            marker: `[${nextMarker}]`,
            title: ref.title,
            url: ref.url,
          });
          existingUrls.add(ref.url);
          nextMarker++;
        }
      }

      // Parse metadata updates
      const rawMeta = parsed.metadata_updates || [];
      metadataUpdates = rawMeta.filter(
        (m: MetadataUpdate) =>
          ['title', 'excerpt', 'tags', 'slug'].includes(m.field) &&
          m.value !== undefined &&
          m.reason,
      );
    } catch {
      edits = [];
    }

    return {
      edits,
      newReferences,
      metadataUpdates,
      agentStatus: 'suggesting' as AgentStatus,
    };
  };
}

function createRespondNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    // If clarification needed, just return the question directly
    if (state.needsClarification && state.clarificationQuestion) {
      return {
        messages: [new AIMessage(state.clarificationQuestion)],
        agentStatus: 'responding' as AgentStatus,
      };
    }

    const webSourcesList = state.webSources.length > 0
      ? `\n\nSources found:\n${state.webSources.slice(0, 10).map((s) => `• [${s.title}](${s.url})`).join('\n')}`
      : '';

    let systemPrompt: string;
    const hasChanges = state.edits.length > 0 || state.newReferences.length > 0 || state.metadataUpdates.length > 0;
    if (hasChanges) {
      const changeParts: string[] = [];
      if (state.edits.length > 0) changeParts.push(`${state.edits.length} edit(s)`);
      if (state.newReferences.length > 0) changeParts.push(`${state.newReferences.length} reference(s)`);
      if (state.metadataUpdates.length > 0) changeParts.push(`metadata update(s): ${state.metadataUpdates.map((m) => m.field).join(', ')}`);
      systemPrompt = `You are a concise editorial assistant. You suggested ${changeParts.join(', ')} shown in the editor. Reply in 1 sentence MAX explaining what you changed. Do NOT list or repeat the changes.`;
    } else {
      systemPrompt = `You are a concise editorial assistant. Answer in 1-2 sentences MAX. Be direct.${webSourcesList}`;
    }

    const msgs: BaseMessage[] = [
      new SystemMessage(systemPrompt),
      ...state.messages.filter((m) => m.getType() === 'human' || m.getType() === 'ai'),
    ];

    const response = await llm.invoke(msgs);
    const responseText = typeof response.content === 'string'
      ? response.content
      : '';

    return {
      messages: [new AIMessage(responseText)],
      agentStatus: 'responding' as AgentStatus,
    };
  };
}

// ─── Graph Builder ───────────────────────────────────────────────────────────

function routeAfterAnalyze(state: ReviewStateType): string {
  if (state.needsClarification) return 'respond';
  if (state.needsSearch) return 'search';
  if (state.needsEdits) return 'suggest';
  return 'respond';
}

function routeAfterSearch(state: ReviewStateType): string {
  return state.needsEdits ? 'suggest' : 'respond';
}

export function buildReviewGraph(model: string, apiKey: string) {
  const llm = makeLLM(model, apiKey);

  const graph = new StateGraph(ReviewState)
    .addNode('analyze', createAnalyzeNode(llm))
    .addNode('search', createSearchNode(llm))
    .addNode('suggest', createSuggestNode(llm))
    .addNode('respond', createRespondNode(llm))
    .addEdge(START, 'analyze')
    .addConditionalEdges('analyze', routeAfterAnalyze, {
      search: 'search',
      suggest: 'suggest',
      respond: 'respond',
    })
    .addConditionalEdges('search', routeAfterSearch, {
      suggest: 'suggest',
      respond: 'respond',
    })
    .addEdge('suggest', 'respond')
    .addEdge('respond', END);

  return graph.compile();
}

// ─── Public API ──────────────────────────────────────────────────────────────

const DEFAULT_MODEL = 'gemini-2.5-flash-preview-05-20';

export interface ReviewAgentInput {
  userMessage: string;
  articleContent: string;
  targetKeyword: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  model?: string;
  references?: Reference[];
  articleTitle?: string;
  articleExcerpt?: string;
  articleTags?: string[];
}

export interface ReviewAgentResult {
  reply: string;
  edits: EditSuggestion[];
  statusUpdates: AgentStatus[];
}

/**
 * Run the review agent and collect status updates.
 */
export async function runReviewAgent(
  input: ReviewAgentInput,
): Promise<ReviewAgentResult> {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured');

  const model = input.model || DEFAULT_MODEL;
  const compiled = buildReviewGraph(model, apiKey);

  const messages: BaseMessage[] = input.history.map((h) =>
    h.role === 'user'
      ? new HumanMessage(h.content)
      : new AIMessage(h.content),
  );
  messages.push(new HumanMessage(input.userMessage));

  const statusUpdates: AgentStatus[] = ['thinking'];

  const stream = await compiled.stream(
    {
      messages,
      articleContent: input.articleContent,
      targetKeyword: input.targetKeyword,
      edits: [],
      agentStatus: 'thinking' as AgentStatus,
      needsEdits: false,
      needsSearch: false,
      needsClarification: false,
      clarificationQuestion: '',
      analysisSummary: '',
      searchQueries: [],
      webResearch: '',
      webSources: [],
      searchLog: '',
      existingReferences: input.references || [],
      newReferences: [],
      metadataUpdates: [],
      articleTitle: input.articleTitle || '',
      articleExcerpt: input.articleExcerpt || '',
      articleTags: input.articleTags || [],
    },
    { streamMode: 'updates' },
  );

  let finalEdits: EditSuggestion[] = [];
  let finalReply = '';

  for await (const update of stream) {
    for (const [, nodeState] of Object.entries(update)) {
      const ns = nodeState as Partial<ReviewStateType>;
      if (ns.agentStatus && !statusUpdates.includes(ns.agentStatus)) {
        statusUpdates.push(ns.agentStatus);
      }
      if (ns.edits) {
        finalEdits = ns.edits;
      }
      if (ns.messages) {
        const lastMsg = ns.messages[ns.messages.length - 1];
        if (lastMsg && lastMsg.getType() === 'ai') {
          finalReply = typeof lastMsg.content === 'string'
            ? lastMsg.content
            : '';
        }
      }
    }
  }

  return {
    reply: finalReply,
    edits: finalEdits,
    statusUpdates,
  };
}

/**
 * Run the review agent with streaming — yields SSE-compatible events.
 *
 * Manually orchestrates nodes instead of using graph streaming so that
 * search iterations emit live progress updates (LangGraph only emits
 * when an entire node completes).
 */
export async function* streamReviewAgent(
  input: ReviewAgentInput,
): AsyncGenerator<{ type: string; data: unknown }> {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured');

  const model = input.model || DEFAULT_MODEL;
  const llm = makeLLM(model, apiKey);

  const messages: BaseMessage[] = input.history.map((h) =>
    h.role === 'user'
      ? new HumanMessage(h.content)
      : new AIMessage(h.content),
  );
  messages.push(new HumanMessage(input.userMessage));

  // Build shared state
  const state: ReviewStateType = {
    messages,
    articleContent: input.articleContent,
    targetKeyword: input.targetKeyword,
    edits: [],
    agentStatus: 'thinking' as AgentStatus,
    needsEdits: false,
    needsSearch: false,
    needsClarification: false,
    clarificationQuestion: '',
    analysisSummary: '',
    searchQueries: [],
    webResearch: '',
    webSources: [],
    searchLog: '',
    existingReferences: input.references || [],
    newReferences: [],
    metadataUpdates: [],
    articleTitle: input.articleTitle || '',
    articleExcerpt: input.articleExcerpt || '',
    articleTags: input.articleTags || [],
  };

  // ── 1. Analyze ──
  yield { type: 'status', data: 'thinking' };

  const analyzeNode = createAnalyzeNode(llm);
  const analyzeResult = await analyzeNode(state);
  Object.assign(state, analyzeResult);

  yield { type: 'status', data: 'analyzing' };
  const analyzeParts: string[] = [];
  if (state.analysisSummary) analyzeParts.push(state.analysisSummary);
  if (state.needsClarification) {
    analyzeParts.push('Need more details from user.');
  } else {
    analyzeParts.push(state.needsEdits ? 'Will suggest edits.' : 'Will respond directly.');
    if (state.needsSearch) {
      analyzeParts.push(`Will search: ${state.searchQueries.map((q) => `"${q}"`).join(', ')}`);
    }
  }
  yield { type: 'stage_detail', data: { stage: 'analyzing', detail: analyzeParts.join('\n') } };

  // ── 2. Search (with live iteration updates) ──
  if (state.needsSearch && !state.needsClarification) {
    yield { type: 'status', data: 'searching_articles' };

    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (geminiApiKey && state.searchQueries.length > 0) {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const MAX_ITERATIONS = 5;

      const allSources: { title: string; url: string }[] = [];
      const allResearch: string[] = [];
      let currentQueries = [...state.searchQueries];

      for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
        // Emit: starting this search round
        yield {
          type: 'stage_detail',
          data: {
            stage: 'searching_articles',
            detail: `Round ${iteration + 1}: searching "${currentQueries.join('", "')}"...${
              allSources.length > 0
                ? `\n\n${allSources.length} source(s) so far:\n${allSources.map((s) => `• ${s.title}`).join('\n')}`
                : ''
            }`,
          },
        };

        const searchResult = await doWebSearch(ai, currentQueries, state);

        if (searchResult.research) {
          allResearch.push(searchResult.research);
        }

        const seenUrls = new Set(allSources.map((s) => s.url));
        for (const src of searchResult.sources) {
          if (!seenUrls.has(src.url)) {
            allSources.push(src);
            seenUrls.add(src.url);
          }
        }

        // Emit: round result
        yield {
          type: 'stage_detail',
          data: {
            stage: 'searching_articles',
            detail: `Round ${iteration + 1}: found ${searchResult.sources.length} new source(s)\n\nTotal: ${allSources.length} unique source(s)${
              allSources.length > 0
                ? ':\n' + allSources.slice(0, 10).map((s) => `• ${s.title}`).join('\n')
                : ''
            }`,
          },
        };

        if (iteration >= MAX_ITERATIONS - 1) break;

        // Evaluate
        const evalPrompt = `You are evaluating web search results for a blog article about "${state.targetKeyword}".

User's goal: ${state.analysisSummary}

Sources found so far (${allSources.length} total):
${allSources.map((s) => `• ${s.title} — ${s.url}`).join('\n')}

Research summary so far:
${allResearch.join('\n---\n').slice(0, 3000)}

Do we have enough high-quality, relevant sources and information?

Respond with ONLY a JSON object (no markdown fences):
{
  "sufficient": true or false,
  "reason": "brief explanation",
  "new_queries": ["refined query 1", "refined query 2"]
}

Rules:
- "sufficient": true if we have 3+ good sources with solid information
- "new_queries": 2-3 NEW, DIFFERENT queries (only if sufficient is false)
- Return valid JSON only`;

        try {
          const evalResponse = await llm.invoke([new HumanMessage(evalPrompt)]);
          const evalRaw = typeof evalResponse.content === 'string' ? evalResponse.content : '';
          const evalCleaned = evalRaw.replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();
          const evalParsed = JSON.parse(evalCleaned);

          if (evalParsed.sufficient === true) {
            yield {
              type: 'stage_detail',
              data: {
                stage: 'searching_articles',
                detail: `Search complete: ${allSources.length} source(s) found\n${evalParsed.reason}${
                  allSources.length > 0
                    ? '\n\n' + allSources.slice(0, 10).map((s) => `• ${s.title}`).join('\n')
                    : ''
                }`,
              },
            };
            break;
          }

          const newQueries = Array.isArray(evalParsed.new_queries) ? evalParsed.new_queries : [];
          if (newQueries.length === 0) break;

          currentQueries = newQueries;
        } catch {
          break;
        }
      }

      state.webResearch = allResearch.join('\n\n---\n\n');
      state.webSources = allSources;
    }
  }

  // ── 3. Suggest ──
  if (state.needsEdits && !state.needsClarification) {
    yield { type: 'status', data: 'suggesting' };

    const suggestNode = createSuggestNode(llm);
    const suggestResult = await suggestNode(state);
    Object.assign(state, suggestResult);

    if (state.edits.length > 0) {
      yield { type: 'edits', data: state.edits };
    }
    if (state.newReferences.length > 0) {
      yield { type: 'references', data: state.newReferences };
    }
    if (state.metadataUpdates.length > 0) {
      yield { type: 'metadata', data: state.metadataUpdates };
    }

    const detailParts: string[] = [];
    if (state.edits.length > 0) {
      detailParts.push(`${state.edits.length} edit(s):\n${state.edits.map((e, i) => `${i + 1}. ${e.reason}`).join('\n')}`);
    }
    if (state.newReferences.length > 0) {
      detailParts.push(`${state.newReferences.length} new reference(s):\n${state.newReferences.map((r) => `${r.marker} ${r.title}`).join('\n')}`);
    }
    if (state.metadataUpdates.length > 0) {
      detailParts.push(`Metadata: ${state.metadataUpdates.map((m) => `${m.field} → ${m.reason}`).join(', ')}`);
    }
    if (detailParts.length > 0) {
      yield {
        type: 'stage_detail',
        data: { stage: 'suggesting', detail: detailParts.join('\n\n') },
      };
    }
  }

  // ── 4. Respond ──
  yield { type: 'status', data: 'responding' };

  const respondNode = createRespondNode(llm);
  const respondResult = await respondNode(state);
  Object.assign(state, respondResult);

  const lastMsg = state.messages[state.messages.length - 1];
  if (lastMsg && lastMsg.getType() === 'ai') {
    const text = typeof lastMsg.content === 'string' ? lastMsg.content : '';
    yield { type: 'message', data: text };
    yield { type: 'stage_detail', data: { stage: 'responding', detail: 'Done.' } };
  }

  yield { type: 'done', data: null };
}
