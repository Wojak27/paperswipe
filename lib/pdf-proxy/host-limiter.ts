/**
 * Per-host politeness for upstream PDF downloads.
 *
 * Each publisher host gets a token bucket: a short burst goes out immediately,
 * sustained traffic is spaced `refillMs` apart, and at most `maxConcurrent`
 * downloads run against one host at a time.
 *
 * This replaces a single global queue that ran every download for every user
 * one after another with a 2-4 s pause between them. That made a reader wait
 * for unrelated downloads (a small arXiv paper stuck ~30 s behind a 24 MB file
 * from another publisher) without being any gentler on an individual host.
 */
export interface HostLimiterOptions {
  /** Requests a host accepts back-to-back before spacing kicks in. */
  burst?: number;
  /** Time to earn one more request once the burst is spent. */
  refillMs?: number;
  /** Simultaneous downloads per host. */
  maxConcurrent?: number;
  /** Random extra delay (0..jitterMs) added to each wait. */
  jitterMs?: number;
  random?: () => number;
}

interface HostState {
  tokens: number;
  lastRefill: number;
  active: number;
  waiting: Array<() => void>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class HostLimiter {
  private readonly burst: number;
  private readonly refillMs: number;
  private readonly maxConcurrent: number;
  private readonly jitterMs: number;
  private readonly random: () => number;
  private readonly hosts = new Map<string, HostState>();

  constructor({ burst = 3, refillMs = 3000, maxConcurrent = 2, jitterMs = 1000, random = Math.random }: HostLimiterOptions = {}) {
    this.burst = burst;
    this.refillMs = refillMs;
    this.maxConcurrent = maxConcurrent;
    this.jitterMs = jitterMs;
    this.random = random;
  }

  /** Run `task` against `host`, waiting for a slot and a token first. */
  async run<T>(host: string, task: () => Promise<T>): Promise<T> {
    const state = this.stateFor(host);

    // 1. A concurrency slot, first come first served.
    if (state.active >= this.maxConcurrent) {
      await new Promise<void>((resolve) => state.waiting.push(resolve));
    } else {
      state.active++;
    }

    try {
      // 2. A token from the bucket.
      await this.takeToken(state);
      return await task();
    } finally {
      const next = state.waiting.shift();
      if (next) {
        next(); // hand the slot straight to the next waiter
      } else {
        state.active--;
      }
    }
  }

  private stateFor(host: string): HostState {
    let state = this.hosts.get(host);
    if (!state) {
      state = { tokens: this.burst, lastRefill: Date.now(), active: 0, waiting: [] };
      this.hosts.set(host, state);
    }
    return state;
  }

  private refill(state: HostState): void {
    const earned = Math.floor((Date.now() - state.lastRefill) / this.refillMs);
    if (earned <= 0) return;
    state.tokens = Math.min(this.burst, state.tokens + earned);
    // Keep the remainder so partial progress towards the next token is not lost,
    // unless the bucket is full (idle time does not bank extra credit).
    state.lastRefill = state.tokens === this.burst ? Date.now() : state.lastRefill + earned * this.refillMs;
  }

  private async takeToken(state: HostState): Promise<void> {
    for (;;) {
      this.refill(state);
      if (state.tokens > 0) {
        state.tokens--;
        return;
      }
      const untilNext = this.refillMs - (Date.now() - state.lastRefill);
      await sleep(Math.max(1, untilNext) + this.random() * this.jitterMs);
    }
  }
}
