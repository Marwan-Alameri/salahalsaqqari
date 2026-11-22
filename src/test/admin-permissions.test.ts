import { describe, expect, it } from 'vitest';
import { adminSections, canEditSetting, isPlatformAdmin, STORE_OWNER_SETTING_KEYS } from '@/lib/admin-permissions';
describe('administration access', () => {
  it('platform administrators have every section', () => {
    for (const role of ['platform_admin', 'platform_owner']) expect(adminSections(role)).toEqual(['orders','products','credit','reports','settings','whatsapp','users','reset']);
  });
  it('store owners have only store operational sections and restricted settings', () => expect(adminSections('store_owner')).toEqual(['orders','products','credit','reports','settings']));
  it('operational managers have only orders and products', () => expect(adminSections('store_manager')).toEqual(['orders','products']));
  it('customers have no administration sections', () => expect(adminSections('customer')).toEqual([]));
  it('store owners can edit only sales modes, currencies, payment acceptance, methods and beneficiary', () => {
    expect(STORE_OWNER_SETTING_KEYS).toEqual(['wholesale_enabled','retail_enabled','wholesale_delivery_mode','primary_currency','exchange_rate','show_yer','show_sar','sar_sales_enabled','sar_show_yer','accept_yer_for_sar_enabled','accept_sar_for_yer_enabled','haseb_enabled','haseb_point_number','haseb_point_name','kuraimi_yer_enabled','kuraimi_yer_account','kuraimi_sar_enabled','kuraimi_sar_account','account_holder_name','credit_enabled']);
    for (const key of STORE_OWNER_SETTING_KEYS) expect(canEditSetting('store_owner',key)).toBe(true);
  });
  it('store owners cannot edit hidden settings', () => {
    for (const key of ['retail_commission','store_name_ar','primary_color','merchant_whatsapp_phone','whatsapp_invoice_template','guide_images']) expect(canEditSetting('store_owner',key)).toBe(false);
  });
  it('operational managers cannot save any settings', () => {
    for (const key of STORE_OWNER_SETTING_KEYS) expect(canEditSetting('store_manager',key)).toBe(false);
  });
  it('only platform roles can use reset and role administration', () => {
    expect(isPlatformAdmin('platform_admin')).toBe(true); expect(isPlatformAdmin('platform_owner')).toBe(true);
    expect(isPlatformAdmin('store_owner')).toBe(false); expect(isPlatformAdmin('store_manager')).toBe(false);
  });
});