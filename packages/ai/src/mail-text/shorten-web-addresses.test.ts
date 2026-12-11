import { describe, expect, it } from 'vitest';
import { shortenWebAddresses } from './shorten-web-addresses.ts';

describe('shortenWebAddresses', () => {
  it('replaces a web address by its host, and keeps the punctuation that ends the sentence', () => {
    expect(shortenWebAddresses('Le devis : https://devis.example.com/d/8812?token=x9.')).toBe(
      'Le devis : [lien devis.example.com].',
    );
    expect(shortenWebAddresses('(voir HTTPS://Docs.Example.com/guide), puis')).toBe(
      '(voir [lien docs.example.com]), puis',
    );
  });

  it('replaces an address without its scheme', () => {
    expect(shortenWebAddresses('Tout est sur www.example.org/aide!')).toBe(
      'Tout est sur [lien www.example.org]!',
    );
  });

  it('takes along the angle brackets a text version writes a link between', () => {
    expect(shortenWebAddresses('Voir la promotion <https://shop.example.com/promo?utm=abc>')).toBe(
      'Voir la promotion [lien shop.example.com]',
    );
  });
});

describe('shortenWebAddresses where an address meets the text around it', () => {
  it('replaces an address glued to the word before it', () => {
    expect(shortenWebAddresses('Cliquez icihttps://evil.example/x?token=abc')).toBe(
      'Cliquez ici[lien evil.example]',
    );
    expect(shortenWebAddresses('_https://evil.example/x')).toBe('_[lien evil.example]');
  });

  it('replaces an address that a text version wraps over lines between angle brackets', () => {
    expect(shortenWebAddresses('Voir <https://example.com/a/very/long\n  /path?x=1> ici')).toBe(
      'Voir [lien example.com] ici',
    );
  });

  it('keeps out of an address the marks around it, but a parenthesis it opened', () => {
    expect(shortenWebAddresses('*https://x.example.com*')).toBe('*[lien x.example.com]*');
    expect(shortenWebAddresses('Voir https://x.example.com…')).toBe('Voir [lien x.example.com]…');
    expect(shortenWebAddresses('(https://x.example.com/wiki/Foo_(bar)).')).toBe(
      '([lien x.example.com]).',
    );
  });
});

describe('shortenWebAddresses on what an address hides or only looks like', () => {
  it('names the host a browser would open, behind a look-alike address', () => {
    expect(shortenWebAddresses('https://banque.example.com@connexion.example.net/login')).toBe(
      '[lien connexion.example.net]',
    );
  });

  it('leaves mail addresses as they are, even with "www." in them', () => {
    const text =
      'Écris à contact@www.example.org, www.info@example.org ou <mailto:aide@example.org>.';
    expect(shortenWebAddresses(text)).toBe(text);
  });

  it('still hides an address whose host cannot be read', () => {
    expect(shortenWebAddresses('Clique ici : https://%%%/x')).toBe('Clique ici : [lien]');
  });
});
