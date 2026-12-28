import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EMPLOYEE_LIMIT, MONTHLY_PRICE, SUPPORT_EMAIL } from '@/lib/plan';
import { MAX_HOURS, SAMPLE_CREW, SAMPLE_PERIOD, sampleStub, toHours } from '@/lib/sampleCrew';
import { getSupportedStates } from '@/lib/taxCalculator';
import './landing.css';

const STATES = getSupportedStates();
const money = (amount: number) => amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

const STEPS = [
  {
    title: 'Fill in one spreadsheet',
    text: 'Download the template and add a row for each employee: hours, pay rate, state and pay dates. Excel and Google Sheets both work.',
  },
  {
    title: 'Check the taxes',
    text: 'Leave the tax columns blank and we work them out. You see every row before a single stub is made, and any amount you type in stays.',
  },
  {
    title: 'Hand out the stubs',
    text: 'Get a PDF stub for each person, one at a time or all together in a zip file. Next payday, the year-to-date totals pick up where these left off.',
  },
];

const CHOICES = [
  {
    name: 'A pay stub website',
    points: [
      'Usually charges for every stub',
      'Some delete your details afterward, so you type the crew in again',
      'You work out and enter each person’s year-to-date totals',
    ],
  },
  {
    name: 'Paystub Buddy',
    ours: true,
    points: [
      'One flat price for the whole crew',
      'Remembers your employees from one payday to the next',
      'Carries each person’s year-to-date totals forward for you',
    ],
  },
  {
    name: 'A full payroll service',
    points: [
      'Charges a base price plus a fee for each person',
      'Remembers your employees and their totals',
      'Files and pays your taxes too. Worth it if you want that done for you',
    ],
  },
];

// What 10 employees cost in a month with two paydays. List prices read on the companies' own pages in late
// December 2026: Patriot Basic $17 + $4 each, Gusto Simple $49 + $6 each, QuickBooks Workforce Payroll $50 + $7 each,
// EzPayStubs $6.99 a stub on orders of 10 to 49 (20 stubs is $139.80). Recheck them before each update of this page.
const CREW_OF_TEN = [
  { name: 'Paystub Buddy', price: MONTHLY_PRICE, ours: true },
  { name: 'Patriot Basic Payroll', price: 57 },
  { name: 'Gusto Simple', price: 109 },
  { name: 'QuickBooks Workforce Payroll', price: 120 },
  { name: 'EzPayStubs, 20 stubs', price: 140 },
];
const HIGHEST = Math.max(...CREW_OF_TEN.map(({ price }) => price));

const SAFEGUARDS = [
  {
    title: 'Your records stay yours',
    text: 'Only someone signed in to your company can open its employees and stubs. We never ask for bank details or a full Social Security number.',
  },
  {
    title: 'You approve every tax amount',
    text: 'Federal tax follows the method in IRS Publication 15-T. State tax follows each state’s own withholding rules, and the app tells you when a state hasn’t released its new figures yet.',
  },
  {
    title: 'Made only for employers',
    text: 'You set up a company first, and its name is on every stub. Paystub Buddy isn’t for making proof of income for yourself, and using it that way is fraud.',
  },
];

const QUESTIONS = [
  {
    q: 'Does it file or pay my payroll taxes?',
    a: 'No. It works out what to take from each check and makes the stubs. You or your bookkeeper still send the money to the IRS and your state, and file the returns and W-2s.',
  },
  {
    q: 'Can I rely on the tax amounts?',
    a: 'Treat them as a worked-out draft that you approve. The federal amounts follow the IRS percentage method. For state tax you type in the amount yourself in Connecticut, Hawaii and Maryland, and for any check dated before 2027. Local taxes are yours to add.',
  },
  {
    q: 'Do I have to give my employees pay stubs?',
    a: 'Most states ask employers to give some kind of pay statement, and a few ask for it on paper. Your state labor department has the rule for you.',
  },
  {
    q: 'What if I’ve already paid people this year?',
    a: 'Type each person’s year-to-date totals into the spreadsheet once. From then on the app adds to them.',
  },
];

function SampleSheet() {
  const [crew, setCrew] = useState(SAMPLE_CREW.map((worker) => ({ ...worker, text: String(worker.hours) })));
  const [state, setState] = useState('TX');
  const [picked, setPicked] = useState(0);
  const stubs = crew.map((worker) => sampleStub(worker, state));
  const stub = stubs[picked];

  const lines: Array<[string, string]> = [
    ['Federal tax', money(stub.federal)],
    ['State tax', stub.state === null ? 'You type this in' : money(stub.state)],
    ['Social Security', money(stub.socialSecurity)],
    ['Medicare', money(stub.medicare)],
  ];
  if (stub.statePrograms > 0) lines.push(['State programs', money(stub.statePrograms)]);

  return (
    <div className="lp-demo">
      <div className="lp-sheet">
        <div className="lp-sheet-top">
          <p>Change the hours and see the pay</p>
          <label>
            State
            <select id="sample-state" value={state} onChange={(e) => setState(e.target.value)}>
              {STATES.map(({ code, name }) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
          </label>
        </div>
        <table>
          <thead>
            <tr><th>Employee</th><th>Hours</th><th className="lp-wide">Rate</th><th>Taxes</th><th>Take-home</th></tr>
          </thead>
          <tbody>
            {crew.map((worker, index) => (
              <tr key={worker.name} className={index === picked ? 'lp-picked' : undefined}>
                <td>
                  <button type="button" aria-pressed={index === picked} onClick={() => setPicked(index)}>
                    {worker.name}
                  </button>
                </td>
                <td>
                  <input
                    id={`sample-hours-${index}`}
                    aria-label={`Hours for ${worker.name}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={MAX_HOURS}
                    step={0.5}
                    value={worker.text}
                    onFocus={() => setPicked(index)}
                    onChange={(e) => {
                      const text = e.target.value;
                      setCrew(crew.map((other, i) => (i === index ? { ...other, text, hours: toHours(text) } : other)));
                    }}
                  />
                </td>
                <td className="lp-wide">{money(worker.rate)}</td>
                <td>{money(stubs[index].taxes)}</td>
                <td><strong>{money(stubs[index].net)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="lp-note">
          Made-up crew, paid every two weeks, filing as single. Up to {MAX_HOURS} hours here. The app also takes overtime, bonuses and deductions.
        </p>
      </div>

      <div className="lp-stub" aria-live="polite">
        <div className="lp-stub-head">
          <div>
            <strong>Sample Cleaning Co.</strong>
            <span>Earnings statement</span>
          </div>
          <span className="lp-sample">Sample</span>
        </div>
        <dl>
          <div><dt>Employee</dt><dd>{stub.name}</dd></div>
          <div><dt>Pay period</dt><dd>{SAMPLE_PERIOD.start} to {SAMPLE_PERIOD.end}</dd></div>
          <div><dt>Pay date</dt><dd>{SAMPLE_PERIOD.payDateLabel}</dd></div>
        </dl>
        <dl>
          <div><dt>{stub.hours} hours at {money(stub.rate)}</dt><dd>{money(stub.gross)}</dd></div>
          {lines.map(([name, amount]) => (
            <div key={name}><dt>{name}</dt><dd>{amount}</dd></div>
          ))}
        </dl>
        <div className="lp-net"><span>{stub.state === null ? 'Before state tax' : 'Take-home pay'}</span><strong>{money(stub.net)}</strong></div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="lp">
      <header className="lp-band lp-nav">
        <a className="lp-logo" href="#top">Paystub Buddy</a>
        <nav>
          <a href="#why">Why us</a>
          <a href="#how">How it works</a>
          <a href="#price">Price</a>
          <Link to="/auth">Sign in</Link>
        </nav>
      </header>

      <main id="top">
        <section className="lp-band lp-hero">
          <div className="lp-pitch">
            <h1>Pay stubs for your whole crew, from one spreadsheet</h1>
            <p>
              You enter the hours. Paystub Buddy works out the tax for you to check, makes everyone’s stub, and carries
              their year-to-date totals to the next payday. One flat price, with no fee per person.
            </p>
            <Link className="lp-cta" to="/auth?new=1">Run your first payroll free</Link>
            <p className="lp-small">For employers with up to {EMPLOYEE_LIMIT} employees. No card needed.</p>
          </div>
          <SampleSheet />
        </section>

        <section className="lp-band lp-why" id="why">
          <h2>No fee per person. No starting over every payday.</h2>
          <div className="lp-choices">
            {CHOICES.map(({ name, points, ours }) => (
              <div key={name} className={ours ? 'lp-choice lp-mine' : 'lp-choice'}>
                <h3>{name}</h3>
                <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-band lp-how" id="how">
          <h2>Three steps every payday</h2>
          <ol className="lp-steps">
            {STEPS.map(({ title, text }) => (
              <li key={title}><h3>{title}</h3><p>{text}</p></li>
            ))}
          </ol>
        </section>

        <section className="lp-band lp-fit">
          <div>
            <h2>It’s for you if</h2>
            <ul>
              <li>You pay hourly staff yourself and already track their hours in a spreadsheet</li>
              <li>You or your bookkeeper already send in the payroll taxes</li>
              <li>You need a proper stub for everyone, without typing them one by one</li>
            </ul>
          </div>
          <div>
            <h2>Pick something else if</h2>
            <ul>
              <li>You want your taxes filed and paid for you, or wages sent by direct deposit. A full payroll service does that</li>
              <li>You only pay contractors</li>
              <li>You want a stub for yourself. We only serve employers</li>
            </ul>
          </div>
        </section>

        <section className="lp-band lp-price" id="price">
          <div>
            <h2>${MONTHLY_PRICE} a month for your whole crew</h2>
            <p>
              Your first payroll is free. After that it’s ${MONTHLY_PRICE} a month for up to {EMPLOYEE_LIMIT} employees.
              We don’t ask for a card to start, and you won’t be charged unless you choose to subscribe.
            </p>
            <Link className="lp-cta" to="/auth?new=1">Run your first payroll free</Link>
          </div>
          <figure>
            <figcaption>What a crew of 10 costs with two paydays a month</figcaption>
            {CREW_OF_TEN.map(({ name, price, ours }) => (
              <div key={name} className={ours ? 'lp-bar lp-ours' : 'lp-bar'}>
                <span>{name}</span>
                <strong>${price}</strong>
                <i style={{ width: `${(price / HIGHEST) * 100}%` }} />
              </div>
            ))}
            <p className="lp-note">
              List prices from each company’s own site in late December 2026, before introductory offers. Gusto and QuickBooks
              also file and pay your taxes, which we don’t do. Patriot Basic leaves the filing to you.
            </p>
          </figure>
        </section>

        <section className="lp-band">
          <h2>Careful with your crew’s pay</h2>
          <div className="lp-steps">
            {SAFEGUARDS.map(({ title, text }) => (
              <div key={title}><h3>{title}</h3><p>{text}</p></div>
            ))}
          </div>
        </section>

        <section className="lp-band lp-last">
          <h2>Before you start</h2>
          <div className="lp-faq">
            {QUESTIONS.map(({ q, a }) => (
              <div key={q}><h3>{q}</h3><p>{a}</p></div>
            ))}
          </div>
          <Link className="lp-cta" to="/auth?new=1">Run your first payroll free</Link>
        </section>
      </main>

      <footer className="lp-band lp-foot">
        <p>Paystub Buddy makes pay stubs for employers. It doesn’t file taxes, move money or give tax advice.
          {SUPPORT_EMAIL && ' When you write to us, please leave out pay records and Social Security numbers.'}</p>
        <nav>
          <Link to="/privacy">Privacy</Link>
          <Link to="/auth">Sign in</Link>
          {SUPPORT_EMAIL && <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>}
        </nav>
      </footer>
    </div>
  );
}
