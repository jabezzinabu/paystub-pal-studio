import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
import { useCompany } from './useCompany';
import { calculatePayrollTaxes, type TaxCalculationResult } from '@/lib/taxCalculator';
import { requirePlan } from '@/lib/billing';
import { ytdBefore, type ExtractedEmployee } from './useImportPaystubs';
import { parsePayDate, type PayFrequency, type FilingStatus } from '@/lib/taxTables';

export interface PaystubGenerationData {
  employees: ExtractedEmployee[];
  payPeriodStart: string;
  payPeriodEnd: string;
  payDate: string;
  sourceDocument: string;
}

export interface GeneratedPaystub {
  id: string;
  employee_name: string;
  pdf_url?: string;
}

export interface GenerationResult {
  paystubs: GeneratedPaystub[];
  ytdRecordsCreated: number;
  employeesCreated: number;
  employeesUpdated: number;
  errors: string[];
}

export function useGenerateFromImport() {
  const queryClient = useQueryClient();
  const { data: company } = useCompany();

  return useMutation({
    mutationFn: async (data: PaystubGenerationData): Promise<GenerationResult> => {
      if (!company) throw new Error('No company found');
      await requirePlan([data.payDate]);

      const results: GenerationResult = {
        paystubs: [],
        ytdRecordsCreated: 0,
        employeesCreated: 0,
        employeesUpdated: 0,
        errors: [],
      };

      const createdPaystubIds: string[] = [];

      for (const emp of data.employees) {
        try {
          let employeeId = emp.matched_employee_id;
          let employeeState = emp.state || 'TX';
          let employeeFilingStatus: FilingStatus = (emp as any).filing_status || 'single';
          let employeePayFrequency: PayFrequency = emp.pay_frequency || 'bi-weekly';
          let federalAllowances = (emp as any).federal_allowances || 0;
          let stateAllowances = (emp as any).state_allowances || 0;

          // Fetch existing employee data if matched
          if (employeeId) {
            const { data: existingEmp } = await supabase
              .from('employees')
              .select('state, filing_status, pay_frequency, federal_allowances, state_allowances')
              .eq('id', employeeId)
              .single();
            
            if (existingEmp) {
              employeeState = existingEmp.state || employeeState;
              employeeFilingStatus = (existingEmp.filing_status as FilingStatus) || employeeFilingStatus;
              employeePayFrequency = (existingEmp.pay_frequency as PayFrequency) || employeePayFrequency;
              federalAllowances = existingEmp.federal_allowances || federalAllowances;
              stateAllowances = existingEmp.state_allowances || stateAllowances;
            }
          }

          // Create employee if new
          if (!employeeId) {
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
                filing_status: (emp as any).filing_status || 'single',
              })
              .select()
              .single();

            if (empError) throw empError;
            employeeId = newEmployee.id;
            results.employeesCreated++;
          } else {
            // Update existing employee with any new info
            const updateData: TablesUpdate<'employees'> = {};
            if (emp.employee_id_number) updateData.employee_id_number = emp.employee_id_number;
            if (emp.ssn_last_four) updateData.ssn_last_four = emp.ssn_last_four;
            if (emp.department) updateData.department = emp.department;
            if (emp.job_title) updateData.job_title = emp.job_title;

            if (Object.keys(updateData).length > 0) {
              await supabase.from('employees').update(updateData).eq('id', employeeId);
            }
            results.employeesUpdated++;
          }

          // Get current period values (use what the user set or calculated)
          const grossPay = emp.current_gross_pay || 0;
          const federalTax = emp.current_federal_tax || 0;
          const stateTax = emp.current_state_tax || 0;
          const socialSecurity = emp.current_social_security || 0;
          const medicare = emp.current_medicare || 0;
          // Stubs have no line of their own for local tax or state programs, so they go with the other deductions.
          const localTax = emp.current_local_tax || 0;
          const statePrograms = emp.current_state_programs || 0;
          const otherDeductions = (emp.current_other_deductions || 0) + localTax + statePrograms;
          const benefits = (emp.health_insurance || 0) + (emp.dental_insurance || 0) +
            (emp.vision_insurance || 0) + (emp.retirement_401k || 0);

          // Calculate total deductions and net pay
          const totalDeductions = federalTax + stateTax + socialSecurity + medicare + benefits + otherDeductions;
          const netPay = grossPay - totalDeductions;

          // Calculate YTD values (previous + current)
          const previousYtd = ytdBefore(emp, data.payDate);

          const newYtdGross = previousYtd.ytd_gross_pay + grossPay;
          const newYtdFederal = previousYtd.ytd_federal_tax + federalTax;
          const newYtdState = previousYtd.ytd_state_tax + stateTax;
          const newYtdSS = previousYtd.ytd_social_security + socialSecurity;
          const newYtdMedicare = previousYtd.ytd_medicare + medicare;
          const newYtdNet = previousYtd.ytd_net_pay + netPay;

          // Parse hours and rates from extracted data if available
          const regularHours = (emp as any).regular_hours || 0;
          const regularRate = emp.pay_rate || 0;
          const regularPay = regularHours > 0 ? regularHours * regularRate : grossPay;
          const overtimeHours = (emp as any).overtime_hours || 0;
          const overtimeRate = regularRate * 1.5;
          const overtimePay = overtimeHours * overtimeRate;

          // Create paystub record
          const { data: paystub, error: paystubError } = await supabase
            .from('paystubs')
            .insert({
              company_id: company.id,
              employee_id: employeeId,
              pay_period_start: data.payPeriodStart,
              pay_period_end: data.payPeriodEnd,
              pay_date: data.payDate,
              regular_hours: regularHours,
              regular_rate: regularRate,
              regular_pay: regularPay,
              overtime_hours: overtimeHours,
              overtime_rate: overtimeRate,
              overtime_pay: overtimePay,
              bonus: (emp as any).bonus || 0,
              commission: (emp as any).commission || 0,
              other_earnings: (emp as any).other_earnings || 0,
              gross_pay: grossPay,
              federal_tax: federalTax,
              state_tax: stateTax,
              social_security: socialSecurity,
              medicare: medicare,
              health_insurance: (emp as any).health_insurance || 0,
              dental_insurance: (emp as any).dental_insurance || 0,
              vision_insurance: (emp as any).vision_insurance || 0,
              retirement_401k: (emp as any).retirement_401k || 0,
              other_deductions: otherDeductions,
              total_deductions: totalDeductions,
              net_pay: netPay,
              ytd_gross_pay: newYtdGross,
              ytd_federal_tax: newYtdFederal,
              ytd_state_tax: newYtdState,
              ytd_social_security: newYtdSS,
              ytd_medicare: newYtdMedicare,
              ytd_net_pay: newYtdNet,
            })
            .select()
            .single();

          if (paystubError) throw paystubError;

          createdPaystubIds.push(paystub.id);
          results.paystubs.push({
            id: paystub.id,
            employee_name: `${emp.first_name} ${emp.last_name}`,
          });

          // Create YTD import record for tracking
          const { error: ytdError } = await supabase
            .from('employee_ytd_imports')
            .insert({
              company_id: company.id,
              employee_id: employeeId,
              import_date: data.payDate,
              source_document: data.sourceDocument,
              ytd_gross_pay: newYtdGross,
              ytd_federal_tax: newYtdFederal,
              ytd_state_tax: newYtdState,
              ytd_local_tax: previousYtd.ytd_local_tax + localTax,
              ytd_social_security: newYtdSS,
              ytd_medicare: newYtdMedicare,
              ytd_other_deductions: previousYtd.ytd_other_deductions + (emp.current_other_deductions || 0) + statePrograms + benefits,
              ytd_net_pay: newYtdNet,
              notes: `Generated from payroll import: ${data.sourceDocument}`,
            });

          if (ytdError) {
            console.error('YTD import error:', ytdError);
          } else {
            results.ytdRecordsCreated++;
          }

        } catch (error) {
          const name = `${emp.first_name} ${emp.last_name}`;
          results.errors.push(`${name}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Generate PDFs for all created paystubs
      if (createdPaystubIds.length > 0) {
        try {
          const { data: pdfResults, error: pdfError } = await supabase.functions.invoke('generate-pdf', {
            body: { paystub_ids: createdPaystubIds },
          });

          if (!pdfError && pdfResults?.results) {
            for (const pdfResult of pdfResults.results) {
              const paystub = results.paystubs.find(p => p.id === pdfResult.id);
              if (paystub) {
                paystub.pdf_url = pdfResult.pdf_url;
              }
            }
          }
        } catch (pdfError) {
          console.error('PDF generation error:', pdfError);
          results.errors.push('PDF generation failed - paystubs created but PDFs not generated');
        }
      }

      return results;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paystubs'] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      queryClient.invalidateQueries({ queryKey: ['ytd-imports'] });
      queryClient.invalidateQueries({ queryKey: ['employees-ytd-summary'] });
    },
  });
}

// Helper function to calculate taxes for an employee
export function calculateTaxesForEmployee(
  emp: ExtractedEmployee,
  payDate: string,
  employeeData?: {
    state?: string;
    filing_status?: FilingStatus;
    pay_frequency?: PayFrequency;
    federal_allowances?: number;
    state_allowances?: number;
  }
): TaxCalculationResult {
  const grossPay = emp.current_gross_pay || 0;
  const ytdGross = ytdBefore(emp, payDate).ytd_gross_pay;
  
  return calculatePayrollTaxes({
    grossPay,
    payFrequency: employeeData?.pay_frequency || emp.pay_frequency || 'bi-weekly',
    filingStatus: employeeData?.filing_status || 'single',
    state: employeeData?.state || emp.state || 'TX',
    federalAllowances: employeeData?.federal_allowances || 0,
    stateAllowances: employeeData?.state_allowances || 0,
    ytdGrossPay: ytdGross,
    payDate: parsePayDate(payDate),
  });
}
