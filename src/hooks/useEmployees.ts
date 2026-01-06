import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useCompany } from './useCompany';

export interface Employee {
  id: string;
  company_id: string;
  employee_id_number: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  ssn_last_four: string | null;
  department: string | null;
  job_title: string | null;
  pay_rate: number | null;
  pay_frequency: 'weekly' | 'bi-weekly' | 'semi-monthly' | 'monthly' | null;
  filing_status: 'single' | 'married_filing_jointly' | 'married_filing_separately' | 'head_of_household' | null;
  federal_allowances: number | null;
  state_allowances: number | null;
  is_active: boolean | null;
  hire_date: string | null;
}

export function useEmployees() {
  const { data: company } = useCompany();

  return useQuery({
    queryKey: ['employees', company?.id],
    queryFn: async (): Promise<Employee[]> => {
      if (!company) return [];

      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq('company_id', company.id)
        .order('last_name', { ascending: true });

      if (error) throw error;
      return data || [];
    },
    enabled: !!company,
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  const { data: company } = useCompany();

  return useMutation({
    mutationFn: async (employeeData: Omit<Employee, 'id' | 'company_id'>) => {
      if (!company) throw new Error('No company found');

      const { data, error } = await supabase
        .from('employees')
        .insert({
          ...employeeData,
          company_id: company.id,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}

export function useBulkCreateEmployees() {
  const queryClient = useQueryClient();
  const { data: company } = useCompany();

  return useMutation({
    mutationFn: async (employees: Omit<Employee, 'id' | 'company_id'>[]) => {
      if (!company) throw new Error('No company found');

      const employeesWithCompany = employees.map(emp => ({
        ...emp,
        company_id: company.id,
      }));

      const { data, error } = await supabase
        .from('employees')
        .upsert(employeesWithCompany, {
          onConflict: 'id',
        })
        .select();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<Employee> & { id: string }) => {
      const { error } = await supabase
        .from('employees')
        .update(data)
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('employees')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}

export function useBulkDeleteEmployees() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from('employees')
        .delete()
        .in('id', ids);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}