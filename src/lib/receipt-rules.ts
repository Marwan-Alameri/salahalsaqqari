import { STORE } from "@/config/store";
import { z } from 'zod';
import { normalizeBankReference } from './payment';

export const receiptEvidenceSchema = z.object({
  status:z.string().nullable(), currency:z.string().nullable(), amountYer:z.number().nullable(),
  recipientNumber:z.string().nullable(), recipientName:z.string().nullable(),
  referenceNumber:z.string().nullable(), transferAt:z.string().nullable(),
  amount:z.number().finite().nullable().optional(), transactionType:z.string().nullable().optional(),
  documentType:z.enum(['final_receipt','transaction_statement','confirmation','balance','unknown']).nullable().optional(),
}).strict();
export type ReceiptEvidence = z.infer<typeof receiptEvidenceSchema>;
const canonicalName = (v:string) => v.replace(/[ةه]/g,'ه').replace(/[أإآ]/g,'ا').replace(/\s/g,'');
export function validateReceiptEvidence(e:ReceiptEvidence, order:{totalYer:number;createdAt:string;destination:string;recipientName:string;reference:string;now:number;method?:string;currency?:string;paymentAmount?:number}) {
  const bank=order.method==='kuraimi_account'||order.method==='kuraimi_sar';
  if(bank){if(e.documentType!=='transaction_statement'||!['Fund Transfer - Other Customer','Fund Transfer - Own Customer'].includes(e.transactionType??''))throw new Error('أرفق بيان عملية تحويل بنكي مكتملة، وليس الرصيد أو تأكيد التحويل');}
  else if(e.status !== 'PAID' || (e.transactionType && e.transactionType!=='Haseb Payment')) throw new Error('المطلوب سند حاسب نهائي PAID؛ شاشة تأكيد السداد ليست إثبات دفع');
  if(e.currency !== (order.currency??'YER') || (e.amount??e.amountYer) !== (order.paymentAmount??order.totalYer)) throw new Error('المبلغ أو العملة لا يطابقان السداد المثبت في الطلب');
  if(!order.destination || e.recipientNumber !== order.destination || !e.recipientName || canonicalName(e.recipientName)!==canonicalName(order.recipientName)) throw new Error(`اسم المستلم أو حسابه لا يطابق ${order.recipientName || STORE.name}`);
  if(!e.referenceNumber || normalizeBankReference(e.referenceNumber)!==order.reference) throw new Error('رقم المرجع المدخل لا يطابق السند');
  const time = e.transferAt ? Date.parse(e.transferAt) : NaN;
  if(!Number.isFinite(time) || time < Date.parse(order.createdAt) || time < order.now-30*60*1000 || time > order.now+60*1000) throw new Error('توقيت السند غير مطابق: يجب أن يكون بعد إنشاء الطلب وخلال 30 دقيقة');
}