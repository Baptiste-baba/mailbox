import { describe, expect, it } from 'vitest';
import { isSameAddress } from './mail-address.ts';

describe('isSameAddress', () => {
  it('tells the same mailbox whatever the case of its address', () => {
    expect(isSameAddress('Alex@Studio.Example', 'alex@studio.example')).toBe(true);
  });

  it('tells two mailboxes apart', () => {
    expect(isSameAddress('alex@studio.example', 'alex.martin@studio.example')).toBe(false);
  });
});
