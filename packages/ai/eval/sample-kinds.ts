import type { Language } from './guess-language.ts';

/** A thread the sample may take, with what tells its kind from its structure alone. */
export type Candidate = {
  id: string;
  subject: string;
  messageCount: number;
  /** The address of the sender of its first message, lowercase. */
  firstSender: string;
  /** Every one of its messages has an HTML body and no text one. */
  htmlOnly: boolean;
};

/** What tells the kind of a thread from its messages: read only when its structure does not tell. */
export type ContentFeatures = {
  firstLanguage: Language;
  lastTextLength: number;
  /** The owner of the mailbox wrote one of its messages at least. */
  ownerWrote: boolean;
};

export type FeaturesOf = (threadId: string) => Promise<ContentFeatures>;

type SampleKind = {
  name: string;
  matches: (candidate: Candidate, featuresOf: FeaturesOf) => boolean | Promise<boolean>;
};

/** A thread taken into the sample, with the kind it was taken for. */
export type SampledThread = { candidate: Candidate; kind: string; name: string };

// Threads per kind: the six kinds make the thirty threads of the sample.
const PER_KIND = 5;
// A conversation of this many messages or more counts as long, when the owner takes part in it:
// their own messages are summarized as "Tu …", which the other kinds seldom hold.
const LONG_CONVERSATION = 6;
// A message whose prepared text is this short at most is very short: "Merci, bien reçu".
const VERY_SHORT_TEXT = 150;
// The addresses newsletters and notifications come from, by their first word.
const NEWSLETTER_SENDER =
  /^(no-?reply|newsletters?|news|info|infos|hello|bonjour|contact|marketing|digest|updates?|notifications?|team|equipe)([._+-]|@)/;

// In the order they pick: each kind takes from the threads the ones before it left.
const SAMPLE_KINDS: SampleKind[] = [
  {
    name: 'long-conversation',
    matches: async (thread, featuresOf) =>
      thread.messageCount >= LONG_CONVERSATION && (await featuresOf(thread.id)).ownerWrote,
  },
  { name: 'html-only', matches: (thread) => thread.htmlOnly },
  { name: 'newsletter', matches: (thread) => NEWSLETTER_SENDER.test(thread.firstSender) },
  {
    name: 'english',
    matches: async (thread, featuresOf) =>
      (await featuresOf(thread.id)).firstLanguage === 'english',
  },
  {
    name: 'very-short',
    matches: async (thread, featuresOf) => {
      const { lastTextLength } = await featuresOf(thread.id);
      return lastTextLength > 0 && lastTextLength <= VERY_SHORT_TEXT;
    },
  },
  { name: 'single', matches: (thread) => thread.messageCount === 1 },
];

/**
 * Picks the threads of the sample among the candidates, most recent first, by their structure, and
 * by their messages only for the language, the length and whether the owner wrote. Within a kind,
 * each thread comes from another sender: five issues of one newsletter would tell nothing more.
 */
export async function pickThreads(
  candidates: Candidate[],
  featuresOf: FeaturesOf,
): Promise<SampledThread[]> {
  const picks: SampledThread[] = [];
  const pickedIds = new Set<string>();
  for (const kind of SAMPLE_KINDS) {
    const senders = new Set<string>();
    for (const candidate of candidates) {
      if (senders.size === PER_KIND) break;
      if (pickedIds.has(candidate.id) || senders.has(candidate.firstSender)) continue;
      if (!(await kind.matches(candidate, featuresOf))) continue;
      senders.add(candidate.firstSender);
      pickedIds.add(candidate.id);
      picks.push({ candidate, kind: kind.name, name: `${kind.name}-${senders.size}` });
    }
  }
  return picks;
}
