/**
 * LangGraph-based review agent for the blog editor.
 *
 * Graph:  START → search_articles → analyze → (suggest | respond) → END
 *
 * The agent searches for relevant existing articles, classifies the user's
 * intent, optionally generates structured edit suggestions, then produces
 * a conversational response.
 */

import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import {
  BaseMessage,
  HumanMessage,
  AIMessage,
  SystemMessage,
} from '@langchain/core/messages';

// ─── Types ───────────────────────────────────────────────────────────────────

export type AgentStatus =
  | 'thinking'
  | 'searching_articles'
  | 'analyzing'
  | 'suggesting'
  | 'responding'
  | 'done';

export interface EditSuggestion {
  original: string;
  replacement: string;
  reason: string;
}

export interface ArticleRef {
  title: string;
  slug: string;
  excerpt: string;
  targetKeyword: string;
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
  existingArticles: Annotation<ArticleRef[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  relevantArticles: Annotation<ArticleRef[]>({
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
    maxOutputTokens: 4096,
  });
}

// ─── Nodes ───────────────────────────────────────────────────────────────────

function createSearchArticlesNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    if (state.existingArticles.length === 0) {
      return {
        agentStatus: 'searching_articles' as AgentStatus,
        relevantArticles: [],
      };
    }

    const lastUserMsg = [...state.messages]
      .reverse()
      .find((m) => m.getType() === 'human');
    const userText = typeof lastUserMsg?.content === 'string'
      ? lastUserMsg.content
      : '';

    const articleList = state.existingArticles
      .map((a, i) => `${i}. "${a.title}" (keyword: ${a.targetKeyword}, slug: ${a.slug})`)
      .join('\n');

    const searchPrompt = `You are helping identify which existing blog articles are relevant to the current editing task.

Current article keyword: "${state.targetKeyword}"

User request: "${userText}"

Existing published articles:
${articleList}

Which of these articles are relevant to the current article or the user's request? These could be:
- Articles on similar topics that could be internally linked
- Articles the user might be referring to
- Related content that provides useful context

Return ONLY a JSON array of the indices (numbers) of relevant articles, e.g. [0, 3, 7]
If none are relevant, return []
Return valid JSON only, no extra text.`;

    const response = await llm.invoke([new HumanMessage(searchPrompt)]);
    const raw = typeof response.content === 'string' ? response.content : '[]';

    let relevant: ArticleRef[] = [];
    try {
      const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();
      const indices: number[] = JSON.parse(cleaned);
      relevant = indices
        .filter((i) => i >= 0 && i < state.existingArticles.length)
        .map((i) => state.existingArticles[i]);
    } catch {
      relevant = [];
    }

    return {
      agentStatus: 'searching_articles' as AgentStatus,
      relevantArticles: relevant,
    };
  };
}

function createAnalyzeNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    const lastUserMsg = [...state.messages]
      .reverse()
      .find((m) => m.getType() === 'human');
    const userText = typeof lastUserMsg?.content === 'string'
      ? lastUserMsg.content
      : '';

    const classifyPrompt = `You are classifying a user message about a blog article.

The user said: "${userText}"

Classify this as one of:
- "edit" — the user wants to change, improve, rewrite, or fix something in the article
- "question" — the user is asking a question or wants information without changing the article

Reply with ONLY the word "edit" or "question", nothing else.`;

    const response = await llm.invoke([new HumanMessage(classifyPrompt)]);
    const classification =
      typeof response.content === 'string'
        ? response.content.trim().toLowerCase()
        : '';
    const isEdit = classification.includes('edit');

    return {
      agentStatus: 'analyzing' as AgentStatus,
      needsEdits: isEdit,
    };
  };
}

function createSuggestNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    const lastUserMsg = [...state.messages]
      .reverse()
      .find((m) => m.getType() === 'human');
    const userText = typeof lastUserMsg?.content === 'string'
      ? lastUserMsg.content
      : '';

    const relatedArticlesContext = state.relevantArticles.length > 0
      ? `\n\nRelated articles you can reference or link to:
${state.relevantArticles.map((a) => `- "${a.title}" → /blog/${a.slug} (${a.targetKeyword})`).join('\n')}

When appropriate, suggest adding internal links to these articles using markdown format: [link text](/blog/slug)`
      : '';

    const suggestPrompt = `You are an expert editorial assistant. The user wants you to edit a blog article.

Target keyword: "${state.targetKeyword}"

Current article (first 10000 chars):
---
${state.articleContent.slice(0, 10000)}
---

User request: "${userText}"${relatedArticlesContext}

Generate specific edit suggestions. For each edit, output EXACTLY this JSON format — one JSON array, nothing else:

[
  {
    "original": "exact text from the article to replace",
    "replacement": "the new text",
    "reason": "brief explanation of why this change improves the article"
  }
]

Rules:
- The "original" field MUST be an exact substring of the article content
- Keep edits focused and minimal — change only what's needed
- Provide 1-5 edits maximum
- Return valid JSON only, no markdown fences, no extra text`;

    const response = await llm.invoke([new HumanMessage(suggestPrompt)]);
    const raw = typeof response.content === 'string' ? response.content : '';

    let edits: EditSuggestion[] = [];
    try {
      const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?$/g, '').trim();
      edits = JSON.parse(cleaned);
      edits = edits.filter(
        (e) =>
          typeof e.original === 'string' &&
          typeof e.replacement === 'string' &&
          typeof e.reason === 'string' &&
          e.original.length > 0,
      );
    } catch {
      edits = [];
    }

    return {
      edits,
      agentStatus: 'suggesting' as AgentStatus,
    };
  };
}

function createRespondNode(llm: ChatGoogleGenerativeAI) {
  return async (state: ReviewStateType) => {
    const relatedArticlesContext = state.relevantArticles.length > 0
      ? `\n\nRelated published articles on our blog:
${state.relevantArticles.map((a) => `- "${a.title}" (/blog/${a.slug}) — ${a.excerpt || a.targetKeyword}`).join('\n')}`
      : '';

    const systemPrompt = `You are an expert editorial assistant reviewing a blog article.

Target keyword: "${state.targetKeyword}"

Current article (first 8000 chars):
---
${state.articleContent.slice(0, 8000)}
---
${relatedArticlesContext}

${
  state.edits.length > 0
    ? `You have generated the following edit suggestions:
${state.edits.map((e, i) => `${i + 1}. Replace "${e.original.slice(0, 80)}..." → "${e.replacement.slice(0, 80)}..." (${e.reason})`).join('\n')}

Summarize what you've suggested and why. Be concise. Do NOT repeat the full edit text — the user can see the diffs highlighted in the editor.`
    : 'Answer the user\'s question about this article. Be concise and helpful. If relevant, mention related articles from our blog that could be referenced or linked to.'
}`;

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
      agentStatus: 'done' as AgentStatus,
    };
  };
}

// ─── Graph Builder ───────────────────────────────────────────────────────────

function routeAfterAnalyze(state: ReviewStateType): string {
  return state.needsEdits ? 'suggest' : 'respond';
}

export function buildReviewGraph(model: string, apiKey: string) {
  const llm = makeLLM(model, apiKey);

  const graph = new StateGraph(ReviewState)
    .addNode('search_articles', createSearchArticlesNode(llm))
    .addNode('analyze', createAnalyzeNode(llm))
    .addNode('suggest', createSuggestNode(llm))
    .addNode('respond', createRespondNode(llm))
    .addEdge(START, 'search_articles')
    .addEdge('search_articles', 'analyze')
    .addConditionalEdges('analyze', routeAfterAnalyze, {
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
  existingArticles?: ArticleRef[];
  model?: string;
}

export interface ReviewAgentResult {
  reply: string;
  edits: EditSuggestion[];
  statusUpdates: AgentStatus[];
}

/**
 * Run the review agent and collect status updates.
 * Returns the final response + any edit suggestions.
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
      existingArticles: input.existingArticles || [],
      relevantArticles: [],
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
 */
export async function* streamReviewAgent(
  input: ReviewAgentInput,
): AsyncGenerator<{ type: string; data: unknown }> {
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

  yield { type: 'status', data: 'thinking' };

  const stream = await compiled.stream(
    {
      messages,
      articleContent: input.articleContent,
      targetKeyword: input.targetKeyword,
      edits: [],
      agentStatus: 'thinking' as AgentStatus,
      needsEdits: false,
      existingArticles: input.existingArticles || [],
      relevantArticles: [],
    },
    { streamMode: 'updates' },
  );

  for await (const update of stream) {
    for (const [, nodeState] of Object.entries(update)) {
      const ns = nodeState as Partial<ReviewStateType>;

      if (ns.agentStatus) {
        yield { type: 'status', data: ns.agentStatus };
      }

      if (ns.edits && ns.edits.length > 0) {
        yield { type: 'edits', data: ns.edits };
      }

      if (ns.messages) {
        const lastMsg = ns.messages[ns.messages.length - 1];
        if (lastMsg && lastMsg.getType() === 'ai') {
          const text = typeof lastMsg.content === 'string'
            ? lastMsg.content
            : '';
          yield { type: 'message', data: text };
        }
      }
    }
  }

  yield { type: 'done', data: null };
}
