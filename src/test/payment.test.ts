import { describe, it, expect } from 'vitest';
import { isUsableBankAccount, normalizeBankReference } from '@/lib/payment';
import { invoiceParameters, merchantParameters, sarEquivalent, sarRateSchema, templateBodyParameters } from '@/lib/whatsapp-rules';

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

describe('SAR notification rules', () => {
  it('defaults to 535 and rounds 22500 upward to 43 SAR', () => {
    expect(sarEquivalent(22500)).toEqual({ rate: 535, amount: 43 });
  });
  it('uses the merchant saved rate rather than the default', () => {
    expect(sarEquivalent(22500, '600')).toEqual({ rate: 600, amount: 38 });
  });
  it('rejects zero, negative and nonfinite settings', () => {
    for (const value of ['0', '-1', 'Infinity', 'abc']) expect(sarRateSchema.safeParse(value).success).toBe(false);
  });
  it('falls back safely when legacy settings are invalid', () => {
    expect(sarEquivalent(22500, '-1')).toEqual({ rate: 535, amount: 43 });
  });
  it('puts SAR in parameter four and payment method in parameter five', () => {
    const p = invoiceParameters('مروان', 'S_ALS-1', 22500, 'kuraimi_sar', 'كريمي سعودي');
    expect(p).toHaveLength(5);
    expect(p[3]).toBe('43 ريال سعودي (سعر الصرف: 535)');
    expect(p[4]).toBe('كريمي سعودي');
  });
  it('keeps YER the approved settlement currency for existing methods', () => {
    expect(invoiceParameters('مروان', 'S_ALS-1', 22500, 'haseb', 'حاسب')[3]).toBe('السداد معتمد بالريال اليمني (المعادل: 43 ر.س)');
  });
  it('supplies four merchant template parameters', () => {
    expect(merchantParameters('S_ALS-1', 'مروان', 22500)).toEqual(['S_ALS-1', 'مروان', '22500', '43 ريال سعودي']);
  });
  it('rejects missing and noncontiguous provider template positions before sending', () => {
    expect(() => templateBodyParameters([{ type: 'BODY', text: '{{1}} {{2}} {{3}} {{4}} {{5}}' }], ['a','b','c','d'])).toThrow();
    expect(() => templateBodyParameters([{ type: 'BODY', text: '{{1}} {{3}}' }], ['a','b'])).toThrow();
    expect(templateBodyParameters([{ type: 'BODY', text: '{{1}} {{2}} {{3}} {{4}}' }], ['a','b','c','d'])[0]?.parameters).toHaveLength(4);
  });
});