// Money paid to contractors, added up by the year it was paid. No screen code, so it can be tested.
import { cents } from './payrollSheet';
import type { Lang, Method } from './sayPayday';

export interface PaymentLike {
  contractor_id: string;
  paid_on: string;
  amount: number;
  method: Method | null;
}

/** Card companies and payment apps report these themselves, on a 1099-K, so they stay off a 1099-NEC. Zelle and banks don't. */
// Source: IRS Instructions for Forms 1099-MISC and 1099-NEC, 2026
export const REPORTED_ELSEWHERE: Method[] = ['card', 'app'];

/** The yearly total that calls for a 1099-NEC. It was $600 before 2026, and the IRS may raise it for inflation from 2027. */
export const formLine = (year: number) => (year < 2026 ? 600 : 2000);

export interface YearTotals {
  paid: number;
  /** The part that counts toward a 1099-NEC. */
  counts: number;
  /** Paid by card or payment app. */
  elsewhere: number;
}

export function yearTotals(payments: PaymentLike[], contractorId: string, year: number): YearTotals {
  const mine = payments.filter((one) => one.contractor_id === contractorId && one.paid_on.startsWith(`${year}-`));
  const sum = (list: PaymentLike[]) => cents(list.reduce((total, one) => total + one.amount, 0));
  const elsewhere = mine.filter((one) => one.method && REPORTED_ELSEWHERE.includes(one.method));
  return { paid: sum(mine), elsewhere: sum(elsewhere), counts: cents(sum(mine) - sum(elsewhere)) };
}

/** A text to copy. It never asks for a Social Security number by text. */
export function w9Text(name: string, company: string, language: Lang): string {
  const first = name.trim().split(/\s+/)[0];
  // "Sample Crew Co." already ends the sentence
  const from = company.trim().replace(/\.$/, '');
  return language === 'es'
    ? `Hola ${first}, soy de ${from}. Necesito tu formulario W-9 para mis impuestos. Está en irs.gov/FormW9. Llénalo, fírmalo y dámelo en persona. Por favor, no mandes tu número de Seguro Social por mensaje. ¡Gracias!`
    : `Hi ${first}, it’s ${from}. I need a W-9 from you for my tax records. It’s at irs.gov/FormW9. Please fill it out, sign it and hand it to me in person. Please don’t text your Social Security number. Thank you!`;
}
