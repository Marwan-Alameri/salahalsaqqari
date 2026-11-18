import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { verifyWebhookRequest } from '@lovable.dev/webhooks-js';
import { z } from 'zod';
import type { Json } from '@/integrations/supabase/types';

const GATEWAY = 'https://connector-gateway.lovable.dev/whatsapp';
function headers() {
  const key = process.env['WHATSAPP_API_KEY'];
  const lovableKey = process.env['LOVABLE_API_KEY'];
  if (!key || !lovableKey) throw new Error('WhatsApp connection is not configured');
  return { Authorization: `Bearer ${lovableKey}`, 'X-Connection-Api-Key': key, 'Content-Type': 'application/json' };
}
async function provider(path: string, init?: RequestInit) {
  const response = await fetch(`${GATEWAY}${path}`, { ...init, headers: headers(), signal: AbortSignal.timeout(3000) });
  const body = await response.text();
  if (!response.ok) {
    console.error(`WhatsApp [${response.status}]: ${body}`);
    throw new Error(`WhatsApp [${response.status}]: ${body}`);
  }
  return JSON.parse(body);
}

export async function sendWhatsAppLog(id: string) {
  headers();
  const { data: pause, error: pauseError } = await supabaseAdmin.from('store_settings').select('value').eq('key', 'whatsapp_sending_paused').maybeSingle();
  if (pauseError) throw pauseError;
  if (pause?.value === 'true') throw new Error('WhatsApp account sending is paused');
  const { data: log, error } = await supabaseAdmin.from('whatsapp_logs').select('*').eq('id', id).single();
  if (error) throw error;
  if (!['pending', 'blocked_template', 'configuration_error'].includes(log.status)) return log.status;
  const templates = await provider('/message_templates?fields=name,status,language,components&limit=100');
  const template = templates.data?.find((item: { name: string; status: string }) => item.name === log.template && item.status === 'APPROVED');
  if (!template) {
    const { error: saveError } = await supabaseAdmin.from('whatsapp_logs').update({ status: 'blocked_template', send_error: { reason: 'Template is not approved' } }).eq('id', id);
    if (saveError) throw saveError;
    return 'blocked_template';
  }
  const parameters = z.array(z.string()).parse(log.parameters);
  const bodyComponent = template.components?.find((c: { type: string }) => c.type === 'BODY');
  const positions = [...new Set((bodyComponent?.text?.match(/\{\{\d+\}\}/g) ?? []))];
  if (positions.length !== parameters.length) throw new Error('WhatsApp template parameter count mismatch');
  let recipient = log.recipient.replace(/\D/g, '');
  if (/^7\d{8}$/.test(recipient)) recipient = `967${recipient}`;
  if (!/^\d{8,15}$/.test(recipient)) throw new Error('Invalid recipient number');
  const { data: claimed, error: claimError } = await supabaseAdmin.rpc('claim_whatsapp_send', { _id: id });
  if (claimError) throw claimError;
  if (!claimed) return 'already_claimed';
  let result;
  try {
    result = await provider('/messages', { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', to: recipient, type: 'template', template: { name: template.name, language: { code: template.language }, components: [{ type: 'body', parameters: parameters.map(text => ({ type: 'text', text })) }] } }) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // A transport timeout may happen after Meta accepted the request. Never resend blindly.
    const status = message.startsWith('WhatsApp [') ? 'failed' : 'unresolved';
    const { error: saveError } = await supabaseAdmin.from('whatsapp_logs').update({ status, send_error: { message } }).eq('id', id);
    if (saveError) throw saveError;
    throw err;
  }
  const messageId = result.messages?.[0]?.id;
  const { error: saveError } = await supabaseAdmin.from('whatsapp_logs').update({ provider_message_id: messageId ?? null, status: messageId ? 'accepted' : 'unresolved', send_error: messageId ? null : result }).eq('id', id);
  if (saveError) throw saveError;
  const { error: reconcileError } = await supabaseAdmin.rpc('process_whatsapp_events', { _message_id: messageId ?? undefined });
  if (reconcileError) throw reconcileError;
  return messageId ? 'accepted' : 'unresolved';
}

export async function recordNotifications(logs: Array<{ order_id: string; template: string; recipient: string; body: string; parameters: string[] }>) {
  const { data, error } = await supabaseAdmin.from('whatsapp_logs').insert(logs).select('id');
  if (error) throw error;
  await Promise.all(data.map(async log => {
    try { await sendWhatsAppLog(log.id); }
    catch (error) { console.error('WhatsApp notification pending or failed', error); }
  }));
}

export async function receiveWhatsApp(request: Request) {
  const secret = process.env['WHATSAPP_API_KEY'];
  if (!secret) return new Response('Not configured', { status: 503 });
  let payload: Json;
  try {
    const verified = await verifyWebhookRequest({ req: request, secret, maxBodyBytes: 4 * 1024 * 1024 });
    payload = z.record(z.string(), z.unknown()).parse(verified.payload) as Json;
  } catch { return new Response('Invalid signature or payload', { status: 401 }); }
  const deliveryId = request.headers.get('X-Lovable-Delivery')?.trim();
  const event = request.headers.get('X-Lovable-Event')?.trim();
  if (!deliveryId || !event) return new Response('Missing delivery headers', { status: 400 });
  const { error } = await supabaseAdmin.from('whatsapp_webhook_events').upsert({ delivery_id: deliveryId, event, payload }, { onConflict: 'delivery_id', ignoreDuplicates: true });
  if (error) return new Response('Inbox unavailable', { status: 503 });
  // Called on every delivery: fair, deferred batches recover unfinished work without starvation.
  const { error: processingError } = await supabaseAdmin.rpc('process_whatsapp_events');
  if (processingError) return new Response('Processing unavailable', { status: 503 });
  const { data: row, error: readError } = await supabaseAdmin.from('whatsapp_webhook_events').select('processed_at,processing_error').eq('delivery_id', deliveryId).single();
  if (readError) return new Response('Inbox unavailable', { status: 503 });
  if (!row.processed_at && row.processing_error !== 'Awaiting outbound message record') return new Response('Processing pending', { status: 503 });
  return new Response('ok');
}