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
    day: 'numeric',
    timeZone: 'UTC', // a date with no time is midnight UTC
  });
}

// The PDF's built-in fonts use WinAnsi, one byte per character. Letters it has, like é and ñ,
// pass through. Others lose their accent, and anything else becomes "?".
const WIN_ANSI_EXTRAS: Record<string, number> = {
  '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, 'Š': 0x8a, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92,
  '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99, 'š': 0x9a, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};

function toWinAnsi(text: string): string {
  return Array.from(text.normalize('NFC')).map((char) => {
    const code = char.codePointAt(0)!;
    if (code < 0x80 || (code >= 0xa0 && code <= 0xff)) return char;
    if (WIN_ANSI_EXTRAS[char]) return String.fromCharCode(WIN_ANSI_EXTRAS[char]);
    const base = char.normalize('NFD')[0];
    return base.charCodeAt(0) < 0x80 ? base : '?';
  }).join('');
}

function toBytes(oneBytePerChar: string): Uint8Array {
  return Uint8Array.from(oneBytePerChar, (char) => char.charCodeAt(0));
}

// Simple PDF generator using raw PDF commands
function generatePdfBytes(data: PaystubData): Uint8Array {
  const companyAddress = [
    data.company.address_line1,
    data.company.address_line2,
    [data.company.city, data.company.state, data.company.zip_code].filter(Boolean).join(', ')
  ].filter(Boolean).join(' | ');

  const employeeAddress = [
    data.employee.address_line1,
    [data.employee.city, data.employee.state, data.employee.zip_code].filter(Boolean).join(', ')
  ].filter(Boolean).join(', ');

  // Build content lines
  const lines: string[] = [];
  
  // Header
  lines.push(`EARNINGS STATEMENT`);
  lines.push(``);
  lines.push(`Company: ${data.company.name}`);
  if (companyAddress) lines.push(`Address: ${companyAddress}`);
  if (data.company.ein) lines.push(`EIN: ${data.company.ein}`);
  lines.push(``);
  lines.push(`Pay Date: ${formatDate(data.pay_date)}`);
  lines.push(`Pay Period: ${formatDate(data.pay_period_start)} - ${formatDate(data.pay_period_end)}`);
  lines.push(``);
  lines.push(`════════════════════════════════════════════════════════════════════`);
  lines.push(``);
  
  // Employee Info
  lines.push(`EMPLOYEE INFORMATION`);
  lines.push(`Name: ${data.employee.first_name} ${data.employee.last_name}`);
  if (data.employee.employee_id_number) lines.push(`Employee ID: ${data.employee.employee_id_number}`);
  if (data.employee.department) lines.push(`Department: ${data.employee.department}`);
  if (data.employee.ssn_last_four) lines.push(`SSN: XXX-XX-${data.employee.ssn_last_four}`);
  if (employeeAddress) lines.push(`Address: ${employeeAddress}`);
  lines.push(``);
  lines.push(`════════════════════════════════════════════════════════════════════`);
  lines.push(``);
  
  // Earnings
  lines.push(`EARNINGS`);
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`Description                    Hours        Rate          Amount`);
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`Regular                      ${data.regular_hours.toFixed(2).padStart(8)}   ${formatCurrency(data.regular_rate).padStart(10)}   ${formatCurrency(data.regular_pay).padStart(12)}`);
  if (data.overtime_hours > 0) {
    lines.push(`Overtime                     ${data.overtime_hours.toFixed(2).padStart(8)}   ${formatCurrency(data.overtime_rate).padStart(10)}   ${formatCurrency(data.overtime_pay).padStart(12)}`);
  }
  if (data.bonus > 0) {
    lines.push(`Bonus                              -            -   ${formatCurrency(data.bonus).padStart(12)}`);
  }
  if (data.commission > 0) {
    lines.push(`Commission                         -            -   ${formatCurrency(data.commission).padStart(12)}`);
  }
  if (data.other_earnings > 0) {
    lines.push(`Other Earnings                     -            -   ${formatCurrency(data.other_earnings).padStart(12)}`);
  }
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`GROSS PAY                                            ${formatCurrency(data.gross_pay).padStart(12)}`);
  lines.push(``);
  
  // Deductions
  lines.push(`DEDUCTIONS`);
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`Description                                            Amount`);
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`Federal Income Tax                                 ${formatCurrency(data.federal_tax).padStart(12)}`);
  lines.push(`State Income Tax                                   ${formatCurrency(data.state_tax).padStart(12)}`);
  lines.push(`Social Security (OASDI)                            ${formatCurrency(data.social_security).padStart(12)}`);
  lines.push(`Medicare                                           ${formatCurrency(data.medicare).padStart(12)}`);
  if (data.health_insurance > 0) {
    lines.push(`Health Insurance                                   ${formatCurrency(data.health_insurance).padStart(12)}`);
  }
  if (data.dental_insurance > 0) {
    lines.push(`Dental Insurance                                   ${formatCurrency(data.dental_insurance).padStart(12)}`);
  }
  if (data.vision_insurance > 0) {
    lines.push(`Vision Insurance                                   ${formatCurrency(data.vision_insurance).padStart(12)}`);
  }
  if (data.retirement_401k > 0) {
    lines.push(`401(k) Contribution                                ${formatCurrency(data.retirement_401k).padStart(12)}`);
  }
  if (data.other_deductions > 0) {
    lines.push(`Other Deductions                                   ${formatCurrency(data.other_deductions).padStart(12)}`);
  }
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`TOTAL DEDUCTIONS                                   ${formatCurrency(data.total_deductions).padStart(12)}`);
  lines.push(``);
  
  // Net Pay Summary
  lines.push(`════════════════════════════════════════════════════════════════════`);
  lines.push(`                         PAY SUMMARY`);
  lines.push(`════════════════════════════════════════════════════════════════════`);
  lines.push(`Gross Pay:                                         ${formatCurrency(data.gross_pay).padStart(12)}`);
  lines.push(`Total Deductions:                                 -${formatCurrency(data.total_deductions).padStart(11)}`);
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`NET PAY:                                           ${formatCurrency(data.net_pay).padStart(12)}`);
  lines.push(`════════════════════════════════════════════════════════════════════`);
  lines.push(``);
  
  // YTD Summary
  lines.push(`YEAR-TO-DATE SUMMARY`);
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`YTD Gross Pay:          ${formatCurrency(data.ytd_gross_pay).padStart(12)}      YTD Federal Tax:    ${formatCurrency(data.ytd_federal_tax).padStart(12)}`);
  lines.push(`YTD State Tax:          ${formatCurrency(data.ytd_state_tax).padStart(12)}      YTD Soc. Security:  ${formatCurrency(data.ytd_social_security).padStart(12)}`);
  lines.push(`YTD Medicare:           ${formatCurrency(data.ytd_medicare).padStart(12)}      YTD Net Pay:        ${formatCurrency(data.ytd_net_pay).padStart(12)}`);
  lines.push(``);
  lines.push(`────────────────────────────────────────────────────────────────────`);
  lines.push(`This is a computer-generated document. No signature is required.`);
  lines.push(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`);

  // Create PDF structure
  const content = lines.join('\n');
  
  // Build a proper PDF file
  const pdf = buildPDF(content, data);
  return pdf;
}

function buildPDF(textContent: string, data: PaystubData): Uint8Array {
  // PDF structure components
  const objects: string[] = [];
  let objectCount = 0;
  
  const addObject = (content: string): number => {
    objectCount++;
    objects.push(content);
    return objectCount;
  };

  // Object 1: Catalog
  addObject(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj`);
  
  // Object 2: Pages
  addObject(`2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj`);
  
  // Object 3: Page
  addObject(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj`);
  
  // Build page content stream
  const contentStream = buildContentStream(data);
  addObject(`4 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj`);
  
  // Object 5: Font (Helvetica)
  addObject(`5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj`);
  
  // Object 6: Font Bold (Helvetica-Bold)
  addObject(`6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj`);
  
  // Build PDF
  let pdf = `%PDF-1.4\n%âãÏÓ\n`;
  
  const offsets: number[] = [];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += objects[i] + '\n';
  }
  
  // Cross-reference table
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objectCount + 1}\n`;
  pdf += `0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${offset.toString().padStart(10, '0')} 00000 n \n`;
  }
  
  // Trailer
  pdf += `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  
  return toBytes(pdf);
}

function escapeText(text: string): string {
  return toWinAnsi(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildContentStream(data: PaystubData): string {
  let y = 750; // Start from top
  const leftMargin = 50;
  const rightMargin = 562;
  const lineHeight = 12;
  const sectionGap = 8;
  
  let stream = 'BT\n';
  
  const addText = (text: string, x: number, yPos: number, fontSize: number = 10, bold: boolean = false) => {
    const font = bold ? '/F2' : '/F1';
    stream += `${font} ${fontSize} Tf\n`;
    stream += `${x} ${yPos} Td\n`;
    stream += `(${escapeText(text)}) Tj\n`;
    stream += `${-x} ${-yPos} Td\n`;
  };
  
  const addLine = (x1: number, y1: number, x2: number) => {
    stream += 'ET\n';
    stream += `0.8 0.8 0.8 RG\n`;
    stream += `0.5 w\n`;
    stream += `${x1} ${y1} m ${x2} ${y1} l S\n`;
    stream += 'BT\n';
  };

  // Company header
  addText(data.company.name, leftMargin, y, 16, true);
  y -= lineHeight + 4;
  
  const companyAddress = [
    data.company.address_line1,
    [data.company.city, data.company.state, data.company.zip_code].filter(Boolean).join(', ')
  ].filter(Boolean).join(' | ');
  if (companyAddress) {
    addText(companyAddress, leftMargin, y, 9);
    y -= lineHeight;
  }
  if (data.company.ein) {
    addText(`EIN: ${data.company.ein}`, leftMargin, y, 9);
    y -= lineHeight;
  }
  
  // Title on right side
  addText('EARNINGS STATEMENT', 400, 750, 14, true);
  addText(`Pay Date: ${formatDate(data.pay_date)}`, 400, 736, 9);
  addText(`Period: ${formatDate(data.pay_period_start)} - ${formatDate(data.pay_period_end)}`, 400, 724, 9);
  
  y -= sectionGap;
  addLine(leftMargin, y, rightMargin);
  y -= lineHeight + sectionGap;
  
  // Employee Information Section
  addText('EMPLOYEE INFORMATION', leftMargin, y, 11, true);
  y -= lineHeight + 2;
  addText(`${data.employee.first_name} ${data.employee.last_name}`, leftMargin, y, 10, true);
  y -= lineHeight;
  
  if (data.employee.employee_id_number) {
    addText(`ID: ${data.employee.employee_id_number}`, leftMargin, y, 9);
    y -= lineHeight;
  }
  if (data.employee.department) {
    addText(`Department: ${data.employee.department}`, leftMargin, y, 9);
    y -= lineHeight;
  }
  if (data.employee.ssn_last_four) {
    addText(`SSN: XXX-XX-${data.employee.ssn_last_four}`, leftMargin, y, 9);
    y -= lineHeight;
  }
  
  const employeeAddress = [
    data.employee.address_line1,
    [data.employee.city, data.employee.state, data.employee.zip_code].filter(Boolean).join(', ')
  ].filter(Boolean).join(', ');
  if (employeeAddress) {
    addText(employeeAddress, leftMargin, y, 9);
    y -= lineHeight;
  }
  
  y -= sectionGap;
  addLine(leftMargin, y, rightMargin);
  y -= lineHeight + sectionGap;
  
  // Earnings Section
  addText('EARNINGS', leftMargin, y, 11, true);
  y -= lineHeight + 4;
  
  // Table header
  addText('Description', leftMargin, y, 9, true);
  addText('Hours', 200, y, 9, true);
  addText('Rate', 270, y, 9, true);
  addText('Amount', 350, y, 9, true);
  y -= lineHeight;
  addLine(leftMargin, y + 4, 420);
  y -= 4;
  
  // Regular pay
  addText('Regular', leftMargin, y, 9);
  addText(data.regular_hours.toFixed(2), 200, y, 9);
  addText(formatCurrency(data.regular_rate), 270, y, 9);
  addText(formatCurrency(data.regular_pay), 350, y, 9);
  y -= lineHeight;
  
  // Overtime
  if (data.overtime_hours > 0) {
    addText('Overtime', leftMargin, y, 9);
    addText(data.overtime_hours.toFixed(2), 200, y, 9);
    addText(formatCurrency(data.overtime_rate), 270, y, 9);
    addText(formatCurrency(data.overtime_pay), 350, y, 9);
    y -= lineHeight;
  }
  
  // Other earnings
  if (data.bonus > 0) {
    addText('Bonus', leftMargin, y, 9);
    addText(formatCurrency(data.bonus), 350, y, 9);
    y -= lineHeight;
  }
  if (data.commission > 0) {
    addText('Commission', leftMargin, y, 9);
    addText(formatCurrency(data.commission), 350, y, 9);
    y -= lineHeight;
  }
  if (data.other_earnings > 0) {
    addText('Other Earnings', leftMargin, y, 9);
    addText(formatCurrency(data.other_earnings), 350, y, 9);
    y -= lineHeight;
  }
  
  addLine(leftMargin, y + 4, 420);
  y -= 4;
  addText('GROSS PAY', leftMargin, y, 10, true);
  addText(formatCurrency(data.gross_pay), 350, y, 10, true);
  y -= lineHeight + sectionGap;
  
  // Deductions Section (right side)
  const deductionsY = y;
  addText('DEDUCTIONS', 430, deductionsY, 11, true);
  let dy = deductionsY - lineHeight - 4;
  
  addText('Description', 430, dy, 9, true);
  addText('Amount', 530, dy, 9, true);
  dy -= lineHeight;
  addLine(430, dy + 4, rightMargin);
  dy -= 4;
  
  addText('Federal Tax', 430, dy, 9);
  addText(formatCurrency(data.federal_tax), 530, dy, 9);
  dy -= lineHeight;
  
  addText('State Tax', 430, dy, 9);
  addText(formatCurrency(data.state_tax), 530, dy, 9);
  dy -= lineHeight;
  
  addText('Social Security', 430, dy, 9);
  addText(formatCurrency(data.social_security), 530, dy, 9);
  dy -= lineHeight;
  
  addText('Medicare', 430, dy, 9);
  addText(formatCurrency(data.medicare), 530, dy, 9);
  dy -= lineHeight;
  
  if (data.health_insurance > 0) {
    addText('Health Insurance', 430, dy, 9);
    addText(formatCurrency(data.health_insurance), 530, dy, 9);
    dy -= lineHeight;
  }
  if (data.dental_insurance > 0) {
    addText('Dental Insurance', 430, dy, 9);
    addText(formatCurrency(data.dental_insurance), 530, dy, 9);
    dy -= lineHeight;
  }
  if (data.vision_insurance > 0) {
    addText('Vision Insurance', 430, dy, 9);
    addText(formatCurrency(data.vision_insurance), 530, dy, 9);
    dy -= lineHeight;
  }
  if (data.retirement_401k > 0) {
    addText('401(k)', 430, dy, 9);
    addText(formatCurrency(data.retirement_401k), 530, dy, 9);
    dy -= lineHeight;
  }
  if (data.other_deductions > 0) {
    addText('Other', 430, dy, 9);
    addText(formatCurrency(data.other_deductions), 530, dy, 9);
    dy -= lineHeight;
  }
  
  addLine(430, dy + 4, rightMargin);
  dy -= 6;
  addText('TOTAL', 430, dy, 9, true);
  addText(formatCurrency(data.total_deductions), 530, dy, 9, true);
  
  // Net Pay Summary Box
  y = Math.min(y, dy) - lineHeight * 3;
  
  // Draw summary box background
  stream += 'ET\n';
  stream += '0.1 0.2 0.4 rg\n'; // Dark blue
  stream += `${leftMargin} ${y - 52} ${rightMargin - leftMargin} 72 re f\n`;
  stream += 'BT\n';
  
  // White text for summary
  stream += '1 1 1 rg\n';
  addText('PAY SUMMARY', leftMargin + 10, y, 12, true);
  y -= lineHeight + 4;
  addText(`Gross Pay: ${formatCurrency(data.gross_pay)}`, leftMargin + 10, y, 10);
  addText(`Deductions: -${formatCurrency(data.total_deductions)}`, 250, y, 10);
  y -= lineHeight + 4;
  addText(`NET PAY: ${formatCurrency(data.net_pay)}`, leftMargin + 10, y, 14, true);
  
  // Reset to black
  stream += '0 0 0 rg\n';
  y -= lineHeight * 3;
  
  // YTD Summary
  addText('YEAR-TO-DATE SUMMARY', leftMargin, y, 11, true);
  y -= lineHeight + 4;
  
  addText(`YTD Gross: ${formatCurrency(data.ytd_gross_pay)}`, leftMargin, y, 9);
  addText(`YTD Federal Tax: ${formatCurrency(data.ytd_federal_tax)}`, 200, y, 9);
  addText(`YTD State Tax: ${formatCurrency(data.ytd_state_tax)}`, 370, y, 9);
  y -= lineHeight;
  
  addText(`YTD Soc Sec: ${formatCurrency(data.ytd_social_security)}`, leftMargin, y, 9);
  addText(`YTD Medicare: ${formatCurrency(data.ytd_medicare)}`, 200, y, 9);
  addText(`YTD Net Pay: ${formatCurrency(data.ytd_net_pay)}`, 370, y, 9);
  y -= lineHeight + sectionGap;
  
  // Footer
  addLine(leftMargin, y, rightMargin);
  y -= lineHeight;
  stream += '0.5 0.5 0.5 rg\n';
  addText('This is a computer-generated document. No signature is required.', leftMargin, y, 8);
  y -= lineHeight;
  addText(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, leftMargin, y, 8);
  
  stream += 'ET\n';
  return stream;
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
