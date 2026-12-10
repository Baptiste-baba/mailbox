import { setImmediate } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { CallLimiter } from './call-limiter.ts';

const signal = new AbortController().signal;

/** A call that starts when the limiter lets it and ends when the test says so. */
function heldCall(started: string[], name: string) {
  const end = Promise.withResolvers<string>();
  const call = () => {
    started.push(name);
    return end.promise;
  };
  return { call, end: () => end.resolve(name) };
}

describe('CallLimiter', () => {
  it('makes a third call wait until one of the first two ends', async () => {
    const limiter = new CallLimiter(2);
    const started: string[] = [];
    const [first, second, third] = ['a', 'b', 'c'].map((name) => heldCall(started, name));
    const runs = [first, second, third].map((held) => held && limiter.run(signal, held.call));
    await setImmediate();
    expect(started).toEqual(['a', 'b']);

    second?.end();
    await setImmediate();
    expect(started).toEqual(['a', 'b', 'c']);

    first?.end();
    third?.end();
    expect(await Promise.all(runs)).toEqual(['a', 'b', 'c']);
  });

  it('starts the waiting calls in the order they came', async () => {
    const limiter = new CallLimiter(1);
    const started: string[] = [];
    const held = ['a', 'b', 'c', 'd'].map((name) => heldCall(started, name));
    const runs = held.map(({ call }) => limiter.run(signal, call));
    for (const { end } of held) {
      end();
      await setImmediate();
    }
    await Promise.all(runs);
    expect(started).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('CallLimiter and a cut signal', () => {
  it('drops a waiting call whose signal is cut, without ever starting it', async () => {
    const limiter = new CallLimiter(1);
    const started: string[] = [];
    const [first, second, third] = ['a', 'b', 'c'].map((name) => heldCall(started, name));
    const leaving = new AbortController();
    const firstRun = first && limiter.run(signal, first.call);
    const secondRun = second && limiter.run(leaving.signal, second.call);
    const thirdRun = third && limiter.run(signal, third.call);

    leaving.abort();
    await expect(secondRun).rejects.toMatchObject({ name: 'AbortError' });
    first?.end();
    third?.end();
    await Promise.all([firstRun, thirdRun]);
    expect(started).toEqual(['a', 'c']);
  });

  it('refuses a call whose signal is already cut', async () => {
    const limiter = new CallLimiter(2);
    const started: string[] = [];
    const held = heldCall(started, 'a');

    await expect(limiter.run(AbortSignal.abort(), held.call)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(started).toEqual([]);
  });

  it('frees the place of a call that fails', async () => {
    const limiter = new CallLimiter(1);
    await expect(limiter.run(signal, () => Promise.reject(new Error('Down')))).rejects.toThrow();
    expect(await limiter.run(signal, () => Promise.resolve('next'))).toBe('next');
  });
});

async function* pieces(started: string[], name: string, count: number) {
  started.push(name);
  for (let index = 1; index <= count; index++) yield `${name}${index}`;
  return name;
}

describe('CallLimiter with a streamed call', () => {
  it('holds the place of a streamed call until its last piece is read', async () => {
    const limiter = new CallLimiter(1);
    const started: string[] = [];
    const streamed = limiter.stream(signal, () => pieces(started, 'a', 2));
    expect(await streamed.next()).toEqual({ value: 'a1', done: false });
    const next = limiter.run(signal, () => Promise.resolve(started.push('b')));

    expect(await streamed.next()).toEqual({ value: 'a2', done: false });
    await setImmediate();
    expect(started).toEqual(['a']);

    expect(await streamed.next()).toEqual({ value: 'a', done: true });
    await next;
    expect(started).toEqual(['a', 'b']);
  });

  it('frees the place of a streamed call left before its end', async () => {
    const limiter = new CallLimiter(1);
    const started: string[] = [];
    const streamed = limiter.stream(signal, () => pieces(started, 'a', 3));
    await streamed.next();
    await streamed.return('left');

    expect(await limiter.run(signal, () => Promise.resolve('next'))).toBe('next');
  });
});
