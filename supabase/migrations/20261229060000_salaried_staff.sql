-- Someone with a yearly salary is paid their share of it each payday. Everyone else goes by pay_rate and hours.
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS annual_salary NUMERIC(12, 2) CHECK (annual_salary > 0);
