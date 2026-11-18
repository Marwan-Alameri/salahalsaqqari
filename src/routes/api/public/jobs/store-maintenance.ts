import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';
import { z } from 'zod';

export const Route = createFileRoute('/api/public/jobs/store-maintenance')({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const authFailure = await authenticateCronRequest(request);
    if (authFailure) return authFailure;
    try {
      z.object({ kind: z.literal('maintenance') }).strict().parse(await request.json());
    } catch { return new Response('Invalid request', { status: 400 }); }
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: expired, error: expiryError } = await supabaseAdmin.rpc('expire_s_als_orders');
    if (expiryError) return new Response('Expiry unavailable', { status: 503 });
    const { error: recoveryError } = await supabaseAdmin.rpc('process_whatsapp_events');
    if (recoveryError) return new Response('Recovery unavailable', { status: 503 });
    // A single attempt bounds callback duration and excludes ambiguous/failed sends.
    const { data: logs, error: readError } = await supabaseAdmin.from('whatsapp_logs')
      .select('id').in('status', ['pending', 'blocked_template', 'configuration_error'])
      .lte('next_attempt_at', new Date().toISOString()).order('next_attempt_at').order('created_at').limit(1);
    if (readError) return new Response('Queue unavailable', { status: 503 });
    let sendStatus = 'empty';
    if (logs?.[0]) {
      const { error: deferError } = await supabaseAdmin.from('whatsapp_logs')
        .update({ next_attempt_at: new Date(Date.now() + 5 * 60 * 1000).toISOString() }).eq('id', logs[0].id);
      if (deferError) return new Response('Queue deferral unavailable', { status: 503 });
      const { sendWhatsAppLog } = await import('@/lib/whatsapp.server');
      try { sendStatus = await sendWhatsAppLog(logs[0].id, 1000); }
      catch (error) {
        console.error('Scheduled WhatsApp attempt failed', error);
        return new Response('Send unavailable; outcome recorded', { status: 503 });
      }
    }
    return Response.json({ expired, sendStatus });
  } } },
});