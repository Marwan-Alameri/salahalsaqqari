import { describe, it, expect } from 'vitest';
import { isUsableBankAccount, normalizeBankReference } from '@/lib/payment';

describe('payment rules', () => {
  it('keeps the user requested 000000 placeholder unavailable for bank transfers', () => {
    expect(isUsableBankAccount('000000')).toBe(false);
    expect(isUsableBankAccount('537353')).toBe(true);
  });
  it('canonicalizes the same bank operation reference before uniqueness checks', () => {
    expect(normalizeBankReference(' ab-١٢٣ ')).toBe('AB-123');
    expect(normalizeBankReference('AB-123')).toBe('AB-123');
  });
});