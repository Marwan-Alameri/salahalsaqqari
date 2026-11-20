import { ImageIcon } from 'lucide-react';
import bankMenu from '@/assets/bank-account-menu.jpeg.asset.json';

// Replace null entries with imports of owned sample-image pointers when supplied.
const bankSamples: Record<'YER' | 'SAR', { url: string } | null> = { YER: null, SAR: null };

export function BankReceiptGuide() {
  return <section aria-label="دليل الحسابات البنكية اليمني والسعودي" className="space-y-4">
    <h3 className="font-bold text-lg">الحسابات البنكية — YER / SAR</h3>
    <ol className="list-decimal ps-5 space-y-2 text-sm leading-7">
      <li>بعد إتمام التحويل، ارجع إلى القائمة الرئيسية في تطبيق الكريمي.</li>
      <li>مرّر بين بطاقات الحسابات أعلى الشاشة حتى تجد رقم الحساب الذي استخدمته للتحويل، وتحقق من عملته.</li>
      <li>اضغط على «عرض البيان»، ثم افتح آخر عملية تحويل تخص طلبك.</li>
      <li>احفظ صورة السند أو التقط صورة للبيان تظهر التحويل، رقم المرجع وآخر أرقام الحساب المستخدم.</li>
      <li>من صفحة «طلباتي»، أرفق سند التحويل أو البيان الخاص بالعملية فقط، وأدخل رقم المرجع المصرفي. لا ترفع صورة الرصيد أو القائمة الرئيسية أو شاشة تأكيد التحويل المسبقة.</li>
    </ol>
    <details className="border border-border rounded-lg p-3 bg-card">
      <summary className="cursor-pointer font-semibold text-sm">مكان «عرض البيان» في القائمة الرئيسية</summary>
      <a href={bankMenu.url} target="_blank" rel="noreferrer" className="block mt-3"><img src={bankMenu.url} alt="القائمة الرئيسية للكريمي: بطاقة الحساب اليمني وزر عرض البيان" loading="lazy" className="w-full max-h-96 object-contain rounded-md" /></a>
    </details>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {(['YER', 'SAR'] as const).map(currency => {
        const sample = bankSamples[currency];
        return <figure key={currency} className="border border-dashed border-border rounded-lg p-4 min-h-28 grid place-items-center gap-2 text-center">
          {sample ? <img src={sample.url} alt={`مثال سند تحويل ${currency}`} loading="lazy" className="max-h-80 w-full object-contain" /> : <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />}
          <figcaption className="text-xs text-muted-foreground">{currency === 'YER' ? 'مثال سند الحساب اليمني — لم يُرفق بعد' : 'مثال سند الحساب السعودي — لم يُرفق بعد'}</figcaption>
        </figure>;
      })}
    </div>
    <p className="text-xs text-muted-foreground leading-6">السداد المعتمد للطلبات حالياً بالريال اليمني؛ السعودي معادل للعرض فقط. هذا الدليل لا يفعّل قبول تحويلات بالريال السعودي، والصورة وحدها لا تثبت وصول الأموال.</p>
  </section>;
}