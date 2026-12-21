import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const expected = Deno.env.get("TMP_CONSULTA_KEY") ?? "";
  const k = req.headers.get("x-consulta") ?? url.searchParams.get("k") ?? "";
  if (!expected || k !== expected) return new Response("not found", { status: 404 });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const q = (url.searchParams.get("q") ?? "").toLowerCase();
  if (q === "policies") {
    const { data, error } = await sb
      .from("pg_policies")
      .select("policyname,cmd,roles,qual,with_check")
      .eq("schemaname", "storage")
      .eq("tablename", "objects");
    return new Response(JSON.stringify(error ? { error: error.message } : data), { headers: { "Content-Type": "application/json" } });
  }
  if (q === "buckets") {
    const { data, error } = await sb.storage.listBuckets();
    return new Response(JSON.stringify(error ? { error: error.message } : data), { headers: { "Content-Type": "application/json" } });
  }
  return new Response(JSON.stringify({ error: "q desconhecido" }), { status: 400 });
});
