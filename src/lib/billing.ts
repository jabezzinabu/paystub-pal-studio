import { supabase } from '@/integrations/supabase/client';
import { MONTHLY_PRICE } from './plan';

export interface Billing {
  /** False until the owner opens the plan. Nothing is limited before then. */
  is_on: boolean;
  never_pays: boolean;
  has_plan: boolean;
  /** The pay date the free payday went to. */
  free_date: string | null;
  has_customer: boolean;
  status: string;
  paid_until: string | null;
  is_ending: boolean;
  can_pay: boolean;
}

export const FAILED_PAYMENT = ['past_due', 'unpaid'];

const readSaved = async (): Promise<Billing | null> => {
  const { data, error } = await supabase.rpc('billing_status');
  if (error) throw error;
  return data as unknown as Billing | null;
};

/** Where the company's plan stands. Checks with Stripe first when what's saved may be out of date. */
export async function readBilling(checkNow = false): Promise<Billing | null> {
  const saved = await readSaved();
  if (!saved?.is_on || saved.never_pays || !saved.has_customer) return saved;
  const isCurrent = saved.status === 'active' && !!saved.paid_until && new Date(saved.paid_until) > new Date();
  if (isCurrent && !checkNow) return saved;
  const { error } = await supabase.functions.invoke('billing', { body: { action: 'refresh' } });
  if (error) {
    // Coming back from paying, an old answer would look like the payment failed
    if (checkNow) throw error;
    return saved;
  }
  return readSaved();
}

/** Says no before anything is saved. The database has the last word, so a check that can't run is let through. */
export async function requirePlan(payDates: string[]): Promise<void> {
  const billing = await readBilling().catch(() => null);
  if (!billing?.is_on || billing.has_plan) return;
  const dates = new Set([...payDates, ...(billing.free_date ? [billing.free_date] : [])]);
  if (dates.size > 1) {
    throw new Error(`Your first payday was free. To make stubs for another pay date, start the $${MONTHLY_PRICE} monthly plan in Settings.`);
  }
}

/** Opens one of Stripe's own pages: "start" to subscribe, "manage" to change a card, see invoices or cancel. */
export async function openStripe(action: 'start' | 'manage'): Promise<void> {
  const { data, error } = await supabase.functions.invoke('billing', { body: { action } });
  if (error) {
    const said = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(said?.error || 'That didn’t open, and nothing was charged. Please try again.');
  }
  window.location.assign(data.url);
}
