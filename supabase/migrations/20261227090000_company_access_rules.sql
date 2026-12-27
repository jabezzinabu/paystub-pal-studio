-- Keeps every signed-in person inside their own company.

-- 1. Profiles: people edit their own name and email. Only the setup function links a company.
REVOKE UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name, email) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id AND company_id IS NULL);

-- 2. Companies and first admins are made by the setup function, which checks the setup key.
DROP POLICY IF EXISTS "Any authenticated user can create a company" ON public.companies;
DROP POLICY IF EXISTS "Users can self-assign initial admin role" ON public.user_roles;

-- 3. Stub files sit in a folder named after the company. The functions write them, not the browser.
DROP POLICY IF EXISTS "Company members can upload paystubs" ON storage.objects;
DROP POLICY IF EXISTS "Company members can view their paystubs" ON storage.objects;
CREATE POLICY "Company members can view their paystubs"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'paystubs'
  AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
);

-- 4. Logos: only a company's admins, only in its folder. Replacing one needs an update rule too.
DROP POLICY IF EXISTS "Company members can upload logos" ON storage.objects;
CREATE POLICY "Company admins can upload logos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'company-assets'
  AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
  AND public.has_role(auth.uid(), public.get_user_company_id(auth.uid()), 'admin')
);
CREATE POLICY "Company admins can replace logos"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'company-assets'
  AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
  AND public.has_role(auth.uid(), public.get_user_company_id(auth.uid()), 'admin')
)
WITH CHECK (
  bucket_id = 'company-assets'
  AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
  AND public.has_role(auth.uid(), public.get_user_company_id(auth.uid()), 'admin')
);

-- 5. A stub or year-to-date record can only be for an employee of the same company.
CREATE OR REPLACE FUNCTION public.check_employee_company()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.employee_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.employees
    WHERE id = NEW.employee_id AND company_id = NEW.company_id
  ) THEN
    RAISE EXCEPTION 'This employee is not in your company';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_paystub_employee ON public.paystubs;
CREATE TRIGGER check_paystub_employee
  BEFORE INSERT OR UPDATE OF employee_id, company_id ON public.paystubs
  FOR EACH ROW EXECUTE FUNCTION public.check_employee_company();

DROP TRIGGER IF EXISTS check_ytd_import_employee ON public.employee_ytd_imports;
CREATE TRIGGER check_ytd_import_employee
  BEFORE INSERT OR UPDATE OF employee_id, company_id ON public.employee_ytd_imports
  FOR EACH ROW EXECUTE FUNCTION public.check_employee_company();
