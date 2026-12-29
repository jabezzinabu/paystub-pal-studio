import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Starts, changes and checks a company's monthly plan. Cards are only ever typed on Stripe's own pages.
// Needs the Stripe key as a secret. It was saved as Stripe_secret_key, and secret names are case-sensitive.

const MONTHLY_PRICE = 19; // Keep in step with src/lib/plan.ts
const APP_URL = "https://paystubbuddy.com";
const APP = "paystub-buddy"; // Marks this app's things in a Stripe account that other apps share
const PRICE_KEY = "paystub_buddy_monthly";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

class StripeError extends Error {}

// deno-lint-ignore no-explicit-any
type Stripe = (method: "GET" | "POST", path: string, params?: Record<string, string>, once?: string) => Promise<any>;

function connect(key: string): Stripe {
  return async (method, path, params = {}, once) => {
    const form = new URLSearchParams(params).toString();
    const response = await fetch(`https://api.stripe.com/v1/${path}${method === "GET" && form ? `?${form}` : ""}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Stripe-Version": "2026-12-16.endive",
        ...(method === "POST" && { "Content-Type": "application/x-www-form-urlencoded" }),
        ...(once && { "Idempotency-Key": once }),
      },
      ...(method === "POST" && { body: form }),
    });
    const body = await response.json();
    if (!response.ok) throw new StripeError(body?.error?.code || body?.error?.type || String(response.status));
    return body;
  };
}

/** The monthly price, made in Stripe the first time it's needed. */
async function priceId(stripe: Stripe): Promise<string> {
  const amount = MONTHLY_PRICE * 100;
  const { data } = await stripe("GET", "prices", { "lookup_keys[0]": PRICE_KEY, active: "true", limit: "1" });
  if (data[0]?.unit_amount === amount) return data[0].id;
  const price = await stripe("POST", "prices", {
    currency: "usd",
    unit_amount: String(amount),
    "recurring[interval]": "month",
    ...(data[0] ? { product: data[0].product } : { "product_data[name]": "Paystub Buddy", "product_data[statement_descriptor]": "PAYSTUB BUDDY" }),
    lookup_key: PRICE_KEY,
    transfer_lookup_key: "true",
    "metadata[app]": APP,
  }, `${APP}-price-${amount}`);
  return price.id;
}

/** The settings of Stripe's own page for changing a card, seeing invoices and cancelling. */
async function portalSettings(stripe: Stripe): Promise<string> {
  const { data } = await stripe("GET", "billing_portal/configurations", { active: "true", limit: "100" });
  // deno-lint-ignore no-explicit-any
  const ours = data.find((one: any) => one.metadata?.app === APP);
  if (ours) return ours.id;
  const made = await stripe("POST", "billing_portal/configurations", {
    "metadata[app]": APP,
    "business_profile[headline]": "Paystub Buddy",
    "business_profile[privacy_policy_url]": `${APP_URL}/privacy`,
    "features[invoice_history][enabled]": "true",
    "features[payment_method_update][enabled]": "true",
    "features[subscription_cancel][enabled]": "true",
    "features[subscription_cancel][mode]": "at_period_end",
  }, `${APP}-portal`);
  return made.id;
}

const BEST_FIRST = ["active", "trialing", "past_due", "unpaid", "incomplete", "paused", "canceled", "incomplete_expired"];
const STILL_RUNNING = ["active", "trialing", "past_due", "unpaid", "paused"];

/** Asks Stripe where the plan stands. It's asked each time, so a missed message can't leave it wrong. */
async function readPlan(stripe: Stripe, customer: string) {
  const { data } = await stripe("GET", "subscriptions", { customer, status: "all", limit: "100" });
  // deno-lint-ignore no-explicit-any
  const [plan] = data.filter((one: any) => one.metadata?.app === APP)
    // deno-lint-ignore no-explicit-any
    .sort((a: any, b: any) => BEST_FIRST.indexOf(a.status) - BEST_FIRST.indexOf(b.status) || b.created - a.created);
  const until = plan?.items?.data?.[0]?.current_period_end ?? plan?.current_period_end;
  return {
    status: (plan?.status as string) || "none",
    paid_until: until ? new Date(until * 1000).toISOString() : null,
    is_ending: Boolean(plan?.cancel_at_period_end || plan?.cancel_at),
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return reply(401, { error: "Please sign in again" });

    const { data: profile } = await db.from("profiles").select("company_id").eq("user_id", user.id).maybeSingle();
    const company = profile?.company_id as string | undefined;
    if (!company) return reply(403, { error: "Set up your company first" });

    const { action } = await req.json().catch(() => ({}));
    if (!["start", "manage", "refresh"].includes(action)) return reply(400, { error: "Unknown request" });

    const { data: settings } = await db.from("billing_settings").select("is_on").maybeSingle();
    const key = (Deno.env.get("STRIPE_SECRET_KEY") || Deno.env.get("Stripe_secret_key"))?.trim();
    if (!settings?.is_on || !key) return reply(409, { error: "The monthly plan isn’t open yet. You haven’t been charged." });
    const stripe = connect(key);

    const { data: row } = await db.from("subscriptions").select("stripe_customer_id").eq("company_id", company).maybeSingle();
    let customer = row?.stripe_customer_id as string | undefined;
    const save = async (values: Record<string, unknown>) => {
      const { error } = await db.from("subscriptions")
        .upsert({ company_id: company, stripe_customer_id: customer, ...values, updated_at: new Date().toISOString() });
      if (error) throw error;
    };

    if (action === "refresh") {
      if (customer) await save(await readPlan(stripe, customer));
      return reply(200, { ok: true });
    }

    // Anyone in the company can see the plan. Only its admin can pay for it or cancel it.
    const { data: role } = await db.from("user_roles").select("role")
      .eq("user_id", user.id).eq("company_id", company).eq("role", "admin").maybeSingle();
    if (!role) return reply(403, { error: "Ask your company’s admin to change the plan" });

    const openPortal = async () => {
      const session = await stripe("POST", "billing_portal/sessions", {
        customer: customer!,
        configuration: await portalSettings(stripe),
        return_url: `${APP_URL}/settings?plan=back`,
      });
      return reply(200, { url: session.url });
    };

    if (action === "manage") {
      if (!customer) return reply(404, { error: "This company has no plan yet" });
      return await openPortal();
    }

    const { data: free } = await db.from("billing_free_companies").select("company_id").eq("company_id", company).maybeSingle();
    if (free) return reply(409, { error: "Your company doesn’t need a plan" });

    if (!customer) {
      const made = await stripe("POST", "customers", {
        ...(user.email && { email: user.email }),
        "metadata[app]": APP,
        "metadata[company_id]": company,
      }, `${APP}-customer-${company}`);
      customer = made.id as string;
      await save({});
    }

    // Someone who already pays goes to their plan, so nobody can end up paying twice
    const plan = await readPlan(stripe, customer);
    await save(plan);
    if (STILL_RUNNING.includes(plan.status)) return await openPortal();

    // A payment page that's already open, perhaps in another tab, is used again for the same reason
    const { data: opened } = await stripe("GET", "checkout/sessions", { customer, status: "open", limit: "1" });
    if (opened[0]?.url) return reply(200, { url: opened[0].url });

    const session = await stripe("POST", "checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: company,
      "line_items[0][price]": await priceId(stripe),
      "line_items[0][quantity]": "1",
      "subscription_data[metadata][app]": APP,
      "subscription_data[metadata][company_id]": company,
      // The Stripe account is shared, and its own name would mean nothing to these customers
      "branding_settings[display_name]": "Paystub Buddy",
      "custom_text[submit][message]": `$${MONTHLY_PRICE} today, then every month until you cancel. You can cancel any time in Settings.`,
      success_url: `${APP_URL}/settings?plan=started`,
      cancel_url: `${APP_URL}/settings?plan=back`,
    });
    return reply(200, { url: session.url });
  } catch (error: unknown) {
    const fromStripe = error instanceof StripeError;
    console.error("billing error:", fromStripe ? `stripe ${error.message}` : error instanceof Error ? error.name : "unknown");
    return reply(fromStripe ? 502 : 500, { error: "That didn’t go through, and nothing was charged. Please try again." });
  }
});
