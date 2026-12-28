// Draws one stub as a one-page PDF, with no libraries, so it can be run and checked on its own.

/** Lines whose yearly amount isn't saved with a stub, so it's added up from the year's stubs. */
const YEAR_LINES = [
  'regular_pay', 'overtime_pay', 'bonus', 'commission', 'other_earnings',
  'health_insurance', 'dental_insurance', 'vision_insurance', 'retirement_401k', 'other_deductions',
] as const;
export type YearLines = Record<(typeof YEAR_LINES)[number], number>;

/**
 * Adds up each line for the year. Gives nothing back when the stubs don't make up the whole of the year's
 * gross pay, as when an employer started mid-year from totals alone. A blank is better than a wrong number.
 */
export function addUpYear(stubs: ({ gross_pay: number | null } & Partial<Record<keyof YearLines, number | null>>)[], ytdGross: number): YearLines | null {
  const sum = (field: keyof YearLines | 'gross_pay') => Math.round(stubs.reduce((all, stub) => all + (stub[field] || 0), 0) * 100) / 100;
  if (Math.abs(sum('gross_pay') - ytdGross) >= 0.01) return null;
  return Object.fromEntries(YEAR_LINES.map((field) => [field, sum(field)])) as YearLines;
}

export interface PaystubData {
  company: {
    name: string;
    address_line1: string | null;
    address_line2: string | null;
    city: string | null;
    state: string | null;
    zip_code: string | null;
    ein: string | null;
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
  year_lines?: YearLines | null;
}

const money = (amount: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const day = (date: string) =>
  new Date(date).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    timeZone: 'UTC', // a date with no time is midnight UTC
  });

// The PDF's built-in fonts use WinAnsi, one byte per character. Letters it has, like é and ñ,
// pass through. Others lose their accent, and anything else becomes "?".
const WIN_ANSI_EXTRAS: Record<string, number> = {
  '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, 'Š': 0x8a, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92,
  '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99, 'š': 0x9a, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};

function toWinAnsi(text: string): string {
  return Array.from(text.normalize('NFC')).map((char) => {
    const code = char.codePointAt(0)!;
    if (code < 0x20) return ' ';
    if (code < 0x80 || (code >= 0xa0 && code <= 0xff)) return char;
    if (WIN_ANSI_EXTRAS[char]) return String.fromCharCode(WIN_ANSI_EXTRAS[char]);
    const base = char.normalize('NFD')[0];
    return base.charCodeAt(0) < 0x80 ? base : '?';
  }).join('');
}

const escapeText = (winAnsi: string) => winAnsi.replace(/[\\()]/g, '\\$&');

// Helvetica's own letter widths, from space to ~, in thousandths of the type size
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556,
  556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611,
  611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

function widthOf(winAnsi: string, size: number, bold: boolean): number {
  const widths = bold ? BOLD : REGULAR;
  let total = 0;
  for (const char of winAnsi) {
    // An accented letter is as wide as its plain one. Anything else counts as a wide letter.
    const base = char.normalize('NFD').charCodeAt(0);
    total += widths[base - 32] ?? 800;
  }
  return (total * size) / 1000;
}

// The app's own colors
const INK = '0.086 0.082 0.055';
const QUIET = '0.400 0.388 0.341';
const RULE = '0.898 0.886 0.847';
const CANARY = '1 0.840 0.120';
const TINT = '1 0.967 0.800';

const LEFT = 54;
const RIGHT = 558;
const WIDTH = RIGHT - LEFT;
/** Right edges of the number columns */
const HOURS = 296;
const RATE = 372;
const CHECK = 464;
const YEAR = RIGHT - 10;
const YEAR_LEFT = 474;

interface Style { size?: number; bold?: boolean; color?: string; maxWidth?: number }

class Page {
  private stream = '';

  text(value: string, x: number, y: number, { size = 10, bold = false, color = INK, maxWidth }: Style = {}, right = false) {
    let shown = toWinAnsi(value);
    if (maxWidth) {
      while (size > 8 && widthOf(shown, size, bold) > maxWidth) size -= 0.5;
      if (widthOf(shown, size, bold) > maxWidth) {
        while (shown && widthOf(`${shown}...`, size, bold) > maxWidth) shown = shown.slice(0, -1);
        shown = `${shown.trimEnd()}...`;
      }
    }
    const start = right ? x - widthOf(shown, size, bold) : x;
    this.stream += `BT ${color} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${start.toFixed(2)} ${y.toFixed(2)} Td (${escapeText(shown)}) Tj ET\n`;
  }

  rightText(value: string, x: number, y: number, style: Style = {}) {
    this.text(value, x, y, style, true);
  }

  line(y: number, color = RULE, thickness = 0.75) {
    this.stream += `${color} RG ${thickness} w ${LEFT} ${y.toFixed(2)} m ${RIGHT} ${y.toFixed(2)} l S\n`;
  }

  box(x: number, y: number, width: number, height: number, color: string) {
    this.stream += `${color} rg ${x} ${y.toFixed(2)} ${width} ${height.toFixed(2)} re f\n`;
  }

  /** Puts these shapes behind everything drawn so far. */
  behind(draw: (page: Page) => void) {
    const back = new Page();
    draw(back);
    this.stream = back.stream + this.stream;
  }

  toString() {
    return this.stream;
  }
}

const cityLine = (place: { city: string | null; state: string | null; zip_code: string | null }) =>
  [place.city, [place.state, place.zip_code].filter(Boolean).join(' ')].filter(Boolean).join(', ');

function drawStub(data: PaystubData, madeOn: Date): string {
  const page = new Page();
  const { company, employee } = data;
  const half = WIDTH / 2 - 12;

  // Who is paying
  page.box(0, 780, 612, 12, CANARY);
  let y = 736;
  page.text(company.name, LEFT, y, { size: 18, bold: true, maxWidth: 360 });
  page.rightText('Pay stub', RIGHT, y, { size: 18, bold: true });
  const companyLines = [
    [company.address_line1, company.address_line2].filter(Boolean).join(', '),
    cityLine(company),
    company.ein ? `EIN ${company.ein}` : '',
  ].filter(Boolean);
  y -= 17;
  for (const line of companyLines) {
    page.text(line, LEFT, y, { size: 9.5, color: QUIET, maxWidth: 400 });
    y -= 13;
  }

  // Who is paid, and for when
  y -= 6;
  page.line(y);
  y -= 24;
  const middle = LEFT + WIDTH / 2 + 12;
  const top = y;
  page.text(`${employee.first_name} ${employee.last_name}`, LEFT, y, { size: 13, bold: true, maxWidth: half });
  const employeeLines = [
    employee.address_line1 || '',
    cityLine(employee),
    [
      employee.employee_id_number ? `Employee ID ${employee.employee_id_number}` : '',
      employee.department || '',
    ].filter(Boolean).join(', '),
    employee.ssn_last_four ? `SSN XXX-XX-${employee.ssn_last_four}` : '',
  ].filter(Boolean);
  y -= 16;
  for (const line of employeeLines) {
    page.text(line, LEFT, y, { size: 9.5, color: QUIET, maxWidth: half });
    y -= 13;
  }
  let dates = top;
  for (const [label, value] of [
    ['Pay date', day(data.pay_date)],
    ['Pay period', `${day(data.pay_period_start)} to ${day(data.pay_period_end)}`],
  ]) {
    page.text(label, middle, dates, { size: 9.5, color: QUIET });
    page.rightText(value, RIGHT, dates, { size: 9.5, bold: true });
    dates -= 16;
  }
  y = Math.min(y, dates);

  // The number people look for first
  y -= 56;
  page.box(LEFT, y, WIDTH, 54, CANARY);
  page.text('Take-home pay', LEFT + 16, y + 21, { size: 14, bold: true });
  page.rightText(money(data.net_pay), RIGHT - 16, y + 17, { size: 26, bold: true });

  // Everything that adds up to it
  y -= 32;
  const tableTop = y + 14;
  const heading = (title: string, withHours: boolean) => {
    page.text(title, LEFT, y, { size: 12, bold: true });
    if (withHours) {
      page.rightText('Hours', HOURS, y, { size: 9, color: QUIET });
      page.rightText('Rate', RATE, y, { size: 9, color: QUIET });
    }
    page.rightText('This check', CHECK, y, { size: 9, color: QUIET });
    page.rightText('This year', YEAR, y, { size: 9, color: QUIET });
    y -= 8;
    page.line(y, INK, 1.25);
    y -= 15;
  };
  const row = (label: string, amount: number, year?: number, hours?: number, rate?: number) => {
    page.text(label, LEFT, y);
    if (hours !== undefined) page.rightText(hours.toFixed(2), HOURS, y);
    if (rate !== undefined) page.rightText(money(rate), RATE, y);
    page.rightText(money(amount), CHECK, y);
    if (year !== undefined) page.rightText(money(year), YEAR, y);
    y -= 17;
  };
  const total = (label: string, amount: number, year?: number, size = 10) => {
    y += 5;
    page.line(y, INK, 0.75);
    y -= 5 + size;
    page.text(label, LEFT, y, { size, bold: true });
    page.rightText(money(amount), CHECK, y, { size, bold: true });
    if (year !== undefined) page.rightText(money(year), YEAR, y, { size, bold: true, maxWidth: YEAR - YEAR_LEFT - 4 });
  };

  const { year_lines: year } = data;
  /** A line that's left out when there's nothing in it, for this check or for the year. */
  const maybe = (label: string, field: keyof YearLines) => {
    if (data[field] > 0 || (year && year[field] > 0)) row(label, data[field], year?.[field]);
  };

  // Someone paid a fixed amount has no hours to show
  const paidByHour = data.regular_hours > 0;
  heading('Pay', paidByHour || data.overtime_hours > 0);
  row('Regular pay', data.regular_pay, year?.regular_pay, paidByHour ? data.regular_hours : undefined, paidByHour ? data.regular_rate : undefined);
  if (data.overtime_hours > 0 || data.overtime_pay > 0) {
    row('Overtime', data.overtime_pay, year?.overtime_pay, data.overtime_hours, data.overtime_rate);
  } else {
    maybe('Overtime', 'overtime_pay');
  }
  maybe('Bonus', 'bonus');
  maybe('Commission', 'commission');
  maybe('Other pay', 'other_earnings');
  total('Gross pay', data.gross_pay, data.ytd_gross_pay);

  y -= 34;
  heading('Taken out', false);
  row('Federal income tax', data.federal_tax, data.ytd_federal_tax);
  row('State income tax', data.state_tax, data.ytd_state_tax);
  row('Social Security', data.social_security, data.ytd_social_security);
  row('Medicare', data.medicare, data.ytd_medicare);
  maybe('Health insurance', 'health_insurance');
  maybe('Dental insurance', 'dental_insurance');
  maybe('Vision insurance', 'vision_insurance');
  maybe('401(k)', 'retirement_401k');
  maybe('Other deductions', 'other_deductions');
  // Take-home is what's left of gross, so the difference is all that was taken out
  const takenOut = data.ytd_net_pay > 0 && data.ytd_gross_pay >= data.ytd_net_pay ? data.ytd_gross_pay - data.ytd_net_pay : undefined;
  total('Total taken out', data.total_deductions, takenOut);

  y -= 34;
  page.line(y + 20, INK, 1.25);
  page.text('Take-home pay (net pay)', LEFT, y, { size: 12, bold: true });
  page.rightText(money(data.net_pay), CHECK, y, { size: 12, bold: true });
  page.rightText(money(data.ytd_net_pay), YEAR, y, { size: 12, bold: true, maxWidth: YEAR - YEAR_LEFT - 4 });

  // The year's column, tinted as it is in the app
  const tableBottom = y - 12;
  page.behind((back) => back.box(YEAR_LEFT, tableBottom, RIGHT - YEAR_LEFT, tableTop - tableBottom, TINT));

  page.text(`Questions about this stub? Ask ${company.name}.`, LEFT, 40, { size: 8.5, color: QUIET, maxWidth: 360 });
  page.rightText(`Made ${madeOn.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`, RIGHT, 40, { size: 8.5, color: QUIET });

  return page.toString();
}

export function generatePdfBytes(data: PaystubData, madeOn = new Date()): Uint8Array {
  const content = drawStub(data, madeOn);
  const title = escapeText(toWinAnsi(`Pay stub, ${data.employee.first_name} ${data.employee.last_name}, ${day(data.pay_date)}`));
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title (${title}) >>`,
  ];

  let pdf = '%PDF-1.4\n%âãÏÓ\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${offset.toString().padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF`;

  // Every character is one byte by now
  return Uint8Array.from(pdf, (char) => char.charCodeAt(0));
}
