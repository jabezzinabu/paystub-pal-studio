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
            content: `You are an expert at extracting data from paystub documents. 
Extract employee information and year-to-date (YTD) totals from paystub PDFs.
Return a JSON array of employees found in the document.

For each employee, extract:
- first_name, last_name
- employee_id_number (if present)
- ssn_last_four (last 4 digits of SSN, if visible)
- address_line1, address_line2, city, state, zip_code
- department, job_title
- pay_rate (hourly or salary rate)
- pay_frequency (weekly, bi-weekly, semi-monthly, monthly)
- ytd_gross_pay
- ytd_federal_tax
- ytd_state_tax
- ytd_local_tax (if present)
- ytd_social_security
- ytd_medicare
- ytd_other_deductions (sum of all other deductions like 401k, insurance, etc.)
- ytd_net_pay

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
      "confidence": number between 0 and 1
    }
  ],
  "source_info": {
    "payroll_provider": "string (e.g., ADP, Paychex, Gusto, unknown)",
    "pay_period_end": "YYYY-MM-DD or null",
    "total_pages_processed": number
  }
}`
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Extract all employee data and YTD information from this paystub document. Return the data as JSON.'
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
    
    console.log('AI response received, parsing JSON...');

    // Extract JSON from the response (handle markdown code blocks)
    let jsonString = content;
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonString = jsonMatch[1].trim();
    }

    try {
      const parsedData = JSON.parse(jsonString);
      console.log(`Successfully extracted ${parsedData.employees?.length || 0} employees`);
      
      return new Response(
        JSON.stringify(parsedData),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } catch (parseError) {
      console.error('Failed to parse AI response as JSON:', parseError);
      console.log('Raw content:', content.substring(0, 500));
      
      return new Response(
        JSON.stringify({ 
          error: 'Failed to parse extracted data',
          rawContent: content.substring(0, 1000)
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
