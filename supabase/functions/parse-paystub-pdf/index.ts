import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');

// A longer document costs more to read. Base64 is about a third bigger than the file.
const MAX_PDF_MB = 10;
const MAX_BASE64_LENGTH = MAX_PDF_MB * 1024 * 1024 * 4 / 3;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Only a signed-in member of a company may use this. It costs money to run.
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Please sign in again' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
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

    const { pdfBase64, fileName } = await req.json();

    if (!pdfBase64) {
      return new Response(
        JSON.stringify({ error: 'PDF data is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (typeof pdfBase64 !== 'string' || pdfBase64.length > MAX_BASE64_LENGTH) {
      return new Response(
        JSON.stringify({ error: `Upload a PDF of ${MAX_PDF_MB} MB or less` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!LOVABLE_API_KEY) {
      console.error('LOVABLE_API_KEY not configured');
      return new Response(
        JSON.stringify({ error: 'AI service not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Counted before the AI is called. If the count can't be made, nothing is read.
    const { data: read, error: readError } = (await supabase
      .rpc('start_pdf_read', { _company_id: profile.company_id })
      .single()) as {
        data: { outcome: string; read_id?: string } | null;
        error: { code?: string } | null;
      };
    if (readError || !read) {
      console.error('Error counting PDF read:', readError?.code);
      return new Response(
        JSON.stringify({ error: 'Failed to process document' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    if (read.outcome !== 'ok') {
      const error = read.outcome === 'company_limit'
        ? 'You have used your 3 free PDF reads. Upload a spreadsheet instead, which has no limit.'
        : 'PDF reads are used up for this month. Upload a spreadsheet instead, which has no limit.';
      return new Response(
        JSON.stringify({ error }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Never log file names, document text or model output here: they hold names and pay.
    console.log('Processing PDF, base64 length:', pdfBase64.length);

    // Enhanced prompt for payroll reports (ADP, Paychex, Gusto, etc.)
    const systemPrompt = `You are an expert at extracting data from payroll documents including paystubs, payroll preview reports, and payroll registers.

IMPORTANT: You are analyzing documents from payroll systems like ADP, Paychex, Gusto, QuickBooks, and similar providers.

These documents may be:
1. Individual paystubs showing one employee's pay details
2. Payroll Preview/Register reports showing MULTIPLE employees in a TABLE format
3. Summary reports with columns for employee names and their totals
4. Current period payroll reports showing just the current pay period amounts

DOCUMENT TYPE DETECTION:
- If the document has BOTH "Current" and "YTD" columns, extract BOTH sets of values
- If the document only has current period values (no YTD), mark has_ytd_data as false
- Payroll registers/previews often show current period amounts that need to be ADDED to existing YTD

For TABULAR/SPREADSHEET style reports (like ADP PayrollPreview):
- Look for table headers like "Employee", "Name", "Current", "YTD", "Gross", "Fed Tax", etc.
- Each ROW typically represents ONE employee
- Extract data from EVERY row in the table

EXTRACTION RULES:
1. CURRENT PERIOD values: The amounts for THIS pay period only (labeled "Current", "This Period", etc.)
2. YTD values: CUMULATIVE totals for the year (labeled "YTD", "Year-to-Date", "Y-T-D")
3. If only one set of values exists without clear labels, determine if they are YTD (typically larger, $10,000+) or current period (typically smaller, $500-5000)

Return a JSON array of ALL employees found. For each employee extract:
- first_name, last_name (REQUIRED - split full names if needed)
- employee_id_number (employee ID, badge number, etc.)
- ssn_last_four (last 4 of SSN if visible)
- address_line1, address_line2, city, state, zip_code
- department, job_title
- pay_rate (hourly rate or salary)
- pay_frequency (weekly, bi-weekly, semi-monthly, monthly)

CURRENT PERIOD VALUES (amounts for THIS pay period):
- current_gross_pay
- current_federal_tax
- current_state_tax
- current_local_tax
- current_social_security
- current_medicare
- current_other_deductions
- current_net_pay

YTD VALUES (cumulative year-to-date):
- ytd_gross_pay
- ytd_federal_tax
- ytd_state_tax
- ytd_local_tax
- ytd_social_security
- ytd_medicare
- ytd_other_deductions
- ytd_net_pay

- confidence (0-1, how confident you are in the extraction)

Return ONLY valid JSON in this exact format:
{
  "employees": [
    {
      "first_name": "string",
      "last_name": "string",
      "employee_id_number": "string or null",
      "ssn_last_four": "string or null",
      "address_line1": "string or null",
      "address_line2": "string or null",
      "city": "string or null",
      "state": "string or null",
      "zip_code": "string or null",
      "department": "string or null",
      "job_title": "string or null",
      "pay_rate": number or null,
      "pay_frequency": "weekly" | "bi-weekly" | "semi-monthly" | "monthly" | null,
      "current_gross_pay": number,
      "current_federal_tax": number,
      "current_state_tax": number,
      "current_local_tax": number,
      "current_social_security": number,
      "current_medicare": number,
      "current_other_deductions": number,
      "current_net_pay": number,
      "ytd_gross_pay": number,
      "ytd_federal_tax": number,
      "ytd_state_tax": number,
      "ytd_local_tax": number,
      "ytd_social_security": number,
      "ytd_medicare": number,
      "ytd_other_deductions": number,
      "ytd_net_pay": number,
      "confidence": number
    }
  ],
  "source_info": {
    "payroll_provider": "ADP" | "Paychex" | "Gusto" | "QuickBooks" | "unknown",
    "pay_period_start": "YYYY-MM-DD or null",
    "pay_period_end": "YYYY-MM-DD or null",
    "total_pages_processed": number,
    "document_type": "paystub" | "payroll_register" | "payroll_preview" | "period_report" | "unknown",
    "has_ytd_data": boolean,
    "has_current_period_data": boolean
  },
  "extraction_notes": "Any notes about the extraction"
}

If a value cannot be found, use 0 (zero), NOT null. All numeric fields must be numbers.`;

    // Use Gemini 2.5 Pro for best document understanding
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-pro',
        messages: [
          {
            role: 'system',
            content: systemPrompt
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Extract ALL employee data and YTD information from this payroll document. 
This may be an individual paystub OR a multi-employee payroll report/register.
Look carefully for YTD (Year-to-Date) columns and values.
Return complete data as JSON for every employee found.
File name: ${String(fileName || 'document.pdf').slice(0, 200)}`
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:application/pdf;base64,${pdfBase64}`
                }
              }
            ]
          }
        ],
      }),
    });

    if (!response.ok) {
      console.error('AI API error, status:', response.status);

      // The AI turned the request away, so give the read back.
      if (read.read_id) {
        await supabase.from('pdf_reads').delete().eq('id', read.read_id);
      }

      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limit exceeded. Please try again in a moment.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: 'AI usage limit reached. Please add credits.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      return new Response(
        JSON.stringify({ error: 'Failed to process document' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const aiResponse = await response.json();
    const content = aiResponse.choices?.[0]?.message?.content || '';

    // Extract JSON from the response (handle markdown code blocks)
    let jsonString = content;
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonString = jsonMatch[1].trim();
    }

    try {
      const parsedData = JSON.parse(jsonString);
      
      console.log(`Extracted ${parsedData.employees?.length || 0} employees`);
      
      // Ensure all numeric values are numbers (not null/undefined)
      if (parsedData.employees) {
        parsedData.employees = parsedData.employees.map((emp: any) => ({
          ...emp,
          // Current period values
          current_gross_pay: Number(emp.current_gross_pay) || 0,
          current_federal_tax: Number(emp.current_federal_tax) || 0,
          current_state_tax: Number(emp.current_state_tax) || 0,
          current_local_tax: Number(emp.current_local_tax) || 0,
          current_social_security: Number(emp.current_social_security) || 0,
          current_medicare: Number(emp.current_medicare) || 0,
          current_other_deductions: Number(emp.current_other_deductions) || 0,
          current_net_pay: Number(emp.current_net_pay) || 0,
          // YTD values
          ytd_gross_pay: Number(emp.ytd_gross_pay) || 0,
          ytd_federal_tax: Number(emp.ytd_federal_tax) || 0,
          ytd_state_tax: Number(emp.ytd_state_tax) || 0,
          ytd_local_tax: Number(emp.ytd_local_tax) || 0,
          ytd_social_security: Number(emp.ytd_social_security) || 0,
          ytd_medicare: Number(emp.ytd_medicare) || 0,
          ytd_other_deductions: Number(emp.ytd_other_deductions) || 0,
          ytd_net_pay: Number(emp.ytd_net_pay) || 0,
          confidence: Number(emp.confidence) || 0.5,
        }));
      }
      
      return new Response(
        JSON.stringify(parsedData),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } catch {
      console.error('AI response was not valid JSON, length:', content.length);
      
      return new Response(
        JSON.stringify({ 
          error: 'We could not read this document. Try a clearer copy or fewer pages.',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

  } catch (error) {
    console.error('Error processing PDF:', error instanceof Error ? error.name : 'unknown');
    return new Response(
      JSON.stringify({ error: 'Failed to process document' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
