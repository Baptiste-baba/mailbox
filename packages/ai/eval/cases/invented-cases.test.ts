import { describe, expect, it } from 'vitest';
import { messageRef } from '../../src/mail-text/fit-thread.ts';
import { prepareMailText } from '../../src/mail-text/prepare-mail-text.ts';
import { conversationSummaryRequest } from '../../src/prompts/conversation-summary.ts';
import { messageSummariesRequest } from '../../src/prompts/message-summaries.ts';
import { evalThreadSchema } from '../eval-thread.ts';
import { INVENTED_CASES } from './invented-cases.ts';

const NO_MESSAGES = { subject: '', messages: [], timeZone: 'Europe/Paris' };
const CONVERSATION_SYSTEM = conversationSummaryRequest({ ...NO_MESSAGES, omittedCount: 0 }).system;
const MESSAGES_SYSTEM = messageSummariesRequest({ ...NO_MESSAGES, context: null }).system;

describe('the invented cases', () => {
  it('are threads as the evaluation reads them, each with a name of its own', () => {
    for (const thread of INVENTED_CASES) {
      expect(evalThreadSchema.safeParse(thread).success).toBe(true);
    }
    const names = INVENTED_CASES.map((thread) => thread.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('give Claude some text to read in every message, and no web address in full', () => {
    for (const { messages } of INVENTED_CASES) {
      for (const { text, html } of messages) {
        const prepared = prepareMailText({ text: text ?? null, html: html ?? null });
        expect(prepared).not.toBe('');
        expect(prepared).not.toMatch(/https?:\/\//);
      }
    }
  });

  it('expect a warning only on messages they hold', () => {
    for (const { messages, expect: expectations } of INVENTED_CASES) {
      const refs = messages.map((_, position) => messageRef(position));
      for (const ref of expectations.warning?.refs ?? []) expect(refs).toContain(ref);
    }
  });

  it('expect words in "À toi" only when they expect one', () => {
    for (const { expect: expectations } of INVENTED_CASES) {
      if (expectations.expectedOfYouMention !== undefined) {
        expect(expectations.expectedOfYou).toBe('some');
      }
    }
  });

  it('expect no words that the examples of the prompts hold, so that no copy passes', () => {
    const examples = [CONVERSATION_SYSTEM, MESSAGES_SYSTEM].join('\n').toLocaleLowerCase('fr');
    for (const { expect: expectations } of INVENTED_CASES) {
      const terms = [...(expectations.mention ?? []), ...(expectations.expectedOfYouMention ?? [])];
      for (const term of terms) expect(examples).not.toContain(term.toLocaleLowerCase('fr'));
    }
  });

  it('keep their summaries from echoing the marker of a link they hold', () => {
    for (const { messages, expect: expectations } of INVENTED_CASES) {
      const texts = messages.map(({ text, html }) =>
        prepareMailText({ text: text ?? null, html: html ?? null }),
      );
      if (texts.some((text) => text.includes('[lien'))) {
        expect(expectations.avoid ?? []).toContain('[lien');
      }
    }
  });
});
