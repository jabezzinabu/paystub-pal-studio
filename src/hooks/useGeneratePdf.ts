import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export function useGeneratePdf() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (paystubIds: string[]) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const { data, error } = await supabase.functions.invoke('generate-pdf', {
        body: { paystub_ids: paystubIds },
      });

      if (error) throw error;
      return data as { success: boolean; results: { id: string; pdf_url: string }[] };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paystubs'] });
    },
  });
}
