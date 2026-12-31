import { money } from '@/components/PaperStub';
import { taxesDue } from '@/lib/taxesDue';

/** After a payday, the question is how much money to hold back for taxes. */
export function TaxesDue({ stubs }: { stubs: Parameters<typeof taxesDue>[0] }) {
  const due = taxesDue(stubs);
  const rows: Array<[string, number]> = [
    ['Federal income tax from checks', due.federalWithheld],
    ['Social Security and Medicare from checks', due.ficaWithheld],
    ['Your matching share', due.ficaMatch],
  ];
  return (
    <section className="my-5 max-w-lg rounded-lg border border-foreground p-4" aria-label="Taxes to set aside">
      <h2 className="text-lg font-extrabold">Set aside for taxes</h2>
      <dl className="mt-2">
        {rows.map(([name, amount]) => (
          <div key={name} className="flex justify-between gap-4 py-0.5 text-muted-foreground"><dt>{name}</dt><dd>{money(amount)}</dd></div>
        ))}
        <div className="mt-1 flex justify-between gap-4 border-t pt-2 text-lg font-bold"><dt>For the IRS</dt><dd>{money(due.federal)}</dd></div>
        {due.state > 0 && <div className="flex justify-between gap-4 text-lg font-bold"><dt>For the state</dt><dd>{money(due.state)}</dd></div>}
      </dl>
      <p className="mt-2 text-sm text-muted-foreground">Unemployment taxes and state programs are not included. You or your bookkeeper send the money.</p>
    </section>
  );
}
