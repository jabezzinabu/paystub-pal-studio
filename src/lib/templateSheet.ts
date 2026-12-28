// The payroll spreadsheet: blank, or already filled in with the crew for the next payday.
import * as XLSX from 'xlsx';
import { parsePayDate } from './taxTables';

export interface TemplateColumn {
  field: string;
  label: string;
  required: boolean;
  example: string;
}

const column = (field: string, label: string, example = '', required = false): TemplateColumn =>
  ({ field, label, required, example });

/** What most small employers need. */
export const SHORT_COLUMNS: TemplateColumn[] = [
  column('first_name', 'First Name', 'Dana', true),
  column('last_name', 'Last Name', 'Reyes', true),
  column('state', 'State', 'TX'),
  column('filing_status', 'Filing Status', 'Single'),
  column('pay_frequency', 'Pay Frequency', 'Bi-weekly'),
  column('pay_period_start', 'Pay Period Start', '2027-01-04', true),
  column('pay_period_end', 'Pay Period End', '2027-01-17', true),
  column('pay_date', 'Pay Date', '2027-01-22', true),
  column('regular_hours', 'Regular Hours', '80', true),
  column('regular_rate', 'Hourly Rate', '22.00', true),
  column('overtime_hours', 'Overtime Hours', '5'),
  column('overtime_rate', 'Overtime Rate', '33.00'),
];

/** Everything the app can read. */
export const ALL_COLUMNS: TemplateColumn[] = [
  column('employee_id_number', 'Employee ID', '101'),
  ...SHORT_COLUMNS.slice(0, 2),
  column('email', 'Email', 'dana@company.com'),
  column('ssn_last_four', 'SSN Last 4', '1234'),
  column('address_line1', 'Address Line 1', '123 Main St'),
  column('city', 'City', 'Plano'),
  SHORT_COLUMNS[2],
  column('zip_code', 'ZIP Code', '75023'),
  column('department', 'Department', 'Cleaning'),
  SHORT_COLUMNS[3],
  column('state_allowances', 'State Allowances', '0'),
  ...SHORT_COLUMNS.slice(4),
  column('bonus', 'Bonus', '100.00'),
  column('commission', 'Commission', '0'),
  column('federal_tax', 'Federal Tax'),
  column('state_tax', 'State Tax'),
  column('state_programs', 'State Programs'),
  column('social_security', 'Social Security'),
  column('medicare', 'Medicare'),
  column('health_insurance', 'Health Insurance', '50.00'),
  column('dental_insurance', 'Dental Insurance', '10.00'),
  column('vision_insurance', 'Vision Insurance', '5.00'),
  column('retirement_401k', '401(k)', '50.00'),
  column('other_deductions', 'Other Deductions', '0'),
  column('ytd_gross_pay', 'YTD Gross Pay'),
  column('ytd_federal_tax', 'YTD Federal Tax'),
  column('ytd_state_tax', 'YTD State Tax'),
  column('ytd_social_security', 'YTD Social Security'),
  column('ytd_medicare', 'YTD Medicare'),
];

export const TAX_TIPS = [
  'Leave Federal Tax, State Tax, State Programs, Social Security and Medicare blank and the app works them out. An amount you type always stays, so enter 0 if there is none.',
  'State tax follows the State column. If someone works in a different state from where they live, type in their state tax.',
  'State tax is worked out for 2027 pay dates only. Type it in for Connecticut, Hawaii and Maryland.',
  'State Programs is what the state takes for disability or paid leave. It is added to Other Deductions on the stub.',
  'YTD columns can stay blank if earlier checks this year were made here. Otherwise enter the totals including this check.',
];

/** What's needed about a person to fill in their row. */
export interface CrewMember {
  id: string;
  employee_id_number: string | null;
  first_name: string;
  last_name: string;
  state: string | null;
  filing_status: string | null;
  pay_frequency: string | null;
  pay_rate: number | null;
  is_active: boolean | null;
}

export interface LastStub {
  employee_id: string;
  pay_period_start: string;
  pay_period_end: string;
  pay_date: string;
  overtime_rate: number;
}

const DAY = 86400000;
const days = (from: string, to: string) => Math.round((parsePayDate(to).getTime() - parsePayDate(from).getTime()) / DAY);
function addDays(date: string, count: number): string {
  const day = parsePayDate(date);
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + count);
  return [next.getFullYear(), next.getMonth() + 1, next.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

/** The period after this one. Null unless it's one or two whole weeks, since other lengths can't just be moved on. */
export function nextPeriod(last: LastStub): Pick<LastStub, 'pay_period_start' | 'pay_period_end' | 'pay_date'> | null {
  const length = days(last.pay_period_start, last.pay_period_end) + 1;
  if (length !== 7 && length !== 14) return null;
  return {
    pay_period_start: addDays(last.pay_period_start, length),
    pay_period_end: addDays(last.pay_period_end, length),
    pay_date: addDays(last.pay_date, length),
  };
}

const words = (value: string | null) =>
  (value || '').replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase());

/** One row for each active employee. Hours stay blank, because those change every payday. */
export function crewRows(columns: TemplateColumn[], crew: CrewMember[], stubs: LastStub[]): string[][] {
  // Everyone gets the same dates, moved on from the most recent payday
  const latest = stubs.reduce<LastStub | null>((last, stub) => (!last || stub.pay_date > last.pay_date ? stub : last), null);
  const period = latest && nextPeriod(latest);
  return crew.filter((person) => person.is_active !== false).map((person) => {
    const own = stubs.filter((stub) => stub.employee_id === person.id)
      .reduce<LastStub | null>((last, stub) => (!last || stub.pay_date > last.pay_date ? stub : last), null);
    const known: Record<string, string> = {
      employee_id_number: person.employee_id_number || '',
      first_name: person.first_name,
      last_name: person.last_name,
      state: person.state || '',
      filing_status: words(person.filing_status),
      pay_frequency: words(person.pay_frequency),
      regular_rate: person.pay_rate ? person.pay_rate.toFixed(2) : '',
      overtime_rate: own && own.overtime_rate > 0 ? own.overtime_rate.toFixed(2) : '',
      pay_period_start: period?.pay_period_start || '',
      pay_period_end: period?.pay_period_end || '',
      pay_date: period?.pay_date || '',
    };
    return columns.map(({ field }) => known[field] || '');
  });
}

function instructions(columns: TemplateColumn[]) {
  return XLSX.utils.aoa_to_sheet([
    ['How to fill in the Payroll sheet'],
    ['One row for each employee. Dates can be 2027-01-22 or 1/22/2027.'],
    [''],
    ['Column', 'Example', 'Needed?'],
    ...columns.map(({ label, example, required }) => [label, example, required ? 'Yes' : 'Optional']),
    [''],
    ...TAX_TIPS.map((tip) => [tip]),
  ]);
}

function saveCsv(sheet: XLSX.WorkSheet, name: string) {
  const url = URL.createObjectURL(new Blob([XLSX.utils.sheet_to_csv(sheet)], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** The examples sit on their own sheet, so an example person can never end up with a stub. */
export function downloadTemplate(columns: TemplateColumn[], rows: string[][] = [], format: 'xlsx' | 'csv' = 'xlsx') {
  // The ID keeps two people with the same name apart, so it comes along when someone has one
  const sheet = XLSX.utils.aoa_to_sheet([columns.map(({ label }) => label), ...rows]);
  const name = rows.length > 0 ? 'next_payday' : 'payroll_template';
  if (format === 'csv') return saveCsv(sheet, `${name}.csv`);
  sheet['!cols'] = columns.map(() => ({ wch: 18 }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Payroll');
  XLSX.utils.book_append_sheet(book, instructions(columns), 'How to fill it in');
  XLSX.writeFile(book, `${name}.xlsx`);
}

/** The short sheet with the crew on it, plus the ID column when anyone has an ID. */
export function downloadCrewSheet(crew: CrewMember[], stubs: LastStub[]) {
  const columns = crew.some((person) => person.employee_id_number) ? [ALL_COLUMNS[0], ...SHORT_COLUMNS] : SHORT_COLUMNS;
  downloadTemplate(columns, crewRows(columns, crew, stubs));
}
