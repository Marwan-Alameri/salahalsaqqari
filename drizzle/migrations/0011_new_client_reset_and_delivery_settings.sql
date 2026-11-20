CREATE OR REPLACE FUNCTION public.prevent_ledger_change() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$ BEGIN IF TG_OP='DELETE' AND coalesce(current_setting('halima.handover_reset',true),'')='on' THEN RETURN OLD; END IF; RAISE EXCEPTION 'Credit ledger is append-only'; END $$;

CREATE OR REPLACE FUNCTION public.validate_store_setting() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$ BEGIN
IF NEW.key IN ('contact_phone','whatsapp_phone','email','branches','merchant_alert_phones','whatsapp_invoice_template','whatsapp_merchant_template','whatsapp_status_template','merchant_phone','whatsapp_sending_paused','merchant_whatsapp_phone') THEN NEW.is_public:=false; END IF;
IF NEW.key='merchant_whatsapp_phone' AND NEW.value<>'' AND NEW.value !~ '^\+?[0-9]{9,15}$' THEN RAISE EXCEPTION 'Invalid merchant WhatsApp phone'; END IF;
IF NEW.key='wholesale_delivery_mode' AND NEW.value NOT IN ('courier','free') THEN RAISE EXCEPTION 'Invalid wholesale delivery mode'; END IF;
IF NEW.key IN ('exchange_rate','sar_exchange_rate') THEN IF NEW.value::numeric<=0 OR NEW.value::numeric>1000000 OR NEW.value IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid exchange rate'; END IF; END IF;
IF NEW.key='reservation_minutes' AND (NEW.value::integer<1 OR NEW.value::integer>1440) THEN RAISE EXCEPTION 'Invalid reservation duration'; END IF;
IF NEW.key IN ('haseb_enabled','kuraimi_yer_enabled','kuraimi_sar_enabled','credit_enabled','show_yer','show_sar') AND NEW.value NOT IN ('true','false') THEN RAISE EXCEPTION 'Invalid boolean setting'; END IF;
IF NEW.key='primary_currency' AND NEW.value NOT IN ('YER','SAR') THEN RAISE EXCEPTION 'Invalid currency'; END IF;
IF NEW.key='invoice_prefix' AND NEW.value !~ '^[A-Z][A-Z0-9_]{0,15}-$' THEN RAISE EXCEPTION 'Invalid invoice prefix'; END IF;
IF NEW.key IN ('primary_color','secondary_color','accent_color') AND NEW.value !~ '^#[0-9a-fA-F]{6}$' THEN RAISE EXCEPTION 'Invalid color'; END IF;
IF NEW.key='font_family' AND NEW.value NOT IN ('Arial','Tahoma','Georgia','system-ui') THEN RAISE EXCEPTION 'Invalid font'; END IF;
IF NEW.key IN ('guide_images','branches','merchant_alert_phones') AND jsonb_typeof(NEW.value::jsonb)<>'array' THEN RAISE EXCEPTION 'Invalid list'; END IF;
IF NEW.key='guide_images' AND jsonb_array_length(NEW.value::jsonb)<>4 THEN RAISE EXCEPTION 'Four guides required'; END IF;
RETURN NEW; END $$;

DROP POLICY IF EXISTS "Public sales mode settings" ON public.store_settings;
CREATE POLICY "Public sales mode settings" ON public.store_settings FOR SELECT TO anon, authenticated USING (is_public AND key = ANY (ARRAY['wholesale_enabled','retail_enabled','sar_sales_enabled','sar_show_yer','wholesale_delivery_mode']));

CREATE OR REPLACE FUNCTION public.reset_store_for_new_client(_actor uuid, _purge_catalog boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb; keepers uuid[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_actor AND role IN ('platform_owner','platform_admin','store_owner')) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  SELECT array_agg(DISTINCT user_id) INTO keepers FROM public.user_roles WHERE role IN ('platform_owner','platform_admin','store_owner');
  r := jsonb_build_object('orders',(SELECT count(*) FROM orders),'receipts',(SELECT count(*) FROM payment_receipts),'credit_ledger',(SELECT count(*) FROM credit_ledger),'whatsapp_logs',(SELECT count(*) FROM whatsapp_logs),'customers',(SELECT count(*) FROM profiles WHERE NOT (id = ANY(keepers))),'products',CASE WHEN _purge_catalog THEN (SELECT count(*) FROM products) ELSE 0 END,'categories',CASE WHEN _purge_catalog THEN (SELECT count(*) FROM categories) ELSE 0 END);
  PERFORM set_config('halima.handover_reset','on',true);
  DELETE FROM public.whatsapp_logs WHERE id IS NOT NULL;
  DELETE FROM public.whatsapp_webhook_events WHERE id IS NOT NULL;
  DELETE FROM public.payment_receipts WHERE id IS NOT NULL;
  DELETE FROM public.credit_ledger WHERE id IS NOT NULL;
  DELETE FROM public.credit_requests WHERE id IS NOT NULL;
  DELETE FROM public.credit_accounts WHERE user_id IS NOT NULL;
  DELETE FROM public.order_financials WHERE order_id IS NOT NULL;
  DELETE FROM public.order_items WHERE id IS NOT NULL;
  DELETE FROM public.orders WHERE id IS NOT NULL;
  DELETE FROM public.user_roles WHERE NOT (user_id = ANY(keepers));
  DELETE FROM public.profiles WHERE NOT (id = ANY(keepers));
  IF _purge_catalog THEN
    DELETE FROM public.products WHERE id IS NOT NULL;
    DELETE FROM public.categories WHERE id IS NOT NULL;
  ELSE
    UPDATE public.products SET sales_quantity=0, sales_count=0 WHERE id IS NOT NULL;
  END IF;
  PERFORM setval('public.handover_invoice_number_seq', 1, false);
  PERFORM set_config('halima.handover_reset','off',true);
  RETURN r || jsonb_build_object('kept_accounts', coalesce(array_length(keepers,1),0));
END $$;
REVOKE ALL ON FUNCTION public.reset_store_for_new_client(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_store_for_new_client(uuid, boolean) TO service_role;