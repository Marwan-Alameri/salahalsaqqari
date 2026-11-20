export const RESET_CONFIRM_PHRASE = 'تهيئة لعميل جديد';
export function modeHeaderLabel(mode: string | undefined) { return mode === 'wholesale' ? 'جملة تعز' : 'تجزئة تعز'; }
export function deliveryLabel(mode: string | undefined, wholesaleDelivery: string | undefined) {
  return mode === 'wholesale' && wholesaleDelivery !== 'free' ? 'التوصيل عليك تحاسب مندوب التوصيل أنت' : 'التوصيل مجاناً';
}
const valid = (p: string) => /^\+?\d{9,15}$/.test(p.trim());
/** Merchant recipients: Settings number first, then alert list, then legacy key only if nothing configured. */
export function merchantRecipients(cfg: { merchant_whatsapp_phone?: string; merchant_alert_phones?: string }, legacy?: string | null) {
  const primary = (cfg.merchant_whatsapp_phone ?? '').trim();
  let list: string[] = [];
  try { list = JSON.parse(cfg.merchant_alert_phones || '[]'); } catch { list = []; }
  const configured = [primary, ...list].filter(Boolean);
  const source = configured.length ? configured : [legacy ?? ''].filter(Boolean);
  const phones = [...new Set(source.map(p => p.trim()))];
  return { phones: phones.filter(valid), warning: !phones.length ? 'رقم واتساب التاجر غير مضبوط في الإعدادات' : phones.some(p => !valid(p)) ? 'رقم واتساب التاجر في الإعدادات غير صالح' : null };
}
