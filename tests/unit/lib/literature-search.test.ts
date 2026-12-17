import { expect, it, vi } from 'vitest';
import { GeminiLLM } from '@/lib/llm/gemini';
import { searchLiterature } from '@/lib/llm/literature-search';

const send = vi.fn();
vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() { return { startChat: () => ({ sendMessage: send }) }; }
  },
}));

it('passes real result fields and a reconstructed abstract into the research turn', async () => {
  const request = vi.fn().mockResolvedValue(Response.json({ results: [{
    id: 'https://openalex.org/W42', title: 'Paper', publication_year: 2020,
    abstract_inverted_index: { study: [1], A: [0] },
  }] }));
  vi.stubGlobal('fetch', request);
  send.mockResolvedValueOnce({ response: { functionCalls: () => [
    { name: 'search_literature', args: { query: 'reading & memory' } },
  ] } }).mockResolvedValueOnce({ response: { functionCalls: () => [], text: () => 'See [Paper](https://openalex.org/W42)' } });
  const llm = new GeminiLLM('test');
  let output = '';
  for await (const chunk of llm.chatStream([], 'Find papers', undefined, undefined, { searchLiterature }, true)) output += chunk;
  expect(new URL(request.mock.calls[0][0]).searchParams.get('search')).toBe('reading & memory');
  expect(send.mock.calls[1][0][0].functionResponse.response.works[0]).toMatchObject({
    url: 'https://openalex.org/W42', abstract: 'A study', year: 2020,
  });
  expect(output).toContain('[Paper](https://openalex.org/W42)');
});
