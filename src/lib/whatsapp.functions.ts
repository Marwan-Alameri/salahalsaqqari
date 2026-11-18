import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const sendPendingWhatsApp = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: owner, error } = await context.supabase.rpc('is_platform_admin', { _user: context.userId });
    if (error || !owner) throw new Error('Forbidden');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { sendWhatsAppLog } = await import('./whatsapp.server');
    const { data: logs, error: readError } = await supabaseAdmin.from('whatsapp_logs').select('id').in('status', ['pending','blocked_template','configuration_error']).order('created_at').limit(10);
    if (readError) throw readError;
    const results = [];
    for (const log of logs) {
      try { results.push({ id: log.id, status: await sendWhatsAppLog(log.id) }); }
      catch (error) { results.push({ id: log.id, status: 'error', error: error instanceof Error ? error.message : String(error) }); }
    }
    return results;
  });