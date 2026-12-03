CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  act text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (business_id, actor_id, table_name, record_id, action, changes)
    VALUES (NEW.business_id, auth.uid(), TG_TABLE_NAME, NEW.id, 'created', jsonb_build_object('after', to_jsonb(NEW)));
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    act := CASE
      WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN 'deleted'
      WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN 'restored'
      ELSE 'updated' END;
    INSERT INTO public.audit_logs (business_id, actor_id, table_name, record_id, action, changes)
    VALUES (NEW.business_id, auth.uid(), TG_TABLE_NAME, NEW.id, act, jsonb_build_object('before', to_jsonb(OLD), 'after', to_jsonb(NEW)));
    RETURN NEW;
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.write_audit_log() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_money_record()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.amount <> round(NEW.amount, 2) THEN
    RAISE EXCEPTION 'Amount can have at most 2 decimal places';
  END IF;
  IF TG_TABLE_NAME IN ('income_entries', 'customer_payments') THEN
    IF NEW.customer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.id = NEW.customer_id AND c.business_id = NEW.business_id) THEN
      RAISE EXCEPTION 'Customer belongs to another business';
    END IF;
  END IF;
  IF TG_TABLE_NAME IN ('expense_entries', 'supplier_payments') THEN
    IF NEW.supplier_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.suppliers s WHERE s.id = NEW.supplier_id AND s.business_id = NEW.business_id) THEN
      RAISE EXCEPTION 'Supplier belongs to another business';
    END IF;
  END IF;
  IF TG_TABLE_NAME IN ('income_entries', 'expense_entries') THEN
    IF NEW.category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = NEW.category_id AND c.business_id = NEW.business_id) THEN
      RAISE EXCEPTION 'Category belongs to another business';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.check_money_record() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['income_entries','expense_entries','customer_payments','supplier_payments','cash_adjustments','customers','suppliers'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS audit_trail ON public.%I', t);
    EXECUTE format('CREATE TRIGGER audit_trail AFTER INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.write_audit_log()', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['income_entries','expense_entries','customer_payments','supplier_payments','cash_adjustments'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS check_record ON public.%I', t);
    EXECUTE format('CREATE TRIGGER check_record BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.check_money_record()', t);
  END LOOP;
END $$;