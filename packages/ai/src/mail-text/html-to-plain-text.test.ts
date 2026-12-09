import { describe, expect, it } from 'vitest';
import { appleMailHtmlReply } from './fixtures/apple-mail-replies.ts';
import { gmailHtmlForward } from './fixtures/forwards.ts';
import { gmailFrenchHtmlReply } from './fixtures/gmail-replies.ts';
import { newsletterHtml } from './fixtures/newsletter.ts';
import { htmlToPlainText } from './html-to-plain-text.ts';

describe('htmlToPlainText', () => {
  it('keeps the readable content of a layout-table newsletter and no address or tracking', () => {
    const text = htmlToPlainText(newsletterHtml);
    expect(text).toContain('Les nouveautés de novembre');
    expect(text).toContain('Voir la promotion');
    expect(text).toContain('Produit A');
    expect(text).toContain('18 €');
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toContain('track()');
    expect(text).not.toContain('color:red');
    expect(text).not.toContain('Logo');
  });

  it('does not wrap long lines', () => {
    const sentence = 'mot '.repeat(60).trim();
    expect(htmlToPlainText(`<p>${sentence}</p>`)).toBe(sentence);
  });

  it('keeps quotations as "> " lines so the text-level cut can remove history in one place', () => {
    const text = htmlToPlainText(gmailFrenchHtmlReply);
    expect(text).toContain('Jeudi me convient.');
    expect(text).toContain('> Pouvez-vous confirmer jeudi 14 h ?');
  });

  it('keeps the content of a Gmail forward', () => {
    expect(htmlToPlainText(gmailHtmlForward)).toContain(
      'Le devis est joint, validité trente jours.',
    );
  });

  it('prefixes an Apple Mail citation', () => {
    expect(htmlToPlainText(appleMailHtmlReply)).toContain('> On se voit demain ?');
  });
});
