// Federal tables, checked against the IRS and SSA. State rules are in stateTaxes.ts.

export type FilingStatus = 'single' | 'married_filing_jointly' | 'married_filing_separately' | 'head_of_household';
export type PayFrequency = 'weekly' | 'bi-weekly' | 'semi-monthly' | 'monthly';

interface TaxBracket {
  min: number;
  max: number;
  rate: number;
  baseTax: number;
}

interface FederalYear {
  brackets: Record<FilingStatus, TaxBracket[]>;
  /** The amount already built into the Pub. 15-T withholding tables, not always the return's standard deduction. */
  standardDeduction: Record<FilingStatus, number>;
  socialSecurityWageBase: number;
}

const RATES = [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];

// Only the thresholds are typed in. The tax at each step is worked out, so it can't be mistyped.
function bracketsFrom(thresholds: [number, number, number, number, number, number]): TaxBracket[] {
  const starts = [0, ...thresholds];
  let baseTax = 0;
  return starts.map((min, i) => {
    if (i > 0) baseTax += (min - starts[i - 1]) * RATES[i - 1];
    return { min, max: starts[i + 1] ?? Infinity, rate: RATES[i], baseTax: Math.round(baseTax * 100) / 100 };
  });
}

/**
 * Sources, read Dec 27, 2026:
 * 2025: Rev. Proc. 2024-40 brackets. The 2025 withholding tables kept the $15,000 / $30,000 / $22,500
 *       deduction after the mid-year law change, so those stay here on purpose.
 * 2026: Rev. Proc. 2025-32 and the 2026 Pub. 15-T.
 * 2027: Rev. Proc. 2026-35 and the 2027 Pub. 15-T.
 * Wage bases: SSA, Contribution and Benefit Base.
 */
export const FEDERAL_TAX_YEARS: Record<number, FederalYear> = {
  2025: {
    brackets: {
      single: bracketsFrom([11925, 48475, 103350, 197300, 250525, 626350]),
      married_filing_jointly: bracketsFrom([23850, 96950, 206700, 394600, 501050, 751600]),
      married_filing_separately: bracketsFrom([11925, 48475, 103350, 197300, 250525, 375800]),
      head_of_household: bracketsFrom([17000, 64850, 103350, 197300, 250500, 626350]),
    },
    standardDeduction: { single: 15000, married_filing_jointly: 30000, married_filing_separately: 15000, head_of_household: 22500 },
    socialSecurityWageBase: 176100,
  },
  2026: {
    brackets: {
      single: bracketsFrom([12400, 50400, 105700, 201775, 256225, 640600]),
      married_filing_jointly: bracketsFrom([24800, 100800, 211400, 403550, 512450, 768700]),
      married_filing_separately: bracketsFrom([12400, 50400, 105700, 201775, 256225, 384350]),
      head_of_household: bracketsFrom([17700, 67450, 105700, 201750, 256200, 640600]),
    },
    standardDeduction: { single: 16100, married_filing_jointly: 32200, married_filing_separately: 16100, head_of_household: 24150 },
    socialSecurityWageBase: 184500,
  },
  2027: {
    brackets: {
      single: bracketsFrom([12800, 52025, 109125, 208325, 264550, 661375]),
      married_filing_jointly: bracketsFrom([25600, 104050, 218250, 416650, 529100, 793650]),
      married_filing_separately: bracketsFrom([12800, 52025, 109125, 208325, 264550, 396825]),
      head_of_household: bracketsFrom([18250, 69650, 109100, 208300, 264550, 661350]),
    },
    standardDeduction: { single: 16600, married_filing_jointly: 33200, married_filing_separately: 16600, head_of_household: 24925 },
    socialSecurityWageBase: 192300,
  },
};

export const LATEST_TAX_YEAR = Math.max(...Object.keys(FEDERAL_TAX_YEARS).map(Number));

// Pub. 15-T, Worksheet 1A. Line 1g applies to a 2020 or later Form W-4. An older form
// counts allowances instead (line 1k) and does not get the line 1g amount.
export const W4_2020_ADJUSTMENT: Record<FilingStatus, number> = {
  single: 8600,
  married_filing_jointly: 12900,
  married_filing_separately: 8600,
  head_of_household: 8600,
};
export const WITHHOLDING_ALLOWANCE = 4300;

export const SOCIAL_SECURITY_RATE = 0.062;
export const MEDICARE_RATE = 0.0145;
// Employers withhold this on pay above $200,000 in the calendar year, whatever the filing status.
export const ADDITIONAL_MEDICARE_RATE = 0.009;
export const ADDITIONAL_MEDICARE_THRESHOLD = 200000;

// Get the number of pay periods per year based on frequency
export function getPayPeriodsPerYear(payFrequency: PayFrequency): number {
  switch (payFrequency) {
    case 'weekly': return 52;
    case 'bi-weekly': return 26;
    case 'semi-monthly': return 24;
    case 'monthly': return 12;
    default: return 26;
  }
}

/** The year whose tables apply. Throws for a year without tables instead of quietly using old ones. */
export function getTaxYear(payDate: Date): number {
  const year = payDate.getFullYear();
  if (!FEDERAL_TAX_YEARS[year]) {
    throw new Error(`There are no tax tables for ${year} yet. Enter the taxes by hand for this pay date.`);
  }
  return year;
}

/** Reads YYYY-MM-DD as a calendar day. new Date('2027-01-01') is still December 31 in the US. */
export function parsePayDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}
