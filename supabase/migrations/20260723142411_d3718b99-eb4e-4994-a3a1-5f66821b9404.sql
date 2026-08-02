
-- =========================
-- ENUMS
-- =========================
CREATE TYPE public.app_role AS ENUM ('admin', 'staff', 'member');
CREATE TYPE public.account_type AS ENUM ('savings', 'shares');
CREATE TYPE public.txn_kind AS ENUM ('deposit', 'withdrawal', 'loan_disbursement', 'loan_repayment', 'fee');
CREATE TYPE public.loan_status AS ENUM ('pending', 'approved', 'rejected', 'disbursed', 'repaying', 'closed');

-- =========================
-- PROFILES
-- =========================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  national_id TEXT,
  phone TEXT,
  member_no TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- =========================
-- USER ROLES (separate table)
-- =========================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

-- =========================
-- ACCOUNTS
-- =========================
CREATE TABLE public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type public.account_type NOT NULL DEFAULT 'savings',
  balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, type)
);
GRANT SELECT, INSERT, UPDATE ON public.accounts TO authenticated;
GRANT ALL ON public.accounts TO service_role;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

-- =========================
-- TRANSACTIONS
-- =========================
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  kind public.txn_kind NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  reference TEXT,
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.transactions (account_id, created_at DESC);
GRANT SELECT, INSERT ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- =========================
-- LOANS
-- =========================
CREATE TABLE public.loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  principal NUMERIC(14,2) NOT NULL CHECK (principal > 0),
  interest_rate NUMERIC(5,2) NOT NULL DEFAULT 12.0,
  term_months INTEGER NOT NULL CHECK (term_months > 0),
  purpose TEXT,
  status public.loan_status NOT NULL DEFAULT 'pending',
  balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_by UUID REFERENCES auth.users(id),
  decided_at TIMESTAMPTZ,
  decision_note TEXT
);
CREATE INDEX ON public.loans (member_id, applied_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.loans TO authenticated;
GRANT ALL ON public.loans TO service_role;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.loan_repayments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES public.loans(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  transaction_id UUID REFERENCES public.transactions(id)
);
CREATE INDEX ON public.loan_repayments (loan_id, paid_at DESC);
GRANT SELECT, INSERT ON public.loan_repayments TO authenticated;
GRANT ALL ON public.loan_repayments TO service_role;
ALTER TABLE public.loan_repayments ENABLE ROW LEVEL SECURITY;

-- =========================
-- AUDIT LOG
-- =========================
CREATE TABLE public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  entity TEXT,
  entity_id UUID,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.audit_log (created_at DESC);
GRANT SELECT, INSERT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- =========================
-- FRAUD FLAGS
-- =========================
CREATE TABLE public.fraud_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  resolved BOOLEAN NOT NULL DEFAULT false,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON public.fraud_flags (created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.fraud_flags TO authenticated;
GRANT ALL ON public.fraud_flags TO service_role;
ALTER TABLE public.fraud_flags ENABLE ROW LEVEL SECURITY;

-- =========================
-- RLS POLICIES
-- =========================

-- profiles
CREATE POLICY "profiles: self read" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "profiles: self insert" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles: self update" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = id OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));

-- user_roles
CREATE POLICY "user_roles: self read" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- accounts
CREATE POLICY "accounts: owner or staff read" ON public.accounts
  FOR SELECT TO authenticated
  USING (auth.uid() = member_id OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "accounts: staff insert" ON public.accounts
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin') OR auth.uid() = member_id);
CREATE POLICY "accounts: staff update" ON public.accounts
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));

-- transactions
CREATE POLICY "txns: owner or staff read" ON public.transactions
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = account_id AND a.member_id = auth.uid())
    OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin')
  );
CREATE POLICY "txns: staff insert" ON public.transactions
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));

-- loans
CREATE POLICY "loans: owner or staff read" ON public.loans
  FOR SELECT TO authenticated
  USING (auth.uid() = member_id OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "loans: member apply" ON public.loans
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = member_id OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "loans: staff update" ON public.loans
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));

-- loan_repayments
CREATE POLICY "repay: owner or staff read" ON public.loan_repayments
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.loans l WHERE l.id = loan_id AND l.member_id = auth.uid())
    OR public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin')
  );
CREATE POLICY "repay: staff insert" ON public.loan_repayments
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));

-- audit_log
CREATE POLICY "audit: admin read" ON public.audit_log
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "audit: any authenticated insert" ON public.audit_log
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = actor_id OR actor_id IS NULL);

-- fraud_flags
CREATE POLICY "fraud: admin read" ON public.fraud_flags
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'staff'));
CREATE POLICY "fraud: staff insert" ON public.fraud_flags
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "fraud: admin update" ON public.fraud_flags
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- =========================
-- TRIGGERS
-- =========================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_member_no TEXT;
BEGIN
  new_member_no := 'RUP' || to_char(now(), 'YYMM') || lpad((floor(random()*10000))::text, 4, '0');

  INSERT INTO public.profiles (id, full_name, phone, member_no)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data ->> 'phone',
    new_member_no
  );

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'member');

  INSERT INTO public.accounts (member_id, type, balance) VALUES (NEW.id, 'savings', 0);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Balance maintenance on transactions
CREATE OR REPLACE FUNCTION public.apply_txn_to_balance()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind IN ('deposit','loan_disbursement') THEN
    UPDATE public.accounts SET balance = balance + NEW.amount WHERE id = NEW.account_id;
  ELSIF NEW.kind IN ('withdrawal','loan_repayment','fee') THEN
    UPDATE public.accounts SET balance = balance - NEW.amount WHERE id = NEW.account_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER txn_apply_balance AFTER INSERT ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.apply_txn_to_balance();

-- Fraud rule: large withdrawal
CREATE OR REPLACE FUNCTION public.flag_large_withdrawal()
RETURNS TRIGGER LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public AS $$
DECLARE
  m UUID;
BEGIN
  IF NEW.kind = 'withdrawal' AND NEW.amount >= 100000 THEN
    SELECT member_id INTO m FROM public.accounts WHERE id = NEW.account_id;
    INSERT INTO public.fraud_flags (subject_id, reason, severity, meta)
    VALUES (m, 'Large withdrawal (>= 100,000)', 'high',
            jsonb_build_object('transaction_id', NEW.id, 'amount', NEW.amount));
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER txn_flag_large_withdrawal AFTER INSERT ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.flag_large_withdrawal();
