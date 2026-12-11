import { describe, expect, it } from 'vitest';
import {
  mailSentFromAndroid,
  mailSentFromIphone,
  mailSentFromIphoneEnglish,
  mailWithoutHistory,
  plainMailWithBareDashSignature,
  plainMailWithDashSignature,
} from './fixtures/signatures.ts';
import { stripSignature } from './strip-signature.ts';

describe('stripSignature', () => {
  it('cuts at a "-- " separator', () => {
    const text = stripSignature(plainMailWithDashSignature);
    expect(text).toContain('Voici le document demandé.');
    expect(text).not.toContain('Directeur technique');
  });

  it('cuts at a bare "--" separator', () => {
    const text = stripSignature(plainMailWithBareDashSignature);
    expect(text).toContain('Voici le document.');
    expect(text).not.toContain('Leroy');
  });

  it.each([
    ['French iPhone', mailSentFromIphone, /Envoy/],
    ['English iPhone', mailSentFromIphoneEnglish, /Sent from/],
    ['Android', mailSentFromAndroid, /Envoy/],
  ])('removes the %s footer', (_name, input, footer) => {
    const text = stripSignature(input);
    expect(text).not.toMatch(footer);
    expect(text.trim().length).toBeGreaterThan(0);
  });

  it('keeps a footer phrase that is not at the end', () => {
    const text = 'Envoyé de mon iPhone, désolé pour les fautes.\nSuite.';
    expect(stripSignature(text)).toBe(text);
  });

  it('leaves a mail without signature intact', () => {
    expect(stripSignature(mailWithoutHistory)).toBe(mailWithoutHistory);
  });
});
