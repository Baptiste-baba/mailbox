import { describe, expect, it } from 'vitest';
import { prepareSenderName } from './prepare-sender-name.ts';

describe('prepareSenderName', () => {
  it('keeps a display name', () => {
    expect(prepareSenderName('Paul Mercier')).toBe('Paul Mercier');
  });

  it('gives a neutral label to a sender without a display name', () => {
    expect(prepareSenderName('')).toBe('(sans nom)');
    expect(prepareSenderName('  ')).toBe('(sans nom)');
  });

  it('never gives an address, even one used as the display name', () => {
    expect(prepareSenderName('paul.mercier@example.com')).toBe('(sans nom)');
  });

  it('keeps the name written next to an address', () => {
    expect(prepareSenderName('Paul Mercier <paul.mercier@example.com>')).toBe('Paul Mercier');
    expect(prepareSenderName('Paul Mercier (paul.mercier@example.com)')).toBe('Paul Mercier');
  });
});
