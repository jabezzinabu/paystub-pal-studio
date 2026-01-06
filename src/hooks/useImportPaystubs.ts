import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useCompany } from './useCompany';

export interface ExtractedEmployee {
  first_name: string;
  last_name: string;
  employee_id_number: string | null;
  ssn_last_four: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  department: string | null;
  job_title: string | null;
  pay_rate: number | null;
  pay_frequency: 'weekly' | 'bi-weekly' | 'semi-monthly' | 'monthly' | null;
  ytd_gross_pay: number;
  ytd_federal_tax: number;
  ytd_state_tax: number;
  ytd_local_tax: number;
  ytd_social_security: number;
  ytd_medicare: number;
  ytd_other_deductions: number;
  ytd_net_pay: number;
  confidence: number;
  // UI state
  matched_employee_id?: string;
  adjustments?: {
    field: string;
    amount: number;
    note: string;
  }[];
}

export interface ParsedPdfResult {
  employees: ExtractedEmployee[];
  source_info: {
    payroll_provider: string;
    pay_period_end: string | null;
    total_pages_processed: number;
  };
}

export function useParsePdf() {
  const [isProcessing, setIsProcessing] = useState(false);

  const parsePdf = async (file: File): Promise<ParsedPdfResult> => {
    setIsProcessing(true);
    try {
      // Convert file to base64
      const buffer = await file.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );

      const { data, error } = await supabase.functions.invoke('parse-paystub-pdf', {
        body: { pdfBase64: base64, fileName: file.name },
      });

      if (error) throw error;
      if (data.error) throw new Error(data.error);

      return data as ParsedPdfResult;
    } finally {
      setIsProcessing(false);
    }
  };

  return { parsePdf, isProcessing };
}

export function useYtdImports(employeeId?: string) {
  const { data: company } = useCompany();

  return useQuery({
    queryKey: ['ytd-imports', company?.id, employeeId],
    queryFn: async () => {
      if (!company) return [];

      let query = supabase
        .from('employee_ytd_imports')
        .select('*')
        .eq('company_id', company.id)
        .order('import_date', { ascending: false });

      if (employeeId) {
        query = query.eq('employee_id', employeeId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
    enabled: !!company,
  });
}

export function useCreateYtdImport() {
  const queryClient = useQueryClient();
  const { data: company } = useCompany();

  return useMutation({
    mutationFn: async (importData: {
      employee_id: string;
      import_date: string;
      source_document?: string;
      ytd_gross_pay: number;
      ytd_federal_tax: number;
      ytd_state_tax: number;
      ytd_local_tax: number;
      ytd_social_security: number;
      ytd_medicare: number;
      ytd_other_deductions: number;
      ytd_net_pay: number;
      adjustments?: { field: string; amount: number; note: string }[];
      notes?: string;
    }) => {
      if (!company) throw new Error('No company found');

      const { data, error } = await supabase
        .from('employee_ytd_imports')
        .insert({
          ...importData,
          company_id: company.id,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ytd-imports'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['employees-ytd-summary'] });
    },
  });
}

export function useUpdateYtdImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updateData }: {
      id: string;
      import_date?: string;
      ytd_gross_pay?: number;
      ytd_federal_tax?: number;
      ytd_state_tax?: number;
      ytd_local_tax?: number;
      ytd_social_security?: number;
      ytd_medicare?: number;
      ytd_other_deductions?: number;
      ytd_net_pay?: number;
      notes?: string;
    }) => {
      const { data, error } = await supabase
        .from('employee_ytd_imports')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ytd-imports'] });
      queryClient.invalidateQueries({ queryKey: ['employees-ytd-summary'] });
    },
  });
}

export function useBulkImport() {
  const queryClient = useQueryClient();
  const { data: company } = useCompany();

  return useMutation({
    mutationFn: async (data: {
      employees: ExtractedEmployee[];
      importDate: string;
      sourceDocument: string;
    }) => {
      if (!company) throw new Error('No company found');

      const results = {
        created: 0,
        updated: 0,
        ytdImported: 0,
        errors: [] as string[],
      };

      for (const emp of data.employees) {
        try {
          let employeeId = emp.matched_employee_id;

          if (!employeeId) {
            // Create new employee
            const { data: newEmployee, error: empError } = await supabase
              .from('employees')
              .insert({
                company_id: company.id,
                first_name: emp.first_name,
                last_name: emp.last_name,
                employee_id_number: emp.employee_id_number,
                ssn_last_four: emp.ssn_last_four,
                address_line1: emp.address_line1,
                address_line2: emp.address_line2,
                city: emp.city,
                state: emp.state,
                zip_code: emp.zip_code,
                department: emp.department,
                job_title: emp.job_title,
                pay_rate: emp.pay_rate,
                pay_frequency: emp.pay_frequency,
              })
              .select()
              .single();

            if (empError) throw empError;
            employeeId = newEmployee.id;
            results.created++;
          } else {
            // Update existing employee with new data (only non-null fields)
            const updateData: Record<string, unknown> = {};
            if (emp.employee_id_number) updateData.employee_id_number = emp.employee_id_number;
            if (emp.ssn_last_four) updateData.ssn_last_four = emp.ssn_last_four;
            if (emp.address_line1) updateData.address_line1 = emp.address_line1;
            if (emp.address_line2) updateData.address_line2 = emp.address_line2;
            if (emp.city) updateData.city = emp.city;
            if (emp.state) updateData.state = emp.state;
            if (emp.zip_code) updateData.zip_code = emp.zip_code;
            if (emp.department) updateData.department = emp.department;
            if (emp.job_title) updateData.job_title = emp.job_title;
            if (emp.pay_rate) updateData.pay_rate = emp.pay_rate;
            if (emp.pay_frequency) updateData.pay_frequency = emp.pay_frequency;

            if (Object.keys(updateData).length > 0) {
              const { error: updateError } = await supabase
                .from('employees')
                .update(updateData)
                .eq('id', employeeId);

              if (updateError) throw updateError;
            }
            results.updated++;
          }

          // Calculate adjusted YTD values - ensure all values are numbers, default to 0
          let ytdGrossPay = Number(emp.ytd_gross_pay) || 0;
          let ytdFederalTax = Number(emp.ytd_federal_tax) || 0;
          let ytdStateTax = Number(emp.ytd_state_tax) || 0;
          let ytdLocalTax = Number(emp.ytd_local_tax) || 0;
          let ytdSocialSecurity = Number(emp.ytd_social_security) || 0;
          let ytdMedicare = Number(emp.ytd_medicare) || 0;
          let ytdOtherDeductions = Number(emp.ytd_other_deductions) || 0;
          let ytdNetPay = Number(emp.ytd_net_pay) || 0;

          if (emp.adjustments) {
            for (const adj of emp.adjustments) {
              const amount = Number(adj.amount) || 0;
              switch (adj.field) {
                case 'ytd_gross_pay': ytdGrossPay += amount; break;
                case 'ytd_federal_tax': ytdFederalTax += amount; break;
                case 'ytd_state_tax': ytdStateTax += amount; break;
                case 'ytd_local_tax': ytdLocalTax += amount; break;
                case 'ytd_social_security': ytdSocialSecurity += amount; break;
                case 'ytd_medicare': ytdMedicare += amount; break;
                case 'ytd_other_deductions': ytdOtherDeductions += amount; break;
                case 'ytd_net_pay': ytdNetPay += amount; break;
              }
            }
          }

          // Create YTD import record
          const { error: ytdError } = await supabase
            .from('employee_ytd_imports')
            .insert({
              company_id: company.id,
              employee_id: employeeId,
              import_date: data.importDate,
              source_document: data.sourceDocument,
              ytd_gross_pay: ytdGrossPay,
              ytd_federal_tax: ytdFederalTax,
              ytd_state_tax: ytdStateTax,
              ytd_local_tax: ytdLocalTax,
              ytd_social_security: ytdSocialSecurity,
              ytd_medicare: ytdMedicare,
              ytd_other_deductions: ytdOtherDeductions,
              ytd_net_pay: ytdNetPay,
              adjustments: emp.adjustments || [],
            });

          if (ytdError) throw ytdError;
          results.ytdImported++;

        } catch (error) {
          const name = `${emp.first_name} ${emp.last_name}`;
          results.errors.push(`${name}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      return results;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['ytd-imports'] });
    },
  });
}
