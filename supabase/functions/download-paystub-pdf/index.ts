import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    const authHeader = req.headers.get("authorization") ?? "";

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { authorization: authHeader } },
    });

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "Not authenticated" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { paystub_id } = await req.json().catch(() => ({ paystub_id: null }));
    if (!paystub_id) {
      return new Response(JSON.stringify({ error: "Missing paystub_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("company_id")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (profileError || !profile?.company_id) {
      return new Response(JSON.stringify({ error: "Company not found" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: paystub, error: paystubError } = await admin
      .from("paystubs")
      .select(
        `id, company_id, pay_date, pdf_url,
         employees ( first_name, last_name )`
      )
      .eq("id", paystub_id)
      .eq("company_id", profile.company_id)
      .maybeSingle();

    if (paystubError || !paystub) {
      return new Response(JSON.stringify({ error: "Paystub not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!paystub.pdf_url) {
      return new Response(JSON.stringify({ error: "PDF not generated" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: fileBlob, error: downloadError } = await admin
      .storage
      .from("paystubs")
      .download(paystub.pdf_url);

    if (downloadError || !fileBlob) {
      return new Response(JSON.stringify({ error: "Failed to download PDF" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ab = await fileBlob.arrayBuffer();
    const bytes = new Uint8Array(ab);
    
    // Convert to base64 for JSON response
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);

    const emp = Array.isArray(paystub.employees) ? paystub.employees[0] : paystub.employees;
    const first = emp?.first_name ?? "Employee";
    const last = emp?.last_name ?? "Paystub";
    const safeDate = String(paystub.pay_date ?? "").slice(0, 10);
    const filename = `${last}_${first}_${safeDate}.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");

    return new Response(JSON.stringify({ 
      pdf_base64: base64,
      filename 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("download-paystub-pdf error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
