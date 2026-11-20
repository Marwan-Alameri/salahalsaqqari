import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { RESET_CONFIRM_PHRASE } from './client-rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertOwner(supabase: any, userId: string) {
  for (const role of ['platform_owner', 'platform_admin', 'store_owner'] as const) {
    const { data } = await supabase.rpc('has_role', { _user_id: userId, _role: role });
    if (data === true) return;
  }
  throw new Error('هذه الأداة متاحة لمالك المتجر أو المنصة فقط');
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function listAll(storage: any, bucket: string, prefix = ''): Promise<string[]> {
  const { data, error } = await storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw new Error(`تعذر قراءة ملفات ${bucket}`);
  const out: string[] = [];
  for (const f of data ?? []) {
    const path = prefix ? `${prefix}/${f.name}` : f.name;
    if (f.id) out.push(path); else out.push(...await listAll(storage, bucket, path));
  }
  return out;
}

export const getResetPreview = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertOwner(context.supabase, context.userId);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const tables = ['orders', 'order_items', 'payment_receipts', 'credit_accounts', 'credit_ledger', 'credit_requests', 'whatsapp_logs', 'whatsapp_webhook_events', 'products', 'categories'] as const;
  const counts: Record<string, number> = {};
  for (const t of tables) { const { count } = await supabaseAdmin.from(t).select('*', { count: 'exact', head: true }); counts[t] = count ?? 0; }
  const { data: keep } = await supabaseAdmin.from('user_roles').select('user_id').in('role', ['platform_owner', 'platform_admin', 'store_owner']);
  const keepIds = [...new Set((keep ?? []).map(k => k.user_id))];
  const { data: users } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  counts['customer_accounts'] = (users?.users ?? []).filter(u => !keepIds.includes(u.id)).length;
  counts['receipt_files'] = (await listAll(supabaseAdmin.storage, 'receipts')).length;
  counts['product_image_files'] = (await listAll(supabaseAdmin.storage, 'product-images')).length;
  return { counts, keptAccounts: keepIds.length };
});

export const runClientReset = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(i => z.object({ purgeCatalog: z.boolean(), confirmation: z.string() }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.confirmation.trim() !== RESET_CONFIRM_PHRASE) throw new Error(`اكتب «${RESET_CONFIRM_PHRASE}» للتأكيد`);
    await assertOwner(context.supabase, context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: keep } = await supabaseAdmin.from('user_roles').select('user_id').in('role', ['platform_owner', 'platform_admin', 'store_owner']);
    const keepIds = new Set([...(keep ?? []).map(k => k.user_id), context.userId]);
    const { data: retained } = data.purgeCatalog ? { data: [] } : await supabaseAdmin.from('products').select('image_url');
    const { data: result, error } = await supabaseAdmin.rpc('reset_store_for_new_client', { _actor: context.userId, _purge_catalog: data.purgeCatalog });
    if (error) throw new Error(error.message);
    const receiptFiles = await listAll(supabaseAdmin.storage, 'receipts');
    const used = (retained ?? []).map(p => p.image_url ?? '').join(' ');
    const imageFiles = (await listAll(supabaseAdmin.storage, 'product-images')).filter(path => data.purgeCatalog || !used.includes(path));
    for (const [bucket, files] of [['receipts', receiptFiles], ['product-images', imageFiles]] as const) {
      for (let i = 0; i < files.length; i += 100) { const { error: e } = await supabaseAdmin.storage.from(bucket).remove(files.slice(i, i + 100)); if (e) throw new Error(`تعذر حذف ملفات ${bucket}`); }
    }
    const { data: users } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    let deletedUsers = 0;
    for (const u of users?.users ?? []) if (!keepIds.has(u.id)) { const { error: e } = await supabaseAdmin.auth.admin.deleteUser(u.id); if (!e) deletedUsers++; }
    return { ...(result as Record<string, number>), deletedUsers, receiptFiles: receiptFiles.length, imageFiles: imageFiles.length };
  });
