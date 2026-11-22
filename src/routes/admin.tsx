import { PdfDownloadButton } from '@/components/PdfDownloadButton';
import { legacyPaymentContext,paymentDescription } from '@/lib/payment-context';
import { ReceiptReferenceExamples } from '@/components/ReceiptReferenceExamples';
import { REPORT_LABELS, type ReportView } from '@/lib/commission-rules';
import { unitChoices, type SalesMode, type PricingCurrency } from '@/lib/product-rules';
import { resolveSettings } from '@/lib/store-settings';
import { StoreSettingsPanel } from '@/components/StoreSettingsPanel';
import { useStoreSettings, storeSettingsQuery } from '@/hooks/use-store-settings';
import { STORE } from "@/config/store"; 
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, ChevronUp, Download, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  getAdminData,
  getFinancialReport,
  updateOrderStatus,
  reviewReceipt,
  upsertProduct,
  deleteProduct,
  updateStoreSettings,
} from "@/lib/store.functions";
import { AuthModal } from "@/components/AuthModal";
import type { Session } from "@supabase/supabase-js";
import { sendPendingWhatsApp } from '@/lib/whatsapp.functions';
import { Button } from '@/components/ui/button';
import { CreditPanel } from '@/components/CreditPanel';
import { UsersPanel } from '@/components/UsersPanel';
import { ClientResetPanel } from '@/components/ClientResetPanel';
import { adminSections } from '@/lib/admin-permissions';

export const Route = createFileRoute("/admin")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(storeSettingsQuery),
  head: ({ loaderData }) => {
    const settings = resolveSettings(Object.entries(loaderData ?? {}).map(([key,value])=>({key,value})));
    return ({
    meta: [
      { name: 'robots', content: 'noindex, nofollow' },
      { title: `لوحة التحكم | ${settings.store_name_ar}` },
      { name: "description", content: `إدارة الطلبات والمخزون وإعدادات ${settings.store_name_ar}` },
      { property: "og:title", content: `لوحة التحكم | ${settings.store_name_ar}` },
      { property: 'og:description', content: `إدارة الطلبات والسندات والمخزون وإعدادات ${settings.store_name_ar}` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }); },
  component: AdminPage,
});

const STATUS_LABELS: Record<string, string> = {
  awaiting_payment:"بانتظار السداد",
  payment_review:"جاري المطابقة والقبول",
  processing:"قيد التجهيز",
  pending_payment: "بانتظار السند",
  receipt_submitted: "السند قيد المراجعة",
  confirmed: "مؤكد",
  preparing: "قيد التجهيز",
  out_for_delivery: "في الطريق",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};

type AdminData = Awaited<ReturnType<typeof getAdminData>>;
type Order = AdminData["orders"][number];
type Product = AdminData["products"][number];

function OrdersTab({ orders, role, refresh }: { orders: Order[]; role: string; refresh: () => void }) {
  const [courier, setCourier] = useState<Record<string, { name: string; phone: string }>>({});
  const [checks,setChecks]=useState<Record<string,{received:boolean;reference:string}>>({});

  const setStatus = async (orderId: string, status: 'preparing'|'out_for_delivery'|'delivered'|'cancelled') => {
    try {
      const c = courier[orderId] ?? { name: "", phone: "" };
      await updateOrderStatus({ data: { orderId, status, courierName: c.name, courierPhone: c.phone } });
      toast.success("تم تحديث حالة الطلب");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر التحديث");
    }
  };

  const review = async (receiptId: string, decision: "approved" | "rejected") => {
    try {
      if (decision === "approved" && !window.confirm("هل طابقت وصول الأموال فعلياً مع كشف الحساب البنكي؟ الصورة وحدها ليست إثباتاً.")) return;
      const reason = decision === "rejected" ? window.prompt("سبب الرفض:") ?? "سند غير مطابق" : undefined;
      await reviewReceipt({ data: { receiptId, decision, reason,fundsReceived:checks[receiptId]?.received??false,bankReference:checks[receiptId]?.reference??'' } });
      toast.success(decision === "approved" ? "تم السداد بعد التحقق من وصول الأموال" : "تم رفض السند");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر المراجعة");
    }
  };

  if (orders.length === 0) return <p className="text-center text-muted-foreground text-xs py-10">لا توجد طلبات بعد</p>;

  return (
    <div className="space-y-3">
      {role!=='store_manager'&&<details className="border border-border p-3 rounded-lg"><summary className="cursor-pointer font-bold">أمثلة مرجعية لفحص حاسب واليمني والسعودي</summary><ReceiptReferenceExamples/></details>}
      {orders.map((order) => {
        const receipt = order.payment_receipts?.[0];
        return (
          <div key={order.id} className="bg-card rounded-2xl border border-border p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <span className="font-black text-foreground">{order.invoice_number}</span>
                <span className="text-muted-foreground mr-2 text-[10px]">
                  {new Date(order.created_at).toLocaleString("ar-YE")}
                </span>
              </div>
              <span className="bg-brand-primary/10 text-brand-primary font-bold px-2 py-1 rounded-full text-[10px]">
                {STATUS_LABELS[order.status] ?? order.status}
              </span>
            </div>

            <div className="text-muted-foreground space-y-0.5">
              <p>
                👤 {order.customer_name}{['platform_admin', 'platform_owner'].includes(role) && order.customer_phone && <> — <span dir="ltr">{order.customer_phone}</span></>}
              </p>
              <p>
                📍 {order.neighborhood}
                {order.street ? `، ${order.street}` : ""}
                {order.address_notes ? ` (${order.address_notes})` : ""}
              </p>
              <p className="text-muted-foreground">معرّف العميل: {order.customer_number ?? '—'}</p>
              <p className="break-words">💳 {paymentDescription(legacyPaymentContext(order))}</p>
              {order.payment_verified_at&&<p className="font-bold text-brand-primary">تم السداد — مرجع المطابقة: {order.payment_verification_reference} — {new Date(order.payment_verified_at).toLocaleString('ar-YE')}</p>}
            </div>

            <div className="border-t pt-2 space-y-0.5">
              {order.order_items.map((item) => (
                <div key={item.id} className="flex justify-between text-muted-foreground">
                  <span>
                    {item.name} × {item.quantity}
                  </span>
                  <span>{item.line_total_yer.toLocaleString()} ريال</span>
                </div>
              ))}
              <div className="flex justify-between font-black pt-1 border-t">
                <span>الإجمالي</span>
                <span className="text-brand-primary">{order.total_yer.toLocaleString()} ريال</span>
              </div>
              {order.order_financials && (
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>عمولة المنصة ({(Number(order.order_financials?.commission_rate ?? 0) * 100).toFixed(1)}%)</span>
                  <span>{(order.order_financials?.commission_yer ?? 0).toLocaleString()} ريال</span>
                </div>
              )}
            </div>

            {receipt && role !== 'store_manager' && (
              <div className="bg-brand-accent/15 border border-border rounded-xl p-2.5 space-y-1.5">
                <p className="font-bold text-brand-dark">
                  سند الدفع: مرجع <span dir="ltr">{receipt.reference_number}</span> — مبلغ{" "}
                  {(receipt.receipt_amount??receipt.amount_yer).toLocaleString()} {receipt.receipt_currency} —{" "}
                  {receipt.status === "pending" ? "قيد المراجعة" : receipt.status === "approved" ? "معتمد ✅" : "مرفوض ❌"}
                </p>
                {receipt.image_path && <ReceiptImage path={receipt.image_path} />}
                {receipt.status === "pending" && (
                  <div className="space-y-2">
                    <p>طابق التاريخ والوقت والمرجع ونوع العملية والمبلغ والعملة واسم ورقم المستفيد مع كشف حساب الاستلام الفعلي.</p>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={checks[receipt.id]?.received??false} onChange={e=>setChecks(v=>({...v,[receipt.id]:{received:e.target.checked,reference:v[receipt.id]?.reference??''}}))}/>تحققت من وصول الأموال فعلياً إلى حساب المتجر</label>
                    <input aria-label="مرجع مطابقة وصول الأموال" value={checks[receipt.id]?.reference??''} onChange={e=>setChecks(v=>({...v,[receipt.id]:{received:v[receipt.id]?.received??false,reference:e.target.value}}))} maxLength={100} placeholder="مرجع المطابقة من كشف حساب الاستلام" className="w-full border border-input bg-background rounded-md p-2"/>
                    <div className="flex gap-2">
                    <Button variant="unstyled"
                      disabled={!checks[receipt.id]?.received||(checks[receipt.id]?.reference.trim().length??0)<3}
                      onClick={() => review(receipt.id, "approved")}
                      className="flex-1 py-1.5 bg-brand-primary text-primary-foreground font-bold rounded-lg"
                    >
                      تأكيد وصول الأموال — تم السداد
                    </Button>
                    <Button variant="unstyled"
                      onClick={() => review(receipt.id, "rejected")}
                      className="flex-1 py-1.5 bg-destructive/100 text-primary-foreground font-bold rounded-lg"
                    >
                      رفض
                    </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="اسم المندوب"
                value={courier[order.id]?.name ?? order.courier_name ?? ""}
                onChange={(e) =>
                  setCourier((prev) => ({
                    ...prev,
                    [order.id]: { name: e.target.value, phone: prev[order.id]?.phone ?? "" },
                  }))
                }
                className="p-1.5 border rounded-lg flex-1 min-w-[100px]"
              />
              <input
                type="text"
                placeholder="جوال المندوب"
                value={courier[order.id]?.phone ?? order.courier_phone ?? ""}
                onChange={(e) =>
                  setCourier((prev) => ({
                    ...prev,
                    [order.id]: { name: prev[order.id]?.name ?? "", phone: e.target.value },
                  }))
                }
                className="p-1.5 border rounded-lg flex-1 min-w-[100px]"
                dir="ltr"
              />
              {['processing','confirmed','preparing'].includes(order.status) && <Button size="sm" onClick={()=>setStatus(order.id,'preparing')}>قيد التجهيز</Button>}
              {['processing','confirmed','preparing'].includes(order.status) && <Button size="sm" variant="outline" onClick={()=>setStatus(order.id,'out_for_delivery')}>في الطريق</Button>}
              {order.status==='out_for_delivery' && <Button size="sm" onClick={()=>setStatus(order.id,'delivered')}>تم التسليم</Button>}
              {!['cancelled','delivered'].includes(order.status)&&role!=='store_manager'&&<Button size="sm" variant="destructive" onClick={()=>{if(window.confirm('إلغاء الطلب؟ العمولة المكتسبة لا تُعاد.'))setStatus(order.id,'cancelled');}}>ملغي</Button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ReceiptImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    supabase.storage
      .from("receipts")
      .createSignedUrl(path, 300)
      .then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [path]);
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <img src={url} alt="سند الدفع" className="max-h-40 rounded-lg border" />
    </a>
  );
}

function ProductsTab({ products, categories, refresh }: { products: Product[]; categories: AdminData["categories"]; refresh: () => void }) {
  const editRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [form, setForm] = useState({
    id: undefined as string | undefined,
    name: "",
    categoryId: "",
    unitType: "حبة",
    salesMode: "retail" as SalesMode, pricingCurrency: "YER" as PricingCurrency, priceSar: "", unitsPerPack: "12",
    priceYer: "",
    stock: "",
    imageUrl: "",
    isOffer: false,
    priceMode: "fixed" as "fixed" | "options",
    options: [] as Array<{ label: string; priceYer: string; stockUnits?: number; priceSar?: string }>,
  });
  const [uploading, setUploading] = useState(false);
  const uploadImage = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("اختر ملف صورة"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("الحد الأقصى للصورة 5 ميغابايت"); return; }
    setUploading(true);
    try {
      const path = `${crypto.randomUUID()}.${(file.name.split(".").pop() || "jpg").toLowerCase()}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
      if (error) throw error;
      const { data: signed, error: sErr } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
      if (sErr || !signed) throw sErr ?? new Error("تعذر إنشاء رابط الصورة");
      setForm((f) => ({ ...f, imageUrl: signed.signedUrl }));
      toast.success("تم رفع الصورة");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر رفع الصورة");
    } finally {
      setUploading(false);
    }
  };
  const emptyForm = { salesMode: "retail" as SalesMode, pricingCurrency: "YER" as PricingCurrency, priceSar: "", unitsPerPack: "12", id: undefined, name: "", categoryId: "", unitType: "حبة", priceYer: "", stock: "", imageUrl: "", isOffer: false, priceMode: "fixed" as const, options: [] };
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [showTop, setShowTop] = useState(true);
  const [showStale, setShowStale] = useState(true);

  const topSellers = useMemo(() => [...products].sort((a, b) => b.sales_quantity - a.sales_quantity).slice(0, 5), [products]);
  const stale = useMemo(
    () => products.filter((p) => p.sales_quantity < 20 || p.stock_quantity <= p.low_stock_threshold),
    [products],
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertProduct({
        data: {
          id: form.id,
          name: form.name,
          categoryId: form.categoryId || null,
          unitType: form.unitType,
          salesMode: form.salesMode, pricingCurrency: form.pricingCurrency, priceSar: form.pricingCurrency === "SAR" ? Number(form.priceSar) : undefined, unitsPerPack: Number(form.unitsPerPack),
          priceYer: Number(form.priceYer),
          stock: Number(form.stock),
          imageUrl: form.imageUrl,
          isOffer: form.isOffer,
          priceOptions: form.priceMode === "options" ? form.options.filter((o) => o.label.trim()).map((o) => ({ label: o.label.trim(), priceYer: Math.max(1, Math.round(Number(o.priceYer))), ...(o.stockUnits ? {stockUnits:o.stockUnits}:{}), ...(form.pricingCurrency === "SAR" ? {priceSar:Number(o.priceSar)} : {}) })) : [],
        },
      });
      toast.success(form.id ? "تم تحديث المنتج" : "تمت إضافة المنتج");
      setForm(emptyForm);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteProduct({ data: { id } });
      toast.success("تم حذف المنتج نهائياً");
      setConfirmDelete(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحذف");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Button variant="unstyled" onClick={() => setShowTop(!showTop)} className="bg-brand-accent/15 p-3 rounded-2xl border border-border text-right">
          <span className="text-xs text-brand-dark font-bold flex items-center justify-between">
            الأصناف الأكثر طلباً {showTop ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </span>
          <span className="text-lg font-black text-brand-primary">{topSellers.length} منتجات</span>
        </Button>
        <Button variant="unstyled" onClick={() => setShowStale(!showStale)} className="bg-brand-accent/15 p-3 rounded-2xl border border-border text-right">
          <span className="text-xs text-brand-dark font-bold flex items-center justify-between">
            راكدة / مخزون منخفض {showStale ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </span>
          <span className="text-lg font-black text-brand-dark">{stale.length} أصناف</span>
        </Button>
      </div>

      {showTop && (
        <div className="bg-card rounded-2xl border p-3 text-xs space-y-1">
          {topSellers.map((p) => (
            <div key={p.id} className="flex justify-between">
              <span>{p.name}</span>
              <span className="font-bold text-brand-primary">{p.sales_quantity} مبيعاً</span>
            </div>
          ))}
        </div>
      )}
      {showStale && (
        <div className="bg-card rounded-2xl border p-3 text-xs space-y-1">
          {stale.map((p) => (
            <div key={p.id} className="flex justify-between">
              <span>{p.name}</span>
              <span className="font-bold text-brand-dark">
                مخزون {p.stock_quantity} / مبيعات {p.sales_quantity}
              </span>
            </div>
          ))}
          {stale.length === 0 && <p className="text-muted-foreground">لا توجد أصناف راكدة 🎉</p>}
        </div>
      )}

      <div ref={editRef} className="scroll-mt-36 bg-card p-4 rounded-lg border border-border space-y-3">
        <h4 className="font-bold text-xs text-foreground border-b pb-2">
          {form.id ? "تعديل صنف" : "إضافة صنف جديد"}
        </h4>
        <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="grid gap-2">نمط البيع<select aria-label="نمط البيع" className="p-2 border rounded-lg bg-card" value={form.salesMode} onChange={e=>setForm({...form,salesMode:e.target.value as SalesMode,pricingCurrency:'YER',options:[],priceMode:'fixed'})}><option value="retail">تجزئة</option><option value="wholesale">جملة</option></select></label>
          <label className="grid gap-2">عملة تسعير المنتج<select aria-label="عملة تسعير المنتج" className="p-2 border rounded-lg bg-card" value={form.pricingCurrency} onChange={e=>setForm({...form,pricingCurrency:e.target.value as PricingCurrency})}><option value="YER">الريال اليمني</option>{form.salesMode==='wholesale'&&<option value="SAR">الريال السعودي</option>}</select></label>
          {form.pricingCurrency==='SAR'&&<label className="grid gap-2">السعر الأساسي بالسعودي<input aria-label="السعر الأساسي بالسعودي" type="number" min="0.01" step="any" required value={form.priceSar} onChange={e=>setForm({...form,priceSar:e.target.value})} className="p-2 border rounded-lg" dir="ltr" /></label>}
          {form.salesMode==='wholesale'&&<label className="grid gap-2">عدد الحبات في الكيس / الكرتون<input aria-label="عدد الحبات في العبوة" type="number" min="1" value={form.unitsPerPack} onChange={e=>setForm({...form,unitsPerPack:e.target.value})} className="p-2 border rounded-lg" /></label>}

          <input
            type="text"
            required
            placeholder="اسم الصنف"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="p-2 border rounded-xl"
          />
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className="p-2 border rounded-xl bg-card"
          >
            <option value="">بدون قسم</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="وحدة البيع (كيلو / حبة / علبة / مبلغ)"
            value={form.unitType}
            onChange={(e) => setForm({ ...form, unitType: e.target.value })}
            className="p-2 border rounded-xl"
          />
          <input
            type="number"
            required={form.pricingCurrency==='YER'}
            disabled={form.pricingCurrency==='SAR'}
            placeholder="سعر البقالة الأساسي قبل 1%"
            value={form.priceYer}
            onChange={(e) => setForm({ ...form, priceYer: e.target.value })}
            className="p-2 border rounded-xl"
          />
          <input
            type="number"
            required
            step="0.001" placeholder="كمية المخزون"
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
            className="p-2 border rounded-xl"
          />
          <input
            placeholder="أو الصق رابط الصورة (https://...)"
            value={form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            className="p-2 border rounded-xl md:col-span-2"
            dir="ltr"
          />
          <div className="flex items-center gap-2 md:col-span-2">
            {form.imageUrl && <img src={form.imageUrl} alt="صورة المنتج" className="w-14 h-14 rounded-xl object-cover border" />}
            <label className="px-3 py-2 bg-brand-accent text-brand-dark font-bold rounded-xl cursor-pointer">
              {uploading ? "جارٍ الرفع..." : "📷 رفع صورة من الجوال"}
              <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => uploadImage(e.target.files?.[0])} />
            </label>
            {form.imageUrl && <Button variant="unstyled" type="button" className="text-destructive font-bold" onClick={() => setForm({ ...form, imageUrl: "" })}>إزالة</Button>}
          </div>
          <div className="md:col-span-2 border rounded-xl p-3 space-y-2">
            <p className="font-bold">طريقة عرض السعر للعميل</p>
            <div className="flex flex-wrap gap-3">
              {unitChoices(form.salesMode,form.unitType,Number(form.unitsPerPack)||12).map(choice=><label key={choice.label} className="flex items-center gap-2"><input type="checkbox" checked={form.options.some(o=>o.label===choice.label)} onChange={e=>setForm({...form,priceMode:'options',options:e.target.checked?[...form.options,{label:choice.label,priceYer:String(Math.max(1,Math.round(Number(form.priceYer)*choice.units))),priceSar:String(Number(form.priceSar)*choice.units),stockUnits:choice.units}]:form.options.filter(o=>o.label!==choice.label)})} />{choice.label}</label>)}
              {form.salesMode==='retail'&&<label className="flex items-center gap-2"><input type="checkbox" checked={form.options.some(o=>/^بالمبلغ/.test(o.label))} onChange={e=>setForm({...form,priceMode:'options',options:e.target.checked?[...form.options,...[200,300,400].map(v=>({label:`بالمبلغ ${v}`,priceYer:String(v)}))]:form.options.filter(o=>!/^بالمبلغ/.test(o.label))})} />بالمبلغ</label>}
            </div>

            <div className="flex gap-4">
              <label className="flex items-center gap-1"><input type="radio" checked={form.priceMode === "fixed"} onChange={() => setForm({ ...form, priceMode: "fixed" })} /> سعر ثابت</label>
              <label className="flex items-center gap-1"><input type="radio" checked={form.priceMode === "options"} onChange={() => setForm({ ...form, priceMode: "options", options: form.options.length ? form.options : [{ label: "كيلو", priceYer: form.priceYer }] })} /> قائمة أوزان / فئات يختار منها العميل</label>
            </div>
            {form.priceMode === "options" && (
              <div className="space-y-2">
                <p className="text-[10px] text-muted-foreground">سعر الخيار قبل العمولة — {form.pricingCurrency==='SAR'?'ريال سعودي':'ريال يمني'}</p>
                {form.options.map((o, i) => (
                  <div key={i} className="flex gap-2">
                    <input placeholder="الوزن أو الفئة (كيلو، نص كيلو، 200...)" value={o.label} onChange={(e) => setForm({ ...form, options: form.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className="p-2 border rounded-xl flex-1 min-w-0" />
                    <input type="number" min="1" placeholder="السعر" step="any" value={form.pricingCurrency==='SAR'?o.priceSar??'':o.priceYer} onChange={(e) => setForm({ ...form, options: form.options.map((x, j) => (j === i ? { ...x, ...(form.pricingCurrency==='SAR'?{priceSar:e.target.value}:{priceYer:e.target.value}) } : x)) })} className="p-2 border rounded-xl w-24" />
                    <Button variant="unstyled" type="button" className="text-destructive font-bold px-2" onClick={() => setForm({ ...form, options: form.options.filter((_, j) => j !== i) })}>✕</Button>
                  </div>
                ))}
                <Button variant="unstyled" type="button" className="px-3 py-1.5 bg-brand-primary/10 text-brand-primary font-bold rounded-lg" onClick={() => setForm({ ...form, options: [...form.options, { label: "", priceYer: "" }] })}>+ إضافة وزن / فئة</Button>
              </div>
            )}
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.isOffer}
              onChange={(e) => setForm({ ...form, isOffer: e.target.checked })}
            />
            <span>عرض خاص 🎁</span>
          </label>
          <Button variant="unstyled" type="submit" className="py-2 bg-brand-primary text-primary-foreground font-bold rounded-xl hover:bg-brand-primary/90">
            {form.id ? "تحديث الصنف" : "إضافة الصنف"}
          </Button>
        </form>
      </div>

      <div className="grid gap-3 sm:grid-cols-2"><input aria-label="بحث المنتجات بالإدارة" placeholder="ابحث باسم المنتج" value={search} onChange={e=>setSearch(e.target.value)} className="p-3 border rounded-lg bg-card" /><select aria-label="تصفية المنتجات بالصنف" value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="p-3 border rounded-lg bg-card"><option value="all">جميع الأصناف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}<option value="none">بدون صنف</option></select></div>
      <div className="space-y-2">
        {products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())&&(categoryFilter==='all'||(p.category_id??'none')===categoryFilter)).sort((a,b)=>(a.category_id??'').localeCompare(b.category_id??'')).map((p) => (
          <div key={p.id} className="bg-card rounded-xl border p-3 flex items-center justify-between text-xs gap-2">
            <div className="min-w-0">
              <p className="font-bold text-foreground truncate">{p.name}</p><p className="text-muted-foreground">{categories.find(c=>c.id===p.category_id)?.name??"بدون صنف"} — {p.sales_mode==='wholesale'?'جملة':'تجزئة'}</p>
              <p className="text-muted-foreground text-[10px]">
                {p.price_yer.toLocaleString()} ريال — مخزون {p.stock_quantity}
                {p.stock_quantity <= p.low_stock_threshold && <span className="text-brand-dark font-bold"> ⚠️ منخفض</span>}
              </p>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <Button variant="unstyled"
                aria-label={`تعديل ${p.name}`} onClick={() => {
                  setForm({
                    salesMode: p.sales_mode as SalesMode, pricingCurrency: p.pricing_currency as PricingCurrency, priceSar:String(p.base_price_sar??""),unitsPerPack:String(p.units_per_pack),
                    id: p.id,
                    name: p.name,
                    categoryId: p.category_id ?? "",
                    unitType: p.unit_type,
                    priceYer: String(p.base_price_yer ?? p.price_yer),
                    stock: String(p.stock_quantity),
                    imageUrl: p.image_url ?? "",
                    isOffer: p.is_offer,
                    priceMode: Array.isArray(p.price_options) && p.price_options.length ? "options" : "fixed",
                    options: (Array.isArray(p.price_options) ? (p.price_options as Array<{ label: string; base_price_yer: number; base_price_sar?:number;stock_units?:number }>) : []).map((o) => ({ label: o.label, priceYer: String(o.base_price_yer),priceSar:String(o.base_price_sar??""),...(o.stock_units ? {stockUnits:o.stock_units} : {}) })),
                  }); editRef.current?.scrollIntoView({behavior:"smooth",block:"start"});
                }}
                className="px-2.5 py-1.5 bg-brand-primary/10 text-brand-primary font-bold rounded-lg"
              >
                تعديل
              </Button>
              {confirmDelete === p.id ? (
                <>
                  <Button variant="unstyled" onClick={() => remove(p.id)} className="px-2.5 py-1.5 bg-destructive/100 text-primary-foreground font-bold rounded-lg">
                    تأكيد الحذف
                  </Button>
                  <Button variant="unstyled" onClick={() => setConfirmDelete(null)} className="px-2.5 py-1.5 bg-muted text-muted-foreground rounded-lg">
                    إلغاء
                  </Button>
                </>
              ) : (
                <Button variant="unstyled"
                  onClick={() => setConfirmDelete(p.id)}
                  className="px-2.5 py-1.5 bg-destructive/10 text-destructive font-bold rounded-lg"
                  aria-label="حذف"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportsTab() {
  const settings = useStoreSettings();
  const [view, setView] = useState<ReportView>("retail");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, refetch, isFetching } = useQuery({
    queryKey: ["financial-report", from, to, view],
    queryFn: () => getFinancialReport({ data: { from: from || undefined, to: to || undefined, view } }),
  });

  const exportCsv = () => {
    if (!data) return;
    const header = "رقم الفاتورة,الإجمالي,نسبة العمولة,عمولة المنصة,صافي البقالة,الحالة,التاريخ\n";
    const rows = data.rows
      .map(
        (r) =>
          `${r.invoice_number},${r.total_yer},${(Number(r.commission_rate) * 100).toLocaleString("ar-YE",{maximumFractionDigits:3})}%,${r.commission_yer},${r.merchant_net_yer},${STATUS_LABELS[r.status] ?? r.status},${new Date(r.created_at).toLocaleDateString("ar-YE")}`,
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `taksib-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const money = (value: number) => value.toLocaleString('ar-YE',{maximumFractionDigits:2});
  const currency = data?.currency === 'SAR' ? 'ر.س' : 'ر.ي';
  const pdfReport = useMemo(() => data ? {
    title: `التقرير المالي — ${settings.store_name_ar}`,
    subtitle: `${REPORT_LABELS[view]} — ${currency} — ${from || 'البداية'} / ${to || 'اليوم'}`,
    summary: [`عدد الفواتير: ${data.totals.count}`,`إجمالي المبيعات: ${money(data.totals.sales)} ${currency}`,`عائد تكسيب: ${money(data.totals.commission)} ${currency}`,`صافي المتجر: ${money(data.totals.merchantNet)} ${currency}`],
    headers: ['الفاتورة','الإجمالي','العمولة %','عائد تكسيب','صافي المتجر','الحالة','التاريخ'],
    rows: data.rows.map(r=>[r.invoice_number,money(r.total_yer),money(r.commission_rate*100)+'%',money(r.commission_yer),money(r.merchant_net_yer),STATUS_LABELS[r.status]??r.status,new Date(r.created_at).toLocaleDateString('ar-YE')]),
  } : undefined,[data,settings.store_name_ar,view,from,to,currency]);

  return (
    <div className="takseeb-theme space-y-4 text-xs" dir="rtl">
      <div role="group" aria-label="نوع التقرير" className="flex flex-wrap gap-2">{(Object.keys(REPORT_LABELS) as ReportView[]).map(v=><Button key={v} variant={view===v?'default':'outline'} aria-pressed={view===v} onClick={()=>setView(v)}>{REPORT_LABELS[v]}</Button>)}</div>
      <div className="border-b border-border pb-4 flex flex-wrap items-end gap-2">
        <label className="space-y-1">
          <span className="block text-muted-foreground">من تاريخ</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="p-2 border rounded-lg" />
        </label>
        <label className="space-y-1">
          <span className="block text-muted-foreground">إلى تاريخ</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="p-2 border rounded-lg" />
        </label>
        <Button variant="unstyled" onClick={() => refetch()} className="py-2 px-4 bg-brand-primary text-primary-foreground font-bold rounded-lg">
          {isFetching ? "..." : "تحديث"}
        </Button>
        <Button variant="unstyled" onClick={exportCsv} className="py-2 px-4 bg-brand-dark text-primary-foreground font-bold rounded-lg flex items-center gap-1">
          <Download className="w-3.5 h-3.5" /> Excel / CSV
        </Button>
        <PdfDownloadButton report={pdfReport} filename={`financial-${view}-${from||'all'}-${to||'today'}.pdf`}/>
        <Button variant="unstyled" onClick={() => window.print()} className="py-2 px-4 bg-muted text-foreground font-bold rounded-lg flex items-center gap-1">
          <Printer className="w-3.5 h-3.5" /> طباعة
        </Button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-card rounded-lg border p-3">
              <p className="text-muted-foreground">عدد الفواتير</p>
              <p className="text-lg font-black text-foreground">{data.totals.count}</p>
            </div>
            <div className="bg-card rounded-lg border p-3">
              <p className="text-muted-foreground">إجمالي المبيعات</p>
              <p className="text-lg font-black text-foreground">{money(data.totals.sales)} {currency}</p>
            </div>
            <div className="bg-card rounded-lg border p-3">
              <p className="text-muted-foreground">عائد منصة تكسيب</p>
              <p className="text-lg font-black text-primary">{money(data.totals.commission)} {currency}</p>
            </div>
            <div className="bg-card rounded-lg border p-3">
              <p className="text-muted-foreground">صافي مستحق البقالة</p>
              <p className="text-lg font-black text-brand-primary">{money(data.totals.merchantNet)} {currency}</p>
            </div>
          </div>

          <div className="bg-card rounded-lg border overflow-x-auto">
            <table className="w-full text-right">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-2">الفاتورة</th>
                  <th className="p-2">الإجمالي</th>
                  <th className="p-2">العمولة</th>
                  <th className="p-2">عائد تكسيب</th>
                  <th className="p-2">صافي البقالة</th>
                  <th className="p-2">الحالة</th>
                  <th className="p-2">التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.invoice_number} className="border-t">
                    <td className="p-2 font-bold">{r.invoice_number}</td>
                    <td className="p-2">{money(r.total_yer)} {currency}</td>
                    <td className="p-2">{(Number(r.commission_rate) * 100).toLocaleString("ar-YE",{maximumFractionDigits:3})}%</td>
                    <td className="p-2 text-primary font-bold">{money(r.commission_yer)} {currency}</td>
                    <td className="p-2 text-brand-primary font-bold">{money(r.merchant_net_yer)} {currency}</td>
                    <td className="p-2">{STATUS_LABELS[r.status] ?? r.status}</td>
                    <td className="p-2">{new Date(r.created_at).toLocaleDateString("ar-YE")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function WhatsappTab({ logs }: { logs: AdminData["whatsappLogs"] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="takseeb-theme space-y-2 text-xs" dir="rtl">
      <Button variant="outline" onClick={async () => {
        try {
          const results = await sendPendingWhatsApp();
          toast.info(`قُبل للإرسال: ${results.filter(r => r.status === 'accepted').length}، بانتظار اعتماد القالب: ${results.filter(r => r.status === 'blocked_template').length}`);
        } catch (error) { toast.error(error instanceof Error ? error.message : 'تعذر الإرسال'); }
      }}>إرسال الرسائل المعلّقة</Button>
      {logs.length === 0 && <p className="text-center text-muted-foreground py-8">لا توجد رسائل بعد</p>}
      {logs.map((log) => (
        <div key={log.id} className="bg-card rounded-lg border p-3">
          <Button variant="unstyled" onClick={() => setOpen(open === log.id ? null : log.id)} className="w-full grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center text-start">
            <span className="font-bold text-foreground min-w-0 break-words">
              {log.template} — <span dir="ltr">{log.recipient}</span>
              <span className="text-muted-foreground"> — {log.status}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
              <span className="text-[10px]">{new Date(log.created_at).toLocaleString("ar-YE")}</span>
              {open === log.id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </span>
          </Button>
          {open === log.id && <pre className="mt-2 bg-muted rounded-lg p-2 whitespace-pre-wrap text-[11px] text-muted-foreground">{log.body}</pre>}
        </div>
      ))}
    </div>
  );
}

function AdminPage() {
  const settings = useStoreSettings();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [authOpen, setAuthOpen] = useState(false);
  const [tab, setTab] = useState("orders");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const { data, error, isLoading } = useQuery({
    queryKey: ["admin-data"],
    queryFn: () => getAdminData(),
    enabled: !!session,
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
    retry: false,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-data"] });

  if (session === undefined) return null;

  if (!session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" dir="rtl">
        <div className="bg-card rounded-3xl p-6 text-center space-y-3 shadow-md max-w-xs w-full">
          <p className="font-bold text-foreground text-sm">لوحة التحكم تتطلب تسجيل الدخول</p>
          <Button variant="unstyled" onClick={() => setAuthOpen(true)} className="w-full py-2.5 bg-brand-primary text-primary-foreground font-bold rounded-xl text-xs">
            تسجيل الدخول
          </Button>
          <Link to="/" className="block text-brand-primary text-xs font-bold">
            العودة للمتجر
          </Link>
        </div>
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" dir="rtl">
        <div className="bg-card rounded-3xl p-6 text-center space-y-3 shadow-md max-w-xs w-full">
          <p className="font-bold text-foreground text-sm">هذا الحساب لا يملك صلاحية لوحة التحكم</p>
          <Link to="/" className="block text-brand-primary text-xs font-bold">
            العودة للمتجر
          </Link>
        </div>
      </div>
    );
  }

  const isOwner = data?.role === "platform_owner" || data?.role === 'platform_admin';
  const storeOwner = isOwner || data?.role === 'store_owner';
  const tabs = [
    { id: "orders", label: "الطلبات" },
    { id: "products", label: "المنتجات والمخزون" },
    ...(storeOwner ? [{id:'credit',label:'حسابات الآجل'}, ...(!isOwner?[{id:'reports',label:'مبيعات المتجر'},...(data?.canManageSettings?[{id:'settings',label:'إعدادات المتجر'}]:[])]:[])] : []),
    ...(isOwner
      ? [
          { id: "reports", label: "التقارير المالية" },
          ...(data?.canManageSettings ? [{ id: 'settings', label: 'الإعدادات' }] : []),
          { id: "whatsapp", label: "سجل واتساب" },
          { id: "users", label: "المستخدمون والصلاحيات" },
        ]
      : []),
    ...(isOwner ? [{ id: 'reset', label: 'تهيئة لعميل جديد' }] : []),
  ].filter(t => adminSections(data?.role ?? '').includes(t.id));
  const activeTab = tabs.some(t => t.id === tab) ? tab : 'orders';

  return (
    <div className="min-h-screen bg-background pb-10" dir="rtl">
      <header className="bg-card border-b border-brand-primary/10 sticky top-0 z-40">
        <div className="max-w-md mx-auto md:max-w-5xl px-4 py-3 grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:flex sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-black text-brand-primary break-words">لوحة تحكم {settings.store_name_ar}</h1>
            <p className="text-[10px] text-muted-foreground">
              {isOwner ? "مالك المنصة (تكسيب) — وصول كامل" : storeOwner ? 'مالك المتجر — إدارة المتجر' : 'مدير تشغيلي — تجهيز وشحن الطلبات'}
            </p>
          </div>
          <Link to="/" className="text-xs font-bold text-brand-primary flex items-center gap-1">
            <ArrowRight className="w-4 h-4" />
            المتجر
          </Link>
        </div>
        <div className="max-w-md mx-auto md:max-w-5xl px-4 pb-2 flex gap-2 overflow-x-auto">
          {storeOwner && data?.canManageSar && <Button asChild variant="outline" size="sm"><Link to="/saudi-riyal">الريال السعودي</Link></Button>}
          {tabs.map((t) => (
            <Button variant="unstyled"
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap ${
                activeTab === t.id ? "bg-brand-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </header>

      <main className={`${["reports","settings","whatsapp","users"].includes(activeTab) ? "takseeb-theme" : ""} max-w-md mx-auto md:max-w-5xl px-3 pt-4`}>
        {isLoading && <p className="text-center text-muted-foreground text-xs py-10">جارٍ التحميل...</p>}
        {data && activeTab === "orders" && <OrdersTab orders={data.orders} role={data.role} refresh={refresh} />}
        {data && activeTab === "products" && <ProductsTab products={data.products} categories={data.categories} refresh={refresh} />}
        {data && storeOwner && activeTab === "reports" && <ReportsTab />}
        {data && data.canManageSettings && activeTab === "settings" && <StoreSettingsPanel rows={data.settings} role={data.role} onSaved={refresh}/>}
        {data && isOwner && activeTab === "whatsapp" && <WhatsappTab logs={data.whatsappLogs} />}
        {data && isOwner && activeTab === 'users' && <UsersPanel />}
        {data && storeOwner && activeTab === 'credit' && <CreditPanel role={data.role}/>}
        {data && isOwner && activeTab === 'reset' && <ClientResetPanel onDone={refresh}/>}
      </main>
    </div>
  );
}
