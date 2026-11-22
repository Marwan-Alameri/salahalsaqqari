import { productSaleSchema, canManageSar } from './product-rules';
import { reportSlice } from './commission-rules';
import { resolveSettings, validateSettings } from './store-settings';
import { STORE } from "@/config/store";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeBankReference } from './payment';
import { isPlatformRole, protectOrderPhone } from './order-privacy';
import { paymentInvoiceParameters, paymentMerchantParameters } from './whatsapp-rules';
import { legacyPaymentContext, paymentDescription } from './payment-context';

import { z } from 'zod';
import { merchantRecipients, deliveryLabel } from './client-rules';
import { canEditSetting, isPlatformAdmin } from './admin-permissions';

const createOrderSchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), option: z.number().int().min(0).max(19).optional(), quantity: z.number().positive().max(100000).refine(v => Math.abs(v * 1000 - Math.round(v * 1000)) < 0.00001) })).min(1).max(100),
  customerName: z.string().trim().min(1).max(100), customerPhone: z.string().trim().regex(/^\+?[0-9]{9,15}$/),
  neighborhood: z.string().trim().min(1).max(100), street: z.string().trim().max(200).optional(), addressNotes: z.string().trim().max(500).optional(),
  paymentMethod: z.enum(['haseb','kuraimi_account','kuraimi_sar','credit']),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertRole(
  supabase: any,
  userId: string,
  roles: Array<"platform_owner" | "platform_admin" | "store_owner" | "store_manager">,
) {
  for (const role of roles.includes("platform_owner") ? ["platform_admin" as const, ...roles] : roles) {
    const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: role });
    if (data === true) return role;
  }
  throw new Error("Forbidden: insufficient role");
}

// إنشاء الطلب: كل الأسعار والإجماليات والعمولة تُحسب من الخادم فقط
export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => createOrderSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: result, error } = await supabaseAdmin.rpc('place_s_als_order', {
      _user_id: userId, _items: data.items, _customer_name: data.customerName, _customer_phone: data.customerPhone,
      _neighborhood: data.neighborhood, _street: data.street || '', _notes: data.addressNotes || '', _payment_method: data.paymentMethod,
    });
    if (error) throw new Error(error.message);
    const order = z.object({ id: z.string().uuid(), invoice_number: z.string(), total_yer: z.number(), status: z.string() }).parse(result);
    const total = order.total_yer;
    // تسجيل إشعارات واتساب (تُرسل عند ربط قناة واتساب)
    const { data: settings, error: settingsError } = await supabaseAdmin
      .from("store_settings")
      .select("key, value");
    if (settingsError) throw new Error('تم إنشاء الطلب، لكن تعذر تحميل إعدادات الإشعارات؛ راجع طلباتي');
    const config = resolveSettings(settings ?? []);
    const {data:captured,error:capturedError}=await supabaseAdmin.from('orders').select('payment_method,total_yer,payment_context,payment_destination,payment_recipient_name,store_context').eq('id',order.id).single();
    if(capturedError||!captured)throw new Error('تم إنشاء الطلب؛ راجع طلباتي لوجهة السداد');
    const payment=legacyPaymentContext(captured);
    const logs = [
      {
        order_id: order.id,
        template: config.whatsapp_invoice_template,
        parameters: paymentInvoiceParameters(data.customerName, order.invoice_number, total, payment),
        recipient: data.customerPhone.trim(),
        body: `فاتورة ${config.store_name_ar} ${order.invoice_number}: ${paymentDescription(payment)}`,
      },
    ];
    const merchant = merchantRecipients(config, settings?.find(s => s.key === "merchant_phone")?.value);
    if (merchant.warning) console.error('Merchant WhatsApp alert skipped:', merchant.warning);
    const delivery = deliveryLabel(payment.salesMode, config.wholesale_delivery_mode);
    for (const merchantPhone of merchant.phones) {
      logs.push({
        order_id: order.id,
        template: config.whatsapp_merchant_template,
        parameters: paymentMerchantParameters(order.invoice_number, data.customerName, total, payment),
        recipient: merchantPhone,
        body: `طلب جديد ${order.invoice_number} — ${paymentDescription(payment)} — ${delivery} — ${data.paymentMethod==='credit'?'شراء آجل معتمد، وليس سداداً نقدياً':'بانتظار السند ومطابقة وصول الأموال'}`,
      });
    }
    const { recordNotifications } = await import('./whatsapp.server');
    await recordNotifications(logs).catch(error => console.error("Order notification failed", error));

    return {...order,payment_context:payment,merchant_warning:merchant.warning};
  });

// رفع سند الدفع مع فحوصات مكافحة الاحتيال
export const submitReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ orderId: z.string().uuid(), referenceNumber: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9٠-٩-]+$/), amountYer: z.number().finite().positive(), imagePath: z.string().min(1).max(500) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!data.imagePath.startsWith(`${userId}/`)) throw new Error('صورة سند السداد مطلوبة');
    const { data: order, error } = await supabase.from('orders').select('id,invoice_number,user_id,status,total_yer,created_at,expires_at,payment_method,payment_context,store_context,payment_destination,payment_recipient_name').eq('id',data.orderId).single();
    if (error || !order || order.user_id !== userId) throw new Error('الطلب غير موجود');
    if (!['awaiting_payment','pending_payment'].includes(order.status)) throw new Error('الطلب لا يقبل سنداً جديداً');
    if (order.expires_at && Date.now() > new Date(order.expires_at).getTime()) throw new Error('انتهت مهلة السداد');
    const { data: image, error: downloadError } = await supabase.storage.from('receipts').download(data.imagePath);
    if (downloadError || !image) throw new Error('تعذر قراءة صورة السند');
    if (!['image/jpeg','image/png','image/webp'].includes(image.type) || image.size > 5 * 1024 * 1024) throw new Error('أرفق صورة JPG أو PNG أو WebP لا تتجاوز 5 ميجابايت');
    const bytes = new Uint8Array(await image.arrayBuffer());
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(b => b.toString(16).padStart(2,'0')).join('');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const reference = normalizeBankReference(data.referenceNumber);
    const payment=legacyPaymentContext(order);
    if(data.amountYer!==payment.amount)throw new Error('مبلغ التحويل لا يطابق عملة السداد المثبتة في الطلب');
    const { data: duplicates, error: duplicateError } = await supabaseAdmin.from('payment_receipts').select('id').or(`image_sha256.eq.${hash},reference_number.eq.${reference.replace(/[^A-Z0-9-]/g,'')}`).limit(1);
    if (duplicateError) throw new Error('تعذر فحص تكرار السند');
    if (duplicates?.length) throw new Error('صورة السند أو رقم المرجع مستخدم مسبقاً');
    const { extractReceipt } = await import('./receipt.server');
    const apiKey = process.env['LOVABLE_API_KEY'];
    if (!apiKey) throw new Error('خدمة قراءة السندات غير مفعّلة');
    const extracted = await extractReceipt(bytes, image.type, apiKey);
    const { validateReceiptEvidence } = await import('./receipt-rules');
    validateReceiptEvidence(extracted, { totalYer: order.total_yer, createdAt: order.created_at, destination: payment.destination, recipientName: payment.recipientName, reference, now: Date.now(),method:payment.method,currency:payment.currency,paymentAmount:payment.amount });
    const { error: insertError } = await supabaseAdmin.from('payment_receipts').insert({ order_id: order.id, reference_number: reference, amount_yer: order.total_yer,receipt_amount:payment.amount,receipt_currency:payment.currency, image_path: data.imagePath, image_sha256: hash, extracted_data: extracted, transfer_at: extracted.transferAt, status:'pending' });
    if (insertError) throw new Error(insertError.code === '23505' ? 'صورة السند أو رقم المرجع مستخدم مسبقاً' : insertError.message);
    // Use the status template: the new-order template incorrectly says awaiting a receipt.
    const { data: rows, error: merchantError } = await supabaseAdmin.from('store_settings').select('key,value');
    if (merchantError) console.error('Receipt merchant notification settings unavailable', merchantError);
    const merchantTo = merchantRecipients(resolveSettings(rows ?? []), rows?.find(r=>r.key==='merchant_phone')?.value).phones[0];
    if (merchantTo) {
      const { recordNotifications } = await import('./whatsapp.server');
      await recordNotifications([{ order_id: order.id, template: 's_als_order_status_update', recipient: merchantTo, parameters: ['إدارة المتجر', order.invoice_number, 'سند قيد المراجعة؛ طابق كشف الحساب قبل الاعتماد', 'يحدد بعد اعتماد السداد'], body: `سند قيد المراجعة ${order.invoice_number}` }]).catch(error => console.error('Receipt notification failed', error));
    }
    return { ok:true };
  });

// طلبات العميل الحالي
export const getMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("orders")
      .select("id,invoice_number,user_id,customer_name,neighborhood,street,address_notes,payment_method,payment_context,payment_verified_at,status,total_yer,courier_name,courier_phone,created_at,store_context,expires_at,payment_destination,payment_recipient_name,order_items(*),payment_receipts(id,reference_number,amount_yer,receipt_amount,receipt_currency,status,rejection_reason,created_at)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data;
  });

// بيانات لوحة التحكم (مدير المتجر ومالك المنصة)
export const getAdminData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const role = await assertRole(supabase, userId, ["platform_owner", "store_owner", "store_manager"]);

    const [{ data: orders, error: oErr }, { data: products, error: pErr }, { data: categories }] = await Promise.all([
      supabase
        .from("orders")
        .select("id,invoice_number,user_id,customer_name,neighborhood,street,address_notes,payment_method,payment_context,payment_verified_at,payment_verified_by,payment_verification_reference,payment_destination,payment_recipient_name,status,total_yer,courier_name,courier_phone,created_at,store_context,order_items(*),payment_receipts(*),order_financials(*)")
        .order("created_at", { ascending: false }),
      supabase.from("products").select("*").order("created_at", { ascending: false }),
      supabase.from("categories").select("*").order("sort_order"),
    ]);
    if (oErr) throw new Error(oErr.message);
    if (pErr) throw new Error(pErr.message);

    let settings: Array<{ key: string; value: string; is_public: boolean }> = [];
    const { data: settingsOwner } = await supabase.rpc('can_manage_store_settings', { _user: userId });
    let whatsappLogs: Array<{
      id: string;
      template: string;
      recipient: string;
      body: string;
      status: string;
      created_at: string;
    }> = [];
    if (role !== "store_manager") {
      const { data: s } = await supabase.from("store_settings").select("*");
      settings = (s ?? []).filter(row => canEditSetting(role, row.key));
      if (isPlatformAdmin(role)) {
        const { data: w } = await supabase.from("whatsapp_logs").select("*").order("created_at", { ascending: false }).limit(100);
        whatsappLogs = w ?? [];
      }
    }

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const ids = [...new Set((orders ?? []).map(o => o.user_id).filter((id): id is string => id !== null))];
    const { data: customers, error: customerError } = ids.length
      ? await supabaseAdmin.from('profiles').select('id,customer_number').in('id', ids)
      : { data: [], error: null };
    if (customerError) throw new Error('تعذر تحميل معرّفات العملاء');
    const { data: phones, error: phoneError } = isPlatformRole(role) && orders?.length
      ? await supabaseAdmin.from('orders').select('id,customer_phone').in('id', orders.map(o => o.id))
      : { data: [], error: null };
    if (phoneError) throw new Error('تعذر تحميل أرقام العملاء');
    const safeOrders = (orders ?? []).map(o => ({
      ...protectOrderPhone({ ...o, customer_phone: phones?.find(p => p.id === o.id)?.customer_phone ?? null }, role),
      customer_number: customers?.find(c => c.id === o.user_id)?.customer_number ?? null,
    }));
    const { data: sarRoles } = await supabase.from('user_roles').select('role').eq('user_id', userId);
    return { canManageSar: canManageSar((sarRoles ?? []).map(r=>r.role)), role, canManageSettings: settingsOwner === true, orders: safeOrders, products: products ?? [], categories: categories ?? [], settings, whatsappLogs };
  });

// تحديث حالة الطلب وإسناد المندوب
export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({orderId:z.string().uuid(),status:z.enum(['preparing','out_for_delivery','delivered','cancelled']),courierName:z.string().trim().max(100).optional(),courierPhone:z.string().trim().max(20).optional()}).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const actorRole = await assertRole(supabase, userId, ["platform_owner", "store_owner", "store_manager"]);
    if (actorRole === 'store_manager' && data.status === 'cancelled') throw new Error('المدير التشغيلي لا يملك صلاحية إلغاء الطلب');

    const allowed = ["confirmed", "preparing", "out_for_delivery", "delivered", "cancelled"];
    if (!allowed.includes(data.status)) throw new Error("حالة غير صالحة");

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error: transitionError } = await supabaseAdmin.rpc('transition_s_als_order', { _id: data.orderId, _status: data.status, _courier_name: data.courierName?.trim() || '', _courier_phone: data.courierPhone?.trim() || '' });
    if (transitionError) throw new Error(transitionError.message);
    const { data: order, error } = await supabaseAdmin.from('orders').select('id,invoice_number,customer_name,customer_phone').eq('id',data.orderId).single();
    if (error) throw new Error(error.message);

    const statusLabels: Record<string, string> = {
      confirmed: "تم تأكيد الطلب",
      preparing: "قيد التجهيز",
      out_for_delivery: "في الطريق إليك",
      delivered: "تم التسليم",
      cancelled: "ملغي",
    };
    const { recordNotifications } = await import('./whatsapp.server');
    await recordNotifications([{
      order_id: order.id,
      template: "s_als_order_status_update",
      parameters: [order.customer_name, order.invoice_number, statusLabels[data.status] ?? data.status, data.courierName?.trim() || 'يُحدد لاحقاً'],
      recipient: order.customer_phone,
      body: `مرحباً ${order.customer_name} 👋\nتم تحديث حالة طلبك رقم ${order.invoice_number} في محلات صلاح السقاري:\n📦 الحالة الحالية: ${statusLabels[data.status]}\n🙍🏻‍♂️ مندوب التوصيل: ${data.courierName?.trim() || "يُحدد لاحقاً"}\nشكراً لتسوقك معنا، ويسعدنا دائماً خدمتك.`,
    }]).catch(error => console.error("Status notification failed",error));

    return { ok: true };
  });

// مراجعة سند الدفع (اعتماد / رفض)
export const reviewReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({receiptId:z.string().uuid(),decision:z.enum(['approved','rejected']),reason:z.string().trim().max(500).optional(),fundsReceived:z.boolean().default(false),bankReference:z.string().trim().max(100).default('')}).superRefine((v,c)=>{if(v.decision==='approved'&&(!v.fundsReceived||v.bankReference.length<3))c.addIssue({code:'custom',message:'أكد وصول الأموال وأدخل مرجع المطابقة البنكية'});}).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertRole(supabase, userId, ["platform_owner", "store_owner"]);

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.rpc('review_s_als_payment', { _actor:userId,_receipt_id: data.receiptId, _approved: data.decision === 'approved',_funds_received:data.fundsReceived,_bank_reference:data.bankReference, _reason: data.reason ?? '' });
    if (error) throw new Error(error.message);

    const { data: order } = await supabase.from("payment_receipts").select("order_id").eq("id",data.receiptId).single();
    if (order) {
      const { data: customer } = await supabaseAdmin.from("orders").select("id,customer_name,customer_phone,invoice_number,payment_method,total_yer,payment_context,payment_destination,payment_recipient_name,store_context").eq("id",order.order_id).single();
      if(customer) { const payment=legacyPaymentContext(customer); const state=data.decision==='approved'?`تم السداد بعد مطابقة وصول الأموال — ${paymentDescription(payment)} — قيد التجهيز`:'تم رفض السند وإلغاء الطلب'; const { recordNotifications } = await import("./whatsapp.server"); await recordNotifications([{order_id:customer.id,template:"s_als_order_status_update",recipient:customer.customer_phone,parameters:[customer.customer_name,customer.invoice_number,state,"يحدد لاحقاً"],body:state}]).catch(error=>console.error("Review notification failed",error)); }
    }
    return { ok: true };
  });

// إضافة / تعديل منتج
export const upsertProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({id:z.string().uuid().optional(),name:z.string().trim().min(1).max(200),categoryId:z.string().uuid().nullable().optional(),unitType:z.string().trim().min(1).max(50),priceYer:z.number().int().min(0).max(100000000),stock:z.number().min(0).max(1000000),imageUrl:z.union([z.string().url(),z.literal('')]).optional(),isOffer:z.boolean().optional(),priceOptions:z.array(z.object({label:z.string().trim().min(1).max(40),priceYer:z.number().int().min(1).max(100000000),priceSar:z.number().positive().optional(),stockUnits:z.number().positive().max(100000).optional()})).max(20).optional(),isActive:z.boolean().optional(),lowStockThreshold:z.number().int().min(0).optional()}).and(productSaleSchema).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertRole(supabase, userId, ["platform_owner", "store_owner", "store_manager"]);
    if (!data.name?.trim() || !(Number(data.priceYer) >= 0)) throw new Error("بيانات المنتج غير مكتملة");

    if (data.pricingCurrency === 'SAR') {
      const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id',userId);
      if (!canManageSar((roles ?? []).map(r=>r.role))) throw new Error('لا تملك صلاحية التسعير السعودي');
      if ((data.priceOptions ?? []).some(o=>!o.priceSar)) throw new Error('أدخل السعر السعودي لكل خيار');
    }
    const row = {
      sales_mode: data.salesMode, pricing_currency: data.pricingCurrency, base_price_sar: data.pricingCurrency === 'SAR' ? data.priceSar ?? null : null, units_per_pack: data.unitsPerPack,
      name: data.name.trim(),
      category_id: data.categoryId || null,
      unit_type: data.unitType?.trim() || "حبة",
      base_price_yer: Math.round(Number(data.priceYer)),
      price_yer: Math.round(Number(data.priceYer)*1.01),
      stock_quantity: Math.max(0, Number(data.stock) || 0),
      image_url: data.imageUrl?.trim() || null,
      is_offer: !!data.isOffer,
      price_options: (data.priceOptions ?? []).map(o => ({ label: o.label, base_price_yer: o.priceYer, price_yer: Math.round(o.priceYer * 1.01), ...(o.priceSar ? { base_price_sar: o.priceSar } : {}), ...(o.stockUnits ? { stock_units: o.stockUnits } : {}) })),
      ...(!data.id || data.isActive !== undefined ? {is_active: data.isActive !== false} : {}),
      ...(!data.id || data.lowStockThreshold !== undefined ? {low_stock_threshold: data.lowStockThreshold ?? 10} : {}),
    };

    const { error } = data.id
      ? await supabase.from("products").update(row).eq("id", data.id)
      : await supabase.from("products").insert(row);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// حذف منتج نهائياً
export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertRole(supabase, userId, ["platform_owner", "store_owner", "store_manager"]);
    const { error } = await supabase.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// حفظ جميع الإعدادات ذرياً بصلاحيات المستخدم وسياسات المالك
export const updateStoreSettings = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ settings: z.array(z.object({ key: z.string(), value: z.string().max(20000) })).max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc('can_manage_store_settings', { _user: context.userId });
    if (roleError || allowed !== true) throw new Error('لا تملك صلاحية حفظ إعدادات المتجر');
    const role = await assertRole(context.supabase, context.userId, ['platform_owner', 'store_owner']);
    if (data.settings.some(row => !canEditSetting(role, row.key))) throw new Error('لا تملك صلاحية تعديل هذه الإعدادات');
    const rows = validateSettings(data.settings);
    const { error } = await context.supabase.rpc('save_store_settings', { _settings: rows });
    if (error) throw new Error(`تعذر حفظ الإعدادات: ${error.message}`);
    return { ok: true };
  });

// التقارير المالية والعمولات (مالك المنصة فقط)
export const getFinancialReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ from:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), view:z.enum(['wholesale_yer','wholesale_sar','retail']).default('retail') }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertRole(supabase, userId, ["platform_owner", "store_owner"]);

    let query = supabase
      .from("orders")
      .select("invoice_number, total_yer, status, created_at, store_context, order_financials(*)")
      .order("created_at", { ascending: false });
    if (data.from) query = query.gte("created_at", data.from);
    if (data.to) query = query.lt("created_at", new Date(new Date(`${data.to}T00:00:00Z`).getTime()+86400000).toISOString());

    const { data: result, error } = await query;
    if (error) throw new Error(error.message);
    const lineSchema = z.object({ mode:z.string(), currency:z.string(), exchange_rate:z.number().positive(), base_yer:z.number(), total_yer:z.number(), commission_yer:z.number(), commission_rate:z.number() });
    const rows = (result ?? []).flatMap(r => {
      const f=r.order_financials;
      if(!f?.commission_earned_at) return [];
      const parsed=z.array(lineSchema).safeParse(f.pricing_breakdown);
      // Pre-feature orders were retail/YER; never infer history from today's products or settings.
      const lines=parsed.success && parsed.data.length ? parsed.data : [{mode:'retail',currency:'YER',exchange_rate:535,base_yer:f.merchant_net_yer,total_yer:f.total_yer,commission_yer:f.commission_yer,commission_rate:Number(f.commission_rate)}];
      const slice=reportSlice(lines,data.view,true);
      return slice?[{...r,...slice}]:[];
    });

    const totals = (rows ?? []).reduce(
      (acc, r) => ({
        sales: acc.sales + (r.status === "cancelled" ? 0 : r.total_yer),
        commission: acc.commission + r.commission_yer,
        merchantNet: acc.merchantNet + (r.status === "cancelled" ? 0 : r.merchant_net_yer),
        count: acc.count + 1,
      }),
      { sales: 0, commission: 0, merchantNet: 0, count: 0 },
    );

    return { rows, totals, currency: data.view==='wholesale_sar'?'SAR':'YER' };
  });

export const manageCredit = createServerFn({method:"POST"}).middleware([requireSupabaseAuth])
 .inputValidator(input=>z.object({userId:z.string().uuid(),action:z.enum(["request","approve","reject","disable","repay"]),amount:z.number().int().min(0).max(100000000),reference:z.string().trim().max(100).default(""),requestId:z.string().uuid().optional()}).parse(input))
 .handler(async({data,context})=>{ await assertRole(context.supabase,context.userId,data.action==="request"?["platform_owner","store_owner"]:["platform_owner"]); const {supabaseAdmin}=await import("@/integrations/supabase/client.server"); const {error}=await supabaseAdmin.rpc("manage_credit",{_actor:context.userId,_user:data.userId,_action:data.action,_amount:data.amount,_reference:data.reference,...(data.requestId?{_request:data.requestId}:{})}); if(error)throw new Error(error.message); return {ok:true}; });
export const getCreditData = createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const { data: roles, error: roleError } = await context.supabase.from('user_roles').select('role').eq('user_id',context.userId);
 if (roleError || ((roles ?? []).some(r => r.role === 'store_manager') && !(roles ?? []).some(r => isPlatformAdmin(r.role) || r.role === 'store_owner'))) throw new Error('لا تملك صلاحية حسابات الآجل');
 const [accounts,ledger,requests]=await Promise.all([context.supabase.from("credit_accounts").select("*"),context.supabase.from("credit_ledger").select("*,orders(invoice_number)").order("id",{ascending:false}),context.supabase.from("credit_requests").select("*").order("created_at",{ascending:false})]); if(accounts.error||ledger.error||requests.error)throw new Error("تعذر تحميل كشف الحساب"); return {accounts:accounts.data??[],ledger:ledger.data??[],requests:requests.data??[]}; });

const MANAGED_ROLES = ["platform_admin", "store_owner", "store_manager"] as const;

// إدارة المستخدمين متاحة لمسؤولي المنصة فقط؛ اختيار عملاء الآجل له مسار محدود مستقل.
export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await assertRole(context.supabase, context.userId, ["platform_owner"]);
    const platform = role === "platform_owner" || role === "platform_admin";
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw new Error("تعذر تحميل المستخدمين");
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, full_name, phone, customer_number"),
      supabaseAdmin.from("user_roles").select("user_id, role"),
    ]);
    return data.users.map(u => {
      const pr = profiles?.find(x => x.id === u.id);
      return {
        id: u.id,
        customerNumber: pr?.customer_number ?? null,
        email: u.email ?? "",
        name: pr?.full_name || (u.user_metadata?.['full_name'] as string | undefined) || "",
        phone: platform ? pr?.phone ?? "" : "",
        createdAt: u.created_at,
        roles: platform ? (roles ?? []).filter(r => r.user_id === u.id).map(r => r.role as string) : [],
      };
    });
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ userId: z.string().uuid(), role: z.enum(MANAGED_ROLES), enabled: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertRole(context.supabase, context.userId, ["platform_owner"]);
    if (data.userId === context.userId && !data.enabled) throw new Error("لا يمكنك سحب صلاحياتك بنفسك");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = data.enabled
      ? await supabaseAdmin.from("user_roles").upsert({ user_id: data.userId, role: data.role }, { onConflict: "user_id,role", ignoreDuplicates: true })
      : await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).eq("role", data.role);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Customer picker for credit operations; never exposes auth accounts, phones or roles.
export const getCreditCustomers = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertRole(context.supabase, context.userId, ['platform_owner', 'store_owner']);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('profiles').select('id,full_name,customer_number');
  if (error) throw new Error('تعذر تحميل أسماء العملاء');
  return (data ?? []).map(p => ({ id: p.id, name: p.full_name ?? '', customerNumber: p.customer_number, email: '' }));
});
