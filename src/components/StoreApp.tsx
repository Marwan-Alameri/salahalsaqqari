import { useStoreSettings } from '@/hooks/use-store-settings';
import { formatStoreAmount } from '@/lib/store-settings';
import { STORE } from "@/config/store";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  MapPin,
  Truck,
  CheckCircle,
  LogOut,
  X,
  Home,
  User,
  Package,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { createOrder } from "@/lib/store.functions";
import { FirstVisitGuide } from "./FirstVisitGuide";
import { DraggableWarningButton } from './DraggableWarningButton';
import { Button } from '@/components/ui/button';
import { AuthModal } from "@/components/AuthModal";

import type { Session } from "@supabase/supabase-js";

type Category = { id: string; name: string; icon: string | null; sort_order: number };
type Product = {
  id: string;
  category_id: string | null;
  name: string;
  unit_type: string;
  price_yer: number;
  stock: number;
  image_url: string | null;
  is_offer: boolean;
  price_options: Array<{ label: string; price_yer: number }>;
};
type CartItem = { product: Product; quantity: number; option?: number | undefined };
const itemKey = (id: string, option?: number) => `${id}:${option ?? ""}`;
const itemPrice = (i: { product: Product; option?: number | undefined }) => (i.option === undefined ? i.product.price_yer : i.product.price_options?.[i.option]?.price_yer ?? 0);

const PAYMENT_METHODS = [
  { id: "haseb" as const, label: "خدمة سداد حاسب / بنك الكريمي 💳" },
  { id: "kuraimi_account" as const, label: "حساب بالريال اليمني / بنك الكريمي 💳" },
];

export default function StoreApp() {
  const settings = useStoreSettings();
  const amount = (yer: number) => formatStoreAmount(yer, settings);
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [warnHidden, setWarnHidden] = useState(false);
  const [guideSignal, setGuideSignal] = useState(0);

  // بيانات إتمام الطلب
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [street, setStreet] = useState("");
  const [addressNotes, setAddressNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"haseb" | "kuraimi_account" | "credit">("haseb");
  const [creditEligible, setCreditEligible] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{ id: string; invoice_number: string; total_yer: number } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setCreditEligible(false);
      setIsAdmin(false);
      return;
    }
    supabase.from("credit_accounts").select("is_active").eq("user_id",session.user.id).maybeSingle().then(({data})=>setCreditEligible(data?.is_active===true));
    Promise.all([
      supabase.rpc("has_role", { _user_id: session.user.id, _role: "store_manager" }),
      supabase.rpc("has_role", { _user_id: session.user.id, _role: "platform_owner" }),
      supabase.rpc("has_role", { _user_id: session.user.id, _role: "platform_admin" }),
      supabase.rpc("has_role", { _user_id: session.user.id, _role: "store_owner" }),
    ]).then(results => setIsAdmin(results.some(r => r.data === true)));
  }, [session]);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("*").order("sort_order");
      if (error) throw error;
      return data as Category[];
    },
  });

  const { data: products = [], isPending: productsLoading, error: productsError, refetch: reloadProducts } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("id, category_id, name, unit_type, price_yer, stock_quantity, image_url, is_offer, price_options")
        .eq("is_active", true);
      if (error) throw error;
      return (data ?? []).map(p=>({...p,stock:p.stock_quantity,price_options:Array.isArray(p.price_options)?p.price_options:[]})) as unknown as Product[];
    },
    refetchInterval: 5000,
  });

  const setting = (key: string) => key === 'bank_account_number' ? settings.kuraimi_yer_account : settings[key as keyof typeof settings] ?? '';
  const paymentMethods = PAYMENT_METHODS.filter(m => settings[m.id === 'haseb' ? 'haseb_enabled' : 'kuraimi_yer_enabled'] === 'true');
  const availableMethods = creditEligible && settings.credit_enabled === 'true' ? [...paymentMethods, { id: 'credit' as const, label: 'الشراء بالآجل' }] : paymentMethods;
  useEffect(() => { if (!availableMethods.some(m => m.id === paymentMethod) && availableMethods[0]) setPaymentMethod(availableMethods[0].id); }, [settings.haseb_enabled, settings.kuraimi_yer_enabled, settings.credit_enabled, creditEligible, paymentMethod]);

  const filteredProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          (selectedCategory === "all" || p.category_id === selectedCategory) &&
          p.name.toLowerCase().includes(searchQuery.toLowerCase()),
      ).sort((a, b) => Number(b.is_offer) - Number(a.is_offer)),
    [products, selectedCategory, searchQuery],
  );

  const totalYER = useMemo(() => cart.reduce((sum, i) => sum + Math.round(itemPrice(i) * i.quantity), 0), [cart]);
  const cartCount = cart.reduce((a, c) => a + c.quantity, 0);

  // السلة الذكية: لا تنبثق إجبارياً، فقط يزيد العداد
  const stepOf = (product: Product, option?: number) => (option === undefined && /كيلو|كجم|كغ/.test(product.unit_type) ? 0.25 : 1);
  const addToCart = (product: Product, option?: number) => {
    if (product.stock <= 0) return;
    if ((product.price_options?.length ?? 0) && option === undefined) option = 0;
    setCart((prev) => {
      const k = itemKey(product.id, option);
      const existing = prev.find((i) => itemKey(i.product.id, i.option) === k);
      const step = stepOf(product, option);
      if (existing) {
        if (option === undefined && existing.quantity >= product.stock) {
          toast.warning(`الكمية المتاحة هي ${product.stock} فقط`);
          return prev;
        }
        return prev.map((i) => (itemKey(i.product.id, i.option) === k ? { ...i, quantity: option === undefined ? Math.min(product.stock, i.quantity + step) : i.quantity + 1 } : i));
      }
      return [...prev, { product, option, quantity: option === undefined ? Math.min(product.stock, step) : 1 }];
    });
  };

  const updateQty = (k: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (itemKey(i.product.id, i.option) !== k) return i;
          const q = Math.round((i.quantity + delta * stepOf(i.product, i.option)) * 1000) / 1000;
          return { ...i, quantity: i.option === undefined ? Math.min(i.product.stock, q) : q };
        })
        .filter((i) => i.quantity > 0),
    );
  };

  const handleCheckout = async () => {
    if (!session) {
      setAuthOpen(true);
      toast.info("سجّل الدخول أولاً لإتمام طلبك");
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !neighborhood.trim()) {
      toast.error("أدخل الاسم ورقم الجوال واسم الحي");
      return;
    }
    setPlacing(true);
    try {
      const order = await createOrder({
        data: {
          items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity, ...(i.option !== undefined ? { option: i.option } : {}) })),
          customerName,
          customerPhone,
          neighborhood,
          street,
          addressNotes,
          paymentMethod,
        },
      });
      setPlacedOrder(order);
      setCart([]);
      setCartOpen(false);
      queryClient.invalidateQueries({ queryKey: ["products"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذر إنشاء الطلب");
    } finally {
      setPlacing(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    toast.success("تم تسجيل الخروج");
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans pb-20 md:pb-6" dir="rtl">
      {/* الترويسة */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md shadow-sm border-b border-brand-primary/10">
        <div className="max-w-md mx-auto md:max-w-6xl px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center shadow-md border border-brand-primary/20 overflow-hidden">
             <img src={settings.logo_url} alt={`شعار ${settings.store_name_ar}`} className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base md:text-lg font-black text-brand-secondary">{settings.store_name_ar}</h1>
                <span className="bg-brand-accent text-[#231F20] text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                  تجزئة تعز
                 </span>

              </div>
              <p className="text-[10px] text-gray-500 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#F97316]" />
                تعز - اليمن
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {session ? (
              <div className="flex items-center gap-1 bg-brand-primary/10 text-brand-primary text-xs px-2.5 py-1 rounded-full font-bold">
                <UserCheck className="w-3.5 h-3.5" />
                <span className="max-w-[70px] truncate">{session.user.email}</span>
                <button onClick={signOut} className="text-red-500 mr-1" aria-label="خروج">
                  <LogOut className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setAuthOpen(true)}
                className="text-xs font-bold text-brand-primary hover:bg-brand-primary/10 px-2.5 py-1.5 rounded-xl transition"
              >
                دخول
              </button>
            )}

            {isAdmin && (
              <Link to="/admin" className="bg-[#0F2137] text-white text-xs font-bold px-2.5 py-1.5 rounded-xl">
                لوحة التحكم
              </Link>
            )}

            <button
              onClick={() => setCartOpen(true)}
              className="relative bg-brand-primary text-white p-2 rounded-xl shadow-md hover:bg-emerald-800 transition"
              aria-label="السلة"
            >
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#F97316] text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="bg-brand-primary/5 border-t border-b border-brand-primary/10 py-1.5 px-4 text-xs">
          <div className="max-w-md mx-auto md:max-w-6xl flex items-center justify-between text-gray-700">
            <span className="flex items-center gap-1 text-[11px] font-semibold">
              <Truck className="w-3.5 h-3.5 text-[#F97316]" />
              توصيل مجاني
            </span>
            {session && (
              <Link to="/orders" className="text-brand-primary font-bold text-[10px] flex items-center gap-1">
                <Package className="w-3 h-3" />
                طلباتي
              </Link>
            )}
          </div>
        </div>
      {warnHidden ? (
        <DraggableWarningButton onOpen={() => setWarnHidden(false)} />
      ) : (
      <div role="alert" onClick={() => setWarnHidden(true)} className="relative bg-destructive text-destructive-foreground text-[11px] md:text-xs font-bold px-8 py-2 text-center flex items-center justify-center gap-2 flex-wrap cursor-pointer">
        <Button variant="ghost" size="icon" onClick={() => setWarnHidden(true)} aria-label="إخفاء التنبيه" className="absolute left-2 top-1.5 bg-background/20 rounded-full size-6 text-destructive-foreground"><X className="size-4" /></Button>
        <span className="block">⚠️ تنبيه: لا تقم بالدفع أولاً! أنشئ طلبك من المتجر، ثم ادفع وارفع صورة السند من صفحة «طلباتي».</span>
          <span className="block w-full">🔒 رقم جوالك لا يُرسل لأي أحد، ويُستخدم فقط لإرسال تحديثات طلبك وتأكيد الاستلام عبر بوت شركة تكسيب.</span>
        <Button size="sm" onClick={(e) => { e.stopPropagation(); setGuideSignal((n) => n + 1); }} className="bg-background text-destructive rounded-full px-3 h-auto py-0.5 font-black">
          تعليمات الشراء
        </Button>
      </div>
      )}
      </header>

      <main className="max-w-md mx-auto md:max-w-6xl px-3 pt-3">
        {/* اللافتة */}
        <div className="relative rounded-2xl bg-gradient-to-r from-brand-primary via-emerald-700 to-brand-primary text-white p-4 mb-4 shadow-md overflow-hidden">
          <div className="absolute right-0 top-0 w-32 h-32 bg-[#F97316]/20 rounded-full blur-2xl" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="space-y-1 max-w-[70%]">
                 <span className="bg-brand-accent text-[#231F20] text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                 مقاضي البيت الطازجة 🍏

                    </span>
              <h2 className="text-base md:text-xl font-black">{settings.welcome_note}</h2>
              <p className="text-[11px] text-emerald-100 leading-tight">
                {settings.store_description}
              </p>
            </div>
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center p-1 border border-white/20 overflow-hidden shadow-lg">
              <img src={settings.logo_url} alt={`شعار ${settings.store_name_ar}`} className="w-full h-full object-cover rounded-xl" />
            </div>
          </div>
        </div>

        {settings.banner_url && <img src={settings.banner_url} alt={settings.store_name_ar} className="w-full aspect-[3/1] object-cover mb-4" />}
        {/* البحث */}
        <div className="relative mb-4">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن أغراضك (روتي، حفاضات، حليب، كيك...)"
            className="w-full pr-9 pl-4 py-2.5 bg-white rounded-2xl border border-gray-200 text-xs text-gray-800 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 outline-none shadow-sm transition"
          />
        </div>

        {/* الأقسام */}
        <div className="mb-5 overflow-x-auto pb-1">
          <div className="flex items-center gap-3 min-w-max">
            <button
              onClick={() => setSelectedCategory("all")}
              className={`flex flex-col items-center gap-1 p-2 rounded-2xl text-xs font-bold transition-all w-20 ${
                selectedCategory === "all"
                  ? "bg-brand-primary text-white shadow-md scale-105"
                  : "bg-white text-gray-700 border border-gray-100 hover:bg-gray-50"
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-lg">🏬</div>
              <span className="text-[11px]">الكل</span>
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex flex-col items-center gap-1 p-2 rounded-2xl text-xs font-bold transition-all w-24 ${
                  selectedCategory === cat.id
                    ? "bg-brand-primary text-white shadow-md scale-105"
                    : "bg-white text-gray-700 border border-gray-100 hover:bg-gray-50"
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-[#F97316]/10 flex items-center justify-center text-lg">
                  {cat.icon}
                </div>
                <span className="text-[10px] truncate w-full text-center">{cat.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* المنتجات */}
        {productsError ? (
          <div role="alert" className="py-6 text-center text-destructive space-y-2">
            <p>تعذر تحميل المنتجات</p>
            <Button variant="outline" onClick={() => reloadProducts()}>إعادة المحاولة</Button>
          </div>
        ) : productsLoading ? (
          <p role="status" className="py-6 text-center text-muted-foreground">جارٍ تحميل المنتجات...</p>
        ) : filteredProducts.length === 0 ? (
          <p role="status" className="py-6 text-center text-muted-foreground">{products.length ? 'لا توجد منتجات مطابقة' : 'لا توجد منتجات متاحة حالياً'}</p>
        ) : null}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredProducts.map((product) => {
            const isOut = product.stock <= 0;
            const opt = (product.price_options?.length ?? 0) ? (chosen[product.id] ?? 0) : undefined;
            const pk = itemKey(product.id, opt);
            const inCart = cart.find((c) => itemKey(c.product.id, c.option) === pk);
            return (
              <div
                key={product.id}
                className="bg-white rounded-2xl p-3 border border-gray-100 shadow-sm hover:shadow-md transition flex flex-col justify-between relative group"
              >
                <div className="absolute top-2 right-2 z-10">
                  {isOut ? (
                    <span className="bg-red-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full">نفدت الكمية</span>
                  ) : product.is_offer ? (
                    <span className="bg-[#F97316] text-white text-[8px] font-black px-1.5 py-0.5 rounded-full">عرض خاص 🎁</span>
                  ) : null}
                </div>
                <div>
                  <div className="relative h-28 bg-gray-50 rounded-xl overflow-hidden mb-2">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-3xl">🛒</div>
                    )}
                  </div>
                  <h3 className="font-bold text-xs text-gray-800 leading-tight line-clamp-2 min-h-[32px]">{product.name}</h3>
                  {(product.price_options?.length ?? 0) ? (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(product.price_options ?? []).map((o, i) => (
                        <button key={i} onClick={() => setChosen((c) => ({ ...c, [product.id]: i }))} className={`text-[10px] font-bold px-1.5 py-0.5 rounded-lg border ${opt === i ? "bg-brand-primary text-white border-brand-primary" : "bg-white text-gray-700 border-gray-200"}`}>
                          {o.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-gray-400 mt-0.5 font-semibold">الوحدة: {product.unit_type}</p>
                  )}
                </div>
                <div className="mt-2 pt-2 border-t border-gray-50 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-black text-brand-primary">{amount(itemPrice({ product, option: opt }))}</span>
                    <span className="text-[9px] text-gray-400 mr-0.5">ريال</span>
                  </div>
                  {inCart ? (
                    <div className="flex items-center gap-1 bg-brand-primary/10 p-1 rounded-xl">
                      <button
                        onClick={() => updateQty(pk, -1)}
                        className="w-5 h-5 bg-white text-brand-primary rounded-lg font-bold text-xs flex items-center justify-center shadow-xs"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold px-1 text-brand-primary">{inCart.quantity}</span>
                      <button
                        onClick={() => addToCart(product, opt)}
                        className="w-5 h-5 bg-brand-primary text-white rounded-lg font-bold text-xs flex items-center justify-center shadow-xs"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(product, opt)}
                      disabled={isOut}
                      className={`w-7 h-7 rounded-xl flex items-center justify-center transition ${
                        isOut
                          ? "bg-gray-100 text-gray-300 cursor-not-allowed"
                          : "bg-brand-primary text-white hover:bg-emerald-800 active:scale-95 shadow-xs"
                      }`}
                      aria-label="أضف للسلة"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* التذييل */}
      <footer className="max-w-md mx-auto md:max-w-6xl px-3 mt-8 text-center">
        <p className="text-[10px] text-gray-400">{settings.support_note}</p>
        <p className="text-[10px] text-gray-400">الدعم الفني: دعم منصة تكسيب للحلول الرقمية</p>
        <a href="https://wa.me/967734370578?text=%D8%A3%D8%B1%D9%8A%D8%AF%20%D8%A7%D9%84%D8%A5%D8%A8%D9%84%D8%A7%D8%BA%20%D8%B9%D9%86%20%D9%85%D8%B4%D9%83%D9%84%D8%A9" target="_blank" rel="noopener noreferrer" className="inline-block mt-2 mb-20 md:mb-4 px-4 py-2 rounded-full bg-brand-primary text-white text-xs font-bold">التواصل مع شركة تكسيب للإبلاغ عن أي مشكلة</a>
      </footer>

      {/* التنقل السفلي للجوال */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-200 py-1.5 px-6 md:hidden">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <button className="flex flex-col items-center gap-0.5 text-[10px] font-bold text-brand-primary">
            <Home className="w-5 h-5" />
            <span>الرئيسية</span>
          </button>
          <button
            onClick={() => setCartOpen(true)}
            className="relative flex flex-col items-center gap-0.5 text-[10px] font-bold text-gray-400"
          >
            <ShoppingCart className="w-5 h-5 text-brand-primary" />
            <span>السلة</span>
            {cartCount > 0 && (
              <span className="absolute -top-1 right-2 bg-[#F97316] text-white text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                {cartCount}
              </span>
            )}
          </button>
          <button
            onClick={() => (session ? null : setAuthOpen(true))}
            className="flex flex-col items-center gap-0.5 text-[10px] font-bold text-gray-400"
          >
            <User className="w-5 h-5" />
            <span>حسابي</span>
          </button>
        </div>
      </div>

      {/* السلة وإتمام الطلب */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-white h-full flex flex-col justify-between shadow-2xl" dir="rtl">
            <div className="bg-brand-primary text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <ShoppingCart className="w-4 h-4" />
                مقاضي السلة
              </h3>
              <button onClick={() => setCartOpen(false)} className="text-white p-1" aria-label="إغلاق">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-3 text-xs">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-gray-400">السلة فارغة حالياً</div>
              ) : (
                <>
                  {cart.map((item) => (
                    <div key={itemKey(item.product.id, item.option)} className="bg-gray-50 p-2.5 rounded-xl flex items-center justify-between border">
                      <div>
                        <h4 className="font-bold text-gray-800">{item.product.name}{item.option !== undefined && ` (${item.product.price_options?.[item.option]?.label})`}</h4>
                        <span className="text-[10px] text-gray-500">
                          {item.quantity} × {amount(itemPrice(item))}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border">
                        <button onClick={() => updateQty(itemKey(item.product.id, item.option), -1)} className="font-bold">-</button>
                        <span className="font-bold">{item.quantity}</span>
                        <button onClick={() => updateQty(itemKey(item.product.id, item.option), 1)} className="font-bold">+</button>
                      </div>
                    </div>
                  ))}

                  <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100 space-y-2">
                    <h4 className="font-bold text-gray-800">بيانات التسليم:</h4>
                    <input
                      type="text"
                      placeholder="الاسم الكامل *"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-white text-xs"
                    />
                    <input
                      type="tel"
                      placeholder="رقم الجوال *"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-white text-xs"
                      dir="ltr"
                    />
                    <input
                      type="text"
                      placeholder="اسم الحي *"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-white text-xs"
                    />
                    <input
                      type="text"
                      placeholder="الشارع / أقرب معلم"
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-white text-xs"
                    />
                    <input
                      type="text"
                      placeholder="ملاحظات العنوان (اختياري)"
                      value={addressNotes}
                      onChange={(e) => setAddressNotes(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-white text-xs"
                    />

                    <h4 className="font-bold text-gray-800 pt-1">طريقة السداد:</h4>
                    <div className="space-y-1">
                      {availableMethods.map((m) => (
                        <label key={m.id} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="pay"
                            checked={paymentMethod === m.id}
                            onChange={() => setPaymentMethod(m.id)}
                          />
                          <span>{m.label}</span>
                        </label>
                      ))}
                    </div>

                    {paymentMethod !== "credit" && <div className="bg-white rounded-lg border p-2.5 space-y-1 text-[11px]">
                      {paymentMethod === "haseb" ? (
                        <p>
                          <span className="font-bold text-gray-700">رقم نقطة حاسب: </span>
                          <span className="font-black text-brand-primary" dir="ltr">{setting("haseb_point_number")}</span>
                        </p>
                      ) : (
                        <p>
                          <span className="font-bold text-gray-700">رقم الحساب البنكي: </span>
                          <span className="font-black text-brand-primary" dir="ltr">{setting("bank_account_number")}</span>
                        </p>
                      )}
                      <p>
                        <span className="font-bold text-gray-700">اسم صاحب الحساب: </span>
                        <span className="font-black text-brand-primary">{setting("account_holder_name")}</span>
                      </p>
                      {paymentMethod === 'haseb' && <p className="text-muted-foreground">اسم نقطة حاسب: {setting('haseb_point_name')}</p>}
                      {paymentMethod === 'kuraimi_account' && /^0+$/.test(setting('bank_account_number')) && <p className="text-destructive">الحساب البنكي غير مفعّل حالياً؛ اختر حاسب.</p>}
                      <p className="text-gray-400">لا تحوّل قبل تأكيد الطلب والحصول على كود كود {settings.invoice_prefix} . لديك {settings.reservation_minutes} دقيقة للسداد ورفع السند النهائي.</p>
                    </div>}
                  </div>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-4 bg-gray-50 border-t space-y-2">
                <div className="flex justify-between text-xs font-bold text-gray-600">
                  <span>التوصيل:</span> 
                  <span className="text-brand-primary">مجاناً 🚚</span>
                </div>
                <div className="flex justify-between font-bold text-sm">
                  <span>الإجمالي:</span>
                  <span className="text-brand-primary font-black">{amount(totalYER)}</span>
                </div>
                <button
                  onClick={handleCheckout}
                  disabled={placing || !availableMethods.length}
                  className="w-full py-3 bg-brand-primary text-white font-black rounded-xl shadow-md text-xs disabled:opacity-50"
                >
                  {placing ? "جارٍ إنشاء الطلب..." : "تأكيد الطلب"}
                </button>
                <p className="text-center text-[9px] text-gray-400">{settings.support_note}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* نجاح الطلب */}
      {placedOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-emerald-100 text-xs" dir="rtl">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 bg-emerald-100 text-brand-primary rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-8 h-8" />
              </div>
              <h3 className="font-black text-base text-gray-800">تم استلام طلبك بنجاح!</h3>
              <p className="text-gray-500">الفاتورة: {placedOrder.invoice_number}</p>
            </div>
            <div className="bg-gray-50 p-3 rounded-xl flex justify-between font-bold">
              <span>المبلغ الإجمالي:</span>
              <span className="text-brand-primary">{amount(placedOrder.total_yer)}</span>
            </div>
            <p className="text-gray-500 text-center leading-relaxed">
              {paymentMethod === "credit" ? "تم إرسال طلبك إلى قسم التجهيز بحسابك الآجل المعتمد." : `سدّد المبلغ الموضح في صفحة طلباتي خلال ${settings.reservation_minutes} دقيقة، ثم أرفق السند النهائي لمطابقة كشف الحساب.`}
            </p>
            <Link
              to="/orders"
              className="block w-full py-3 bg-brand-primary text-white font-black rounded-xl shadow-md text-center"
            >
              الذهاب إلى طلباتي ورفع السند
            </Link>
            <button onClick={() => setPlacedOrder(null)} className="w-full py-1.5 bg-gray-100 text-gray-500 rounded-xl">
              متابعة التسوق
            </button>
          </div>
        </div>
      )}

      <FirstVisitGuide onLogin={()=>setAuthOpen(true)} reopenSignal={guideSignal} />
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  );
}
