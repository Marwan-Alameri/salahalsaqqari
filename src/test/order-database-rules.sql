-- Execute via the managed data tool. All fixture writes roll back on success.
DO $$
DECLARE p uuid:=gen_random_uuid(); u uuid:='a0bf55e2-11e6-4bf4-9922-dad449ee92a0'; o jsonb; oid uuid; rid uuid; f public.order_financials; available numeric; blocked boolean;
BEGIN
  INSERT INTO public.store_settings(key,value,is_public) VALUES('haseb_point_number','537353',true),('haseb_point_name','اختبار المعاملات',true) ON CONFLICT(key) DO UPDATE SET value=excluded.value;
 BEGIN
  INSERT INTO public.products(id,name,base_price_yer,price_yer,stock_quantity) VALUES(p,'Transactional rule test',1000,1000,500);
  IF (SELECT price_yer FROM public.products WHERE id=p)<>1010 THEN RAISE EXCEPTION 'Base 1000 must sell for 1010'; END IF;
  o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',0.25)),'rule test','700000000','test','','','haseb'); oid:=(o->>'id')::uuid;
  SELECT * INTO f FROM public.order_financials WHERE order_id=oid;
  IF f.total_yer<>253 OR f.merchant_net_yer<>250 OR f.commission_yer<>3 OR f.commission_rate<>0.01 THEN RAISE EXCEPTION 'Quarter kilogram accounting failed'; END IF;
  IF (SELECT stock_quantity FROM public.products WHERE id=p)<>499.75 THEN RAISE EXCEPTION 'Reservation failed'; END IF;
  blocked:=false;
  BEGIN PERFORM public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',501)),'rule test','700000000','test','','','haseb'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Overselling must be blocked'; END IF;
  blocked:=false;
  BEGIN PERFORM public.transition_s_als_order(oid,'preparing','',''); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Unpaid order must not be prepared'; END IF;
  INSERT INTO public.payment_receipts(order_id,reference_number,image_path,amount_yer,image_sha256,transfer_at,extracted_data) VALUES(oid,'RULE-TEST-UNIQUE',u::text||'/rule.jpg',253,repeat('f',64),now(),jsonb_build_object('status','PAID','currency','YER','amountYer',253,'recipientNumber','537353','referenceNumber','RULE-TEST-UNIQUE')) RETURNING id INTO rid;
  IF (SELECT status FROM public.orders WHERE id=oid)<>'payment_review' THEN RAISE EXCEPTION 'Receipt must enter manual review'; END IF;
  PERFORM public.review_s_als_receipt(rid,true,'');
  IF (SELECT status FROM public.orders WHERE id=oid)<>'processing' THEN RAISE EXCEPTION 'Reviewed order must enter processing'; END IF;
  o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',100)),'rule test','700000000','test','','','haseb'); oid:=(o->>'id')::uuid;
  SELECT * INTO f FROM public.order_financials WHERE order_id=oid;
  IF f.total_yer<>101000 OR f.commission_yer<>1000 OR f.merchant_net_yer<>100000 OR f.commission_rate<>0.01 THEN RAISE EXCEPTION 'Large cash order must keep one percent'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.payment_receipts(order_id,reference_number,image_path,amount_yer,image_sha256,transfer_at,extracted_data) VALUES(oid,'RULE-TEST-SECOND',u::text||'/second.jpg',101000,repeat('f',64),now(),jsonb_build_object('status','PAID','currency','YER','amountYer',101000,'recipientNumber','537353','referenceNumber','RULE-TEST-SECOND')); EXCEPTION WHEN unique_violation THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Duplicate SHA must be rejected'; END IF;
  blocked:=false;
  BEGIN INSERT INTO public.payment_receipts(order_id,reference_number,image_path,amount_yer,image_sha256,transfer_at,extracted_data) VALUES(oid,'RULE-TEST-UNIQUE',u::text||'/third.jpg',101000,repeat('e',64),now(),jsonb_build_object('status','PAID','currency','YER','amountYer',101000,'recipientNumber','537353','referenceNumber','RULE-TEST-UNIQUE')); EXCEPTION WHEN unique_violation THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Duplicate bank reference must be rejected'; END IF;
  SELECT stock_quantity INTO available FROM public.products WHERE id=p;
  UPDATE public.orders SET expires_at=now()-interval '1 second' WHERE id=oid;
  PERFORM public.expire_s_als_orders();
  IF (SELECT stock_quantity FROM public.products WHERE id=p)<>available+100 OR (SELECT status FROM public.orders WHERE id=oid)<>'cancelled' THEN RAISE EXCEPTION 'Expiry must restore reserved stock'; END IF;
  INSERT INTO public.credit_accounts(user_id,is_active,credit_limit_yer) VALUES(u,true,101000) ON CONFLICT(user_id) DO UPDATE SET is_active=true,credit_limit_yer=101000;
  o:=public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',100)),'rule test','700000000','test','','','credit');
  SELECT * INTO f FROM public.order_financials WHERE order_id=(o->>'id')::uuid;
  IF f.total_yer<>101000 OR f.commission_yer<>1000 OR f.commission_rate<>0.01 OR o->>'status'<>'processing' THEN RAISE EXCEPTION 'Approved credit must keep one percent and process immediately'; END IF;
  oid:=(o->>'id')::uuid;
  IF (SELECT balance_yer FROM public.credit_ledger WHERE order_id=oid AND entry_type='DEBIT')<>101000 THEN RAISE EXCEPTION 'Debit must record full invoice'; END IF;
  blocked:=false;
  BEGIN PERFORM public.place_s_als_order(u,jsonb_build_array(jsonb_build_object('productId',p,'quantity',1)),'rule test','700000000','test','','','credit'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Approved limit must block overdraft'; END IF;
  blocked:=false;
  BEGIN UPDATE public.credit_ledger SET amount_yer=1 WHERE order_id=oid; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Ledger updates must be blocked'; END IF;
  PERFORM public.transition_s_als_order(oid,'cancelled','','');
  IF (SELECT commission_earned_at FROM public.order_financials WHERE order_id=oid) IS NULL OR (SELECT commission_yer FROM public.order_financials WHERE order_id=oid)<>1000 THEN RAISE EXCEPTION 'Cancellation must retain earned commission'; END IF;
  IF (SELECT sum(CASE WHEN entry_type='DEBIT' THEN amount_yer ELSE -amount_yer END) FROM public.credit_ledger WHERE order_id=oid)<>0 THEN RAISE EXCEPTION 'Cancellation needs a compensating ledger credit'; END IF;
  RAISE EXCEPTION 'ROLLBACK_TEST_SUCCESS';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'ROLLBACK_TEST_SUCCESS' THEN RAISE; END IF;
 END;
END $$;