// Turns an uploaded payroll sheet into stubs. No network or screen code here, so it can be tested.
import * as XLSX from 'xlsx';
import type { FilingStatus, PayFrequency } from './taxTables';

const TEXT_FIELDS = [
  'employee_id_number', 'first_name', 'last_name', 'email', 'ssn_last_four',
  'address_line1', 'city', 'state', 'zip_code', 'department',
] as const;
const DATE_FIELDS = ['pay_period_start', 'pay_period_end', 'pay_date'] as const;
const REQUIRED_AMOUNTS = ['regular_hours', 'regular_rate'] as const;
/** Left blank, these are worked out by sheetTaxes.ts. */
export const TAX_FIELDS = ['federal_tax', 'state_tax', 'social_security', 'medicare'] as const;
const OPTIONAL_AMOUNTS = [
  'salary', 'overtime_hours', 'overtime_rate', 'bonus', 'commission', 'health_insurance',
  'dental_insurance', 'vision_insurance', 'retirement_401k', 'other_deductions',
] as const;
const YTD_FIELDS = [
  'ytd_gross_pay', 'ytd_federal_tax', 'ytd_state_tax', 'ytd_social_security', 'ytd_medicare',
] as const;

type TextField = (typeof TEXT_FIELDS)[number];
type DateField = (typeof DATE_FIELDS)[number];
type AmountField = (typeof REQUIRED_AMOUNTS)[number] | (typeof OPTIONAL_AMOUNTS)[number];
export type TaxField = (typeof TAX_FIELDS)[number];
type YtdField = (typeof YTD_FIELDS)[number];

/** Tax and YTD columns are null when the sheet leaves them blank, so they can be worked out instead. */
export type SheetRow = Record<TextField | DateField, string> &
  Record<AmountField, number> &
  Record<TaxField | 'state_programs' | 'state_allowances' | YtdField, number | null> & {
    /** Where it is in the spreadsheet. */
    row_number: number;
    pay_frequency: PayFrequency | null;
    filing_status: FilingStatus | null;
  };

const PAY_FREQUENCIES: Record<string, PayFrequency> = {
  weekly: 'weekly',
  biweekly: 'bi-weekly',
  everytwoweeks: 'bi-weekly',
  semimonthly: 'semi-monthly',
  twiceamonth: 'semi-monthly',
  monthly: 'monthly',
};
const FILING_STATUSES: Record<string, FilingStatus> = {
  single: 'single',
  marriedfilingjointly: 'married_filing_jointly',
  marriedfilingseparately: 'married_filing_separately',
  headofhousehold: 'head_of_household',
};

export interface ValidationError {
  row: number;
  field: string;
  message: string;
}

const FIELD_MAP: Record<string, string> = {
  'employee id': 'employee_id_number',
  'ssn last 4': 'ssn_last_four',
  'address line 1': 'address_line1',
  'hourly rate': 'regular_rate',
  'salary this check': 'salary',
  '401(k)': 'retirement_401k',
};

const label = (field: string) => field.replace(/_/g, ' ');
const isBlank = (value: unknown) => value === undefined || value === null || String(value).trim() === '';
const letters = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '');
export const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function toDate(value: unknown): string {
  if (isBlank(value)) return '';
  if (typeof value === 'number') {
    // Excel date serial number
    const date = XLSX.SSF.parse_date_code(value);
    return `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`;
  }
  const text = String(value).trim();
  const american = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return american ? `${american[3]}-${american[1].padStart(2, '0')}-${american[2].padStart(2, '0')}` : text;
}

function toText(field: string, value: unknown): string {
  if (isBlank(value)) return '';
  const text = String(value).trim();
  // Spreadsheets drop leading zeros from numbers
  if (typeof value === 'number' && field === 'ssn_last_four') return text.padStart(4, '0');
  if (typeof value === 'number' && field === 'zip_code') return text.padStart(5, '0');
  return text;
}

/** null when blank, NaN when it isn't a number. */
function toAmount(value: unknown): number | null {
  if (isBlank(value)) return null;
  return Number(String(value).replace(/[,$\s]/g, ''));
}

export function readSheet(cells: unknown[][]): { rows: SheetRow[]; errors: ValidationError[] } {
  const headers = (cells[0] || []).map((header) => {
    const name = String(header ?? '').trim().toLowerCase();
    return FIELD_MAP[name] || name.replace(/\s+/g, '_');
  });
  const errors: ValidationError[] = [];
  const rows: SheetRow[] = [];

  cells.slice(1).forEach((cellsInRow, index) => {
    if (!cellsInRow.some((cell) => !isBlank(cell))) return;
    const rowNumber = index + 2; // the header is row 1
    const raw = (field: string) => {
      const column = headers.indexOf(field);
      return column === -1 ? undefined : cellsInRow[column];
    };
    const fail = (field: string, message: string) => errors.push({ row: rowNumber, field, message });
    const row: Record<string, string | number | null> = { row_number: rowNumber };

    TEXT_FIELDS.forEach((field) => { row[field] = toText(field, raw(field)); });
    (['first_name', 'last_name'] as const).forEach((field) => {
      if (!row[field]) fail(field, `Missing required field: ${label(field)}`);
    });

    DATE_FIELDS.forEach((field) => {
      const value = toDate(raw(field));
      row[field] = value;
      if (!value) fail(field, `Missing required field: ${label(field)}`);
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        fail(field, `Invalid date format for ${label(field)}. Use 2027-01-22 or 1/22/2027`);
      }
    });

    const frequency = toText('pay_frequency', raw('pay_frequency'));
    row.pay_frequency = PAY_FREQUENCIES[letters(frequency)] ?? null;
    if (frequency && !row.pay_frequency) {
      fail('pay_frequency', 'Pay frequency must be Weekly, Bi-weekly, Semi-monthly or Monthly');
    }
    const status = toText('filing_status', raw('filing_status'));
    row.filing_status = FILING_STATUSES[letters(status)] ?? null;
    if (status && !row.filing_status) {
      fail('filing_status', 'Filing status must be Single, Married filing jointly, Married filing separately or Head of household');
    }

    // Someone on a salary has no hours or rate to give
    const salaried = Number(toAmount(raw('salary'))) > 0;
    const keepBlank: readonly string[] = [...TAX_FIELDS, 'state_programs', 'state_allowances', ...YTD_FIELDS];
    [...REQUIRED_AMOUNTS, ...OPTIONAL_AMOUNTS, ...keepBlank].forEach((field) => {
      const value = toAmount(raw(field));
      const required = !salaried && (REQUIRED_AMOUNTS as readonly string[]).includes(field);
      if (value === null && required) {
        fail(field, `Missing required field: ${label(field)}. Enter 0 if there is none`);
      } else if (Number.isNaN(value)) {
        fail(field, `${label(field)} is not a number`);
      }
      row[field] = value === null || Number.isNaN(value) ? (keepBlank.includes(field) ? null : 0) : value;
    });

    if (salaried && Number(row.regular_hours) > 0 && Number(row.regular_rate) > 0) {
      fail('salary', 'Give hours and a rate or a salary, not both');
    }
    if (Number(row.overtime_hours) > 0 && !row.overtime_rate) {
      fail('overtime_rate', 'Overtime hours need an overtime rate');
    }
    rows.push(row as unknown as SheetRow);
  });

  return { rows, errors };
}

export function payTotals(row: SheetRow) {
  const regularPay = cents(row.regular_hours * row.regular_rate + row.salary);
  const overtimePay = cents(row.overtime_hours * row.overtime_rate);
  const grossPay = cents(regularPay + overtimePay + row.bonus + row.commission);
  const totalDeductions = cents(
    row.federal_tax + row.state_tax + row.social_security + row.medicare + (row.state_programs || 0) +
    row.health_insurance + row.dental_insurance + row.vision_insurance +
    row.retirement_401k + row.other_deductions
  );
  return { regularPay, overtimePay, grossPay, totalDeductions, netPay: cents(grossPay - totalDeductions) };
}

interface Person {
  first_name: string;
  last_name: string;
  employee_id_number?: string | null;
}

/**
 * Finds the one person a row is about: by employee ID, or by name when only one person has it
 * and the IDs don't disagree. Returns -1 when nobody fits, so a new employee is made.
 */
export function findPerson(row: Person, people: Person[]): number {
  const id = row.employee_id_number?.trim();
  if (id) {
    const byId = people.findIndex((person) => person.employee_id_number?.trim() === id);
    if (byId !== -1) return byId;
  }
  const name = (person: Person) => `${person.first_name} ${person.last_name}`.trim().toLowerCase();
  const sameName = people
    .map((person, index) => ({ person, index }))
    .filter(({ person }) => name(person) === name(row) && !(id && person.employee_id_number?.trim()));
  return sameName.length === 1 ? sameName[0].index : -1;
}

export interface YtdPoint {
  date: string;
  ytd_gross_pay: number;
  ytd_federal_tax: number;
  ytd_state_tax: number;
  ytd_social_security: number;
  ytd_medicare: number;
  ytd_net_pay: number;
}

/** Year to date for a row. A column filled in on the sheet wins; a blank one adds this check to the last one. */
export function ytdFor(row: SheetRow, earlier: YtdPoint[]): YtdPoint {
  const { grossPay, netPay, totalDeductions } = payTotals(row);
  const last = earlier
    .filter((point) => point.date < row.pay_date && point.date.slice(0, 4) === row.pay_date.slice(0, 4))
    .reduce<YtdPoint | null>((latest, point) => (!latest || point.date > latest.date ? point : latest), null);

  const ytd = {
    ytd_gross_pay: row.ytd_gross_pay ?? cents((last?.ytd_gross_pay || 0) + grossPay),
    ytd_federal_tax: row.ytd_federal_tax ?? cents((last?.ytd_federal_tax || 0) + row.federal_tax),
    ytd_state_tax: row.ytd_state_tax ?? cents((last?.ytd_state_tax || 0) + row.state_tax),
    ytd_social_security: row.ytd_social_security ?? cents((last?.ytd_social_security || 0) + row.social_security),
    ytd_medicare: row.ytd_medicare ?? cents((last?.ytd_medicare || 0) + row.medicare),
  };
  const taxesNow = row.federal_tax + row.state_tax + row.social_security + row.medicare;
  const ytdNet = last || row.ytd_gross_pay === null
    ? (last?.ytd_net_pay || 0) + netPay
    // No earlier stub here: all that's known is the sheet's taxes and this check's other deductions.
    : ytd.ytd_gross_pay - ytd.ytd_federal_tax - ytd.ytd_state_tax - ytd.ytd_social_security -
      ytd.ytd_medicare - (totalDeductions - taxesNow);
  return { date: row.pay_date, ...ytd, ytd_net_pay: cents(ytdNet) };
}
