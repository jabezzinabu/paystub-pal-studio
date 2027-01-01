import { Link } from 'react-router-dom';
import { money } from '@/components/PaperStub';
import { useContractorPayments, useContractors } from '@/hooks/useContractors';
import { formLine, yearTotals } from '@/lib/contractorPay';

/** Everyone paid on a 1099, and what January will need from each. */
export function ContractorList() {
  const contractors = useContractors();
  const payments = useContractorPayments();
  const year = new Date().getFullYear();
  // Last year's forms are made in January, so last year still matters then
  const formYears = new Date().getMonth() < 2 ? [year - 1, year] : [year];
  if (contractors.isError || payments.isError) return <p className="mt-10 text-muted-foreground">Contractors didn’t load. Try again in a minute.</p>;
  if (!contractors.data || !payments.data) return null;

  return (
    <section className="mt-12">
      <h2 className="text-2xl font-extrabold tracking-tight">Contractors</h2>
      {contractors.data.length === 0 ? (
        <p className="mt-2 text-lg text-muted-foreground">
          People you pay on a 1099. <Link className="font-semibold text-pen hover:underline" to="/say">Say who you paid</Link> and they’re added here.
        </p>
      ) : (
        <ul className="mt-3 border-b">
          {contractors.data.map((one) => {
            const totals = yearTotals(payments.data, one.id, year);
            const forms = formYears.filter((each) => yearTotals(payments.data, one.id, each).counts >= formLine(each));
            return (
              <li key={one.id}>
                <Link to={`/contractors/${one.id}`} className="-mx-3 flex min-h-[4.5rem] items-center justify-between gap-4 border-t px-3 py-2 transition hover:bg-accent">
                  <span className="min-w-0">
                    <span className="block truncate text-lg font-bold">{one.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {one.has_w9 ? 'W-9 on file' : <span className="font-semibold text-destructive">No W-9 yet</span>}
                      {forms.length > 0 && `, plan on a 1099-NEC for ${forms.join(' and ')}`}
                      {!one.is_active && ', off payday'}
                    </span>
                  </span>
                  <span className="text-right text-lg font-bold">{money(totals.paid)}<span className="block text-sm font-normal text-muted-foreground">in {year}</span></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
