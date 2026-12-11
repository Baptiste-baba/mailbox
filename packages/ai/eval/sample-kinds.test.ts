import { describe, expect, it } from 'vitest';
import {
  type Candidate,
  type ContentFeatures,
  pickThreads,
  type SampledThread,
} from './sample-kinds.ts';

function candidate(id: string, shape: Partial<Candidate> = {}): Candidate {
  return {
    id,
    subject: `Sujet ${id}`,
    messageCount: 1,
    firstSender: `${id}@example.org`,
    htmlOnly: false,
    ...shape,
  };
}

const FRENCH_AND_LONG: ContentFeatures = {
  firstLanguage: 'french',
  lastTextLength: 900,
  ownerWrote: false,
};
// The owner wrote in it: a long one is a long conversation.
const OWNER_WROTE: ContentFeatures = { ...FRENCH_AND_LONG, ownerWrote: true };

function featuresFrom(known: Record<string, ContentFeatures>) {
  return (threadId: string) => Promise.resolve(known[threadId] ?? FRENCH_AND_LONG);
}

function picked(picks: SampledThread[]): [string, string][] {
  return picks.map(({ candidate: thread, name }) => [thread.id, name]);
}

describe('pickThreads', () => {
  it('takes a thread once, for the first kind it is of, the most recent first', async () => {
    const candidates = [
      candidate('a', { messageCount: 8, htmlOnly: true }),
      candidate('b', { htmlOnly: true }),
      candidate('c', { firstSender: 'newsletter@shop.example' }),
      candidate('d'),
    ];

    const picks = await pickThreads(candidates, featuresFrom({ a: OWNER_WROTE }));

    expect(picked(picks)).toEqual([
      ['a', 'long-conversation-1'],
      ['b', 'html-only-1'],
      ['c', 'newsletter-1'],
      ['d', 'single-1'],
    ]);
  });

  it('takes five threads of a kind at most, each from another sender', async () => {
    const long = { messageCount: 7 };
    const candidates = [
      candidate('a', long),
      candidate('b', { ...long, firstSender: 'a@example.org' }),
      ...['c', 'd', 'e', 'f', 'g'].map((id) => candidate(id, long)),
    ];
    const everyOneWrote = Object.fromEntries(candidates.map(({ id }) => [id, OWNER_WROTE]));

    const picks = await pickThreads(candidates, featuresFrom(everyOneWrote));

    expect(picked(picks)).toEqual([
      ['a', 'long-conversation-1'],
      ['c', 'long-conversation-2'],
      ['d', 'long-conversation-3'],
      ['e', 'long-conversation-4'],
      ['f', 'long-conversation-5'],
    ]);
  });
});

describe('pickThreads and the text of a thread', () => {
  it('tells a thread in English, and a very short one, by their text', async () => {
    const candidates = [candidate('a'), candidate('b', { messageCount: 2 }), candidate('c')];
    const features = featuresFrom({
      a: { ...FRENCH_AND_LONG, firstLanguage: 'english' },
      b: { ...FRENCH_AND_LONG, lastTextLength: 17 },
      c: { ...FRENCH_AND_LONG, lastTextLength: 0 },
    });

    const picks = await pickThreads(candidates, features);

    expect(picked(picks)).toEqual([
      ['a', 'english-1'],
      ['b', 'very-short-1'],
      ['c', 'single-1'],
    ]);
  });
});

describe('pickThreads and long conversations', () => {
  it('takes no long conversation the owner took no part in', async () => {
    const picks = await pickThreads([candidate('a', { messageCount: 9 })], featuresFrom({}));

    expect(picked(picks)).toEqual([]);
  });
});
