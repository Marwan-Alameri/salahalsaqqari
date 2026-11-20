import { useStoreSettings } from '@/hooks/use-store-settings';
import { STORE } from "@/config/store";
import { useEffect, useState } from 'react';
import { UserPlus, AlertTriangle, ReceiptText, ShieldCheck, MessageCircle, ArrowLeft } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ReceiptGuide } from './ReceiptGuide';
import { BankReceiptGuide } from './BankReceiptGuide';

export const FIRST_VISIT_KEY = `${STORE.slug}:first-visit-guide:v1`;
const supportUrl = 'https://wa.me/967734370578?text='+encodeURIComponent('مرحباً تكسيب، أحتاج مساعدة في الطلب من محلات صلاح السقاري');
export function FirstVisitGuide({onLogin,reopenSignal=0}:{onLogin:()=>void;reopenSignal?:number}) {
  const settings = useStoreSettings();
  const [open,setOpen] = useState(false);
  useEffect(()=>{if(reopenSignal>0)setOpen(true);},[reopenSignal]);
  useEffect(()=>{try { setOpen(localStorage.getItem(FIRST_VISIT_KEY)!=='seen'); } catch {setOpen(true);} },[]);
  const dismiss=()=>{try {localStorage.setItem(FIRST_VISIT_KEY,'seen');} catch { /* private browser storage may be unavailable */ } setOpen(false);};
  return <Dialog open={open} onOpenChange={v=>{if(!v)dismiss();}}>
    <DialogContent dir="rtl" className="takseeb-theme guide-dialog max-w-3xl w-[calc(100%-24px)] p-0 gap-0 overflow-hidden rounded-lg max-h-[90dvh] flex flex-col [&>button]:text-guide-ink [&>button]:right-auto [&>button]:left-4">
      <header className="bg-guide-navy text-guide-ink border-t-4 border-guide-highlight px-5 pt-7 pb-5 shrink-0">
        <div className="flex items-center gap-2 mb-3 text-guide-highlight text-xs font-semibold"><ShieldCheck className="h-6 w-6 shrink-0"/><span><strong className="block text-lg">تكسيب</strong>بإشراف وتطوير منصة تكسيب للحلول الرقمية - تعز</span></div>
        <DialogTitle className="text-xl font-bold leading-relaxed tracking-normal">{`مرحباً بك في ${settings.store_name_ar}`}</DialogTitle>
        <DialogDescription className="text-guide-ink/80 mt-2 leading-relaxed">دليلك السريع لإتمام طلبك الأول والتسوق بأمان وضمان رقمي عبر منصة تكسيب</DialogDescription>
      </header>
      <div className="overflow-y-auto px-5 py-5 space-y-4">
        <section className="flex gap-3"><UserPlus className="text-guide-action w-6 h-6 shrink-0"/><div><h3 className="font-bold mb-1">الخطوة الأولى: أنشئ حسابك وسجّل الدخول</h3><p className="text-sm leading-7 text-muted-foreground">أنشئ حسابك ببريدك الإلكتروني أو Google لتحديد عنوان التوصيل المجاني ومتابعة مسار طلبك.</p></div></section>
        <section className="border-2 border-guide-warning bg-guide-warning/10 rounded-lg p-4 flex gap-3"><AlertTriangle className="text-guide-warning w-6 h-6 shrink-0"/><div><h3 className="font-bold mb-1">الخطوة الثانية: اعتمد الطلب في الموقع أولاً.. ثم سدّد</h3><p className="text-sm leading-7">لا تقم بتحويل أي مبلغ قبل إتمام حجز طلبك؛ بعد الضغط على «تأكيد الطلب» سيظهر كود الطلب {settings.invoice_prefix}xxx والمبلغ الإجمالي الدقيق بالريال اليمني (YER).</p><p className="text-sm font-semibold mt-2">التوصيل مجاني لكافة طلبات التجزئة في المدينة. مهلة السداد {settings.reservation_minutes} دقيقة.</p></div></section>
        <section className="space-y-4"><div className="flex gap-3"><ReceiptText className="text-guide-action w-6 h-6 shrink-0"/><div className="min-w-0"><h3 className="font-bold mb-1">الخطوة الثالثة: السداد وإرفاق السند حسب وسيلة الدفع</h3><p className="text-sm leading-7 text-muted-foreground">استخدم نقطة أو حساب {settings.store_name_ar} الموضحين في شاشة دفع طلبك. احفظ سند العملية ورقم المرجع المصرفي وأرفقهما فوراً.</p></div></div><div className="border-b border-border pb-4"><h3 className="font-bold text-lg mb-3">حاسب — بنك الكريمي</h3><ReceiptGuide/></div><BankReceiptGuide/><p className="text-destructive text-sm font-semibold leading-7">تنبيه من تكسيب: شاشة «تأكيد السداد» المسبقة ليست إثبات دفع؛ اعتماد وصول الأموال يتم بعد مطابقة التاجر لكشف الحساب.</p></section>
        <section className="flex gap-3 border-t pt-4"><ShieldCheck className="text-guide-action w-6 h-6 shrink-0"/><div><h3 className="font-bold mb-1">ملاحظة عملاء الآجل المعتمدين</h3><p className="text-sm leading-7 text-muted-foreground">لعملاء الحسابات الآجلة المعتمدين مسبقاً من إدارة منصة تكسيب: اختر «الشراء بالآجل» لإرسال طلبك إلى التجهيز دون رفع سند بنكي.</p></div></section>
        <div className="grid sm:grid-cols-2 gap-2 pt-2"><Button className="bg-guide-action hover:bg-guide-action-hover text-guide-ink h-auto py-3 whitespace-normal font-bold" onClick={dismiss}>فهمت الخطوات — ابدأ التسوق<ArrowLeft className="w-4 h-4"/></Button><Button variant="outline" className="border-guide-navy text-guide-navy h-auto py-3 whitespace-normal" onClick={()=>{dismiss();onLogin();}}>تسجيل الدخول / إنشاء حساب</Button></div>
        <div className="border rounded-lg bg-muted p-3 grid grid-cols-[auto_minmax(0,1fr)] gap-3 items-center"><MessageCircle className="text-guide-action w-6 h-6 shrink-0"/><p className="text-sm min-w-0">بحاجة لمساعدة أو واجهت صعوبة في السداد؟ تواصل فوراً مع بوت خدمة عملاء تكسيب</p><Button asChild variant="outline" className="text-guide-action col-span-2 sm:col-start-2"><a href={supportUrl} target="_blank" rel="noreferrer">تواصل عبر واتساب</a></Button></div>
      </div>
    </DialogContent>
  </Dialog>;
}