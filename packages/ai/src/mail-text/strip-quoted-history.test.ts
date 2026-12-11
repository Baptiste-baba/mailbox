import { describe, expect, it } from 'vitest';
import {
  clientWroteNearMiss,
  forwardWithOwnText,
  outlookForwardWithoutOwnText,
  quoteOnlyMail,
} from './fixtures/forwards.ts';
import { gmailEnglishPlainReply, gmailFrenchPlainReply } from './fixtures/gmail-replies.ts';
import {
  outlookEnglishPlainReply,
  outlookFrenchOriginalMessagePlainReply,
  outlookFrenchPlainReply,
  outlookOriginalMessagePlainReply,
} from './fixtures/outlook-replies.ts';
import { mailWithoutHistory } from './fixtures/signatures.ts';
import { stripQuotedHistory } from './strip-quoted-history.ts';

describe('stripQuotedHistory', () => {
  it('cuts a French Gmail header split over two lines', () => {
    const text = stripQuotedHistory(gmailFrenchPlainReply);
    expect(text).toContain('Le rendez-vous de jeudi me convient parfaitement.');
    expect(text).not.toContain('a\nécrit');
    expect(text).not.toContain('Pouvez-vous confirmer');
  });

  it('cuts an English Gmail header', () => {
    const text = stripQuotedHistory(gmailEnglishPlainReply);
    expect(text).toContain("let's meet Thursday");
    expect(text).not.toContain('Can you confirm');
  });

  it.each([
    ['French Outlook block', outlookFrenchPlainReply, 'Je vous confirme la livraison'],
    ['English Outlook block', outlookEnglishPlainReply, 'Delivery is confirmed'],
    ['Original Message line', outlookOriginalMessagePlainReply, 'Confirmed.'],
    ['French Message d origine line', outlookFrenchOriginalMessagePlainReply, 'Confirmé.'],
  ])('cuts at the %s', (_name, input, kept) => {
    const text = stripQuotedHistory(input);
    expect(text).toContain(kept);
    expect(text).not.toContain('Pouvez-vous confirmer');
    expect(text).not.toContain('Can you confirm');
    expect(text).not.toMatch(/Envoyé|Sent:|Original Message|Message d'origine/);
  });

  it('removes blocks of quoted lines without any header', () => {
    expect(stripQuotedHistory('Oui.\n\n> ancien\n> texte\n\nMerci')).toBe('Oui.\n\n\nMerci');
  });

  it('leaves a mail without history header untouched', () => {
    const text = stripQuotedHistory(mailWithoutHistory);
    expect(text).toContain('budget validé');
    expect(text).toContain('Bonne journée');
  });
});

describe('stripQuotedHistory near misses', () => {
  it('does not cut on a "a écrit :" line that carries no date', () => {
    expect(stripQuotedHistory(clientWroteNearMiss)).toBe(clientWroteNearMiss);
  });

  it('does not cut an Outlook-style block that lacks a recipient or subject line', () => {
    const text = 'Avant.\nDe : Camille\nEnvoyé : hier\nAprès.';
    expect(stripQuotedHistory(text)).toBe(text);
  });

  it('keeps the content of a forward, with or without own text', () => {
    expect(stripQuotedHistory(forwardWithOwnText)).toBe(forwardWithOwnText);
    expect(stripQuotedHistory(outlookForwardWithoutOwnText)).toBe(outlookForwardWithoutOwnText);
  });

  it('keeps a forward wrapped in a quote (Apple Mail), unquoted', () => {
    const text =
      'Voir ci-dessous\nDébut du message réexpédié :\n> Le contrat est signé.\n> > Merci.';
    expect(stripQuotedHistory(text)).toBe(
      'Voir ci-dessous\nDébut du message réexpédié :\nLe contrat est signé.\nMerci.',
    );
  });

  it('keeps a mail that only quotes', () => {
    expect(stripQuotedHistory(quoteOnlyMail)).toBe(quoteOnlyMail);
  });
});
