/**
 * Minimal client for the OpenAI Chat Completions protocol.
 *
 * One implementation covers OpenAI, Anthropic (compat endpoint), OpenRouter,
 * Groq, Mistral, DeepSeek, Together, Gemini (compat endpoint) and local
 * engines: Ollama, LM Studio, llama.cpp server, vLLM, or any custom server.
 * Plain fetch, no SDK, so it runs in both Node and Edge runtimes.
 */

import { resolveLLMConfig, type AITask, type LLMConfig } from '@/lib/ai/config';

export interface OAIToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export type OAIMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: OAIToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface OAITool {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface OAICompletionResult {
  text: string;
  toolCalls: OAIToolCall[];
  /** The assistant message to append to history before sending tool results. */
  message: OAIMessage;
  tokens: number;
}

export class LLMRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string
  ) {
    super(message);
    this.name = 'LLMRequestError';
  }
}

/** Reasoning models served locally (qwen3, deepseek-r1, ...) often inline their chain of thought. */
export function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
}

export async function createChatCompletion(
  cfg: LLMConfig,
  messages: OAIMessage[],
  opts: { tools?: OAITool[]; temperature?: number; maxTokens?: number } = {}
): Promise<OAICompletionResult> {
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages,
    temperature: opts.temperature ?? 0.7,
    max_tokens: opts.maxTokens ?? 2000,
    stream: false,
  };
  if (opts.tools && opts.tools.length > 0) {
    body.tools = opts.tools;
    body.tool_choice = 'auto';
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey}`,
  };
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    headers['X-Title'] = 'PaperSwipe';
  }

  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
  } catch (err) {
    const hint = cfg.local ? ` Is ${cfg.provider} running at ${cfg.baseUrl}?` : '';
    throw new Error(`Could not reach ${cfg.provider} (${cfg.baseUrl}).${hint} ${String(err)}`);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    // Never include the request body or key in errors; the provider's message is enough.
    throw new LLMRequestError(`${cfg.provider} API error ${res.status}`, res.status, text.slice(0, 2000));
  }

  const data = await res.json();
  const choice = data?.choices?.[0]?.message ?? {};
  const toolCalls: OAIToolCall[] = Array.isArray(choice.tool_calls) ? choice.tool_calls : [];
  const raw = typeof choice.content === 'string' ? choice.content : '';

  return {
    text: stripThinking(raw),
    toolCalls,
    message: { role: 'assistant', content: raw || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) },
    tokens: data?.usage?.total_tokens ?? 0,
  };
}

/**
 * True when a failed request looks like "this model/server doesn't support tools",
 * so the caller can retry without them.
 */
export function isToolsUnsupportedError(err: unknown): boolean {
  if (!(err instanceof LLMRequestError)) return false;
  if (err.status !== 400 && err.status !== 404 && err.status !== 422 && err.status !== 500) return false;
  return /tool|function/i.test(err.body);
}

/** One-shot text completion for a task, using whichever provider it is configured for. */
export async function complete(
  task: AITask,
  prompt: { system?: string; user: string },
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<{ text: string; tokens: number; model: string; provider: string }> {
  const cfg = resolveLLMConfig(task);
  const messages: OAIMessage[] = [];
  if (prompt.system) messages.push({ role: 'system', content: prompt.system });
  messages.push({ role: 'user', content: prompt.user });
  const r = await createChatCompletion(cfg, messages, opts);
  return { text: r.text, tokens: r.tokens, model: cfg.model, provider: cfg.provider };
}

/**
 * Convert a Gemini function declaration (uppercase OBJECT/STRING types) to an
 * OpenAI tool definition (JSON Schema, lowercase types).
 */
export function geminiDeclToOpenAITool(decl: {
  name: string;
  description: string;
  parameters: unknown;
}): OAITool {
  const lower = (schema: unknown): unknown => {
    if (Array.isArray(schema)) return schema.map(lower);
    if (schema && typeof schema === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(schema)) {
        out[k] = k === 'type' && typeof v === 'string' ? v.toLowerCase() : lower(v);
      }
      return out;
    }
    return schema;
  };
  return {
    type: 'function',
    function: {
      name: decl.name,
      description: decl.description,
      parameters: lower(decl.parameters) as Record<string, unknown>,
    },
  };
}
