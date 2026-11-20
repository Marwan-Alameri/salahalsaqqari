import { modeHeaderLabel, deliveryLabel } from '@/lib/client-rules';
import { enabledModes, productMatches, productBaseYer, optionStockUnits, type SalesMode, type PriceOption } from '@/lib/product-rules';
import { commissionQuote, commissionRate } from '@/lib/commission-rules';
import { availablePaymentMethods, PAYMENT_LABELS, paymentAmount, paymentDescription, type PaymentContext, type PaymentMethod } from '@/lib/payment-context';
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
  sales_mode: string; pricing_currency: string; base_price_sar: number | null; base_price_yer: number | null;
  price_options: PriceOption[];
};
type CartItem = { product: Product; quantity: number; option?: number | undefined };
const itemKey = (id: string, option?: number) => `${id}:${option ?? ""}`;


export default function StoreApp() {
  const settings = useStoreSettings();
  const amount = (yer: number) => formatStoreAmount(yer, settings);
  const [mode, setMode] = useState<SalesMode>('retail');
  const [sarView, setSarView] = useState<'SAR'|'YER'>('SAR');
  const modes = enabledModes(settings);
  const activeMode = modes.includes(mode) ? mode : modes[0];
  const rate = Number(settings.exchange_rate);
  const itemPrice = (i: {product:Product;option?:number | undefined}) => { const base=productBaseYer(i.product,rate,i.option); return base+Math.round(base*commissionRate(i.product.sales_mode,base,false,settings)); };
  const productAmount = (p:Product, option?:number) => p.pricing_currency==='SAR'
    ? sarView==='YER' ? `${itemPrice({product:p,option}).toLocaleString('ar-YE')} ر.ي` : `${(itemPrice({product:p,option})/rate).toLocaleString('ar-YE',{maximumFractionDigits:2})} ر.س${settings.sar_show_yer==='true'?` / ${itemPrice({product:p,option}).toLocaleString('ar-YE')} ر.ي`:''}`
    : amount(itemPrice({product:p,option}));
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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("haseb");
  const [creditEligible, setCreditEligible] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{ id: string; invoice_number: string; total_yer: number;payment_context:PaymentContext } | null>(null);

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
        .select("id, category_id, name, unit_type, price_yer, base_price_yer, sales_mode, pricing_currency, base_price_sar, stock_quantity, image_url, is_offer, price_options")
        .eq("is_active", true);
      if (error) throw error;
      return (data ?? []).map(p=>({...p,stock:p.stock_quantity,price_options:Array.isArray(p.price_options)?p.price_options:[]})) as unknown as Product[];
    },
    refetchInterval: 5000,
  });

  const setting = (key: string) => key === 'bank_account_number' ? settings.kuraimi_yer_account : settings[key as keyof typeof settings] ?? '';
  const cartMode=cart[0]?.product.sales_mode??activeMode??'retail';
  const sourceCurrency=cart[0]?.product.pricing_currency??'YER';
  const paymentMethods = availablePaymentMethods(cartMode,sourceCurrency,settings).map(id=>({id,label:PAYMENT_LABELS[id]}));
  const availableMethods = creditEligible && settings.credit_enabled === 'true' ? [...paymentMethods, { id: 'credit' as const, label: 'الشراء بالآجل' }] : paymentMethods;
  useEffect(() => { if (!availableMethods.some(m => m.id === paymentMethod) && availableMethods[0]) setPaymentMethod(availableMethods[0].id); }, [availableMethods,paymentMethod]);

  const filteredProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          productMatches(p, activeMode ?? "retail", settings.sar_sales_enabled === "true") && !!activeMode &&
          (selectedCategory === "all" || p.category_id === selectedCategory) &&
          p.name.toLowerCase().includes(searchQuery.toLowerCase()),
      ).sort((a, b) => Number(b.is_offer) - Number(a.is_offer)),
    [products, selectedCategory, searchQuery, activeMode, settings.sar_sales_enabled],
  );

  const cartQuote = useMemo(() => commissionQuote(cart.map(i=>({mode:i.product.sales_mode,baseYer:Math.round(productBaseYer(i.product,rate,i.option)*i.quantity)})),paymentMethod==='credit',settings),[cart,rate,paymentMethod,settings]);
  const totalYER = cartQuote.total;
  const cartCount = cart.reduce((a, c) => a + c.quantity, 0);

  // السلة الذكية: لا تنبثق إجبارياً، فقط يزيد العداد
  const stepOf = (product: Product, option?: number) => (option === undefined && /كيلو|كجم|كغ/.test(product.unit_type) ? 0.25 : 1);
  const addToCart = (product: Product, option?: number) => {
    if (product.stock <= 0) return;
    if(cart.some(i=>i.product.sales_mode!==product.sales_mode||i.product.pricing_currency!==product.pricing_currency)){toast.warning('أكمل السلة الحالية أولاً؛ تُفصل طلبات الجملة والتجزئة والعملات');return;}
    if ((product.price_options?.length ?? 0) && option === undefined) option = 0;
    setCart((prev) => {
      const k = itemKey(product.id, option);
      const existing = prev.find((i) => itemKey(i.product.id, i.option) === k);
      const step = stepOf(product, option);
      const reserved = prev.filter(i=>i.product.id===product.id).reduce((sum,i)=>sum+optionStockUnits(product,i.quantity,i.option,rate),0);
      if (reserved+optionStockUnits(product,step,option,rate)>product.stock) { toast.warning('الكمية تتجاوز المخزون المتاح'); return prev; }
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
    <div className="min-h-screen bg-background font-sans pb-20 md:pb-6" dir="rtl">
      {/* الترويسة */}
      <header className="sticky top-0 z-40 bg-card/95 backdrop-blur-md shadow-sm border-b border-brand-primary/10">
        <div className="max-w-md mx-auto md:max-w-6xl px-4 py-2.5 grid grid-cols-[minmax(0,1fr)_auto] sm:flex sm:justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="w-11 h-11 shrink-0 rounded-lg bg-card flex items-center justify-center shadow-md border border-brand-primary/20 overflow-hidden">
             <img src={settings.logo_url || STORE.logo} onError={e=>{if(e.currentTarget.getAttribute("src")!==STORE.logo)e.currentTarget.src=STORE.logo;}} alt={`شعار ${settings.store_name_ar}`} className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-sm sm:text-base md:text-lg font-black text-brand-secondary break-words">{settings.store_name_ar}</h1>
                <span className="bg-brand-accent text-brand-dark text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                  {modeHeaderLabel(activeMode)}
                 </span>

              </div>
              <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                <MapPin className="w-3 h-3 text-brand-primary" />
                تعز - اليمن
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {session ? (
              <div className="flex items-center gap-1 bg-brand-primary/10 text-brand-primary text-xs px-2.5 py-1 rounded-full font-bold">
                <UserCheck className="w-3.5 h-3.5" />
                <span className="max-w-[70px] truncate">{session.user.email}</span>
                <Button variant="unstyled" onClick={signOut} className="text-destructive mr-1" aria-label="خروج">
                  <LogOut className="w-3 h-3" />
                </Button>
              </div>
            ) : (
              <Button variant="unstyled"
                onClick={() => setAuthOpen(true)}
                className="text-xs font-bold text-brand-primary hover:bg-brand-primary/10 px-2.5 py-1.5 rounded-xl transition"
              >
                دخول
              </Button>
            )}

            {isAdmin && (
              <Link to="/admin" className="bg-brand-dark text-primary-foreground text-xs font-bold px-2.5 py-1.5 rounded-xl">
                لوحة التحكم
              </Link>
            )}

            <Button variant="unstyled"
              onClick={() => setCartOpen(true)}
              className="relative bg-brand-primary text-primary-foreground p-2 rounded-xl shadow-md hover:bg-brand-primary/90 transition"
              aria-label="السلة"
            >
              <ShoppingCart className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-brand-accent text-brand-dark text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Button>
          </div>
        </div>

        <div className="bg-brand-primary/5 border-t border-b border-brand-primary/10 py-1.5 px-4 text-xs">
          <div className="max-w-md mx-auto md:max-w-6xl flex items-center justify-between text-foreground">
            <span className="flex items-center gap-1 text-[11px] font-semibold">
              <Truck className="w-3.5 h-3.5 text-brand-primary" />
              {deliveryLabel(activeMode, settings.wholesale_delivery_mode)}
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
      <div role="alert" onClick={() => setWarnHidden(true)} className="takseeb-theme relative bg-brand-dark text-primary-foreground text-[11px] md:text-xs font-bold px-8 py-2 text-center flex items-center justify-center gap-2 flex-wrap cursor-pointer">
        <Button variant="ghost" size="icon" onClick={() => setWarnHidden(true)} aria-label="إخفاء التنبيه" className="absolute left-2 top-1.5 bg-background/20 rounded-full size-6 text-primary-foreground"><X className="size-4" /></Button>
        <span className="block">⚠️ تنبيه: لا تقم بالدفع أولاً! أنشئ طلبك من المتجر، ثم ادفع وارفع صورة السند من صفحة «طلباتي».</span>
          <span className="block w-full">🔒 رقم جوالك لا يُرسل لأي أحد، ويُستخدم فقط لإرسال تحديثات طلبك وتأكيد الاستلام عبر بوت شركة تكسيب.</span>
        <Button size="sm" onClick={(e) => { e.stopPropagation(); setGuideSignal((n) => n + 1); }} className="bg-primary text-primary-foreground rounded-full px-3 h-auto py-0.5 font-black">
          تعليمات الشراء
        </Button>
      </div>
      )}
      </header>

      <main className="max-w-md mx-auto md:max-w-6xl px-3 pt-3">
        {modes.length>1&&<div className="grid grid-cols-2 gap-2 mb-4" aria-label="نمط الشراء">{modes.map(m=><Button key={m} variant={activeMode===m?'default':'outline'} onClick={()=>{setMode(m);setSelectedCategory('all');setChosen({});}}>{m==='wholesale'?'شراء بالجملة':'شراء بالتجزئة'}</Button>)}</div>}
        {products.some(p=>p.pricing_currency==='SAR'&&p.sales_mode===activeMode)&&settings.sar_sales_enabled==='true'&&<div className="flex flex-wrap gap-2 mb-4" aria-label="عملة عرض المنتجات السعودية"><Button variant={sarView==='SAR'?'default':'outline'} onClick={()=>setSarView('SAR')}>بالريال السعودي</Button><Button variant={sarView==='YER'?'default':'outline'} onClick={()=>setSarView('YER')}>بالمعادل اليمني</Button></div>}
        {/* اللافتة */}
        <div className="relative rounded-2xl bg-brand-primary text-primary-foreground p-4 mb-4 shadow-md overflow-hidden">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="space-y-1 max-w-[70%]">
                 <span className="bg-brand-accent text-brand-dark text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                 مقاضي البيت الطازجة 🍏

                    </span>
              <h2 className="text-base md:text-xl font-black">{settings.welcome_note}</h2>
              <p className="text-[11px] text-primary-foreground/80 leading-tight">
                {settings.store_description}
              </p>
            </div>
            <div className="w-16 h-16 bg-card rounded-2xl flex items-center justify-center p-1 border border-border/20 overflow-hidden shadow-lg">
              <img src={settings.logo_url || STORE.logo} onError={e=>{if(e.currentTarget.getAttribute("src")!==STORE.logo)e.currentTarget.src=STORE.logo;}} alt={`شعار ${settings.store_name_ar}`} className="w-full h-full object-contain rounded-lg" />
            </div>
          </div>
        </div>

        {settings.banner_url && <img src={settings.banner_url} alt={settings.store_name_ar} className="w-full aspect-[3/1] object-cover mb-4" />}
        {/* البحث */}
        <div className="relative mb-4">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن أغراضك (روتي، حفاضات، حليب، كيك...)"
            className="w-full pr-9 pl-4 py-2.5 bg-card rounded-2xl border border-border text-xs text-foreground focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 outline-none shadow-sm transition"
          />
        </div>

        {/* الأقسام */}
        <div className="mb-5 overflow-x-auto pb-1">
          <div className="flex items-center gap-3 min-w-max">
            <Button variant="unstyled"
              onClick={() => setSelectedCategory("all")}
              className={`flex flex-col items-center gap-1 p-2 rounded-2xl text-xs font-bold transition-all w-20 ${
                selectedCategory === "all"
                  ? "bg-brand-primary text-primary-foreground shadow-md scale-105"
                  : "bg-card text-foreground border border-border hover:bg-muted"
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-brand-accent/15 flex items-center justify-center text-lg">🏬</div>
              <span className="text-[11px]">الكل</span>
            </Button>
            {categories.map((cat) => (
              <Button variant="unstyled"
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex flex-col items-center gap-1 p-2 rounded-2xl text-xs font-bold transition-all w-24 ${
                  selectedCategory === cat.id
                    ? "bg-brand-primary text-primary-foreground shadow-md scale-105"
                    : "bg-card text-foreground border border-border hover:bg-muted"
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-brand-accent/10 flex items-center justify-center text-lg">
                  {cat.icon}
                </div>
                <span className="text-[10px] truncate w-full text-center">{cat.name}</span>
              </Button>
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
                className="bg-card rounded-2xl p-3 border border-border shadow-sm hover:shadow-md transition flex flex-col justify-between relative group"
              >
                <div className="absolute top-2 right-2 z-10">
                  {isOut ? (
                    <span className="bg-destructive text-primary-foreground text-[8px] font-black px-1.5 py-0.5 rounded-full">نفدت الكمية</span>
                  ) : product.is_offer ? (
                    <span className="bg-brand-accent text-brand-dark text-[8px] font-black px-1.5 py-0.5 rounded-full">عرض خاص 🎁</span>
                  ) : null}
                </div>
                <div>
                  <div className="relative h-28 bg-muted rounded-xl overflow-hidden mb-2">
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
                  <h3 className="font-bold text-xs text-foreground leading-tight line-clamp-2 min-h-[32px]">{product.name}</h3>
                  {(product.price_options?.length ?? 0) ? (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(product.price_options ?? []).map((o, i) => (
                        <Button variant="unstyled" key={i} onClick={() => setChosen((c) => ({ ...c, [product.id]: i }))} className={`text-[10px] font-bold px-1.5 py-0.5 rounded-lg border ${opt === i ? "bg-brand-primary text-primary-foreground border-brand-primary" : "bg-card text-foreground border-border"}`}>
                          {o.label}
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-muted-foreground mt-0.5 font-semibold">الوحدة: {product.unit_type}</p>
                  )}
                </div>
                <div className="mt-2 pt-2 border-t border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs font-black text-brand-primary">{productAmount(product,opt)}</span>

                  </div>
                  {inCart ? (
                    <div className="flex items-center gap-1 bg-brand-primary/10 p-1 rounded-xl">
                      <Button variant="unstyled"
                        onClick={() => updateQty(pk, -1)}
                        className="w-5 h-5 bg-card text-brand-primary rounded-lg font-bold text-xs flex items-center justify-center shadow-xs"
                      >
                        <Minus className="w-3 h-3" />
                      </Button>
                      <span className="text-xs font-bold px-1 text-brand-primary">{inCart.quantity}</span>
                      <Button variant="unstyled"
                        onClick={() => addToCart(product, opt)}
                        className="w-5 h-5 bg-brand-primary text-primary-foreground rounded-lg font-bold text-xs flex items-center justify-center shadow-xs"
                      >
                        <Plus className="w-3 h-3" />
                      </Button>
                    </div>
                  ) : (
                    <Button variant="unstyled"
                      onClick={() => addToCart(product, opt)}
                      disabled={isOut}
                      className={`w-7 h-7 rounded-xl flex items-center justify-center transition ${
                        isOut
                          ? "bg-muted text-muted-foreground cursor-not-allowed"
                          : "bg-brand-primary text-primary-foreground hover:bg-brand-primary/90 active:scale-95 shadow-xs"
                      }`}
                      aria-label="أضف للسلة"
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* التذييل */}
      <footer className="max-w-md mx-auto md:max-w-6xl px-3 mt-8 text-center">
        <p className="text-[10px] text-muted-foreground">{settings.support_note}</p>
        <p className="text-[10px] text-muted-foreground">الدعم الفني: دعم منصة تكسيب للحلول الرقمية</p>
        <a href="https://wa.me/967734370578?text=%D8%A3%D8%B1%D9%8A%D8%AF%20%D8%A7%D9%84%D8%A5%D8%A8%D9%84%D8%A7%D8%BA%20%D8%B9%D9%86%20%D9%85%D8%B4%D9%83%D9%84%D8%A9" target="_blank" rel="noopener noreferrer" className="inline-block mt-2 mb-20 md:mb-4 px-4 py-2 rounded-full bg-brand-primary text-primary-foreground text-xs font-bold">التواصل مع شركة تكسيب للإبلاغ عن أي مشكلة</a>
      </footer>

      {/* التنقل السفلي للجوال */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-card border-t border-border py-1.5 px-6 md:hidden">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <Button variant="unstyled" className="flex flex-col items-center gap-0.5 text-[10px] font-bold text-brand-primary">
            <Home className="w-5 h-5" />
            <span>الرئيسية</span>
          </Button>
          <Button variant="unstyled"
            onClick={() => setCartOpen(true)}
            className="relative flex flex-col items-center gap-0.5 text-[10px] font-bold text-muted-foreground"
          >
            <ShoppingCart className="w-5 h-5 text-brand-primary" />
            <span>السلة</span>
            {cartCount > 0 && (
              <span className="absolute -top-1 right-2 bg-brand-accent text-brand-dark text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                {cartCount}
              </span>
            )}
          </Button>
          <Button variant="unstyled"
            onClick={() => (session ? null : setAuthOpen(true))}
            className="flex flex-col items-center gap-0.5 text-[10px] font-bold text-muted-foreground"
          >
            <User className="w-5 h-5" />
            <span>حسابي</span>
          </Button>
        </div>
      </div>

      {/* السلة وإتمام الطلب */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-brand-dark/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-card h-full flex flex-col justify-between shadow-2xl" dir="rtl">
            <div className="bg-brand-primary text-primary-foreground p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <ShoppingCart className="w-4 h-4" />
                مقاضي السلة
              </h3>
              <Button variant="unstyled" onClick={() => setCartOpen(false)} className="text-primary-foreground p-1" aria-label="إغلاق">
                <X className="w-5 h-5" />
              </Button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-3 text-xs">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">السلة فارغة حالياً</div>
              ) : (
                <>
                  {cart.map((item, index) => (
                    <div key={itemKey(item.product.id, item.option)} className="bg-muted p-2.5 rounded-xl flex items-center justify-between border">
                      <div>
                        <h4 className="font-bold text-foreground">{item.product.name}{item.option !== undefined && ` (${item.product.price_options?.[item.option]?.label})`}</h4>
                        <span className="text-[10px] text-muted-foreground">
                          {item.quantity} — {amount(cartQuote.items[index]?.total ?? 0)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 bg-card px-2 py-1 rounded-lg border">
                        <Button variant="unstyled" onClick={() => updateQty(itemKey(item.product.id, item.option), -1)} className="font-bold">-</Button>
                        <span className="font-bold">{item.quantity}</span>
                        <Button variant="unstyled" onClick={() => updateQty(itemKey(item.product.id, item.option), 1)} className="font-bold">+</Button>
                      </div>
                    </div>
                  ))}

                  <div className="bg-brand-soft p-3 rounded-xl border border-border space-y-2">
                    <h4 className="font-bold text-foreground">بيانات التسليم:</h4>
                    <input
                      type="text"
                      placeholder="الاسم الكامل *"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-card text-xs"
                    />
                    <input
                      type="tel"
                      placeholder="رقم الجوال *"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-card text-xs"
                      dir="ltr"
                    />
                    <input
                      type="text"
                      placeholder="اسم الحي *"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-card text-xs"
                    />
                    <input
                      type="text"
                      placeholder="الشارع / أقرب معلم"
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-card text-xs"
                    />
                    <input
                      type="text"
                      placeholder="ملاحظات العنوان (اختياري)"
                      value={addressNotes}
                      onChange={(e) => setAddressNotes(e.target.value)}
                      className="w-full p-2 rounded-lg border bg-card text-xs"
                    />

                    <h4 className="font-bold text-foreground pt-1">طريقة السداد:</h4>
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

                    {paymentMethod !== "credit" && <div className="bg-card rounded-lg border p-2.5 space-y-1 text-[11px]">
                      <p className="font-bold">مبلغ السداد: {paymentAmount(totalYER,paymentMethod==='kuraimi_sar'?'SAR':'YER',rate).toLocaleString('ar-YE',{maximumFractionDigits:2})} {paymentMethod==='kuraimi_sar'?'SAR':'YER'}</p>
                      {paymentMethod === "haseb" ? (
                        <p>
                          <span className="font-bold text-foreground">رقم نقطة حاسب: </span>
                          <span className="font-black text-brand-primary" dir="ltr">{setting("haseb_point_number")}</span>
                        </p>
                      ) : (
                        <p>
                          <span className="font-bold text-foreground">رقم الحساب البنكي: </span>
                          <span className="font-black text-brand-primary" dir="ltr">{paymentMethod==='kuraimi_sar'?settings.kuraimi_sar_account:setting("bank_account_number")}</span>
                        </p>
                      )}
                      <p>
                        <span className="font-bold text-foreground">اسم صاحب الحساب: </span>
                        <span className="font-black text-brand-primary">{setting("account_holder_name")}</span>
                      </p>
                      {paymentMethod === 'haseb' && <p className="text-muted-foreground">اسم نقطة حاسب: {setting('haseb_point_name')}</p>}
                      {paymentMethod === 'kuraimi_account' && /^0+$/.test(setting('bank_account_number')) && <p className="text-destructive">الحساب البنكي غير مفعّل حالياً؛ اختر حاسب.</p>}
                      <p className="text-muted-foreground">لا تحوّل قبل تأكيد الطلب والحصول على كود كود {settings.invoice_prefix} . لديك {settings.reservation_minutes} دقيقة للسداد ورفع السند النهائي.</p>
                    </div>}
                  </div>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-4 bg-muted border-t space-y-2">
                <div className="flex justify-between text-xs font-bold text-muted-foreground">
                  <span>التوصيل:</span>
                  <span className="text-brand-primary">{deliveryLabel(cartMode, settings.wholesale_delivery_mode)} 🚚</span>
                </div>
                <div className="flex justify-between font-bold text-sm">
                  <span>الإجمالي:</span>
                  <span className="text-brand-primary font-black">{amount(totalYER)}</span>
                </div>
                <Button variant="unstyled"
                  onClick={handleCheckout}
                  disabled={placing || !availableMethods.length}
                  className="w-full py-3 bg-brand-primary text-primary-foreground font-black rounded-xl shadow-md text-xs disabled:opacity-50"
                >
                  {placing ? "جارٍ إنشاء الطلب..." : "تأكيد الطلب"}
                </Button>
                <p className="text-center text-[9px] text-muted-foreground">{settings.support_note}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* نجاح الطلب */}
      {placedOrder && (
        <div className="fixed inset-0 z-50 bg-brand-dark/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-border text-xs" dir="rtl">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 bg-brand-accent/15 text-brand-primary rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-8 h-8" />
              </div>
              <h3 className="font-black text-base text-foreground">تم استلام طلبك بنجاح!</h3>
              <p className="text-muted-foreground">الفاتورة: {placedOrder.invoice_number}</p>
            </div>
            <div className="bg-muted p-3 rounded-xl flex justify-between font-bold">
              <span>المبلغ الإجمالي:</span>
              <span className="text-brand-primary">{amount(placedOrder.total_yer)}</span>
            </div>
            <p className="break-words">{paymentDescription(placedOrder.payment_context)}</p>
            <p className="text-muted-foreground text-center leading-relaxed">
              {paymentMethod === "credit" ? "تم إرسال طلبك إلى قسم التجهيز بحسابك الآجل المعتمد." : `سدّد المبلغ الموضح في صفحة طلباتي خلال ${settings.reservation_minutes} دقيقة، ثم أرفق السند النهائي لمطابقة كشف الحساب.`}
            </p>
            <Link
              to="/orders"
              className="block w-full py-3 bg-brand-primary text-primary-foreground font-black rounded-xl shadow-md text-center"
            >
              الذهاب إلى طلباتي ورفع السند
            </Link>
            <Button variant="unstyled" onClick={() => setPlacedOrder(null)} className="w-full py-1.5 bg-muted text-muted-foreground rounded-xl">
              متابعة التسوق
            </Button>
          </div>
        </div>
      )}

      <FirstVisitGuide onLogin={()=>setAuthOpen(true)} reopenSignal={guideSignal} />
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  );
}
