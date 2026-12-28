import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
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
  filing_status?: 'single' | 'married_filing_jointly' | 'married_filing_separately' | 'head_of_household';
  federal_allowances?: number;
  state_allowances?: number;
  // Hours and rates for paystub generation
  regular_hours?: number;
  overtime_hours?: number;
  // Additional earnings
  bonus?: number;
  commission?: number;
  other_earnings?: number;
  // Benefit deductions
  health_insurance?: number;
  dental_insurance?: number;
  vision_insurance?: number;
  retirement_401k?: number;
  // Current period values
  current_gross_pay: number;
  current_federal_tax: number;
  current_state_tax: number;
  current_local_tax: number;
  /** State disability, paid leave and similar programs. Only set by the tax calculator or by hand. */
  current_state_programs?: number;
  current_social_security: number;
  current_medicare: number;
  current_other_deductions: number;
  current_net_pay: number;
  // Flag for using calculated taxes
  use_calculated_taxes?: boolean;
  /** What the calculator wants checked, and whether it left the state tax to be typed in. */
  tax_notes?: string[];
  state_tax_by_hand?: boolean;
  // YTD values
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
  existing_ytd?: YtdTotals & { import_date: string };
  adjustments?: {
    field: string;
    amount: number;
    note: string;
  }[];
}

export interface YtdTotals {
  ytd_gross_pay: number;
  ytd_federal_tax: number;
  ytd_state_tax: number;
  ytd_local_tax: number;
  ytd_social_security: number;
  ytd_medicare: number;
  ytd_other_deductions: number;
  ytd_net_pay: number;
}

const NO_YTD: YtdTotals = {
  ytd_gross_pay: 0,
  ytd_federal_tax: 0,
  ytd_state_tax: 0,
  ytd_local_tax: 0,
  ytd_social_security: 0,
  ytd_medicare: 0,
  ytd_other_deductions: 0,
  ytd_net_pay: 0,
};

/** The totals before this check. Year to date starts again at zero with the first pay date of a year. */
export function ytdBefore(emp: Pick<ExtractedEmployee, 'existing_ytd'>, payDate: string): YtdTotals {
  const { existing_ytd: ytd } = emp;
  return ytd && ytd.import_date.slice(0, 4) === payDate.slice(0, 4) ? ytd : NO_YTD;
}

export interface ParsedPdfResult {
  employees: ExtractedEmployee[];
  source_info: {
    payroll_provider: string;
    pay_period_start: string | null;
    pay_period_end: string | null;
    total_pages_processed: number;
    document_type: string;
    has_ytd_data: boolean;
    has_current_period_data: boolean;
  };
}

export type ImportMode = 'ytd' | 'period' | 'generate';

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

      // Use fetch directly with longer timeout for large PDFs
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Please sign in again');
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 180000); // 3 minute timeout
      
      try {
        const response = await fetch(`${supabaseUrl}/functions/v1/parse-paystub-pdf`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseKey,
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({ pdfBase64: base64, fileName: file.name }),
          signal: controller.signal,
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error || `The document could not be read (${response.status})`);
        }
        
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        
        return data as ParsedPdfResult;
      } catch (fetchError) {
        clearTimeout(timeoutId);
        if (fetchError instanceof Error && fetchError.name === 'AbortError') {
          throw new Error('PDF processing timed out. Try a smaller file or fewer pages.');
        }
        throw fetchError;
      }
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

export function useDeleteYtdImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('employee_ytd_imports')
        .delete()
        .eq('id', id);

      if (error) throw error;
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
      importMode: ImportMode;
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
            const updateData: TablesUpdate<'employees'> = {};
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

          // Calculate final YTD values based on import mode
          let ytdGrossPay: number;
          let ytdFederalTax: number;
          let ytdStateTax: number;
          let ytdLocalTax: number;
          let ytdSocialSecurity: number;
          let ytdMedicare: number;
          let ytdOtherDeductions: number;
          let ytdNetPay: number;

          if (data.importMode === 'period') {
            // Period mode: Add current period values to existing YTD
            const existingYtd = ytdBefore(emp, data.importDate);

            ytdGrossPay = existingYtd.ytd_gross_pay + (Number(emp.current_gross_pay) || 0);
            ytdFederalTax = existingYtd.ytd_federal_tax + (Number(emp.current_federal_tax) || 0);
            ytdStateTax = existingYtd.ytd_state_tax + (Number(emp.current_state_tax) || 0);
            ytdLocalTax = existingYtd.ytd_local_tax + (Number(emp.current_local_tax) || 0);
            ytdSocialSecurity = existingYtd.ytd_social_security + (Number(emp.current_social_security) || 0);
            ytdMedicare = existingYtd.ytd_medicare + (Number(emp.current_medicare) || 0);
            ytdOtherDeductions = existingYtd.ytd_other_deductions + (Number(emp.current_other_deductions) || 0);
            ytdNetPay = existingYtd.ytd_net_pay + (Number(emp.current_net_pay) || 0);
          } else {
            // YTD mode: Use the YTD values directly from the PDF
            ytdGrossPay = Number(emp.ytd_gross_pay) || 0;
            ytdFederalTax = Number(emp.ytd_federal_tax) || 0;
            ytdStateTax = Number(emp.ytd_state_tax) || 0;
            ytdLocalTax = Number(emp.ytd_local_tax) || 0;
            ytdSocialSecurity = Number(emp.ytd_social_security) || 0;
            ytdMedicare = Number(emp.ytd_medicare) || 0;
            ytdOtherDeductions = Number(emp.ytd_other_deductions) || 0;
            ytdNetPay = Number(emp.ytd_net_pay) || 0;
          }

          // Apply adjustments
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
              notes: data.importMode === 'period' ? 'Calculated by adding current period to previous YTD' : undefined,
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
      queryClient.invalidateQueries({ queryKey: ['employees-ytd-summary'] });
    },
  });
}
