
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  avatar_url text,
  language text NOT NULL DEFAULT 'en',
  theme text NOT NULL DEFAULT 'light',
  last_business_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own profile select" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (select auth.uid()));
CREATE POLICY "Own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'), NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  business_type text,
  phone text,
  city text,
  address text,
  ntn text,
  logo_url text,
  opening_cash numeric(14,2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  due_reminders boolean NOT NULL DEFAULT true,
  low_cash_threshold numeric(14,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX businesses_owner_idx ON public.businesses (owner_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.businesses TO authenticated;
GRANT ALL ON public.businesses TO service_role;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner select" ON public.businesses FOR SELECT TO authenticated USING (owner_id = (select auth.uid()));
CREATE POLICY "Owner insert" ON public.businesses FOR INSERT TO authenticated WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY "Owner update" ON public.businesses FOR UPDATE TO authenticated USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY "Owner delete" ON public.businesses FOR DELETE TO authenticated USING (owner_id = (select auth.uid()));

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('income','expense')),
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text, address text, notes text,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text, address text, notes text,
  opening_balance numeric(14,2) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.income_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  entry_date date NOT NULL DEFAULT current_date,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  description text,
  status text NOT NULL CHECK (status IN ('received','pending')),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT pending_needs_customer CHECK (status = 'received' OR customer_id IS NOT NULL)
);

CREATE TABLE public.expense_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  entry_date date NOT NULL DEFAULT current_date,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  description text,
  status text NOT NULL CHECK (status IN ('paid','unpaid')),
  due_date date,
  receipt_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT unpaid_needs_supplier CHECK (status = 'paid' OR supplier_id IS NOT NULL)
);

CREATE TABLE public.customer_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT current_date,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.supplier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT current_date,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.cash_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount <> 0),
  adjustment_date date NOT NULL DEFAULT current_date,
  reason text NOT NULL CHECK (char_length(reason) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.notebook_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  raw_transcript text,
  customer_name text,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  amount numeric(14,2),
  entry_type text CHECK (entry_type IN ('udhar_diya','paisa_mila','sale','kharcha')),
  entry_date date NOT NULL DEFAULT current_date,
  due_date date,
  note text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','saved')),
  linked_table text,
  linked_record_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  kind text NOT NULL,
  message text NOT NULL,
  link_path text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  actor_id uuid,
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  action text NOT NULL,
  changes jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE public.ai_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  data jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['categories','customers','suppliers','income_entries','expense_entries','customer_payments','supplier_payments','cash_adjustments','notebook_entries','notifications','audit_logs','ai_chat_messages'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Owner select" ON public.%I FOR SELECT TO authenticated USING (business_id IN (SELECT id FROM public.businesses WHERE owner_id = (select auth.uid())))', t);
    EXECUTE format('CREATE POLICY "Owner insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (business_id IN (SELECT id FROM public.businesses WHERE owner_id = (select auth.uid())))', t);
    EXECUTE format('CREATE POLICY "Owner update" ON public.%I FOR UPDATE TO authenticated USING (business_id IN (SELECT id FROM public.businesses WHERE owner_id = (select auth.uid()))) WITH CHECK (business_id IN (SELECT id FROM public.businesses WHERE owner_id = (select auth.uid())))', t);
    EXECUTE format('CREATE POLICY "Owner delete" ON public.%I FOR DELETE TO authenticated USING (business_id IN (SELECT id FROM public.businesses WHERE owner_id = (select auth.uid())))', t);
    EXECUTE format('CREATE INDEX %I ON public.%I (business_id, created_at DESC)', t || '_business_idx', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t);
  END LOOP;
END $$;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX income_date_idx ON public.income_entries (business_id, entry_date);
CREATE INDEX income_customer_idx ON public.income_entries (customer_id);
CREATE INDEX income_category_idx ON public.income_entries (category_id);
CREATE INDEX expense_date_idx ON public.expense_entries (business_id, entry_date);
CREATE INDEX expense_supplier_idx ON public.expense_entries (supplier_id);
CREATE INDEX expense_category_idx ON public.expense_entries (category_id);
CREATE INDEX cpay_customer_idx ON public.customer_payments (customer_id, payment_date);
CREATE INDEX spay_supplier_idx ON public.supplier_payments (supplier_id, payment_date);
CREATE INDEX notebook_customer_idx ON public.notebook_entries (customer_id);
CREATE INDEX audit_record_idx ON public.audit_logs (record_id);
CREATE INDEX chat_conv_idx ON public.ai_chat_messages (conversation_id, created_at);

CREATE OR REPLACE FUNCTION public.seed_business_categories() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.categories (business_id, kind, name, is_default)
  SELECT NEW.id, 'income', n, true FROM unnest(ARRAY['Sales','Services','Commission','Other']) n;
  INSERT INTO public.categories (business_id, kind, name, is_default)
  SELECT NEW.id, 'expense', n, true FROM unnest(ARRAY['Rent','Salary','Utilities','Transport','Marketing','Supplies','Food','Maintenance','Other']) n;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.seed_business_categories() FROM public, anon, authenticated;
CREATE TRIGGER seed_categories AFTER INSERT ON public.businesses FOR EACH ROW EXECUTE FUNCTION public.seed_business_categories();

CREATE OR REPLACE FUNCTION public.protect_default_categories() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_default AND EXISTS (SELECT 1 FROM public.businesses b WHERE b.id = OLD.business_id) THEN
      RAISE EXCEPTION 'Default categories cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.is_default AND NEW.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Default categories cannot be deleted';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER protect_defaults BEFORE UPDATE OR DELETE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.protect_default_categories();

CREATE POLICY "Owner read files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'business-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owner upload files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'business-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owner update files" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'business-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owner delete files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'business-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
