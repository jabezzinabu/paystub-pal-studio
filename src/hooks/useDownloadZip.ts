import { useMutation } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { saveFile } from '@/lib/saveFile';

/** Makes a zip of the stubs and starts its download. */
export function useDownloadZip() {
  return useMutation({
    mutationFn: async (paystubIds: string[]) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');

      const { data, error } = await supabase.functions.invoke('generate-zip', {
        body: { paystub_ids: paystubIds },
      });

      if (error) throw error;
      if (!(data instanceof Blob) || data.size === 0) throw new Error('No file came back. Please try again.');
      saveFile(data, 'application/zip', `paystubs-${format(new Date(), 'yyyy-MM-dd')}.zip`);
    },
  });
}
