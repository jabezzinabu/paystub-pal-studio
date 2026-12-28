import {
  ADDITIONAL_MEDICARE_RATE,
  ADDITIONAL_MEDICARE_THRESHOLD,
  FEDERAL_TAX_YEARS,
  MEDICARE_RATE,
  SOCIAL_SECURITY_RATE,
  STATE_TAXES,
  W4_2020_ADJUSTMENT,
  WITHHOLDING_ALLOWANCE,
  getPayPeriodsPerYear,
  getTaxYear,
  type FilingStatus,
  type PayFrequency,
} from './taxTables';

export interface TaxCalculationInput {
  grossPay: number;
  payFrequency: PayFrequency;
  filingStatus: FilingStatus;
  state: string;
  /** Only for a Form W-4 from 2019 or earlier. Leave at 0 for a newer form. */
  federalAllowances: number;
  stateAllowances: number;
  /** Gross pay earlier in the same calendar year, before this check. */
  ytdGrossPay: number;
  payDate: Date;
  preTaxDeductions?: number; // 401k, health insurance, etc.
}

export interface TaxCalculationResult {
  federalTax: number;
  stateTax: number;
  socialSecurity: number;
  medicare: number;
  totalTax: number;
  taxYear: number;
  details: {
    annualizedGross: number;
    taxableIncome: number;
    effectiveFederalRate: number;
    effectiveStateRate: number;
  };
}

// Calculate federal withholding using percentage method
function calculateFederalWithholding(
  annualTaxableIncome: number,
  filingStatus: FilingStatus,
  taxYear: number
): number {
  const brackets = FEDERAL_TAX_YEARS[taxYear].brackets[filingStatus];
  
  if (annualTaxableIncome <= 0) return 0;
  
  for (let i = brackets.length - 1; i >= 0; i--) {
    const bracket = brackets[i];
    if (annualTaxableIncome > bracket.min) {
      const taxableInBracket = annualTaxableIncome - bracket.min;
      return bracket.baseTax + (taxableInBracket * bracket.rate);
    }
  }
  
  return 0;
}

// Calculate state withholding
function calculateStateWithholding(
  annualTaxableIncome: number,
  state: string,
  filingStatus: FilingStatus
): number {
  const stateConfig = STATE_TAXES[state.toUpperCase()];
  
  if (!stateConfig || stateConfig.type === 'none') {
    return 0;
  }
  
  // Apply state standard deduction if applicable
  let taxableIncome = annualTaxableIncome;
  if ('standardDeduction' in stateConfig && stateConfig.standardDeduction) {
    taxableIncome = Math.max(0, taxableIncome - stateConfig.standardDeduction);
  }
  
  if (stateConfig.type === 'flat') {
    return taxableIncome * stateConfig.rate;
  }
  
  if (stateConfig.type === 'graduated') {
    const brackets = stateConfig.brackets;
    
    if (taxableIncome <= 0) return 0;
    
    for (let i = brackets.length - 1; i >= 0; i--) {
      const bracket = brackets[i];
      if (taxableIncome > bracket.min) {
        const taxableInBracket = taxableIncome - bracket.min;
        return bracket.baseTax + (taxableInBracket * bracket.rate);
      }
    }
  }
  
  return 0;
}

// Calculate Social Security tax for a pay period
function calculateSocialSecurity(
  periodGrossPay: number,
  ytdGrossPay: number,
  taxYear: number
): number {
  const { socialSecurityWageBase } = FEDERAL_TAX_YEARS[taxYear];
  
  // Check if already at or over the wage base
  if (ytdGrossPay >= socialSecurityWageBase) {
    return 0;
  }
  
  // Calculate how much of this period's pay is subject to SS tax
  const remainingWageBase = socialSecurityWageBase - ytdGrossPay;
  const taxableAmount = Math.min(periodGrossPay, remainingWageBase);
  
  return taxableAmount * SOCIAL_SECURITY_RATE;
}

// Calculate Medicare tax for a pay period. The additional 0.9% starts only on the part
// of pay that takes the calendar year past $200,000.
function calculateMedicare(periodGrossPay: number, ytdGrossPay: number): number {
  const over = Math.max(0, ytdGrossPay + periodGrossPay - ADDITIONAL_MEDICARE_THRESHOLD);
  return periodGrossPay * MEDICARE_RATE + Math.min(periodGrossPay, over) * ADDITIONAL_MEDICARE_RATE;
}

// Main tax calculation function
export function calculatePayrollTaxes(input: TaxCalculationInput): TaxCalculationResult {
  const {
    grossPay,
    payFrequency,
    filingStatus,
    state,
    federalAllowances,
    stateAllowances,
    ytdGrossPay,
    payDate,
    preTaxDeductions = 0,
  } = input;
  
  const taxYear = getTaxYear(payDate);
  const periodsPerYear = getPayPeriodsPerYear(payFrequency);
  
  // Calculate taxable pay after pre-tax deductions
  const taxableGrossPay = grossPay - preTaxDeductions;
  
  // Annualize the gross pay
  const annualizedGross = taxableGrossPay * periodsPerYear;
  
  // Pub. 15-T, Worksheet 1A. An older W-4 (one with allowances) has only Single or Married
  // tables and takes allowances in place of the line 1g amount.
  const usesOldW4 = federalAllowances > 0;
  const tableStatus: FilingStatus =
    usesOldW4 && filingStatus === 'head_of_household' ? 'single' : filingStatus;
  const standardDeduction = FEDERAL_TAX_YEARS[taxYear].standardDeduction[tableStatus];
  const annualReduction = usesOldW4
    ? standardDeduction - W4_2020_ADJUSTMENT[tableStatus] + federalAllowances * WITHHOLDING_ALLOWANCE
    : standardDeduction;

  // Calculate annual taxable income for federal purposes
  const federalTaxableIncome = Math.max(0, annualizedGross - annualReduction);
  
  // Calculate annual federal tax and convert to per-period amount
  const annualFederalTax = calculateFederalWithholding(federalTaxableIncome, tableStatus, taxYear);
  const federalTax = Math.max(0, annualFederalTax / periodsPerYear);
  
  // Calculate state tax
  // State allowances reduce taxable income by approximately $1,000 each (varies by state)
  const stateAllowanceDeduction = stateAllowances * 1000;
  const stateTaxableIncome = Math.max(0, annualizedGross - stateAllowanceDeduction);
  const annualStateTax = calculateStateWithholding(stateTaxableIncome, state, filingStatus);
  const stateTax = Math.max(0, annualStateTax / periodsPerYear);
  
  // Calculate FICA taxes (based on gross pay, not reduced by pre-tax deductions for most purposes)
  const socialSecurity = calculateSocialSecurity(grossPay, ytdGrossPay, taxYear);
  const medicare = calculateMedicare(grossPay, ytdGrossPay);
  
  const totalTax = federalTax + stateTax + socialSecurity + medicare;
  
  return {
    federalTax: Math.round(federalTax * 100) / 100,
    stateTax: Math.round(stateTax * 100) / 100,
    socialSecurity: Math.round(socialSecurity * 100) / 100,
    medicare: Math.round(medicare * 100) / 100,
    totalTax: Math.round(totalTax * 100) / 100,
    taxYear,
    details: {
      annualizedGross,
      taxableIncome: federalTaxableIncome,
      effectiveFederalRate: annualizedGross > 0 ? (annualFederalTax / annualizedGross) * 100 : 0,
      effectiveStateRate: annualizedGross > 0 ? (annualStateTax / annualizedGross) * 100 : 0,
    },
  };
}

// Batch calculate taxes for multiple employees
export function calculateTaxesForEmployees(
  employees: Array<{
    grossPay: number;
    payFrequency: PayFrequency;
    filingStatus: FilingStatus;
    state: string;
    federalAllowances?: number;
    stateAllowances?: number;
    ytdGrossPay?: number;
    preTaxDeductions?: number;
  }>,
  payDate: Date
): TaxCalculationResult[] {
  return employees.map(emp => calculatePayrollTaxes({
    grossPay: emp.grossPay,
    payFrequency: emp.payFrequency,
    filingStatus: emp.filingStatus,
    state: emp.state,
    federalAllowances: emp.federalAllowances || 0,
    stateAllowances: emp.stateAllowances || 0,
    ytdGrossPay: emp.ytdGrossPay || 0,
    payDate,
    preTaxDeductions: emp.preTaxDeductions || 0,
  }));
}

// Get list of all supported states
export function getSupportedStates(): Array<{ code: string; name: string; hasIncomeTax: boolean }> {
  const stateNames: Record<string, string> = {
    'AL': 'Alabama', 'AK': 'Alaska', 'AZ': 'Arizona', 'AR': 'Arkansas',
    'CA': 'California', 'CO': 'Colorado', 'CT': 'Connecticut', 'DE': 'Delaware',
    'DC': 'District of Columbia', 'FL': 'Florida', 'GA': 'Georgia', 'HI': 'Hawaii',
    'ID': 'Idaho', 'IL': 'Illinois', 'IN': 'Indiana', 'IA': 'Iowa',
    'KS': 'Kansas', 'KY': 'Kentucky', 'LA': 'Louisiana', 'ME': 'Maine',
    'MD': 'Maryland', 'MA': 'Massachusetts', 'MI': 'Michigan', 'MN': 'Minnesota',
    'MS': 'Mississippi', 'MO': 'Missouri', 'MT': 'Montana', 'NE': 'Nebraska',
    'NV': 'Nevada', 'NH': 'New Hampshire', 'NJ': 'New Jersey', 'NM': 'New Mexico',
    'NY': 'New York', 'NC': 'North Carolina', 'ND': 'North Dakota', 'OH': 'Ohio',
    'OK': 'Oklahoma', 'OR': 'Oregon', 'PA': 'Pennsylvania', 'RI': 'Rhode Island',
    'SC': 'South Carolina', 'SD': 'South Dakota', 'TN': 'Tennessee', 'TX': 'Texas',
    'UT': 'Utah', 'VT': 'Vermont', 'VA': 'Virginia', 'WA': 'Washington',
    'WV': 'West Virginia', 'WI': 'Wisconsin', 'WY': 'Wyoming',
  };
  
  return Object.entries(stateNames).map(([code, name]) => {
    const stateConfig = STATE_TAXES[code];
    return {
      code,
      name,
      hasIncomeTax: stateConfig?.type !== 'none',
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
