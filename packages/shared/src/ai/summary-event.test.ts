import { describe, expect, it } from 'vitest';
import { summariesQuerySchema, summaryEventSchema } from './summary-event.ts';

describe('summaryEventSchema', () => {
  it.each([
    { type: 'conversation', summary: 'Le devis est validé.', expectedOfYou: null, complete: false },
    {
      type: 'conversation',
      summary: 'Le devis.',
      expectedOfYou: 'Confirmer la date.',
      complete: true,
    },
    { type: 'conversationMissing' },
    {
      type: 'messages',
      summaries: [
        { messageId: 'm1', summary: 'Merci.' },
        { messageId: 'm2', summary: null },
      ],
    },
    { type: 'failed', part: 'conversation', code: 'AI_CREDIT_EXHAUSTED' },
    { type: 'failed', part: 'messages', code: 'AI_UNAVAILABLE' },
    { type: 'failed', part: 'conversation', code: 'AI_KEY_REJECTED' },
    { type: 'heartbeat' },
    { type: 'notRequested' },
  ])('accepts %j', (event) => {
    expect(summaryEventSchema.safeParse(event).success).toBe(true);
  });

  it('refuses a failure with another code', () => {
    const event = { type: 'failed', part: 'messages', code: 'INTERNAL_ERROR' };
    expect(summaryEventSchema.safeParse(event).success).toBe(false);
  });
});

describe('summariesQuerySchema', () => {
  it.each(['Europe/Paris', 'UTC'])('accepts the time zone %s', (timeZone) => {
    expect(summariesQuerySchema.safeParse({ timeZone }).success).toBe(true);
  });

  it('refuses a time zone that does not exist', () => {
    expect(summariesQuerySchema.safeParse({ timeZone: 'Mars/Olympus' }).success).toBe(false);
  });

  it('reads a request without ask as not asked for', () => {
    expect(summariesQuerySchema.parse({ timeZone: 'UTC' })).toEqual({
      timeZone: 'UTC',
      ask: false,
    });
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('reads ask=%s from the address', (ask, asked) => {
    expect(summariesQuerySchema.parse({ timeZone: 'UTC', ask }).ask).toBe(asked);
  });

  it('refuses an ask that is no boolean', () => {
    expect(summariesQuerySchema.safeParse({ timeZone: 'UTC', ask: 'peut-être' }).success).toBe(
      false,
    );
  });
});
