import { money, shortDate } from '@/components/PaperStub';
import { formLine, type YearTotals } from '@/lib/contractorPay';
import type { Method } from '@/lib/sayPayday';
import { WORDS } from '@/lib/sayWords';

interface PaymentRecordProps {
  printKey: string;
  name: string;
  company: string;
  paid_on: string;
  amount: number;
  method: Method | null;
  job: string | null;
  /** This year, with this payment in it. */
  year: number;
}

/** What a contractor gets in place of a pay stub. */
export function PaymentRecord({ printKey, name, company, paid_on, amount, method, job, year }: PaymentRecordProps) {
  return (
    <div className="printer print-me">
      <div className="slot" />
      <div className="out">
        <div className="stub" key={printKey}>
          <div className="border-b-2 border-foreground pb-3.5">
            <p className="truncate text-lg font-bold leading-tight">{name}</p>
            <p className="text-sm text-muted-foreground">{company}<br />Contractor payment, {shortDate(paid_on)}, {paid_on.slice(0, 4)}</p>
          </div>
          <table>
            <tbody>
              {job && <tr><td>For</td><td>{job}</td></tr>}
              {method && <tr><td>Paid with</td><td>{WORDS.en.methods[method]}</td></tr>}
              <tr><td>Paid in {paid_on.slice(0, 4)} so far</td><td>{money(year)}</td></tr>
              <tr className="total"><td>Paid</td><td>{money(amount)}</td></tr>
            </tbody>
          </table>
          <p className="-mt-4 pb-7 text-sm text-muted-foreground">{WORDS.en.noTaxes}</p>
        </div>
      </div>
    </div>
  );
}

/** Where a contractor's year stands against the 1099-NEC line. */
export function YearNote({ totals, year }: { totals: YearTotals; year: number }) {
  const line = formLine(year);
  return (
    <p className="text-sm text-muted-foreground">
      {totals.counts >= line
        ? `Over the ${money(line)} line, so plan on a 1099-NEC for ${year}.`
        : `A 1099-NEC is for ${money(line)} or more in a year.`}
      {year > 2026 && ' That was the 2026 figure, and the IRS may raise it.'}
      {totals.elsewhere > 0 && ` ${money(totals.elsewhere)} was paid by card or payment app. Those companies report it themselves, so it isn’t counted here.`}
      {' '}Ask your bookkeeper if they’re a corporation, which usually doesn’t get one.
    </p>
  );
}

