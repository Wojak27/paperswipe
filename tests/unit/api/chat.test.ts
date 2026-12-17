import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createSupabaseFake, eqFilter } from '../../helpers/supabase-fake';

let userClient = createSupabaseFake();
let adminClient = createSupabaseFake();
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => userClient.client,
  getAdminClient: () => adminClient.client,
}));

const writeNoteContent = vi.fn();
vi.mock('@/lib/note-storage', () => ({
  writeNoteContent: (...a: unknown[]) => writeNoteContent(...a),
  projectNotePath: (userId: string, noteId: string) => `project-notes/${userId}/${noteId}.md`,
}));

// Capture what the route hands to the model, and let a test drive the tool.
const chatStream = vi.fn();
vi.mock('@/lib/llm/gemini', () => ({
  getGeminiLLM: () => ({ chatStream: (...a: unknown[]) => chatStream(...a) }),
}));

import { POST } from '@/app/api/chat/route';

const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/chat', { method: 'POST', body: JSON.stringify(body) }));

const messages = [
  { role: 'assistant', content: 'Welcome!' },
  { role: 'user', content: 'first question' },
  { role: 'assistant', content: 'first answer' },
  { role: 'user', content: 'Summarise this paper' },
];

const USER = { id: 'user-1', email: 'ada@example.com' };

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test');
  vi.stubEnv('AI_CHAT_PROVIDER', 'gemini');
  chatStream.mockReset();
  chatStream.mockImplementation(async function* () {
    yield 'Hello ';
    yield 'world';
  });
  writeNoteContent.mockReset();
  userClient = createSupabaseFake({}, { user: USER });
  adminClient = createSupabaseFake();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('POST /api/chat', () => {
  it('rejects anonymous callers before any model call', async () => {
    // Regression: the route was an open proxy to the paid LLM API.
    userClient = createSupabaseFake({}, { user: null });
    const res = await post({ messages });
    expect(res.status).toBe(401);
    expect(chatStream).not.toHaveBeenCalled();
  });

  it('rejects a body without a messages array', async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ messages: 'hi' })).status).toBe(400);
    expect((await post({ messages: [] })).status).toBe(400);
    expect(chatStream).not.toHaveBeenCalled();
  });

  it('streams the model output and drops the leading assistant greeting from history', async () => {
    const res = await post({ messages, pdfText: '[Page 1]\ntext' });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('Hello world');

    const [history, prompt, pdfText, , toolHandlers] = chatStream.mock.calls[0];
    expect(prompt).toBe('Summarise this paper');
    expect(pdfText).toBe('[Page 1]\ntext');
    expect(history).toEqual([
      { role: 'user', parts: [{ text: 'first question' }] },
      { role: 'model', parts: [{ text: 'first answer' }] },
    ]);
    // No project, so no note-saving tool.
    expect(toolHandlers).toBeUndefined();
  });

  it('reports a model failure inside the stream', async () => {
    chatStream.mockImplementation(async function* () {
      throw new Error('quota exceeded');
    });
    const res = await post({ messages });
    expect(await res.text()).toBe('Error generating response');
  });

  describe('saveNote tool', () => {
    it('is offered for a project the caller owns, and saves under their id', async () => {
      userClient = createSupabaseFake(
        { projects: (op) => ({ data: eqFilter(op, 'user_id') === USER.id ? { id: 'proj-1' } : null }) },
        { user: USER },
      );
      adminClient = createSupabaseFake({
        project_notes: (op) => (op.action === 'insert' ? { data: { id: 'note-9' } } : { data: null }),
      });

      await post({ messages, projectId: 'proj-1', agentMode: true });
      const toolHandlers = chatStream.mock.calls[0][4];
      expect(toolHandlers?.saveNote).toBeTypeOf('function');

      // The ownership check filtered on both the project and the caller.
      const check = userClient.opsFor('projects')[0];
      expect(eqFilter(check, 'id')).toBe('proj-1');
      expect(eqFilter(check, 'user_id')).toBe(USER.id);

      await expect(toolHandlers.saveNote('Title', 'Body')).resolves.toEqual({ success: true });
      expect(adminClient.opsFor('project_notes', 'insert')[0].values).toEqual({
        project_id: 'proj-1',
        user_id: USER.id,
        title: 'Title',
      });
      expect(writeNoteContent).toHaveBeenCalledWith('project-notes/user-1/note-9.md', 'Body');
    });

    it("is NOT offered for someone else's project", async () => {
      // Regression: any signed-in user could pass a victim's projectId and have
      // the service-role client insert notes into that project.
      userClient = createSupabaseFake({ projects: () => ({ data: null, error: { code: 'PGRST116' } }) }, { user: USER });

      const res = await post({ messages, projectId: 'victim-project', agentMode: true });

      expect(res.status).toBe(404);
      expect(chatStream).not.toHaveBeenCalled();
      expect(adminClient.ops).toHaveLength(0);
    });

    it('reports a failed insert to the model without leaking database details', async () => {
      userClient = createSupabaseFake({ projects: () => ({ data: { id: 'proj-1' } }) }, { user: USER });
      adminClient = createSupabaseFake({
        project_notes: () => ({ data: null, error: { message: 'duplicate key value violates unique constraint "x"' } }),
      });
      await post({ messages, projectId: 'proj-1' });
      const result = await chatStream.mock.calls[0][4].saveNote('T', 'B');
      expect(result).toEqual({ success: false, error: 'Failed to save note' });
    });
  });
});

it('falls back to indexed public papers when the OpenAlex budget is exhausted', async () => {
  userClient = createSupabaseFake({
    works: () => ({ data: [
      { id: 'W42', title: 'Search result', publication_year: 2020, abstract: 'An abstract.' },
      { id: 'upload-1', title: 'Upload' },
    ] }),
  }, { user: USER });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 429 })));
  await post({ messages, agentMode: true, literatureSearch: true });
  const result = await chatStream.mock.calls[0][4].searchLiterature('reading');
  expect(result.source).toBe('PaperSwipe');
  expect(result.works).toHaveLength(1);
  expect(result.works[0].url).toBe('https://openalex.org/W42');
});

it('validates PDF searches and sends only topic terms to OpenAlex without invoking the model', async () => {
  const seed = { terms: ['attention', 'networks'], opening: 'privateopening' };
  const request = vi.fn().mockResolvedValue(Response.json({ results: [{
    id: 'https://openalex.org/W42', title: 'Attention for language', publication_year: 2020,
    abstract_inverted_index: { networks: [0] },
  }] }));
  vi.stubGlobal('fetch', request);
  expect((await post({ messages, similar: Array(6).fill(seed) })).status).toBe(400);
  const response = await post({ messages, similar: [seed] });
  expect(await response.text()).toContain('[Attention for language](https://openalex.org/W42)');
  expect(request).toHaveBeenCalledTimes(1);
  expect(new URL(request.mock.calls[0][0]).searchParams.get('search')).toBe('attention networks');
  expect(request.mock.calls[0][0]).not.toContain(seed.opening);
  expect(chatStream).not.toHaveBeenCalled();
});
