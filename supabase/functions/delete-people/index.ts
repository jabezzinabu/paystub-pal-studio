import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const PAGE = 500;

// Deletes people with their stubs, their yearly totals and the saved PDF files.
// The database can't reach the files, so deleting only the records would leave them behind.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user) return reply(401, { error: "Please sign in again" });

    const { data: profile } = await supabase.from("profiles").select("company_id").eq("user_id", user.id).single();
    if (!profile?.company_id) return reply(403, { error: "User has no company" });
    const company = profile.company_id as string;

    const body = await req.json().catch(() => ({}));
    const asked = body?.employee_ids;
    if (!Array.isArray(asked) || asked.length === 0 || asked.length > 200 || asked.some((id) => typeof id !== "string")) {
      return reply(400, { error: "Pick between 1 and 200 people" });
    }

    // This runs with full access, so only ids found in the caller's own company go any further.
    const { data: people, error: peopleError } = await supabase
      .from("employees").select("id").eq("company_id", company).in("id", asked);
    if (peopleError) throw peopleError;
    const ids = (people || []).map((person) => person.id);
    if (ids.length === 0) return reply(404, { error: "These people are not in your company" });

    const files = new Set<string>();
    for (let from = 0; ; from += PAGE) {
      const { data: stubs, error } = await supabase
        .from("paystubs").select("id, pay_date, pdf_url")
        .eq("company_id", company).in("employee_id", ids)
        .order("id").range(from, from + PAGE - 1);
      if (error) throw error;
      for (const stub of stubs) {
        files.add(`${company}/${stub.pay_date}/${stub.id}.pdf`);
        // pdf_url can be edited by the company, so never follow it into another company's folder.
        if (stub.pdf_url?.startsWith(`${company}/`) && !stub.pdf_url.includes("..")) files.add(stub.pdf_url);
      }
      if (stubs.length < PAGE) break;
    }

    // Older downloads left zip copies in the company folder, and any of them can hold these stubs.
    for (let offset = 0; ; offset += PAGE) {
      const { data: found, error } = await supabase.storage
        .from("paystubs").list(company, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw error;
      for (const item of found) if (item.name.endsWith(".zip")) files.add(`${company}/${item.name}`);
      if (found.length < PAGE) break;
    }

    // If anything below fails, the stubs are still there and their PDFs can be drawn again.
    const { error: clearError } = await supabase
      .from("paystubs").update({ pdf_url: null }).eq("company_id", company).in("employee_id", ids);
    if (clearError) throw clearError;

    const paths = [...files];
    for (let from = 0; from < paths.length; from += PAGE) {
      const { error } = await supabase.storage.from("paystubs").remove(paths.slice(from, from + PAGE));
      if (error) throw error;
    }

    const { error: deleteError } = await supabase.from("employees").delete().eq("company_id", company).in("id", ids);
    if (deleteError) throw deleteError;

    return reply(200, { deleted: ids.length });
  } catch (error: unknown) {
    console.error("delete-people error:", error instanceof Error ? error.name : "unknown");
    return reply(500, { error: "Failed to delete" });
  }
});
