-- Create enum types
CREATE TYPE public.app_role AS ENUM ('admin', 'member');
CREATE TYPE public.pay_frequency AS ENUM ('weekly', 'bi-weekly', 'semi-monthly', 'monthly');
CREATE TYPE public.filing_status AS ENUM ('single', 'married_filing_jointly', 'married_filing_separately', 'head_of_household');

-- Companies table (multi-tenant)
CREATE TABLE public.companies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  zip_code TEXT,
  ein TEXT,
  logo_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- User profiles
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- User roles (separate table for security)
CREATE TABLE public.user_roles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'member',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, company_id)
);

-- Employees table
CREATE TABLE public.employees (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  employee_id_number TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  zip_code TEXT,
  ssn_last_four TEXT,
  department TEXT,
  job_title TEXT,
  pay_rate DECIMAL(10, 2),
  pay_frequency pay_frequency DEFAULT 'bi-weekly',
  filing_status filing_status DEFAULT 'single',
  federal_allowances INTEGER DEFAULT 0,
  state_allowances INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  hire_date DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Paystubs table
CREATE TABLE public.paystubs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE NOT NULL,
  pay_period_start DATE NOT NULL,
  pay_period_end DATE NOT NULL,
  pay_date DATE NOT NULL,
  
  -- Earnings
  regular_hours DECIMAL(10, 2) DEFAULT 0,
  regular_rate DECIMAL(10, 2) DEFAULT 0,
  regular_pay DECIMAL(10, 2) DEFAULT 0,
  overtime_hours DECIMAL(10, 2) DEFAULT 0,
  overtime_rate DECIMAL(10, 2) DEFAULT 0,
  overtime_pay DECIMAL(10, 2) DEFAULT 0,
  bonus DECIMAL(10, 2) DEFAULT 0,
  commission DECIMAL(10, 2) DEFAULT 0,
  other_earnings DECIMAL(10, 2) DEFAULT 0,
  gross_pay DECIMAL(10, 2) NOT NULL,
  
  -- Taxes
  federal_tax DECIMAL(10, 2) DEFAULT 0,
  state_tax DECIMAL(10, 2) DEFAULT 0,
  social_security DECIMAL(10, 2) DEFAULT 0,
  medicare DECIMAL(10, 2) DEFAULT 0,
  
  -- Deductions
  health_insurance DECIMAL(10, 2) DEFAULT 0,
  dental_insurance DECIMAL(10, 2) DEFAULT 0,
  vision_insurance DECIMAL(10, 2) DEFAULT 0,
  retirement_401k DECIMAL(10, 2) DEFAULT 0,
  other_deductions DECIMAL(10, 2) DEFAULT 0,
  
  -- Totals
  total_deductions DECIMAL(10, 2) NOT NULL,
  net_pay DECIMAL(10, 2) NOT NULL,
  
  -- YTD
  ytd_gross_pay DECIMAL(10, 2) DEFAULT 0,
  ytd_federal_tax DECIMAL(10, 2) DEFAULT 0,
  ytd_state_tax DECIMAL(10, 2) DEFAULT 0,
  ytd_social_security DECIMAL(10, 2) DEFAULT 0,
  ytd_medicare DECIMAL(10, 2) DEFAULT 0,
  ytd_net_pay DECIMAL(10, 2) DEFAULT 0,
  
  -- Metadata
  pdf_url TEXT,
  generated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Batch uploads tracking
CREATE TABLE public.paystub_batches (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  file_name TEXT,
  total_records INTEGER DEFAULT 0,
  successful_records INTEGER DEFAULT 0,
  failed_records INTEGER DEFAULT 0,
  status TEXT DEFAULT 'processing',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Enable RLS on all tables
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paystubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paystub_batches ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _company_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND company_id = _company_id
      AND role = _role
  )
$$;

-- Function to get user's company_id
CREATE OR REPLACE FUNCTION public.get_user_company_id(_user_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT company_id FROM public.profiles WHERE user_id = _user_id LIMIT 1
$$;

-- Profiles policies
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Companies policies
CREATE POLICY "Users can view their company"
ON public.companies FOR SELECT
USING (id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Admins can update their company"
ON public.companies FOR UPDATE
USING (public.has_role(auth.uid(), id, 'admin'));

CREATE POLICY "Any authenticated user can create a company"
ON public.companies FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- User roles policies
CREATE POLICY "Users can view roles in their company"
ON public.user_roles FOR SELECT
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Admins can manage roles"
ON public.user_roles FOR ALL
USING (public.has_role(auth.uid(), company_id, 'admin'));

-- Employees policies
CREATE POLICY "Users can view employees in their company"
ON public.employees FOR SELECT
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Users can manage employees in their company"
ON public.employees FOR ALL
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

-- Paystubs policies
CREATE POLICY "Users can view paystubs in their company"
ON public.paystubs FOR SELECT
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Users can manage paystubs in their company"
ON public.paystubs FOR ALL
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

-- Paystub batches policies
CREATE POLICY "Users can view batches in their company"
ON public.paystub_batches FOR SELECT
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

CREATE POLICY "Users can manage batches in their company"
ON public.paystub_batches FOR ALL
USING (company_id IN (SELECT company_id FROM public.profiles WHERE user_id = auth.uid()));

-- Update timestamp trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Apply triggers
CREATE TRIGGER update_companies_updated_at
  BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger to create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email, full_name)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data ->> 'full_name');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create storage bucket for company logos and paystub PDFs
INSERT INTO storage.buckets (id, name, public) VALUES ('company-assets', 'company-assets', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('paystubs', 'paystubs', false);

-- Storage policies for company-assets
CREATE POLICY "Company members can upload logos"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'company-assets' AND
  auth.uid() IS NOT NULL
);

CREATE POLICY "Anyone can view company assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'company-assets');

-- Storage policies for paystubs bucket
CREATE POLICY "Company members can upload paystubs"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'paystubs' AND
  auth.uid() IS NOT NULL
);

CREATE POLICY "Company members can view their paystubs"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'paystubs' AND
  auth.uid() IS NOT NULL
);