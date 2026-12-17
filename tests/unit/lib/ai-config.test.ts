import { describe, it, expect } from 'vitest';
import { resolveLLMConfig, resolveTTSConfig, AIConfigError } from '@/lib/ai/config';
import { stripThinking, geminiDeclToOpenAITool, isToolsUnsupportedError, LLMRequestError } from '@/lib/llm/openai-compatible';

describe('resolveLLMConfig', () => {
  it('keeps the built-in defaults when nothing is configured', () => {
    const env = { GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'o' };
    expect(resolveLLMConfig('chat', env)).toMatchObject({
      provider: 'gemini', adapter: 'gemini', model: 'gemini-3-flash-preview', apiKey: 'g',
    });
    expect(resolveLLMConfig('seed', env)).toMatchObject({
      provider: 'openrouter', adapter: 'openai', model: 'x-ai/grok-4.1-fast',
      baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'o',
    });
    expect(resolveLLMConfig('email', env).model).toBe('anthropic/claude-3.5-sonnet');
  });

  it('applies AI_PROVIDER / AI_MODEL to every task', () => {
    const env = { AI_PROVIDER: 'ollama', AI_MODEL: 'qwen2.5:7b' };
    for (const task of ['chat', 'summarize', 'seed', 'email'] as const) {
      expect(resolveLLMConfig(task, env)).toMatchObject({
        provider: 'ollama', adapter: 'openai', model: 'qwen2.5:7b',
        baseUrl: 'http://localhost:11434/v1', apiKey: 'not-needed', local: true,
      });
    }
  });

  it('lets a per-task provider override the global one, with its own default model', () => {
    const env = { AI_PROVIDER: 'ollama', AI_MODEL: 'llama3.1:8b', AI_CHAT_PROVIDER: 'openai', OPENAI_API_KEY: 'sk' };
    expect(resolveLLMConfig('chat', env)).toMatchObject({ provider: 'openai', model: 'gpt-4.1-mini', apiKey: 'sk' });
    expect(resolveLLMConfig('seed', env)).toMatchObject({ provider: 'ollama', model: 'llama3.1:8b' });
  });

  it('only applies AI_BASE_URL to the global provider', () => {
    const env = {
      AI_PROVIDER: 'ollama', AI_BASE_URL: 'http://gpu-box:11434/v1/',
      AI_CHAT_PROVIDER: 'groq', GROQ_API_KEY: 'k',
    };
    expect(resolveLLMConfig('seed', env).baseUrl).toBe('http://gpu-box:11434/v1');
    expect(resolveLLMConfig('chat', env).baseUrl).toBe('https://api.groq.com/openai/v1');
  });

  it('requires a base URL for custom and a key for hosted providers', () => {
    expect(() => resolveLLMConfig('chat', { AI_PROVIDER: 'custom' })).toThrow(AIConfigError);
    expect(resolveLLMConfig('chat', { AI_PROVIDER: 'custom', AI_BASE_URL: 'http://x:9000/v1' }).baseUrl).toBe('http://x:9000/v1');
    expect(() => resolveLLMConfig('chat', { AI_PROVIDER: 'openai' })).toThrow(/OPENAI_API_KEY/);
    expect(resolveLLMConfig('chat', { AI_PROVIDER: 'openai', AI_API_KEY: 'generic' }).apiKey).toBe('generic');
  });

  it('rejects unknown providers and treats empty values as unset', () => {
    expect(() => resolveLLMConfig('chat', { AI_PROVIDER: 'nope' })).toThrow(/Unknown AI provider/);
    expect(resolveLLMConfig('chat', { AI_PROVIDER: '', GEMINI_API_KEY: 'g' }).provider).toBe('gemini');
  });

  it('switches gemini to the OpenAI-compatible adapter when pointed at a custom URL', () => {
    const cfg = resolveLLMConfig('chat', { AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', AI_BASE_URL: 'http://proxy/v1' });
    expect(cfg.adapter).toBe('openai');
  });

  it('reads AI_TOOLS=off', () => {
    expect(resolveLLMConfig('chat', { AI_PROVIDER: 'ollama', AI_TOOLS: 'off' }).tools).toBe(false);
    expect(resolveLLMConfig('chat', { AI_PROVIDER: 'ollama' }).tools).toBe(true);
  });
});

describe('resolveTTSConfig', () => {
  it('defaults to gemini and supports local OpenAI-compatible servers without a key', () => {
    expect(resolveTTSConfig({ GEMINI_API_KEY: 'g' })).toMatchObject({ provider: 'gemini', voice: 'Kore' });
    expect(resolveTTSConfig({ TTS_PROVIDER: 'openai', TTS_BASE_URL: 'http://localhost:8880/v1' })).toMatchObject({
      provider: 'openai', apiKey: 'not-needed', model: 'kokoro',
    });
    expect(() => resolveTTSConfig({ TTS_PROVIDER: 'openai' })).toThrow(/OPENAI_API_KEY/);
    expect(resolveTTSConfig({ TTS_PROVIDER: 'none' }).provider).toBe('none');
  });
});

describe('openai-compatible helpers', () => {
  it('strips inline reasoning blocks', () => {
    expect(stripThinking('<think>hmm\nok</think>\nAnswer')).toBe('Answer');
    expect(stripThinking('reasoning only closed</think> Answer')).toBe('Answer');
    expect(stripThinking('Plain')).toBe('Plain');
  });

  it('converts Gemini declarations to JSON-schema tools', () => {
    const tool = geminiDeclToOpenAITool({
      name: 'search_paper', description: 'd',
      parameters: { type: 'OBJECT', properties: { pages: { type: 'ARRAY', items: { type: 'NUMBER' } } }, required: ['query'] },
    });
    expect(tool.function.parameters).toEqual({
      type: 'object', properties: { pages: { type: 'array', items: { type: 'number' } } }, required: ['query'],
    });
  });

  it('recognises tools-not-supported errors', () => {
    expect(isToolsUnsupportedError(new LLMRequestError('x', 400, '{"error":"model does not support tools"}'))).toBe(true);
    expect(isToolsUnsupportedError(new LLMRequestError('x', 401, 'tools'))).toBe(false);
    expect(isToolsUnsupportedError(new Error('tools'))).toBe(false);
  });
});
