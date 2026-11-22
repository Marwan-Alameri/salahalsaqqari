export const STORE_OWNER_SETTING_KEYS = [
  'wholesale_enabled', 'retail_enabled', 'wholesale_delivery_mode',
  'primary_currency', 'exchange_rate', 'show_yer', 'show_sar', 'sar_sales_enabled', 'sar_show_yer',
  'accept_yer_for_sar_enabled', 'accept_sar_for_yer_enabled',
  'haseb_enabled', 'haseb_point_number', 'haseb_point_name',
  'kuraimi_yer_enabled', 'kuraimi_yer_account', 'kuraimi_sar_enabled', 'kuraimi_sar_account',
  'account_holder_name', 'credit_enabled',
] as const;

export function isPlatformAdmin(role: string) {
  return role === 'platform_owner' || role === 'platform_admin';
}
export function canEditSetting(role: string, key: string) {
  return isPlatformAdmin(role) || (role === 'store_owner' && (STORE_OWNER_SETTING_KEYS as readonly string[]).includes(key));
}
export function adminSections(role: string): string[] {
  if (isPlatformAdmin(role)) return ['orders', 'products', 'credit', 'reports', 'settings', 'whatsapp', 'users', 'reset'];
  if (role === 'store_owner') return ['orders', 'products', 'credit', 'reports', 'settings'];
  if (role === 'store_manager') return ['orders', 'products'];
  return [];
}