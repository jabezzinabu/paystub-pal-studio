// Turns "Maria, 38 hours. Paid Luis $400 by Zelle for the Johnson job." into lines to check.
// Plain rules, in English and Spanish, that run in the browser: free, and nobody's pay is sent to an AI.
// It only reports what was said. Anything it can't place goes in `unused`, so nothing is dropped quietly.
import { cents } from './payrollSheet';

export type Method = 'cash' | 'check' | 'zelle' | 'bank' | 'card' | 'app';
export type Lang = 'en' | 'es';

export interface SaidLine {
  /** The name as it was said. Empty when no name was heard. */
  who: string;
  hours: number | null;
  overtime: number | null;
  amount: number | null;
  /** An hourly rate said out loud, such as "at $20 an hour". */
  rate: number | null;
  bonus: number | null;
  /** A number with nothing to say whether it's hours or dollars. */
  bare: number | null;
  method: Method | null;
  job: string;
  /** Set when two different numbers were given for one thing, so neither is used. */
  unclear: 'hours' | 'amount' | null;
}

export interface Said {
  lines: SaidLine[];
  /** Words that were heard and not used. */
  unused: string[];
}

/** Lower case, without accents, so "María" and "maria" are the same. */
export const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase().trim();

const set = (words: string) => new Set(words.split(' '));

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  cero: 0, uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21,
  veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600,
  setecientos: 700, ochocientos: 800, novecientos: 900,
};
const TIMES: Record<string, number> = { hundred: 100, thousand: 1000, mil: 1000 };
// "one" and "un" are too common as ordinary words to be a number by themselves
const WEAK = set('one un una uno');

const PAY = set('pay paid pays paying gave give giving send sent owe pague pago pagamos pagar paga pagale di dimos dale envie mande debo');
const NEGATIVE = set("not don't dont didn't didnt doesn't doesnt never nunca cannot can't skip");
const FIX = set('no actually sorry wait correction perdon digo mejor');
const PRONOUN = set('he she him her them they el ella le les lo la');
const JOIN = set('and y e & plus mas also tambien');
const EACH = set('each apiece cada');
const MONEY = set('dollars dollar bucks dolares dolar usd pesos');
const HOURS = set('hours hour hrs hr h horas hora');
const MINUTES = set('minutes minute mins min minutos minuto');
const OVERTIME = set('overtime ot extra extras');
const BONUS = set('bonus tip tips bono propina propinas');
const JOB_END = set('job jobs house home project site office building apartment kitchen bathroom remodel roof yard work trabajo casa proyecto obra oficina edificio apartamento cocina techo jardin');
const FOR = set('for por para at en');
const EVERYONE = set('everyone everybody all todos todas');
const ARTICLE = set('the a an my our el la los las un una mi del');
const MONTH = set('january february march april may june july august september october november december enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre');
const DAY = set('today yesterday monday tuesday wednesday thursday friday saturday sunday hoy ayer lunes martes miercoles jueves viernes sabado domingo');
const FILLER = set(
  'the a an of to by at in on with from per via through using for is was has had have did does do i we you us me my our his her their worked works working work did total altogether '
  + 'get gets got um uh okay ok so then this that these week weeks payday people please just about '
  + 'de del a al en con por para se es fue ha hizo trabajo trabajaron trabaja tiene esta este semana los las un una el la yo nosotros su sus porfavor favor luego pues que',
);
const METHODS: Array<[string[], Method]> = [
  [['cash', 'app'], 'app'], [['direct', 'deposit'], 'bank'], [['bank', 'transfer'], 'bank'], [['wire', 'transfer'], 'bank'],
  [['credit', 'card'], 'card'], [['debit', 'card'], 'card'], [['tarjeta', 'de', 'credito'], 'card'], [['tarjeta', 'de', 'debito'], 'card'],
  [['deposito', 'directo'], 'bank'], [['zelle'], 'zelle'], [['zell'], 'zelle'], [['cash'], 'cash'], [['efectivo'], 'cash'],
  [['check'], 'check'], [['cheque'], 'check'], [['venmo'], 'app'], [['paypal'], 'app'], [['cashapp'], 'app'],
  [['card'], 'card'], [['tarjeta'], 'card'], [['ach'], 'bank'], [['wire'], 'bank'], [['transfer'], 'bank'], [['transferencia'], 'bank'], [['deposito'], 'bank'],
];
const METHOD_WORDS = new Set(METHODS.map(([words]) => words[0]));

interface Token {
  text: string;
  /** Compared in this form. */
  key: string;
  number?: number;
  /** Written with a dollar sign. */
  dollars?: boolean;
  stop?: 'end' | 'comma';
}

function tokenize(text: string): Token[] {
  const raw: Token[] = [];
  const pattern = /(\$\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)(k\b)?|[\p{L}][\p{L}\p{M}'’-]*\.?|[.;!?\n]|,|&/giu;
  for (const match of text.matchAll(pattern)) {
    const [whole, dollar, digits, thousands] = match;
    if (digits) raw.push({ text: whole, key: '#', number: Number(digits.replace(/,/g, '')) * (thousands ? 1000 : 1), dollars: !!dollar });
    else if (whole === ',') raw.push({ text: whole, key: ',', stop: 'comma' });
    else if (/^[.;!?\n]$/.test(whole)) raw.push({ text: whole, key: '.', stop: 'end' });
    else {
      const word = whole.replace(/\.$/, '');
      raw.push({ text: word, key: plain(word) });
      // "J." is an initial. Any other dot ends the sentence.
      if (whole.endsWith('.') && word.length > 1 && !['hrs', 'hr'].includes(plain(word))) raw.push({ text: '.', key: '.', stop: 'end' });
    }
  }
  return joinNumbers(raw);
}

/** "four hundred fifty" and "38 and a half" become one number. */
function joinNumbers(raw: Token[]): Token[] {
  const out: Token[] = [];
  const split: Token[] = raw.flatMap((token): Token[] => {
    const parts = token.key.split('-');
    return parts.length === 2 && parts[0] in UNITS && parts[1] in UNITS ? parts.map((key) => ({ text: key, key })) : [token];
  });
  for (let i = 0; i < split.length; i++) {
    // "A hundred"
    const first = ['a', 'an'].includes(split[i].key) && (split[i + 1]?.key ?? '') in TIMES ? { ...split[i], key: 'one' } : split[i];
    const word = first.key in UNITS;
    if (first.number === undefined && !word) { out.push(first); continue; }
    if (WEAK.has(first.key) && !((split[i + 1]?.key ?? '') in TIMES) && !HOURS.has(split[i + 1]?.key)) { out.push(first); continue; }

    let total = 0;
    let part = first.number ?? UNITS[first.key];
    let last = part;
    const words = [first.text];
    let j = i + 1;
    for (; j < split.length; j++) {
      const { key, text } = split[j];
      const joined = key === 'and' || key === 'y';
      const next = joined ? split[j + 1]?.key : key;
      if (!joined && key in TIMES) {
        if (TIMES[key] === 1000) { total += part * 1000; part = 0; } else part *= 100;
        last = TIMES[key];
      } else if (next in UNITS && !WEAK.has(next) && UNITS[next] < last && UNITS[next] > 0 && (last >= 100 || (last >= 20 && last % 10 === 0 && UNITS[next] < 10)) && (first.number === undefined || last >= 100)
        // "400 and 200" are two numbers. "four hundred and fifty" is one.
      ) {
        part += UNITS[next];
        last = UNITS[next];
        if (joined) { words.push(text); j++; }
      } else break;
      words.push(split[j].text);
    }
    let number = total + part;
    const after = split.slice(j, j + 3).map((token) => token.key);
    if (after[0] === 'and' && after[1] === 'a' && after[2] === 'half') { number += 0.5; j += 3; }
    else if (after[0] === 'y' && after[1] === 'media') { number += 0.5; j += 2; }
    out.push({ text: words.join(' '), key: '#', number, dollars: first.dollars });
    i = j - 1;
  }
  return out;
}

const blankLine = (who = ''): SaidLine => ({
  who, hours: null, overtime: null, amount: null, rate: null, bonus: null, bare: null, method: null, job: '', unclear: null,
});
const hasValue = (line: SaidLine) =>
  line.hours !== null || line.overtime !== null || line.amount !== null || line.bonus !== null || line.bare !== null || line.rate !== null || !!line.unclear;

const KNOWN = [PAY, NEGATIVE, FIX, PRONOUN, JOIN, EACH, MONEY, HOURS, MINUTES, OVERTIME, BONUS, FOR, EVERYONE, ARTICLE, MONTH, DAY, FILLER, JOB_END, set('salary salario sueldo number numero half media')];
const ordinary = (key: string) => KNOWN.some((words) => words.has(key)) || METHOD_WORDS.has(key) || key in TIMES;

/** `names` are the people on file, so they're found however they're typed. */
export function readPayday(text: string, names: string[] = []): Said {
  const tokens = tokenize(text);
  const known = [...new Set(names.flatMap((name) => {
    const parts = plain(name).split(/\s+/).filter(Boolean);
    return [parts.join(' '), parts[0]];
  }))].filter(Boolean).map((name) => name.split(' ')).sort((a, b) => b.length - a.length);

  const lines: SaidLine[] = [];
  const unused: string[] = [];
  let group: SaidLine[] = [];
  let each = false;
  let negative = false;
  let fixing = false;
  let paying = false;
  // Set at a full stop. What follows belongs to someone new, unless it says "him" or only adds how or why.
  let ended = false;
  let words: string[] = [];

  const close = () => {
    const line = group[0];
    if (line && negative) unused.push(words.join(' '));
    else if (line) {
      // "Paid Luis and Pedro $400" could be one payment or two, so it's asked
      if (group.length > 1 && !each && (line.amount ?? line.bare) !== null && line.hours === null) {
        group.forEach((one) => { one.amount = null; one.bare = null; one.unclear = 'amount'; });
      }
      lines.push(...group);
    }
    group = [];
    each = negative = fixing = paying = ended = false;
    words = [];
  };
  const current = () => {
    if (ended) {
      const last = group;
      if (last.length && last.some(hasValue)) { close(); }
      ended = false;
    }
    if (group.length === 0) group = [blankLine()];
    return group;
  };
  const sameAgain = (line: SaidLine) => (key: 'amount' | 'hours') => line[key] !== null && !fixing;

  const put = (field: 'hours' | 'overtime' | 'amount' | 'rate' | 'bonus' | 'bare', value: number) => {
    let now = current();
    const clash = sameAgain(now[0]);
    if (field === 'bare' && fixing) field = now[0].hours !== null ? 'hours' : now[0].amount !== null ? 'amount' : 'bare';
    if (field === 'bare' && now[0].amount !== null && now[0].hours === null) field = 'amount';
    if (field === 'amount' && (clash('amount') || (now[0].bare !== null && !fixing))) {
      // A second payment to the same person
      const who = now.map((line) => line.who);
      const wasPaying = paying;
      close();
      paying = wasPaying;
      now = group = who.map((name) => blankLine(name));
    }
    if (field === 'hours' && clash('hours') && now[0].hours !== value) {
      now.forEach((line) => { line.hours = null; line.unclear = 'hours'; });
      return;
    }
    if (now[0].unclear && !fixing) { unused.push(String(value)); return; }
    now.forEach((line) => { line[field] = value; if (fixing) line.unclear = null; });
    fixing = false;
  };

  /** Where a name starting here ends, or the same place when there's none. */
  const nameAt = (at: number, afterPay: boolean): number => {
    const match = known.find((parts) => parts.every((part, n) => tokens[at + n]?.key.replace(/'s$/, '') === part));
    const first = tokens[at];
    if (!first || first.stop || first.number !== undefined) return at;
    // "May" and "Will" are names here only when someone on file is called that
    if (!match && (ordinary(first.key) || first.key in UNITS)) return at;
    const capital = (token?: Token) => !!token && !token.stop && token.number === undefined && /^\p{Lu}/u.test(token.text) && !ordinary(token.key);
    const starts = at === 0 || !!tokens[at - 1].stop;
    const next = tokens[at + 1];
    const followed = !next || next.stop === 'comma' || next.number !== undefined || JOIN.has(next.key) || FILLER.has(next.key);
    if (!match && !capital(first) && !afterPay && !(starts && (followed || tokens[at + 2]?.number !== undefined))) return at;
    let end = at + (match?.length || 1);
    while (capital(tokens[end]) && capital(tokens[end - 1]) && end - at < 4
      && !known.some((parts) => parts.every((part, n) => tokens[end + n]?.key === part))) end++;
    // Typed without capitals: "paid luis ortega 400"
    if (!match && end === at + 1 && !capital(first) && tokens[end] && !tokens[end].stop && tokens[end].number === undefined && !ordinary(tokens[end].key)) end++;
    return end;
  };

  /** Spanish says "le pagué a Luis", where "le" is Luis and not whoever came before. */
  const namedSoon = (at: number) => [1, 2, 3].some((n) => {
    const between = tokens.slice(at + 1, at + n);
    return between.every((one) => !one.stop && one.number === undefined) && nameAt(at + n, PAY.has(tokens[at + n - 1]?.key) || ['a', 'to'].includes(tokens[at + n - 1]?.key)) > at + n;
  });

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const { key } = token;
    const next = tokens[i + 1];
    const before = tokens[i - 1];
    if (!token.stop) words.push(token.text);
    if (token.stop === 'end') { ended = true; paying = false; continue; }
    if (token.stop) continue;

    if (token.number !== undefined) {
      if (before && MONTH.has(before.key)) { unused.push(`${before.text} ${token.text}`); continue; }
      let at = i + 1;
      let kind: 'hours' | 'overtime' | 'amount' | 'rate' | 'bonus' | 'bare' = token.dollars ? 'amount' : 'bare';
      let value = token.number;
      if (MONEY.has(tokens[at]?.key)) { kind = 'amount'; at++; }
      if (kind === 'amount' || before?.key === 'at' || before?.key === 'a') {
        const unit = tokens.slice(at, at + 2).map((one) => one.key);
        const perHour = ['an', 'per', 'la', 'por', 'a', 'each'].includes(unit[0]) && HOURS.has(unit[1]);
        if (perHour) { kind = 'rate'; at += 2; } else if (before?.key === 'at' && current()[0].hours !== null) kind = 'rate';
      }
      if (kind === 'bare' && OVERTIME.has(tokens[at]?.key) && HOURS.has(tokens[at + 1]?.key)) { kind = 'overtime'; at += 2; }
      else if (kind === 'bare' && HOURS.has(tokens[at]?.key)) {
        kind = 'hours';
        at++;
        if (tokens[at]?.number !== undefined && MINUTES.has(tokens[at + 1]?.key)) { value += tokens[at].number! / 60; at += 2; }
        else if (JOIN.has(tokens[at]?.key) && tokens[at + 1]?.number !== undefined && MINUTES.has(tokens[at + 2]?.key)) { value += tokens[at + 1].number! / 60; at += 3; }
        else if (tokens[at]?.key === 'and' && tokens[at + 1]?.key === 'a' && tokens[at + 2]?.key === 'half') { value += 0.5; at += 3; }
        else if (tokens[at]?.key === 'y' && tokens[at + 1]?.key === 'media') { value += 0.5; at += 2; }
        const of = ['of', 'de'].includes(tokens[at]?.key) ? 1 : 0;
        if (OVERTIME.has(tokens[at + of]?.key)) { kind = 'overtime'; at += of + 1; }
      } else if (kind === 'bare' && OVERTIME.has(tokens[at]?.key)) { kind = 'overtime'; at++; }
      if (kind === 'amount' || kind === 'bare') {
        const of = ['of', 'de', 'in'].includes(tokens[at]?.key) ? 1 : 0;
        const said = [before?.key, tokens[i - 2]?.key];
        if (BONUS.has(tokens[at + of]?.key)) { kind = 'bonus'; at += of + 1; }
        else if (BONUS.has(said[0]) || (['of', 'de'].includes(said[0]) && BONUS.has(said[1]))) kind = 'bonus';
        else if (kind === 'bare' && OVERTIME.has(said[0])) kind = 'overtime';
      } else if (kind === 'hours' && OVERTIME.has(before?.key)) kind = 'overtime';
      if (kind === 'bare' && paying) kind = 'amount';
      // "$400 to Luis, 38 hours for Maria" starts someone new
      const named = ['for', 'to', 'para', 'a'].includes(tokens[at]?.key) ? known.find((parts) => parts.every((part, n) => tokens[at + 1 + n]?.key === part)) : undefined;
      if (named && !JOB_END.has(tokens[at + 1 + named.length]?.key) && group.some((line) => line.who && hasValue(line))) {
        const text = words.pop()!;
        close();
        words = [text];
      }
      // "2 overtime" after a full stop is still the same person
      if (ended && (kind === 'overtime' || kind === 'bonus') && group.some((line) => line.who)) ended = false;
      // "From 8 to 5" or "two fifty": two numbers that could mean anything
      const unclear = tokens[at]?.number !== undefined || (kind === 'bare' && !ended && group.some((line) => line.bare !== null) && !fixing);
      if (unclear && (kind === 'bare' || kind === 'amount')) {
        current().forEach((line) => { line.bare = null; line.unclear = paying || kind === 'amount' ? 'amount' : 'hours'; });
        words.push(...tokens.slice(i + 1, at + 1).map((one) => one.text));
        i = tokens[at]?.number !== undefined ? at : at - 1;
        continue;
      }
      put(kind, cents(value));
      words.push(...tokens.slice(i + 1, at).map((one) => one.text));
      i = at - 1;
      continue;
    }

    // "for the Johnson job", once there's someone it can belong to. "for Maria" before that is a person.
    if (FOR.has(key) && next && !next.stop && next.number === undefined && (group.some((line) => line.who || hasValue(line)))) {
      let at = i + 1;
      const person = group.every((line) => !line.who) && nameAt(at, true) > at;
      if (!person) {
        while (ARTICLE.has(tokens[at]?.key)) at++;
        const from = at;
        while (tokens[at] && !tokens[at].stop && tokens[at].number === undefined && at - from < 6) {
          const word = tokens[at].key;
          if (JOB_END.has(word)) {
            // "the Johnson job" is Johnson. "trabajo de Johnson" goes on.
            if (['de', 'del'].includes(tokens[at + 1]?.key)) { at += 2; while (ARTICLE.has(tokens[at]?.key)) at++; continue; }
            at++;
            while (JOB_END.has(tokens[at]?.key)) at++;
            break;
          }
          if (JOIN.has(word) || PAY.has(word) || METHOD_WORDS.has(word) || NEGATIVE.has(word) || ['by', 'in', 'via', 'with', 'con', 'en', 'por'].includes(word)) break;
          at++;
        }
        if (at > from) {
          const job = tokens.slice(from, at).map((one) => one.text).join(' ')
            .replace(/^(trabajo|proyecto|obra) (de la|de los|de las|del|de) /i, '').replace(/ (jobs?|project)$/i, '');
          // Time worked, not a job: "for this week"
          if (['this', 'that', 'last', 'esta', 'este'].includes(tokens[from].key) || DAY.has(tokens[from].key)) { i = at - 1; continue; }
          current().forEach((line) => { line.job = line.job ? `${line.job}, ${job}` : job; });
          words.push(...tokens.slice(i + 1, at).map((one) => one.text));
          i = at - 1;
          continue;
        }
      }
    }

    const method = METHOD_WORDS.has(key) && METHODS.find(([parts]) => parts.every((part, n) => tokens[i + n]?.key === part));
    if (method && nameAt(i, false) === i) {
      // Only adds to the line before, so a full stop doesn't end it: "Paid Luis 400. Cash."
      if (ended && group.length) ended = false;
      current().forEach((line) => { line.method = method[1]; });
      i += method[0].length - 1;
      words.push(...method[0].slice(1));
      // A check number isn't money
      if (method[1] === 'check') {
        const label = ['number', 'no', 'numero'].includes(tokens[i + 1]?.key) ? 1 : 0;
        if (label && tokens[i + 2]?.number !== undefined) i += 2;
      }
      continue;
    }

    const correction = FIX.has(key) && (key !== 'no' || !next || next.stop === 'comma' || next.number !== undefined || FIX.has(next.key));
    if (correction) { fixing = true; ended = false; continue; }
    if (NEGATIVE.has(key) || key === 'no') {
      if (group.some(hasValue)) { const text = words.pop()!; close(); words = [text]; }
      if (ended) { const text = words.pop()!; close(); words = [text]; }
      negative = true;
      if (group.length === 0) group = [blankLine()];
      continue;
    }
    if (EACH.has(key)) { each = true; if (key === 'cada' && ['uno', 'una'].includes(next?.key)) i++; continue; }

    const end = nameAt(i, paying || PAY.has(before?.key) || ['to', 'a'].includes(before?.key));
    if (end > i) {
      const who = tokens.slice(i, end).map((one) => one.text).join(' ').replace(/['’]s$/, '');
      const text = words.pop()!;
      const joined = group.some((line) => line.who) && !group.some(hasValue) && !ended;
      if (joined && !fixing) group.push({ ...group[0], who });
      else if (group.length && group.every((line) => !line.who) && !ended) group.forEach((line) => { line.who = who; });
      else if (joined) group[group.length - 1].who = who;
      else {
        const wasPaying = paying;
        close();
        // "Paid Luis 400 and Pedro 300"
        paying = wasPaying;
        group = [blankLine(who)];
      }
      fixing = false;
      words.push(text, ...tokens.slice(i + 1, end).map((one) => one.text));
      i = end - 1;
      continue;
    }

    if (PAY.has(key)) {
      if (group.some(hasValue) && !(next && METHOD_WORDS.has(next.key)) && !['by', 'in', 'with', 'con', 'en'].includes(next?.key)) {
        const text = words.pop()!;
        const who = group.map((line) => line.who);
        const him = !namedSoon(i) && tokens.slice(Math.max(0, i - 1), i + 2).some((one) => PRONOUN.has(one.key));
        close();
        words = [text];
        if (him) group = who.map((name) => blankLine(name));
      }
      // "Don't pay Luis. Gave Pedro $300."
      else if (ended && group.some((line) => line.who) && (negative || namedSoon(i))) {
        const text = words.pop()!;
        close();
        words = [text];
      }
      ended = false;
      paying = true;
      continue;
    }
    if (PRONOUN.has(key) && !ARTICLE.has(key) && !namedSoon(i)) {
      // "Him" is whoever came last
      if (ended && group.length) { ended = false; continue; }
      if (!group.length && lines.length) { group = [blankLine(lines[lines.length - 1].who)]; }
      continue;
    }
    if (ordinary(key) || key in UNITS) continue;
    unused.push(token.text);
  }
  close();

  // Something like "by check" on its own belongs to the line before it
  const kept: SaidLine[] = [];
  for (const line of lines) {
    const last = kept[kept.length - 1];
    if (!line.who && !hasValue(line)) {
      if (last) { last.method ??= line.method; last.job ||= line.job; }
      continue;
    }
    kept.push(line);
  }
  return { lines: kept, unused: unused.filter(Boolean) };
}
