-- Drop the existing restrictive INSERT policy
DROP POLICY IF EXISTS "Any authenticated user can create a company" ON public.companies;

-- Create a PERMISSIVE INSERT policy for authenticated users
CREATE POLICY "Any authenticated user can create a company"
ON public.companies
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);