import { useMemo, useState } from 'react';
import { TaxesDue } from '@/components/TaxesDue';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Loader2, Mic, UserPlus } from 'lucide-react';
import { AddPerson } from '@/components/AddPerson';
import { HoursBox, SalaryBox } from '@/components/HoursBox';
import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { PaperStub, Rolling, money, payText, shortDate } from '@/components/PaperStub';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCompany } from '@/hooks/useCompany';
import { useDownloadZip } from '@/hooks/useDownloadZip';
import { useEmployees, type Employee } from '@/hooks/useEmployees';
import { useMakeStubs } from '@/hooks/useMakeStubs';
import { fetchYtdHistory, usePaystubs } from '@/hooks/usePaystubs';
import { useToast } from '@/hooks/use-toast';
import {
  BLANK_ENTRY, firstPeriod, frequencyFor, nextPeriod, paydayRow, periodProblem, salaryFor, stubFigures, usualOvertimeRate,
  type PaydayEntry, type Period,
} from '@/lib/payday';
import { payTotals } from '@/lib/payrollSheet';
import { sampleFigures, SAMPLE_CREW } from '@/lib/sampleCrew';
import { workOutTaxes } from '@/lib/sheetTaxes';
import { cn } from '@/lib/utils';

const HOW_OFTEN = {
  weekly: 'every week',
  'bi-weekly': 'every two weeks',
  'semi-monthly': 'twice a month',
  monthly: 'once a month',
};

const EXTRAS: Array<[keyof PaydayEntry, string]> = [
  ['overtime_hours', 'Overtime hours'],
  ['overtime_rate', 'Overtime rate'],
  ['bonus', 'Bonus'],
  ['retirement_401k', '401(k)'],
  ['health_insurance', 'Health insurance'],
  ['other_deductions', 'Other deductions'],
  ['state_programs', 'State programs'],
];

export default function Payday() {
  const { data: company } = useCompany();
  const { data: employees, isLoading: crewLoading } = useEmployees();
  const { data: stubs, isLoading: stubsLoading } = usePaystubs();
  const [adding, setAdding] = useState(false);
  const crew = (employees || []).filter((person) => person.is_active !== false);

  if (crewLoading || stubsLoading || !company) return <DashboardLayout>{null}</DashboardLayout>;

  return (
    <DashboardLayout bleed>
      {crew.length === 0
        ? <FirstTime onAdd={() => setAdding(true)} companyName={company.name} />
        : <Crew crew={crew} companyName={company.name} lastPeriod={stubs?.[0]} onAdd={() => setAdding(true)} />}
      <AddPerson open={adding} onOpenChange={setAdding} usualState={company.state} />
    </DashboardLayout>
  );
}

function FirstTime({ onAdd, companyName }: { onAdd: () => void; companyName: string }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]">
      <div className="flex flex-col justify-center px-4 py-10 md:px-8 md:py-16">
        <h1>Who do you pay?</h1>
        <p className="mt-4 max-w-lg text-lg text-muted-foreground">
          Add each person once: their name, pay and state. After that, a payday is just typing in the hours. Salaries fill in by themselves.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" onClick={onAdd}><UserPlus /> Add your first person</Button>
          <Button size="lg" variant="outline" asChild><Link to="/say"><Mic /> Say it instead</Link></Button>
          <Button size="lg" variant="outline" asChild><Link to="/generate"><FileSpreadsheet /> Upload a spreadsheet</Link></Button>
        </div>
        <p className="mt-6 max-w-lg text-muted-foreground">
          Already paid people this year? Add them, then enter each one’s totals so far under People.
        </p>
      </div>
      <div className="field">
        <PaperStub
          printKey="sample" sample name={SAMPLE_CREW[0].name} company={companyName}
          pay_period_start="2027-01-04" pay_period_end="2027-01-17" pay_date="2027-01-22"
          figures={sampleFigures(SAMPLE_CREW[0], 'TX', [])}
        />
      </div>
    </div>
  );
}

interface CrewProps {
  crew: Employee[];
  companyName: string;
  lastPeriod?: Period;
  onAdd: () => void;
}

function Crew({ crew, companyName, lastPeriod, onAdd }: CrewProps) {
  const { toast } = useToast();
  const { data: company } = useCompany();
  const { data: stubs } = usePaystubs();
  const { makeStubs } = useMakeStubs();
  const downloadZip = useDownloadZip();

  const [period, setPeriod] = useState<Period>(() => (lastPeriod && nextPeriod(lastPeriod)) || firstPeriod(new Date()));
  // Only a first payday, or one we couldn't guess, needs its dates looked at
  const [datesOpen, setDatesOpen] = useState(!lastPeriod || !nextPeriod(lastPeriod));
  const [entries, setEntries] = useState<Record<string, PaydayEntry>>({});
  const [picked, setPicked] = useState(crew[0].id);
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState<{ ids: string[]; pdfsReady: boolean } | null>(null);

  const problem = periodProblem(period);
  const { data: history, isError: historyFailed } = useQuery({
    queryKey: ['paystubs', 'history', company?.id, period.pay_date],
    queryFn: () => fetchYtdHistory(company!.id, [period.pay_date]),
    enabled: !!company && !problem,
  });

  // Someone on a salary is paid without typing anything, so not again once they have a stub for this payday
  const blankFor = (id: string) => (!making && !made && stubs?.some((stub) => stub.employee_id === id && stub.pay_date === period.pay_date)
    ? { ...BLANK_ENTRY, salary: '0' } : BLANK_ENTRY);
  const entryOf = (id: string) => entries[id] || blankFor(id);
  const type = (id: string, field: keyof PaydayEntry, value: string) => {
    setEntries((now) => ({ ...now, [id]: { ...(now[id] || blankFor(id)), [field]: value } }));
    setPicked(id);
  };

  // Everyone is worked out the same way as an uploaded spreadsheet
  const checked = useMemo(() => {
    const rows = crew.map((person, index) => paydayRow(person, entryOf(person.id), period, index));
    if (problem || !history) return { rows, errors: [], notes: [] };
    return workOutTaxes(rows, crew.map((person) => ({ ...person, employee_id_number: person.id })), history);
  }, [crew, entries, period, history, problem, stubs, making]);

  const people = crew.map((person, index) => {
    const row = checked.rows[index];
    const gross = payTotals(row).grossPay;
    const earlier = history?.get(person.id) || [];
    return {
      person, row,
      paid: gross > 0,
      error: person.annual_salary && row.overtime_hours > 0 && row.overtime_rate === 0
        ? { row: index, field: 'overtime_rate', message: 'Type their overtime rate. It depends on the hours their salary covers.' }
        : gross > 0 ? checked.errors.find((error) => error.row === index) : undefined,
      figures: stubFigures(row, earlier),
      soFar: earlier.reduce((last, point) => (point.date > last.date ? point : last), { date: '', ytd_gross_pay: 0 }).ytd_gross_pay,
      lastHours: stubs?.find((stub) => stub.employee_id === person.id)?.regular_hours,
    };
  });
  const paid = people.filter((one) => one.paid);
  const stuck = people.filter((one) => one.error);
  const shown = people.find((one) => one.person.id === picked) || people[0];
  // Not while saving, when the stubs just made would count as earlier ones
  const repeats = making ? [] : paid.filter(({ person }) => stubs?.some((stub) => stub.employee_id === person.id && stub.pay_date === period.pay_date));
  const notes = checked.notes
    .map(({ message, rows }) => ({ message, names: rows.filter((row) => people[row].paid).map((row) => crew[row].first_name) }))
    .filter(({ names }) => names.length > 0);
  const frequency = problem ? null : frequencyFor(period, crew[0]);
  const showDates = datesOpen || !frequency;
  const lastHours = people.filter((one) => one.lastHours && !one.person.annual_salary && !entryOf(one.person.id).hours);

  const make = async () => {
    setMaking(true);
    try {
      setMade(await makeStubs(paid.map((one) => one.row), () => {}, paid.map((one) => one.person.id)));
      setPicked(paid[0].person.id);
      window.scrollTo({ top: 0 });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'The stubs were not made', description: error.message });
    } finally {
      setMaking(false);
    }
  };

  if (made) {
    const mine = (stubs || []).filter((stub) => made.ids.includes(stub.id));
    const open = mine.find((stub) => stub.employee_id === picked) || mine[0];
    const next = nextPeriod(period);
    return (
      <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]">
        <div className="px-4 py-8 md:px-8 md:py-12">
          <h1>{made.ids.length === 1 ? '1 stub, ready to hand out' : `${made.ids.length} stubs, ready to hand out`}</h1>
          <p className="mt-4 max-w-lg text-lg text-muted-foreground">
            {made.pdfsReady
              ? 'Each person’s totals for the year are saved, and the next payday adds to them.'
              : 'They’re saved, but some PDFs weren’t drawn. The download draws them again.'}
          </p>
          <div className="my-7 flex flex-wrap gap-3">
            <Button size="lg" disabled={downloadZip.isPending} onClick={() => downloadZip.mutate(made.ids, {
              onError: (error) => toast({ variant: 'destructive', title: 'The download did not start', description: error.message }),
            })}>
              {downloadZip.isPending ? <Loader2 className="animate-spin" /> : <Download />} Download them all
            </Button>
            <Button size="lg" variant="outline" onClick={() => {
              setPeriod(next || { pay_period_start: '', pay_period_end: '', pay_date: '' });
              setEntries({});
              setMade(null);
              setDatesOpen(!next);
            }}>
              {next ? `Start the ${shortDate(next.pay_date)} payday` : 'Start another payday'}
            </Button>
          </div>
          {mine.length === made.ids.length && <TaxesDue stubs={mine} />}
          {mine.map((stub) => (
            <button
              key={stub.id} type="button" aria-pressed={stub === open} onClick={() => setPicked(stub.employee_id)}
              className={cn('-mx-3 flex min-h-14 w-[calc(100%+1.5rem)] items-center justify-between gap-4 border-t px-3 text-left text-lg transition', stub === open && 'bg-accent font-bold')}
            >
              <span>{stub.employees.first_name} {stub.employees.last_name}</span><span>{money(stub.net_pay)}</span>
            </button>
          ))}
        </div>
        <div className="field">
          {open && (
            <PaperStub
              printKey={open.id} name={`${open.employees.first_name} ${open.employees.last_name}`} company={companyName}
              pay_period_start={open.pay_period_start} pay_period_end={open.pay_period_end} pay_date={open.pay_date} figures={open}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]">
      <div className="flex min-w-0 flex-col">
        <div className="flex-1 px-4 py-8 md:px-8 md:py-12">
          <h1>{period.pay_date ? `Payday is ${shortDate(period.pay_date)}` : 'When is payday?'}</h1>

          {showDates && <div className="mt-5 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-3">
            {([
              ['pay_period_start', 'First day worked'],
              ['pay_period_end', 'Last day worked'],
              ['pay_date', 'Paid on'],
            ] as const).map(([field, name]) => (
              <div key={field} className="space-y-1">
                <Label htmlFor={field} className="text-muted-foreground">{name}</Label>
                <Input id={field} type="date" value={period[field]} onChange={(e) => {
                  setDatesOpen(true);
                  setPeriod({ ...period, [field]: e.target.value });
                }} />
              </div>
            ))}
          </div>}
          <p className={cn('mt-2', problem ? 'text-destructive' : 'text-muted-foreground')}>
            {!showDates && `For work from ${shortDate(period.pay_period_start)} to ${shortDate(period.pay_period_end)}. `}
            {problem || (frequency ? `Taxes are worked out for people paid ${HOW_OFTEN[frequency]}.` : 'These dates don’t show how often people are paid. Set it on each person’s page.')}
          </p>
          {historyFailed && <p className="mt-2 text-sm text-destructive">Earlier paydays didn’t load. Reload the page before you make stubs.</p>}

          <Button variant="outline" className="mt-5" asChild><Link to="/say"><Mic /> Say it instead, contractors too</Link></Button>
          <div className="mt-2 flex flex-wrap items-center gap-x-5">
            {lastHours.length > 0 && (
              <button type="button" className="h-11 font-semibold text-pen hover:underline" onClick={() => setEntries((now) => ({
                ...now,
                ...Object.fromEntries(lastHours.map((one) => [one.person.id, { ...(now[one.person.id] || BLANK_ENTRY), hours: String(one.lastHours) }])),
              }))}>
                Same hours as last time
              </button>
            )}
            <button type="button" className="h-11 font-semibold text-pen hover:underline" onClick={onAdd}>Add someone</button>
            <Link to="/generate" className="flex h-11 items-center font-semibold text-pen hover:underline">Upload a spreadsheet</Link>
            {!showDates && (
              <button type="button" className="h-11 font-semibold text-pen hover:underline" onClick={() => setDatesOpen(true)}>Change dates</button>
            )}
          </div>

          <ul>
            {people.map(({ person, row, paid: isPaid, error, soFar, lastHours: before }) => {
              const entry = entryOf(person.id);
              const isOpen = person.id === shown.person.id;
              return (
                <li key={person.id} className={cn('-mx-3 border-t px-3 py-3 transition-colors', isOpen && 'bg-accent')}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,1fr)_auto_7.5rem]">
                    <button type="button" className="min-h-11 text-left leading-snug" aria-pressed={isOpen} onClick={() => setPicked(person.id)}>
                      <span className="block truncate text-lg font-bold">{person.first_name} {person.last_name}</span>
                      <span className="text-sm text-muted-foreground">
                        {payText(person)}
                        {soFar > 0 && `, ${money(soFar)} this year`}
                      </span>
                    </button>
                    {person.annual_salary ? (
                      <SalaryBox
                        id={`salary-${person.id}`} name={`${person.first_name} ${person.last_name}`} value={entry.salary}
                        usual={salaryFor(person.annual_salary, row.pay_frequency)} onFocus={() => setPicked(person.id)} onChange={(salary) => type(person.id, 'salary', salary)}
                      />
                    ) : <HoursBox
                      id={`hours-${person.id}`} name={`${person.first_name} ${person.last_name}`} value={entry.hours}
                      placeholder={before ? String(before) : '0'} onFocus={() => setPicked(person.id)} onChange={(hours) => type(person.id, 'hours', hours)}
                    />}
                    <div className="col-span-2 flex justify-between text-lg font-bold sm:col-span-1 sm:block sm:text-right">
                      <span className="text-base font-normal text-muted-foreground sm:hidden">Take-home</span>
                      {error || !isPaid ? <span className="font-normal text-muted-foreground">{error ? 'Not yet' : money(0)}</span> : <Rolling value={payTotals(row).netPay} />}
                    </div>
                  </div>
                  {isOpen && !person.pay_rate && !person.annual_salary && (
                    <p className="mt-2 text-sm">Add their pay on <Link className="font-semibold text-pen hover:underline" to={`/employees/${person.id}`}>their page</Link> first.</p>
                  )}
                  {error && <p className="mt-2 text-sm text-destructive">{error.message}</p>}
                  {(error?.field === 'state_tax' || (isOpen && entry.state_tax !== '')) && (
                    <div className="mt-2 max-w-44 space-y-1">
                      <Label htmlFor={`state-tax-${person.id}`}>State tax for this check</Label>
                      <Input id={`state-tax-${person.id}`} type="number" inputMode="decimal" min={0} step="0.01" className="font-bold text-pen" value={entry.state_tax} onChange={(e) => type(person.id, 'state_tax', e.target.value)} />
                    </div>
                  )}
                  {isOpen && (
                    <details className="mt-1" open={EXTRAS.some(([field]) => entry[field] !== '') || undefined}>
                      <summary className="flex h-11 w-fit cursor-pointer list-none items-center font-semibold text-pen hover:underline [&::-webkit-details-marker]:hidden">Overtime, bonus or deductions</summary>
                      <div className="grid max-w-xl grid-cols-2 gap-3 pb-2 sm:grid-cols-3">
                        {EXTRAS.filter(([field]) => field !== 'state_programs' || row.state_programs || entry.state_programs).map(([field, name]) => (
                          <div key={field} className="space-y-1">
                            <Label htmlFor={`${field}-${person.id}`}>{name}</Label>
                            <Input
                              id={`${field}-${person.id}`} type="number" inputMode="decimal" min={0} step="any" className="font-bold text-pen"
                              placeholder={field === 'overtime_rate' && !person.annual_salary ? usualOvertimeRate(person.pay_rate).toFixed(2) : field === 'state_programs' ? row.state_programs?.toFixed(2) : '0'}
                              value={entry[field]} onChange={(e) => type(person.id, field, e.target.value)}
                            />
                          </div>
                        ))}
                      </div>
                      <p className="pb-1 text-sm text-muted-foreground">
                        401(k) comes off before income tax and insurance comes off after it. If yours work differently, use a spreadsheet and type in the taxes.
                      </p>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>

          {notes.length > 0 && (
            <div className="mt-6 rounded-2xl bg-secondary p-4">
              <p className="font-bold">Check these before you make the stubs</p>
              <ul className="mt-1 space-y-1">
                {notes.map(({ message, names }) => <li key={message}>{message} <span className="text-muted-foreground">({names.join(', ')})</span></li>)}
              </ul>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 z-10 border-t border-foreground bg-background px-4 py-3 md:px-8 md:py-4">
          {repeats.length > 0 && (
            <p className="mb-2 text-sm text-destructive">
              {repeats.map(({ person }) => `${person.first_name} ${person.last_name}`).join(', ')} already {repeats.length === 1 ? 'has' : 'have'} a stub for this pay date. Going on makes a second one.
            </p>
          )}
          <div className="flex items-center justify-between gap-4">
            <p className="leading-tight">
              <span className="block text-sm text-muted-foreground">Take-home for {paid.length === 1 ? '1 person' : `${paid.length} people`}</span>
              <span className="text-2xl font-extrabold tracking-tight">
                <Rolling value={paid.filter((one) => !one.error).reduce((sum, one) => sum + payTotals(one.row).netPay, 0)} />
              </span>
            </p>
            <Button size="lg" disabled={making || !!problem || !history || paid.length === 0 || stuck.length > 0} onClick={make}>
              {making && <Loader2 className="animate-spin" />}
              {making ? 'Making stubs' : `Make ${paid.length || ''} ${paid.length === 1 ? 'stub' : 'stubs'}`}
            </Button>
          </div>
        </div>
      </div>

      <div className="field">
        <div className="contents lg:sticky lg:top-24 lg:block lg:w-full lg:max-w-[470px]">
          {!problem && (
            <PaperStub
              printKey={shown.person.id} name={`${shown.person.first_name} ${shown.person.last_name}`} company={companyName}
              {...period} figures={shown.figures} stateTaxMissing={shown.error?.field === 'state_tax'}
            />
          )}
          <p className="mt-2 max-w-[440px] text-center text-sm">
            Check the tax before you hand it out. You still send it to the IRS and your state yourself.
          </p>
        </div>
      </div>
    </div>
  );
}
