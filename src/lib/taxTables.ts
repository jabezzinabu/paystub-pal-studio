// Federal tables are checked against the IRS and SSA. State tables are simplified
// and still need checking against each state's own withholding guide.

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

// State Tax Types
type StateTaxType = 'none' | 'flat' | 'graduated';

interface StateTaxNone {
  type: 'none';
}

interface StateTaxFlat {
  type: 'flat';
  rate: number;
  standardDeduction?: number;
}

interface StateTaxGraduated {
  type: 'graduated';
  brackets: { min: number; max: number; rate: number; baseTax: number }[];
  standardDeduction?: number;
}

type StateTaxConfig = StateTaxNone | StateTaxFlat | StateTaxGraduated;

// Simplified state rates. Not checked against each state's withholding guide.
export const STATE_TAXES: Record<string, StateTaxConfig> = {
  // No income tax states
  'AK': { type: 'none' },
  'FL': { type: 'none' },
  'NV': { type: 'none' },
  'NH': { type: 'none' }, // Note: NH taxes interest/dividends only
  'SD': { type: 'none' },
  'TN': { type: 'none' },
  'TX': { type: 'none' },
  'WA': { type: 'none' },
  'WY': { type: 'none' },
  
  // Flat rate states
  'AZ': { type: 'flat', rate: 0.025 },
  'CO': { type: 'flat', rate: 0.0425 },
  'GA': { type: 'flat', rate: 0.0549 },
  'ID': { type: 'flat', rate: 0.058 },
  'IL': { type: 'flat', rate: 0.0495 },
  'IN': { type: 'flat', rate: 0.0305 },
  'IA': { type: 'flat', rate: 0.038 },
  'KS': { type: 'flat', rate: 0.057 }, // Top rate simplified
  'KY': { type: 'flat', rate: 0.04 },
  'LA': { type: 'flat', rate: 0.03 },
  'MA': { type: 'flat', rate: 0.05 },
  'MI': { type: 'flat', rate: 0.0425 },
  'MS': { type: 'flat', rate: 0.05 },
  'NC': { type: 'flat', rate: 0.0475 },
  'ND': { type: 'flat', rate: 0.0195 },
  'OH': { type: 'flat', rate: 0.0357 },
  'OK': { type: 'flat', rate: 0.0475 },
  'PA': { type: 'flat', rate: 0.0307 },
  'UT': { type: 'flat', rate: 0.0465 },
  
  // Graduated rate states (using simplified top marginal rates)
  'AL': {
    type: 'graduated',
    standardDeduction: 2500,
    brackets: [
      { min: 0, max: 500, rate: 0.02, baseTax: 0 },
      { min: 500, max: 3000, rate: 0.04, baseTax: 10 },
      { min: 3000, max: Infinity, rate: 0.05, baseTax: 110 },
    ],
  },
  'AR': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 5100, rate: 0.02, baseTax: 0 },
      { min: 5100, max: 10200, rate: 0.04, baseTax: 102 },
      { min: 10200, max: Infinity, rate: 0.039, baseTax: 306 },
    ],
  },
  'CA': {
    type: 'graduated',
    standardDeduction: 5202,
    brackets: [
      { min: 0, max: 10412, rate: 0.01, baseTax: 0 },
      { min: 10412, max: 24684, rate: 0.02, baseTax: 104.12 },
      { min: 24684, max: 38959, rate: 0.04, baseTax: 389.56 },
      { min: 38959, max: 54081, rate: 0.06, baseTax: 960.56 },
      { min: 54081, max: 68350, rate: 0.08, baseTax: 1867.88 },
      { min: 68350, max: 349137, rate: 0.093, baseTax: 3009.40 },
      { min: 349137, max: 418961, rate: 0.103, baseTax: 29122.59 },
      { min: 418961, max: 698271, rate: 0.113, baseTax: 36314.46 },
      { min: 698271, max: Infinity, rate: 0.123, baseTax: 67876.50 },
    ],
  },
  'CT': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 10000, rate: 0.03, baseTax: 0 },
      { min: 10000, max: 50000, rate: 0.05, baseTax: 300 },
      { min: 50000, max: 100000, rate: 0.055, baseTax: 2300 },
      { min: 100000, max: 200000, rate: 0.06, baseTax: 5050 },
      { min: 200000, max: 250000, rate: 0.065, baseTax: 11050 },
      { min: 250000, max: 500000, rate: 0.069, baseTax: 14300 },
      { min: 500000, max: Infinity, rate: 0.0699, baseTax: 31550 },
    ],
  },
  'DE': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 2000, rate: 0.0, baseTax: 0 },
      { min: 2000, max: 5000, rate: 0.022, baseTax: 0 },
      { min: 5000, max: 10000, rate: 0.039, baseTax: 66 },
      { min: 10000, max: 20000, rate: 0.048, baseTax: 261 },
      { min: 20000, max: 25000, rate: 0.052, baseTax: 741 },
      { min: 25000, max: 60000, rate: 0.0555, baseTax: 1001 },
      { min: 60000, max: Infinity, rate: 0.066, baseTax: 2943.50 },
    ],
  },
  'DC': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 10000, rate: 0.04, baseTax: 0 },
      { min: 10000, max: 40000, rate: 0.06, baseTax: 400 },
      { min: 40000, max: 60000, rate: 0.065, baseTax: 2200 },
      { min: 60000, max: 250000, rate: 0.085, baseTax: 3500 },
      { min: 250000, max: 500000, rate: 0.0925, baseTax: 19650 },
      { min: 500000, max: 1000000, rate: 0.0975, baseTax: 42775 },
      { min: 1000000, max: Infinity, rate: 0.1075, baseTax: 91525 },
    ],
  },
  'HI': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 2400, rate: 0.014, baseTax: 0 },
      { min: 2400, max: 4800, rate: 0.032, baseTax: 33.60 },
      { min: 4800, max: 9600, rate: 0.055, baseTax: 110.40 },
      { min: 9600, max: 14400, rate: 0.064, baseTax: 374.40 },
      { min: 14400, max: 19200, rate: 0.068, baseTax: 681.60 },
      { min: 19200, max: 24000, rate: 0.072, baseTax: 1008 },
      { min: 24000, max: 36000, rate: 0.076, baseTax: 1353.60 },
      { min: 36000, max: 48000, rate: 0.079, baseTax: 2265.60 },
      { min: 48000, max: 150000, rate: 0.0825, baseTax: 3213.60 },
      { min: 150000, max: 175000, rate: 0.09, baseTax: 11628.60 },
      { min: 175000, max: 200000, rate: 0.10, baseTax: 13878.60 },
      { min: 200000, max: Infinity, rate: 0.11, baseTax: 16378.60 },
    ],
  },
  'ME': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 24500, rate: 0.058, baseTax: 0 },
      { min: 24500, max: 58050, rate: 0.0675, baseTax: 1421 },
      { min: 58050, max: Infinity, rate: 0.0715, baseTax: 3685.63 },
    ],
  },
  'MD': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 1000, rate: 0.02, baseTax: 0 },
      { min: 1000, max: 2000, rate: 0.03, baseTax: 20 },
      { min: 2000, max: 3000, rate: 0.04, baseTax: 50 },
      { min: 3000, max: 100000, rate: 0.0475, baseTax: 90 },
      { min: 100000, max: 125000, rate: 0.05, baseTax: 4697.50 },
      { min: 125000, max: 150000, rate: 0.0525, baseTax: 5947.50 },
      { min: 150000, max: 250000, rate: 0.055, baseTax: 7260 },
      { min: 250000, max: Infinity, rate: 0.0575, baseTax: 12760 },
    ],
  },
  'MN': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 31690, rate: 0.0535, baseTax: 0 },
      { min: 31690, max: 104090, rate: 0.068, baseTax: 1695.42 },
      { min: 104090, max: 193240, rate: 0.0785, baseTax: 6618.62 },
      { min: 193240, max: Infinity, rate: 0.0985, baseTax: 13617.90 },
    ],
  },
  'MO': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 1207, rate: 0.0, baseTax: 0 },
      { min: 1207, max: 2414, rate: 0.02, baseTax: 0 },
      { min: 2414, max: 3621, rate: 0.025, baseTax: 24.14 },
      { min: 3621, max: 4828, rate: 0.03, baseTax: 54.32 },
      { min: 4828, max: 6035, rate: 0.035, baseTax: 90.53 },
      { min: 6035, max: 7242, rate: 0.04, baseTax: 132.78 },
      { min: 7242, max: 8449, rate: 0.045, baseTax: 181.06 },
      { min: 8449, max: Infinity, rate: 0.048, baseTax: 235.38 },
    ],
  },
  'MT': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 20500, rate: 0.047, baseTax: 0 },
      { min: 20500, max: Infinity, rate: 0.059, baseTax: 963.50 },
    ],
  },
  'NE': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 3700, rate: 0.0246, baseTax: 0 },
      { min: 3700, max: 22170, rate: 0.0351, baseTax: 91.02 },
      { min: 22170, max: 35730, rate: 0.0501, baseTax: 739.52 },
      { min: 35730, max: Infinity, rate: 0.0584, baseTax: 1418.97 },
    ],
  },
  'NJ': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 20000, rate: 0.014, baseTax: 0 },
      { min: 20000, max: 35000, rate: 0.0175, baseTax: 280 },
      { min: 35000, max: 40000, rate: 0.035, baseTax: 542.50 },
      { min: 40000, max: 75000, rate: 0.05525, baseTax: 717.50 },
      { min: 75000, max: 500000, rate: 0.0637, baseTax: 2651.25 },
      { min: 500000, max: 1000000, rate: 0.0897, baseTax: 29723.75 },
      { min: 1000000, max: Infinity, rate: 0.1075, baseTax: 74573.75 },
    ],
  },
  'NM': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 5500, rate: 0.017, baseTax: 0 },
      { min: 5500, max: 11000, rate: 0.032, baseTax: 93.50 },
      { min: 11000, max: 16000, rate: 0.047, baseTax: 269.50 },
      { min: 16000, max: 210000, rate: 0.049, baseTax: 504.50 },
      { min: 210000, max: Infinity, rate: 0.059, baseTax: 10010.50 },
    ],
  },
  'NY': {
    type: 'graduated',
    standardDeduction: 8000,
    brackets: [
      { min: 0, max: 8500, rate: 0.04, baseTax: 0 },
      { min: 8500, max: 11700, rate: 0.045, baseTax: 340 },
      { min: 11700, max: 13900, rate: 0.0525, baseTax: 484 },
      { min: 13900, max: 80650, rate: 0.0585, baseTax: 599.50 },
      { min: 80650, max: 215400, rate: 0.0625, baseTax: 4504.38 },
      { min: 215400, max: 1077550, rate: 0.0685, baseTax: 12926.25 },
      { min: 1077550, max: 5000000, rate: 0.0965, baseTax: 71984.48 },
      { min: 5000000, max: 25000000, rate: 0.103, baseTax: 450500.08 },
      { min: 25000000, max: Infinity, rate: 0.109, baseTax: 2510500.08 },
    ],
  },
  'OR': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 4300, rate: 0.0475, baseTax: 0 },
      { min: 4300, max: 10750, rate: 0.0675, baseTax: 204.25 },
      { min: 10750, max: 125000, rate: 0.0875, baseTax: 639.63 },
      { min: 125000, max: Infinity, rate: 0.099, baseTax: 10636.50 },
    ],
  },
  'RI': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 73450, rate: 0.0375, baseTax: 0 },
      { min: 73450, max: 166950, rate: 0.0475, baseTax: 2754.38 },
      { min: 166950, max: Infinity, rate: 0.0599, baseTax: 7195.63 },
    ],
  },
  'SC': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 3200, rate: 0.0, baseTax: 0 },
      { min: 3200, max: 16040, rate: 0.03, baseTax: 0 },
      { min: 16040, max: Infinity, rate: 0.064, baseTax: 385.20 },
    ],
  },
  'VT': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 45400, rate: 0.0335, baseTax: 0 },
      { min: 45400, max: 110050, rate: 0.066, baseTax: 1520.90 },
      { min: 110050, max: 229550, rate: 0.076, baseTax: 5787.80 },
      { min: 229550, max: Infinity, rate: 0.0875, baseTax: 14869.80 },
    ],
  },
  'VA': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 3000, rate: 0.02, baseTax: 0 },
      { min: 3000, max: 5000, rate: 0.03, baseTax: 60 },
      { min: 5000, max: 17000, rate: 0.05, baseTax: 120 },
      { min: 17000, max: Infinity, rate: 0.0575, baseTax: 720 },
    ],
  },
  'WV': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 10000, rate: 0.0236, baseTax: 0 },
      { min: 10000, max: 25000, rate: 0.0315, baseTax: 236 },
      { min: 25000, max: 40000, rate: 0.0354, baseTax: 708.50 },
      { min: 40000, max: 60000, rate: 0.0472, baseTax: 1239.50 },
      { min: 60000, max: Infinity, rate: 0.0512, baseTax: 2183.50 },
    ],
  },
  'WI': {
    type: 'graduated',
    brackets: [
      { min: 0, max: 14320, rate: 0.0354, baseTax: 0 },
      { min: 14320, max: 28640, rate: 0.0465, baseTax: 506.93 },
      { min: 28640, max: 315310, rate: 0.053, baseTax: 1172.81 },
      { min: 315310, max: Infinity, rate: 0.0765, baseTax: 16366.34 },
    ],
  },
};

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
