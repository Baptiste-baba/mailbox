/**
 * The generations of summaries under way, one per thread at most: an opening of a thread being
 * summarized waits for its generation rather than pay for the same summaries twice. In memory, as
 * an api serves one user. A generation goes to its end whether its reader stays or not; only the
 * api stopping cuts it.
 */
export class ThreadGenerations {
  private readonly running = new Map<string, Promise<void>>();
  private readonly stopping = new AbortController();

  /** The end of the generation of this thread under way, if there is one. It never fails. */
  of(threadId: string): Promise<void> | undefined {
    return this.running.get(threadId);
  }

  /**
   * Starts `generate` as the generation of this thread, with the signal that cuts it when the api
   * stops, and gives its outcome; gives undefined, starting nothing, when the thread has one under
   * way. The thread is free again once it ends, however it ends.
   */
  start<T>(
    threadId: string,
    generate: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> | undefined {
    if (this.running.has(threadId)) {
      return undefined;
    }
    const generation = generate(this.stopping.signal);
    // Its outcome goes to the opening that started it: the others only wait for its end.
    const free = () => {
      this.running.delete(threadId);
    };
    this.running.set(threadId, generation.then(free, free));
    return generation;
  }

  /** Cuts the generations under way, and resolves once they have all ended. */
  async stop(): Promise<void> {
    this.stopping.abort();
    await Promise.all(this.running.values());
  }
}
