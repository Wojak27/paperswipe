import { expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/chat/route';
import { createSupabaseFake } from '../../helpers/supabase-fake';

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => createSupabaseFake({ projects: () => ({ data: { id: 'p' } }) }, { user: { id: 'u' } }).client,
  getAdminClient: () => { throw new Error('No automatic note writes'); },
}));

beforeEach(() => {
  vi.stubEnv('AI_CHAT_PROVIDER', 'ollama');
  vi.stubEnv('AI_CHAT_MODEL', 'qwen3:4b-instruct');
  vi.stubEnv('AI_TOOLS', 'auto');
});

const send = (args = {}) => POST(new NextRequest('http://localhost/api/chat', {
  method: 'POST',
  body: JSON.stringify({ agentMode: true, literatureSearch: true,
    messages: [{ role: 'user', content: 'Find papers about echolocation' }], ...args }),
}));

const answer = (message: object) => Response.json({ choices: [{ message }] });
const call = (name: string, args: object) => answer({ role: 'assistant', tool_calls: [
  { id: 'tool-1', type: 'function', function: { name, arguments: JSON.stringify(args) } },
] });

it('routes the welcome chat through the configured model and returns the tool result to it', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(call('search_literature', { query: 'echolocation' }))
    .mockResolvedValueOnce(Response.json({ results: [{ title: 'Echoes', id: 'https://openalex.org/W123' }] }))
    .mockResolvedValueOnce(answer({ content: 'Read [Echoes](https://openalex.org/W123).' }));
  vi.stubGlobal('fetch', request);
  const text = await (await send()).text();
  expect(request.mock.calls[0][0]).toBe('http://localhost:11434/v1/chat/completions');
  const first = JSON.parse(request.mock.calls[0][1].body);
  expect(first.model).toBe('qwen3:4b-instruct');
  expect(first.tools.map((t: {function: {name: string}}) => t.function.name)).toEqual(['search_literature']);
  expect(JSON.parse(request.mock.calls[2][1].body).messages.at(-1)).toMatchObject({
    role: 'tool', tool_call_id: 'tool-1', content: expect.stringContaining('Echoes'),
  });
  expect(text).toContain('[Echoes](https://openalex.org/W123)');
});

it('prioritizes relevant papers and only drafts notes pending user confirmation', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(call('save_note', { title: 'Note', content: 'Review evidence' }))
    .mockResolvedValueOnce(answer({ content: 'Ready to review.' }));
  vi.stubGlobal('fetch', request);
  const papers = Array.from({ length: 12 }, (_, i) => ({ title: i === 11 ? 'Echolocation' : 'Other', topics: [] }));
  const text = await (await send({ projectId: 'p', projectContext: { projectName: 'Test', papers } })).text();
  expect(JSON.parse(request.mock.calls[0][1].body).messages[0].content).toContain('Echolocation');
  expect(text).toContain('8 of 12');
  expect(text).toContain('<<PENDING_NOTE:{"title":"Note","content":"Review evidence"}>>');
});

it('reports a local outage without returning private provider details', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('private details')));
  const text = await (await send()).text();
  expect(text).toContain('local research model is unavailable');
  expect(text).not.toContain('private details');
});
