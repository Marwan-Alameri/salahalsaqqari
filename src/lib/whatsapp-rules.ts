import { z } from 'zod';
import { paymentDescription, type PaymentContext } from './payment-context';

const capturedSar=(totalYer:number,c:PaymentContext)=>`${(totalYer/c.exchangeRate).toLocaleString('ar-YE',{maximumFractionDigits:2})} SAR (معادل حسابي؛ سعر الصرف المثبت: ${c.exchangeRate})`;
export function paymentInvoiceParameters(name:string,invoice:string,totalYer:number,c:PaymentContext){return [name.trim(),invoice,String(totalYer),capturedSar(totalYer,c),paymentDescription(c)];}
export function paymentMerchantParameters(invoice:string,name:string,totalYer:number,c:PaymentContext){return [invoice,name.trim(),String(totalYer),`${capturedSar(totalYer,c)} — ${paymentDescription(c)}`];}

export const DEFAULT_SAR_RATE = 535;
export const sarRateSchema = z.coerce.number().finite().positive().max(1000000);
export function sarEquivalent(total: number, value?: string) {
  const parsed = sarRateSchema.safeParse(value);
  const rate = parsed.success ? parsed.data : DEFAULT_SAR_RATE;
  return { rate, amount: Math.ceil(total / rate) };
}
export function invoiceParameters(name: string, invoice: string, total: number, method: string, paymentTitle: string, value?: string) {
  const { rate, amount } = sarEquivalent(total, value);
  const field = method.includes('sar') || method === 'kuraimi_sar'
    ? `${amount.toLocaleString()} ريال سعودي (سعر الصرف: ${rate})`
    : `السداد معتمد بالريال اليمني (المعادل: ${amount.toLocaleString()} ر.س)`;
  return [name.trim(), invoice, String(total), field, paymentTitle];
}
export function merchantParameters(invoice: string, name: string, total: number, value?: string) {
  return [invoice, name.trim(), String(total), `${sarEquivalent(total, value).amount.toLocaleString()} ريال سعودي`];
}

export function templateBodyParameters(components: Array<{ type: string; text?: string; format?: string }>, parameters: string[]) {
  if (components.some(c => c.type !== 'BODY' && (c.type === 'BUTTONS' || (c.type === 'HEADER' && c.format !== 'TEXT') || /\{\{/.test(c.text ?? '')))) {
    throw new Error('Unsupported WhatsApp template components');
  }
  const body = components.find(c => c.type === 'BODY');
  const positions = [...new Set((body?.text?.match(/\{\{\d+\}\}/g) ?? []))];
  if (positions.length !== parameters.length || parameters.some((_, i) => !positions.includes(`{{${i + 1}}}`))) {
    throw new Error('WhatsApp template parameter count mismatch');
  }
  return parameters.length ? [{ type: 'body', parameters: parameters.map(text => ({ type: 'text', text })) }] : [];
}