import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export function useDownloadZip() {
  return useMutation({
    mutationFn: async (paystubIds: string[]) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const { data, error } = await supabase.functions.invoke('generate-zip', {
        body: { paystub_ids: paystubIds },
      });

      if (error) throw error;
      return data as { success: boolean; download_url: string; files_count: number };
    },
  });
}
