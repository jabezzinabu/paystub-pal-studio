import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { addUpYear, generatePdfBytes, type PaystubData } from "./stubPdf.ts";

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

    console.log(`Generating PDFs for ${paystub_ids.length} paystubs`);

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

    // Fetch company data
    const { data: company, error: companyError } = await supabase
      .from('companies')
      .select('*')
      .eq('id', profile.company_id)
      .single();

    if (companyError || !company) {
      return new Response(JSON.stringify({ error: 'Company not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch paystubs with employee data
    const { data: paystubs, error: paystubsError } = await supabase
      .from('paystubs')
      .select(`
        *,
        employees (
          company_id,
          first_name,
          last_name,
          employee_id_number,
          department,
          ssn_last_four,
          address_line1,
          city,
          state,
          zip_code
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

    const results: { id: string; pdf_url: string }[] = [];

    for (const paystub of paystubs) {
      if (paystub.employees?.company_id !== profile.company_id) {
        console.error(`Skipping paystub ${paystub.id} - employee is not in this company`);
        continue;
      }

      // Every stub of this person's year so far, this one included
      const { data: soFar } = await supabase
        .from('paystubs')
        .select(`
          gross_pay, regular_pay, overtime_pay, bonus, commission, other_earnings,
          health_insurance, dental_insurance, vision_insurance, retirement_401k, other_deductions
        `)
        .eq('company_id', profile.company_id)
        .eq('employee_id', paystub.employee_id)
        .gte('pay_date', `${paystub.pay_date.slice(0, 4)}-01-01`)
        .lte('pay_date', paystub.pay_date);

      const paystubData: PaystubData = {
        company: {
          name: company.name,
          address_line1: company.address_line1,
          address_line2: company.address_line2,
          city: company.city,
          state: company.state,
          zip_code: company.zip_code,
          ein: company.ein,
        },
        employee: paystub.employees,
        pay_period_start: paystub.pay_period_start,
        pay_period_end: paystub.pay_period_end,
        pay_date: paystub.pay_date,
        regular_hours: paystub.regular_hours || 0,
        regular_rate: paystub.regular_rate || 0,
        regular_pay: paystub.regular_pay || 0,
        overtime_hours: paystub.overtime_hours || 0,
        overtime_rate: paystub.overtime_rate || 0,
        overtime_pay: paystub.overtime_pay || 0,
        bonus: paystub.bonus || 0,
        commission: paystub.commission || 0,
        other_earnings: paystub.other_earnings || 0,
        gross_pay: paystub.gross_pay,
        federal_tax: paystub.federal_tax || 0,
        state_tax: paystub.state_tax || 0,
        social_security: paystub.social_security || 0,
        medicare: paystub.medicare || 0,
        health_insurance: paystub.health_insurance || 0,
        dental_insurance: paystub.dental_insurance || 0,
        vision_insurance: paystub.vision_insurance || 0,
        retirement_401k: paystub.retirement_401k || 0,
        other_deductions: paystub.other_deductions || 0,
        total_deductions: paystub.total_deductions,
        net_pay: paystub.net_pay,
        ytd_gross_pay: paystub.ytd_gross_pay || 0,
        ytd_federal_tax: paystub.ytd_federal_tax || 0,
        ytd_state_tax: paystub.ytd_state_tax || 0,
        ytd_social_security: paystub.ytd_social_security || 0,
        ytd_medicare: paystub.ytd_medicare || 0,
        ytd_net_pay: paystub.ytd_net_pay || 0,
        year_lines: addUpYear(soFar || [], paystub.ytd_gross_pay || 0),
      };

      // Generate actual PDF bytes
      const pdfBytes = generatePdfBytes(paystubData);
      
      // Store as PDF file
      // Named by id: two people can share a name, storage refuses accents, and names stay out of the logs.
      const fileName = `${profile.company_id}/${paystub.pay_date}/${paystub.id}.pdf`;
      
      const { error: uploadError } = await supabase.storage
        .from('paystubs')
        .upload(fileName, pdfBytes, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadError) {
        console.error(`Error uploading PDF for paystub ${paystub.id}`);
        continue;
      }

      // Get signed URL for download
      const { data: signedUrlData } = await supabase.storage
        .from('paystubs')
        .createSignedUrl(fileName, 60 * 60 * 24 * 7); // 7 days

      const pdfUrl = signedUrlData?.signedUrl || fileName;

      // Update paystub with PDF URL
      await supabase
        .from('paystubs')
        .update({ pdf_url: fileName })
        .eq('id', paystub.id);

      results.push({ id: paystub.id, pdf_url: pdfUrl });
      console.log(`Generated PDF for paystub ${paystub.id}`);
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error: unknown) {
    console.error('Error in generate-pdf:', error instanceof Error ? error.name : 'unknown');
    return new Response(JSON.stringify({ error: 'Failed to generate PDFs' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
