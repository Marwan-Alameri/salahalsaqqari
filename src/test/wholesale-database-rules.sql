-- Fixture settings, products and orders roll back together, including expirations.
DO $$
DECLARE p uuid:=gen_random_uuid(); u uuid; o jsonb; blocked boolean;
BEGIN
 SELECT id INTO u FROM public.profiles ORDER BY created_at LIMIT 1;
 IF u IS NULL THEN RAISE EXCEPTION 'An existing test account is required'; END IF;
 BEGIN
  INSERT INTO public.store_settings(key,value,is_public) VALUES ('wholesale_enabled','true',true),('retail_enabled','true',true),('sar_sales_enabled','true',true),('exchange_rate','410',true),('haseb_enabled','true',true),('haseb_point_number','537353',true) ON CONFLICT(key) DO UPDATE SET value=excluded.value,is_public=excluded.is_public;
  INSERT INTO public.products(id,name,base_price_yer,price_yer,stock_quantity,sales_mode,pricing_currency,base_price_sar,price_options) VALUES(p,'Rollback wholesale fixture',0,0,10,'wholesale','SAR',10,'[{"label":"نص كرتون","base_price_sar":5,"stock_units":0.5}]');
  o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'option',0,'quantity',1)),'Pricing test','700000000','Test','','','haseb');
  IF (o->>'total_yer')::integer<>2071 THEN RAISE EXCEPTION '5 SAR at 410 with 1 percent must be 2071'; END IF;
  IF (SELECT stock_quantity FROM public.products WHERE id=p)<>9.5 THEN RAISE EXCEPTION 'Half carton must deduct 0.5'; END IF;
  UPDATE public.store_settings SET value='535' WHERE key='exchange_rate';
  IF (SELECT total_yer FROM public.orders WHERE id=(o->>'id')::uuid)<>2071 THEN RAISE EXCEPTION 'Historical total changed'; END IF;
  UPDATE public.products SET pricing_currency='YER',base_price_yer=200 WHERE id=p;
  o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',1)),'Pricing test','700000000','Test','','','haseb');
  IF (o->>'total_yer')::integer<>202 THEN RAISE EXCEPTION 'YER price must not convert'; END IF;
  UPDATE public.store_settings SET value='false' WHERE key='wholesale_enabled';
  blocked:=false;
  BEGIN PERFORM public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',1)),'Pricing test','700000000','Test','','','haseb'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Disabled wholesale must block checkout'; END IF;
  RAISE EXCEPTION 'WHOLESALE_ROLLBACK_PASS';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'WHOLESALE_ROLLBACK_PASS' THEN RAISE; END IF;
 END;
END $$;