type Figures = { gross_pay: number; federal_tax: number; state_tax: number; social_security: number; medicare: number };

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * What one payday's stubs mean for the employer: the income tax and FICA taken from the checks,
 * the employer's matching share of FICA, and the state tax taken. The extra 0.9% Medicare on very
 * high pay has no match. Unemployment taxes and state programs are not in these figures.
 */
export function taxesDue(stubs: Figures[]) {
  const sum = (pick: (stub: Figures) => number) => cents(stubs.reduce((total, stub) => total + (pick(stub) || 0), 0));
  const federalWithheld = sum((s) => s.federal_tax);
  const ficaWithheld = sum((s) => s.social_security + s.medicare);
  const ficaMatch = sum((s) => s.social_security + Math.min(s.medicare, cents(s.gross_pay * 0.0145)));
  return { federalWithheld, ficaWithheld, ficaMatch, federal: cents(federalWithheld + ficaWithheld + ficaMatch), state: sum((s) => s.state_tax) };
}
