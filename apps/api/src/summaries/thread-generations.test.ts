import { describe, expect, it } from 'vitest';
import { ThreadGenerations } from './thread-generations.ts';

/** A generation the test ends when it chooses, which records the signal it was given. */
function heldGeneration() {
  const { promise, resolve, reject } = Promise.withResolvers<number>();
  let signal: AbortSignal | undefined;
  const generate = (given: AbortSignal) => {
    signal = given;
    return promise;
  };
  return { generate, resolve, reject, signal: () => signal };
}

describe('ThreadGenerations', () => {
  it('starts nothing for a thread whose generation is under way', () => {
    const generations = new ThreadGenerations();
    generations.start('thread-a', heldGeneration().generate);
    let started = false;

    const second = generations.start('thread-a', () => {
      started = true;
      return Promise.resolve(0);
    });

    expect(second).toBeUndefined();
    expect(started).toBe(false);
    expect(generations.start('thread-b', () => Promise.resolve(0))).toBeDefined();
  });

  it('frees the thread once its generation ends, and gives its outcome to who started it', async () => {
    const generations = new ThreadGenerations();
    const held = heldGeneration();
    const made = generations.start('thread-a', held.generate);
    const end = generations.of('thread-a');

    held.resolve(3);

    expect(await made).toBe(3);
    await expect(end).resolves.toBeUndefined();
    expect(generations.of('thread-a')).toBeUndefined();
  });

  it('frees the thread once its generation fails, the failure going to who started it alone', async () => {
    const generations = new ThreadGenerations();
    const held = heldGeneration();
    const made = generations.start('thread-a', held.generate);
    const end = generations.of('thread-a');

    held.reject(new Error('Database down'));

    await expect(made).rejects.toThrow('Database down');
    await expect(end).resolves.toBeUndefined();
    expect(generations.of('thread-a')).toBeUndefined();
  });
});

describe('ThreadGenerations stopped', () => {
  it('cuts the generations under way, and waits for their end', async () => {
    const generations = new ThreadGenerations();
    const held = heldGeneration();
    const made = generations.start('thread-a', held.generate);
    let stopped = false;

    const stopping = generations.stop().then(() => {
      stopped = true;
    });
    await Promise.resolve();

    expect(held.signal()?.aborted).toBe(true);
    expect(stopped).toBe(false);
    held.resolve(0);
    await stopping;
    expect(await made).toBe(0);
  });
});
