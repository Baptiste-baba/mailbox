import { describe, expect, it } from 'vitest';
import { dataOf, userTextOf } from '../testing/fixtures/prompt-text.ts';
import { SAMPLE_MESSAGES, SAMPLE_SUBJECT } from '../testing/fixtures/sample-thread.ts';
import {
  conversationSummaryRequest,
  conversationSummarySchema,
  readConversationSummary,
} from './conversation-summary.ts';

const SUMMARY = 'Paul Mercier propose de signer le bail du local et t’a envoyé le projet.';
const EXPECTED = 'Renvoie-lui le bail signé avant vendredi 11 décembre.';
const FULL_TEXT = `<resume>\n${SUMMARY}\n</resume>\n<a_toi>${EXPECTED}</a_toi>`;

describe('readConversationSummary', () => {
  it('reads the summary and what is expected of the owner', () => {
    expect(readConversationSummary(FULL_TEXT)).toEqual({
      summary: SUMMARY,
      expectedOfYou: EXPECTED,
      complete: true,
    });
  });

  it('reads a summary that expects nothing of the owner', () => {
    expect(readConversationSummary(`<resume>${SUMMARY}</resume>`)).toEqual({
      summary: SUMMARY,
      expectedOfYou: null,
      complete: true,
    });
    expect(readConversationSummary(`<resume>${SUMMARY}</resume><a_toi> </a_toi>`)).toMatchObject({
      expectedOfYou: null,
      complete: true,
    });
  });

  it('reads a text cut at any point without ever showing a tag', () => {
    for (let end = 0; end < FULL_TEXT.length; end++) {
      const draft = readConversationSummary(FULL_TEXT.slice(0, end));
      expect(SUMMARY.startsWith(draft.summary)).toBe(true);
      expect(draft.expectedOfYou === null || EXPECTED.startsWith(draft.expectedOfYou)).toBe(true);
      expect(`${draft.summary}${draft.expectedOfYou ?? ''}`).not.toContain('<');
    }
  });

  it('tells a text still open from a whole one', () => {
    expect(readConversationSummary(`<resume>${SUMMARY}`).complete).toBe(false);
    expect(readConversationSummary(`<resume>${SUMMARY}</resume><a_toi>Renvoie`).complete).toBe(
      false,
    );
    expect(readConversationSummary(SUMMARY)).toEqual({
      summary: '',
      expectedOfYou: null,
      complete: false,
    });
  });
});

describe('conversationSummarySchema', () => {
  it('bounds the summary and what is expected of the owner', () => {
    const valid = { summary: SUMMARY, expectedOfYou: null };
    expect(conversationSummarySchema.safeParse(valid).success).toBe(true);
    expect(conversationSummarySchema.safeParse({ ...valid, summary: '' }).success).toBe(false);
    const longSummary = { ...valid, summary: 'a'.repeat(701) };
    expect(conversationSummarySchema.safeParse(longSummary).success).toBe(false);
    const longExpected = { ...valid, expectedOfYou: 'a'.repeat(401) };
    expect(conversationSummarySchema.safeParse(longExpected).success).toBe(false);
  });
});

const INPUT = {
  subject: SAMPLE_SUBJECT,
  messages: SAMPLE_MESSAGES,
  omittedCount: 0,
  timeZone: 'Europe/Paris',
};

describe('conversationSummaryRequest', () => {
  it('gives the subject and every message to Claude as data only', () => {
    const request = conversationSummaryRequest(INPUT);
    const data = dataOf(userTextOf(request));
    expect(data).toContain(`<sujet>${SAMPLE_SUBJECT}</sujet>`);
    for (const message of SAMPLE_MESSAGES) {
      expect(data).toContain(`ref="${message.ref}"`);
      expect(data).toContain(message.text);
    }
    expect(request.system).not.toContain(SAMPLE_SUBJECT);
    expect(request.system).toBe(conversationSummaryRequest({ ...INPUT, subject: 'Autre' }).system);
  });

  it('tells Claude when the oldest messages were left out', () => {
    expect(userTextOf(conversationSummaryRequest(INPUT))).not.toContain('left out');
    const shortened = conversationSummaryRequest({ ...INPUT, omittedCount: 4 });
    expect(userTextOf(shortened)).toContain('left out for length (4 of them)');
  });
});
