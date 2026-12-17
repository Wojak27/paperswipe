import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HostLimiter } from '@/lib/pdf-proxy/host-limiter';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
});

/** A task that records when it started and finishes after `ms`. */
function tracker() {
  const started: Array<{ name: string; at: number }> = [];
  const t0 = Date.now();
  const task = (name: string, ms = 0) => async () => {
    started.push({ name, at: Date.now() - t0 });
    if (ms) await new Promise((r) => setTimeout(r, ms));
    return name;
  };
  return { started, task };
}
const limiter = (over = {}) => new HostLimiter({ burst: 3, refillMs: 3000, maxConcurrent: 2, jitterMs: 0, ...over });

describe('HostLimiter', () => {
  it('runs the first few requests to a host immediately', async () => {
    const { started, task } = tracker();
    const l = limiter();
    const results = await Promise.all([l.run('arxiv.org', task('a')), l.run('arxiv.org', task('b')), l.run('arxiv.org', task('c'))]);
    expect(results).toEqual(['a', 'b', 'c']);
    expect(started.map((s) => s.at)).toEqual([0, 0, 0]);
  });

  it('spaces out requests once the burst is used up', async () => {
    const { started, task } = tracker();
    const l = limiter();
    const all = Promise.all(['a', 'b', 'c', 'd', 'e'].map((n) => l.run('arxiv.org', task(n))));
    await vi.advanceTimersByTimeAsync(10_000);
    await all;
    expect(started.map((s) => [s.name, s.at])).toEqual([
      ['a', 0],
      ['b', 0],
      ['c', 0],
      ['d', 3000],
      ['e', 6000],
    ]);
  });

  it('never makes one host wait for another', async () => {
    // Regression: a single global queue made a small arXiv PDF wait ~30 s behind
    // someone else's 24 MB download from a different publisher.
    const { started, task } = tracker();
    const l = limiter({ burst: 1, maxConcurrent: 1 });
    const slow = l.run('ieeexplore.ieee.org', task('big', 30_000));
    const fast = l.run('arxiv.org', task('small'));
    await vi.advanceTimersByTimeAsync(1);
    await expect(fast).resolves.toBe('small');
    expect(started.find((s) => s.name === 'small')!.at).toBe(0);
    await vi.advanceTimersByTimeAsync(30_000);
    await slow;
  });

  it('limits concurrent downloads per host', async () => {
    const { started, task } = tracker();
    const l = limiter({ burst: 10, maxConcurrent: 2 });
    const all = Promise.all(['a', 'b', 'c'].map((n) => l.run('arxiv.org', task(n, 1000))));
    await vi.advanceTimersByTimeAsync(5000);
    await all;
    expect(started.map((s) => [s.name, s.at])).toEqual([
      ['a', 0],
      ['b', 0],
      ['c', 1000],
    ]);
  });

  it('refills the burst while idle', async () => {
    const { started, task } = tracker();
    const l = limiter();
    await Promise.all(['a', 'b', 'c'].map((n) => l.run('arxiv.org', task(n))));
    await vi.advanceTimersByTimeAsync(9000); // three tokens back
    await Promise.all(['d', 'e', 'f'].map((n) => l.run('arxiv.org', task(n))));
    expect(started.slice(3).map((s) => s.at)).toEqual([9000, 9000, 9000]);
  });

  it('frees the slot when a task throws', async () => {
    const l = limiter({ burst: 10, maxConcurrent: 1 });
    await expect(l.run('arxiv.org', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(l.run('arxiv.org', async () => 'ok')).resolves.toBe('ok');
  });

  it('adds jitter to waits when configured', async () => {
    const { started, task } = tracker();
    const l = new HostLimiter({ burst: 1, refillMs: 2000, maxConcurrent: 2, jitterMs: 1000, random: () => 0.5 });
    const all = Promise.all([l.run('h', task('a')), l.run('h', task('b'))]);
    await vi.advanceTimersByTimeAsync(5000);
    await all;
    expect(started[1].at).toBe(2500);
  });
});
