-- People paid on a 1099, and every payment made to them. Yearly totals are added up from the payments, so they can't drift.
-- The company says who is a contractor. Nothing here decides it. No Social Security numbers or tax ids are kept.

CREATE TABLE public.contractors (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'es')),
  has_w9 BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (id, company_id)
);
CREATE INDEX contractors_company ON public.contractors (company_id);

CREATE TABLE public.contractor_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contractor_id UUID NOT NULL,
  paid_on DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  method TEXT CHECK (method IN ('cash', 'check', 'zelle', 'bank', 'card', 'app')),
  job TEXT CHECK (length(job) <= 200),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  -- A payment can only be to a contractor of the same company
  FOREIGN KEY (contractor_id, company_id) REFERENCES public.contractors (id, company_id) ON DELETE CASCADE
);
CREATE INDEX contractor_payments_company ON public.contractor_payments (company_id, paid_on);
CREATE INDEX contractor_payments_contractor ON public.contractor_payments (contractor_id);

CREATE TRIGGER update_contractors_updated_at
  BEFORE UPDATE ON public.contractors
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.contractors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contractor_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contractors, public.contractor_payments FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contractors TO authenticated;
-- A payment is never edited. A wrong one is deleted and entered again.
GRANT SELECT, INSERT, DELETE ON public.contractor_payments TO authenticated;
GRANT ALL ON public.contractors, public.contractor_payments TO service_role;

CREATE POLICY "Company members manage their contractors"
ON public.contractors FOR ALL TO authenticated
USING (company_id = public.get_user_company_id(auth.uid()))
WITH CHECK (company_id = public.get_user_company_id(auth.uid()));

CREATE POLICY "Company members manage their contractor payments"
ON public.contractor_payments FOR ALL TO authenticated
USING (company_id = public.get_user_company_id(auth.uid()))
WITH CHECK (company_id = public.get_user_company_id(auth.uid()));
