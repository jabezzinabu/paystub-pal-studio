import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import JSZip from "https://esm.sh/jszip@3.10.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'No authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify the user
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { paystub_ids } = await req.json();
    
    if (!paystub_ids || !Array.isArray(paystub_ids) || paystub_ids.length === 0) {
      return new Response(JSON.stringify({ error: 'paystub_ids array is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`Creating ZIP for ${paystub_ids.length} paystubs`);

    // Get user's company
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('user_id', user.id)
      .single();

    if (!profile?.company_id) {
      return new Response(JSON.stringify({ error: 'User has no company' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch paystubs with employee data
    const { data: paystubsData, error: paystubsError } = await supabase
      .from('paystubs')
      .select(`
        id,
        pdf_url,
        pay_date,
        employees (
          first_name,
          last_name
        )
      `)
      .in('id', paystub_ids)
      .eq('company_id', profile.company_id);

    if (paystubsError) {
      console.error('Error fetching paystubs:', paystubsError.code);
      return new Response(JSON.stringify({ error: 'Failed to fetch paystubs' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let paystubs = paystubsData || [];

    // Check which paystubs need PDFs generated
    const missingPdfs = paystubs.filter((p: any) => !p.pdf_url);
    if (missingPdfs.length > 0) {
      console.log(`${missingPdfs.length} paystubs missing PDFs, generating...`);
      
      // Call generate-pdf for missing ones
      const generateResponse = await supabase.functions.invoke('generate-pdf', {
        body: { paystub_ids: missingPdfs.map((p: any) => p.id) },
        headers: { Authorization: authHeader },
      });

      if (generateResponse.error) {
        console.error('Error generating missing PDFs');
      }

      // Refetch to get updated pdf_urls
      const { data: updatedPaystubs } = await supabase
        .from('paystubs')
        .select(`
          id,
          pdf_url,
          pay_date,
          employees (
            first_name,
            last_name
          )
        `)
        .in('id', paystub_ids)
        .eq('company_id', profile.company_id);

      if (updatedPaystubs) {
        paystubs = updatedPaystubs;
      }
    }

    // Create ZIP
    const zip = new JSZip();
    let filesAdded = 0;

    for (const paystub of paystubs) {
      const p = paystub as any;
      if (!p.pdf_url) {
        console.log(`Skipping paystub ${p.id} - no PDF`);
        continue;
      }

      // pdf_url can be edited by the company, so never follow it into another company's folder.
      if (!p.pdf_url.startsWith(`${profile.company_id}/`) || p.pdf_url.includes('..')) {
        console.error(`Skipping paystub ${p.id} - file is outside the company folder`);
        continue;
      }

      try {
        // Download the file from storage
        const { data: fileData, error: downloadError } = await supabase.storage
          .from('paystubs')
          .download(p.pdf_url);

        if (downloadError || !fileData) {
          console.error(`Error downloading PDF for paystub ${p.id}`);
          continue;
        }

        // Add to ZIP with readable filename
        const employee = p.employees as { first_name: string; last_name: string };
        const baseName = `${employee.last_name}_${employee.first_name}_${p.pay_date}`.replace(/[\\/]/g, '-');
        // Two people can share a name and a pay date.
        const fileName = zip.file(`${baseName}.pdf`) ? `${baseName}_${p.id.slice(0, 8)}.pdf` : `${baseName}.pdf`;
        const content = await fileData.arrayBuffer();
        zip.file(fileName, content);
        filesAdded++;
      } catch {
        console.error(`Error processing paystub ${p.id}`);
      }
    }

    if (filesAdded === 0) {
      return new Response(JSON.stringify({ error: 'No files could be added to ZIP' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Generate ZIP file
    const zipContent = await zip.generateAsync({ type: 'uint8array' });
    
    // Upload ZIP to storage
    const zipFileName = `${profile.company_id}/paystubs_${new Date().toISOString().split('T')[0]}_${crypto.randomUUID().slice(0, 8)}.zip`;
    
    const { error: uploadError } = await supabase.storage
      .from('paystubs')
      .upload(zipFileName, zipContent, {
        contentType: 'application/zip',
        upsert: true,
      });

    if (uploadError) {
      console.error('Error uploading ZIP');
      return new Response(JSON.stringify({ error: 'Failed to upload ZIP file' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get signed URL for download
    const { data: signedUrlData } = await supabase.storage
      .from('paystubs')
      .createSignedUrl(zipFileName, 60 * 60); // 1 hour

    console.log(`ZIP created with ${filesAdded} files`);

    return new Response(JSON.stringify({ 
      success: true, 
      download_url: signedUrlData?.signedUrl,
      files_count: filesAdded 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error: unknown) {
    console.error('Error in generate-zip:', error instanceof Error ? error.name : 'unknown');
    return new Response(JSON.stringify({ error: 'Failed to create ZIP' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
