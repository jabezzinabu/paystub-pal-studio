// A payday entered in the app, turned into the same rows an uploaded spreadsheet gives. No screen code here, so it can be tested.
import { cents, payTotals, ytdFor, type SheetRow, type YtdPoint } from './payrollSheet';
import { frequencyFromDates } from './sheetTaxes';
import { parsePayDate, type FilingStatus, type PayFrequency } from './taxTables';

export interface Period {
  pay_period_start: string;
  pay_period_end: string;
  pay_date: string;
}

export interface PaydayPerson {
  id: string;
  first_name: string;
  last_name: string;
  state: string | null;
  pay_rate: number | null;
  annual_salary: number | null;
  pay_frequency: PayFrequency | null;
  filing_status: FilingStatus | null;
  state_allowances: number | null;
}

/** What someone types for one person. Text, so a box can be empty. */
export interface PaydayEntry {
  hours: string;
  /** Salary for this check, when it isn't the usual share of the year's. */
  salary: string;
  overtime_hours: string;
  overtime_rate: string;
  bonus: string;
  health_insurance: string;
  retirement_401k: string;
  other_deductions: string;
  state_tax: string;
  state_programs: string;
}

export const BLANK_ENTRY: PaydayEntry = {
  hours: '', salary: '', overtime_hours: '', overtime_rate: '', bonus: '',
  health_insurance: '', retirement_401k: '', other_deductions: '', state_tax: '', state_programs: '',
};

const DAY = 86400000;
const pad = (part: number) => String(part).padStart(2, '0');
export const toIso = (day: Date) => `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
const daysBetween = (from: string, to: string) =>
  Math.round((parsePayDate(to).getTime() - parsePayDate(from).getTime()) / DAY);
export function addDays(date: string, count: number): string {
  const day = parsePayDate(date);
  return toIso(new Date(day.getFullYear(), day.getMonth(), day.getDate() + count));
}

/** The last two whole weeks, paid the Friday after. A guess for a first payday, and easy to change. */
export function firstPeriod(today: Date): Period {
  const sunday = addDays(toIso(today), -(today.getDay() || 7));
  return { pay_period_start: addDays(sunday, -13), pay_period_end: sunday, pay_date: addDays(sunday, 5) };
}

/** The period after this one, paid the same number of days after it ends. Null when the dates don't show how often people are paid. */
export function nextPeriod(last: Period): Period | null {
  const start = addDays(last.pay_period_end, 1);
  const from = parsePayDate(start);
  const lastOfMonth = toIso(new Date(from.getFullYear(), from.getMonth() + 1, 0));
  const frequency = frequencyFromDates(last.pay_period_start, last.pay_period_end);
  if (!frequency) return null;
  const end = {
    weekly: () => addDays(start, 6),
    'bi-weekly': () => addDays(start, 13),
    'semi-monthly': () => (from.getDate() === 1 ? addDays(start, 14) : lastOfMonth),
    monthly: () => lastOfMonth,
  }[frequency]();
  return {
    pay_period_start: start,
    pay_period_end: end,
    pay_date: addDays(end, daysBetween(last.pay_period_end, last.pay_date)),
  };
}

/** The dates decide, since the tax tables go by how much time a check covers. */
export const frequencyFor = (period: Period, person?: PaydayPerson): PayFrequency | null =>
  frequencyFromDates(period.pay_period_start, period.pay_period_end) ?? person?.pay_frequency ?? null;

export function periodProblem({ pay_period_start: start, pay_period_end: end, pay_date: paid }: Period): string | null {
  if (!start || !end || !paid) return 'Fill in all three dates.';
  if (end < start) return 'The last day worked is before the first day.';
  if (daysBetween(start, end) > 31) return 'A pay period can’t be longer than a month.';
  if (paid < start) return 'The pay date is before the period starts.';
  return null;
}

const amount = (text: string) => {
  const value = Number(text);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

const CHECKS_A_YEAR: Record<PayFrequency, number> = { weekly: 52, 'bi-weekly': 26, 'semi-monthly': 24, monthly: 12 };

/** One check's share of a yearly salary. 0 when it isn't clear how often they're paid. */
export const salaryFor = (annual: number | null, frequency: PayFrequency | null) =>
  annual && frequency ? cents(annual / CHECKS_A_YEAR[frequency]) : 0;

/** The other way round, for a salary first seen on a spreadsheet. */
export const yearlySalary = (perCheck: number, frequency: PayFrequency | null) =>
  perCheck > 0 && frequency ? cents(perCheck * CHECKS_A_YEAR[frequency]) : null;

export const usualOvertimeRate = (rate: number | null) => cents((rate || 0) * 1.5);

/** Taxes are left blank for sheetTaxes.ts, apart from a state tax typed in. */
export function paydayRow(person: PaydayPerson, entry: PaydayEntry, period: Period, rowNumber: number): SheetRow {
  const overtimeHours = amount(entry.overtime_hours);
  const frequency = frequencyFor(period, person);
  const salaried = !!person.annual_salary;
  return {
    row_number: rowNumber,
    ...period,
    // Two people can share a name, so rows go by the employee's own record
    employee_id_number: person.id,
    first_name: person.first_name,
    last_name: person.last_name,
    email: '', ssn_last_four: '', address_line1: '', city: '', zip_code: '', department: '',
    state: person.state || '',
    pay_frequency: frequency,
    filing_status: person.filing_status,
    state_allowances: person.state_allowances,
    regular_hours: salaried ? 0 : amount(entry.hours),
    regular_rate: salaried ? 0 : person.pay_rate || 0,
    salary: !salaried ? 0 : entry.salary.trim() === '' ? salaryFor(person.annual_salary, frequency) : amount(entry.salary),
    overtime_hours: overtimeHours,
    overtime_rate: overtimeHours === 0 ? 0 : amount(entry.overtime_rate) || (salaried ? 0 : usualOvertimeRate(person.pay_rate)),
    bonus: amount(entry.bonus),
    commission: 0,
    health_insurance: amount(entry.health_insurance),
    dental_insurance: 0,
    vision_insurance: 0,
    retirement_401k: amount(entry.retirement_401k),
    other_deductions: amount(entry.other_deductions),
    federal_tax: null,
    state_tax: entry.state_tax.trim() === '' ? null : amount(entry.state_tax),
    state_programs: entry.state_programs.trim() === '' ? null : amount(entry.state_programs),
    social_security: null,
    medicare: null,
    ytd_gross_pay: null,
    ytd_federal_tax: null,
    ytd_state_tax: null,
    ytd_social_security: null,
    ytd_medicare: null,
  };
}

/** Everything a stub shows, as it's saved. The one place a row becomes a stub, so a preview always matches. */
export function stubFigures(row: SheetRow, earlier: YtdPoint[]) {
  const { regularPay, overtimePay, grossPay, totalDeductions, netPay } = payTotals(row);
  const { date: _date, ...ytd } = ytdFor(row, earlier);
  return {
    regular_hours: row.regular_hours,
    regular_rate: row.regular_rate,
    regular_pay: regularPay,
    overtime_hours: row.overtime_hours,
    overtime_rate: row.overtime_rate,
    overtime_pay: overtimePay,
    bonus: row.bonus,
    commission: row.commission,
    other_earnings: 0,
    gross_pay: grossPay,
    federal_tax: row.federal_tax,
    state_tax: row.state_tax,
    social_security: row.social_security,
    medicare: row.medicare,
    health_insurance: row.health_insurance,
    dental_insurance: row.dental_insurance,
    vision_insurance: row.vision_insurance,
    retirement_401k: row.retirement_401k,
    // Stubs have no line of their own for state programs
    other_deductions: cents(row.other_deductions + (row.state_programs || 0)),
    total_deductions: totalDeductions,
    net_pay: netPay,
    ...ytd,
  };
}

export type StubFigures = ReturnType<typeof stubFigures>;
