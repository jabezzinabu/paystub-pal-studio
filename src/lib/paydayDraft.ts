// A spoken payday, matched to the people on file and checked before anything is saved. No screen code, so it can be tested.
import { periodProblem, type Period } from './payday';
import { cents } from './payrollSheet';
import { plain, readPayday, type Lang, type Method, type SaidLine } from './sayPayday';
import { parsePayDate } from './taxTables';

export interface KnownPerson {
  id: string;
  kind: 'employee' | 'contractor';
  name: string;
  active: boolean;
  /** Employees on a salary don't need hours. */
  salaried?: boolean;
  pay_rate?: number | null;
  /** Named in this payday and not saved yet. */
  isNew?: boolean;
  language?: Lang;
}

/** One line on the check screen. Amounts are text, so a box can be empty. */
export interface DraftLine {
  id: string;
  heard: string;
  personId: string | null;
  /** What was said, kept apart until it's known who it's for. */
  said: SaidLine;
  hours: string;
  overtime: string;
  bonus: string;
  amount: string;
  method: Method | null;
  job: string;
}

export type Problem = 'who' | 'hours' | 'hoursTwice' | 'amount' | 'amountTwice' | 'moneyForEmployee' | 'hoursForContractor' | 'twice' | 'tooManyHours' | 'noRate';

const text = (value: number | null) => (value === null ? '' : String(value));
const tidy = (name: string) => plain(name).replace(/\s+/g, ' ');

/** Whoever the name fits. Only a single exact fit is used without asking. */
export function findNamed(heard: string, people: KnownPerson[]): { match: KnownPerson | null; maybe: KnownPerson[] } {
  const said = tidy(heard);
  if (!said) return { match: null, maybe: [] };
  const fits = people.filter((person) => {
    const name = tidy(person.name);
    return name === said || name.split(' ')[0] === said || (said.length > 2 && name.startsWith(`${said} `));
  });
  const active = fits.filter((person) => person.active);
  const full = active.filter((person) => tidy(person.name) === said);
  // "Maria" is asked when there's a Maria and a Maria Lopez, unless a full name was said
  if (active.length === 1 && fits.length === 1) return { match: active[0], maybe: [] };
  if (full.length === 1 && said.includes(' ')) return { match: full[0], maybe: [] };
  if (fits.length > 0) return { match: null, maybe: fits };
  const close = people.filter((person) => {
    const name = tidy(person.name);
    const room = said.length > 5 ? 2 : 1;
    const parts = name.split(' ');
    return [name, parts[0], parts[parts.length - 1]].some((one) => distance(one, said) <= room);
  });
  return { match: null, maybe: close.slice(0, 4) };
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, n) => n);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Puts what was said in the boxes its person has. */
export function giveTo(line: DraftLine, person: KnownPerson): DraftLine {
  const { said } = line;
  const given = { ...line, personId: person.id };
  if (person.kind === 'employee') {
    return { ...given, hours: text(said.hours ?? (person.salaried ? null : said.bare)), overtime: text(said.overtime), bonus: text(said.bonus), amount: '' };
  }
  const worked = said.hours !== null && said.rate !== null ? cents((said.hours + (said.overtime || 0)) * said.rate) : null;
  return { ...given, amount: text(said.amount ?? worked ?? said.bare), hours: '', overtime: '', bonus: '' };
}

export const blankDraft = (said?: SaidLine): DraftLine => ({
  // Also the payment's own id once it's saved, so saving again can't make a second one
  id: crypto.randomUUID(), heard: said?.who || '', personId: null,
  said: said || { who: '', hours: null, overtime: null, amount: null, rate: null, bonus: null, bare: null, method: null, job: '', unclear: null },
  hours: '', overtime: '', bonus: '', amount: '', method: said?.method || null, job: said?.job || '',
});

export function draftPayday(words: string, people: KnownPerson[]): { lines: DraftLine[]; unused: string[] } {
  const { lines, unused } = readPayday(words, people.map((person) => person.name));
  return {
    lines: lines.map((said) => {
      const line = blankDraft(said);
      const { match } = findNamed(said.who, people);
      return match ? giveTo(line, match) : line;
    }),
    unused,
  };
}

const amount = (typed: string) => Number(typed) || 0;
const weeksIn = (period: Period) =>
  (Math.round((parsePayDate(period.pay_period_end).getTime() - parsePayDate(period.pay_period_start).getTime()) / 86400000) + 1) / 7;

/** What still has to be answered before a line can be saved. */
export function problemWith(line: DraftLine, people: KnownPerson[], lines: DraftLine[], period: Period): Problem | null {
  const person = people.find((one) => one.id === line.personId);
  if (!person) return 'who';
  if (person.kind === 'contractor') {
    if (amount(line.amount) > 0) return null;
    return line.said.unclear === 'amount' ? 'amountTwice' : line.said.hours !== null ? 'hoursForContractor' : 'amount';
  }
  if (lines.some((other) => other.id !== line.id && other.personId === person.id)) return 'twice';
  if (!person.salaried && !person.pay_rate) return 'noRate';
  // A dollar amount can't become a check: it has no hours, and it may or may not be before taxes
  if (line.said.amount !== null && line.hours === '' && !person.salaried) return 'moneyForEmployee';
  if (line.said.unclear === 'hours' && line.hours === '') return 'hoursTwice';
  if (!person.salaried && amount(line.hours) + amount(line.overtime) + amount(line.bonus) <= 0) return 'hours';
  if (!periodProblem(period) && amount(line.hours) + amount(line.overtime) > weeksIn(period) * 168) return 'tooManyHours';
  return null;
}

/** More than 40 hours a week with no overtime said. Worth a look, not a stop. */
export const mayNeedOvertime = (line: DraftLine, person: KnownPerson | undefined, period: Period) =>
  person?.kind === 'employee' && !person.salaried && !periodProblem(period) && amount(line.overtime) === 0 && amount(line.hours) > weeksIn(period) * 40;
