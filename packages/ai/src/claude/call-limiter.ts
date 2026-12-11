// Each call holds a connection and its share of the account's rate limits: two at once keep a
// thread's two summaries in parallel without letting a burst of openings pile up on the NAS.
export const MAX_CONCURRENT_CLAUDE_CALLS = 2;

/** Lets at most `maxConcurrent` calls run at once; the others wait their turn, in order. */
export class CallLimiter {
  private running = 0;
  private readonly waiting: Array<() => void> = [];
  private readonly maxConcurrent: number;

  constructor(maxConcurrent: number) {
    this.maxConcurrent = maxConcurrent;
  }

  /** Runs `call` once its turn comes; a call whose signal is cut while it waits never starts. */
  async run<T>(signal: AbortSignal, call: () => Promise<T>): Promise<T> {
    await this.takeTurn(signal);
    try {
      return await call();
    } finally {
      this.endTurn();
    }
  }

  /** Like `run`, for a call read piece by piece: it holds its turn until it ends or is left. */
  async *stream<T, R>(signal: AbortSignal, call: () => AsyncGenerator<T, R>): AsyncGenerator<T, R> {
    await this.takeTurn(signal);
    try {
      return yield* call();
    } finally {
      this.endTurn();
    }
  }

  private takeTurn(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    if (this.running < this.maxConcurrent) {
      this.running++;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const start = () => {
        signal.removeEventListener('abort', leave);
        resolve();
      };
      const leave = () => {
        this.waiting.splice(this.waiting.indexOf(start), 1);
        reject(signal.reason);
      };
      this.waiting.push(start);
      signal.addEventListener('abort', leave, { once: true });
    });
  }

  private endTurn(): void {
    const next = this.waiting.shift();
    // The turn goes straight to the next call in line, so that no newcomer can take it first.
    if (next === undefined) this.running--;
    else next();
  }
}
