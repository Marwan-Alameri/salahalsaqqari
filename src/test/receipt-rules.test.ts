import { describe,it,expect } from 'vitest';
import { validateReceiptEvidence, type ReceiptEvidence } from '@/lib/receipt-rules';

const now=Date.parse('2026-11-14T03:44:00Z');
const order={totalYer:1010,createdAt:'2026-11-14T03:20:00Z',destination:'537353',recipientName:'صلاح السقاري',reference:'59922647',now};
const evidence:ReceiptEvidence={status:'PAID',currency:'YER',amountYer:1010,recipientNumber:'537353',recipientName:'صلاح السقاري',referenceNumber:'59922647',transferAt:'2026-11-14T06:30:00+03:00'};
describe('receipt safeguards',()=>{
  it('accepts matching visible fields only for subsequent manual review',()=>expect(()=>validateReceiptEvidence(evidence,order)).not.toThrow());
  it('rejects prepayment confirmation screens',()=>expect(()=>validateReceiptEvidence({...evidence,status:'CONFIRM'},order)).toThrow('PAID'));
  it('requires the exact inclusive total',()=>expect(()=>validateReceiptEvidence({...evidence,amountYer:1000},order)).toThrow('المبلغ'));
  it('requires YER',()=>expect(()=>validateReceiptEvidence({...evidence,currency:'SAR'},order)).toThrow('العملة'));
  it('requires destination 537353',()=>expect(()=>validateReceiptEvidence({...evidence,recipientNumber:'537354'},order)).toThrow('المستلم'));
  it('requires the approved recipient name',()=>expect(()=>validateReceiptEvidence({...evidence,recipientName:'متجر آخر'},order)).toThrow('المستلم'));
  it('rejects mismatched references',()=>expect(()=>validateReceiptEvidence({...evidence,referenceNumber:'111'},order)).toThrow('المرجع'));
  it('rejects transfers before order creation',()=>expect(()=>validateReceiptEvidence({...evidence,transferAt:'2026-11-14T03:19:59Z'},order)).toThrow('توقيت'));
  it('rejects transfers older than 30 minutes',()=>expect(()=>validateReceiptEvidence({...evidence,transferAt:'2026-11-14T03:13:59Z'},{...order,createdAt:'2026-11-14T03:00:00Z'})).toThrow('30'));
  it('rejects the supplied genuine historical receipt for a new order',()=>expect(()=>validateReceiptEvidence({...evidence,amountYer:2000,transferAt:'2026-10-25T12:43:00+03:00'},{...order,totalYer:2000})).toThrow('توقيت'));
});