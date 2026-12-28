import type { FilingStatus } from './taxTables';

/**
 * State income tax withholding and the state programs taken from an employee's pay, for wages paid in 2027.
 *
 * Read Dec 27, 2026. "published" means the state has released these figures for 2027, or says its current
 * ones carry on. "latest" means it had not released 2027 figures yet, so its most recent ones are used and
 * the person running payroll is told. Pay dates outside 2027 are not calculated: state tables change every
 * year, and several changed in the middle of 2026.
 *
 * When a new year is added, re-read every source below. Do not carry a year forward.
 */
export const STATE_TAX_YEAR = 2027;

const SOCIAL_SECURITY_BASE = 192300;

export interface StateTaxInput {
  /** Pay for this check after pre-tax deductions. */
  taxablePay: number;
  /** Pay for this check before any deductions. */
  grossPay: number;
  periodsPerYear: number;
  filingStatus: FilingStatus;
  allowances: number;
  /** Federal income tax on this check. Alabama and Oregon subtract it. */
  federalTax: number;
  /** Social Security and Medicare on this check. Massachusetts subtracts the first $2,000 a year. */
  ficaTax: number;
  /** Gross pay earlier in the same calendar year. */
  ytdGrossPay: number;
}

/** Where a bracket starts, its rate, and the tax already due at that point as the state prints it. */
type Bracket = [start: number, rate: number, base?: number];

interface StateRule {
  figures: 'published' | 'latest';
  source: string;
  note?: string;
  /** Tax for the whole year. `annualPay` is taxablePay times periodsPerYear. */
  annualTax: (annualPay: number, input: StateTaxInput) => number;
  roundToDollar?: boolean;
}

function fromBrackets(income: number, brackets: Bracket[]): number {
  if (income <= 0) return 0;
  let tax = 0;
  let running = 0;
  for (let i = 0; i < brackets.length; i++) {
    const [start, rate, base] = brackets[i];
    if (i > 0) {
      const [previousStart, previousRate] = brackets[i - 1];
      running += (start - previousStart) * previousRate;
    }
    if (base !== undefined) running = base;
    if (income > start) tax = running + (income - start) * rate;
  }
  return tax;
}

const isJoint = (input: StateTaxInput) => input.filingStatus === 'married_filing_jointly';
const isHeadOfHousehold = (input: StateTaxInput) => input.filingStatus === 'head_of_household';
const above = (amount: number, floor: number) => Math.max(0, amount - floor);

// Several states give a couple more room only when one spouse has no job, which the app does not ask.
// Those rules use the two-job amount, because withholding too much comes back as a refund.
const BOTH_WORK = 'For a married couple this assumes both spouses work, which withholds more.';

const NJ_NOTE = 'Uses Table A or B by filing status. An employee whose NJ-W4 line 3 picks another table needs it done by hand.';

export const NO_INCOME_TAX_STATES = ['AK', 'FL', 'NV', 'NH', 'SD', 'TN', 'TX', 'WA', 'WY'];

/** States the app will not work out, and why. The tax has to be typed in. */
export const BY_HAND_STATES: Record<string, string> = {
  CT: 'Connecticut uses a code from Form CT-W4 and its own lookup tables, so enter the state tax by hand.',
  HI: 'Hawaii has not adopted its 2027 tables yet, so enter the state tax by hand.',
  MD: 'Maryland withholds state and county tax together, and the app does not know the county, so enter it by hand.',
};

const NEW_YORK_SHARED: Bracket[] = [
  [0, 0.038], [8500, 0.043, 323], [11700, 0.0505, 461], [13900, 0.053, 572], [80650, 0.058, 4109],
];

export const STATE_RULES: Record<string, StateRule> = {
  AL: {
    figures: 'latest',
    source: 'Alabama withholding tables and instructions, Rev. January 2026',
    note: 'The first state allowance counts as the personal exemption and any others as dependents.',
    annualTax: (pay, input) => {
      const { filingStatus: status, allowances, federalTax, periodsPerYear } = input;
      const joint = isJoint(input);
      const separate = status === 'married_filing_separately';
      const steps = Math.ceil(above(pay, 25999) / 500);
      let deduction: number;
      if (joint) deduction = pay >= 35500 ? 5000 : 8500 - 175 * steps;
      else if (separate) deduction = pay >= 17750 ? 2500 : 4250 - 88 * Math.ceil(above(pay, 12999) / 250);
      else if (isHeadOfHousehold(input)) deduction = pay >= 35500 ? 2500 : 5200 - 135 * steps;
      else deduction = pay >= 35500 ? 2500 : 3000 - 25 * steps;
      const personal = allowances === 0 ? 0 : joint || isHeadOfHousehold(input) ? 3000 : 1500;
      const perDependent = pay <= 50000 ? 1000 : pay <= 100000 ? 500 : 300;
      const income = pay - federalTax * periodsPerYear - deduction - personal
        - perDependent * Math.max(0, allowances - 1);
      return fromBrackets(income, joint ? [[0, 0.02], [1000, 0.04], [6000, 0.05]] : [[0, 0.02], [500, 0.04], [3000, 0.05]]);
    },
  },
  AZ: {
    figures: 'published',
    source: 'Arizona Form A-4 employer instructions',
    note: 'Arizona employees choose their own rate on Form A-4. This uses the 2% default.',
    annualTax: (pay) => pay * 0.02,
  },
  AR: {
    figures: 'latest',
    source: 'Arkansas withholding tax formula, effective January 1, 2026',
    annualTax: (pay, { allowances }) => {
      let income = above(pay, 2470);
      if (income < 100001) income = Math.floor(income / 100) * 100 + 50;
      let tax = 0;
      if (income >= 26400) {
        // Above $94,700 the amount subtracted falls by $10 for each $100, down to $79.90.
        const subtract = income <= 94700
          ? 367.16
          : Math.max(79.9, 369.9 - 10 * Math.floor((income - 94701) / 100));
        tax = income * 0.037 - subtract;
      } else if (income >= 16000) tax = income * 0.034 - 287.97;
      else if (income >= 11200) tax = income * 0.03 - 223.97;
      else if (income >= 5600) tax = income * 0.02 - 111.98;
      return Math.max(0, Math.round(tax) - 29 * allowances);
    },
  },
  CA: {
    figures: 'published',
    source: 'California EDD, 2027 Withholding Schedules, Method B',
    annualTax: (pay, input) => {
      const { allowances, periodsPerYear } = input;
      const wide = isHeadOfHousehold(input) || (isJoint(input) && allowances >= 2);
      // The low income cutoff is printed for each pay period, already rounded.
      const cutoffs: Record<number, [number, number]> = { 52: [376, 751], 26: [751, 1502], 24: [814, 1627], 12: [1627, 3255] };
      const cutoff = cutoffs[periodsPerYear];
      if (cutoff && pay / periodsPerYear <= cutoff[wide ? 1 : 0]) return 0;
      const income = above(pay, wide ? 11800 : 5900);
      const single: Bracket[] = [
        [0, 0.011], [11456, 0.022, 126.02], [27157, 0.044, 471.44], [42861, 0.066, 1162.42], [59498, 0.088, 2260.46],
        [75197, 0.1023, 3641.97], [384109, 0.1133, 35243.67], [460927, 0.1243, 43947.15], [768213, 0.1353, 82142.8],
        [1000000, 0.1463, 113503.58],
      ];
      const married: Bracket[] = [
        [0, 0.011], [22912, 0.022, 252.03], [54314, 0.044, 942.87], [85722, 0.066, 2324.82], [118996, 0.088, 4520.9],
        [150394, 0.1023, 7283.92], [768218, 0.1133, 70487.32], [921854, 0.1243, 87894.28], [1000000, 0.1353, 97607.83],
        [1536426, 0.1463, 170186.27],
      ];
      const head: Bracket[] = [
        [0, 0.011], [22927, 0.022, 252.2], [54316, 0.044, 942.76], [70018, 0.066, 1633.65], [86654, 0.088, 2731.63],
        [102356, 0.1023, 4113.41], [522385, 0.1133, 47082.38], [626864, 0.1243, 58919.85], [1000000, 0.1353, 105300.65],
        [1034000, 0.1463, 109900.85],
      ];
      return fromBrackets(income, isHeadOfHousehold(input) ? head : isJoint(input) ? married : single) - 173.8 * allowances;
    },
  },
  CO: {
    figures: 'published',
    source: 'Colorado DR 1098, 2027',
    annualTax: (pay, input) => fromBrackets(
      above(pay, isJoint(input) ? 11000 : isHeadOfHousehold(input) ? 8500 : 5500),
      [[0, 0.037], [25000, 0.042, 925], [100000, 0.044, 4075], [500000, 0.074, 21675], [750000, 0.079, 40175], [1000000, 0.084, 59925]],
    ),
  },
  DE: {
    figures: 'published',
    source: 'Delaware employer withholding guide, table effective January 1, 2025',
    annualTax: (pay, input) => fromBrackets(
      above(pay, isJoint(input) ? 6500 : 3250),
      [[0, 0], [2000, 0.022], [5000, 0.039, 66], [10000, 0.048, 261], [20000, 0.052, 741], [25000, 0.0555, 1001], [60000, 0.066, 2943.5]],
    ) - 110 * input.allowances,
  },
  DC: {
    figures: 'latest',
    source: 'DC income tax rates, and the $4,300 allowance in OTR Tax Notice 2022-08',
    annualTax: (pay, { allowances }) => fromBrackets(
      above(pay, 4300 * allowances),
      [[0, 0.04], [10000, 0.06, 400], [40000, 0.065, 2200], [60000, 0.085, 3500], [250000, 0.0925, 19650], [500000, 0.0975, 42775], [1000000, 0.1075, 91525]],
    ),
  },
  GA: {
    figures: 'latest',
    source: "Georgia Employer's Tax Guide, updated September 2026",
    note: BOTH_WORK,
    annualTax: (pay, { allowances }) => above(pay, 15000 + 5000 * allowances) * 0.0499,
  },
  ID: {
    figures: 'latest',
    source: 'Idaho percentage computation table, July 23, 2026',
    roundToDollar: true,
    annualTax: (pay, input) => above(pay, isJoint(input) ? 32200 : 16100) * 0.053,
  },
  IL: {
    figures: 'published',
    source: 'Illinois Booklet IL-700-T, effective January 1, 2027',
    annualTax: (pay, { allowances }) => above(pay, 3025 * allowances) * 0.0495,
  },
  IN: {
    figures: 'published',
    source: 'Indiana Departmental Notice 1, effective January 1, 2027',
    note: 'Every Indiana county has its own tax too, and it is not included. Add it under Local Tax.',
    annualTax: (pay, { allowances }) => above(pay, 1000 * allowances) * 0.029,
  },
  IA: {
    figures: 'published',
    source: 'Iowa withholding formula, effective January 1, 2027',
    note: BOTH_WORK,
    annualTax: (pay, input) => above(pay, isHeadOfHousehold(input) ? 20125 : 13400) * 0.038 - 40 * input.allowances,
  },
  KS: {
    figures: 'published',
    source: 'Kansas KW-100, for wages paid on or after July 1, 2024',
    note: BOTH_WORK,
    annualTax: (pay, { allowances }) => {
      const allowed = allowances === 0 ? 0 : 9160 + 2320 * (allowances - 1);
      return fromBrackets(above(pay, allowed), [[0, 0], [3605, 0.052], [26605, 0.0558, 1196]]);
    },
  },
  KY: {
    figures: 'published',
    source: 'Kentucky DOR 2027 standard deduction notice, and the 2026 withholding formula for the 3.5% rate',
    note: 'City and county payroll taxes are not included. Add them under Local Tax.',
    annualTax: (pay) => above(pay, 3470) * 0.035,
  },
  LA: {
    figures: 'latest',
    source: 'Louisiana R-1306, effective January 1, 2026',
    annualTax: (pay, input) => above(pay, isJoint(input) || isHeadOfHousehold(input) ? 25750 : 12875) * 0.0309,
  },
  ME: {
    figures: 'published',
    source: 'Maine withholding tables and instructions, 2027',
    roundToDollar: true,
    annualTax: (pay, input) => {
      const joint = isJoint(input);
      const [full, starts, ends] = joint ? [30350, 210850, 360850] : [13750, 105400, 180400];
      const deduction = pay <= starts ? full : pay >= ends ? 0 : (full * (ends - pay)) / (ends - starts);
      const income = above(pay, deduction + 5450 * input.allowances);
      const tax = joint
        ? fromBrackets(income, [[0, 0.058], [56500, 0.0675, 3277], [133750, 0.0715, 8491]])
        : fromBrackets(income, [[0, 0.058], [28250, 0.0675, 1639], [66850, 0.0715, 4245]]);
      return tax + 0.02 * above(income, joint ? 1545600 : 1030400);
    },
  },
  MA: {
    figures: 'latest',
    source: 'Massachusetts Circular M, 2027 draft of December 11, 2026',
    annualTax: (pay, input) => {
      const { allowances, periodsPerYear, ficaTax, ytdGrossPay } = input;
      if (allowances > 0 && pay < 8000) return 0;
      // Social Security and Medicare come off first, up to $2,000 for the year.
      const ficaRoom = above(2000, ytdGrossPay * 0.0765);
      const exemption = allowances > 0 ? 3400 + 1000 * allowances : 0;
      const income = above(pay, Math.min(ficaTax, ficaRoom) * periodsPerYear + exemption);
      return income * 0.05 + above(income, 1143700) * 0.04 - (isHeadOfHousehold(input) ? 120 : 0);
    },
  },
  MI: {
    figures: 'published',
    source: 'Michigan Treasury calendar year tax information, 2027',
    note: 'City income taxes such as Detroit\'s are not included. Add them under Local Tax.',
    annualTax: (pay, { allowances }) => above(pay, 6100 * allowances) * 0.0425,
  },
  MN: {
    figures: 'published',
    source: 'Minnesota withholding instructions and tables, 2027',
    annualTax: (pay, input) => fromBrackets(
      above(pay, 5500 * input.allowances),
      isJoint(input)
        ? [[0, 0], [15100, 0.0535], [65380, 0.068, 2689.98], [214850, 0.0785, 12853.94], [363990, 0.0985, 24561.43]]
        : [[0, 0], [4800, 0.0535], [39190, 0.068, 1839.87], [117780, 0.0785, 7183.99], [214540, 0.0985, 14779.65]],
    ),
  },
  MS: {
    figures: 'latest',
    source: 'Mississippi payroll flowchart for 2026, with the 3.75% rate that House Bill 1 sets for 2027',
    note: 'The first state allowance counts as the personal exemption and any others as dependents. ' + BOTH_WORK,
    roundToDollar: true,
    annualTax: (pay, input) => {
      const head = isHeadOfHousehold(input);
      const exemption = input.allowances === 0 ? 0 : (head ? 9500 : 6000) + 1500 * (input.allowances - 1);
      return above(pay - (head ? 3400 : 2300) - exemption, 10000) * 0.0375;
    },
  },
  MO: {
    figures: 'published',
    source: 'Missouri withholding formula, 2027',
    note: `${BOTH_WORK} Kansas City and St. Louis earnings taxes are not included. Add them under Local Tax.`,
    roundToDollar: true,
    annualTax: (pay, input) => fromBrackets(
      above(pay, isHeadOfHousehold(input) ? 24925 : 16600),
      [[0, 0], [1392, 0.02], [2784, 0.025, 28], [4176, 0.03, 63], [5568, 0.035, 105], [6960, 0.04, 154], [8352, 0.045, 210], [9744, 0.047, 273]],
    ),
  },
  MT: {
    figures: 'published',
    source: 'Montana Employer and Information Agent Guide, 2027',
    note: BOTH_WORK,
    roundToDollar: true,
    annualTax: (pay, input) => fromBrackets(
      pay,
      isHeadOfHousehold(input) ? [[0, 0], [24925, 0.047], [122425, 0.054, 4583]] : [[0, 0], [16600, 0.047], [81600, 0.054, 3055]],
    ),
  },
  NE: {
    figures: 'published',
    source: 'Nebraska Circular EN, 2027',
    note: 'Employers with 25 or more employees must usually withhold at least 1.5% of pay.',
    annualTax: (pay, input) => fromBrackets(
      above(pay, 2510 * input.allowances),
      isJoint(input)
        ? [[0, 0], [8430, 0.0226], [13390, 0.0322, 112.1], [33360, 0.0369, 755.13], [51890, 0.0381, 1438.89], [64370, 0.0393, 1914.38], [85370, 0.0403, 2739.68]]
        : [[0, 0], [3530, 0.0226], [6910, 0.0322, 76.39], [22450, 0.0369, 576.78], [32540, 0.0381, 949.1], [41310, 0.0393, 1283.24], [77590, 0.0403, 2709.04]],
    ),
  },
  NJ: {
    figures: 'published',
    source: 'New Jersey percentage method tables, in effect since October 1, 2020',
    note: NJ_NOTE,
    annualTax: (pay, input) => fromBrackets(
      above(pay, 1000 * input.allowances),
      isJoint(input) || isHeadOfHousehold(input)
        ? [[0, 0.015], [20000, 0.02, 300], [50000, 0.027, 900], [70000, 0.039, 1440], [80000, 0.061, 1830], [150000, 0.07, 6100], [500000, 0.099, 30600], [1000000, 0.118, 80100]]
        : [[0, 0.015], [20000, 0.02, 300], [35000, 0.039, 600], [40000, 0.061, 795], [75000, 0.07, 2930], [500000, 0.099, 32680], [1000000, 0.118, 82180]],
    ),
  },
  NM: {
    figures: 'latest',
    source: 'New Mexico FYI-104 for 2026, as republished by the USDA National Finance Center',
    annualTax: (pay, input) => {
      if (isJoint(input)) {
        return fromBrackets(pay, [[0, 0], [16100, 0.015], [24100, 0.032, 120], [41100, 0.043, 664], [66100, 0.047, 1739], [116100, 0.049, 4089], [331100, 0.059, 14624]]);
      }
      if (isHeadOfHousehold(input)) {
        return fromBrackets(pay, [[0, 0], [12075, 0.015], [20075, 0.032, 120], [37075, 0.043, 664], [62075, 0.047, 1739], [112075, 0.049, 4089], [327075, 0.059, 14624]]);
      }
      return fromBrackets(pay, [[0, 0], [8050, 0.015], [13550, 0.032, 82.5], [24550, 0.043, 434.5], [41550, 0.047, 1165.5], [74550, 0.049, 2716.5], [218050, 0.059, 9748]]);
    },
  },
  NY: {
    figures: 'published',
    source: 'New York NYS-50-T-NYS, effective January 1, 2027',
    note: 'New York City and Yonkers taxes are not included. Add them under Local Tax.',
    annualTax: (pay, input) => {
      const joint = isJoint(input);
      const income = above(pay, (joint ? 7950 : 7400) + 1000 * input.allowances);
      // At the top, one rate applies to all of it.
      if (income >= (joint ? 2155350 : 1077550)) {
        return income * (income >= 25000000 ? 0.117 : income >= 5000000 ? 0.111 : 0.1045);
      }
      return fromBrackets(income, joint
        ? [...NEW_YORK_SHARED, [96800, 0.0647, 5046], [107650, 0.0697, 5748], [157650, 0.0792, 9231], [211550, 0.063, 13497], [323200, 0.1414, 20531], [373200, 0.0735, 27599], [1077550, 0.0765, 79369]]
        : [...NEW_YORK_SHARED, [96800, 0.0694, 5046], [107650, 0.0744, 5799], [157650, 0.063, 9517], [215400, 0.1187, 13155], [265400, 0.0735, 19091]]);
    },
  },
  NC: {
    figures: 'published',
    source: 'North Carolina NC-30, 2027',
    roundToDollar: true,
    annualTax: (pay, input) => above(pay, (isHeadOfHousehold(input) ? 19125 : 12750) + 2500 * input.allowances) * 0.0359,
  },
  ND: {
    figures: 'latest',
    source: 'North Dakota withholding rates and instructions, 2026',
    roundToDollar: true,
    annualTax: (pay, input) => fromBrackets(
      pay,
      isJoint(input)
        ? [[0, 0], [57500, 0.0195], [168525, 0.025, 2164.99]]
        : isHeadOfHousehold(input)
          ? [[0, 0], [78475, 0.0195], [289675, 0.025, 4118.4]]
          : [[0, 0], [57625, 0.0195], [258450, 0.025, 3916.09]],
    ),
  },
  OH: {
    figures: 'published',
    source: 'Ohio percentage method and optional computer formula, effective August 1, 2026',
    note: 'City and school district taxes are not included. Add them under Local Tax.',
    annualTax: (pay, { allowances }) => fromBrackets(
      above(pay, 650 * allowances),
      [[0, 0.016], [26050, 0.0299, 416.8], [100000, 0.034, 2627.91]],
    ),
  },
  OK: {
    figures: 'published',
    source: 'Oklahoma Packet OW-2, 2027',
    roundToDollar: true,
    annualTax: (pay, input) => fromBrackets(
      above(pay, 1000 * input.allowances),
      isJoint(input)
        ? [[0, 0], [20200, 0.025], [22500, 0.035, 57.5], [27100, 0.045, 218.5]]
        : [[0, 0], [10100, 0.025], [11250, 0.035, 28.75], [13550, 0.045, 109.25]],
    ),
  },
  OR: {
    figures: 'published',
    source: 'Oregon withholding tax formulas, 150-206-436 (Rev. 12-09-26)',
    note: "The Workers' Benefit Fund charge goes by hours worked and is not included.",
    annualTax: (pay, input) => {
      const { federalTax, periodsPerYear } = input;
      const joint = isJoint(input);
      const wide = joint || input.allowances >= 3;
      const step = joint ? 10000 : 5000;
      const phaseOutStart = joint ? 250000 : 125000;
      const stepsPast = pay < phaseOutStart ? 0 : Math.floor((pay - phaseOutStart) / step) + 1;
      const federalLimit = Math.max(0, 9000 - 1800 * stepsPast);
      const base = pay - Math.min(federalTax * periodsPerYear, federalLimit) - (wide ? 6000 : 3000);
      if (base <= 0) return 0;
      const allowances = pay > (joint ? 200000 : 100000) ? 0 : input.allowances;
      const brackets: Bracket[] = pay < 50000
        ? wide
          ? [[0, 0.0475, 272], [9400, 0.0675, 719], [23500, 0.0875, 1671]]
          : [[0, 0.0475, 272], [4700, 0.0675, 495], [11750, 0.0875, 971]]
        : wide
          ? [[23500, 0.0875, 1399], [250000, 0.099, 21218]]
          : [[11750, 0.0875, 699], [125000, 0.099, 10608]];
      return fromBrackets(base, brackets) - 272 * allowances;
    },
  },
  PA: {
    figures: 'published',
    source: 'Pennsylvania REV-415',
    note: 'Local earned income tax is not included. Add it under Local Tax.',
    // Pennsylvania taxes what goes into a 401(k), so this starts from gross pay.
    annualTax: (_pay, { grossPay, periodsPerYear }) => grossPay * periodsPerYear * 0.0307,
  },
  RI: {
    figures: 'published',
    source: 'Rhode Island withholding tax booklet, 2027',
    annualTax: (pay, { allowances }) => fromBrackets(
      above(pay, pay > 300350 ? 0 : 1000 * allowances),
      [[0, 0.0375], [84700, 0.0475, 3176.25], [192550, 0.0599, 8299.13], [1000000, 0.0699, 56665.39]],
    ),
  },
  SC: {
    figures: 'published',
    source: 'South Carolina WH-1603F, 2027',
    annualTax: (pay, { allowances }) => {
      const deduction = allowances > 0 ? Math.min(3750, pay * 0.1) : 0;
      return fromBrackets(above(pay, deduction + 2250 * allowances), [[0, 0.0199], [19000, 0.0521, 378.1]]);
    },
  },
  UT: {
    figures: 'published',
    source: 'Utah Publication 14, effective June 1, 2026',
    annualTax: (pay, input) => {
      const joint = isJoint(input);
      const credit = Math.max(0, (joint ? 970 : 485) - above(pay, joint ? 18696 : 9348) * 0.013);
      return pay * 0.0445 - credit;
    },
  },
  VT: {
    figures: 'published',
    source: 'Vermont GB-1210-2027',
    annualTax: (pay, input) => fromBrackets(
      above(pay, 5600 * input.allowances),
      isJoint(input) || input.filingStatus === 'married_filing_separately'
        ? [[0, 0], [12192, 0.0335], [99636, 0.066], [223632, 0.076], [334440, 0.0875]]
        : [[0, 0], [4056, 0.0335], [56448, 0.066], [130956, 0.076], [268752, 0.0875]],
    ),
  },
  VA: {
    figures: 'published',
    source: 'Virginia employer withholding tables, January 2027 and later',
    annualTax: (pay, { allowances }) => fromBrackets(
      above(pay, 9200 + 930 * allowances),
      [[0, 0.02], [3000, 0.03, 60], [5000, 0.05, 120], [17000, 0.0575, 720]],
    ),
  },
  WV: {
    figures: 'published',
    source: 'West Virginia IT-100.2A, March 2026',
    note: 'Uses the standard table. An employee who checks line 5 of Form IT-104 has less withheld.',
    roundToDollar: true,
    annualTax: (pay, { allowances }) => fromBrackets(
      above(pay, 2000 * allowances),
      [[0, 0.0211], [7500, 0.0281, 158.25], [18750, 0.0316, 474.38], [30000, 0.0422, 829.88], [45000, 0.0458, 1462.88]],
    ),
  },
  WI: {
    figures: 'published',
    source: 'Wisconsin Publication W-166, and Withholding Tax Update 2026-1 for no change in 2027',
    annualTax: (pay, input) => {
      const deduction = isJoint(input)
        ? 9461 - 0.2 * above(pay, 25727)
        : 6702 - 0.12 * above(pay, 17780);
      return fromBrackets(
        above(pay, Math.max(0, deduction) + 400 * input.allowances),
        [[0, 0.0354], [12760, 0.0465, 451.7], [25520, 0.053, 1045.04], [280950, 0.0765, 14582.83]],
      );
    },
  },
};

interface StateProgram {
  name: string;
  rate: number;
  /** Stops once pay for the year reaches this. */
  wageCap?: number;
  /** The most for each week in the pay period. */
  weeklyMax?: number;
}

/** Programs an employee pays toward, at the most an employer may take from pay. */
export const STATE_PROGRAMS: Record<string, StateProgram[]> = {
  AK: [{ name: 'unemployment insurance', rate: 0.005, wageCap: 56900 }],
  CA: [{ name: 'state disability', rate: 0.014 }],
  CO: [{ name: 'family and medical leave', rate: 0.0043, wageCap: SOCIAL_SECURITY_BASE }],
  CT: [{ name: 'paid leave', rate: 0.005, wageCap: SOCIAL_SECURITY_BASE }],
  MA: [{ name: 'paid family and medical leave', rate: 0.0046, wageCap: SOCIAL_SECURITY_BASE }],
  MD: [{ name: 'family and medical leave', rate: 0.0045, wageCap: SOCIAL_SECURITY_BASE }],
  ME: [{ name: 'paid family and medical leave', rate: 0.005, wageCap: SOCIAL_SECURITY_BASE }],
  MN: [{ name: 'paid leave', rate: 0.0044, wageCap: SOCIAL_SECURITY_BASE }],
  NJ: [
    { name: 'unemployment and workforce funds', rate: 0.00425, wageCap: 46400 },
    { name: 'temporary disability', rate: 0.0024, wageCap: 177100 },
    { name: 'family leave', rate: 0.0024, wageCap: 177100 },
  ],
  NY: [
    { name: 'disability', rate: 0.005, weeklyMax: 0.6 },
    // $451.81 a year at 0.452%.
    { name: 'paid family leave', rate: 0.00452, wageCap: 99957 },
  ],
  OR: [
    { name: 'paid leave', rate: 0.006, wageCap: SOCIAL_SECURITY_BASE },
    { name: 'statewide transit tax', rate: 0.001 },
  ],
  PA: [{ name: 'unemployment compensation', rate: 0.0007 }],
  RI: [{ name: 'temporary disability', rate: 0.012, wageCap: 100000 }],
  VT: [{ name: 'child care contribution', rate: 0.0011 }],
  WA: [
    // Employees pay up to 70.7% of the 1.2% premium.
    { name: 'paid family and medical leave', rate: 0.012 * 0.707, wageCap: SOCIAL_SECURITY_BASE },
    { name: 'WA Cares', rate: 0.0058 },
  ],
};

const PROGRAM_NOTES: Record<string, string> = {
  DE: 'Delaware paid leave depends on the size of the company and is not included.',
  HI: 'Hawaii temporary disability insurance is not included.',
  NM: "New Mexico's $2.25 quarterly workers' compensation fee is not included.",
  WA: "Washington workers' compensation goes by hours worked and is not included.",
};

export interface StateTaxResult {
  /** null when the app can't work it out and it has to be typed in. */
  stateTax: number | null;
  /** null when the pay date is outside the year these rates cover. */
  programs: Array<{ name: string; amount: number }> | null;
  notes: string[];
}

const toCents = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

export function calculateStateTaxes(stateCode: string, taxYear: number, input: StateTaxInput): StateTaxResult {
  const state = stateCode.trim().toUpperCase();
  const noIncomeTax = NO_INCOME_TAX_STATES.includes(state);
  const rule = STATE_RULES[state];
  const byHand = BY_HAND_STATES[state];

  if (!noIncomeTax && !rule && !byHand) {
    return { stateTax: null, programs: null, notes: [`"${stateCode}" is not a state the app knows, so enter the state tax by hand.`] };
  }

  if (taxYear !== STATE_TAX_YEAR) {
    const hasPrograms = !!STATE_PROGRAMS[state] || !!PROGRAM_NOTES[state];
    if (noIncomeTax && !hasPrograms) return { stateTax: 0, programs: [], notes: [] };
    return {
      stateTax: noIncomeTax ? 0 : null,
      programs: null,
      notes: [`State rates here cover ${STATE_TAX_YEAR} pay dates only, so enter ${state}'s ${taxYear} amounts by hand.`],
    };
  }

  const notes: string[] = [];
  let stateTax: number | null = 0;
  if (byHand) {
    stateTax = null;
    notes.push(byHand);
  } else if (rule) {
    const annual = rule.annualTax(input.taxablePay * input.periodsPerYear, input);
    const perCheck = Math.max(0, annual / input.periodsPerYear);
    stateTax = rule.roundToDollar ? Math.round(perCheck) : toCents(perCheck);
    if (rule.figures === 'latest') {
      notes.push(`${state} had not released its ${STATE_TAX_YEAR} tax tables when these were checked, so this uses its latest ones.`);
    }
    if (rule.note) notes.push(rule.note);
  }

  const weeksInPeriod = 52 / input.periodsPerYear;
  const programs = (STATE_PROGRAMS[state] ?? []).map(({ name, rate, wageCap, weeklyMax }) => {
    const wages = wageCap === undefined
      ? input.grossPay
      : Math.min(input.grossPay, Math.max(0, wageCap - input.ytdGrossPay));
    const amount = toCents(wages * rate);
    return { name, amount: weeklyMax === undefined ? amount : Math.min(amount, toCents(weeklyMax * weeksInPeriod)) };
  }).filter(({ amount }) => amount > 0);

  if (programs.length > 0) {
    notes.push(`State Programs covers ${programs.map(p => p.name).join(' and ')}. It is the most you may take from pay, so lower it if the company pays part.`);
  }
  if (PROGRAM_NOTES[state]) notes.push(PROGRAM_NOTES[state]);

  return { stateTax, programs, notes };
}
