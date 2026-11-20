import { STORE } from "@/config/store";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeBankReference } from './payment';
import { isPlatformRole, protectOrderPhone } from './order-privacy';
import { invoiceParameters, merchantParameters, sarRateSchema } from './whatsapp-rules';

import { z } from 'zod';

const createOrderSchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), option: z.number().int().min(0).max(19).optional(), quantity: z.number().positive().max(100000).refine(v => Math.abs(v * 1000 - Math.round(v * 1000)) < 0.00001) })).min(1).max(100),
  customerName: z.string().trim().min(1).max(100), customerPhone: z.string().trim().regex(/^\+?[0-9]{9,15}$/),
  neighborhood: z.string().trim().min(1).max(100), street: z.string().trim().max(200).optional(), addressNotes: z.string().trim().max(500).optional(),
  paymentMethod: z.enum(['haseb','kuraimi_account','credit']),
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
      .select("key, value")
      .in("key", ["merchant_phone", "sar_exchange_rate"]);
    if (settingsError) throw new Error('تم إنشاء الطلب، لكن تعذر تحميل إعدادات الإشعارات؛ راجع طلباتي');
    const sarRate = settings?.find(s => s.key === 'sar_exchange_rate')?.value;
    const merchantPhone = settings?.find((s) => s.key === "merchant_phone")?.value;
    const payTitle = data.paymentMethod === 'credit' ? 'الشراء بالآجل المعتمد' : data.paymentMethod === "haseb" ? "حاسب / بنك الكريمي" : "حساب بالريال اليمني / بنك الكريمي";
    const logs = [
      {
        order_id: order.id,
        template: "s_als_order_invoice",
        parameters: invoiceParameters(data.customerName, order.invoice_number, total, data.paymentMethod, payTitle, sarRate),
        recipient: data.customerPhone.trim(),
        body: `فاتورة محلات صلاح السقاري ${order.invoice_number}: ${invoiceParameters(data.customerName, order.invoice_number, total, data.paymentMethod, payTitle, sarRate).join(' | ')}`,
      },
    ];
    if (merchantPhone) {
      logs.push({
        order_id: order.id,
        template: "s_als_merchant_order_alert",
        parameters: merchantParameters(order.invoice_number, data.customerName, total, sarRate),
        recipient: merchantPhone,
        body: `🔔 تنبيه: طلب جديد في المتجر!\n📄 رقم الفاتورة: ${order.invoice_number}\n👤 اسم العميل: ${data.customerName.trim()}\n💰 المبلغ المطلوب: ${total.toLocaleString()} ريال\n📌 حالة الدفع: بانتظار السند\nيرجى مطابقة التحويل مع حسابك البنكي قبل اعتماد الطلب من لوحة التحكم.`,
      });
    }
    const { recordNotifications } = await import('./whatsapp.server');
    await recordNotifications(logs).catch(error => console.error("Order notification failed", error));

    return order;
  });

// رفع سند الدفع مع فحوصات مكافحة الاحتيال
export const submitReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ orderId: z.string().uuid(), referenceNumber: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9٠-٩-]+$/), amountYer: z.number().int().positive(), imagePath: z.string().min(1).max(500) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!data.imagePath.startsWith(`${userId}/`)) throw new Error('صورة سند السداد مطلوبة');
    const { data: order, error } = await supabase.from('orders').select('id,invoice_number,user_id,status,total_yer,created_at,expires_at,payment_destination,payment_recipient_name').eq('id',data.orderId).single();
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
    const { data: duplicates, error: duplicateError } = await supabaseAdmin.from('payment_receipts').select('id').or(`image_sha256.eq.${hash},reference_number.eq.${reference.replace(/[^A-Z0-9-]/g,'')}`).limit(1);
    if (duplicateError) throw new Error('تعذر فحص تكرار السند');
    if (duplicates?.length) throw new Error('صورة السند أو رقم المرجع مستخدم مسبقاً');
    const { extractReceipt } = await import('./receipt.server');
    const apiKey = process.env['LOVABLE_API_KEY'];
    if (!apiKey) throw new Error('خدمة قراءة السندات غير مفعّلة');
    const extracted = await extractReceipt(bytes, image.type, apiKey);
    const { validateReceiptEvidence } = await import('./receipt-rules');
    validateReceiptEvidence(extracted, { totalYer: order.total_yer, createdAt: order.created_at, destination: order.payment_destination || '', recipientName: order.payment_recipient_name || '', reference, now: Date.now() });
    if (data.amountYer !== order.total_yer) throw new Error('مبلغ السند لا يطابق إجمالي الطلب');
    const { error: insertError } = await supabaseAdmin.from('payment_receipts').insert({ order_id: order.id, reference_number: reference, amount_yer: order.total_yer, image_path: data.imagePath, image_sha256: hash, extracted_data: extracted, transfer_at: extracted.transferAt, status:'pending' });
    if (insertError) throw new Error(insertError.code === '23505' ? 'صورة السند أو رقم المرجع مستخدم مسبقاً' : insertError.message);
    // Use the status template: the new-order template incorrectly says awaiting a receipt.
    const { data: merchant, error: merchantError } = await supabaseAdmin.from('store_settings').select('value').eq('key','merchant_phone').maybeSingle();
    if (merchantError) console.error('Receipt merchant notification settings unavailable', merchantError);
    if (merchant?.value) {
      const { recordNotifications } = await import('./whatsapp.server');
      await recordNotifications([{ order_id: order.id, template: 's_als_order_status_update', recipient: merchant.value, parameters: ['إدارة المتجر', order.invoice_number, 'سند قيد المراجعة؛ طابق كشف الحساب قبل الاعتماد', 'يحدد بعد اعتماد السداد'], body: `سند قيد المراجعة ${order.invoice_number}` }]).catch(error => console.error('Receipt notification failed', error));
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
      .select("id,invoice_number,user_id,customer_name,neighborhood,street,address_notes,payment_method,status,total_yer,courier_name,courier_phone,created_at,expires_at,payment_destination,payment_recipient_name,order_items(*),payment_receipts(id,reference_number,amount_yer,status,rejection_reason,created_at)")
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
        .select("id,invoice_number,user_id,customer_name,neighborhood,street,address_notes,payment_method,status,total_yer,courier_name,courier_phone,created_at,order_items(*),payment_receipts(*),order_financials(*)")
        .order("created_at", { ascending: false }),
      supabase.from("products").select("*").order("created_at", { ascending: false }),
      supabase.from("categories").select("*").order("sort_order"),
    ]);
    if (oErr) throw new Error(oErr.message);
    if (pErr) throw new Error(pErr.message);

    let settings: Array<{ key: string; value: string; is_public: boolean }> = [];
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
      settings = s ?? [];
      const { data: w } = await supabase
        .from("whatsapp_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      whatsappLogs = role === "store_owner" ? [] : w ?? [];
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
    return { role, orders: safeOrders, products: products ?? [], categories: categories ?? [], settings, whatsappLogs };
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
  .inputValidator(input => z.object({receiptId:z.string().uuid(),decision:z.enum(['approved','rejected']),reason:z.string().trim().max(500).optional()}).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertRole(supabase, userId, ["platform_owner", "store_owner"]);

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.rpc('review_s_als_receipt', { _receipt_id: data.receiptId, _approved: data.decision === 'approved', _reason: data.reason ?? '' });
    if (error) throw new Error(error.message);

    const { data: order } = await supabase.from("payment_receipts").select("order_id").eq("id",data.receiptId).single();
    if (order) {
      const { data: customer } = await supabaseAdmin.from("orders").select("id,customer_name,customer_phone,invoice_number").eq("id",order.order_id).single();
      if(customer) { const { recordNotifications } = await import("./whatsapp.server"); await recordNotifications([{order_id:customer.id,template:"s_als_order_status_update",recipient:customer.customer_phone,parameters:[customer.customer_name,customer.invoice_number,data.decision==="approved"?"قيد التجهيز":"ملغي","يحدد لاحقاً"],body:data.decision==="approved"?"تم اعتماد السند وقيد التجهيز":"تم رفض السند وإلغاء الطلب"}]).catch(error=>console.error("Review notification failed",error)); }
    }
    return { ok: true };
  });

// إضافة / تعديل منتج
export const upsertProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({id:z.string().uuid().optional(),name:z.string().trim().min(1).max(200),categoryId:z.string().uuid().nullable().optional(),unitType:z.string().trim().min(1).max(50),priceYer:z.number().int().min(0).max(100000000),stock:z.number().min(0).max(1000000),imageUrl:z.union([z.string().url(),z.literal('')]).optional(),isOffer:z.boolean().optional(),priceOptions:z.array(z.object({label:z.string().trim().min(1).max(40),priceYer:z.number().int().min(1).max(100000000)})).max(20).optional(),isActive:z.boolean().optional(),lowStockThreshold:z.number().int().min(0).optional()}).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertRole(supabase, userId, ["platform_owner", "store_owner"]);
    if (!data.name?.trim() || !(Number(data.priceYer) >= 0)) throw new Error("بيانات المنتج غير مكتملة");

    const row = {
      name: data.name.trim(),
      category_id: data.categoryId || null,
      unit_type: data.unitType?.trim() || "حبة",
      base_price_yer: Math.round(Number(data.priceYer)),
      price_yer: Math.round(Number(data.priceYer)*1.01),
      stock_quantity: Math.max(0, Number(data.stock) || 0),
      image_url: data.imageUrl?.trim() || null,
      is_offer: !!data.isOffer,
      price_options: (data.priceOptions ?? []).map(o => ({ label: o.label, base_price_yer: o.priceYer, price_yer: Math.round(o.priceYer * 1.01) })),
      is_active: data.isActive !== false,
      low_stock_threshold: Math.max(0, Math.round(Number(data.lowStockThreshold) || 10)),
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
    await assertRole(supabase, userId, ["platform_owner", "store_owner"]);
    const { error } = await supabase.from("products").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// تحديث إعدادات المتجر (مالك المنصة فقط)
export const updateStoreSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ settings: z.array(z.object({ key: z.string().min(1).max(80), value: z.string().max(500) })).max(20) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const role = await assertRole(supabase, userId, ["platform_owner", "store_owner"]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    for (const s of data.settings) {
      if (!['haseb_point_number','haseb_point_name','bank_account_number','account_holder_name','merchant_phone','google_site_verification','opening_hours','sar_exchange_rate'].includes(s.key)) throw new Error('إعداد غير مسموح');
      if (role === "store_owner" && ["merchant_phone","google_site_verification"].includes(s.key)) throw new Error("Forbidden");
      if (s.key === 'sar_exchange_rate' && !sarRateSchema.safeParse(s.value).success) throw new Error('سعر الصرف يجب أن يكون رقماً موجباً لا يتجاوز 1000000');
    }
    for (const s of data.settings) {
      const { error } = await supabaseAdmin
        .from("store_settings")
        .upsert({ key: s.key, value: s.value.trim(), is_public: s.key !== 'merchant_phone' });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// التقارير المالية والعمولات (مالك المنصة فقط)
export const getFinancialReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { from?: string | undefined; to?: string | undefined }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertRole(supabase, userId, ["platform_owner", "store_owner"]);

    let query = supabase
      .from("orders")
      .select("invoice_number, total_yer, status, created_at, order_financials(*)")
      .order("created_at", { ascending: false });
    if (data.from) query = query.gte("created_at", data.from);
    if (data.to) query = query.lte("created_at", data.to);

    const { data: result, error } = await query;
    const rows = (result ?? []).map(r => ({ ...r, commission_rate:r.order_financials?.commission_rate ?? 0, commission_yer:r.order_financials?.commission_earned_at ? r.order_financials.commission_yer : 0, merchant_net_yer:r.order_financials?.merchant_net_yer ?? 0 }));
    if (error) throw new Error(error.message);

    const totals = (rows ?? []).reduce(
      (acc, r) => ({
        sales: acc.sales + (r.status === "cancelled" ? 0 : r.total_yer),
        commission: acc.commission + r.commission_yer,
        merchantNet: acc.merchantNet + (r.status === "cancelled" ? 0 : r.merchant_net_yer),
        count: acc.count + 1,
      }),
      { sales: 0, commission: 0, merchantNet: 0, count: 0 },
    );

    return { rows: rows ?? [], totals };
  });

export const manageCredit = createServerFn({method:"POST"}).middleware([requireSupabaseAuth])
 .inputValidator(input=>z.object({userId:z.string().uuid(),action:z.enum(["request","approve","reject","disable","repay"]),amount:z.number().int().min(0).max(100000000),reference:z.string().trim().max(100).default(""),requestId:z.string().uuid().optional()}).parse(input))
 .handler(async({data,context})=>{ await assertRole(context.supabase,context.userId,data.action==="request"?["platform_owner","store_owner"]:["platform_owner"]); const {supabaseAdmin}=await import("@/integrations/supabase/client.server"); const {error}=await supabaseAdmin.rpc("manage_credit",{_actor:context.userId,_user:data.userId,_action:data.action,_amount:data.amount,_reference:data.reference,...(data.requestId?{_request:data.requestId}:{})}); if(error)throw new Error(error.message); return {ok:true}; });
export const getCreditData = createServerFn({method:"GET"}).middleware([requireSupabaseAuth]).handler(async({context})=>{ const [accounts,ledger,requests]=await Promise.all([context.supabase.from("credit_accounts").select("*"),context.supabase.from("credit_ledger").select("*,orders(invoice_number)").order("id",{ascending:false}),context.supabase.from("credit_requests").select("*").order("created_at",{ascending:false})]); if(accounts.error||ledger.error||requests.error)throw new Error("تعذر تحميل كشف الحساب"); return {accounts:accounts.data??[],ledger:ledger.data??[],requests:requests.data??[]}; });

const MANAGED_ROLES = ["platform_admin", "store_owner", "store_manager"] as const;

// قائمة المستخدمين: مالك المتجر يرى الأسماء والبريد لاختيار العميل، ومسؤول المنصة يرى الأدوار أيضاً
export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await assertRole(context.supabase, context.userId, ["platform_owner", "store_owner"]);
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
