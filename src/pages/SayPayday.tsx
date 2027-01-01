import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Mic, Square, Trash2, Volume2 } from 'lucide-react';
import { AddPerson } from '@/components/AddPerson';
import { DashboardLayout } from '@/components/layouts/DashboardLayout';
import { PaperStub, money } from '@/components/PaperStub';
import { PaymentRecord } from '@/components/PaymentRecord';
import { TaxesDue } from '@/components/TaxesDue';
import { LanguagePick, W9Text } from '@/components/W9Text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCompany, type Company } from '@/hooks/useCompany';
import { useContractorPayments, useContractors, useSavePayments, type Contractor, type ContractorPayment } from '@/hooks/useContractors';
import { useEmployees, type Employee } from '@/hooks/useEmployees';
import { useMakeStubs } from '@/hooks/useMakeStubs';
import { fetchYtdHistory, usePaystubs, type PaystubWithEmployee } from '@/hooks/usePaystubs';
import { useSpeech } from '@/hooks/useSpeech';
import { useToast } from '@/hooks/use-toast';
import { yearTotals } from '@/lib/contractorPay';
import { BLANK_ENTRY, firstPeriod, nextPeriod, paydayRow, periodProblem, stubFigures, toIso, type Period } from '@/lib/payday';
import { draftPayday, findNamed, giveTo, mayNeedOvertime, problemWith, type DraftLine, type KnownPerson } from '@/lib/paydayDraft';
import { payTotals } from '@/lib/payrollSheet';
import type { Lang, Method } from '@/lib/sayPayday';
import { WORDS } from '@/lib/sayWords';
import { workOutTaxes } from '@/lib/sheetTaxes';
import { cn } from '@/lib/utils';

const field = 'h-11 w-full rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export default function SayPayday() {
  const { data: company } = useCompany();
  const employees = useEmployees();
  const stubs = usePaystubs();
  const contractors = useContractors();
  const payments = useContractorPayments();
  const all = [employees, stubs, contractors, payments];

  // Without everyone on file, a name could be taken for someone new
  if (all.some((one) => one.isError)) {
    return (
      <DashboardLayout>
        <h1>Your people didn’t load</h1>
        <p className="mb-7 mt-4 text-lg text-muted-foreground">Nothing was changed. Try again in a minute, or type this payday in instead.</p>
        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => all.forEach((one) => one.isError && one.refetch())}>Try again</Button>
          <Button size="lg" variant="outline" asChild><Link to="/dashboard">Type it in</Link></Button>
        </div>
      </DashboardLayout>
    );
  }
  if (!company || all.some((one) => !one.data)) return <DashboardLayout>{null}</DashboardLayout>;
  return (
    <DashboardLayout bleed>
      <Say company={company} employees={employees.data!} stubs={stubs.data!} contractors={contractors.data!} payments={payments.data!} />
    </DashboardLayout>
  );
}

interface SayProps {
  company: Company;
  employees: Employee[];
  stubs: PaystubWithEmployee[];
  contractors: Contractor[];
  payments: ContractorPayment[];
}

interface Finished {
  stubIds: string[];
  paid: Array<{ id: string; person: KnownPerson; amount: number; method: Method | null; job: string; paid_on: string }>;
}
const NOTHING: Finished = { stubIds: [], paid: [] };

function Say({ company, employees, stubs, contractors, payments }: SayProps) {
  const { toast } = useToast();
  const { makeStubs } = useMakeStubs();
  const savePayments = useSavePayments();

  const [language, setLanguage] = useState<Lang>('en');
  const words = WORDS[language];
  const [text, setText] = useState('');
  const [lines, setLines] = useState<DraftLine[] | null>(null);
  const [unused, setUnused] = useState<string[]>([]);
  const [newContractors, setNewContractors] = useState<KnownPerson[]>([]);
  const [period, setPeriod] = useState<Period>(() => (stubs[0] && nextPeriod(stubs[0])) || firstPeriod(new Date()));
  const [paidOn, setPaidOn] = useState(() => toIso(new Date()));
  const [stateTax, setStateTax] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState('');
  const [adding, setAdding] = useState<DraftLine | null>(null);
  const [saving, setSaving] = useState(false);
  const [finished, setFinished] = useState<Finished>(NOTHING);
  const [isDone, setDone] = useState(false);
  const [reading, setReading] = useState(false);

  const people = useMemo<KnownPerson[]>(() => [
    ...employees.map((one) => ({
      id: one.id, kind: 'employee' as const, name: `${one.first_name} ${one.last_name}`, active: one.is_active !== false,
      salaried: !!one.annual_salary, pay_rate: one.pay_rate,
    })),
    ...contractors.map((one) => ({ id: one.id, kind: 'contractor' as const, name: one.name, active: one.is_active, language: one.language })),
    ...newContractors.filter((one) => !contractors.some((saved) => saved.id === one.id)),
  ], [employees, contractors, newContractors]);

  const problem = periodProblem(period);
  const { data: history, isError: historyFailed } = useQuery({
    queryKey: ['paystubs', 'history', company.id, period.pay_date],
    queryFn: () => fetchYtdHistory(company.id, [period.pay_date]),
    enabled: !problem,
  });

  const known = (line: DraftLine) => people.find((one) => one.id === line.personId);
  const change = (id: string, changes: Partial<DraftLine>) => setLines((now) => now!.map((line) => (line.id === id ? { ...line, ...changes } : line)));
  /** One answer covers every line with the same name. */
  const give = (line: DraftLine, person: KnownPerson) => setLines((now) => now!.map((one) => (
    one.id === line.id || (!one.personId && one.heard && one.heard.toLowerCase() === line.heard.toLowerCase()) ? giveTo(one, person) : one)));

  // The same tax math as a typed payday
  const staff = useMemo(() => (lines || []).filter((line) => employees.some((one) => one.id === line.personId)), [lines, employees]);
  const pay = useMemo(() => {
    const crew = staff.map((line) => employees.find((one) => one.id === line.personId)!);
    const rows = staff.map((line, index) => paydayRow(crew[index], {
      ...BLANK_ENTRY, hours: line.hours, overtime_hours: line.overtime, bonus: line.bonus, state_tax: stateTax[line.personId!] || '',
    }, period, index));
    if (problem || !history) return { rows, errors: [], notes: [] };
    return workOutTaxes(rows, crew.map((person) => ({ ...person, employee_id_number: person.id })), history);
  }, [staff, employees, period, history, problem, stateTax]);

  const views = (lines || []).map((line) => {
    const person = known(line);
    const index = staff.indexOf(line);
    const row = index === -1 ? undefined : pay.rows[index];
    const asked = problemWith(line, people, lines!, period);
    const taxError = row && !asked ? pay.errors.find((error) => error.row === index) : undefined;
    const amount = Number(line.amount) || 0;
    return { line, person, row, asked, taxError, amount, figures: row && stubFigures(row, history?.get(person!.id) || []) };
  });
  const payees = views.filter((one) => one.person?.kind === 'contractor');
  const open = views.filter((one) => one.asked || one.taxError).length + (staff.length > 0 && problem ? 1 : 0) + (payees.length > 0 && !paidOn ? 1 : 0);
  const shown = views.find((one) => one.line.id === picked) || views[0];
  const notes = pay.notes.map(({ message, rows }) => ({ message, names: rows.map((row) => pay.rows[row].first_name) }));

  /** A contractor's year up to and with one line of this payday. */
  const yearWith = (line: DraftLine) => {
    const before = payees.slice(0, payees.findIndex((one) => one.line.id === line.id) + 1).filter((one) => one.line.personId === line.personId);
    const saved = payments.filter((one) => !before.some((here) => here.line.id === one.id));
    return yearTotals([...saved, ...before.map((one) => ({ contractor_id: line.personId!, paid_on: paidOn, amount: one.amount, method: one.line.method }))], line.personId!, Number(paidOn.slice(0, 4))).paid;
  };

  const check = () => {
    speech.stop();
    const draft = draftPayday(text, people);
    if (draft.lines.length === 0) {
      toast({ variant: 'destructive', title: words.found, description: draft.unused.length > 0 ? `${words.unused} ${draft.unused.join(', ')}` : undefined });
      return;
    }
    setLines(draft.lines);
    setUnused(draft.unused);
    setPicked(draft.lines[0].id);
    window.scrollTo({ top: 0 });
  };

  const sentences = views.filter((one) => one.person && !one.asked && !one.taxError).map(({ line, person, row, amount }) => {
    if (!row) return words.paidLine(person!.name, money(amount), line.method ? words.by[line.method] : '', line.job);
    const net = money(payTotals(row).netPay);
    return person!.salaried ? words.salaryLine(person!.name, net) : words.hoursLine(person!.name, String(row.regular_hours + row.overtime_hours), net);
  });
  const readAloud = () => {
    window.speechSynthesis.cancel();
    if (reading) { setReading(false); return; }
    const voice = new SpeechSynthesisUtterance([words.checkTitle, ...sentences].join(' '));
    voice.lang = language === 'es' ? 'es-US' : 'en-US';
    voice.onend = voice.onerror = () => setReading(false);
    setReading(true);
    window.speechSynthesis.speak(voice);
  };

  const save = async () => {
    setSaving(true);
    window.speechSynthesis?.cancel();
    setReading(false);
    let soFar = finished;
    try {
      const checks = views.filter((one) => one.row);
      if (checks.length > 0) {
        const made = await makeStubs(checks.map((one) => one.row!), () => {}, checks.map((one) => one.person!.id));
        soFar = { ...soFar, stubIds: [...soFar.stubIds, ...made.ids] };
        setFinished(soFar);
        // Saved for good. If the payments fail next, trying again must not make these twice.
        setLines((now) => now!.filter((line) => !checks.some((one) => one.line.id === line.id)));
      }
      const paid = payees.map(({ line, person, amount }) => ({ id: line.id, person: person!, amount, method: line.method, job: line.job.trim(), paid_on: paidOn }));
      if (paid.length > 0) {
        const fresh = newContractors.filter((one) => paid.some(({ person }) => person.id === one.id));
        await savePayments.mutateAsync({
          contractors: fresh.map((one) => ({ id: one.id, name: one.name, language: one.language || 'en' })),
          payments: paid.map(({ person, job, ...one }) => ({ ...one, job: job || null, contractor_id: person.id })),
        });
        soFar = { ...soFar, paid };
        setFinished(soFar);
      }
      setPicked(soFar.stubIds[0] || paid[0]?.id || '');
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (error) {
      const partly = soFar.stubIds.length > finished.stubIds.length;
      toast({ variant: 'destructive', title: partly ? words.partly : 'It wasn’t saved', description: (error as Error).message });
    } finally {
      setSaving(false);
    }
  };

  // What was typed before the microphone came on stays in front of what it hears
  const [before, setBefore] = useState('');
  const speech = useSpeech(language === 'es' ? 'es-US' : 'en-US', (heard) => setText(before ? `${before} ${heard}` : heard));
  const talk = () => {
    if (speech.listening) { speech.stop(); return; }
    const kept = text.trim();
    setBefore(kept && !/[.!?,]$/.test(kept) ? `${kept}.` : kept);
    speech.start();
  };

  if (isDone) {
    const mine = stubs.filter((stub) => finished.stubIds.includes(stub.id));
    const stub = mine.find((one) => one.id === picked);
    const payment = finished.paid.find((one) => one.id === picked);
    const needW9 = [...new Map(finished.paid.map((one) => [one.person.id, one.person])).values()]
      .filter((person) => !contractors.find((one) => one.id === person.id)?.has_w9);
    const rows = [
      ...mine.map((one) => ({ id: one.id, name: `${one.employees.first_name} ${one.employees.last_name}`, kind: words.employee, amount: one.net_pay })),
      ...finished.paid.map((one) => ({ id: one.id, name: one.person.name, kind: words.contractor, amount: one.amount })),
    ];
    return (
      <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]" lang={language}>
        <div className="px-4 py-8 md:px-8 md:py-12">
          <h1>{words.done}</h1>
          <p className="mt-4 max-w-lg text-lg text-muted-foreground">{words.doneText}</p>
          <div className="mt-6">
            {rows.map((row) => (
              <button
                key={row.id} type="button" aria-pressed={row.id === picked} onClick={() => setPicked(row.id)}
                className={cn('-mx-3 flex min-h-14 w-[calc(100%+1.5rem)] items-center justify-between gap-4 border-t px-3 py-2 text-left text-lg transition', row.id === picked && 'bg-accent font-bold')}
              >
                <span>{row.name}<span className="block text-sm font-normal text-muted-foreground">{row.kind}</span></span><span>{money(row.amount)}</span>
              </button>
            ))}
          </div>
          {mine.length > 0 && mine.length === finished.stubIds.length && <TaxesDue stubs={mine} />}
          {needW9.map((person) => <W9Text key={person.id} name={person.name} company={company.name} language={person.language || language} pageLanguage={language} />)}
          <div className="my-7 flex flex-wrap gap-3">
            <Button size="lg" onClick={() => {
              setText(''); setLines(null); setNewContractors([]); setStateTax({}); setFinished(NOTHING); setDone(false);
              setPeriod((now) => (finished.stubIds.length > 0 && nextPeriod(now)) || now);
            }}><Mic /> {words.again}</Button>
            {mine.length > 0 && <Button size="lg" variant="outline" asChild><Link to="/history">Pay stubs</Link></Button>}
          </div>
        </div>
        <div className="field">
          {stub && (
            <PaperStub
              printKey={stub.id} name={`${stub.employees.first_name} ${stub.employees.last_name}`} company={company.name}
              pay_period_start={stub.pay_period_start} pay_period_end={stub.pay_period_end} pay_date={stub.pay_date} figures={stub}
            />
          )}
          {payment && (
            <>
              <PaymentRecord
                printKey={payment.id} name={payment.person.name} company={company.name} {...payment}
                year={yearTotals([
                  ...payments.filter((one) => !finished.paid.some((here) => here.id === one.id)),
                  ...finished.paid.slice(0, finished.paid.indexOf(payment) + 1).map((one) => ({ ...one, contractor_id: one.person.id })),
                ], payment.person.id, Number(payment.paid_on.slice(0, 4))).paid}
              />
              <Button size="lg" onClick={() => window.print()}>Print or save as PDF</Button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!lines) {
    return (
      <div className="flex flex-1 flex-col items-center bg-canary px-4 py-10 md:py-16" lang={language}>
        <div className="w-full max-w-xl">
          <div className="mb-6 w-fit"><LanguagePick value={language} onChange={(next) => { speech.stop(); setLanguage(next); }} /></div>
          <h1>{words.title}</h1>
          <p className="mt-3 text-lg">{words.intro}</p>
          {speech.supported ? (
            <button
              type="button" onClick={talk} aria-pressed={speech.listening}
              className={cn('mt-7 flex min-h-24 w-full items-center justify-center gap-4 rounded-3xl px-6 text-xl font-extrabold text-primary-foreground transition', speech.listening ? 'bg-destructive' : 'bg-primary')}
            >
              {speech.listening ? <Square className="h-7 w-7 shrink-0 animate-pulse" /> : <Mic className="h-8 w-8 shrink-0" />}
              {speech.listening ? words.stop : words.tap}
            </button>
          ) : <p className="mt-6 font-semibold">{words.noMic}</p>}
          {speech.problem && <p role="alert" className="mt-3 font-semibold text-destructive">{words[speech.problem]}</p>}
          <Textarea
            aria-label={words.title} className="mt-4 min-h-40 rounded-2xl border-0 p-4 text-lg leading-relaxed" placeholder={words.placeholder}
            value={text} readOnly={speech.listening} onChange={(e) => setText(e.target.value)}
          />
          <Button size="lg" className="mt-4 w-full" disabled={!text.trim() || speech.listening} onClick={check}>{words.check}</Button>
          {speech.supported && <p className="mt-4 text-sm">{words.privacy}</p>}
        </div>
      </div>
    );
  }

  const canRead = 'speechSynthesis' in window && sentences.length > 0;
  return (
    <div className="grid flex-1 lg:grid-cols-[1.15fr_1fr]" lang={language}>
      <div className="flex min-w-0 flex-col">
        <div className="flex-1 px-4 py-8 md:px-8 md:py-12">
          <h1>{words.checkTitle}</h1>
          <p className="mt-3 text-lg text-muted-foreground">{finished.stubIds.length > 0 ? words.partly : words.checkIntro}</p>
          <p className="mt-4 max-w-xl rounded-2xl bg-secondary p-4">“{text.trim()}”</p>
          {unused.length > 0 && <p className="mt-3 max-w-xl font-semibold text-destructive">{words.unused} {unused.join(', ')}</p>}
          <div className="mt-3 flex flex-wrap gap-x-5">
            {finished.stubIds.length === 0 && (
              <button type="button" className="h-11 font-semibold text-pen hover:underline" onClick={() => setLines(null)}>{words.back}</button>
            )}
            {canRead && (
              <button type="button" className="flex h-11 items-center gap-2 font-semibold text-pen hover:underline" onClick={readAloud}>
                <Volume2 className="h-4 w-4" /> {reading ? words.quiet : words.aloud}
              </button>
            )}
          </div>

          <ul className="mt-2">
            {views.map((view) => {
              const { line, person, row, asked, taxError, amount } = view;
              const isOpen = view === shown;
              const input = (name: 'hours' | 'overtime' | 'bonus' | 'amount') => (
                <div className="space-y-1">
                  <Label htmlFor={`${name}-${line.id}`}>{words[name]}</Label>
                  <Input
                    id={`${name}-${line.id}`} type="number" inputMode="decimal" min={0} step={name === 'hours' || name === 'overtime' ? 'any' : '0.01'} className="font-bold text-pen"
                    value={line[name]} onChange={(e) => change(line.id, { [name]: e.target.value })}
                  />
                </div>
              );
              return (
                <li key={line.id} className={cn('-mx-3 border-t px-3 py-4', isOpen && 'bg-accent')} onFocus={() => setPicked(line.id)}>
                  {!person ? (
                    <WhoIsIt line={line} people={people} words={words} onPick={(one) => give(line, one)} onEmployee={() => setAdding(line)} onContractor={(name) => {
                      const one: KnownPerson = { id: crypto.randomUUID(), kind: 'contractor', name, active: true, isNew: true, language };
                      setNewContractors((now) => [...now, one]);
                      give(line, one);
                    }} onRemove={() => setLines((now) => now!.filter((other) => other.id !== line.id))} />
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <button type="button" className="min-h-11 min-w-0 text-left leading-snug" aria-pressed={isOpen} onClick={() => setPicked(line.id)}>
                          <span className="block truncate text-lg font-bold">{person.name}</span>
                          <span className="text-sm text-muted-foreground">{words[person.kind]}</span>
                        </button>
                        <div className="flex items-center gap-1">
                          <span className="text-right text-lg font-bold leading-tight">
                            {row ? !asked && !taxError && money(payTotals(row).netPay) : money(amount)}
                            {row && !asked && !taxError && <span className="block text-sm font-normal text-muted-foreground">{words.takeHome}</span>}
                          </span>
                          <button
                            type="button" className="grid h-11 w-11 place-items-center text-muted-foreground hover:text-destructive" aria-label={words.removeName(person.name)}
                            onClick={() => setLines((now) => now!.filter((other) => other.id !== line.id))}
                          ><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </div>
                      {asked && (
                        <p role="alert" className="mt-1 font-semibold text-destructive">
                          {words.problems[asked]}{asked === 'noRate' && <> <Link className="text-pen underline" to={`/employees/${person.id}`}>{words.page}</Link>.</>}
                        </p>
                      )}
                      {taxError && <p role="alert" className="mt-1 font-semibold text-destructive">{taxError.message}</p>}
                      <div className="mt-2 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-3">
                        {row ? (
                          <>
                            {!person.salaried && input('hours')}
                            {!person.salaried && input('overtime')}
                            {input('bonus')}
                            {(taxError?.field === 'state_tax' || stateTax[person.id]) && (
                              <div className="space-y-1">
                                <Label htmlFor={`state-${line.id}`}>{words.stateTax}</Label>
                                <Input
                                  id={`state-${line.id}`} type="number" inputMode="decimal" min={0} step="0.01" className="font-bold text-pen"
                                  value={stateTax[person.id] || ''} onChange={(e) => setStateTax((now) => ({ ...now, [person.id]: e.target.value }))}
                                />
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            {input('amount')}
                            <div className="space-y-1">
                              <Label htmlFor={`how-${line.id}`}>{words.how}</Label>
                              <select id={`how-${line.id}`} className={field} value={line.method || ''} onChange={(e) => change(line.id, { method: (e.target.value || null) as Method | null })}>
                                <option value="">{words.notSaid}</option>
                                {Object.entries(words.methods).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                              </select>
                            </div>
                            <div className="col-span-2 space-y-1 sm:col-span-1">
                              <Label htmlFor={`job-${line.id}`}>{words.job}</Label>
                              <Input id={`job-${line.id}`} maxLength={200} value={line.job} onChange={(e) => change(line.id, { job: e.target.value })} />
                            </div>
                          </>
                        )}
                      </div>
                      <div className="mt-2 space-y-1 text-sm">
                        {row && line.said.rate !== null && person.pay_rate && line.said.rate !== person.pay_rate && <p>{words.rateNote(money(line.said.rate), money(person.pay_rate))}</p>}
                        {mayNeedOvertime(line, person, period) && <p>{words.overtimeNote}</p>}
                        {row && !saving && stubs.some((stub) => stub.employee_id === person.id && stub.pay_date === period.pay_date) && <p className="text-destructive">{words.repeatStub}</p>}
                        {!row && amount > 0 && payments.some((one) => one.contractor_id === person.id && one.paid_on === paidOn && one.amount === amount && one.id !== line.id) && <p className="text-destructive">{words.repeatPayment}</p>}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          {(staff.length > 0 || payees.length > 0) && (
            <div className="mt-2 grid max-w-2xl grid-cols-2 gap-3 border-t pt-5 sm:grid-cols-4">
              {staff.length > 0 && ([['pay_period_start', words.workedFrom], ['pay_period_end', words.workedTo], ['pay_date', words.paidOn]] as const).map(([key, name]) => (
                <div key={key} className="flex flex-col justify-end space-y-1">
                  <Label htmlFor={key}>{name}</Label>
                  <Input id={key} type="date" className="px-2" value={period[key]} onChange={(e) => setPeriod({ ...period, [key]: e.target.value })} />
                </div>
              ))}
              {payees.length > 0 && (
                <div className="flex flex-col justify-end space-y-1">
                  <Label htmlFor="contractors-paid">{words.contractorsPaidOn}</Label>
                  <Input id="contractors-paid" type="date" className="px-2" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
                </div>
              )}
            </div>
          )}
          {staff.length > 0 && problem && <p role="alert" className="mt-2 text-destructive">{problem}</p>}
          {staff.length > 0 && historyFailed && <p role="alert" className="mt-2 text-destructive">Earlier paydays didn’t load. Reload the page before you save.</p>}
          {notes.length > 0 && (
            <ul className="mt-5 space-y-1 rounded-2xl bg-secondary p-4">
              {notes.map(({ message, names }) => <li key={message}>{message} <span className="text-muted-foreground">({names.join(', ')})</span></li>)}
            </ul>
          )}
        </div>

        <div className="sticky bottom-0 z-10 flex items-center justify-between gap-4 border-t border-foreground bg-background px-4 py-3 md:px-8 md:py-4">
          <p className="font-semibold">{open > 0 && words.left(open)}</p>
          <Button size="lg" disabled={saving || open > 0 || views.length === 0 || (staff.length > 0 && !history)} onClick={save}>
            {saving && <Loader2 className="animate-spin" />} {saving ? words.saving : words.save}
          </Button>
        </div>
      </div>

      <div className="field">
        <div className="contents lg:sticky lg:top-24 lg:block lg:w-full lg:max-w-[470px]">
          {shown?.figures && !problem && (
            <PaperStub
              printKey={shown.line.id} name={shown.person!.name} company={company.name} {...period}
              figures={shown.figures} stateTaxMissing={shown.taxError?.field === 'state_tax'}
            />
          )}
          {shown?.person?.kind === 'contractor' && paidOn && (
            <PaymentRecord
              printKey={shown.line.id} name={shown.person.name} company={company.name} paid_on={paidOn}
              amount={shown.amount} method={shown.line.method} job={shown.line.job} year={yearWith(shown.line)}
            />
          )}
          {shown && !shown.person && <p className="text-center text-2xl font-extrabold tracking-tight">{words.who(shown.line.heard)}</p>}
        </div>
      </div>

      {adding && (
        <AddPerson
          open onOpenChange={(next) => { if (!next) setAdding(null); }} usualState={company.state} usualName={adding.heard}
          onAdded={(person) => {
            const row = person as Employee;
            give(adding, { id: row.id, kind: 'employee', name: `${row.first_name} ${row.last_name}`, active: true, salaried: !!row.annual_salary, pay_rate: row.pay_rate });
          }}
        />
      )}
    </div>
  );
}

interface WhoIsItProps {
  line: DraftLine;
  people: KnownPerson[];
  words: typeof WORDS.en;
  onPick: (person: KnownPerson) => void;
  onEmployee: () => void;
  onContractor: (name: string) => void;
  onRemove: () => void;
}

/** Asked whenever a name isn't clearly one person on file. Neither kind of worker is suggested. */
function WhoIsIt({ line, people, words, onPick, onEmployee, onContractor, onRemove }: WhoIsItProps) {
  const [name, setName] = useState<string | null>(null);
  const { maybe } = findNamed(line.heard, people);
  const label = (one: KnownPerson) => `${one.name} (${words[one.kind]}${one.active ? '' : `, ${words.offPayday}`})`;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <p className="py-2 text-lg font-bold">{words.who(line.heard)}</p>
        <button type="button" className="h-11 font-semibold text-pen hover:underline" aria-label={words.removeName(line.heard)} onClick={onRemove}>{words.remove}</button>
      </div>
      {name === null ? (
        <>
          <div className="mt-1 flex flex-wrap gap-2">
            {maybe.map((one) => <Button key={one.id} variant="outline" className="h-auto min-h-11 whitespace-normal text-left" onClick={() => onPick(one)}>{label(one)}</Button>)}
            <Button variant="outline" onClick={onEmployee}>{words.addEmployee}</Button>
            <Button variant="outline" onClick={() => setName(line.heard)}>{words.addContractor}</Button>
          </div>
          {people.length > maybe.length && (
            <select className={cn(field, 'mt-2 max-w-sm')} aria-label={words.pick} value="" onChange={(e) => onPick(people.find((one) => one.id === e.target.value)!)}>
              <option value="">{words.pick}</option>
              {people.map((one) => <option key={one.id} value={one.id}>{label(one)}</option>)}
            </select>
          )}
          <p className="mt-2 text-sm text-muted-foreground">{words.youDecide}</p>
        </>
      ) : (
        <form className="flex max-w-md flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onContractor(name.trim()); }}>
          <div className="min-w-48 flex-1 space-y-1">
            <Label htmlFor={`new-${line.id}`}>{words.newName}</Label>
            <Input id={`new-${line.id}`} autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit">{words.add}</Button>
          <Button type="button" variant="ghost" onClick={() => setName(null)}>{words.cancel}</Button>
        </form>
      )}
    </div>
  );
}
