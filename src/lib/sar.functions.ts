import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { canManageSar } from './product-rules';
import { resolveSettings, validateSettings } from './store-settings';
import { z } from 'zod';

export const getSarAdmin = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: roles, error } = await context.supabase.from('user_roles').select('role').eq('user_id', context.userId);
  if (error || !canManageSar((roles ?? []).map(r => r.role))) throw new Error('لا تملك صلاحية صفحة الريال السعودي');
  const [settings, products] = await Promise.all([context.supabase.from('store_settings').select('key,value'), context.supabase.from('products').select('*').eq('pricing_currency', 'SAR').order('name')]);
  if (settings.error || products.error) throw new Error('تعذر تحميل إعدادات الريال السعودي');
  return { settings: resolveSettings(settings.data ?? []), products: products.data ?? [] };
});
export const saveSarSettings = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ enabled: z.boolean(), showYer: z.boolean(), rate: z.number().finite().positive().max(1000000) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: roles, error } = await context.supabase.from('user_roles').select('role').eq('user_id', context.userId);
    if (error || !canManageSar((roles ?? []).map(r => r.role))) throw new Error('لا تملك صلاحية إعدادات الريال السعودي');
    const rows = validateSettings([{ key: 'sar_sales_enabled', value: String(data.enabled) }, { key: 'sar_show_yer', value: String(data.showYer) }, { key: 'exchange_rate', value: String(data.rate) }]);
    const result = await context.supabase.rpc('save_store_settings', { _settings: rows });
    if (result.error) throw new Error('تعذر حفظ إعدادات الريال السعودي');
    return { ok: true };
  });