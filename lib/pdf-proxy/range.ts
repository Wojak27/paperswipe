/**
 * HTTP byte ranges for serving a PDF that is already in memory.
 * pdf.js loads large documents with `Range: bytes=a-b` requests.
 */
export interface ByteRange {
  start: number;
  end: number; // inclusive
}

/**
 * Parse a single-range `Range` header against a file of `size` bytes.
 * Returns null when there is no usable range (absent, malformed or multi-range:
 * the caller should send the whole file), or 'unsatisfiable' for a well-formed
 * range that lies outside the file.
 */
export function parseRangeHeader(header: string | null | undefined, size: number): ByteRange | 'unsatisfiable' | null {
  if (!header) return null;
  const match = /^\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*$/i.exec(header);
  if (!match) return null;

  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return null;

  if (rawStart === '') {
    // Suffix range: the last N bytes.
    const length = Number(rawEnd);
    if (length === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - length), end: size - 1 };
  }

  const start = Number(rawStart);
  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  if (start >= size || start > end) return 'unsatisfiable';
  return { start, end };
}

export interface RangeResponse {
  status: 206 | 416;
  contentRange: string;
  body: ArrayBuffer | null;
}

/** Build the 206/416 response for `rangeHeader`, or null to send the whole file. */
export function sliceForRange(file: ArrayBuffer, rangeHeader: string | null | undefined): RangeResponse | null {
  const range = parseRangeHeader(rangeHeader, file.byteLength);
  if (range === null) return null;
  if (range === 'unsatisfiable') {
    return { status: 416, contentRange: `bytes */${file.byteLength}`, body: null };
  }
  return {
    status: 206,
    contentRange: `bytes ${range.start}-${range.end}/${file.byteLength}`,
    body: file.slice(range.start, range.end + 1),
  };
}
