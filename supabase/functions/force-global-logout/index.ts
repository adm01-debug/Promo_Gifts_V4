import { getCorsHeaders } from "../_shared/cors.ts";
import { safeErrorResponse } from "../_shared/error-response.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { parseContract } from "../_shared/contracts/index.ts";
import {
  ForceGlobalLogoutSchemas,
} from "../_shared/contracts/schemas/force-global-logout.ts";

// Module-scope CORS headers — atribuído per-request no handler.
let corsHeaders: Record<string, string> = {};
let contractResponseHeaders: Record<string, string> = {};

function jsonRes(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, ...contractResponseHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  corsHeaders = getCorsHeaders(req);
  contractResponseHeaders = {};

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonRes({ error: "Não autorizado" }, 401);

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) return jsonRes({ error: "Não autorizado" }, 401);

    const { data: callerRoles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id);

    const roles = (callerRoles ?? []).map((r: { role: string }) => r.role);
    // Mesmo gate da RPC admin_revoke_user_sessions (papel dev; a RPC também exige sessão AAL2).
    if (!roles.includes("dev")) {
      return jsonRes({ error: "Apenas desenvolvedores podem forçar logout global" }, 403);
    }

    // Parse + validate body via parseContract
    const contractResult = await parseContract(req, ForceGlobalLogoutSchemas, {
      corsHeaders,
    });
    if (!contractResult.ok) return contractResult.response;
    contractResponseHeaders = contractResult.responseHeaders;
    // confirm já validado pelo schema (literal "FORCE_LOGOUT_ALL")

    // List all users and sign them out (exclude caller to keep current admin session)
    let totalSignedOut = 0;
    let errors = 0;
    let page = 1;
    const perPage = 1000;

    while (true) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
      if (error) {
        // Erro também carrega os cabeçalhos do contrato: o cliente lê a versão do
        // envelope para decidir como exibir a falha.
        return safeErrorResponse(error, {
          corsHeaders: { ...corsHeaders, ...contractResponseHeaders },
          logLabel: "[force-global-logout] listUsers error",
          publicMessage: "db_error",
        });
      }

      const users = data?.users || [];
      if (users.length === 0) break;

      for (const u of users) {
        if (u.id === caller.id) continue;
        const { error: signOutErr } = await callerClient.rpc("admin_revoke_user_sessions", { _user_id: u.id });
        if (signOutErr?.code === "42501") {
          return jsonRes({ error: "Logout global requer papel dev com sessão MFA (AAL2)" }, 403);
        }
        if (signOutErr) {
          errors++;
        } else {
          totalSignedOut++;
        }
      }

      if (users.length < perPage) break;
      page++;
    }

    // Log to audit
    await supabaseAdmin.from("admin_audit_log").insert({
      user_id: caller.id,
      action: "force_global_logout",
      resource_type: "auth",
      details: { signed_out: totalSignedOut, errors, kept_caller: caller.id },
      ip_address: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      user_agent: req.headers.get("user-agent") || null,
    });

    return jsonRes({ success: errors === 0, signed_out: totalSignedOut, errors });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro interno";
    return jsonRes({ error: msg }, 500);
  }
});
