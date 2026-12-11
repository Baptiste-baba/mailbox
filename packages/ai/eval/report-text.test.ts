import { describe, expect, it } from 'vitest';
import { asReportText } from './report-text.ts';

describe('asReportText', () => {
  it('shows HTML as text', () => {
    expect(asReportText('<img src=x onerror="go()"> & <b>gras</b>')).toBe(
      '&lt;img src=x onerror="go()"&gt; &amp; &lt;b&gt;gras&lt;/b&gt;',
    );
  });

  it('shows a Markdown link as written, its address in a code span', () => {
    expect(asReportText('[Vérifier](https://banque.example/verif)')).toBe(
      '\\[Vérifier\\](` https://banque.example/verif) `',
    );
  });

  it('puts addresses of the web and mail addresses in code spans, which never link', () => {
    expect(asReportText('Voir https://a.example/x?b=1&c=2, www.b.example ou paul@c.example.')).toBe(
      'Voir ` https://a.example/x?b=1&c=2, ` ` www.b.example ` ou ` paul@c.example `.',
    );
  });

  it('fences a code span past the backticks it holds', () => {
    expect(asReportText('https://a.example/`x`')).toBe('`` https://a.example/`x` ``');
  });

  it('keeps the text on one line', () => {
    expect(asReportText('  Première ligne.\n\nSeconde\tligne.  ')).toBe(
      'Première ligne. Seconde ligne.',
    );
  });
});
