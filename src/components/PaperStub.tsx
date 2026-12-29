import { useEffect, useRef } from 'react';
import type { StubFigures } from '@/lib/payday';
import { parsePayDate } from '@/lib/taxTables';

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (amount: number | null | undefined) => dollars.format(amount || 0);
/** How someone is paid, in a few words. */
export const payText = (person: { pay_rate: number | null; annual_salary: number | null }) =>
  person.annual_salary ? `${money(person.annual_salary)} a year` : person.pay_rate ? `${money(person.pay_rate)} an hour` : 'No pay rate yet';
export const shortDate = (date: string) =>
  parsePayDate(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** An amount that rolls to its new value and marks the row it sits in. */
export function Rolling({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useEffect(() => {
    const from = shown.current;
    if (from === value || !ref.current) return;
    if (calm()) {
      shown.current = value;
      ref.current.textContent = money(value);
      return;
    }
    ref.current.closest('.stub tr')?.animate([{ background: '#ffe88a' }, { background: 'transparent' }], 900);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, (now - start) / 450));
      shown.current = part === 1 ? value : from + (value - from) * (1 - (1 - part) ** 3);
      if (ref.current) ref.current.textContent = money(shown.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  // Only the first value is React's. The effect writes the rest, so the two never fight.
  const first = useRef(money(value));
  return <span ref={ref}>{first.current}</span>;
}

interface PaperStubProps {
  /** A new one makes the stub print again. */
  printKey: string;
  name: string;
  company: string;
  pay_period_start: string;
  pay_period_end: string;
  pay_date: string;
  figures: StubFigures;
  sample?: boolean;
  /** Shown in place of the state tax when it still has to be typed in. */
  stateTaxMissing?: boolean;
  /** Only gross pay, taxes and take-home, with the yearly column marked. */
  brief?: boolean;
}

export function PaperStub({ printKey, name, company, figures: stub, sample, stateTaxMissing, brief, ...dates }: PaperStubProps) {
  const year = stub.ytd_gross_pay - stub.ytd_net_pay;
  const lines: Array<{ label: string; now: number; year?: number; always?: boolean }> = brief ? [
    { label: 'Gross pay', now: stub.gross_pay, year: stub.ytd_gross_pay, always: true },
    { label: 'Taxes', now: stub.total_deductions, year, always: true },
  ] : [
    { label: stub.regular_hours === 0 && stub.regular_pay > 0 ? 'Salary' : `${stub.regular_hours} hours at ${money(stub.regular_rate)}`, now: stub.regular_pay, always: true },
    { label: `${stub.overtime_hours} overtime at ${money(stub.overtime_rate)}`, now: stub.overtime_pay },
    { label: 'Bonus', now: stub.bonus },
    { label: 'Commission', now: stub.commission },
    { label: 'Other earnings', now: stub.other_earnings },
    { label: 'Gross pay', now: stub.gross_pay, year: stub.ytd_gross_pay, always: true },
    { label: 'Federal tax', now: stub.federal_tax, year: stub.ytd_federal_tax, always: true },
    { label: 'State tax', now: stub.state_tax, year: stub.ytd_state_tax, always: true },
    { label: 'Social Security', now: stub.social_security, year: stub.ytd_social_security, always: true },
    { label: 'Medicare', now: stub.medicare, year: stub.ytd_medicare, always: true },
    { label: 'Health insurance', now: stub.health_insurance },
    { label: 'Dental insurance', now: stub.dental_insurance },
    { label: 'Vision insurance', now: stub.vision_insurance },
    { label: '401(k)', now: stub.retirement_401k },
    { label: 'Other deductions', now: stub.other_deductions },
  ];

  return (
    <div className="printer">
      <div className="slot" />
      <div className="out">
        <div className="stub" key={printKey}>
          <div className="border-b-2 border-foreground pb-3.5">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 truncate text-lg font-bold leading-tight">{name}</p>
              {sample && (
                <span className="-mb-2 -rotate-3 rounded-md border-2 border-pen px-2 py-0.5 text-sm font-bold text-pen">Sample</span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {company}<br />
              {shortDate(dates.pay_period_start)} to {shortDate(dates.pay_period_end)}, paid {shortDate(dates.pay_date)}
            </p>
          </div>
          <table className={brief ? 'by-year' : undefined}>
            <thead>
              <tr><th /><th>This check</th><th>This year</th></tr>
            </thead>
            <tbody>
              {lines.filter(({ now, always }) => always || now > 0).map(({ label, now, year }) => (
                <tr key={label.replace(/^[\d.]+ (hours|overtime).*/, '$1')}>
                  <td>{label}</td>
                  {label === 'State tax' && stateTaxMissing
                    ? <td colSpan={2} className="text-pen">You type this in</td>
                    : <><td><Rolling value={now} /></td><td>{year !== undefined && <Rolling value={year} />}</td></>}
                </tr>
              ))}
              <tr className="total">
                <td>Take-home</td>
                <td><Rolling value={stub.net_pay} /></td>
                <td><Rolling value={stub.ytd_net_pay} /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
