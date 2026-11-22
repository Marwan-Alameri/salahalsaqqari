CREATE OR REPLACE FUNCTION public.can_manage_store_settings(_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_platform_admin(_user) OR public.has_role(_user,'store_owner') $$;
CREATE OR REPLACE FUNCTION public.can_edit_store_setting(_user uuid,_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_platform_admin(_user) OR (public.has_role(_user,'store_owner') AND _key = ANY(ARRAY['wholesale_enabled','retail_enabled','wholesale_delivery_mode','primary_currency','exchange_rate','show_yer','show_sar','sar_sales_enabled','sar_show_yer','accept_yer_for_sar_enabled','accept_sar_for_yer_enabled','haseb_enabled','haseb_point_number','haseb_point_name','kuraimi_yer_enabled','kuraimi_yer_account','kuraimi_sar_enabled','kuraimi_sar_account','account_holder_name','credit_enabled','sar_exchange_rate','bank_account_number'])) $$;
REVOKE ALL ON FUNCTION public.can_edit_store_setting(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_edit_store_setting(uuid,text) TO authenticated,service_role;
ALTER POLICY "Owners insert store settings" ON public.store_settings WITH CHECK (public.can_edit_store_setting(auth.uid(),key));
ALTER POLICY "Owners update store settings" ON public.store_settings USING (public.can_edit_store_setting(auth.uid(),key)) WITH CHECK (public.can_edit_store_setting(auth.uid(),key));
ALTER POLICY "Owners read store settings" ON public.store_settings USING (public.can_edit_store_setting(auth.uid(),key));
CREATE OR REPLACE FUNCTION public.guard_store_setting_write() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF auth.role()='service_role' OR public.is_platform_admin(auth.uid()) THEN RETURN NEW; END IF;
 IF NOT public.can_edit_store_setting(auth.uid(),NEW.key) THEN RAISE EXCEPTION 'Forbidden setting'; END IF;
 IF TG_OP='UPDATE' THEN
   IF NEW.key IS DISTINCT FROM OLD.key OR NEW.is_public IS DISTINCT FROM OLD.is_public THEN RAISE EXCEPTION 'Setting metadata is platform-only'; END IF;
 ELSIF NEW.is_public IS DISTINCT FROM true THEN RAISE EXCEPTION 'Setting metadata is platform-only'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER enforce_store_setting_access BEFORE INSERT OR UPDATE ON public.store_settings FOR EACH ROW EXECUTE FUNCTION public.guard_store_setting_write();
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.reset_store_for_new_client(uuid,boolean)'::regprocedure) INTO definition;
 definition := replace(definition, 'IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_actor AND role IN (''platform_owner'',''platform_admin'',''store_owner'')) THEN', 'IF NOT public.is_platform_admin(_actor) THEN');
 EXECUTE definition;
END $$;