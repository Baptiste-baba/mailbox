import { describe, expect, it } from 'vitest';
import { formatPromptDate } from './prompt-date.ts';

const TUESDAY_MORNING = new Date(Date.UTC(2026, 11, 8, 8, 12));

describe('formatPromptDate', () => {
  it('writes the day, the date and the time in French, in the given time zone', () => {
    expect(formatPromptDate(TUESDAY_MORNING, 'Europe/Paris')).toBe('mardi 8 décembre 2026 à 09:12');
    expect(formatPromptDate(TUESDAY_MORNING, 'America/New_York')).toBe(
      'mardi 8 décembre 2026 à 03:12',
    );
  });

  it('gives the day of the time zone, which can differ from the one in UTC', () => {
    const earlyInUtc = new Date(Date.UTC(2026, 11, 8, 3, 5));
    expect(formatPromptDate(earlyInUtc, 'America/New_York')).toBe('lundi 7 décembre 2026 à 22:05');
  });
});
