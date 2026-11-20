-- Entire fixture block rolls back; never retain a test payment or order.
DO $$ DECLARE u uuid; p uuid:=gen_random_uuid(); o jsonb; rid uuid:=gen_random_uuid(); blocked boolean; BEGIN
 SELECT user_id INTO u FROM public.user_roles WHERE role='platform_owner' LIMIT 1;
 BEGIN
 INSERT INTO public.store_settings(key,value,is_public) VALUES('wholesale_enabled','true',true),('sar_sales_enabled','true',true),('kuraimi_sar_enabled','true',true),('kuraimi_sar_account','654321',true),('account_holder_name','محلات صلاح السقاري',true),('exchange_rate','535',true),('accept_yer_for_sar_enabled','true',true),('accept_sar_for_yer_enabled','false',true) ON CONFLICT(key) DO UPDATE SET value=excluded.value,is_public=true;
 INSERT INTO public.products(id,name,base_price_yer,price_yer,stock_quantity,sales_mode,pricing_currency,base_price_sar) VALUES(p,'Rollback receipt fixture',0,0,10,'wholesale','SAR',200);
 o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',1)),'Receipt test','700000000','Test','','','kuraimi_sar');
 IF (SELECT payment_context->>'currency' FROM public.orders WHERE id=(o->>'id')::uuid)<>'SAR' THEN RAISE EXCEPTION 'SAR snapshot'; END IF;
 INSERT INTO public.payment_receipts(id,order_id,reference_number,amount_yer,image_path,image_sha256,extracted_data,transfer_at) SELECT rid,id,'ROLLBACK-'||rid,total_yer,u::text||'/test.jpg',rid::text,jsonb_build_object('currency','SAR','amount',(payment_context->>'amount')::numeric,'recipientNumber','654321','recipientName','محلات صلاح السقاري','referenceNumber','ROLLBACK-'||rid,'transactionType','Fund Transfer - Other Customer','documentType','transaction_statement'),now() FROM public.orders WHERE id=(o->>'id')::uuid;
 IF (SELECT status FROM public.payment_receipts WHERE id=rid)<>'pending' THEN RAISE EXCEPTION 'Must stay pending'; END IF;
 IF (SELECT commission_earned_at FROM public.order_financials WHERE order_id=(o->>'id')::uuid) IS NOT NULL THEN RAISE EXCEPTION 'Image cannot earn commission'; END IF;
 blocked:=false; BEGIN PERFORM public.review_s_als_payment(u,rid,true,false,'CHECK-1',''); EXCEPTION WHEN OTHERS THEN blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Funds confirmation required'; END IF;
 blocked:=false; BEGIN UPDATE public.payment_receipts SET status='approved' WHERE id=rid; EXCEPTION WHEN OTHERS THEN blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Direct approval blocked'; END IF;
 PERFORM public.review_s_als_payment(u,rid,true,true,'CHECK-1','');
 IF (SELECT payment_verified_at FROM public.orders WHERE id=(o->>'id')::uuid) IS NULL THEN RAISE EXCEPTION 'Audit required'; END IF;
 IF (SELECT commission_earned_at FROM public.order_financials WHERE order_id=(o->>'id')::uuid) IS NULL THEN RAISE EXCEPTION 'Approval earns commission'; END IF;
 RAISE EXCEPTION 'RECEIPT_CHANNEL_ROLLBACK_PASS';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RECEIPT_CHANNEL_ROLLBACK_PASS' THEN RAISE; END IF; END;
END $$;