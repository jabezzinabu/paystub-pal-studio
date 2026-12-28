import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useGeneratePdf } from './useGeneratePdf';

/** Draws a stub's PDF fresh and downloads it. */
export function useDownloadPdf() {
  const generatePdf = useGeneratePdf();

  return useMutation({
    mutationFn: async (paystubId: string) => {
      await generatePdf.mutateAsync([paystubId]);

      // It comes through the backend, so browser extensions and popup blockers leave it alone
      const { data, error } = await supabase.functions.invoke('download-paystub-pdf', {
        body: { paystub_id: paystubId },
      });
      if (error) throw error;
      if (!data?.pdf_base64) throw new Error('No PDF came back. Please try again.');

      const bytes = Uint8Array.from(atob(data.pdf_base64), (letter) => letter.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = data.filename || `paystub-${paystubId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
  });
}
