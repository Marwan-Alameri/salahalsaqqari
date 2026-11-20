import { describe, expect, it } from 'vitest';
import { isPlatformRole, protectOrderPhone } from '../lib/order-privacy';

describe('customer phone privacy', () => {
  it('recognizes the requested platform_owner role as a platform administrator', () => {
    expect(isPlatformRole('platform_owner')).toBe(true);
    expect(isPlatformRole('customer')).toBe(false);
  });
  for (const role of ['store_owner', 'store_manager', 'customer', 'credit_customer']) {
    it(`hides the phone from ${role}`, () => {
      expect(protectOrderPhone({ customer_phone: '700000000' }, role).customer_phone).toBeNull();
    });
  }
  for (const role of ['platform_admin', 'platform_owner']) {
    it(`allows ${role} to see the phone`, () => {
      expect(protectOrderPhone({ customer_phone: '700000000' }, role).customer_phone).toBe('700000000');
    });
  }
});