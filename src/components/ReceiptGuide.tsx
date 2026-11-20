import { useStoreSettings } from '@/hooks/use-store-settings';
import { ReceiptReferenceExamples } from './ReceiptReferenceExamples';
import image1 from '@/assets/payment-instructions-1.jpg.asset.json';
import image2 from '@/assets/payment-instructions-2.jpg.asset.json';
import image3 from '@/assets/payment-instructions-3.jpg.asset.json';
import image4 from '@/assets/payment-instructions-4.jpg.asset.json';

const steps = [
  {text:'من تطبيق الكريمي، ادخل إلى خدمات الدفع والسداد (حاسب).',image:image1},
  {text:'اضغط على مشترياتك عبر حاسب.',image:image2},
  {text:'اختر الحساب المستخدم للدفع، ثم افتح آخر رقم مرجع للعملية.',image:image3},
  {text:'احفظ السند النهائي PAID وارفعه للتحقق.',image:image4},
];
export function ReceiptGuide() {
  const settings = useStoreSettings();
  const images = JSON.parse(settings.guide_images) as string[];
  return <section className="space-y-3" aria-label="طريقة رفع السند النهائي">
    <h3 className="font-bold">طريقة رفع السند النهائي</h3>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {steps.map((s,i)=><details key={s.text} className="rounded-lg border border-border bg-card p-3 group">
        <summary className="cursor-pointer flex gap-2 items-start text-sm font-semibold"><span className="text-guide-action shrink-0">{i+1}.</span>{s.text}</summary>
        <a href={(images[i] || s.image.url)} target="_blank" rel="noreferrer" className="block mt-3"><img src={(images[i] || s.image.url)} alt={`الخطوة ${i+1}: ${s.text}`} loading="lazy" className="w-full max-h-80 object-contain rounded-md" /></a>
      </details>)}
    </div>
    <p className="text-xs text-muted-foreground">الصورة الرابعة مثال توضيحي فقط، وليست سنداً صالحاً لطلبك.</p>
    <ReceiptReferenceExamples channel="haseb"/>
  </section>;
}