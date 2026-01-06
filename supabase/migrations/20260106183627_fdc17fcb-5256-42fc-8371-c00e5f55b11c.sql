-- Create table to track imported YTD baselines
CREATE TABLE public.employee_ytd_imports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  import_date DATE NOT NULL DEFAULT CURRENT_DATE,
  source_document TEXT,
  ytd_gross_pay DECIMAL(12,2) DEFAULT 0,
  ytd_federal_tax DECIMAL(12,2) DEFAULT 0,
  ytd_state_tax DECIMAL(12,2) DEFAULT 0,
  ytd_local_tax DECIMAL(12,2) DEFAULT 0,
  ytd_social_security DECIMAL(12,2) DEFAULT 0,
  ytd_medicare DECIMAL(12,2) DEFAULT 0,
  ytd_other_deductions DECIMAL(12,2) DEFAULT 0,
  ytd_net_pay DECIMAL(12,2) DEFAULT 0,
  adjustments JSONB DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.employee_ytd_imports ENABLE ROW LEVEL SECURITY;

-- RLS policies using company_id
CREATE POLICY "Users can view YTD imports for their company"
ON public.employee_ytd_imports
FOR SELECT
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Users can create YTD imports for their company"
ON public.employee_ytd_imports
FOR INSERT
WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Users can update YTD imports for their company"
ON public.employee_ytd_imports
FOR UPDATE
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Users can delete YTD imports for their company"
ON public.employee_ytd_imports
FOR DELETE
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

-- Add trigger for updated_at
CREATE TRIGGER update_employee_ytd_imports_updated_at
BEFORE UPDATE ON public.employee_ytd_imports
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();