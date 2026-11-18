import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getCreditData, manageCredit, listUsers } from '@/lib/store.functions';
import { Button } from '@/components/ui/button';

export function CreditPanel({ role = 'customer' }: { role?: string }) {
 const platform = ['platform_owner','platform_admin'].includes(role);
 const owner = platform || role === 'store_owner';
 const [userId,setUserId]=useState(''); const [amount,setAmount]=useState(''); const [reference,setReference]=useState('');
 const {data,refetch,error}=useQuery({queryKey:['credit-statement'],queryFn:()=>getCreditData(),refetchInterval:5000,refetchIntervalInBackground:true});
 const {data:users=[]}=useQuery({queryKey:['users-list'],queryFn:()=>listUsers(),enabled:owner,refetchInterval:5000});
 const who=(id:string)=>{const u=users.find(x=>x.id===id);return u?`#${u.customerNumber??'—'} — ${u.name||'بدون اسم'} — ${u.email}`:'عميل';};
 const run=async(action:'request'|'approve'|'reject'|'disable'|'repay',id=userId,requestId?:string)=>{try{if(action==='repay'&&!window.confirm('هل تأكدت من وصول هذه الدفعة النقدية فعلياً؟'))return; await manageCredit({data:{userId:id,action,amount:Number(amount),reference,requestId}});toast.success('تم تسجيل العملية');refetch();}catch(e){toast.error(e instanceof Error?e.message:'تعذر التسجيل');}};
 return <section className="space-y-4 text-sm">
 <h2 className="font-bold">الحسابات الآجلة وكشف الحساب</h2>
 {error&&<p className="text-destructive">تعذر تحميل كشف الحساب</p>}
 {owner&&<div className="grid gap-2 sm:grid-cols-2">
 <select aria-label="اختر العميل" value={userId} onChange={e=>setUserId(e.target.value)} className="border border-input bg-background p-2 rounded-md"><option value="">— اختر العميل المسجّل —</option>{users.map(u=><option key={u.id} value={u.id}>{who(u.id)}</option>)}</select>
 <input aria-label="السقف أو مبلغ السداد" type="number" min="1" placeholder="السقف أو مبلغ السداد بالريال" value={amount} onChange={e=>setAmount(e.target.value)} className="border border-input bg-background p-2 rounded-md"/>
 <Button variant="outline" onClick={()=>run('request')}>طلب اعتماد سقف مقترح</Button>
 {platform&&<><Button onClick={()=>run('approve')}>اعتماد السقف النهائي</Button><Button variant="outline" onClick={()=>run('disable')}>تعطيل الشراء بالآجل</Button><input aria-label="مرجع السداد النقدي" placeholder="مرجع السداد النقدي" value={reference} onChange={e=>setReference(e.target.value)} className="border border-input bg-background p-2 rounded-md"/><Button onClick={()=>run('repay')}>تأكيد دفعة نقدية</Button></>}
 </div>}
 {data?.requests.filter(r=>r.status==='pending').map(r=><div key={r.id} className="border-b border-border py-2 space-y-2"><p>{who(r.user_id)}</p><p>السقف المقترح: {r.proposed_limit_yer.toLocaleString()} ريال</p>{platform&&<div className="flex gap-2"><Button variant="outline" onClick={()=>{setUserId(r.user_id);setAmount(String(r.proposed_limit_yer));}}>اختيار العميل والسقف</Button><Button onClick={()=>run('approve',r.user_id,r.id)}>اعتماد السقف المدخل</Button><Button variant="destructive" onClick={()=>run('reject',r.user_id,r.id)}>رفض</Button></div>}</div>)}
 {data?.accounts.map(a=>{const entries=data.ledger.filter(l=>l.user_id===a.user_id);const debt=entries.reduce((sum,l)=>sum+(l.entry_type==='DEBIT'?l.amount_yer:-l.amount_yer),0);return <div key={a.user_id} className="border-b border-border py-2"><p className="font-bold">{owner?who(a.user_id):''}</p><p>{a.is_active?'معتمد':'غير مفعّل'} — السقف: {a.credit_limit_yer.toLocaleString()} ريال — الدين: {debt.toLocaleString()} ريال — المتاح: {Math.max(0,a.credit_limit_yer-debt).toLocaleString()} ريال</p></div>;})}
 <div className="overflow-x-auto"><table className="w-full text-right text-xs"><thead><tr><th className="p-2">التاريخ</th><th>الفاتورة / المرجع</th><th>الحركة</th><th>المبلغ</th><th>الرصيد</th></tr></thead><tbody>{data?.ledger.map(l=><tr key={l.id} className="border-t border-border"><td className="p-2 whitespace-nowrap">{new Date(l.created_at).toLocaleString('ar-YE')}</td><td>{l.orders?.invoice_number??l.reference}</td><td>{l.entry_type==='DEBIT'?'مدين':'دائن'}</td><td>{l.amount_yer.toLocaleString()}</td><td>{l.balance_yer.toLocaleString()}</td></tr>)}</tbody></table></div>
 </section>;
}