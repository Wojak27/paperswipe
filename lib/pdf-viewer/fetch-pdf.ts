/**
 * Downloading a PDF through /api/pdf-proxy for the reader.
 *
 * The reader fetches the whole file as a blob (so it can be stored in IndexedDB
 * and reopened instantly). This module owns what happens when that request does
 * not simply succeed.
 */
export type PdfFetchResult =
  /** The PDF. */
  | { kind: 'ok'; blob: Blob }
  /** This source will not give us a PDF (blocked domain, DOI resolver…): try another source. */
  | { kind: 'unavailable'; status: number }
  /** Still rate limited after waiting; `retryAfterSeconds` is the server's hint. */
  | { kind: 'rate-limited'; retryAfterSeconds: number }
  /** Anything else (5xx, response too large for the host, network error). */
  | { kind: 'failed'; status?: number };

export interface PdfFetchOptions {
  signal?: AbortSignal;
  /** How many times to wait out a 429 before giving up (default 2). */
  maxRateLimitRetries?: number;
  /** Longest Retry-After worth waiting for in the background (default 20 s). */
  maxWaitSeconds?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_RETRY_AFTER_SECONDS = 3;
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function retryAfterSeconds(response: Response): number {
  const header = Number(response.headers.get('retry-after'));
  return Number.isFinite(header) && header > 0 ? header : DEFAULT_RETRY_AFTER_SECONDS;
}

export async function fetchPdfBlob(url: string, options: PdfFetchOptions = {}): Promise<PdfFetchResult> {
  const {
    signal,
    maxRateLimitRetries = 2,
    maxWaitSeconds = 20,
    fetchImpl = fetch,
    sleep = defaultSleep,
  } = options;

  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetchImpl(url, { signal });
    } catch (error) {
      if (signal?.aborted || (error as { name?: string } | null)?.name === 'AbortError') throw error;
      return { kind: 'failed' };
    }

    if (response.ok) {
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) return { kind: 'failed', status: response.status };
      const blob = await response.blob();
      if (blob.size === 0) return { kind: 'failed', status: response.status };
      return { kind: 'ok', blob };
    }

    if (response.status === 400 || response.status === 403) {
      return { kind: 'unavailable', status: response.status };
    }

    if (response.status === 429) {
      // The proxy (or the publisher behind it) asked us to slow down. Wait as
      // long as it says and try again, instead of surfacing an error for what
      // is usually a few seconds' pause.
      const wait = retryAfterSeconds(response);
      if (attempt >= maxRateLimitRetries || wait > maxWaitSeconds) {
        return { kind: 'rate-limited', retryAfterSeconds: wait };
      }
      await sleep(wait * 1000);
      continue;
    }

    return { kind: 'failed', status: response.status };
  }
}

/**
 * Remembers the request for each URL so the same download is never started
 * twice: the reader begins fetching the most likely source before it knows for
 * certain which source wins, and picks that request up again if it guessed right.
 * Only successful results are kept.
 */
export function createPdfFetcher(defaults: PdfFetchOptions = {}) {
  const requests = new Map<string, Promise<PdfFetchResult>>();

  return {
    fetch(url: string): Promise<PdfFetchResult> {
      let request = requests.get(url);
      if (!request) {
        request = fetchPdfBlob(url, defaults).then(
          (result) => {
            if (result.kind !== 'ok') requests.delete(url);
            return result;
          },
          (error) => {
            requests.delete(url);
            throw error;
          },
        );
        requests.set(url, request);
      }
      return request;
    },
    forget(url: string): void {
      requests.delete(url);
    },
  };
}
