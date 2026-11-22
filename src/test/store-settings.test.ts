import { describe, it, expect } from 'vitest';
import { SETTINGS_DEFAULTS, resolveSettings, validateSettings, formatStoreAmount, canManageSettings, PUBLIC_SETTING_KEYS } from '@/lib/store-settings';
describe('white label store settings', () => {
  it('preserves the store identity',()=>expect(SETTINGS_DEFAULTS.store_name_ar).toBe('محلات صلاح السقاري'));
  it('preserves the invoice prefix',()=>expect(SETTINGS_DEFAULTS.invoice_prefix).toBe('S_ALS-'));
  it('preserves the rate',()=>expect(SETTINGS_DEFAULTS.exchange_rate).toBe('535'));
  it('settlement defaults to YER',()=>expect(SETTINGS_DEFAULTS.primary_currency).toBe('YER'));
  it('defaults reservation to thirty minutes',()=>expect(SETTINGS_DEFAULTS.reservation_minutes).toBe('30'));
  it('accepts platform owners',()=>expect(canManageSettings('platform_owner')).toBe(true));
  it('accepts platform administrators',()=>expect(canManageSettings('platform_admin')).toBe(true));
  it('accepts store owners',()=>expect(canManageSettings('store_owner')).toBe(true));
  it('rejects order managers',()=>expect(canManageSettings('store_manager')).toBe(false));
  it('rejects customers',()=>expect(canManageSettings('customer')).toBe(false));
  it('keeps merchant contact private',()=>expect(PUBLIC_SETTING_KEYS).not.toContain('merchant_alert_phones'));
  it('preserves legacy payment settings',()=>expect(resolveSettings([{key:'bank_account_number',value:'3040506070'}]).kuraimi_yer_account).toBe('3040506070'));
  it('rejects zero exchange rates',()=>expect(()=>validateSettings([{key:'exchange_rate',value:'0'}])).toThrow());
  it('uses safe defaults for invalid settings',()=>expect(resolveSettings([{key:'exchange_rate',value:'bad'}]).exchange_rate).toBe('535'));
  it('rounds the Saudi equivalent upward',()=>expect(formatStoreAmount(22500,{...SETTINGS_DEFAULTS,show_yer:'false'})).toContain((43).toLocaleString('ar-YE')));
});