-- All fixtures roll back; no live stock, balances or financial records are retained.
DO $$ DECLARE p uuid:=gen_random_uuid(); u uuid; o jsonb; old_total integer; snapshot jsonb; BEGIN
 SELECT id INTO u FROM public.profiles ORDER BY created_at LIMIT 1;
 IF u IS NULL THEN RAISE EXCEPTION 'Existing account required'; END IF;
 BEGIN
 INSERT INTO public.store_settings(key,value,is_public) VALUES ('wholesale_enabled','true',true),('retail_enabled','true',true),('sar_sales_enabled','true',true),('exchange_rate','535',true),('haseb_enabled','true',true),('haseb_point_number','537353',true),('wholesale_commission_low','1',true),('wholesale_commission_high','0.5',true),('wholesale_commission_threshold','100000',true),('wholesale_credit_extra','0.5',true),('retail_commission','1',true) ON CONFLICT(key) DO UPDATE SET value=excluded.value,is_public=true;
 IF public.commission_percentage('wholesale',99999,false)<>0.01 THEN RAISE EXCEPTION 'Below threshold'; END IF;
 IF public.commission_percentage('wholesale',100000,false)<>0.005 THEN RAISE EXCEPTION 'At threshold'; END IF;
 IF public.commission_percentage('wholesale',100000,true)<>0.01 THEN RAISE EXCEPTION 'Wholesale credit extra'; END IF;
 IF public.commission_percentage('retail',100000,true)<>0.01 THEN RAISE EXCEPTION 'Retail credit'; END IF;
 INSERT INTO public.products(id,name,base_price_yer,price_yer,stock_quantity,sales_mode,pricing_currency,base_price_sar) VALUES(p,'Rollback commission fixture',0,0,10,'wholesale','SAR',200);
 o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',1)),'Commission check','700000000','Test','','','haseb');
 IF (o->>'total_yer')::integer<>107535 THEN RAISE EXCEPTION '200 SAR at 535 plus 0.5 percent'; END IF;
 SELECT pricing_breakdown INTO snapshot FROM public.order_financials WHERE order_id=(o->>'id')::uuid;
 IF (snapshot->0->>'exchange_rate')::numeric<>535 OR (snapshot->0->>'commission_yer')::numeric<>535 THEN RAISE EXCEPTION 'Snapshot'; END IF;
 UPDATE public.store_settings SET value='410' WHERE key='exchange_rate';
 UPDATE public.store_settings SET value='2' WHERE key='wholesale_commission_low';
 IF (SELECT total_yer FROM public.orders WHERE id=(o->>'id')::uuid)<>107535 OR (SELECT pricing_breakdown FROM public.order_financials WHERE order_id=(o->>'id')::uuid)<>snapshot THEN RAISE EXCEPTION 'History changed'; END IF;
 o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',1)),'Commission check','700000000','Test','','','haseb');
 IF (o->>'total_yer')::integer<>83640 THEN RAISE EXCEPTION 'Dynamic rate/commission'; END IF;
 INSERT INTO public.credit_accounts(user_id,credit_limit_yer,is_active) VALUES(u,10000000,true) ON CONFLICT(user_id) DO UPDATE SET credit_limit_yer=10000000,is_active=true;
 o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',1)),'Credit check','700000000','Test','','','credit');
 IF (o->>'total_yer')::integer<>84050 THEN RAISE EXCEPTION 'Credit surcharge'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.credit_ledger WHERE order_id=(o->>'id')::uuid AND amount_yer=84050) THEN RAISE EXCEPTION 'Credit ledger'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.order_financials WHERE order_id=(o->>'id')::uuid AND commission_earned_at IS NOT NULL) THEN RAISE EXCEPTION 'Credit approval'; END IF;
 RAISE EXCEPTION 'COMMISSION_ROLLBACK_PASS';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'COMMISSION_ROLLBACK_PASS' THEN RAISE; END IF; END;
END $$;