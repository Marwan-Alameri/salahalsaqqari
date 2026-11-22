-- All writes and temporary role changes are rolled back inside the subtransaction.
DO $$
DECLARE u uuid; p uuid; blocked boolean; before_settings jsonb;
BEGIN
  SELECT user_id INTO u FROM public.user_roles WHERE role='store_owner' AND NOT public.is_platform_admin(user_id) LIMIT 1;
  SELECT user_id INTO p FROM public.user_roles WHERE role='platform_admin' LIMIT 1;
  IF u IS NULL OR p IS NULL THEN RAISE EXCEPTION 'Owner and platform fixtures required'; END IF;
  SELECT jsonb_agg(to_jsonb(s) ORDER BY key) INTO before_settings FROM public.store_settings s;
  BEGIN
    PERFORM set_config('request.jwt.claim.sub',u::text,true);
    PERFORM set_config('request.jwt.claim.role','authenticated',true);
    IF NOT public.can_edit_store_setting(u,'exchange_rate') THEN RAISE EXCEPTION 'Owner currency access required'; END IF;
    IF public.can_edit_store_setting(u,'retail_commission') OR public.can_edit_store_setting(u,'merchant_whatsapp_phone') THEN RAISE EXCEPTION 'Hidden owner settings allowed'; END IF;
    blocked:=false;
    BEGIN PERFORM public.save_store_settings('[{"key":"store_name_ar","value":"forbidden","is_public":true}]'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Direct hidden save must fail'; END IF;
    blocked:=false;
    BEGIN UPDATE public.store_settings SET is_public=false WHERE key='exchange_rate'; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Metadata tampering must fail'; END IF;
    blocked:=false;
    BEGIN PERFORM public.reset_store_for_new_client(u,false); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
    IF NOT blocked THEN RAISE EXCEPTION 'Owner reset must fail'; END IF;
    IF NOT public.can_manage_store_settings(p) OR NOT public.can_edit_store_setting(p,'retail_commission') THEN RAISE EXCEPTION 'Platform full settings required'; END IF;
    DELETE FROM public.user_roles WHERE user_id=u;
    INSERT INTO public.user_roles(user_id,role) VALUES(u,'store_manager');
    IF NOT public.can_manage_inventory(u) THEN RAISE EXCEPTION 'Manager inventory access required'; END IF;
    IF NOT public.is_store_staff(u) THEN RAISE EXCEPTION 'Manager order access required'; END IF;
    IF public.is_store_owner(u) OR public.can_manage_store_settings(u) OR public.can_edit_store_setting(u,'exchange_rate') THEN RAISE EXCEPTION 'Manager restricted access leaked'; END IF;
    RAISE EXCEPTION 'ADMIN_PERMISSIONS_ROLLBACK_PASS';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'ADMIN_PERMISSIONS_ROLLBACK_PASS' THEN RAISE; END IF;
  END;
  IF (SELECT jsonb_agg(to_jsonb(s) ORDER BY key) FROM public.store_settings s) IS DISTINCT FROM before_settings THEN RAISE EXCEPTION 'Settings must be unchanged'; END IF;
  IF NOT public.has_role(u,'store_owner') OR public.has_role(u,'store_manager') THEN RAISE EXCEPTION 'Roles must be restored'; END IF;
END $$;