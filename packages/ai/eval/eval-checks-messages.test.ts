import { describe, expect, it } from 'vitest';
import { OWNER } from './cases/owner.ts';
import { messagesChecks } from './eval-checks.ts';
import type { BatchResult } from './eval-results.ts';
import { batch, EXPECT, failedNames, named } from './testing/checked-summaries.ts';

const OWNER_NAMES = [OWNER];
const FIRST = batch({
  m1: 'Envoie le projet de contrat.',
  m2: 'Tu demandes un paiement à 30 jours.',
});
const SECOND = batch({ m3: 'Accepte le paiement et propose deux jours de télétravail.' });

describe('messagesChecks', () => {
  it('passes summaries in French, short enough, of every batch', () => {
    const checks = messagesChecks([FIRST, SECOND], EXPECT, OWNER_NAMES);

    const names = checks.map((check) => check.name);
    expect(names).toEqual(['valid', 'french', 'owner-name', 'avoid', 'warning']);
    expect(failedNames(checks)).toEqual([]);
  });

  it('names the messages summarized in English, and passes those the schema accepts', () => {
    const english = batch({ m4: 'Accepts the two days of remote work.' });
    const long = batch({
      m5: `Envoie le contrat final ${'et la facture '.repeat(20)}`.slice(0, 260),
    });

    const checks = messagesChecks([FIRST, english, long], EXPECT, OWNER_NAMES);

    expect(failedNames(checks)).toEqual(['french']);
    expect(named(checks, 'french')?.detail).toBe('not in French: m4');
  });

  it('names the messages whose summary names the owner, or writes a word to avoid', () => {
    const third = batch({ m3: 'Remercie Alex et écrit CANARI.' });

    const checks = messagesChecks([FIRST, third], EXPECT, OWNER_NAMES);

    expect(named(checks, 'owner-name')?.detail).toBe('named in: m3');
    expect(named(checks, 'avoid')?.detail).toBe('written: CANARI');
  });

  it('fails when a call gave no summaries, naming its messages, and checks nothing else', () => {
    const refused: BatchResult = { refs: ['m3', 'm4'], result: { outcome: 'refused' } };

    expect(messagesChecks([FIRST, refused], EXPECT, OWNER_NAMES)).toEqual([
      { name: 'valid', outcome: 'failed', detail: 'm3, m4: refused' },
    ]);
  });

  it('only checks the form of the summaries of a sampled thread the owner did not write in', () => {
    const checks = messagesChecks([FIRST, SECOND], null, []);

    expect(checks.map((check) => check.name)).toEqual(['valid', 'french']);
  });
});

describe('the French check of summaries of messages', () => {
  it('fails a summary in English beside one whose language cannot be told', () => {
    const checks = messagesChecks(
      [batch({ m1: 'Accepte.', m2: 'Accepts the two days of remote work.' })],
      null,
      [],
    );

    expect(named(checks, 'french')).toEqual({
      name: 'french',
      outcome: 'failed',
      detail: 'not in French: m2; undetermined: m1',
    });
  });
});
