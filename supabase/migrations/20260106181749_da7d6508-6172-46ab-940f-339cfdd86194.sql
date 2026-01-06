-- Allow bootstrapping the first admin role for a user's own company
-- This enables the onboarding flow: create company -> set profile.company_id -> insert admin role

DROP POLICY IF EXISTS "Users can self-assign initial admin role" ON public.user_roles;

CREATE POLICY "Users can self-assign initial admin role"
ON public.user_roles
AS PERMISSIVE
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND role = 'admin'::app_role
  AND company_id IN (
    SELECT p.company_id
    FROM public.profiles p
    WHERE p.user_id = auth.uid()
  )
);
