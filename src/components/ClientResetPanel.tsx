import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getResetPreview, runClientReset } from '@/lib/reset.functions';
import { RESET_CONFIRM_PHRASE } from '@/lib/client-rules';

const LABELS: Record<string, string> = { orders: 'الطلبات', order_items: 'بنود الطلبات', payment_receipts: 'سندات السداد', credit_accounts: 'حسابات الآجل', credit_ledger: 'قيود الآجل', credit_requests: 'طلبات الآجل', whatsapp_logs: 'سجل رسائل واتساب', whatsapp_webhook_events: 'أحداث واتساب الواردة', customer_accounts: 'حسابات العملاء (غير المالكين)', receipt_files: 'صور السندات', product_image_files: 'صور المنتجات', products: 'المنتجات', categories: 'الأقسام' };

export function ClientResetPanel({ onDone }: { onDone: () => void }) {
  const preview = useServerFn(getResetPreview); const run = useServerFn(runClientReset);
  const { data, refetch, isFetching } = useQuery({ queryKey: ['reset-preview'], queryFn: () => preview(), enabled: false });
  const [purge, setPurge] = useState<boolean | null>(null);
  const [phrase, setPhrase] = useState(''); const [busy, setBusy] = useState(false);
  const affected = data ? Object.entries(data.counts).filter(([k]) => purge || !['products', 'categories'].includes(k)) : [];
  const execute = async () => {
    if (purge === null) return;
    setBusy(true);
    try { const r = await run({ data: { purgeCatalog: purge, confirmation: phrase } }); toast.success(`تمت التهيئة: حُذف ${(r as Record<string, number>)["orders"] ?? 0} طلب و${r.deletedUsers} حساب عميل`); setPhrase(''); await refetch(); onDone(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'تعذرت التهيئة'); } finally { setBusy(false); }
  };
  return <div className="takseeb-theme space-y-4 text-sm" dir="rtl">
    <h2 className="font-bold text-lg">تهيئة لعميل جديد</h2>
    <p className="text-muted-foreground">تمسح بيانات التشغيل نهائياً، وتحتفظ بحسابات المالكين والإعدادات. لا تعمل إلا بعد تأكيدك الصريح.</p>
    <div className="grid sm:grid-cols-2 gap-3">
      <Button variant={purge === false ? 'default' : 'outline'} onClick={() => setPurge(false)}>الاحتفاظ بالمنتجات الحالية</Button>
      <Button variant={purge === true ? 'destructive' : 'outline'} onClick={() => setPurge(true)}>حذف المنتجات والأقسام فعلياً</Button>
    </div>
    <Button variant="outline" disabled={purge === null || isFetching} onClick={() => refetch()}>{isFetching ? 'جارٍ الحصر…' : 'عرض ما سيُحذف'}</Button>
    {data && purge !== null && <div className="border border-destructive/40 rounded-lg p-4 space-y-3">
      <ul className="grid sm:grid-cols-2 gap-1">{affected.map(([k, v]) => <li key={k} className="flex justify-between"><span>{LABELS[k] ?? k}</span><b>{v}</b></li>)}</ul>
      <p>سيُحتفظ بـ {data.keptAccounts} حساب مالك/إدارة.</p>
      <label className="grid gap-2"><span>اكتب «{RESET_CONFIRM_PHRASE}» للتأكيد</span><Input value={phrase} onChange={e => setPhrase(e.target.value)} /></label>
      <Button variant="destructive" disabled={busy || phrase.trim() !== RESET_CONFIRM_PHRASE} onClick={execute}>{busy ? 'جارٍ التهيئة…' : 'تنفيذ التهيئة نهائياً'}</Button>
    </div>}
  </div>;
}
