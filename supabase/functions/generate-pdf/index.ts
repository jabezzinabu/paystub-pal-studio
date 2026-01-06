import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PaystubData {
  id: string;
  company: {
    name: string;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    state: string | null;
    zip_code: string | null;
    ein: string | null;
    logo_url: string | null;
  };
  employee: {
    first_name: string;
    last_name: string;
    employee_id_number: string | null;
    department: string | null;
    ssn_last_four: string | null;
    address_line1: string | null;
    city: string | null;
    state: string | null;
    zip_code: string | null;
  };
  pay_period_start: string;
  pay_period_end: string;
  pay_date: string;
  regular_hours: number;
  regular_rate: number;
  regular_pay: number;
  overtime_hours: number;
  overtime_rate: number;
  overtime_pay: number;
  bonus: number;
  commission: number;
  other_earnings: number;
  gross_pay: number;
  federal_tax: number;
  state_tax: number;
  social_security: number;
  medicare: number;
  health_insurance: number;
  dental_insurance: number;
  vision_insurance: number;
  retirement_401k: number;
  other_deductions: number;
  total_deductions: number;
  net_pay: number;
  ytd_gross_pay: number;
  ytd_federal_tax: number;
  ytd_state_tax: number;
  ytd_social_security: number;
  ytd_medicare: number;
  ytd_net_pay: number;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
}

function generatePdfContent(data: PaystubData): string {
  const companyAddress = [
    data.company.address_line1,
    data.company.address_line2,
    [data.company.city, data.company.state, data.company.zip_code].filter(Boolean).join(', ')
  ].filter(Boolean).join('\n');

  const employeeAddress = [
    data.employee.address_line1,
    [data.employee.city, data.employee.state, data.employee.zip_code].filter(Boolean).join(', ')
  ].filter(Boolean).join('\n');

  // Generate HTML-based PDF content
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #333; padding: 20px; }
    .header { display: flex; justify-content: space-between; margin-bottom: 20px; border-bottom: 2px solid #1a365d; padding-bottom: 15px; }
    .company-info h1 { font-size: 18px; color: #1a365d; margin-bottom: 5px; }
    .company-info p { font-size: 10px; color: #666; line-height: 1.4; }
    .paystub-title { text-align: right; }
    .paystub-title h2 { font-size: 14px; color: #1a365d; }
    .paystub-title p { font-size: 10px; color: #666; }
    .info-section { display: flex; justify-content: space-between; margin-bottom: 20px; }
    .info-box { width: 48%; padding: 10px; background: #f8f9fa; border-radius: 4px; }
    .info-box h3 { font-size: 10px; color: #1a365d; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
    .info-box p { font-size: 10px; line-height: 1.5; }
    .info-box .label { color: #666; }
    .info-box .value { font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
    th { background: #1a365d; color: white; padding: 8px; text-align: left; font-size: 10px; text-transform: uppercase; }
    td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; font-size: 10px; }
    .text-right { text-align: right; }
    .tables-container { display: flex; gap: 20px; margin-bottom: 20px; }
    .table-half { width: 50%; }
    .summary-box { background: #1a365d; color: white; padding: 15px; border-radius: 4px; margin-bottom: 20px; }
    .summary-row { display: flex; justify-content: space-between; padding: 5px 0; font-size: 11px; }
    .summary-row.total { border-top: 1px solid rgba(255,255,255,0.3); margin-top: 10px; padding-top: 10px; font-size: 14px; font-weight: bold; }
    .ytd-section { margin-top: 20px; }
    .ytd-section h3 { font-size: 11px; color: #1a365d; margin-bottom: 10px; text-transform: uppercase; }
    .ytd-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .ytd-item { background: #f8f9fa; padding: 8px; border-radius: 4px; }
    .ytd-item .label { font-size: 9px; color: #666; }
    .ytd-item .value { font-size: 11px; font-weight: bold; color: #1a365d; }
    .footer { margin-top: 30px; text-align: center; font-size: 9px; color: #666; border-top: 1px solid #e2e8f0; padding-top: 15px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="company-info">
      <h1>${data.company.name}</h1>
      <p>${companyAddress.replace(/\n/g, '<br>')}</p>
      ${data.company.ein ? `<p>EIN: ${data.company.ein}</p>` : ''}
    </div>
    <div class="paystub-title">
      <h2>EARNINGS STATEMENT</h2>
      <p>Pay Date: ${formatDate(data.pay_date)}</p>
      <p>Period: ${formatDate(data.pay_period_start)} - ${formatDate(data.pay_period_end)}</p>
    </div>
  </div>

  <div class="info-section">
    <div class="info-box">
      <h3>Employee Information</h3>
      <p><span class="value">${data.employee.first_name} ${data.employee.last_name}</span></p>
      ${data.employee.employee_id_number ? `<p><span class="label">ID:</span> <span class="value">${data.employee.employee_id_number}</span></p>` : ''}
      ${data.employee.department ? `<p><span class="label">Dept:</span> <span class="value">${data.employee.department}</span></p>` : ''}
      ${data.employee.ssn_last_four ? `<p><span class="label">SSN:</span> <span class="value">XXX-XX-${data.employee.ssn_last_four}</span></p>` : ''}
      ${employeeAddress ? `<p>${employeeAddress.replace(/\n/g, '<br>')}</p>` : ''}
    </div>
    <div class="info-box">
      <h3>Pay Summary</h3>
      <p><span class="label">Gross Pay:</span> <span class="value">${formatCurrency(data.gross_pay)}</span></p>
      <p><span class="label">Deductions:</span> <span class="value">${formatCurrency(data.total_deductions)}</span></p>
      <p style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #ddd;"><span class="label">Net Pay:</span> <span class="value" style="font-size: 13px; color: #1a365d;">${formatCurrency(data.net_pay)}</span></p>
    </div>
  </div>

  <div class="tables-container">
    <div class="table-half">
      <table>
        <thead>
          <tr><th colspan="4">Earnings</th></tr>
          <tr><th>Description</th><th class="text-right">Hours</th><th class="text-right">Rate</th><th class="text-right">Amount</th></tr>
        </thead>
        <tbody>
          <tr><td>Regular</td><td class="text-right">${data.regular_hours.toFixed(2)}</td><td class="text-right">${formatCurrency(data.regular_rate)}</td><td class="text-right">${formatCurrency(data.regular_pay)}</td></tr>
          ${data.overtime_hours > 0 ? `<tr><td>Overtime</td><td class="text-right">${data.overtime_hours.toFixed(2)}</td><td class="text-right">${formatCurrency(data.overtime_rate)}</td><td class="text-right">${formatCurrency(data.overtime_pay)}</td></tr>` : ''}
          ${data.bonus > 0 ? `<tr><td>Bonus</td><td class="text-right">-</td><td class="text-right">-</td><td class="text-right">${formatCurrency(data.bonus)}</td></tr>` : ''}
          ${data.commission > 0 ? `<tr><td>Commission</td><td class="text-right">-</td><td class="text-right">-</td><td class="text-right">${formatCurrency(data.commission)}</td></tr>` : ''}
          ${data.other_earnings > 0 ? `<tr><td>Other</td><td class="text-right">-</td><td class="text-right">-</td><td class="text-right">${formatCurrency(data.other_earnings)}</td></tr>` : ''}
          <tr style="font-weight: bold; background: #f8f9fa;"><td colspan="3">Gross Pay</td><td class="text-right">${formatCurrency(data.gross_pay)}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="table-half">
      <table>
        <thead>
          <tr><th colspan="2">Deductions</th></tr>
          <tr><th>Description</th><th class="text-right">Amount</th></tr>
        </thead>
        <tbody>
          <tr><td>Federal Tax</td><td class="text-right">${formatCurrency(data.federal_tax)}</td></tr>
          <tr><td>State Tax</td><td class="text-right">${formatCurrency(data.state_tax)}</td></tr>
          <tr><td>Social Security</td><td class="text-right">${formatCurrency(data.social_security)}</td></tr>
          <tr><td>Medicare</td><td class="text-right">${formatCurrency(data.medicare)}</td></tr>
          ${data.health_insurance > 0 ? `<tr><td>Health Insurance</td><td class="text-right">${formatCurrency(data.health_insurance)}</td></tr>` : ''}
          ${data.dental_insurance > 0 ? `<tr><td>Dental Insurance</td><td class="text-right">${formatCurrency(data.dental_insurance)}</td></tr>` : ''}
          ${data.vision_insurance > 0 ? `<tr><td>Vision Insurance</td><td class="text-right">${formatCurrency(data.vision_insurance)}</td></tr>` : ''}
          ${data.retirement_401k > 0 ? `<tr><td>401(k)</td><td class="text-right">${formatCurrency(data.retirement_401k)}</td></tr>` : ''}
          ${data.other_deductions > 0 ? `<tr><td>Other Deductions</td><td class="text-right">${formatCurrency(data.other_deductions)}</td></tr>` : ''}
          <tr style="font-weight: bold; background: #f8f9fa;"><td>Total Deductions</td><td class="text-right">${formatCurrency(data.total_deductions)}</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="summary-box">
    <div class="summary-row"><span>Gross Pay</span><span>${formatCurrency(data.gross_pay)}</span></div>
    <div class="summary-row"><span>Total Deductions</span><span>-${formatCurrency(data.total_deductions)}</span></div>
    <div class="summary-row total"><span>NET PAY</span><span>${formatCurrency(data.net_pay)}</span></div>
  </div>

  <div class="ytd-section">
    <h3>Year-to-Date Summary</h3>
    <div class="ytd-grid">
      <div class="ytd-item"><div class="label">YTD Gross</div><div class="value">${formatCurrency(data.ytd_gross_pay)}</div></div>
      <div class="ytd-item"><div class="label">YTD Federal Tax</div><div class="value">${formatCurrency(data.ytd_federal_tax)}</div></div>
      <div class="ytd-item"><div class="label">YTD State Tax</div><div class="value">${formatCurrency(data.ytd_state_tax)}</div></div>
      <div class="ytd-item"><div class="label">YTD Social Security</div><div class="value">${formatCurrency(data.ytd_social_security)}</div></div>
      <div class="ytd-item"><div class="label">YTD Medicare</div><div class="value">${formatCurrency(data.ytd_medicare)}</div></div>
      <div class="ytd-item"><div class="label">YTD Net Pay</div><div class="value">${formatCurrency(data.ytd_net_pay)}</div></div>
    </div>
  </div>

  <div class="footer">
    <p>This is a computer-generated document. No signature is required.</p>
    <p>Generated on ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
  </div>
</body>
</html>`;
}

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
      console.error('Error fetching paystubs:', paystubsError);
      return new Response(JSON.stringify({ error: 'Failed to fetch paystubs' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const results: { id: string; pdf_url: string }[] = [];

    for (const paystub of paystubs) {
      const paystubData: PaystubData = {
        id: paystub.id,
        company: {
          name: company.name,
          address_line1: company.address_line1,
          address_line2: company.address_line2,
          city: company.city,
          state: company.state,
          zip_code: company.zip_code,
          ein: company.ein,
          logo_url: company.logo_url,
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
      };

      // Generate HTML content
      const htmlContent = generatePdfContent(paystubData);
      
      // Store as HTML file (can be printed to PDF by browser)
      const fileName = `${profile.company_id}/${paystub.employees.last_name}_${paystub.employees.first_name}_${paystub.pay_date}.html`;
      
      const { error: uploadError } = await supabase.storage
        .from('paystubs')
        .upload(fileName, htmlContent, {
          contentType: 'text/html',
          upsert: true,
        });

      if (uploadError) {
        console.error(`Error uploading PDF for paystub ${paystub.id}:`, uploadError);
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
    console.error('Error in generate-pdf:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
