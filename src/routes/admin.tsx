import { STORE } from "@/config/store"; 
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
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

export const Route = createFileRoute("/admin")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { name: 'robots', content: 'noindex, nofollow' },
      { title: "لوحة التحكم | محلات صلاح السقاري" },
      { name: "description", content: "لوحة تحكم محلات صلاح السقاري: الطلبات والمخزون والتقارير." },
      { property: "og:title", content: "لوحة التحكم | محلات صلاح السقاري" },
      { property: 'og:description', content: 'إدارة الطلبات والسندات والمخزون وإعدادات محلات صلاح السقاري.' },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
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
      await reviewReceipt({ data: { receiptId, decision, reason } });
      toast.success(decision === "approved" ? "تم اعتماد السند وتأكيد الطلب" : "تم رفض السند");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر المراجعة");
    }
  };

  if (orders.length === 0) return <p className="text-center text-gray-400 text-xs py-10">لا توجد طلبات بعد</p>;

  return (
    <div className="space-y-3">
      {orders.map((order) => {
        const receipt = order.payment_receipts?.[0];
        return (
          <div key={order.id} className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <span className="font-black text-gray-800">{order.invoice_number}</span>
                <span className="text-gray-400 mr-2 text-[10px]">
                  {new Date(order.created_at).toLocaleString("ar-YE")}
                </span>
              </div>
              <span className="bg-[#15803D]/10 text-[#15803D] font-bold px-2 py-1 rounded-full text-[10px]">
                {STATUS_LABELS[order.status] ?? order.status}
              </span>
            </div>

            <div className="text-gray-600 space-y-0.5">
              <p>
                👤 {order.customer_name}{['platform_admin', 'platform_owner'].includes(role) && order.customer_phone && <> — <span dir="ltr">{order.customer_phone}</span></>}
              </p>
              <p>
                📍 {order.neighborhood}
                {order.street ? `، ${order.street}` : ""}
                {order.address_notes ? ` (${order.address_notes})` : ""}
              </p>
              <p className="text-muted-foreground">معرّف العميل: {order.customer_number ?? '—'}</p>
              <p>💳 {order.payment_method === 'credit' ? 'الشراء بالآجل المعتمد' : order.payment_method === "haseb" ? "حاسب / بنك الكريمي" : "حساب بالريال اليمني / بنك الكريمي"}</p>
            </div>

            <div className="border-t pt-2 space-y-0.5">
              {order.order_items.map((item) => (
                <div key={item.id} className="flex justify-between text-gray-600">
                  <span>
                    {item.name} × {item.quantity}
                  </span>
                  <span>{item.line_total_yer.toLocaleString()} ريال</span>
                </div>
              ))}
              <div className="flex justify-between font-black pt-1 border-t">
                <span>الإجمالي</span>
                <span className="text-[#15803D]">{order.total_yer.toLocaleString()} ريال</span>
              </div>
              {order.order_financials && (
                <div className="flex justify-between text-[10px] text-gray-400">
                  <span>عمولة المنصة ({(Number(order.order_financials?.commission_rate ?? 0) * 100).toFixed(1)}%)</span>
                  <span>{(order.order_financials?.commission_yer ?? 0).toLocaleString()} ريال</span>
                </div>
              )}
            </div>

            {receipt && role !== 'store_manager' && (
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5 space-y-1.5">
                <p className="font-bold text-blue-900">
                  سند الدفع: مرجع <span dir="ltr">{receipt.reference_number}</span> — مبلغ{" "}
                  {receipt.amount_yer.toLocaleString()} ريال —{" "}
                  {receipt.status === "pending" ? "قيد المراجعة" : receipt.status === "approved" ? "معتمد ✅" : "مرفوض ❌"}
                </p>
                {receipt.image_path && <ReceiptImage path={receipt.image_path} />}
                {receipt.status === "pending" && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => review(receipt.id, "approved")}
                      className="flex-1 py-1.5 bg-[#15803D] text-white font-bold rounded-lg"
                    >
                      اعتماد السند
                    </button>
                    <button
                      onClick={() => review(receipt.id, "rejected")}
                      className="flex-1 py-1.5 bg-red-500 text-white font-bold rounded-lg"
                    >
                      رفض
                    </button>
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
  const [form, setForm] = useState({
    id: undefined as string | undefined,
    name: "",
    categoryId: "",
    unitType: "حبة",
    priceYer: "",
    stock: "",
    imageUrl: "",
    isOffer: false,
    priceMode: "fixed" as "fixed" | "options",
    options: [] as Array<{ label: string; priceYer: string }>,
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
  const emptyForm = { id: undefined, name: "", categoryId: "", unitType: "حبة", priceYer: "", stock: "", imageUrl: "", isOffer: false, priceMode: "fixed" as const, options: [] };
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
          priceYer: Number(form.priceYer),
          stock: Number(form.stock),
          imageUrl: form.imageUrl,
          isOffer: form.isOffer,
          priceOptions: form.priceMode === "options" ? form.options.filter((o) => o.label.trim() && Number(o.priceYer) > 0).map((o) => ({ label: o.label.trim(), priceYer: Math.round(Number(o.priceYer)) })) : [],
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
        <button onClick={() => setShowTop(!showTop)} className="bg-emerald-50 p-3 rounded-2xl border border-emerald-100 text-right">
          <span className="text-xs text-emerald-800 font-bold flex items-center justify-between">
            الأصناف الأكثر طلباً {showTop ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </span>
          <span className="text-lg font-black text-[#15803D]">{topSellers.length} منتجات</span>
        </button>
        <button onClick={() => setShowStale(!showStale)} className="bg-amber-50 p-3 rounded-2xl border border-amber-100 text-right">
          <span className="text-xs text-amber-800 font-bold flex items-center justify-between">
            راكدة / مخزون منخفض {showStale ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </span>
          <span className="text-lg font-black text-amber-700">{stale.length} أصناف</span>
        </button>
      </div>

      {showTop && (
        <div className="bg-white rounded-2xl border p-3 text-xs space-y-1">
          {topSellers.map((p) => (
            <div key={p.id} className="flex justify-between">
              <span>{p.name}</span>
              <span className="font-bold text-[#15803D]">{p.sales_quantity} مبيعاً</span>
            </div>
          ))}
        </div>
      )}
      {showStale && (
        <div className="bg-white rounded-2xl border p-3 text-xs space-y-1">
          {stale.map((p) => (
            <div key={p.id} className="flex justify-between">
              <span>{p.name}</span>
              <span className="font-bold text-amber-700">
                مخزون {p.stock_quantity} / مبيعات {p.sales_quantity}
              </span>
            </div>
          ))}
          {stale.length === 0 && <p className="text-gray-400">لا توجد أصناف راكدة 🎉</p>}
        </div>
      )}

      <div className="bg-white p-4 rounded-2xl border border-gray-200 space-y-3">
        <h4 className="font-bold text-xs text-gray-800 border-b pb-2">
          {form.id ? "تعديل صنف" : "إضافة صنف جديد"}
        </h4>
        <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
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
            className="p-2 border rounded-xl bg-white"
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
            required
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
            <label className="px-3 py-2 bg-[#F97316] text-white font-bold rounded-xl cursor-pointer">
              {uploading ? "جارٍ الرفع..." : "📷 رفع صورة من الجوال"}
              <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => uploadImage(e.target.files?.[0])} />
            </label>
            {form.imageUrl && <button type="button" className="text-red-600 font-bold" onClick={() => setForm({ ...form, imageUrl: "" })}>إزالة</button>}
          </div>
          <div className="md:col-span-2 border rounded-xl p-3 space-y-2">
            <p className="font-bold">طريقة عرض السعر للعميل</p>
            <div className="flex gap-4">
              <label className="flex items-center gap-1"><input type="radio" checked={form.priceMode === "fixed"} onChange={() => setForm({ ...form, priceMode: "fixed" })} /> سعر ثابت</label>
              <label className="flex items-center gap-1"><input type="radio" checked={form.priceMode === "options"} onChange={() => setForm({ ...form, priceMode: "options", options: form.options.length ? form.options : [{ label: "كيلو", priceYer: form.priceYer }] })} /> قائمة أوزان / فئات يختار منها العميل</label>
            </div>
            {form.priceMode === "options" && (
              <div className="space-y-2">
                <p className="text-[10px] text-gray-500">مثال: كيلو ← 800، نص كيلو ← 400، أو فئات بالمبلغ: 200 ← 200، 300 ← 300. يُخصم المخزون تلقائياً بنسبة سعر الخيار إلى السعر الأساسي للوحدة أعلاه.</p>
                {form.options.map((o, i) => (
                  <div key={i} className="flex gap-2">
                    <input placeholder="الوزن أو الفئة (كيلو، نص كيلو، 200...)" value={o.label} onChange={(e) => setForm({ ...form, options: form.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className="p-2 border rounded-xl flex-1" />
                    <input type="number" min="1" placeholder="السعر" value={o.priceYer} onChange={(e) => setForm({ ...form, options: form.options.map((x, j) => (j === i ? { ...x, priceYer: e.target.value } : x)) })} className="p-2 border rounded-xl w-24" />
                    <button type="button" className="text-red-600 font-bold px-2" onClick={() => setForm({ ...form, options: form.options.filter((_, j) => j !== i) })}>✕</button>
                  </div>
                ))}
                <button type="button" className="px-3 py-1.5 bg-[#15803D]/10 text-[#15803D] font-bold rounded-lg" onClick={() => setForm({ ...form, options: [...form.options, { label: "", priceYer: "" }] })}>+ إضافة وزن / فئة</button>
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
          <button type="submit" className="py-2 bg-[#15803D] text-white font-bold rounded-xl hover:bg-emerald-800">
            {form.id ? "تحديث الصنف" : "إضافة الصنف"}
          </button>
        </form>
      </div>

      <div className="space-y-2">
        {products.map((p) => (
          <div key={p.id} className="bg-white rounded-xl border p-3 flex items-center justify-between text-xs gap-2">
            <div className="min-w-0">
              <p className="font-bold text-gray-800 truncate">{p.name}</p>
              <p className="text-gray-400 text-[10px]">
                {p.price_yer.toLocaleString()} ريال — مخزون {p.stock_quantity}
                {p.stock_quantity <= p.low_stock_threshold && <span className="text-amber-600 font-bold"> ⚠️ منخفض</span>}
              </p>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button
                onClick={() =>
                  setForm({
                    id: p.id,
                    name: p.name,
                    categoryId: p.category_id ?? "",
                    unitType: p.unit_type,
                    priceYer: String(p.base_price_yer ?? p.price_yer),
                    stock: String(p.stock_quantity),
                    imageUrl: p.image_url ?? "",
                    isOffer: p.is_offer,
                    priceMode: Array.isArray(p.price_options) && p.price_options.length ? "options" : "fixed",
                    options: (Array.isArray(p.price_options) ? (p.price_options as Array<{ label: string; base_price_yer: number }>) : []).map((o) => ({ label: o.label, priceYer: String(o.base_price_yer) })),
                  })
                }
                className="px-2.5 py-1.5 bg-[#15803D]/10 text-[#15803D] font-bold rounded-lg"
              >
                تعديل
              </button>
              {confirmDelete === p.id ? (
                <>
                  <button onClick={() => remove(p.id)} className="px-2.5 py-1.5 bg-red-500 text-white font-bold rounded-lg">
                    تأكيد الحذف
                  </button>
                  <button onClick={() => setConfirmDelete(null)} className="px-2.5 py-1.5 bg-gray-100 text-gray-500 rounded-lg">
                    إلغاء
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setConfirmDelete(p.id)}
                  className="px-2.5 py-1.5 bg-red-50 text-red-600 font-bold rounded-lg"
                  aria-label="حذف"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportsTab() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, refetch, isFetching } = useQuery({
    queryKey: ["financial-report", from, to],
    queryFn: () => getFinancialReport({ data: { from: from || undefined, to: to || undefined } }),
  });

  const exportCsv = () => {
    if (!data) return;
    const header = "رقم الفاتورة,الإجمالي,نسبة العمولة,عمولة المنصة,صافي البقالة,الحالة,التاريخ\n";
    const rows = data.rows
      .map(
        (r) =>
          `${r.invoice_number},${r.total_yer},${(Number(r.commission_rate) * 100).toFixed(1)}%,${r.commission_yer},${r.merchant_net_yer},${STATUS_LABELS[r.status] ?? r.status},${new Date(r.created_at).toLocaleDateString("ar-YE")}`,
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `taksib-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const exportPdf = () => {
    if (!data) return;
    const w = window.open("", "_blank");
    if (!w) { toast.error("اسمح بفتح النوافذ المنبثقة لتنزيل التقرير"); return; }
    const esc = (v: unknown) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const rows = data.rows.map((r) => `<tr><td>${esc(r.invoice_number)}</td><td>${r.total_yer.toLocaleString()}</td><td>${(Number(r.commission_rate) * 100).toFixed(1)}%</td><td>${r.commission_yer.toLocaleString()}</td><td>${r.merchant_net_yer.toLocaleString()}</td><td>${esc(STATUS_LABELS[r.status] ?? r.status)}</td><td>${new Date(r.created_at).toLocaleDateString("ar-YE")}</td></tr>`).join("");
    w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>تقرير مالي - محلات صلاح السقاري ${new Date().toISOString().slice(0, 10)}</title><style>@page{size:A4;margin:12mm}body{font-family:Tahoma,Arial,sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}h1{color:#15803D;margin:0}p{color:#555}.cards{display:flex;gap:8px;margin:12px 0}.card{flex:1;border:1px solid #ddd;border-radius:8px;padding:8px}.card b{display:block;font-size:18px}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#15803D;color:#fff}th,td{border:1px solid #ddd;padding:6px;text-align:right}tr{break-inside:avoid}</style></head><body><h1>التقرير المالي — محلات صلاح السقاري</h1><p>الفترة: ${esc(from || "البداية")} إلى ${esc(to || "اليوم")} — تاريخ الإصدار: ${new Date().toLocaleString("ar-YE")}</p><div class="cards"><div class="card">عدد الفواتير<b>${data.totals.count}</b></div><div class="card">إجمالي المبيعات<b>${data.totals.sales.toLocaleString()} ريال</b></div><div class="card">عائد منصة تكسيب<b>${data.totals.commission.toLocaleString()} ريال</b></div><div class="card">صافي مستحق البقالة<b>${data.totals.merchantNet.toLocaleString()} ريال</b></div></div><table><thead><tr><th>الفاتورة</th><th>الإجمالي</th><th>العمولة</th><th>عائد تكسيب</th><th>صافي البقالة</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>${rows || '<tr><td colspan="7">لا توجد فواتير في هذه الفترة</td></tr>'}</tbody></table><p>بدعم وتشغيل منصة تكسيب للحلول الرقمية</p></body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white rounded-2xl border p-4 flex flex-wrap items-end gap-2">
        <label className="space-y-1">
          <span className="block text-gray-500">من تاريخ</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="p-2 border rounded-xl" />
        </label>
        <label className="space-y-1">
          <span className="block text-gray-500">إلى تاريخ</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="p-2 border rounded-xl" />
        </label>
        <button onClick={() => refetch()} className="py-2 px-4 bg-[#15803D] text-white font-bold rounded-xl">
          {isFetching ? "..." : "تحديث"}
        </button>
        <button onClick={exportCsv} className="py-2 px-4 bg-[#0F2137] text-white font-bold rounded-xl flex items-center gap-1">
          <Download className="w-3.5 h-3.5" /> Excel / CSV
        </button>
        <button onClick={exportPdf} className="py-2 px-4 bg-[#F97316] text-white font-bold rounded-xl flex items-center gap-1">
          <Download className="w-3.5 h-3.5" /> تنزيل PDF
        </button>
        <button onClick={() => window.print()} className="py-2 px-4 bg-gray-100 text-gray-700 font-bold rounded-xl flex items-center gap-1">
          <Printer className="w-3.5 h-3.5" /> طباعة
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border p-3">
              <p className="text-gray-400">عدد الفواتير</p>
              <p className="text-lg font-black text-gray-800">{data.totals.count}</p>
            </div>
            <div className="bg-white rounded-2xl border p-3">
              <p className="text-gray-400">إجمالي المبيعات</p>
              <p className="text-lg font-black text-gray-800">{data.totals.sales.toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-2xl border p-3">
              <p className="text-gray-400">عائد منصة تكسيب</p>
              <p className="text-lg font-black text-[#F97316]">{data.totals.commission.toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-2xl border p-3">
              <p className="text-gray-400">صافي مستحق البقالة</p>
              <p className="text-lg font-black text-[#15803D]">{data.totals.merchantNet.toLocaleString()}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border overflow-x-auto">
            <table className="w-full text-right">
              <thead className="bg-gray-50 text-gray-500">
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
                    <td className="p-2">{r.total_yer.toLocaleString()}</td>
                    <td className="p-2">{(Number(r.commission_rate) * 100).toFixed(1)}%</td>
                    <td className="p-2 text-[#F97316] font-bold">{r.commission_yer.toLocaleString()}</td>
                    <td className="p-2 text-[#15803D] font-bold">{r.merchant_net_yer.toLocaleString()}</td>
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

function SettingsTab({ settings, refresh, platform }: { settings: AdminData["settings"]; refresh: () => void; platform: boolean }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    ({ sar_exchange_rate: '535', ...Object.fromEntries(settings.map((s) => [s.key, s.value])) }),
  );

  const fields = [
    { key: "haseb_point_number", label: "رقم نقطة حاسب" },
    { key: 'haseb_point_name', label: 'اسم نقطة حاسب' },
    { key: "bank_account_number", label: "رقم الحساب البنكي (بنك الكريمي)" },
    { key: "account_holder_name", label: "اسم صاحب الحساب" },
    { key: 'sar_exchange_rate', label: 'سعر صرف الريال السعودي مقابل اليمني' },
    { key: "merchant_phone", label: "هاتف التاجر (لإشعارات البوت فقط — لا يظهر للعملاء)" },
    { key: 'google_site_verification', label: 'رمز تحقق Google Search Console' },
    { key: 'opening_hours', label: 'مواعيد العمل المعتمدة (مثال: Sa-Th 08:00-22:00)' },
  ].filter(f=>platform || !['merchant_phone','google_site_verification'].includes(f.key));

  const save = async () => {
    try {
      await updateStoreSettings({ data: { settings: fields.map((f) => ({ key: f.key, value: values[f.key] ?? "" })) } });
      toast.success("تم حفظ الإعدادات");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  };

  return (
    <div className="bg-white rounded-2xl border p-4 space-y-3 text-xs max-w-md">
      {fields.map((f) => (
        <label key={f.key} className="block space-y-1">
          <span className="text-gray-500 font-bold">{f.label}</span>
          <input
            type={f.key === 'sar_exchange_rate' ? 'number' : 'text'}
            min={f.key === 'sar_exchange_rate' ? '0.001' : undefined}
            step={f.key === 'sar_exchange_rate' ? 'any' : undefined}
            value={values[f.key] ?? ""}
            onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            className="w-full p-2 border rounded-xl"
          />
        </label>
      ))}
      <Button onClick={save} className="w-full">
        حفظ الإعدادات
      </Button>
    </div>
  );
}

function WhatsappTab({ logs }: { logs: AdminData["whatsappLogs"] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-2 text-xs">
      <Button variant="outline" onClick={async () => {
        try {
          const results = await sendPendingWhatsApp();
          toast.info(`قُبل للإرسال: ${results.filter(r => r.status === 'accepted').length}، بانتظار اعتماد القالب: ${results.filter(r => r.status === 'blocked_template').length}`);
        } catch (error) { toast.error(error instanceof Error ? error.message : 'تعذر الإرسال'); }
      }}>إرسال الرسائل المعلّقة</Button>
      {logs.length === 0 && <p className="text-center text-gray-400 py-8">لا توجد رسائل بعد</p>}
      {logs.map((log) => (
        <div key={log.id} className="bg-white rounded-xl border p-3">
          <button onClick={() => setOpen(open === log.id ? null : log.id)} className="w-full flex items-center justify-between">
            <span className="font-bold text-gray-700">
              {log.template} — <span dir="ltr">{log.recipient}</span>
              <span className="text-muted-foreground"> — {log.status}</span>
            </span>
            <span className="flex items-center gap-2 text-gray-400">
              <span className="text-[10px]">{new Date(log.created_at).toLocaleString("ar-YE")}</span>
              {open === log.id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </span>
          </button>
          {open === log.id && <pre className="mt-2 bg-gray-50 rounded-lg p-2 whitespace-pre-wrap text-[11px] text-gray-600">{log.body}</pre>}
        </div>
      ))}
    </div>
  );
}

function AdminPage() {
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
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4" dir="rtl">
        <div className="bg-white rounded-3xl p-6 text-center space-y-3 shadow-md max-w-xs w-full">
          <p className="font-bold text-gray-700 text-sm">لوحة التحكم تتطلب تسجيل الدخول</p>
          <button onClick={() => setAuthOpen(true)} className="w-full py-2.5 bg-[#15803D] text-white font-bold rounded-xl text-xs">
            تسجيل الدخول
          </button>
          <Link to="/" className="block text-[#15803D] text-xs font-bold">
            العودة للمتجر
          </Link>
        </div>
        {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4" dir="rtl">
        <div className="bg-white rounded-3xl p-6 text-center space-y-3 shadow-md max-w-xs w-full">
          <p className="font-bold text-gray-700 text-sm">هذا الحساب لا يملك صلاحية لوحة التحكم</p>
          <Link to="/" className="block text-[#15803D] text-xs font-bold">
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
    ...(storeOwner ? [{ id: "products", label: "المنتجات والمخزون" },{id:'credit',label:'حسابات الآجل'}, ...(!isOwner?[{id:'reports',label:'مبيعات المتجر'},{id:'settings',label:'إعدادات الدفع'}]:[])] : []),
    ...(isOwner
      ? [
          { id: "reports", label: "التقارير المالية" },
          { id: "settings", label: "الإعدادات" },
          { id: "whatsapp", label: "سجل واتساب" },
          { id: "users", label: "المستخدمون والصلاحيات" },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-10" dir="rtl">
      <header className="bg-white border-b border-[#15803D]/10 sticky top-0 z-40">
        <div className="max-w-md mx-auto md:max-w-5xl px-4 py-3 flex items-center justify-between">
          <div>
            <h1 className="font-black text-[#15803D]">لوحة تحكم محلات صلاح السقاري</h1>
            <p className="text-[10px] text-gray-400">
              {isOwner ? "مالك المنصة (تكسيب) — وصول كامل" : storeOwner ? 'مالك المتجر — إدارة المتجر' : 'مدير تشغيلي — تجهيز وشحن الطلبات'}
            </p>
          </div>
          <Link to="/" className="text-xs font-bold text-[#15803D] flex items-center gap-1">
            <ArrowRight className="w-4 h-4" />
            المتجر
          </Link>
        </div>
        <div className="max-w-md mx-auto md:max-w-5xl px-4 pb-2 flex gap-2 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap ${
                tab === t.id ? "bg-[#15803D] text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-md mx-auto md:max-w-5xl px-3 pt-4">
        {isLoading && <p className="text-center text-gray-400 text-xs py-10">جارٍ التحميل...</p>}
        {data && tab === "orders" && <OrdersTab orders={data.orders} role={data.role} refresh={refresh} />}
        {data && tab === "products" && <ProductsTab products={data.products} categories={data.categories} refresh={refresh} />}
        {data && storeOwner && tab === "reports" && <ReportsTab />}
        {data && storeOwner && tab === "settings" && <SettingsTab settings={data.settings} refresh={refresh} platform={isOwner}/>}
        {data && isOwner && tab === "whatsapp" && <WhatsappTab logs={data.whatsappLogs} />}
        {data && isOwner && tab === 'users' && <UsersPanel />}
        {data && storeOwner && tab === 'credit' && <CreditPanel role={data.role}/>}
      </main>
    </div>
  );
}
