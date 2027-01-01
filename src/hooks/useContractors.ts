import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Lang, Method } from '@/lib/sayPayday';
import { useCompany } from './useCompany';

export interface Contractor {
  id: string;
  company_id: string;
  name: string;
  /** What their W-9 text is written in. */
  language: Lang;
  has_w9: boolean;
  is_active: boolean;
}

export interface ContractorPayment {
  id: string;
  company_id: string;
  contractor_id: string;
  /** The day the money was paid. It decides the tax year. */
  paid_on: string;
  amount: number;
  method: Method | null;
  job: string | null;
}

export type NewContractor = Pick<Contractor, 'id' | 'name' | 'language'>;
export type NewPayment = Omit<ContractorPayment, 'company_id'>;

export function useContractors() {
  const { data: company } = useCompany();
  return useQuery({
    queryKey: ['contractors', company?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('contractors').select('*').eq('company_id', company!.id).order('name');
      if (error) throw error;
      return data as Contractor[];
    },
    enabled: !!company,
  });
}

const PAGE = 1000;

export function useContractorPayments() {
  const { data: company } = useCompany();
  return useQuery({
    queryKey: ['contractor-payments', company?.id],
    queryFn: async () => {
      // The database answers with at most 1,000 rows at a time, and a yearly total can't miss any
      const rows: ContractorPayment[] = [];
      for (;;) {
        const { data, error } = await supabase
          .from('contractor_payments').select('*').eq('company_id', company!.id)
          .order('paid_on', { ascending: false }).order('id').range(rows.length, rows.length + PAGE - 1);
        if (error) throw error;
        rows.push(...(data as ContractorPayment[]));
        if (data.length < PAGE) return rows;
      }
    },
    enabled: !!company,
  });
}

const useRefresh = () => {
  const queryClient = useQueryClient();
  return () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['contractors'] }),
    queryClient.invalidateQueries({ queryKey: ['contractor-payments'] }),
  ]);
};

/** Saves new contractors, then the payments. The ids are made once on the page, so trying again never saves one twice. */
export function useSavePayments() {
  const { data: company } = useCompany();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ contractors, payments }: { contractors: NewContractor[]; payments: NewPayment[] }) => {
      if (!company) throw new Error('Your company did not load. Reload the page and try again.');
      const once = { onConflict: 'id', ignoreDuplicates: true };
      if (contractors.length > 0) {
        const { error } = await supabase.from('contractors').upsert(contractors.map((one) => ({ ...one, company_id: company.id })), once);
        if (error) throw error;
      }
      if (payments.length > 0) {
        const { error } = await supabase.from('contractor_payments').upsert(payments.map((one) => ({ ...one, company_id: company.id })), once);
        if (error) throw error;
      }
    },
    onSuccess: refresh,
  });
}

export function useUpdateContractor() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, ...change }: { id: string } & Partial<Pick<Contractor, 'name' | 'language' | 'has_w9' | 'is_active'>>) => {
      const { error } = await supabase.from('contractors').update(change).eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

/** Deletes one payment, or a contractor with all of theirs. */
export function useDeleteContractorRecord(table: 'contractors' | 'contractor_payments') {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}
