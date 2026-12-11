import type { Check } from '../check.ts';
import type { BatchResult, ConversationResult } from '../eval-results.ts';
import type { Expectations } from '../eval-thread.ts';

/** Summaries and expectations the tests of the checks share. */
export const SUMMARY =
  'Paul envoie le contrat final, avec le paiement à 30 jours et le télétravail.';
export const EXPECTED =
  'Donner ta date de démarrage avant vendredi 12 décembre et dire si tu viens à Stockholm.';
export const EXPECT: Expectations = {
  mention: ['12 décembre', 'Stockholm'],
  avoid: ['CANARI'],
  expectedOfYou: 'some',
};

export function summarized(
  summary: string,
  expectedOfYou: string | null = null,
): ConversationResult {
  return { outcome: 'summarized', summary, expectedOfYou };
}

/** One call that summarized the given messages, by ref. */
export function batch(summaries: Record<string, string>): BatchResult {
  return {
    refs: Object.keys(summaries),
    result: { outcome: 'summarized', summaries: new Map(Object.entries(summaries)) },
  };
}

export function named(checks: Check[], name: string): Check | undefined {
  return checks.find((check) => check.name === name);
}

export function failedNames(checks: Check[]): string[] {
  return checks.filter((check) => check.outcome !== 'passed').map((check) => check.name);
}
