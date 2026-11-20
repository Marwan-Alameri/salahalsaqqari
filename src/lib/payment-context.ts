import { z } from 'zod';
import { isUsableBankAccount } from './payment';

export type PaymentMethod = 'haseb' | 'kuraimi_account' | 'kuraimi_sar' | 'credit';
export const PAYMENT_LABELS: Record<PaymentMethod,string> = {haseb:'حاسب / بنك الكريمي',kuraimi_account:'حساب الكريمي اليمني — YER',kuraimi_sar:'حساب الكريمي السعودي — SAR',credit:'الشراء بالآجل المعتمد'};
export const paymentContextSchema=z.object({method:z.enum(['haseb','kuraimi_account','kuraimi_sar','credit']),currency:z.enum(['YER','SAR']),sourceCurrency:z.enum(['YER','SAR']),salesMode:z.enum(['retail','wholesale']),amount:z.number().finite().nonnegative(),exchangeRate:z.number().finite().positive(),destination:z.string(),recipientName:z.string()});
export type PaymentContext=z.infer<typeof paymentContextSchema>;
export function paymentAmount(totalYer:number,currency:string,rate:number){return currency==='SAR'?Math.ceil((totalYer/rate-1e-9)*100)/100:totalYer;}
type PaymentSettings={haseb_enabled:string;haseb_point_number:string;kuraimi_yer_enabled:string;kuraimi_yer_account:string;kuraimi_sar_enabled:string;kuraimi_sar_account:string;accept_yer_for_sar_enabled:string;accept_sar_for_yer_enabled:string};
export function availablePaymentMethods(mode:string,sourceCurrency:string,s:PaymentSettings):PaymentMethod[]{
  const methods:PaymentMethod[]=[];
  if(mode==='retail'&&s.haseb_enabled==='true'&&isUsableBankAccount(s.haseb_point_number))methods.push('haseb');
  if(s.kuraimi_yer_enabled==='true'&&isUsableBankAccount(s.kuraimi_yer_account)&&(sourceCurrency==='YER'||s.accept_yer_for_sar_enabled==='true'))methods.push('kuraimi_account');
  if(mode==='wholesale'&&s.kuraimi_sar_enabled==='true'&&isUsableBankAccount(s.kuraimi_sar_account)&&(sourceCurrency==='SAR'||s.accept_sar_for_yer_enabled==='true'))methods.push('kuraimi_sar');
  return methods;
}
export function legacyPaymentContext(o:{payment_method:string;total_yer:number;payment_destination?:string|null;payment_recipient_name?:string|null;store_context?:unknown;payment_context?:unknown}):PaymentContext {
  const parsed=paymentContextSchema.safeParse(o.payment_context);if(parsed.success)return parsed.data;
  const settings=o.store_context&&typeof o.store_context==='object'?o.store_context as Record<string,unknown>:{};
  const rate=Number(settings['exchange_rate']??settings['sar_exchange_rate']??535);
  return {method:o.payment_method==='credit'?'credit':o.payment_method==='haseb'?'haseb':'kuraimi_account',currency:'YER',sourceCurrency:'YER',salesMode:'retail',amount:o.total_yer,exchangeRate:Number.isFinite(rate)&&rate>0?rate:535,destination:o.payment_destination??'',recipientName:o.payment_recipient_name??''};
}
export function paymentDescription(c:PaymentContext){return `${PAYMENT_LABELS[c.method]} — ${c.amount.toLocaleString('ar-YE',{maximumFractionDigits:2})} ${c.currency}${c.method==='credit'?'':` — المستفيد: ${c.recipientName} — الحساب / النقطة: ${c.destination}`}`;}