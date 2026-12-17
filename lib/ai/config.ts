/**
 * AI provider configuration.
 *
 * Every AI feature resolves its provider, model, endpoint and key here, from
 * environment variables, so self-hosters can switch between hosted APIs and
 * local inference engines without code changes.
 *
 * Resolution for a task (CHAT, SUMMARIZE, SEED, EMAIL):
 *   1. AI_<TASK>_PROVIDER set   -> that provider, model AI_<TASK>_MODEL or the provider default
 *   2. AI_PROVIDER set          -> that provider, model AI_<TASK>_MODEL, AI_MODEL, or the provider default
 *   3. nothing set              -> the task's built-in default (what paperswipe.co runs)
 *
 * Base URL: AI_<TASK>_BASE_URL, then AI_BASE_URL (only for the global provider),
 * then the provider preset. API key: the provider's own variable (e.g.
 * OPENAI_API_KEY), then AI_API_KEY.
 *
 * Server-only: never import this from client components.
 */

export type AITask = 'chat' | 'summarize' | 'seed' | 'email';

/** Which client implementation talks to the provider. */
export type AdapterKind = 'gemini' | 'openai';

export interface ProviderPreset {
  /** Adapter used for chat with tools. Simple completions always use the OpenAI-compatible API. */
  adapter: AdapterKind;
  /** OpenAI-compatible base URL (ends before /chat/completions). */
  baseUrl: string;
  /** Env var holding this provider's API key, if it needs one. */
  apiKeyEnv?: string;
  defaultModel: string;
  /** Runs on the user's own machine; no API key required. */
  local?: boolean;
}

export const PROVIDERS: Record<string, ProviderPreset> = {
  // Hosted
  gemini: {
    adapter: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKeyEnv: 'GEMINI_API_KEY',
    defaultModel: 'gemini-3-flash-preview',
  },
  openai: {
    adapter: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKeyEnv: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4.1-mini',
  },
  anthropic: {
    // Anthropic's OpenAI SDK compatibility endpoint
    adapter: 'openai',
    baseUrl: 'https://api.anthropic.com/v1',
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-haiku-5-5',
  },
  openrouter: {
    adapter: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    defaultModel: 'google/gemini-2.5-flash',
  },
  groq: {
    adapter: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    apiKeyEnv: 'GROQ_API_KEY',
    defaultModel: 'llama-3.3-70b-versatile',
  },
  mistral: {
    adapter: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    apiKeyEnv: 'MISTRAL_API_KEY',
    defaultModel: 'mistral-small-latest',
  },
  deepseek: {
    adapter: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    defaultModel: 'deepseek-chat',
  },
  together: {
    adapter: 'openai',
    baseUrl: 'https://api.together.xyz/v1',
    apiKeyEnv: 'TOGETHER_API_KEY',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
  },

  // Local inference engines (all expose an OpenAI-compatible API)
  ollama: {
    adapter: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.1:8b',
    local: true,
  },
  lmstudio: {
    adapter: 'openai',
    baseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    local: true,
  },
  llamacpp: {
    adapter: 'openai',
    baseUrl: 'http://localhost:8080/v1',
    defaultModel: 'local-model',
    local: true,
  },
  vllm: {
    adapter: 'openai',
    baseUrl: 'http://localhost:8000/v1',
    defaultModel: 'local-model',
    local: true,
  },

  // Any other OpenAI-compatible server: requires AI_BASE_URL (or AI_<TASK>_BASE_URL)
  custom: {
    adapter: 'openai',
    baseUrl: '',
    defaultModel: 'local-model',
    local: true,
  },
};

/** What each task used before providers were configurable. Keeps existing deployments unchanged. */
const TASK_DEFAULTS: Record<AITask, { provider: string; model: string }> = {
  chat: { provider: 'gemini', model: 'gemini-3-flash-preview' },
  summarize: { provider: 'gemini', model: 'gemini-3-flash-preview' },
  seed: { provider: 'openrouter', model: 'x-ai/grok-4.1-fast' },
  email: { provider: 'openrouter', model: 'anthropic/claude-3.5-sonnet' },
};

export interface LLMConfig {
  task: AITask;
  provider: string;
  adapter: AdapterKind;
  model: string;
  baseUrl: string;
  apiKey: string;
  local: boolean;
  /** false when AI_TOOLS=off: chat uses retrieval-in-prompt instead of tool calling. */
  tools: boolean;
  timeoutMs: number;
}

export class AIConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AIConfigError';
  }
}

type Env = Record<string, string | undefined>;

function read(env: Env, name: string): string | undefined {
  const v = env[name]?.trim();
  return v ? v : undefined;
}

function preset(name: string): ProviderPreset {
  const p = PROVIDERS[name];
  if (!p) {
    throw new AIConfigError(
      `Unknown AI provider "${name}". Use one of: ${Object.keys(PROVIDERS).join(', ')}`
    );
  }
  return p;
}

export function resolveLLMConfig(task: AITask, env: Env = process.env): LLMConfig {
  const T = task.toUpperCase();
  const taskProvider = read(env, `AI_${T}_PROVIDER`)?.toLowerCase();
  const globalProvider = read(env, 'AI_PROVIDER')?.toLowerCase();
  const taskModel = read(env, `AI_${T}_MODEL`);

  let provider: string;
  let model: string;
  if (taskProvider) {
    provider = taskProvider;
    model = taskModel ?? preset(provider).defaultModel;
  } else if (globalProvider) {
    provider = globalProvider;
    model = taskModel ?? read(env, 'AI_MODEL') ?? preset(provider).defaultModel;
  } else {
    provider = TASK_DEFAULTS[task].provider;
    model = taskModel ?? TASK_DEFAULTS[task].model;
  }

  const p = preset(provider);
  const usesGlobal = !taskProvider && !!globalProvider;
  const baseUrl = (
    read(env, `AI_${T}_BASE_URL`) ??
    (usesGlobal ? read(env, 'AI_BASE_URL') : undefined) ??
    p.baseUrl
  ).replace(/\/+$/, '');

  if (!baseUrl) {
    throw new AIConfigError(
      `AI provider "${provider}" needs a base URL: set AI_BASE_URL or AI_${T}_BASE_URL`
    );
  }

  const apiKey =
    (p.apiKeyEnv ? read(env, p.apiKeyEnv) : undefined) ??
    read(env, 'AI_API_KEY') ??
    // Local servers ignore the key, but OpenAI-style clients expect one.
    (p.local ? 'not-needed' : '');

  if (!apiKey) {
    throw new AIConfigError(
      `AI provider "${provider}" (task: ${task}) needs an API key: set ${p.apiKeyEnv ?? 'AI_API_KEY'}`
    );
  }

  const timeoutMs = Number(read(env, 'AI_TIMEOUT_MS')) || (p.local ? 300_000 : 120_000);

  return {
    task,
    provider,
    // A custom base URL on the gemini preset means a proxy speaking the
    // OpenAI-compatible protocol, so use that adapter.
    adapter: p.adapter === 'gemini' && baseUrl !== p.baseUrl.replace(/\/+$/, '') ? 'openai' : p.adapter,
    model,
    baseUrl,
    apiKey,
    local: !!p.local,
    tools: read(env, 'AI_TOOLS')?.toLowerCase() !== 'off',
    timeoutMs,
  };
}

/** True when the task can run, i.e. its provider is configured. Never throws. */
export function isAITaskConfigured(task: AITask, env: Env = process.env): boolean {
  try {
    resolveLLMConfig(task, env);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Text-to-speech
// ---------------------------------------------------------------------------

export type TTSProvider = 'gemini' | 'openai' | 'none';

export interface TTSConfig {
  provider: TTSProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  voice: string;
}

/**
 * TTS_PROVIDER:
 *   gemini (default): Gemini TTS, needs GEMINI_API_KEY
 *   openai: any OpenAI-compatible /audio/speech endpoint: OpenAI, or local
 *           servers such as Kokoro-FastAPI, LocalAI or openedai-speech via TTS_BASE_URL
 *   none:   disable read-aloud
 */
export function resolveTTSConfig(env: Env = process.env): TTSConfig {
  const provider = (read(env, 'TTS_PROVIDER')?.toLowerCase() ?? 'gemini') as TTSProvider;

  if (provider === 'none') {
    return { provider, baseUrl: '', apiKey: '', model: '', voice: '' };
  }

  if (provider === 'gemini') {
    const apiKey = read(env, 'GEMINI_API_KEY');
    if (!apiKey) throw new AIConfigError('TTS_PROVIDER=gemini needs GEMINI_API_KEY (or set TTS_PROVIDER=none)');
    return {
      provider,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey,
      model: read(env, 'TTS_MODEL') ?? 'gemini-2.5-flash-preview-tts',
      voice: read(env, 'TTS_VOICE') ?? 'Kore',
    };
  }

  if (provider === 'openai') {
    const baseUrl = (read(env, 'TTS_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
    const isOpenAI = baseUrl === 'https://api.openai.com/v1';
    const apiKey =
      read(env, 'TTS_API_KEY') ?? (isOpenAI ? read(env, 'OPENAI_API_KEY') : undefined) ?? (isOpenAI ? '' : 'not-needed');
    if (!apiKey) throw new AIConfigError('TTS_PROVIDER=openai needs OPENAI_API_KEY or TTS_API_KEY');
    return {
      provider,
      baseUrl,
      apiKey,
      model: read(env, 'TTS_MODEL') ?? (isOpenAI ? 'gpt-4o-mini-tts' : 'kokoro'),
      voice: read(env, 'TTS_VOICE') ?? (isOpenAI ? 'alloy' : 'af_heart'),
    };
  }

  throw new AIConfigError(`Unknown TTS_PROVIDER "${provider}". Use gemini, openai or none`);
}
