import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-setup-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { pdfBase64, fileName } = await req.json();

    if (!pdfBase64) {
      return new Response(
        JSON.stringify({ error: 'PDF data is required' }),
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

    console.log('Processing PDF:', fileName || 'unnamed.pdf');
    console.log('PDF base64 length:', pdfBase64.length);

    // Enhanced prompt for payroll reports (ADP, Paychex, Gusto, etc.)
    const systemPrompt = `You are an expert at extracting data from payroll documents including paystubs, payroll preview reports, and payroll registers.

IMPORTANT: You are analyzing documents from payroll systems like ADP, Paychex, Gusto, QuickBooks, and similar providers.

These documents may be:
1. Individual paystubs showing one employee's pay details
2. Payroll Preview/Register reports showing MULTIPLE employees in a TABLE format
3. Summary reports with columns for employee names and their YTD totals

For TABULAR/SPREADSHEET style reports (like ADP PayrollPreview):
- Look for table headers like "Employee", "Name", "YTD Gross", "YTD Fed Tax", etc.
- Each ROW typically represents ONE employee
- YTD columns contain cumulative year-to-date values
- Extract data from EVERY row in the table

For INDIVIDUAL paystubs:
- Extract the single employee's information
- Look for "YTD" or "Year-to-Date" sections, usually on the right side or bottom

CRITICAL YTD EXTRACTION RULES:
- YTD values are CUMULATIVE totals for the year, NOT current period amounts
- Look for labels containing "YTD", "Year-to-Date", "Y-T-D", or columns with YTD headers
- YTD Gross Pay is typically the largest number (often $10,000+)
- YTD values should be significantly larger than current period values
- If you see columns like "Current" and "YTD", extract from the YTD column
- Common YTD fields: Gross, Federal Tax/FIT, State Tax/SIT, Social Security/OASDI, Medicare, Net Pay

Return a JSON array of ALL employees found. For each employee extract:
- first_name, last_name (REQUIRED - split full names if needed)
- employee_id_number (employee ID, badge number, etc.)
- ssn_last_four (last 4 of SSN if visible, often shown as XXX-XX-1234)
- address_line1, address_line2, city, state, zip_code
- department, job_title
- pay_rate (hourly rate or salary)
- pay_frequency (weekly, bi-weekly, semi-monthly, monthly)
- ytd_gross_pay (CRITICAL: total gross earnings year-to-date)
- ytd_federal_tax (CRITICAL: total federal income tax withheld YTD)
- ytd_state_tax (total state tax withheld YTD)
- ytd_local_tax (local/city tax YTD, if applicable)
- ytd_social_security (FICA SS YTD, typically 6.2% of gross up to limit)
- ytd_medicare (FICA Medicare YTD, typically 1.45% of gross)
- ytd_other_deductions (sum of 401k, insurance, other deductions YTD)
- ytd_net_pay (take-home pay YTD)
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
    "pay_period_end": "YYYY-MM-DD or null",
    "total_pages_processed": number,
    "document_type": "paystub" | "payroll_register" | "payroll_preview" | "unknown"
  },
  "extraction_notes": "Any notes about the extraction, e.g., 'YTD columns found in table header'"
}

If a YTD value cannot be found, use 0 (zero), NOT null. All YTD fields must be numbers.`;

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
File name: ${fileName || 'document.pdf'}`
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
      const errorText = await response.text();
      console.error('AI API error:', response.status, errorText);
      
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
    
    console.log('=== RAW AI RESPONSE ===');
    console.log(content);
    console.log('=== END RAW AI RESPONSE ===');

    // Extract JSON from the response (handle markdown code blocks)
    let jsonString = content;
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonString = jsonMatch[1].trim();
    }

    try {
      const parsedData = JSON.parse(jsonString);
      
      // Log extracted data details
      console.log(`Successfully extracted ${parsedData.employees?.length || 0} employees`);
      console.log('Source info:', JSON.stringify(parsedData.source_info));
      if (parsedData.extraction_notes) {
        console.log('Extraction notes:', parsedData.extraction_notes);
      }
      
      // Log YTD values for each employee for debugging
      parsedData.employees?.forEach((emp: any, i: number) => {
        console.log(`Employee ${i + 1}: ${emp.first_name} ${emp.last_name}`);
        console.log(`  YTD Gross: ${emp.ytd_gross_pay}, YTD Fed Tax: ${emp.ytd_federal_tax}, YTD State: ${emp.ytd_state_tax}`);
        console.log(`  YTD SS: ${emp.ytd_social_security}, YTD Medicare: ${emp.ytd_medicare}, YTD Net: ${emp.ytd_net_pay}`);
        console.log(`  Confidence: ${emp.confidence}`);
      });
      
      // Ensure all YTD values are numbers (not null/undefined)
      if (parsedData.employees) {
        parsedData.employees = parsedData.employees.map((emp: any) => ({
          ...emp,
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
    } catch (parseError) {
      console.error('Failed to parse AI response as JSON:', parseError);
      console.log('Raw content that failed to parse:', content);
      
      return new Response(
        JSON.stringify({ 
          error: 'Failed to parse extracted data',
          rawContent: content.substring(0, 2000)
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

  } catch (error) {
    console.error('Error processing PDF:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
