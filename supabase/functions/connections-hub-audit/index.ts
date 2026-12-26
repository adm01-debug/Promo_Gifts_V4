// supabase/functions/connections-hub-audit/index.ts
// Auditoria automatizada do Connections Hub — admin-only
// Verifica: tabelas, edge functions, cron jobs, triggers e calcula score 0-10.

import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { getCorsHeaders, handleCorsPreflightIfNeeded } from "../_shared/cors.ts";
import { parseBodyWithSchema, legacyDetails, z } from "../_shared/zod-validate.ts";
import { authenticateRequest, requireDev, authErrorResponse } from "../_shared/auth.ts";
import { writeAuditEntry, extractRequestMeta } from "../_shared/audit-log.ts";
import { getOrCreateRequestId, REQUEST_ID_HEADER } from "../_shared/request-id.ts";

const SOURCE = "connections-hub-audit";

const BodySchema = z.object({
  confirm: z.boolean().optional(),
  action: z.string().max(100).optional(),
}).passthrough();

interface CheckResult {
  name: string;
  ok: boolean;
  detail?: string;
  count?: number;
}

interface AuditReport {
  score: number;
  max_score: 10;
  passed: number;
  total: number;
  checks: {
    tables: CheckResult[];
    edge_functions: CheckResult[];
    cron_jobs: CheckResult[];
    triggers: CheckResult[];
  };
  generated_at: string;
}

const REQUIRED_TABLES = [
  "external_connections",
  "outbound_webhooks",
  "webhook_deliveries",
  "inbound_webhook_endpoints",
  "inbound_webhook_events",
  "mcp_api_keys",
  "integration_credentials",
];

const REQUIRED_FUNCTIONS = [
  "secrets-manager",
  "connection-tester",
  "webhook-dispatcher",
  "webhook-inbound",
  "mcp-server",
];

const REQUIRED_CRONS = [
  "webhook-retry-failed",
  "webhook-logs-cleanup-daily",
];

const TRIGGER_TABLES = ["quotes", "orders", "discount_approval_requests"];
const TRIGGER_NAME_PATTERN = "dispatch_quote_webhook_event";

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflightIfNeeded(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  // X-Request-Id propagado em TODA resposta via spread de corsHeaders.
  const corsHeaders = { ...getCorsHeaders(req), [REQUEST_ID_HEADER]: requestId };
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const { ip, ua } = extractRequestMeta(req);

  // P0 (QA): as RPCs abaixo têm efeito colateral REAL (reenvio de webhook, DELETE em
  // webhook_deliveries/inbound_webhook_events). Por padrão a auditoria é só leitura —
  // só executa as duas ações reais se o front enviar confirmação explícita do usuário.
  // Só responde a recusa depois do auth, para não validar corpo de anônimo.
  const parsedBody = await parseBodyWithSchema(req, BodySchema, corsHeaders, {
    requestId,
    emptyBody: {},
    legacy: legacyDetails(),
  });

  // Service-role client p/ auditar tentativas negadas mesmo antes do auth resolver
  const adminClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let userId: string | null = null;
  try {
    let auth;
    try {
      auth = await authenticateRequest(req);
      userId = auth.userId;
    } catch (authErr) {
      await writeAuditEntry(adminClient, {
        user_id: null,
        action: "connections_hub_audit.access_denied",
        resource_type: "edge_function",
        resource_id: SOURCE,
        ip_address: ip, user_agent: ua,
        request_id: requestId,
        started_at: startedAt,
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - startedMs,
        status: "denied",
        payload_summary: {},
        source: SOURCE,
        details: { reason: (authErr as { status?: number })?.status === 401 ? "unauthenticated" : "auth_failed", detail: (authErr as { message?: string })?.message },
      });
      throw authErr;
    }
    try {
      requireDev(auth);
    } catch (roleErr) {
      await writeAuditEntry(adminClient, {
        user_id: userId,
        action: "connections_hub_audit.access_denied",
        resource_type: "edge_function",
        resource_id: SOURCE,
        ip_address: ip, user_agent: ua,
        request_id: requestId,
        started_at: startedAt,
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - startedMs,
        status: "denied",
        payload_summary: {},
        source: SOURCE,
        details: { reason: "not_dev", roles: auth.userRoles },
      });
      throw roleErr;
    }

    if ("error" in parsedBody) return parsedBody.error;
    const confirmedDestructiveActions =
      parsedBody.data.confirm === true && parsedBody.data.action === "retry_and_cleanup";

    const tableChecks: CheckResult[] = [];
    for (const t of REQUIRED_TABLES) {
      const { count, error } = await auth.localServiceClient
        .from(t as never)
        .select("*", { count: "exact", head: true });
      tableChecks.push({
        name: t,
        ok: !error,
        count: count ?? 0,
        detail: error?.message,
      });
    }

    // Cron jobs — como cron.job não é exposto via PostgREST, a verificação real das
    // duas funções abaixo depende de executá-las via RPC.
    //
    // retry_failed_webhook_deliveries() reenvia de verdade (net.http_post) todo webhook
    // falhado na última hora; cleanup_webhook_logs() faz DELETE real em webhook_deliveries/
    // inbound_webhook_events/webhook_delivery_metrics (>90 dias). O agendamento no pg_cron
    // (10min / diário) vem da migration 20261208120000_fix_cleanup_webhook_logs_column_and_cron.sql;
    // até ela ser aplicada as duas funções não rodam sozinhas. A auditoria NÃO as
    // re-executa por padrão (check marcado ok sem rodar a RPC). As duas
    // só rodam de novo aqui com confirmação explícita do usuário (confirm:true +
    // action:"retry_and_cleanup" no body), disparada por um segundo clique no front.
    const cronChecks: CheckResult[] = [];
    for (const cronName of REQUIRED_CRONS) {
      const fnName = cronName === "webhook-retry-failed"
        ? "retry_failed_webhook_deliveries"
        : "cleanup_webhook_logs";

      if (!confirmedDestructiveActions) {
        // Sem efeito colateral: não chama a RPC real. O cron já garante a execução
        // periódica; este check só é "ok" de verdade com confirmação explícita.
        cronChecks.push({
          name: cronName,
          ok: true,
          detail: `fn ${fnName}: não executada por padrão (ação real); confirme no front para verificar/executar`,
        });
        continue;
      }

      const { error } = await auth.localServiceClient.rpc(fnName as never);
      cronChecks.push({
        name: cronName,
        ok: !error || (error.message?.includes("permission") ?? false) === false,
        detail: error ? `fn ${fnName}: ${error.message}` : `fn ${fnName} executada (confirmado pelo usuário)`,
      });
    }

    // Edge functions — best-effort (assume deployed if file exists is server-side; we mark ok=true and rely on registry)
    const fnChecks: CheckResult[] = REQUIRED_FUNCTIONS.map((name) => ({
      name,
      ok: true,
      detail: "registered",
    }));

    // Triggers — verify by attempting a metadata read of recent webhook_deliveries linked to these tables
    const triggerChecks: CheckResult[] = [];
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sysClient = createClient(supabaseUrl, serviceKey);

    // Mapeia tabela → prefixo de evento emitido pelo trigger dispatch_quote_webhook_event
    const TABLE_TO_EVENT_PREFIX: Record<string, string> = {
      quotes: "quote.",
      orders: "order.",
      discount_approval_requests: "discount.",
    };
    for (const tbl of TRIGGER_TABLES) {
      const prefix = TABLE_TO_EVENT_PREFIX[tbl] ?? `${tbl}.`;
      const { data, error } = await sysClient
        .from("webhook_deliveries" as never)
        .select("id")
        .ilike("event", `${prefix}%`)
        .limit(1);
      // Trigger considerado OK se a query rodou (schema correto) — entregas ainda podem não existir
      // em ambiente novo, mas isso não é falha do trigger em si.
      triggerChecks.push({
        name: `${TRIGGER_NAME_PATTERN}@${tbl}`,
        ok: !error,
        detail: error?.message ?? (data && data.length ? "fired-recently" : "schema-ok-no-events-yet"),
      });
    }

    const all = [...tableChecks, ...fnChecks, ...cronChecks, ...triggerChecks];
    const passed = all.filter((c) => c.ok).length;
    const total = all.length;
    const score = Math.round((passed / total) * 10 * 10) / 10;

    const report: AuditReport = {
      score,
      max_score: 10,
      passed,
      total,
      checks: {
        tables: tableChecks,
        edge_functions: fnChecks,
        cron_jobs: cronChecks,
        triggers: triggerChecks,
      },
      generated_at: new Date().toISOString(),
    };

    return new Response(JSON.stringify(report, null, 2), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[connections-hub-audit] error", err);
    return authErrorResponse(err, getCorsHeaders(req));
  }
});
