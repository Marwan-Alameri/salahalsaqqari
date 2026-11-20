import { deliveryLabel } from '@/lib/client-rules';
import { STORE } from "@/config/store";
import { legacyPaymentContext, paymentDescription } from '@/lib/payment-context';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Upload, CheckCircle, Clock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getMyOrders, submitReceipt } from "@/lib/store.functions";
import { BankReceiptGuide } from '@/components/BankReceiptGuide';
import { ReceiptGuide } from "@/components/ReceiptGuide";
import { AuthModal } from "@/components/AuthModal";
import type { Session } from "@supabase/supabase-js";
import { CreditPanel } from '@/components/CreditPanel';
import { useStoreSettings, storeSettingsQuery } from '@/hooks/use-store-settings';
import { resolveSettings, formatStoreAmount } from '@/lib/store-settings';
import { Button } from '@/components/ui/button';
import { Printer } from 'lucide-react';

export const Route = createFileRoute("/orders")({
  staticData: { sitemap: false },
  loader: ({ context }) => context.queryClient.ensureQueryData(storeSettingsQuery),
  head: ({ loaderData }) => {
    const settings = resolveSettings(Object.entries(loaderData ?? {}).map(([key,value])=>({key,value})));
    return ({
    meta: [
      { name: 'robots', content: 'noindex, nofollow' },
      { title: `طلباتي | ${settings.store_name_ar}` },
      { name: "description", content: `تابع طلباتك وارفع سندات الدفع في ${settings.store_name_ar}` },
      { property: "og:title", content: `طلباتي | ${settings.store_name_ar}` },
      { property: "og:description", content: "تابع طلباتك وارفع سندات الدفع." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }); },
  component: OrdersPage,
});

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  awaiting_payment: { label:"بانتظار السداد", color:"bg-brand-accent/15 text-brand-dark" },
  payment_review: { label:"جاري المطابقة والقبول", color:"bg-brand-accent/15 text-brand-dark" },
  processing: { label:"قيد التجهيز", color:"bg-brand-accent/15 text-brand-dark" },
  pending_payment: { label: "بانتظار السداد ورفع السند", color: "bg-brand-accent/15 text-brand-dark" },
  receipt_submitted: { label: "السند قيد المراجعة", color: "bg-brand-accent/15 text-brand-dark" },
  confirmed: { label: "تم تأكيد الطلب", color: "bg-brand-accent/15 text-brand-dark" },
  preparing: { label: "قيد التجهيز", color: "bg-brand-accent/15 text-brand-dark" },
  out_for_delivery: { label: "في الطريق إليك 🛵", color: "bg-brand-accent/15 text-brand-dark" },
  delivered: { label: "تم التسليم ✅", color: "bg-muted text-muted-foreground" },
  cancelled: { label: "ملغي", color: "bg-destructive/10 text-destructive" },
};

type OrderRow = {
  store_context?: Record<string, string>;
  id: string;
  invoice_number: string;
  status: string;
  total_yer: number;
  payment_method: string;
  payment_context?:unknown; payment_verified_at?:string|null;
  courier_name: string | null;
  created_at: string;
  expires_at: string | null;
  payment_destination: string | null;
  payment_recipient_name: string | null;
  order_items: Array<{ id: string; name: string; unit_type: string; quantity: number; line_total_yer: number }>;
  payment_receipts: Array<{ id: string; reference_number: string; status: string; rejection_reason: string | null }>;
};

function ReceiptForm({ order, onDone }: { order: OrderRow; onDone: () => void }) {
  const payment=legacyPaymentContext(order);
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState(String(payment.amount));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      let imagePath: string | undefined;
      if (!file) throw new Error('أرفق صورة سند السداد');
      if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024) throw new Error('أرفق صورة JPG أو PNG أو WebP لا تتجاوز 5 ميجابايت');
      if (file) {
        const { data: userData } = await supabase.auth.getUser();
        const ext = file.name.split(".").pop() || "jpg";
        if (!userData.user) throw new Error('سجل الدخول أولاً');
        imagePath = `${userData.user.id}/${order.id}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("receipts").upload(imagePath, file);
        if (upErr) throw upErr;
      }
      await submitReceipt({
        data: { orderId: order.id, referenceNumber: reference, amountYer: Number(amount), imagePath: imagePath || "" },
      });
      toast.success("تم رفع السند بنجاح، سيُراجع ويُعتمد طلبك قريباً");
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر رفع السند");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-brand-accent/15 border border-border rounded-xl p-3 space-y-2 text-xs">
      <h4 className="font-bold text-brand-dark">{payment.method==='haseb'?'رفع سند حاسب النهائي PAID':'رفع بيان التحويل البنكي'}</h4>
      <p className="text-destructive">شاشة تأكيد السداد المسبقة مرفوضة؛ السند يخضع للفحص ثم لمطابقة كشف الحساب لدى التاجر.</p>
      <p>{paymentDescription(payment)}</p>
      {order.expires_at && <p>آخر موعد للسداد: {new Date(order.expires_at).toLocaleString('ar-YE')}</p>}
      {order.payment_method === 'haseb' ? <ReceiptGuide /> : <BankReceiptGuide />}
      <input
        type="text"
        required
        placeholder="رقم المرجع البنكي / رقم العملية *"
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        className="w-full p-2 rounded-lg border bg-card"
        dir="ltr"
      />
      <input
        type="number"
        required
        step="0.01"
        placeholder={`مبلغ التحويل ${payment.currency} *`}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="w-full p-2 rounded-lg border bg-card"
        dir="ltr"
      />
      <label className="flex items-center gap-2 bg-card border rounded-lg p-2 cursor-pointer text-muted-foreground">
        <Upload className="w-4 h-4 text-brand-primary" />
        <span>{file ? file.name : "إرفاق صورة السند *"}</span>
        <input type="file" required accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <Button variant="unstyled"
        type="submit"
        disabled={busy}
        className="w-full py-2 bg-brand-primary text-primary-foreground font-bold rounded-lg disabled:opacity-50"
      >
        {busy ? "جارٍ الرفع..." : "إرسال السند للمراجعة"}
      </Button>
    </form>
  );
}

function OrdersPage() {
  const settings = useStoreSettings();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["my-orders"],
    queryFn: () => getMyOrders(),
    enabled: !!session,
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
  });

  if (session === undefined) return null;

  if (!session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4" dir="rtl">
        <div className="bg-card rounded-3xl p-6 text-center space-y-3 shadow-md max-w-xs w-full">
          <p className="font-bold text-foreground text-sm">سجّل الدخول لعرض طلباتك</p>
          <Button variant="unstyled"
            onClick={() => setAuthOpen(true)}
            className="w-full py-2.5 bg-brand-primary text-primary-foreground font-bold rounded-xl text-xs"
          >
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

  return (
    <div className="min-h-screen bg-background pb-10" dir="rtl">
      <header className="print-hide bg-card border-b border-brand-primary/10 sticky top-0 z-40">
        <div className="max-w-md mx-auto md:max-w-4xl px-4 py-3 grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:flex sm:justify-between">
          <h1 className="font-black text-brand-primary min-w-0 break-words">طلباتي — {settings.store_name_ar}</h1>
          <Link to="/" className="text-xs font-bold text-brand-primary flex items-center gap-1">
            <ArrowRight className="w-4 h-4" />
            العودة للمتجر
          </Link>
        </div>
      </header>

      <main className="max-w-md mx-auto md:max-w-4xl px-3 pt-4 space-y-4">
        <div className="print-hide"><CreditPanel /></div>
        {isLoading && <p className="text-center text-muted-foreground text-xs py-10">جارٍ التحميل...</p>}
        {!isLoading && orders.length === 0 && (
          <div className="text-center py-16 text-muted-foreground text-sm">
            لا توجد طلبات بعد.
            <Link to="/" className="block text-brand-primary font-bold mt-2">
              ابدأ التسوق الآن
            </Link>
          </div>
        )}

        {(orders as OrderRow[]).map((order) => {
          const orderSettings = resolveSettings(Object.entries(order.store_context && Object.keys(order.store_context).length ? order.store_context : settings).map(([key,value])=>({key,value})));
          const status = STATUS_LABELS[order.status] ?? { label: order.status, color: "bg-muted text-muted-foreground" };
          const receipt = order.payment_receipts?.[0];
          const payment=legacyPaymentContext(order);
          return (
            <div key={order.id} data-order={order.id} className="print-invoice bg-card rounded-2xl border border-border shadow-sm p-4 space-y-3 text-xs">
              <div className="flex items-center gap-3"><img src={orderSettings.logo_url} alt="شعار المتجر" className="size-10 object-contain"/><strong>{orderSettings.store_name_ar}</strong><Button variant="outline" size="icon" className="print-hide ms-auto" aria-label="طباعة الفاتورة" title="طباعة الفاتورة" onClick={()=>{document.querySelectorAll('.print-invoice').forEach(el=>el.classList.toggle('print-hide',el.getAttribute('data-order')!==order.id));window.print();document.querySelectorAll('.print-invoice').forEach(el=>el.classList.remove('print-hide'));}}><Printer className="size-4"/></Button></div>
              <div className="flex items-center justify-between">
                <span className="font-black text-foreground">{order.invoice_number}</span>
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${status.color}`}>{status.label}</span>
              </div>
              <div className="text-[10px] text-muted-foreground">
                {new Date(order.created_at).toLocaleString("ar-YE")}
              </div>
              <p className="break-words">{paymentDescription(payment)}</p>
              {order.payment_verified_at&&<p className="text-brand-primary font-bold">تم السداد — تم التحقق من وصول الأموال {new Date(order.payment_verified_at).toLocaleString('ar-YE')}</p>}

              <div className="space-y-1 border-t pt-2">
                {order.order_items.map((item) => (
                  <div key={item.id} className="flex justify-between text-muted-foreground">
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-bold">{formatStoreAmount(item.line_total_yer,orderSettings)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-muted-foreground pt-1">
                  <span>التوصيل</span>
                  <span className="text-brand-primary font-bold">{deliveryLabel(legacyPaymentContext(order).salesMode, settings.wholesale_delivery_mode)} 🚚</span>
                </div>
                <div className="flex justify-between font-black text-sm pt-1 border-t">
                  <span>الإجمالي</span>
                  <span className="text-brand-primary">{formatStoreAmount(order.total_yer,orderSettings)}</span>
                </div>
              </div>

              {order.courier_name && (
                <p className="text-muted-foreground">🙍🏻‍♂️ مندوب التوصيل: {order.courier_name}</p>
              )}

              {["pending_payment","awaiting_payment"].includes(order.status) && (
                <div className="print-hide"><ReceiptForm
                  order={order}
                  onDone={() => queryClient.invalidateQueries({ queryKey: ["my-orders"] })}
                /></div>
              )}

              {receipt && (
                <div
                  className={`rounded-xl p-2.5 flex items-center gap-2 ${
                    receipt.status === "approved"
                      ? "bg-brand-accent/15 text-brand-dark"
                      : receipt.status === "rejected"
                        ? "bg-destructive/10 text-destructive"
                        : "bg-brand-accent/15 text-brand-dark"
                  }`}
                >
                  {receipt.status === "approved" ? (
                    <CheckCircle className="w-4 h-4" />
                  ) : receipt.status === "rejected" ? (
                    <XCircle className="w-4 h-4" />
                  ) : (
                    <Clock className="w-4 h-4" />
                  )}
                  <span className="font-bold">
                    السند {receipt.reference_number}:{" "}
                    {receipt.status === "approved"
                      ? "معتمد ✅"
                      : receipt.status === "rejected"
                        ? `مرفوض — ${receipt.rejection_reason ?? "غير مطابق"}. أعد رفع سند صحيح.`
                        : "قيد المراجعة"}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        <p className="text-center text-[10px] text-muted-foreground pt-4">{settings.support_note}</p>
      </main>
    </div>
  );
}
