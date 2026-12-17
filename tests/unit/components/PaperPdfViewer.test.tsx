// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react';

// --- collaborators -----------------------------------------------------------
const cache = {
  isReady: true,
  stored: new Map<string, Blob>(),
  getCache: vi.fn(async (id: string) => cache.stored.get(id) ?? null),
  setCache: vi.fn(async (id: string, blob: Blob) => void cache.stored.set(id, blob)),
};
vi.mock('@/lib/pdfCache', () => ({ usePDFCache: () => cache }));

const upload = { existingPdfUrl: null as string | null, isCheckingUpload: false, upload: vi.fn() };
vi.mock('@/hooks/useWorkPdfUpload', () => ({ useWorkPdfUpload: () => upload }));

const approved = { sources: [] as any[], isLoading: false, primarySource: null as any, approveSource: vi.fn() };
vi.mock('@/hooks/useApprovedSources', () => ({ useApprovedSources: () => approved }));

vi.mock('@/lib/clarity', () => ({ trackEvent: vi.fn() }));
vi.mock('@/lib/polyfills', () => ({}));
vi.mock('@/lib/pdf-viewer/worker', () => ({ warmPdfWorker: vi.fn(), PDF_WORKER_SRC: '/worker.mjs' }));
vi.mock('./PdfUploadPrompt', () => ({ PdfUploadPrompt: () => null }));
vi.mock('@/components/pdf-viewer/PdfUploadPrompt', () => ({ PdfUploadPrompt: () => null }));
vi.mock('@/components/paper-details/PaperReferencesSection', () => ({ default: () => null }));

// The real viewer needs pdf.js and a canvas. What matters here is which URL it
// is given, when, and how often it re-renders.
const viewerRenders = vi.fn();
vi.mock('next/dynamic', () => ({
  default: () =>
    React.memo(function ViewerStub(props: { pdfUrl: string; onLoadSuccess?: () => void; initialPage?: number }) {
      viewerRenders(props);
      return (
        <div data-testid="viewer" data-url={props.pdfUrl} data-initial-page={props.initialPage}>
          <button onClick={props.onLoadSuccess}>viewer-loaded</button>
        </div>
      );
    }),
}));

import PaperPdfViewer from '@/components/pdf-viewer/PaperPdfViewer';

const PAPER = {
  id: 'https://openalex.org/W1',
  title: 'A Paper',
  doi: null,
  best_oa_location: { pdf_url: 'https://arxiv.org/pdf/1706.03762' },
  locations: [],
  authorships: [],
  topics: [],
} as any;
const PROXY = '/api/pdf-proxy?paperId=https%3A%2F%2Fopenalex.org%2FW1&pdfUrl=https%3A%2F%2Farxiv.org%2Fpdf%2F1706.03762';

const pdfResponse = () => new Response('%PDF-1.7', { status: 200, headers: { 'content-type': 'application/pdf' } });
let fetchMock: ReturnType<typeof vi.fn>;
let blobUrls = 0;

beforeEach(() => {
  cache.isReady = true;
  cache.stored.clear();
  cache.getCache.mockClear();
  cache.setCache.mockClear();
  upload.existingPdfUrl = null;
  upload.isCheckingUpload = false;
  approved.isLoading = false;
  approved.primarySource = null;
  approved.sources = [];
  viewerRenders.mockClear();
  localStorage.clear();
  blobUrls = 0;
  fetchMock = vi.fn(async () => pdfResponse());
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:pdf-${++blobUrls}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(cleanup);

describe('PaperPdfViewer: getting the PDF on screen', () => {
  it('shows a previously opened paper from IndexedDB without waiting for the source checks', async () => {
    // Regression: the cache was only consulted after two API round trips.
    cache.stored.set(PAPER.id, new Blob(['%PDF-cached']));
    upload.isCheckingUpload = true;
    approved.isLoading = true;

    render(<PaperPdfViewer paper={PAPER} />);

    const viewer = await screen.findByTestId('viewer');
    expect(viewer.getAttribute('data-url')).toBe('blob:pdf-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps showing the same cached copy once the checks finish (no reload)', async () => {
    cache.stored.set(PAPER.id, new Blob(['%PDF-cached']));
    upload.isCheckingUpload = true;
    const { rerender } = render(<PaperPdfViewer paper={PAPER} />);
    await screen.findByTestId('viewer');

    upload.isCheckingUpload = false;
    rerender(<PaperPdfViewer paper={PAPER} />);
    await act(async () => {});

    expect(screen.getByTestId('viewer').getAttribute('data-url')).toBe('blob:pdf-1');
    expect(blobUrls).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('starts downloading the likely source while the checks are still running, and reuses that request', async () => {
    upload.isCheckingUpload = true;
    approved.isLoading = true;
    const { rerender } = render(<PaperPdfViewer paper={PAPER} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0][0])).toBe(PROXY);
    expect(screen.queryByTestId('viewer')).toBeNull(); // source not confirmed yet

    upload.isCheckingUpload = false;
    approved.isLoading = false;
    rerender(<PaperPdfViewer paper={PAPER} />);

    const viewer = await screen.findByTestId('viewer');
    expect(viewer.getAttribute('data-url')).toMatch(/^blob:/);
    expect(fetchMock).toHaveBeenCalledTimes(1); // not downloaded twice
    // ...and stored for next time.
    expect(cache.setCache).toHaveBeenCalledTimes(1);
    expect(cache.setCache.mock.calls[0][0]).toBe(PAPER.id);
    expect(cache.setCache.mock.calls[0][1].size).toBe(8);
  });

  it('downloads the approved source when there is one, not the speculative guess', async () => {
    approved.primarySource = { id: 's', pdf_url: 'https://publisher.example/final.pdf', source_name: null, approved_at: '' };
    render(<PaperPdfViewer paper={PAPER} />);
    await screen.findByTestId('viewer');
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      '/api/pdf-proxy?paperId=https%3A%2F%2Fopenalex.org%2FW1&pdfUrl=https%3A%2F%2Fpublisher.example%2Ffinal.pdf',
    ]);
  });

  it('waits out a short rate limit instead of showing an error', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'retry-after': '2' } }))
      .mockResolvedValueOnce(pdfResponse());

    render(<PaperPdfViewer paper={PAPER} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('viewer')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });

    expect((await screen.findByTestId('viewer')).getAttribute('data-url')).toMatch(/^blob:/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('explains a persistent rate limit and retries on request, never handing the 429 to pdf.js', async () => {
    // Regression: the proxy URL was passed to pdf.js, which displayed
    // "Unexpected server response (429) while retrieving PDF".
    fetchMock.mockImplementation(async () => new Response('{}', { status: 429, headers: { 'retry-after': '60' } }));
    const onPdfLoaded = vi.fn();

    render(<PaperPdfViewer paper={PAPER} onPdfLoaded={onPdfLoaded} />);

    expect(await screen.findByText(/temporarily unavailable/i)).toBeTruthy();
    expect(screen.getByText(/about 60 seconds/i)).toBeTruthy();
    expect(screen.queryByTestId('viewer')).toBeNull();
    expect(onPdfLoaded).toHaveBeenCalled(); // loading skeleton is released

    fetchMock.mockImplementation(async () => pdfResponse());
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByTestId('viewer')).toBeTruthy();
    expect(screen.queryByText(/temporarily unavailable/i)).toBeNull();
  });

  it('falls back to pdf.js range loading when the whole-file download fails for another reason', async () => {
    // e.g. the response is too large for the hosting platform to return in one piece
    fetchMock.mockResolvedValueOnce(new Response('too large', { status: 500 }));
    render(<PaperPdfViewer paper={PAPER} />);
    expect((await screen.findByTestId('viewer')).getAttribute('data-url')).toBe(PROXY);
  });

  it('reports "no PDF" when the source is permanently unavailable', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"error":"Known Blocked Domain"}', { status: 400 }));
    const onNoPdf = vi.fn();
    render(<PaperPdfViewer paper={PAPER} onNoPdf={onNoPdf} />);
    await waitFor(() => expect(onNoPdf).toHaveBeenCalledWith(expect.objectContaining({ id: PAPER.id })));
    expect(screen.queryByTestId('viewer')).toBeNull();
  });
});

describe('PaperPdfViewer: keeping the viewer still', () => {
  it('does not re-render the viewer when the parent re-renders with new callbacks or reading progress', async () => {
    // Regression: every page change re-rendered the parent, which handed the
    // viewer new inline callbacks and a new initialPage, re-rendering it (and
    // every highlight layer) each time.
    cache.stored.set(PAPER.id, new Blob(['%PDF-cached']));
    const { rerender } = render(
      <PaperPdfViewer paper={PAPER} onPdfLoaded={() => {}} onPageChange={() => {}} initialPage={3} />,
    );
    await screen.findByTestId('viewer');
    const rendersBefore = viewerRenders.mock.calls.length;

    for (const page of [4, 5, 6]) {
      rerender(<PaperPdfViewer paper={PAPER} onPdfLoaded={() => {}} onPageChange={() => {}} initialPage={page} />);
    }

    expect(viewerRenders.mock.calls.length).toBe(rendersBefore);
    expect(screen.getByTestId('viewer').getAttribute('data-initial-page')).toBe('3');
  });

  it('still calls the latest onPdfLoaded and onPageChange', async () => {
    cache.stored.set(PAPER.id, new Blob(['%PDF-cached']));
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(<PaperPdfViewer paper={PAPER} onPdfLoaded={first} />);
    await screen.findByTestId('viewer');
    rerender(<PaperPdfViewer paper={PAPER} onPdfLoaded={latest} />);

    fireEvent.click(screen.getByText('viewer-loaded'));

    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
