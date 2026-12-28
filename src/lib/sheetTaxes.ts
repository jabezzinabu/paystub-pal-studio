// Works out the taxes a payroll sheet leaves blank. No network or screen code here, so it can be tested.
import {
  TAX_FIELDS, cents, findPerson, payTotals, ytdFor,
  type SheetRow, type ValidationError, type YtdPoint,
} from './payrollSheet';
import { calculatePayrollTaxes, getSupportedStates } from './taxCalculator';
import { parsePayDate, type FilingStatus, type PayFrequency } from './taxTables';

/** What the app already knows about an employee. */
export interface PersonOnFile {
  id: string;
  first_name: string;
  last_name: string;
  employee_id_number: string | null;
  state: string | null;
  filing_status: FilingStatus | null;
  federal_allowances: number | null;
  state_allowances: number | null;
}

export interface TaxNote {
  message: string;
  rows: number[];
}

const needsTaxes = (row: SheetRow) => TAX_FIELDS.some((field) => row[field] === null);
export const anyNeedTaxes = (rows: SheetRow[]) => rows.some(needsTaxes);

const STATES = getSupportedStates();
/** Accepts "CA" or "California". */
const stateCode = (value: string) => {
  const text = value.trim().toLowerCase();
  return STATES.find(({ code, name }) => code.toLowerCase() === text || name.toLowerCase() === text)?.code ?? value.trim();
};

/** null when the dates don't show it, such as a first check that covers part of a period. */
export function frequencyFromDates(start: string, end: string): PayFrequency | null {
  const from = parsePayDate(start);
  const to = parsePayDate(end);
  const lastDay = new Date(to.getFullYear(), to.getMonth() + 1, 0).getDate();
  const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear();
  if (sameMonth && from.getDate() === 1 && to.getDate() === lastDay) return 'monthly';
  if (sameMonth && from.getDate() === 1 && to.getDate() === 15) return 'semi-monthly';
  if (sameMonth && from.getDate() === 16 && to.getDate() === lastDay) return 'semi-monthly';
  const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
  if (days === 7) return 'weekly';
  if (days === 14) return 'bi-weekly';
  return null;
}

/**
 * Fills in blank taxes, oldest check first, so yearly limits such as Social Security's are followed.
 * An amount typed on the sheet always stays. Rows come back in the order they were given.
 */
export function workOutTaxes(
  rows: SheetRow[],
  onFile: PersonOnFile[],
  history: Map<string, YtdPoint[]>
): { rows: SheetRow[]; errors: ValidationError[]; notes: TaxNote[] } {
  const filled = [...rows];
  const errors: ValidationError[] = [];
  const notes = new Map<string, number[]>();

  // Everyone on the sheet, with the checks already seen for them this year
  const people: { row: SheetRow; known?: PersonOnFile; earlier: YtdPoint[] }[] = [];
  const personOfRow = rows.map((row) => {
    const index = findPerson(row, people.map((person) => person.row));
    if (index !== -1) return people[index];
    const known = onFile[findPerson(row, onFile)];
    const person = { row, known, earlier: known ? history.get(known.id) || [] : [] };
    people.push(person);
    return person;
  });

  const order = rows.map((_, index) => index).sort((a, b) => rows[a].pay_date.localeCompare(rows[b].pay_date));
  for (const index of order) {
    const row = rows[index];
    const person = personOfRow[index];
    let done = row;

    if (needsTaxes(row)) {
      const fail = (field: string, message: string) => errors.push({ row: row.row_number, field, message });
      const note = (message: string) => notes.set(message, [...(notes.get(message) || []), row.row_number]);
      const { known } = person;

      const state = stateCode(row.state || known?.state || '');
      const payFrequency = row.pay_frequency ?? frequencyFromDates(row.pay_period_start, row.pay_period_end);
      if (!state) fail('state', 'Add the state, or type in the taxes');
      if (!payFrequency) fail('pay_frequency', 'Add the pay frequency. The pay period dates do not show it');
      if (!state || !payFrequency) continue;

      const { grossPay } = payTotals(row);
      const ytdBefore = row.ytd_gross_pay !== null
        ? Math.max(0, cents(row.ytd_gross_pay - grossPay))
        : cents(ytdFor(row, person.earlier).ytd_gross_pay - grossPay);

      let taxes: ReturnType<typeof calculatePayrollTaxes>;
      try {
        taxes = calculatePayrollTaxes({
          grossPay,
          payFrequency,
          filingStatus: row.filing_status ?? known?.filing_status ?? 'single',
          state,
          federalAllowances: known?.federal_allowances ?? 0,
          stateAllowances: row.state_allowances ?? known?.state_allowances ?? 0,
          ytdGrossPay: ytdBefore,
          payDate: parsePayDate(row.pay_date),
          preTaxDeductions: Math.min(row.retirement_401k, grossPay),
        });
      } catch (error) {
        fail('pay_date', error instanceof Error ? error.message : 'The taxes could not be worked out');
        continue;
      }

      if (row.state_tax === null && taxes.stateTax === null) {
        fail('state_tax', taxes.stateNotes[0]);
        continue;
      }

      done = {
        ...row,
        federal_tax: row.federal_tax ?? taxes.federalTax,
        state_tax: row.state_tax ?? taxes.stateTax,
        state_programs: row.state_programs ?? taxes.statePrograms ?? 0,
        social_security: row.social_security ?? taxes.socialSecurity,
        medicare: row.medicare ?? taxes.medicare,
      };

      // The sheet has no Local Tax column, and an amount already typed in needs no reminder.
      const typedIn = taxes.stateTax === null && taxes.statePrograms !== null;
      taxes.stateNotes.slice(typedIn ? 1 : 0).forEach((message) => note(message.replace('under Local Tax', 'to Other Deductions')));
      if (!row.filing_status && !known?.filing_status) note('No filing status was given, so Single was used.');
      if (row.retirement_401k > 0) {
        note('The 401(k) amount was taken off before income tax. For a Roth 401(k), type in the federal and state tax.');
      }
      if (row.health_insurance + row.dental_insurance + row.vision_insurance > 0) {
        note('Insurance was taken off after tax. If your plan is pre-tax, type in the taxes.');
      }
      if (row.state_programs === null && done.state_programs > 0 && row.other_deductions > 0) {
        note('Check that Other Deductions does not already include the state programs.');
      }
      filled[index] = done;
    }

    person.earlier = [...person.earlier, ytdFor(done, person.earlier)];
  }

  return {
    rows: filled,
    errors: errors.sort((a, b) => a.row - b.row),
    notes: [...notes].map(([message, noteRows]) => ({ message, rows: noteRows.sort((a, b) => a - b) })),
  };
}
