import { describe, it, expect } from 'vitest';
import { modeHeaderLabel, deliveryLabel, merchantRecipients, RESET_CONFIRM_PHRASE } from '@/lib/client-rules';
describe('new client rules', () => {
  it('retail header label', () => expect(modeHeaderLabel('retail')).toBe('تجزئة تعز'));
  it('wholesale header label', () => expect(modeHeaderLabel('wholesale')).toBe('جملة تعز'));
  it('wholesale courier delivery', () => expect(deliveryLabel('wholesale', 'courier')).toBe('التوصيل عليك تحاسب مندوب التوصيل أنت'));
  it('wholesale free delivery', () => expect(deliveryLabel('wholesale', 'free')).toBe('التوصيل مجاناً'));
  it('retail stays free', () => expect(deliveryLabel('retail', 'courier')).toBe('التوصيل مجاناً'));
  it('settings merchant overrides legacy number', () => expect(merchantRecipients({ merchant_whatsapp_phone: '777111222', merchant_alert_phones: '[]' }, '776203550').phones).toEqual(['777111222']));
  it('warns when merchant phone missing', () => expect(merchantRecipients({ merchant_whatsapp_phone: '', merchant_alert_phones: '[]' }, null).warning).not.toBeNull());
  it('rejects invalid merchant phone', () => expect(merchantRecipients({ merchant_whatsapp_phone: '12ab', merchant_alert_phones: '[]' }).phones).toEqual([]));
  it('reset phrase', () => expect(RESET_CONFIRM_PHRASE).toBe('تهيئة لعميل جديد'));
});
