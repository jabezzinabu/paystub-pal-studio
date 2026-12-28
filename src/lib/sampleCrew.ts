// The made-up crew on the public page. It runs through the same tax code as a real payroll.
import { calculatePayrollTaxes } from './taxCalculator';
import { parsePayDate } from './taxTables';

export interface SampleWorker {
  name: string;
  hours: number;
  rate: number;
}

export const SAMPLE_CREW: SampleWorker[] = [
  { name: 'Dana Reyes', hours: 80, rate: 22 },
  { name: 'Marcus Webb', hours: 72, rate: 19.5 },
  { name: 'Ines Okafor', hours: 64, rate: 18 },
  { name: 'Theo Lindqvist', hours: 38.5, rate: 18 },
];

export const SAMPLE_PERIOD = { start: 'Jan 4', end: 'Jan 17, 2027', payDate: '2027-01-22', payDateLabel: 'Jan 22, 2027' };
export const MAX_HOURS = 80;

export interface SampleStub extends SampleWorker {
  gross: number;
  federal: number;
  /** null where the app asks the employer to type the state tax in. */
  state: number | null;
  statePrograms: number;
  socialSecurity: number;
  medicare: number;
  taxes: number;
  net: number;
}

const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Keeps typed hours to a normal two-week period, without overtime. */
export function toHours(text: string): number {
  const hours = Number(text);
  return Number.isFinite(hours) ? Math.min(MAX_HOURS, Math.max(0, hours)) : 0;
}

export function sampleStub(worker: SampleWorker, state: string): SampleStub {
  const gross = cents(worker.hours * worker.rate);
  const result = calculatePayrollTaxes({
    grossPay: gross,
    payFrequency: 'bi-weekly',
    filingStatus: 'single',
    state,
    federalAllowances: 0,
    stateAllowances: 0,
    ytdGrossPay: 0,
    payDate: parsePayDate(SAMPLE_PERIOD.payDate),
  });
  const statePrograms = result.statePrograms ?? 0;
  const taxes = cents(
    result.federalTax + (result.stateTax ?? 0) + statePrograms + result.socialSecurity + result.medicare
  );
  return {
    ...worker,
    gross,
    federal: result.federalTax,
    state: result.stateTax,
    statePrograms,
    socialSecurity: result.socialSecurity,
    medicare: result.medicare,
    taxes,
    net: cents(gross - taxes),
  };
}
