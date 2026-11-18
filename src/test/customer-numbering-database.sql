-- Run through the managed database query tool; test state rolls back.
DO $$
DECLARE n bigint; generated text; blocked boolean;
BEGIN
 BEGIN
  IF (SELECT min(customer_number) FROM public.profiles) <> 1 THEN RAISE EXCEPTION 'Customer numbering must begin at 1'; END IF;
  IF (SELECT count(*) FROM public.profiles) <> (SELECT count(DISTINCT customer_number) FROM public.profiles) THEN RAISE EXCEPTION 'Customer numbers must be unique'; END IF;
  blocked:=false;
  BEGIN UPDATE public.profiles SET customer_number=customer_number+100000 WHERE customer_number=1; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'Customer number changes must be blocked'; END IF;
  IF has_column_privilege('authenticated','public.orders','customer_phone','SELECT') THEN RAISE EXCEPTION 'Authenticated direct phone reads must be denied'; END IF;
  IF has_column_privilege('authenticated','public.profiles','phone','SELECT') THEN RAISE EXCEPTION 'Profile direct phone reads must be denied'; END IF;
  IF (SELECT last_value FROM public.handover_invoice_number_seq) <> 1 OR (SELECT is_called FROM public.handover_invoice_number_seq) THEN RAISE EXCEPTION 'Next invoice must begin at S_ALS-1'; END IF;
  IF position('S_ALS-' IN pg_get_functiondef('public.next_invoice_number()'::regprocedure))=0 THEN RAISE EXCEPTION 'Invoice prefix must be S_ALS-'; END IF;
  RAISE EXCEPTION 'ROLLBACK_TEST_SUCCESS';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'ROLLBACK_TEST_SUCCESS' THEN RAISE; END IF;
 END;
END $$;