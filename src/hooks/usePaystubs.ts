import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useCompany } from './useCompany';
import { useAuth } from '@/lib/auth';
import type { YtdPoint } from '@/lib/payrollSheet';

export interface Paystub {
  id: string;
  company_id: string;
  employee_id: string;
  pay_period_start: string;
  pay_period_end: string;
  pay_date: string;
  regular_hours: number;
  regular_rate: number;
  regular_pay: number;
  overtime_hours: number;
  overtime_rate: number;
  overtime_pay: number;
  bonus: number;
  commission: number;
  other_earnings: number;
  gross_pay: number;
  federal_tax: number;
  state_tax: number;
  social_security: number;
  medicare: number;
  health_insurance: number;
  dental_insurance: number;
  vision_insurance: number;
  retirement_401k: number;
  other_deductions: number;
  total_deductions: number;
  net_pay: number;
  ytd_gross_pay: number;
  ytd_federal_tax: number;
  ytd_state_tax: number;
  ytd_social_security: number;
  ytd_medicare: number;
  ytd_net_pay: number;
  pdf_url: string | null;
  generated_by: string | null;
  created_at: string;
}

export interface PaystubWithEmployee extends Paystub {
  employees: {
    first_name: string;
    last_name: string;
    employee_id_number: string | null;
    department: string | null;
  };
}

export function usePaystubs(employeeId?: string) {
  const { data: company } = useCompany();

  return useQuery({
    queryKey: ['paystubs', company?.id, employeeId],
    queryFn: async (): Promise<PaystubWithEmployee[]> => {
      if (!company) return [];

      let query = supabase
        .from('paystubs')
        .select(`
          *,
          employees (
            first_name,
            last_name,
            employee_id_number,
            department
          )
        `)
        .eq('company_id', company.id)
        .order('pay_date', { ascending: false });

      if (employeeId) {
        query = query.eq('employee_id', employeeId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return (data || []) as PaystubWithEmployee[];
    },
    enabled: !!company,
  });
}

export function useCreatePaystubs() {
  const queryClient = useQueryClient();
  const { data: company } = useCompany();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (paystubs: Omit<Paystub, 'id' | 'company_id' | 'generated_by' | 'created_at'>[]) => {
      if (!company || !user) throw new Error('No company or user found');

      const paystubsWithMeta = paystubs.map(stub => ({
        ...stub,
        company_id: company.id,
        generated_by: user.id,
      }));

      const { data, error } = await supabase
        .from('paystubs')
        .insert(paystubsWithMeta)
        .select();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paystubs'] });
    },
  });
}

const PAGE = 1000;

// The database answers with at most 1,000 rows at a time
async function allPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: Error | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < PAGE) return rows;
  }
}

/** Year-to-date totals already on file for the years being paid, from stubs and imports, by employee. */
export async function fetchYtdHistory(
  companyId: string,
  payDates: string[]
): Promise<Map<string, YtdPoint[]>> {
  const history = new Map<string, YtdPoint[]>();
  const dates = [...payDates].sort();
  const start = `${dates[0].slice(0, 4)}-01-01`;
  const end = dates[dates.length - 1];
  const totals = 'ytd_gross_pay, ytd_federal_tax, ytd_state_tax, ytd_social_security, ytd_medicare, ytd_net_pay' as const;

  const [stubs, imports] = await Promise.all([
    allPages((from, to) =>
      supabase
        .from('paystubs')
        .select(`employee_id, date:pay_date, ${totals}`)
        .eq('company_id', companyId)
        .gte('pay_date', start)
        .lt('pay_date', end)
        .order('id')
        .range(from, to)
    ),
    allPages((from, to) =>
      supabase
        .from('employee_ytd_imports')
        .select(`employee_id, date:import_date, ${totals}`)
        .eq('company_id', companyId)
        .gte('import_date', start)
        .lt('import_date', end)
        .order('id')
        .range(from, to)
    ),
  ]);

  for (const { employee_id, ...point } of [...stubs, ...imports]) {
    history.set(employee_id, [...(history.get(employee_id) || []), point]);
  }
  return history;
}
