-- The monthly plan. A company's first payday is free, and later ones need the plan.
-- Off until the owner turns it on:  UPDATE public.billing_settings SET is_on = true;
-- The browser reads billing_status() and can't touch these tables: they have no policies on purpose.

CREATE TABLE public.billing_settings (
  only_row BOOLEAN NOT NULL DEFAULT true PRIMARY KEY CHECK (only_row),
  is_on BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO public.billing_settings DEFAULT VALUES;

-- Companies that never pay
CREATE TABLE public.billing_free_companies (
  company_id UUID NOT NULL PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE
);
-- The owner's own companies, made before anyone else could sign up
INSERT INTO public.billing_free_companies (company_id)
SELECT id FROM public.companies WHERE created_at < '2026-12-28 08:00:00+00';

-- What Stripe last said about each company
CREATE TABLE public.subscriptions (
  company_id UUID NOT NULL PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  stripe_customer_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'none',
  paid_until TIMESTAMP WITH TIME ZONE,
  is_ending BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- The pay date each company used its free payday on
CREATE TABLE public.first_paydays (
  company_id UUID NOT NULL PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  pay_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
INSERT INTO public.first_paydays (company_id, pay_date)
SELECT DISTINCT ON (company_id) company_id, pay_date FROM public.paystubs ORDER BY company_id, created_at, pay_date;

ALTER TABLE public.billing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_free_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.first_paydays ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_settings, public.billing_free_companies, public.subscriptions, public.first_paydays FROM anon, authenticated;
GRANT ALL ON public.billing_settings, public.billing_free_companies, public.subscriptions, public.first_paydays TO service_role;

-- True when a company may make stubs for any date: the plan is off, it never pays, or it has paid.
-- Three days' grace covers a renewal that Stripe is still collecting.
CREATE OR REPLACE FUNCTION public.has_plan(_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM billing_settings WHERE is_on)
    OR EXISTS (SELECT 1 FROM billing_free_companies f WHERE f.company_id = _company_id)
    OR EXISTS (
      SELECT 1 FROM subscriptions s
      WHERE s.company_id = _company_id
        AND s.status IN ('active', 'trialing', 'past_due')
        AND s.paid_until + INTERVAL '3 days' > now()
    )
$$;
REVOKE EXECUTE ON FUNCTION public.has_plan(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_plan(UUID) TO service_role;

-- Runs before a stub is saved, so the rule holds however the stub is sent.
CREATE OR REPLACE FUNCTION public.check_plan()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  free_date DATE;
BEGIN
  INSERT INTO first_paydays (company_id, pay_date) VALUES (NEW.company_id, NEW.pay_date)
  ON CONFLICT (company_id) DO NOTHING;

  IF has_plan(NEW.company_id) THEN RETURN NEW; END IF;

  -- A wrong date on the first try can be put right for a week, once its stubs are deleted
  UPDATE first_paydays f SET pay_date = NEW.pay_date
  WHERE f.company_id = NEW.company_id
    AND f.created_at > now() - INTERVAL '7 days'
    AND NOT EXISTS (SELECT 1 FROM paystubs p WHERE p.company_id = NEW.company_id);

  SELECT f.pay_date INTO free_date FROM first_paydays f WHERE f.company_id = NEW.company_id;
  IF free_date = NEW.pay_date THEN RETURN NEW; END IF;

  RAISE EXCEPTION 'Your free payday covers one pay date. To make stubs for another, start the monthly plan in Settings.';
END;
$$;

CREATE TRIGGER check_paystub_plan
  BEFORE INSERT OR UPDATE OF pay_date, company_id ON public.paystubs
  FOR EACH ROW EXECUTE FUNCTION public.check_plan();

-- What the signed-in person's own company may do
CREATE OR REPLACE FUNCTION public.billing_status()
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'is_on', EXISTS (SELECT 1 FROM billing_settings WHERE is_on),
    'never_pays', EXISTS (SELECT 1 FROM billing_free_companies f WHERE f.company_id = c.id),
    'has_plan', has_plan(c.id),
    'free_date', (SELECT f.pay_date FROM first_paydays f WHERE f.company_id = c.id),
    'has_customer', s.company_id IS NOT NULL,
    'status', COALESCE(s.status, 'none'),
    'paid_until', s.paid_until,
    'is_ending', COALESCE(s.is_ending, false),
    'can_pay', has_role(auth.uid(), c.id, 'admin')
  )
  FROM (SELECT get_user_company_id(auth.uid()) AS id) c
  LEFT JOIN subscriptions s ON s.company_id = c.id
  WHERE c.id IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION public.billing_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.billing_status() TO authenticated;
