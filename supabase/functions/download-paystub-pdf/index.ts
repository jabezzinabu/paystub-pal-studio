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
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "No authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const paystub_id = body?.paystub_id as string | undefined;

    if (!paystub_id) {
      return new Response(JSON.stringify({ error: "Missing paystub_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("company_id")
      .eq("user_id", user.id)
      .single();

    if (profileError || !profile?.company_id) {
      return new Response(JSON.stringify({ error: "User has no company" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: paystub, error: paystubError } = await supabase
      .from("paystubs")
      .select(
        `id, company_id, pay_date, pdf_url,
         employees ( first_name, last_name )`
      )
      .eq("id", paystub_id)
      .eq("company_id", profile.company_id)
      .single();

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

    // pdf_url can be edited by the company, so never follow it into another company's folder.
    if (!paystub.pdf_url.startsWith(`${profile.company_id}/`) || paystub.pdf_url.includes("..")) {
      return new Response(JSON.stringify({ error: "PDF not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: fileBlob, error: downloadError } = await supabase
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
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    // deno has btoa
    const pdf_base64 = btoa(binary);

    const emp = Array.isArray(paystub.employees) ? paystub.employees[0] : paystub.employees;
    const first = emp?.first_name ?? "Employee";
    const last = emp?.last_name ?? "Paystub";
    const safeDate = String(paystub.pay_date ?? "").slice(0, 10);
    const filename = `${last}_${first}_${safeDate}.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");

    return new Response(JSON.stringify({ pdf_base64, filename }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("download-paystub-pdf error:", error instanceof Error ? error.name : "unknown");
    return new Response(JSON.stringify({ error: "Failed to download PDF" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
