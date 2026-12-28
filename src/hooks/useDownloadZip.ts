import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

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
      const zip = data as { success: boolean; download_url: string; files_count: number };
      if (!zip.download_url) throw new Error('No file came back. Please try again.');
      // Phones block a new tab this long after the tap, so the download starts in this one
      window.location.assign(zip.download_url);
      return zip;
    },
  });
}
