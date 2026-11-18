create type public.app_role as enum ('platform_owner', 'store_manager', 'customer');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Users read own profile" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = id);
create policy "Users insert own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read own roles" on public.user_roles for select to authenticated using (auth.uid() = user_id);

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  insert into public.user_roles (user_id, role) values (new.id, 'customer');
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  icon text,
  sort_order integer not null default 0
);
grant select on public.categories to anon, authenticated;
grant all on public.categories to service_role;
alter table public.categories enable row level security;
create policy "Anyone reads categories" on public.categories for select to anon, authenticated using (true);
create policy "Managers manage categories" on public.categories for all to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  unit_type text not null default 'حبة',
  price_yer integer not null check (price_yer >= 0),
  stock integer not null default 0,
  sales_count integer not null default 0,
  image_url text,
  is_offer boolean not null default false,
  is_active boolean not null default true,
  low_stock_threshold integer not null default 10,
  created_at timestamptz not null default now()
);
grant select on public.products to anon, authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "Anyone reads active products" on public.products for select to anon, authenticated using (is_active = true);
create policy "Managers read all products" on public.products for select to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));
create policy "Managers manage products" on public.products for all to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));

create sequence public.invoice_number_seq start 1;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  user_id uuid,
  customer_name text not null,
  customer_phone text not null,
  neighborhood text not null,
  street text,
  address_notes text,
  payment_method text not null,
  status text not null default 'pending_payment',
  subtotal_yer integer not null,
  commission_rate numeric not null,
  commission_yer integer not null,
  merchant_net_yer integer not null,
  total_yer integer not null,
  courier_name text,
  courier_phone text,
  created_at timestamptz not null default now()
);
grant select, insert on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "Customers read own orders" on public.orders for select to authenticated using (auth.uid() = user_id);
create policy "Customers create own orders" on public.orders for insert to authenticated with check (auth.uid() = user_id);
create policy "Managers read all orders" on public.orders for select to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));
create policy "Managers update orders" on public.orders for update to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade not null,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  unit_type text not null,
  price_yer integer not null,
  quantity numeric not null check (quantity > 0),
  line_total_yer integer not null
);
grant select, insert on public.order_items to authenticated;
grant all on public.order_items to service_role;
alter table public.order_items enable row level security;
create policy "Customers read own items" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "Customers insert own items" on public.order_items for insert to authenticated
  with check (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "Managers read all items" on public.order_items for select to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));

create table public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade not null,
  reference_number text not null unique,
  image_path text,
  amount_yer integer not null,
  status text not null default 'pending',
  rejection_reason text,
  created_at timestamptz not null default now()
);
grant select, insert on public.payment_receipts to authenticated;
grant all on public.payment_receipts to service_role;
alter table public.payment_receipts enable row level security;
create policy "Customers read own receipts" on public.payment_receipts for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "Customers insert own receipts" on public.payment_receipts for insert to authenticated
  with check (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "Managers read all receipts" on public.payment_receipts for select to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));
create policy "Managers update receipts" on public.payment_receipts for update to authenticated
  using (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner'));

create table public.store_settings (
  key text primary key,
  value text not null,
  is_public boolean not null default false
);
grant select on public.store_settings to anon, authenticated;
grant all on public.store_settings to service_role;
alter table public.store_settings enable row level security;
create policy "Anyone reads public settings" on public.store_settings for select to anon, authenticated using (is_public = true);
create policy "Owners manage settings" on public.store_settings for all to authenticated
  using (public.has_role(auth.uid(), 'platform_owner'));

create table public.whatsapp_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  template text not null,
  recipient text not null,
  body text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
grant select on public.whatsapp_logs to authenticated;
grant all on public.whatsapp_logs to service_role;
alter table public.whatsapp_logs enable row level security;
create policy "Owners read whatsapp logs" on public.whatsapp_logs for select to authenticated
  using (public.has_role(auth.uid(), 'platform_owner'));

create or replace function public.compute_commission(_total_yer integer)
returns table(rate numeric, commission_yer integer, merchant_net_yer integer)
language sql immutable
as $$
  select
    case when _total_yer >= 100000 then 0.005 else 0.01 end,
    floor(_total_yer * case when _total_yer >= 100000 then 0.005 else 0.01 end)::integer,
    (_total_yer - floor(_total_yer * case when _total_yer >= 100000 then 0.005 else 0.01 end))::integer
$$;

insert into public.categories (name, icon, sort_order) values
  ('المواد الغذائية والتموينية', '🌾', 1),
  ('الألبان والمبردات واللحوم', '🥛', 2),
  ('المشروبات والعصائر', '🧃', 3),
  ('الحلويات والمقرمشات', '🍪', 4),
  ('مستلزمات وأغذية الأطفال', '👶', 5),
  ('المنظفات والعناية الشخصية', '🧼', 6);

insert into public.products (category_id, name, unit_type, price_yer, stock, sales_count, image_url, is_offer) values
  ((select id from public.categories where name = 'مستلزمات وأغذية الأطفال'), 'حفاضات بيبي لايف (مقاس 1 و 2)', 'باكيت', 12200, 35, 140, 'https://images.unsplash.com/photo-1519689680058-324335c77eba?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'مستلزمات وأغذية الأطفال'), 'حفاضات بيبي لايف كلوت (مع بطانية هدية)', 'باكيت + هدية', 12400, 20, 210, 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&q=80&w=400', true),
  ((select id from public.categories where name = 'مستلزمات وأغذية الأطفال'), 'حفاضات برنس بيبي (جميع المقاسات)', 'باكيت', 10300, 15, 95, 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'مستلزمات وأغذية الأطفال'), 'حفاضات بيبي ماكس المضغوطة (مقاسات 2-6)', 'باكيت', 11600, 40, 180, 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المواد الغذائية والتموينية'), 'دقيق السنابل فاخر (كيلو صافي)', 'كيلو', 1200, 150, 520, 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المواد الغذائية والتموينية'), 'روتي طازج بلدي (بالطلب أو المبلغ)', '500 ريال / حبات', 500, 300, 980, 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المواد الغذائية والتموينية'), 'طاحونية/خبز بلدي (وجبة طازجة)', '1000 ريال', 1000, 100, 430, 'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المواد الغذائية والتموينية'), 'فاصوليا الهناء معلبة', 'علبة', 700, 85, 310, 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المواد الغذائية والتموينية'), 'شاي الممتاز أحمر فاخر', 'باكيت', 900, 60, 270, 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'الألبان والمبردات واللحوم'), 'حليب الصافي طازج (1 لتر)', 'حبة', 1800, 25, 340, 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'الألبان والمبردات واللحوم'), 'أجبان كيري مربع (8 قطع)', 'باكيت', 1400, 30, 220, 'https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'الألبان والمبردات واللحوم'), 'دجاج الصفاء مجمد (خيرات عدن 900جم)', 'حبة', 4200, 18, 160, 'https://images.unsplash.com/photo-1587593810167-a84920ea0781?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المشروبات والعصائر'), 'عصير الربيع مشكل (250 مل)', 'حبة', 400, 120, 450, 'https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المشروبات والعصائر'), 'مشروب الطاقة كود رد (Code Red)', 'علبة', 1200, 45, 290, 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المشروبات والعصائر'), 'قارورة ماء معدني نقية (صغيرة)', 'حبة', 250, 200, 890, 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'الحلويات والمقرمشات'), 'حبه كيك مغلف طازج', 'حبة', 200, 80, 600, 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'الحلويات والمقرمشات'), 'بسكويت أبو ولد الأصلي', 'باكيت', 300, 110, 510, 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المنظفات والعناية الشخصية'), 'مناديل لورفا فاخرة (شدة 3 حبات)', 'شدة', 1500, 25, 130, 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&q=80&w=400', false),
  ((select id from public.categories where name = 'المنظفات والعناية الشخصية'), 'مزيل عرق نيفيا (بخاخ 150 مل)', 'حبة', 3500, 5, 14, 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&q=80&w=400', false);

insert into public.store_settings (key, value, is_public) values
  ('haseb_point_number', '736520627', true),
  ('bank_account_number', '3040506070', true),
  ('account_holder_name', 'بقالة الحالمة للتجارة والتجزئة', true),
  ('merchant_phone', '776203550', false);

create or replace function public.next_invoice_number()
returns text language sql volatile
as $$ select 'HLM-' || nextval('public.invoice_number_seq')::text $$;

create policy "Customers upload own receipts" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Customers read own receipts" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Managers read all receipts" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (public.has_role(auth.uid(), 'store_manager') or public.has_role(auth.uid(), 'platform_owner')));

ALTER TABLE public.whatsapp_logs ADD COLUMN IF NOT EXISTS provider_message_id text, ADD COLUMN IF NOT EXISTS parameters jsonb NOT NULL DEFAULT '[]'::jsonb, ADD COLUMN IF NOT EXISTS send_error jsonb, ADD COLUMN IF NOT EXISTS sent_at timestamptz, ADD COLUMN IF NOT EXISTS delivered_at timestamptz, ADD COLUMN IF NOT EXISTS read_at timestamptz, ADD COLUMN IF NOT EXISTS failed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_logs_provider_message_id_idx ON public.whatsapp_logs(provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE TABLE public.whatsapp_webhook_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), delivery_id text NOT NULL UNIQUE, event text NOT NULL, payload jsonb NOT NULL, received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz, processing_error text, next_retry_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.whatsapp_webhook_events TO authenticated;
GRANT ALL ON public.whatsapp_webhook_events TO service_role;
ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read WhatsApp inbox" ON public.whatsapp_webhook_events FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'platform_owner'));
CREATE INDEX whatsapp_webhook_pending_idx ON public.whatsapp_webhook_events(next_retry_at) WHERE processed_at IS NULL;
CREATE OR REPLACE FUNCTION public.process_whatsapp_events(_message_id text DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e record; s jsonb; v jsonb; t timestamptz; pending boolean; affected integer; done integer:=0; state text;
BEGIN
 FOR e IN SELECT * FROM public.whatsapp_webhook_events WHERE processed_at IS NULL AND (next_retry_at<=now() OR _message_id IS NOT NULL) ORDER BY next_retry_at,received_at LIMIT 20 FOR UPDATE SKIP LOCKED LOOP
  BEGIN
   pending:=false; v:=e.payload#>'{entry,0,changes,0,value}';
   IF e.event='whatsapp.status' THEN
    FOR s IN SELECT value FROM jsonb_array_elements(COALESCE(v->'statuses','[]'::jsonb)) LOOP
     state:=s->>'status'; t:=to_timestamp((s->>'timestamp')::double precision);
     IF t IS NULL THEN RAISE EXCEPTION 'Missing provider timestamp'; END IF;
     UPDATE public.whatsapp_logs SET
      sent_at=CASE WHEN state='sent' THEN COALESCE(sent_at,t) ELSE sent_at END,
      delivered_at=CASE WHEN state='delivered' THEN COALESCE(delivered_at,t) ELSE delivered_at END,
      read_at=CASE WHEN state='read' THEN COALESCE(read_at,t) ELSE read_at END,
      failed_at=CASE WHEN state='failed' THEN COALESCE(failed_at,t) ELSE failed_at END,
      send_error=CASE WHEN s ? 'errors' THEN s->'errors' ELSE send_error END,
      status=CASE WHEN state='read' THEN 'read' WHEN status='read' THEN status WHEN state='delivered' THEN 'delivered' WHEN status='delivered' THEN status WHEN state='failed' THEN 'failed' WHEN status='failed' THEN status WHEN state='sent' THEN 'sent' ELSE status END
     WHERE provider_message_id=s->>'id';
     GET DIAGNOSTICS affected=ROW_COUNT;
     IF affected=0 THEN pending:=true; END IF;
    END LOOP;
   ELSIF e.event='whatsapp.account_update' THEN
    IF v->>'event' IN ('PARTNER_REMOVED','PARTNER_APP_UNINSTALLED','ACCOUNT_OFFBOARDED') OR (v->>'event'='DISABLED_UPDATE' AND v#>>'{ban_info,waba_ban_state}'='DISABLE') THEN
     INSERT INTO public.store_settings(key,value,is_public) VALUES('whatsapp_sending_paused','true',false) ON CONFLICT(key) DO UPDATE SET value='true';
    ELSIF v->>'event'='ACCOUNT_RECONNECTED' THEN
     INSERT INTO public.store_settings(key,value,is_public) VALUES('whatsapp_sending_paused','false',false) ON CONFLICT(key) DO UPDATE SET value='false';
    END IF;
   END IF;
   UPDATE public.whatsapp_webhook_events SET processed_at=CASE WHEN pending THEN NULL ELSE now() END, processing_error=CASE WHEN pending THEN 'Awaiting outbound message record' ELSE NULL END, next_retry_at=now()+interval '1 minute' WHERE id=e.id;
   done:=done+1;
  EXCEPTION WHEN OTHERS THEN
   UPDATE public.whatsapp_webhook_events SET processing_error=SQLERRM,next_retry_at=now()+interval '1 minute' WHERE id=e.id;
  END;
 END LOOP;
 RETURN done;
END $$;
REVOKE ALL ON FUNCTION public.process_whatsapp_events(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.process_whatsapp_events(text) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_whatsapp_send(_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.whatsapp_logs SET status='sending',send_error=NULL WHERE id=_id AND status IN ('pending','blocked_template','configuration_error');
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.claim_whatsapp_send(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_whatsapp_send(uuid) TO service_role;

CREATE UNIQUE INDEX payment_receipts_normalized_reference_idx ON public.payment_receipts (upper(btrim(translate(reference_number,'٠١٢٣٤٥٦٧٨٩','0123456789'))));

ALTER TABLE public.products ADD COLUMN base_price_yer integer, ADD COLUMN stock_quantity numeric NOT NULL DEFAULT 0, ADD COLUMN sales_quantity numeric NOT NULL DEFAULT 0;
UPDATE public.products SET base_price_yer=price_yer, stock_quantity=stock, sales_quantity=sales_count;
COMMENT ON COLUMN public.products.stock IS 'DEPRECATED: stock_quantity supports fractional units';
COMMENT ON COLUMN public.products.sales_count IS 'DEPRECATED: sales_quantity supports fractional units';
CREATE FUNCTION public.apply_customer_price() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.base_price_yer IS NULL OR NEW.base_price_yer<0 OR NEW.stock_quantity<0 THEN RAISE EXCEPTION 'Invalid product values'; END IF; NEW.price_yer:=round(NEW.base_price_yer*1.01); RETURN NEW; END $$;
CREATE TRIGGER apply_customer_price BEFORE INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.apply_customer_price();
UPDATE public.products SET price_yer=round(base_price_yer*1.01);
ALTER TABLE public.orders ADD COLUMN expires_at timestamptz, ADD COLUMN reservation_active boolean NOT NULL DEFAULT false, ADD COLUMN payment_destination text, ADD COLUMN payment_recipient_name text;
CREATE TABLE public.order_financials(order_id uuid PRIMARY KEY REFERENCES public.orders(id), total_yer integer NOT NULL, commission_rate numeric NOT NULL DEFAULT 0.01, commission_yer integer NOT NULL, merchant_net_yer integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.order_financials TO authenticated;
GRANT ALL ON public.order_financials TO service_role;
ALTER TABLE public.order_financials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read financials" ON public.order_financials FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'platform_owner') OR public.has_role(auth.uid(),'store_manager'));
COMMENT ON COLUMN public.orders.commission_rate IS 'DEPRECATED: confidential values isolated in order_financials; kept zero';
COMMENT ON COLUMN public.orders.commission_yer IS 'DEPRECATED: confidential values isolated in order_financials; kept zero';
COMMENT ON COLUMN public.orders.merchant_net_yer IS 'DEPRECATED: confidential values isolated in order_financials; kept zero';
CREATE TABLE public.credit_accounts(user_id uuid PRIMARY KEY, is_active boolean NOT NULL DEFAULT false, approved_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON public.credit_accounts TO authenticated;
GRANT ALL ON public.credit_accounts TO service_role;
ALTER TABLE public.credit_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own credit eligibility" ON public.credit_accounts FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY "Owners manage credit eligibility" ON public.credit_accounts FOR ALL TO authenticated USING(public.has_role(auth.uid(),'platform_owner')) WITH CHECK(public.has_role(auth.uid(),'platform_owner'));
ALTER TABLE public.payment_receipts ADD COLUMN image_sha256 text, ADD COLUMN extracted_data jsonb, ADD COLUMN transfer_at timestamptz;
CREATE UNIQUE INDEX receipt_image_fingerprint_unique ON public.payment_receipts(image_sha256) WHERE image_sha256 IS NOT NULL;
REVOKE INSERT ON public.orders,public.order_items,public.payment_receipts FROM authenticated;
REVOKE UPDATE ON public.orders,public.payment_receipts FROM authenticated;
CREATE OR REPLACE FUNCTION public.validate_receipt_submission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE o public.orders; BEGIN SELECT * INTO o FROM public.orders WHERE id=NEW.order_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'الطلب غير موجود'; END IF; IF o.status NOT IN ('pending_payment','awaiting_payment') THEN RAISE EXCEPTION 'الطلب لا يقبل سنداً جديداً'; END IF; IF o.expires_at IS NOT NULL AND now()>o.expires_at THEN RAISE EXCEPTION 'انتهت مهلة السداد'; END IF; IF NEW.amount_yer<>o.total_yer OR NEW.image_sha256 IS NULL OR NEW.image_path NOT LIKE o.user_id::text||'/%' THEN RAISE EXCEPTION 'بيانات السند غير صالحة'; END IF; IF NEW.transfer_at IS NULL OR NEW.transfer_at<o.created_at OR NEW.transfer_at>now()+interval '1 minute' OR NEW.transfer_at<now()-interval '30 minutes' THEN RAISE EXCEPTION 'توقيت السند غير مطابق للطلب'; END IF; IF NEW.extracted_data->>'status'<>'PAID' OR NEW.extracted_data->>'currency'<>'YER' OR NEW.extracted_data->>'recipientNumber' IS DISTINCT FROM o.payment_destination OR (NEW.extracted_data->>'amountYer')::numeric<>o.total_yer THEN RAISE EXCEPTION 'السند النهائي أو المستلم أو المبلغ غير مطابق'; END IF; NEW.reference_number:=upper(btrim(translate(NEW.reference_number,'٠١٢٣٤٥٦٧٨٩','0123456789'))); IF NEW.reference_number='' OR NEW.reference_number IS DISTINCT FROM upper(btrim(translate(NEW.extracted_data->>'referenceNumber','٠١٢٣٤٥٦٧٨٩','0123456789'))) THEN RAISE EXCEPTION 'رقم المرجع لا يطابق السند'; END IF; NEW.status:='pending'; NEW.rejection_reason:=NULL; UPDATE public.orders SET status='payment_review' WHERE id=o.id; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.validate_receipt_submission() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_receipt_submission BEFORE INSERT ON public.payment_receipts FOR EACH ROW EXECUTE FUNCTION public.validate_receipt_submission();
CREATE FUNCTION public.expire_s_als_orders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE o record; n integer:=0; BEGIN FOR o IN SELECT id FROM public.orders WHERE status='awaiting_payment' AND expires_at<=now() AND reservation_active ORDER BY id FOR UPDATE SKIP LOCKED LOOP UPDATE public.orders SET status='cancelled',reservation_active=false WHERE id=o.id; UPDATE public.products p SET stock_quantity=p.stock_quantity+i.quantity FROM (SELECT product_id,sum(quantity) quantity FROM public.order_items WHERE order_id=o.id GROUP BY product_id) i WHERE p.id=i.product_id; n:=n+1; END LOOP; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.expire_s_als_orders() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expire_s_als_orders() TO service_role;
CREATE FUNCTION public.review_s_als_receipt(_receipt_id uuid,_approved boolean,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r public.payment_receipts; o public.orders; BEGIN SELECT * INTO r FROM public.payment_receipts WHERE id=_receipt_id; IF NOT FOUND THEN RAISE EXCEPTION 'السند غير موجود'; END IF; SELECT * INTO o FROM public.orders WHERE id=r.order_id FOR UPDATE; SELECT * INTO r FROM public.payment_receipts WHERE id=_receipt_id FOR UPDATE; IF r.status<>'pending' OR o.status NOT IN ('payment_review','receipt_submitted') THEN RAISE EXCEPTION 'تمت مراجعة السند مسبقاً'; END IF; UPDATE public.payment_receipts SET status=CASE WHEN _approved THEN 'approved' ELSE 'rejected' END,rejection_reason=CASE WHEN _approved THEN NULL ELSE _reason END WHERE id=r.id; IF _approved THEN UPDATE public.products p SET sales_quantity=p.sales_quantity+i.quantity FROM (SELECT product_id,sum(quantity) quantity FROM public.order_items WHERE order_id=o.id GROUP BY product_id) i WHERE p.id=i.product_id; UPDATE public.orders SET status='processing',reservation_active=false WHERE id=o.id; ELSE IF o.reservation_active THEN UPDATE public.products p SET stock_quantity=p.stock_quantity+i.quantity FROM (SELECT product_id,sum(quantity) quantity FROM public.order_items WHERE order_id=o.id GROUP BY product_id) i WHERE p.id=i.product_id; END IF; UPDATE public.orders SET status='cancelled',reservation_active=false WHERE id=o.id; END IF; END $$;
REVOKE ALL ON FUNCTION public.review_s_als_receipt(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.review_s_als_receipt(uuid,boolean,text) TO service_role;
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'platform_admin';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'store_owner';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'credit_customer';