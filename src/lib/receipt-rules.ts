import { STORE } from "@/config/store";
import { z } from 'zod';
import { normalizeBankReference } from './payment';

export const receiptEvidenceSchema = z.object({
  status:z.string().nullable(), currency:z.string().nullable(), amountYer:z.number().nullable(),
  recipientNumber:z.string().nullable(), recipientName:z.string().nullable(),
  referenceNumber:z.string().nullable(), transferAt:z.string().nullable(),
}).strict();
export type ReceiptEvidence = z.infer<typeof receiptEvidenceSchema>;
const canonicalName = (v:string) => v.replace(/[ةه]/g,'ه').replace(/[أإآ]/g,'ا').replace(/\s/g,'');
export function validateReceiptEvidence(e:ReceiptEvidence, order:{totalYer:number;createdAt:string;destination:string;recipientName:string;reference:string;now:number}) {
  if(e.status !== 'PAID') throw new Error('المطلوب سند نهائي PAID؛ شاشة تأكيد السداد ليست إثبات دفع');
  if(e.currency !== 'YER' || e.amountYer !== order.totalYer) throw new Error('المبلغ أو العملة لا يطابقان إجمالي الطلب بالريال اليمني');
  if(!order.destination || e.recipientNumber !== order.destination || !e.recipientName || canonicalName(e.recipientName)!==canonicalName(order.recipientName)) throw new Error(`اسم المستلم أو حسابه لا يطابق ${order.recipientName || STORE.name}`);
  if(!e.referenceNumber || normalizeBankReference(e.referenceNumber)!==order.reference) throw new Error('رقم المرجع المدخل لا يطابق السند');
  const time = e.transferAt ? Date.parse(e.transferAt) : NaN;
  if(!Number.isFinite(time) || time < Date.parse(order.createdAt) || time < order.now-30*60*1000 || time > order.now+60*1000) throw new Error('توقيت السند غير مطابق: يجب أن يكون بعد إنشاء الطلب وخلال 30 دقيقة');
}