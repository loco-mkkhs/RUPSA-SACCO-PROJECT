-- Enums
DO $$ BEGIN
  CREATE TYPE public.loan_type AS ENUM ('education','emergency','development','asset','business','mobile');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.approval_type AS ENUM ('registration','loan','profile_update','transaction');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.approval_status AS ENUM ('pending','approved','rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.member_status AS ENUM ('pending','approved','rejected','suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.asset_kind AS ENUM ('savings','shares','collateral');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Profiles: approval status
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS status public.member_status NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS approved_by UUID,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS address TEXT;

-- Loans: type column
ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS loan_type public.loan_type NOT NULL DEFAULT 'development';

-- Assets register (collateral and other declared assets)
CREATE TABLE IF NOT EXISTS public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL,
  kind public.asset_kind NOT NULL DEFAULT 'collateral',
  description TEXT NOT NULL,
  value NUMERIC NOT NULL DEFAULT 0 CHECK (value >= 0),
  verified BOOLEAN NOT NULL DEFAULT false,
  verified_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assets TO authenticated;
GRANT ALL ON public.assets TO service_role;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "assets: owner or staff read" ON public.assets;
CREATE POLICY "assets: owner or staff read" ON public.assets FOR SELECT TO authenticated
  USING (auth.uid() = member_id OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "assets: owner insert" ON public.assets;
CREATE POLICY "assets: owner insert" ON public.assets FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = member_id OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "assets: staff update" ON public.assets;
CREATE POLICY "assets: staff update" ON public.assets FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'admin'));

-- Pending approvals queue
CREATE TABLE IF NOT EXISTS public.pending_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type public.approval_type NOT NULL,
  reference_id UUID,
  submitted_by UUID NOT NULL,
  subject_id UUID,
  payload JSONB,
  summary TEXT,
  status public.approval_status NOT NULL DEFAULT 'pending',
  decided_by UUID,
  decided_at TIMESTAMPTZ,
  decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.pending_approvals TO authenticated;
GRANT ALL ON public.pending_approvals TO service_role;
ALTER TABLE public.pending_approvals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "approvals: owner or staff read" ON public.pending_approvals;
CREATE POLICY "approvals: owner or staff read" ON public.pending_approvals FOR SELECT TO authenticated
  USING (auth.uid() = submitted_by OR auth.uid() = subject_id OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "approvals: authenticated insert" ON public.pending_approvals;
CREATE POLICY "approvals: authenticated insert" ON public.pending_approvals FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = submitted_by);
DROP POLICY IF EXISTS "approvals: admin update" ON public.pending_approvals;
CREATE POLICY "approvals: admin update" ON public.pending_approvals FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications: self read" ON public.notifications;
CREATE POLICY "notifications: self read" ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications: self update" ON public.notifications;
CREATE POLICY "notifications: self update" ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "notifications: staff insert" ON public.notifications;
CREATE POLICY "notifications: staff insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'admin'));

-- Total assets = savings + shares balances + verified collateral
CREATE OR REPLACE FUNCTION public.total_assets(_member_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT SUM(balance) FROM public.accounts WHERE member_id = _member_id), 0)
       + COALESCE((SELECT SUM(value) FROM public.assets WHERE member_id = _member_id AND kind = 'collateral' AND verified), 0);
$$;

CREATE OR REPLACE FUNCTION public.max_loan(_member_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.total_assets(_member_id) * 3;
$$;

-- Enforce loan policy: one active loan, max 3x assets
CREATE OR REPLACE FUNCTION public.enforce_loan_policy()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  active_count INT;
  cap NUMERIC;
BEGIN
  SELECT COUNT(*) INTO active_count FROM public.loans
   WHERE member_id = NEW.member_id AND status IN ('pending','approved','disbursed','repaying');
  IF active_count > 0 THEN
    RAISE EXCEPTION 'You already have an active or pending loan. Only one active loan is allowed at a time.';
  END IF;

  cap := public.max_loan(NEW.member_id);
  IF NEW.principal > cap THEN
    RAISE EXCEPTION 'Requested amount exceeds your maximum of KSh % (3x total assets).', round(cap);
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_enforce_loan_policy ON public.loans;
CREATE TRIGGER trg_enforce_loan_policy BEFORE INSERT ON public.loans
FOR EACH ROW EXECUTE FUNCTION public.enforce_loan_policy();

-- Queue loan applications for admin approval
CREATE OR REPLACE FUNCTION public.queue_loan_approval()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.pending_approvals (type, reference_id, submitted_by, subject_id, summary, payload, status)
  VALUES ('loan', NEW.id, COALESCE(auth.uid(), NEW.member_id), NEW.member_id,
          'Loan application: ' || NEW.loan_type || ' KSh ' || round(NEW.principal),
          jsonb_build_object('principal', NEW.principal, 'loan_type', NEW.loan_type, 'term_months', NEW.term_months, 'purpose', NEW.purpose),
          'pending');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_queue_loan_approval ON public.loans;
CREATE TRIGGER trg_queue_loan_approval AFTER INSERT ON public.loans
FOR EACH ROW EXECUTE FUNCTION public.queue_loan_approval();

-- New signups: queue registration approval
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  new_member_no TEXT;
BEGIN
  new_member_no := 'RUP' || to_char(now(), 'YYMM') || lpad((floor(random()*10000))::text, 4, '0');

  INSERT INTO public.profiles (id, full_name, phone, member_no, status)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data ->> 'phone',
    new_member_no,
    'pending'
  );

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'member');
  INSERT INTO public.accounts (member_id, type, balance) VALUES (NEW.id, 'savings', 0);

  INSERT INTO public.pending_approvals (type, reference_id, submitted_by, subject_id, summary, status)
  VALUES ('registration', NEW.id, NEW.id, NEW.id, 'New member registration: ' || COALESCE(NEW.email, new_member_no), 'pending');

  RETURN NEW;
END; $$;
