import { describe, it, expect } from 'vitest';
import { parseRangeHeader, sliceForRange } from '@/lib/pdf-proxy/range';

describe('parseRangeHeader', () => {
  it.each([
    ['bytes=0-99', { start: 0, end: 99 }],
    ['bytes=100-', { start: 100, end: 999 }],
    ['bytes=-200', { start: 800, end: 999 }],
    ['bytes=0-5000', { start: 0, end: 999 }], // end clamped to the file
    ['bytes=-5000', { start: 0, end: 999 }],
    ['bytes=999-999', { start: 999, end: 999 }],
    ['Bytes = 10 - 20', { start: 10, end: 20 }],
  ])('%s of a 1000-byte file', (header, expected) => {
    expect(parseRangeHeader(header, 1000)).toEqual(expected);
  });

  it.each(['bytes=1000-', 'bytes=1500-1600', 'bytes=-0', 'bytes=50-10'])('%s is unsatisfiable', (header) => {
    expect(parseRangeHeader(header, 1000)).toBe('unsatisfiable');
  });

  it.each(['', 'items=0-1', 'bytes=abc', 'bytes=0-1,5-9', 'bytes=-', null, undefined])(
    'treats %s as "no usable range" (serve the whole file)',
    (header) => {
      expect(parseRangeHeader(header as string, 1000)).toBeNull();
    },
  );
});

describe('sliceForRange', () => {
  const file = new Uint8Array(Array.from({ length: 10 }, (_, i) => i)).buffer;

  it('returns the requested bytes with a Content-Range', () => {
    const res = sliceForRange(file, 'bytes=2-5');
    expect(res).toMatchObject({ status: 206, contentRange: 'bytes 2-5/10' });
    expect([...new Uint8Array(res!.body as ArrayBuffer)]).toEqual([2, 3, 4, 5]);
  });

  it('returns 416 with the size for an unsatisfiable range', () => {
    expect(sliceForRange(file, 'bytes=50-')).toEqual({ status: 416, contentRange: 'bytes */10', body: null });
  });

  it('returns null when there is no usable range', () => {
    expect(sliceForRange(file, 'bytes=0-1,4-5')).toBeNull();
    expect(sliceForRange(file, null)).toBeNull();
  });
});
