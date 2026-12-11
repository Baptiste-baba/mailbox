import { describe, expect, it } from 'vitest';
import { appleMailHtmlReply } from './fixtures/apple-mail-replies.ts';
import { gmailHtmlForward, quoteOnlyMail } from './fixtures/forwards.ts';
import {
  gmailEnglishHtmlReply,
  gmailEnglishPlainReply,
  gmailFrenchHtmlReply,
  gmailFrenchPlainReply,
} from './fixtures/gmail-replies.ts';
import { paddedPreheaderHtml } from './fixtures/invisible-padding.ts';
import { newsletterHtml } from './fixtures/newsletter.ts';
import { outlookFrenchPlainReply, outlookHtmlReply } from './fixtures/outlook-replies.ts';
import {
  mailSentFromIphone,
  mailWithoutHistory,
  plainMailWithDashSignature,
} from './fixtures/signatures.ts';
import {
  htmlWithVisibleAddress,
  meetingInvitationText,
  newsletterPlainText,
} from './fixtures/web-addresses.ts';
import { prepareMailText } from './prepare-mail-text.ts';

describe('prepareMailText', () => {
  it('keeps only the new part of a French Gmail text reply', () => {
    expect(prepareMailText({ text: gmailFrenchPlainReply, html: null })).toBe(
      'Bonjour Camille,\n\nLe rendez-vous de jeudi me convient parfaitement.\n\nCordialement,\nJulien',
    );
  });

  it('keeps only the new part of an English Gmail text reply', () => {
    expect(prepareMailText({ text: gmailEnglishPlainReply, html: null })).toBe(
      "Sounds good, let's meet Thursday.\n\nThanks,\nJulien",
    );
  });

  it('keeps only the new part of Gmail HTML replies', () => {
    expect(prepareMailText({ text: null, html: gmailFrenchHtmlReply })).toBe(
      'Bonjour Camille,\n\nJeudi me convient.',
    );
    expect(prepareMailText({ text: null, html: gmailEnglishHtmlReply })).toBe(
      'Thursday works for me.',
    );
  });

  it('keeps only the new part of Outlook and Apple Mail replies', () => {
    expect(prepareMailText({ text: outlookFrenchPlainReply, html: null })).toBe(
      'Bonjour,\n\nJe vous confirme la livraison pour lundi.\n\nBien à vous,\nPaul',
    );
    expect(prepareMailText({ text: null, html: outlookHtmlReply })).toBe(
      'Je vous confirme la livraison pour lundi.',
    );
    expect(prepareMailText({ text: null, html: appleMailHtmlReply })).toBe('Parfait, à demain.');
  });

  it('prefers the text version over the HTML one', () => {
    expect(prepareMailText({ text: 'Texte', html: '<p>Html</p>' })).toBe('Texte');
  });
});

describe('prepareMailText on other content', () => {
  it('removes the signature and the mobile footer', () => {
    expect(prepareMailText({ text: plainMailWithDashSignature, html: null })).toBe(
      'Bonjour,\n\nVoici le document demandé.\n\nJulien',
    );
    expect(prepareMailText({ text: mailSentFromIphone, html: null })).toBe(
      "Je suis en route, j'arrive dans dix minutes.",
    );
  });

  it('converts a newsletter that only has HTML into readable text without URLs', () => {
    const text = prepareMailText({ text: null, html: newsletterHtml });
    expect(text).toContain('Les nouveautés de novembre');
    expect(text).not.toMatch(/https?:\/\//);
  });

  it('removes the invisible padding of a preheader', () => {
    expect(prepareMailText({ text: null, html: paddedPreheaderHtml })).toBe(
      "Jusqu'à -40 % sur les vols d'hiver\n\nBonjour Alex,\n\nNos vols d'hiver sont en promotion jusqu'à dimanche.",
    );
  });

  it('leaves a mail without history unchanged', () => {
    expect(prepareMailText({ text: mailWithoutHistory, html: null })).toBe(mailWithoutHistory);
  });

  it('normalizes whitespace', () => {
    expect(prepareMailText({ text: '  Un   \n\n\n\n\nDeux  \n', html: null })).toBe('Un\n\nDeux');
  });

  it('returns an empty string for an empty body', () => {
    expect(prepareMailText({ text: null, html: null })).toBe('');
  });
});

describe('prepareMailText on web addresses', () => {
  it('replaces each web address of a text by its host', () => {
    expect(prepareMailText({ text: meetingInvitationText, html: null })).toBe(
      'Bonjour Camille,\n\nPour notre point de jeudi, le lien de la visio : [lien meet.example.com]\n\n' +
        "L'ordre du jour est sur [lien www.equipe.example.org].\n\nJulien",
    );
  });

  it('replaces the links of a text version, and leaves its mail addresses', () => {
    const text = prepareMailText({ text: newsletterPlainText, html: null });
    expect(text).toContain('Les nouveautés de novembre [lien news.example.com]');
    expect(text).toContain('Voir la promotion [lien click.news.example.com]');
    expect(text).toContain('Se désinscrire [lien click.news.example.com]');
    expect(text).toContain('contact@www.shop.example.com ou <mailto:aide@shop.example.com>.');
    expect(text).not.toMatch(/https?:\/\//);
  });

  it('replaces an address that an HTML mail shows as its text', () => {
    expect(prepareMailText({ text: null, html: htmlWithVisibleAddress })).toBe(
      "Si ce message ne s'affiche pas, ouvrez [lien news.example.com]",
    );
  });
});

describe('prepareMailText on forwards and hostile input', () => {
  it('keeps a Gmail HTML forward and a quote-only mail', () => {
    expect(prepareMailText({ text: null, html: gmailHtmlForward })).toContain(
      'Le devis est joint, validité trente jours.',
    );
    expect(prepareMailText({ text: quoteOnlyMail, html: null })).toContain(
      'Validité trente jours.',
    );
  });

  it('keeps the content of an Apple Mail forward with a comment', () => {
    const html =
      '<div>Voir ci-dessous</div><div>Début du message réexpédié :</div><blockquote type="cite"><div>Le contrat est signé.</div></blockquote>';
    expect(prepareMailText({ text: null, html })).toBe(
      'Voir ci-dessous\nDébut du message réexpédié :\nLe contrat est signé.',
    );
  });

  it('prepares pathological input quickly', () => {
    const inputs = [
      `${' '.repeat(80_000)}x`,
      `a${' \n'.repeat(60_000)}`,
      '>'.repeat(100_000),
      `Le 1 ${'wrote '.repeat(20_000)}`,
      'x'.repeat(100_000),
      'https://a.example/x '.repeat(10_000),
      'www.'.repeat(50_000),
      `<https://a${'\na'.repeat(60_000)}`,
      `https://a.example/${'('.repeat(50_000)}${')'.repeat(50_000)}`,
      'icihttps://a.'.repeat(15_000),
      '\u034F \u200C\u00AD'.repeat(50_000),
      'a\u200D'.repeat(100_000),
    ];
    const start = performance.now();
    for (const text of inputs) prepareMailText({ text, html: null });
    expect(performance.now() - start).toBeLessThan(500);
  });
});
