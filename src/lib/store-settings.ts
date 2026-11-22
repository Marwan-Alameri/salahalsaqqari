import { z } from 'zod';
import { COMMISSION_DEFAULTS } from './commission-rules';
import { STORE } from '@/config/store';
import guide1 from '@/assets/payment-instructions-1.jpg.asset.json';
import guide2 from '@/assets/payment-instructions-2.jpg.asset.json';
import guide3 from '@/assets/payment-instructions-3.jpg.asset.json';
import guide4 from '@/assets/payment-instructions-4.jpg.asset.json';

const url = z.string().refine(v => !v || /^https:\/\//.test(v) || /^\/(?!\/)/.test(v), 'استخدم رابط HTTPS أو صورة من الموقع');
const bool = z.enum(['true', 'false']);
const text = z.string().max(500);
export const settingSchemas = {
  accept_yer_for_sar_enabled: bool, accept_sar_for_yer_enabled: bool,
  wholesale_commission_low: z.coerce.number().finite().min(0).max(50),
  wholesale_commission_high: z.coerce.number().finite().min(0).max(50),
  wholesale_credit_extra: z.coerce.number().finite().min(0).max(50),
  retail_commission: z.coerce.number().finite().min(0).max(50),
  wholesale_commission_threshold: z.coerce.number().finite().positive().max(1000000000),
  wholesale_enabled: bool, retail_enabled: bool, sar_sales_enabled: bool, sar_show_yer: bool,
  store_name_ar: z.string().trim().min(1).max(100), store_name_en: text,
  store_description: text, logo_url: url, site_url: z.string().url().refine(v => v.startsWith('https://')),
  invoice_prefix: z.string().regex(/^[A-Z][A-Z0-9_]{0,15}-$/),
  reservation_minutes: z.coerce.number().int().min(1).max(1440),
  guide_images: z.string().transform(v => JSON.parse(v)).pipe(z.array(url).length(4)),
  banner_url: url, welcome_note: text, support_note: text,
  primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/), secondary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/), accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  font_family: z.enum(['Arial', 'Tahoma', 'Georgia', 'system-ui']),
  show_sar: bool, show_yer: bool, primary_currency: z.enum(['YER', 'SAR']),
  exchange_rate: z.coerce.number().finite().positive().max(1000000),
  haseb_enabled: bool, haseb_point_number: z.string().regex(/^\d{0,30}$/), haseb_point_name: text,
  kuraimi_yer_enabled: bool, kuraimi_yer_account: z.string().regex(/^\d{0,30}$/),
  kuraimi_sar_enabled: bool, kuraimi_sar_account: z.string().regex(/^\d{0,30}$/),
  account_holder_name: z.string().trim().min(1).max(100), credit_enabled: bool,
  contact_phone: text, whatsapp_phone: text, email: z.union([z.string().email(), z.literal('')]),
  branches: z.string().transform(v => JSON.parse(v)).pipe(z.array(z.object({ name: z.string().max(100), address: z.string().max(300) })).max(50)),
  merchant_alert_phones: z.string().transform(v => JSON.parse(v)).pipe(z.array(z.string().regex(/^\+?\d{9,15}$/)).max(10)),
  whatsapp_invoice_template: z.string().regex(/^[a-z][a-z0-9_]{0,99}$/),
  whatsapp_merchant_template: z.string().regex(/^[a-z][a-z0-9_]{0,99}$/),
  whatsapp_status_template: z.string().regex(/^[a-z][a-z0-9_]{0,99}$/),
  google_site_verification: text, opening_hours: text,
  merchant_whatsapp_phone: z.string().regex(/^(\+?\d{9,15})?$/), wholesale_delivery_mode: z.enum(['courier','free']),
} as const;
export type SettingKey = keyof typeof settingSchemas;
export const PRIVATE_SETTING_KEYS = ['contact_phone', 'whatsapp_phone', 'email', 'branches', 'merchant_alert_phones', 'whatsapp_invoice_template', 'whatsapp_merchant_template', 'whatsapp_status_template', 'merchant_phone', 'whatsapp_sending_paused', 'merchant_whatsapp_phone'] as const;
export const PUBLIC_SETTING_KEYS = Object.keys(settingSchemas).filter(key => !(PRIVATE_SETTING_KEYS as readonly string[]).includes(key));
export const SETTINGS_DEFAULTS: Record<SettingKey, string> = {
  accept_yer_for_sar_enabled:'true', accept_sar_for_yer_enabled:'false',
  ...COMMISSION_DEFAULTS,
  wholesale_enabled: 'false', retail_enabled: 'true', sar_sales_enabled: 'false', sar_show_yer: 'true',
  store_name_ar: STORE.name, store_name_en: STORE.nameEn, store_description: 'تسوق من محلات صلاح السقاري في تعز مع توصيل مجاني.',
  logo_url: STORE.logo, site_url: STORE.siteUrl, invoice_prefix: STORE.invoicePrefix, reservation_minutes: '30',
  guide_images: JSON.stringify([guide1.url, guide2.url, guide3.url, guide4.url]), banner_url: '',
  welcome_note: 'يا هلا فيك! مقاضيك لباب بيتك', support_note: 'بدعم وتشغيل منصة تكسيب للحلول الرقمية',
   primary_color: '#DE1A21', secondary_color: '#231F20', accent_color: '#FBBD17', font_family: 'Arial',
  show_sar: 'true', show_yer: 'true', primary_currency: 'YER', exchange_rate: '535',
  haseb_enabled: 'true', haseb_point_number: '', haseb_point_name: '', kuraimi_yer_enabled: 'true', kuraimi_yer_account: '',
  kuraimi_sar_enabled: 'false', kuraimi_sar_account: '', account_holder_name: STORE.name, credit_enabled: 'true',
  contact_phone: '', whatsapp_phone: '', email: '', branches: '[]', merchant_alert_phones: '[]',
  whatsapp_invoice_template: 's_als_order_invoice', whatsapp_merchant_template: 's_als_merchant_order_alert', whatsapp_status_template: 's_als_order_status_update',
  google_site_verification: '', opening_hours: '',
  merchant_whatsapp_phone: '', wholesale_delivery_mode: 'courier',
};
export function resolveSettings(rows: Array<{ key: string; value: string }>) {
  const raw = Object.fromEntries(rows.map(r => [r.key, r.value]));
  const aliases = { store_name_ar: 'store_name', exchange_rate: 'sar_exchange_rate', kuraimi_yer_account: 'bank_account_number' };
  const result = { ...SETTINGS_DEFAULTS };
  for (const key of Object.keys(settingSchemas) as SettingKey[]) {
    const value = raw[key] ?? raw[aliases[key as keyof typeof aliases]];
    if (!value) continue;
    try { if (settingSchemas[key].safeParse(value).success) result[key] = value; } catch { /* malformed JSON falls back */ }
  }
  return result;
}
export function validateSettings(rows: Array<{ key: string; value: string }>) {
  return rows.map(row => {
    if (!(row.key in settingSchemas)) throw new Error(`إعداد غير مسموح: ${row.key}`);
    const key = row.key as SettingKey;
    try { settingSchemas[key].parse(row.value.trim()); } catch { throw new Error(`قيمة غير صالحة: ${key}`); }
    return { key, value: row.value.trim(), is_public: PUBLIC_SETTING_KEYS.includes(key) };
  });
}
export function formatStoreAmount(totalYer: number, settings: Record<SettingKey, string>) {
  const yer = `${totalYer.toLocaleString('ar-YE')} ر.ي`;
  const sar = `${Math.ceil(totalYer / Number(settings.exchange_rate)).toLocaleString('ar-YE')} ر.س`;
  const parts = settings.primary_currency === 'SAR'
    ? [settings.show_sar === 'true' ? sar : '', settings.show_yer === 'true' ? yer : '']
    : [settings.show_yer === 'true' ? yer : '', settings.show_sar === 'true' ? sar : ''];
  return parts.filter(Boolean).join(' / ') || yer;
}
export function canManageSettings(role: string) { return role === 'platform_owner' || role === 'platform_admin' || role === 'store_owner'; }