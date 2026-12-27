import "https://deno.land/x/xhr@0.3.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ExtractedEmployee {
  first_name: string;
  last_name: string;
  employee_id_number: string | null;
  ssn_last_four: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  department: string | null;
  job_title: string | null;
  pay_rate: number | null;
  pay_frequency: 'weekly' | 'bi-weekly' | 'semi-monthly' | 'monthly' | null;
  filing_status: 'single' | 'married_filing_jointly' | 'married_filing_separately' | 'head_of_household' | null;
  federal_allowances: number;
  state_allowances: number;
  current_gross_pay: number;
  current_federal_tax: number;
  current_state_tax: number;
  current_local_tax: number;
  current_social_security: number;
  current_medicare: number;
  current_other_deductions: number;
  current_net_pay: number;
  ytd_gross_pay: number;
  ytd_federal_tax: number;
  ytd_state_tax: number;
  ytd_local_tax: number;
  ytd_social_security: number;
  ytd_medicare: number;
  ytd_other_deductions: number;
  ytd_net_pay: number;
  confidence: number;
  needs_tax_calculation: boolean;
}

// More rows than this would be cut off, so they are refused instead of quietly dropped.
const MAX_ROWS = 50;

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

    const { spreadsheetData } = await req.json();

    if (!spreadsheetData || !Array.isArray(spreadsheetData) || spreadsheetData.length === 0) {
      return new Response(JSON.stringify({ error: 'No spreadsheet data provided' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (spreadsheetData.length > MAX_ROWS) {
      return new Response(JSON.stringify({ error: `Upload at most ${MAX_ROWS} rows at a time` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Never log file names, rows or model output here: they hold names and pay.
    console.log(`Processing spreadsheet with ${spreadsheetData.length} rows`);

    // Convert spreadsheet data to a string representation for AI analysis
    const dataPreview = JSON.stringify(spreadsheetData, null, 2);

    const systemPrompt = `You are an expert payroll data extractor. Analyze the provided spreadsheet data and extract employee payroll information.

Your task is to:
1. Identify column headers and their meanings (be flexible with naming - "EE Name" means "Employee Name", "Hrs" means "Hours", etc.)
2. Extract employee data from each row
3. Map data to the standardized fields below
4. Indicate if tax calculation is needed (when only hours/rate are provided without tax amounts)

Return a JSON object with this exact structure:
{
  "employees": [
    {
      "first_name": "string (required)",
      "last_name": "string (required)", 
      "employee_id_number": "string or null",
      "ssn_last_four": "string or null",
      "address_line1": "string or null",
      "city": "string or null",
      "state": "two-letter state code or null",
      "zip_code": "string or null",
      "department": "string or null",
      "job_title": "string or null",
      "pay_rate": "number or null (hourly rate or salary)",
      "pay_frequency": "'weekly' | 'bi-weekly' | 'semi-monthly' | 'monthly' | null",
      "filing_status": "'single' | 'married_filing_jointly' | 'married_filing_separately' | 'head_of_household' | null",
      "federal_allowances": "number (default 0)",
      "state_allowances": "number (default 0)",
      "current_gross_pay": "number (current period gross, 0 if not found)",
      "current_federal_tax": "number (0 if not found)",
      "current_state_tax": "number (0 if not found)",
      "current_local_tax": "number (0 if not found)",
      "current_social_security": "number (0 if not found)",
      "current_medicare": "number (0 if not found)",
      "current_other_deductions": "number (0 if not found)",
      "current_net_pay": "number (0 if not found)",
      "ytd_gross_pay": "number (0 if not found)",
      "ytd_federal_tax": "number (0 if not found)",
      "ytd_state_tax": "number (0 if not found)",
      "ytd_local_tax": "number (0 if not found)",
      "ytd_social_security": "number (0 if not found)",
      "ytd_medicare": "number (0 if not found)",
      "ytd_other_deductions": "number (0 if not found)",
      "ytd_net_pay": "number (0 if not found)",
      "confidence": "number 0-1 (how confident you are in the extraction)",
      "needs_tax_calculation": "boolean (true if taxes should be calculated from gross pay)"
    }
  ],
  "detected_columns": ["list of column names you identified"],
  "has_tax_data": "boolean (true if spreadsheet contains tax withholding columns)",
  "has_ytd_data": "boolean (true if spreadsheet contains YTD columns)",
  "pay_frequency_detected": "'weekly' | 'bi-weekly' | 'semi-monthly' | 'monthly' | null"
}

Common column name variations to recognize:
- Employee Name: "Name", "EE Name", "Employee", "Full Name", "Worker"
- Hours: "Hrs", "Hours", "Regular Hours", "Reg Hrs", "Hours Worked"
- Rate: "Rate", "Pay Rate", "Hourly Rate", "Wage", "$/Hr"
- Gross Pay: "Gross", "Gross Pay", "Earnings", "Total Earnings"
- Federal Tax: "Fed", "FWT", "Federal", "Fed W/H", "Federal W/H"
- State Tax: "State", "SWT", "State W/H", "State Tax"
- Social Security: "SS", "FICA-SS", "Soc Sec", "OASDI"
- Medicare: "Med", "FICA-Med", "Medicare"
- Net Pay: "Net", "Net Pay", "Take Home", "Net Earnings"
- YTD columns often have "YTD" prefix

If a name is in a single column (e.g., "John Doe"), split it into first_name and last_name.
If you cannot confidently extract data, set confidence to a lower value.
Set needs_tax_calculation=true when you have gross pay but no tax amounts.`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': Deno.env.get('ANTHROPIC_API_KEY') || '',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5-6',
        max_tokens: 32000,
        output_config: { effort: 'low' },
        messages: [
          {
            role: 'user',
            content: `Analyze this spreadsheet data and extract employee payroll information:\n\n${dataPreview}`,
          },
        ],
        system: systemPrompt,
      }),
    });

    if (!response.ok) {
      console.error('AI API error, status:', response.status);
      throw new Error(`API request failed: ${response.status}`);
    }

    const apiResponse = await response.json();
    // The first block can be a thinking block, so look for the text.
    const content = apiResponse.content?.find((block: { type: string }) => block.type === 'text')?.text;

    if (!content || apiResponse.stop_reason !== 'end_turn') {
      throw new Error('The spreadsheet could not be read in full');
    }

    // Extract JSON from response
    let parsedResult;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedResult = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch {
      throw new Error('Failed to parse AI response as JSON');
    }

    // Validate and normalize the result
    const employees: ExtractedEmployee[] = (parsedResult.employees || []).map((emp: any) => ({
      first_name: emp.first_name || '',
      last_name: emp.last_name || '',
      employee_id_number: emp.employee_id_number || null,
      ssn_last_four: emp.ssn_last_four || null,
      address_line1: emp.address_line1 || null,
      address_line2: emp.address_line2 || null,
      city: emp.city || null,
      state: emp.state || null,
      zip_code: emp.zip_code || null,
      department: emp.department || null,
      job_title: emp.job_title || null,
      pay_rate: emp.pay_rate ? Number(emp.pay_rate) : null,
      pay_frequency: emp.pay_frequency || null,
      filing_status: emp.filing_status || null,
      federal_allowances: Number(emp.federal_allowances) || 0,
      state_allowances: Number(emp.state_allowances) || 0,
      current_gross_pay: Number(emp.current_gross_pay) || 0,
      current_federal_tax: Number(emp.current_federal_tax) || 0,
      current_state_tax: Number(emp.current_state_tax) || 0,
      current_local_tax: Number(emp.current_local_tax) || 0,
      current_social_security: Number(emp.current_social_security) || 0,
      current_medicare: Number(emp.current_medicare) || 0,
      current_other_deductions: Number(emp.current_other_deductions) || 0,
      current_net_pay: Number(emp.current_net_pay) || 0,
      ytd_gross_pay: Number(emp.ytd_gross_pay) || 0,
      ytd_federal_tax: Number(emp.ytd_federal_tax) || 0,
      ytd_state_tax: Number(emp.ytd_state_tax) || 0,
      ytd_local_tax: Number(emp.ytd_local_tax) || 0,
      ytd_social_security: Number(emp.ytd_social_security) || 0,
      ytd_medicare: Number(emp.ytd_medicare) || 0,
      ytd_other_deductions: Number(emp.ytd_other_deductions) || 0,
      ytd_net_pay: Number(emp.ytd_net_pay) || 0,
      confidence: Number(emp.confidence) || 0.5,
      needs_tax_calculation: Boolean(emp.needs_tax_calculation),
    }));

    const result = {
      employees,
      source_info: {
        payroll_provider: 'spreadsheet',
        pay_period_start: null,
        pay_period_end: null,
        total_pages_processed: 1,
        document_type: 'spreadsheet',
        has_ytd_data: parsedResult.has_ytd_data || false,
        has_current_period_data: parsedResult.has_tax_data || employees.some(e => e.current_gross_pay > 0),
        detected_columns: parsedResult.detected_columns || [],
        pay_frequency_detected: parsedResult.pay_frequency_detected || null,
      },
    };

    console.log(`Successfully extracted ${employees.length} employees from spreadsheet`);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    console.error('Error processing spreadsheet:', error instanceof Error ? error.name : 'unknown');
    return new Response(JSON.stringify({ error: 'Failed to process spreadsheet' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
