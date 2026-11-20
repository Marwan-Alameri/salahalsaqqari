import yer from '@/assets/receipt-reference-yer.jpeg.asset.json';
import sar from '@/assets/receipt-reference-sar.jpeg.asset.json';
import haseb from '@/assets/receipt-reference-haseb.jpeg.asset.json';
const examples=[{key:'haseb',name:'حاسب — Haseb Payment',asset:haseb},{key:'YER',name:'حساب يمني — YER',asset:yer},{key:'SAR',name:'حساب سعودي — SAR',asset:sar}];
export function ReceiptReferenceExamples({channel}:{channel?:'bank'|'haseb'}){
 return <section className="space-y-3" aria-label="أمثلة فحص السندات">
  <p className="text-sm font-bold">أمثلة للفحص فقط — ليست مدفوعات لطلبات المتجر</p>
  <div className="grid gap-3 sm:grid-cols-2">{examples.filter(e=>channel==='bank'?e.key!=='haseb':channel==='haseb'?e.key==='haseb':true).map(e=><details key={e.key} className="border border-border rounded-lg p-3"><summary className="cursor-pointer font-semibold">{e.name}</summary><img src={e.asset.url} alt={`مثال فحص ${e.name} مع إخفاء الهوية`} loading="lazy" className="mt-3 w-full max-h-96 object-contain"/><p className="mt-2 text-xs text-muted-foreground">تُطابق العملية والتاريخ والعملة والمبلغ والمستفيد مع الطلب؛ بيانات الهوية مخفية في هذا المثال.</p></details>)}</div>
  <p className="text-xs text-muted-foreground">الصور القديمة أو الناقصة لا تصلح لتسوية طلب جديد، والصورة وحدها لا تثبت وصول الأموال.</p>
 </section>;
}