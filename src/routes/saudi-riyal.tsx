import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState } from 'react';
import { Save, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getSarAdmin, saveSarSettings } from '@/lib/sar.functions';
import { productBaseYer } from '@/lib/product-rules';

export const Route = createFileRoute('/saudi-riyal')({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: 'الريال السعودي | إدارة محلات صلاح السقاري' }, { name: 'description', content: 'إدارة التسعير السعودي وسعر الصرف لمنتجات الجملة في محلات صلاح السقاري.' }, { property: 'og:title', content: 'الريال السعودي | محلات صلاح السقاري' }, { property: 'og:description', content: 'إعدادات البيع والتسعير السعودي الخاصة بمالك المتجر.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex,nofollow' }] }),
  component: SaudiRiyalPage,
});
function SaudiRiyalPage() {
  const getData = useServerFn(getSarAdmin);
  const { data, error, isPending } = useQuery({ queryKey: ['sar-admin'], queryFn: () => getData(), retry: false });
  return <main dir="rtl" className="takseeb-theme min-h-screen px-4 py-6"><div className="max-w-4xl mx-auto space-y-6">
    <header className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 items-center"><h1 className="text-2xl font-bold">الريال السعودي</h1><Button asChild variant="outline"><Link to="/admin"><ArrowRight />لوحة التحكم</Link></Button></header>
    {isPending ? <p role="status">جارٍ التحميل…</p> : error || !data ? <p role="alert" className="text-destructive">هذه الصفحة متاحة لمالك المنصة وصاحب المتجر فقط.</p> : <SarEditor key={data.settings.exchange_rate + data.settings.sar_sales_enabled + data.settings.sar_show_yer} data={data} />}
  </div></main>;
}
function SarEditor({ data }: { data: Awaited<ReturnType<typeof getSarAdmin>> }) {
  const [rate, setRate] = useState(data.settings.exchange_rate);
  const [enabled, setEnabled] = useState(data.settings.sar_sales_enabled === 'true');
  const [showYer, setShowYer] = useState(data.settings.sar_show_yer === 'true');
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveSarSettings); const qc = useQueryClient();
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-2 border-b border-border pb-6">
      <label className="flex items-center gap-3"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="size-5 accent-primary" />تفعيل بيع منتجات مسعّرة بالسعودي</label>
      <label className="flex items-center gap-3"><input type="checkbox" checked={showYer} onChange={e => setShowYer(e.target.checked)} className="size-5 accent-primary" />إظهار المقابل اليمني</label>
      <label className="grid gap-2">سعر صرف الريال السعودي مقابل اليمني<Input dir="ltr" type="number" min="0.001" step="any" value={rate} onChange={e => setRate(e.target.value)} /></label>
      <Button className="self-end" disabled={busy || !Number.isFinite(Number(rate)) || Number(rate) <= 0} onClick={async () => { setBusy(true); try { await save({ data: { enabled, showYer, rate: Number(rate) } }); await Promise.all([qc.invalidateQueries({ queryKey: ['sar-admin'] }), qc.invalidateQueries({ queryKey: ['store-settings'] }), qc.invalidateQueries({ queryKey: ['products'] })]); toast.success('تم حفظ إعدادات الريال السعودي'); } catch (e) { toast.error(e instanceof Error ? e.message : 'تعذر الحفظ'); } finally { setBusy(false); } }}><Save />{busy ? 'جارٍ الحفظ…' : 'حفظ الإعدادات'}</Button>
    </div>
    <h2 className="font-bold text-lg">منتجات الجملة المسعّرة بالسعودي ({data.products.length})</h2>
    <div className="divide-y divide-border">{data.products.map(p => <div key={p.id} className="py-4 grid grid-cols-[minmax(0,1fr)_auto] gap-3"><strong>{p.name}</strong><div dir="ltr" className="text-end"><p>{p.base_price_sar} SAR</p>{showYer && <p>{productBaseYer({pricing_currency:p.pricing_currency,base_price_sar:p.base_price_sar,price_yer:p.price_yer}, Number(rate)).toLocaleString('ar-YE')} YER</p>}</div></div>)}</div>
    {!data.products.length && <p className="text-muted-foreground">لا توجد منتجات مسعّرة بالسعودي.</p>}
    <p className="text-xs text-muted-foreground leading-6">الأسعار هنا قبل العمولة الحالية 1%. التسوية وسندات الدفع تظل بالريال اليمني، والمنتجات المسعّرة باليمني لا تتغير بتغيير سعر الصرف.</p>
  </div>;
}