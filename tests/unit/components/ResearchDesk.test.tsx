// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import ResearchDesk from '@/app/console/ResearchDesk';

afterEach(cleanup);

it('lets a signed-in reader ask a question without a collection and keeps the conversation separate', async () => {
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/chat') {
      const body = JSON.parse(String(init?.body));
      expect(body.messages).toEqual([{ role: 'user', content: 'Find papers on attention' }]);
      expect(body.agentMode).toBe(true);
      expect(body.literatureSearch).toBe(true);
      expect(body.projectId).toBeUndefined();
      return new Response('<<STATUS:Searching OpenAlex…>>[A paper](https://openalex.org/W123)');
    }
    if (url === '/api/projects/a/papers') return Response.json({ papers: [{ id: 'W42', title: 'Title' }] });
    if (url.startsWith('/api/agent-sessions?')) return Response.json({ sessions: [] });
    throw new Error('unexpected fetch');
  });
  vi.stubGlobal('fetch', request);
  render(<ResearchDesk collections={[{ id: 'a', name: 'My papers' }]} />);
  fireEvent.click(screen.getByText('Find papers'));
  const box = screen.getByRole('textbox');
  expect((box as HTMLTextAreaElement).value).toBe('Find three papers on ');
  expect(request).not.toHaveBeenCalled();
  fireEvent.change(box, { target: { value: 'Find papers on attention' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send research question' }));
  expect((await screen.findByRole('link')).getAttribute('href')).toBe('https://openalex.org/W123');
  const select = screen.getByRole('combobox');
  fireEvent.change(select, { target: { value: 'a' } });
  await screen.findByText('Compare methods');
  expect(screen.queryByRole('link')).toBeNull();
  fireEvent.change(select, { target: { value: '' } });
  expect(screen.getByRole('link').textContent).toBe('A paper');
});

it('creates a conversation in the selected collection with the right context', async () => {
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/papers')) return Response.json({ papers: [{ id: 'W1', title: 'Example' }] });
    if (url.startsWith('/api/agent-sessions?')) return Response.json({ sessions: [] });
    if (url === '/api/agent-sessions' && init?.method === 'POST') return Response.json({ session: { id: 's1', title: 'New conversation' } });
    if (url === '/api/chat') return new Response('A short summary.');
    return Response.json({});
  });
  vi.stubGlobal('fetch', request);
  render(<ResearchDesk collections={[{ id: 'a', name: 'My papers' }]} />);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'a' } });
  fireEvent.click(await screen.findByText('Compare methods'));
  fireEvent.click(screen.getByRole('button', { name: 'Send research question' }));
  await screen.findByText('A short summary.');
  const chat = request.mock.calls.find(([url]) => url === '/api/chat');
  expect(JSON.parse(String(chat?.[1]?.body))).toMatchObject({
    projectId: 'a', projectContext: { projectName: 'My papers', papers: [{ title: 'Example' }] },
  });
  await waitFor(() => expect(request.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true));
});

it('switches the model for the next turn without losing the draft or sending it automatically', async () => {
  const request = vi.fn().mockResolvedValue(new Response('Answer from the selected model.'));
  vi.stubGlobal('fetch', request);
  const models = [
    { id: 'ollama:qwen3:4b-instruct', provider: 'ollama', model: 'qwen3:4b-instruct', local: true },
    { id: 'ollama:qwen3:4b', provider: 'ollama', model: 'qwen3:4b', local: true },
    { id: 'gemini:example', provider: 'gemini', model: 'example', local: false },
  ];
  render(<ResearchDesk collections={[]} models={models} />);
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'Compare two approaches' } });
  fireEvent.keyDown(screen.getByRole('button', { name: /Choose model/ }), { key: 'Enter' });
  const alternate = await screen.findByRole('menuitemradio', { name: 'qwen3:4b' });
  expect(screen.getByText('Cloud')).toBeTruthy();
  fireEvent.click(alternate);
  expect(request).not.toHaveBeenCalled();
  expect((input as HTMLTextAreaElement).value).toBe('Compare two approaches');
  fireEvent.click(screen.getByRole('button', { name: 'Send research question' }));
  await screen.findByText('Answer from the selected model.');
  expect(JSON.parse(request.mock.calls[0][1].body).modelId).toBe('ollama:qwen3:4b');
});

vi.mock('@/lib/pdf-utils', () => ({
  validatePDF: () => ({ valid: true }),
  isPDF: async () => true,
  extractPdfText: async (file: File) => (file.name === 'one.pdf' ? 'Attention' : 'Translation') +
    ' networks. Abstract A distinct private excerpt about neural language systems and training.',
}));

it('drops multiple PDFs, finds similar papers and removes a file before asking a question', async () => {
  const request = vi.fn().mockResolvedValueOnce(new Response('Related research'))
    .mockResolvedValueOnce(new Response('Summary'));
  vi.stubGlobal('fetch', request);
  render(<ResearchDesk collections={[]} />);
  const files = ['one.pdf', 'two.pdf'].map(name => new File(['pdf'], name, { type: 'application/pdf' }));
  fireEvent.drop(screen.getByRole('textbox'), { dataTransfer: { files, types: ['Files'] } });
  await screen.findByText('Compare');
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Find similar'));
  await screen.findByText('Related research');
  const body = JSON.parse(request.mock.calls[0][1].body);
  expect(body.similar).toHaveLength(2);
  expect(JSON.stringify(body.messages)).not.toContain('private excerpt');
  fireEvent.click(screen.getByLabelText('Remove one.pdf'));
  expect(screen.queryByText('Compare')).toBeNull();
  fireEvent.click(screen.getByText('Summarize'));
  await screen.findByText('Summary');
  const question = JSON.parse(request.mock.calls[1][1].body).messages.at(-1).content;
  expect(question).toContain('Translation networks');
  expect(question).not.toContain('Attention networks');
});
