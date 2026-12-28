// The one place the public pages take the price and contact from.
// Price approved by the owner on Dec 28, 2026.
// Stripe charges what supabase/functions/billing/index.ts says, so change the price there too.
// Nobody is charged without choosing to subscribe, as the pages promise.
export const MONTHLY_PRICE = 19;
export const EMPLOYEE_LIMIT = 25;

/** Where customer questions go. The public pages leave the contact out while this is empty. */
export const SUPPORT_EMAIL: string = 'paystubbuddy@gmail.com';
