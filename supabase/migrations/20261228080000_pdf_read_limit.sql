-- PDF imports use paid AI, so each company gets a few free ones and all of them share a monthly cap.
-- Only the parse-paystub-pdf function can touch these tables: they have no policies on purpose.

CREATE TABLE public.pdf_reads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE INDEX pdf_reads_company ON public.pdf_reads (company_id);
CREATE INDEX pdf_reads_created ON public.pdf_reads (created_at);

-- Companies with no limit. Their reads are not counted.
CREATE TABLE public.pdf_unlimited_companies (
  company_id UUID NOT NULL PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE
);

ALTER TABLE public.pdf_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdf_unlimited_companies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pdf_reads, public.pdf_unlimited_companies FROM anon, authenticated;
GRANT ALL ON public.pdf_reads, public.pdf_unlimited_companies TO service_role;

-- The owner's own company. Matches nothing on a fresh database.
INSERT INTO public.pdf_unlimited_companies (company_id)
SELECT id FROM public.companies WHERE id = 'da670fee-30e6-4813-8492-093d14011035';

-- Counts one read before the AI is called. One at a time, so quick repeats can't slip past the limit.
CREATE OR REPLACE FUNCTION public.start_pdf_read(_company_id UUID)
RETURNS TABLE (outcome TEXT, read_id UUID)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  free_reads CONSTANT INTEGER := 3;
  monthly_cap CONSTANT INTEGER := 50;
BEGIN
  IF EXISTS (SELECT 1 FROM pdf_unlimited_companies u WHERE u.company_id = _company_id) THEN
    RETURN QUERY SELECT 'ok'::TEXT, NULL::UUID;
    RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('pdf_reads'));

  IF (SELECT count(*) FROM pdf_reads r WHERE r.company_id = _company_id) >= free_reads THEN
    RETURN QUERY SELECT 'company_limit'::TEXT, NULL::UUID;
  ELSIF (SELECT count(*) FROM pdf_reads r WHERE r.created_at >= date_trunc('month', now())) >= monthly_cap THEN
    RETURN QUERY SELECT 'monthly_cap'::TEXT, NULL::UUID;
  ELSE
    RETURN QUERY INSERT INTO pdf_reads (company_id) VALUES (_company_id) RETURNING 'ok'::TEXT, id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.start_pdf_read(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_pdf_read(UUID) TO service_role;
