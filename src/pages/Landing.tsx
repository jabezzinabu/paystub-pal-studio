import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HoursBox } from '@/components/HoursBox';
import { PaperStub, money, shortDate } from '@/components/PaperStub';
import { PublicFooter } from '@/components/PublicFooter';
import { Button } from '@/components/ui/button';
import { useSeen } from '@/hooks/useSeen';
import { addDays } from '@/lib/payday';
import { EMPLOYEE_LIMIT, MONTHLY_PRICE } from '@/lib/plan';
import { MAX_HOURS, SAMPLE_CREW, sampleFigures, sampleStub, toHours } from '@/lib/sampleCrew';
import { getSupportedStates } from '@/lib/taxCalculator';
import { cn } from '@/lib/utils';

const STATES = getSupportedStates();
const FIRST_PAYDAY = { pay_period_start: '2027-01-04', pay_period_end: '2027-01-17', pay_date: '2027-01-22' };
const COMPANY = 'Sample Company';
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function StartFree({ className }: { className?: string }) {
  return <Button size="lg" className={className} asChild><Link to="/auth?new=1">Run your first payroll free</Link></Button>;
}

/** The real payday screen in small: type hours, and the stub works itself out. */
function TryIt() {
  const crew = SAMPLE_CREW.slice(0, 3);
  const [hours, setHours] = useState(['', '72', '64']);
  const [state, setState] = useState('TX');
  const [picked, setPicked] = useState(0);
  const demo = useRef<number>();

  // Types the first person's hours in, until the visitor takes over
  useEffect(() => {
    if (calm()) {
      setHours((now) => ['80', ...now.slice(1)]);
      return;
    }
    let typed = 0;
    const start = window.setTimeout(() => {
      demo.current = window.setInterval(() => {
        typed += 8;
        setHours((now) => [String(typed), ...now.slice(1)]);
        if (typed >= 80) window.clearInterval(demo.current);
      }, 130);
    }, 1000);
    demo.current = start;
    return () => {
      window.clearTimeout(start);
      window.clearInterval(demo.current);
    };
  }, []);

  const takeOver = () => {
    window.clearTimeout(demo.current);
    window.clearInterval(demo.current);
  };

  const workers = crew.map((worker, index) => ({ ...worker, hours: toHours(hours[index]) }));
  const shown = workers[picked];

  return (
    <div className="w-full max-w-[470px]" onPointerDown={takeOver} onKeyDown={takeOver}>
      <div className="mx-3.5 rounded-t-2xl bg-background px-4 pb-4 pt-3 sm:px-6">
        <div className="flex items-center justify-between gap-3 pb-1">
          <p className="whitespace-nowrap font-bold">Try it: type hours</p>
          <select
            id="sample-state" aria-label="State they work in" value={state} onChange={(e) => setState(e.target.value)}
            className="h-11 min-w-0 max-w-36 rounded-lg bg-transparent text-right font-semibold text-pen"
          >
            {STATES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
          </select>
        </div>
        {workers.map((worker, index) => (
          <div key={worker.name} className={cn('-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 transition-colors', index === picked && 'bg-accent')}>
            <button type="button" className="min-h-11 min-w-0 flex-1 text-left leading-tight" aria-pressed={index === picked} onClick={() => setPicked(index)}>
              <span className="block truncate font-bold">{worker.name}</span>
              <span className="text-sm text-muted-foreground">{money(worker.rate)} an hour</span>
            </button>
            <HoursBox
              id={`sample-hours-${index}`} name={worker.name} value={hours[index]} onFocus={() => setPicked(index)}
              onChange={(text) => {
                setPicked(index);
                setHours(hours.map((other, i) => (i === index ? (Number(text) > MAX_HOURS ? String(MAX_HOURS) : text) : other)));
              }}
            />
          </div>
        ))}
      </div>
      <PaperStub
        printKey={shown.name} sample name={shown.name} company={COMPANY} {...FIRST_PAYDAY}
        figures={sampleFigures(shown, state, [])} stateTaxMissing={sampleStub(shown, state).state === null}
      />
    </div>
  );
}

const YEAR = [
  {
    paydays: 0, hours: 80,
    title: 'Dana works 80 hours. You type 80.',
    text: 'The pay and the tax fill in. You look it over, and Dana’s stub is done.',
  },
  {
    paydays: 1, hours: 76,
    title: 'Two weeks later, you type 76.',
    text: 'That’s all. January’s totals are already in the yellow column, and this check adds to them.',
  },
  {
    paydays: 24, hours: 78,
    title: 'By Christmas Eve, nobody has added anything up.',
    text: 'Many stub websites leave the yearly totals to you, for every person, every payday. Here they carry over by themselves.',
  },
];

/** Three paydays, one stub. The yearly column grows as you scroll. */
function YearAddsUp() {
  const [at, setAt] = useState(0);
  const steps = useRef<Array<HTMLLIElement | null>>([]);

  useEffect(() => {
    const watcher = new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach((entry) => setAt(steps.current.indexOf(entry.target as HTMLLIElement)));
    }, { rootMargin: '-58% 0px -40% 0px' });
    steps.current.forEach((step) => step && watcher.observe(step));
    return () => watcher.disconnect();
  }, []);

  const { paydays, hours } = YEAR[at];
  const later = (date: string) => addDays(date, paydays * 14);

  return (
    <section id="why" className="px-4 pb-10 pt-16 md:px-8 md:pt-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-3xl text-[clamp(2rem,4.6vw,3.5rem)] font-extrabold leading-[1.04] tracking-[-0.03em]">
          Next payday already knows this one
        </h2>
        <div className="mt-8 grid lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div className="sticky top-2 z-[1] h-fit self-start rounded-3xl bg-canary px-1.5 pb-1 pt-6 lg:order-last lg:top-24 lg:px-8 lg:pb-8 lg:pt-12">
            <div className="mx-auto max-w-[470px]">
              <PaperStub
                printKey="year" brief sample name={SAMPLE_CREW[0].name} company={COMPANY}
                pay_period_start={later(FIRST_PAYDAY.pay_period_start)} pay_period_end={later(FIRST_PAYDAY.pay_period_end)} pay_date={later(FIRST_PAYDAY.pay_date)}
                figures={sampleFigures({ ...SAMPLE_CREW[0], hours }, 'TX', Array.from({ length: paydays }, (_, index) => (index % 3 === 1 ? 76 : 80)))}
              />
            </div>
          </div>
          <ol>
            {YEAR.map((step, index) => (
              <li
                key={step.title} ref={(element) => { steps.current[index] = element; }}
                className={cn('flex min-h-[44vh] flex-col justify-center py-8 transition-opacity duration-300 lg:min-h-[58vh]', index !== at && 'opacity-35')}
              >
                <p className="text-lg font-bold text-pen">{shortDate(addDays(FIRST_PAYDAY.pay_date, step.paydays * 14))}</p>
                <h3 className="mt-1 max-w-md text-[clamp(1.5rem,2.6vw,2.125rem)] font-extrabold leading-tight tracking-tight">{step.title}</h3>
                <p className="mt-3 max-w-md text-lg text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/** Everyone's stub comes out of one slot when it scrolls into view. */
function EveryonesStub() {
  const [ref, seen] = useSeen<HTMLDivElement>();

  return (
    <section className="overflow-hidden bg-primary px-4 pt-16 text-primary-foreground md:px-8 md:pt-24">
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-3xl text-[clamp(2rem,4.6vw,3.5rem)] font-extrabold leading-[1.04] tracking-[-0.03em]">
          One button, and everyone’s stub is ready
        </h2>
        <p className="mt-4 max-w-xl text-lg text-white/75">
          Download them together or one at a time, as PDFs to print or send. If your hours already live in Excel or Google Sheets, upload that instead of typing.
        </p>
        <div ref={ref} className="relative mt-12">
          <div className="relative z-[1] h-4 rounded-full bg-canary" />
          <div className="grid grid-cols-2 gap-3 overflow-hidden px-3 pb-14 sm:gap-5 lg:grid-cols-4">
            {SAMPLE_CREW.map((worker, index) => {
              const stub = sampleStub(worker, 'TX');
              return (
                <div
                  key={worker.name} style={{ transitionDelay: `${index * 160}ms` }}
                  className={cn('tear px-4 pb-7 pt-6 transition-transform duration-700 [transition-timing-function:steps(14)] sm:px-5', !seen && '-translate-y-[105%]')}
                >
                  <p className="truncate font-bold">{worker.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{worker.hours} hours</p>
                  <p className="mt-5 border-t-2 border-foreground pt-2 text-sm">Take-home</p>
                  <p className="text-xl font-extrabold tracking-tight">{money(stub.net)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

// List prices read on the companies' own pages in late December 2026. Recheck them before each update of this page.
const RIVALS = [
  { name: 'Patriot Basic Payroll', base: 17, each: 4 },
  { name: 'Gusto Simple', base: 49, each: 6 },
  { name: 'QuickBooks Workforce Payroll', base: 50, each: 7 },
];
const HIGHEST = 50 + 7 * EMPLOYEE_LIMIT;

function Price() {
  const [people, setPeople] = useState(10);
  const [ref, seen] = useSeen<HTMLDivElement>();
  const bars = [
    { name: 'Paystub Buddy', price: MONTHLY_PRICE, ours: true },
    ...RIVALS.map(({ name, base, each }) => ({ name, price: base + each * people, ours: false })),
  ];

  return (
    <section id="price" className="bg-accent px-4 py-16 md:px-8 md:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 className="text-[clamp(2rem,4.6vw,3.5rem)] font-extrabold leading-[1.04] tracking-[-0.03em]">
            ${MONTHLY_PRICE} a month. Not ${MONTHLY_PRICE} a person.
          </h2>
          <p className="mt-4 max-w-lg text-lg text-muted-foreground">
            Your first payroll is free. After that it’s ${MONTHLY_PRICE} a month for up to {EMPLOYEE_LIMIT} employees. We don’t ask for a card
            to start, and you won’t be charged unless you choose to subscribe.
          </p>
          <StartFree className="mt-7" />
        </div>
        <div ref={ref}>
          <label htmlFor="people" className="flex items-baseline justify-between gap-4 text-lg font-bold">
            How many people do you pay? <output htmlFor="people" className="text-4xl font-extrabold tracking-tight text-pen">{people}</output>
          </label>
          <input
            id="people" type="range" min={1} max={EMPLOYEE_LIMIT} value={people} onChange={(e) => setPeople(Number(e.target.value))}
            className="mt-2 h-11 w-full cursor-pointer accent-pen"
          />
          <div className="mt-4 space-y-4">
            {bars.map(({ name, price, ours }) => (
              <div key={name}>
                <div className={cn('flex justify-between gap-4 text-lg', ours && 'font-extrabold')}>
                  <span>{name}</span><span className="font-bold">${price}<span className="text-sm font-normal text-muted-foreground"> a month</span></span>
                </div>
                <div className="mt-1 h-5 overflow-hidden rounded-full bg-white">
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-500 ease-out', ours ? 'bg-canary' : 'bg-foreground')}
                    style={{ width: seen ? `${(price / HIGHEST) * 100}%` : 0 }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            List prices from each company’s own site in late December 2026, before introductory offers. Gusto and QuickBooks also file and pay
            your taxes, which we don’t do. Patriot Basic leaves the filing to you.
          </p>
        </div>
      </div>
    </section>
  );
}

const FOR_YOU = [
  'You pay your staff yourself, by the hour or on a salary',
  'You or your bookkeeper already send in the payroll taxes',
  'Everyone needs a proper stub, every payday',
];
const NOT_FOR_YOU = [
  'You want taxes filed or wages deposited for you. A full payroll service does that',
  'You only pay contractors',
  'You want a stub for yourself. We only serve employers',
];

const QUESTIONS = [
  {
    q: 'Can I rely on the tax amounts?',
    a: 'Treat them as a worked-out draft that you approve. Federal tax follows the method in IRS Publication 15-T, and state tax follows each state’s own withholding rules. You type in the state tax yourself for Connecticut, Hawaii and Maryland, and for any check dated before 2027. Local taxes are yours to add.',
  },
  {
    q: 'Does it file or pay my payroll taxes?',
    a: 'No. It works out what to take from each check and makes the stubs. You or your bookkeeper still send the money to the IRS and your state, and file the returns and W-2s.',
  },
  {
    q: 'Does it work for people on a salary?',
    a: 'Yes. Type their yearly salary once, and every payday fills in that check’s share. You only type hours for the people paid by the hour.',
  },
  {
    q: 'What if I’ve already paid people this year?',
    a: 'Enter each person’s totals so far once. From then on, every payday adds to them.',
  },
  {
    q: 'Who can see my team’s pay?',
    a: 'Only someone signed in to your company. We never ask for bank details or a full Social Security number.',
  },
  {
    q: 'Can I make a stub as proof of income for myself?',
    a: 'No. You set up a company first, its name is on every stub, and you confirm that you’re an employer paying those wages. Using a made-up stub as proof of income is fraud.',
  },
  {
    q: 'Do I have to give my employees pay stubs?',
    a: 'Most states ask employers to give some kind of pay statement, and a few ask for it on paper. Your state labor department has the rule for you.',
  },
];

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <header className="bg-canary px-4 md:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 py-3">
          <a href="#top" className="text-lg font-extrabold tracking-tight">Paystub Buddy</a>
          <nav className="flex items-center gap-1 font-semibold sm:gap-5">
            <a className="hidden h-11 items-center hover:underline sm:flex" href="#why">Why us</a>
            <a className="flex h-11 items-center px-2 hover:underline" href="#price">Price</a>
            <Link className="flex h-11 items-center px-2 hover:underline" to="/auth">Sign in</Link>
          </nav>
        </div>
      </header>

      <main id="top">
        <section className="bg-canary px-4 pb-10 pt-6 md:px-8 md:pb-20 md:pt-10">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
            <div>
              <h1 className="!text-[clamp(2.75rem,6vw,4.875rem)] !leading-[0.96] !tracking-[-0.045em]">
                <span className="block">Type the hours.</span> Hand out the pay stubs.
              </h1>
              <p className="mt-5 max-w-lg text-lg font-medium md:text-xl">
                For small employers. We work out the tax for you to check, and remember everyone’s yearly totals. ${MONTHLY_PRICE} a month for
                the whole team, with no fee per person.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                <StartFree />
                <p className="font-medium">No card needed.</p>
              </div>
            </div>
            <div className="flex min-h-[640px] justify-center"><TryIt /></div>
          </div>
        </section>

        <YearAddsUp />
        <EveryonesStub />
        <Price />

        <section className="px-4 py-16 md:px-8 md:py-28">
          <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight">It’s for you if</h2>
              <ul className="mt-4">{FOR_YOU.map((line) => <li key={line} className="border-t py-3 text-lg">{line}</li>)}</ul>
              <h2 className="mt-10 text-3xl font-extrabold tracking-tight">Pick something else if</h2>
              <ul className="mt-4">{NOT_FOR_YOU.map((line) => <li key={line} className="border-t py-3 text-lg">{line}</li>)}</ul>
            </div>
            <div>
              <h2 className="mb-4 text-3xl font-extrabold tracking-tight">Before you start</h2>
              {QUESTIONS.map(({ q, a }, index) => (
                <details key={q} open={index === 0} className="group border-t">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-bold [&::-webkit-details-marker]:hidden">
                    {q}<span aria-hidden className="text-2xl font-normal transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="max-w-prose pb-5 text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-canary px-4 py-16 text-center md:py-24">
          <h2 className="mx-auto max-w-3xl text-[clamp(2.25rem,5.6vw,4.25rem)] font-extrabold leading-none tracking-[-0.04em]">
            See this payday’s stubs before you pay us anything
          </h2>
          <StartFree className="mt-8" />
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
