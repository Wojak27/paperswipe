import { beforeEach, expect, it, vi } from 'vitest';
import { chatModels, selectedChatConfig } from '@/lib/ai/chat-models';

beforeEach(() => {
  vi.stubEnv('AI_CHAT_PROVIDER', 'ollama');
  vi.stubEnv('AI_CHAT_MODEL', 'qwen3:4b-instruct');
  vi.stubEnv('AI_CHAT_MODELS', 'gemini:example,openrouter:a/b,invalid:abc');
  vi.stubEnv('GEMINI_API_KEY', 'private-key');
  vi.stubEnv('OPENROUTER_API_KEY', '');
  vi.stubEnv('AI_API_KEY', 'primary-only');
  vi.stubEnv('AI_CHAT_BASE_URL', 'http://localhost:11434/v1');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    data: [{ id: 'qwen3:4b-instruct' }, { id: 'qwen3:4b' }],
  })));
});

it('lists installed models and enabled providers without keys or server URLs', async () => {
  const list = await chatModels();
  expect(list.map(m => m.id)).toEqual(['ollama:qwen3:4b-instruct', 'ollama:qwen3:4b', 'gemini:example']);
  expect(JSON.stringify(list)).not.toMatch(/private-key|primary-only|localhost/);
  expect(await selectedChatConfig('ollama:qwen3:4b', 'chat')).toMatchObject({ model: 'qwen3:4b' });
  expect(await selectedChatConfig('gemini:example', 'summarize')).toMatchObject({
    model: 'example', apiKey: 'private-key', adapter: 'gemini',
  });
});

it('rejects unknown models, custom endpoints and unlisted providers', async () => {
  for (const id of ['ollama:no-such-model', 'openrouter:a/b', { baseUrl: 'http://example.test' }]) {
    expect(await selectedChatConfig(id, 'chat')).toBeNull();
  }
});

it('keeps the configured default available if local discovery fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  expect((await chatModels())[0].id).toBe('ollama:qwen3:4b-instruct');
});
