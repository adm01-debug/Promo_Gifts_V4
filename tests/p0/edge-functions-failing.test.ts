/**
 * P0 — Edge functions com falha de typecheck/runtime já mapeadas.
 *
 * Cobertura: contratos das edge functions que ainda apresentam erro
 * (`deno check` ou runtime) após a onda P0.2. Cada `it.skip` representa
 * uma função pendente; destrave conforme o fix correspondente é mergeado.
 *
 * Mocks: `_mocks.ts` (mockEdgeFunctionFetch).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mockEdgeFunctionFetch,
  resetExternalMocks,
  crmDbBridgeOffline,
  crmDbBridgeStale,
  type EdgeFnResponseSpec,
} from "./_mocks";

const FUNCTIONS_BASE = "https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1";

/* ----------------------------------------------------------------------- */
/* Handler REAL do full-op-diagnostics                                      */
/*                                                                          */
/* Carrega o código de produção da edge (não um mock do mock): `Deno.serve` */
/* e `Deno.env` são substituídos, o client Supabase é o npm real e o `fetch`*/
/* é interceptado — nenhuma chamada de rede acontece.                       */
/* ----------------------------------------------------------------------- */

type EdgeHandler = (req: Request) => Response | Promise<Response>;

const LOGGED_USER_ID = "11111111-1111-4111-8111-111111111111";

let diagnosticsHandler: EdgeHandler;
const rpcCalls: Array<{ fn: string; args: unknown }> = [];
let diagnosticsAuthError: { message: string } | null = null;
let diagnosticsRpcError: { message: string } | null = null;

function postDiagnostics(body: unknown): Request {
  return new Request(`${FUNCTIONS_BASE}/full-op-diagnostics`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer jwt-p0" },
    body: JSON.stringify(body),
  });
}

vi.mock("npm:@supabase/supabase-js@2.45.0", async () => {
  const real = await import("@supabase/supabase-js");
  const rpc = async (fn: string, args?: unknown) => {
    rpcCalls.push({ fn, args });
    if (diagnosticsRpcError) return { data: null, error: diagnosticsRpcError };
    if (fn === "validate_mcp_key") {
      return { data: [{ key_id: "key-1", scopes: ["read"], block_reason: null }], error: null };
    }
    return { data: true, error: null };
  };
  return {
    createClient: (_url: string, key: string) => {
      return {
        auth: {
          getUser: async () =>
            diagnosticsAuthError
              ? { data: { user: null }, error: diagnosticsAuthError }
              : { data: { user: { id: LOGGED_USER_ID, email: "dev@promo.test" } }, error: null },
        },
        rpc,
        _key: key,
      };
    },
    createClientReal: real.createClient,
  };
});

let serveSlot: EdgeHandler | undefined;
(globalThis as unknown as { Deno: unknown }).Deno = {
  serve: (fn: EdgeHandler) => {
    serveSlot = fn;
    return {};
  },
  env: {
    get: (key: string) =>
      ({
        SUPABASE_URL: "https://full-op-diagnostics-contract.invalid",
        SUPABASE_ANON_KEY: "anon-contract-only",
        SUPABASE_SERVICE_ROLE_KEY: "service-role-contract-only",
      })[key],
  },
};

// Import precisa acontecer depois do `vi.mock` e do stub de `Deno`.
const diagnosticsModule = await import("../../supabase/functions/full-op-diagnostics/index.ts");
diagnosticsHandler = serveSlot ?? (diagnosticsModule as unknown as { default?: EdgeHandler }).default!;
expect(diagnosticsHandler).toBeTypeOf("function");

// Handler REAL de external-db-bridge. A edge foi descomissionada em
// 2026-06-01 (kill-switch `edge_external_db_bridge`) e devolve 410 para tudo:
// o contrato de rate-limit 429 descrito no antigo `it.skip` nao existe mais.
const externalBridgeModule = await import("../../supabase/functions/external-db-bridge/index.ts");
const externalBridgeHandler: EdgeHandler =
  serveSlot ?? (externalBridgeModule as unknown as { default?: EdgeHandler }).default!;
expect(externalBridgeHandler).toBeTypeOf("function");

/* ----------------------------------------------------------------------- */
/* connections-auto-test                                                    */
/*                                                                          */
/* `processBatch` e a parte concorrente da edge. O runner de probe e o unico */
/* ponto de I/O: e ele que mockamos, mantendo o codigo de producao inteiro. */
/* ----------------------------------------------------------------------- */

const DELAY_MS = 25;
const runnerCalls: Array<{ id: string; attempts: number; skipPersistence: boolean }> = [];

vi.mock("../../supabase/functions/_shared/connection-test-runner.ts", () => ({
  runConnectionTest: async (
    args: { connection_id: string; attempts: number; skipPersistence?: boolean },
  ) => {
    runnerCalls.push({
      id: args.connection_id,
      attempts: args.attempts,
      skipPersistence: args.skipPersistence === true,
    });
    await new Promise((r) => setTimeout(r, DELAY_MS));
    return { ok: true, status: "success", latency_ms: DELAY_MS, attempts: args.attempts };
  },
  isTransientFailure: () => false,
}));

const connectionsFixture = Array.from({ length: 5 }, (_, i) => ({
  id: `conn-${i + 1}`,
  type: "supabase" as const,
  name: `Conexao ${i + 1}`,
  env_key: null,
  config: { url: "https://example.invalid" },
  created_by: LOGGED_USER_ID,
}));

describe("P0 — Edge functions com falha", () => {
  let fetchMock: ReturnType<typeof mockEdgeFunctionFetch>;

  beforeEach(() => {
    fetchMock = mockEdgeFunctionFetch({});
    diagnosticsAuthError = null;
    diagnosticsRpcError = null;
    rpcCalls.length = 0;
    runnerCalls.length = 0;
  });

  afterEach(() => {
    resetExternalMocks();
  });

  // ─── full-op-diagnostics (já corrigido em P0.2 — manter como regressão) ──
  it("full-op-diagnostics (handler real): devolve os 4 checks com o uid do JWT, nunca de um uid do body", async () => {
    const res = await diagnosticsHandler(
      postDiagnostics({
        user_id: "00000000-0000-4000-8000-000000000999",
        mcp_key_plain: "mcp_live_plaintext_1234",
      }),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      user_id: string;
      checks: Array<{ id: string; status: string }>;
      summary: Record<string, number>;
    };
    // O uid vem do JWT verificado, não do corpo da requisição.
    expect(body.user_id).toBe(LOGGED_USER_ID);
    expect(body.checks.map((c) => c.id)).toEqual([
      "is_dev",
      "can_grant_mcp_full",
      "validate_mcp_key",
      "consume_step_up_token",
    ]);
    expect(body.checks.filter((c) => c.status === "pass").map((c) => c.id)).toEqual(
      expect.arrayContaining(["is_dev", "can_grant_mcp_full", "validate_mcp_key"]),
    );
    expect(body.checks.some((c) => c.status === "fail" || c.status === "error")).toBe(false);
    // As RPCs receberam o uid do JWT.
    expect(rpcCalls).toContainEqual({ fn: "is_dev", args: { _user_id: LOGGED_USER_ID } });
    expect(rpcCalls).toContainEqual({ fn: "can_grant_mcp_full", args: { _user_id: LOGGED_USER_ID } });
  });

  it("full-op-diagnostics (handler real): sem JWT válido responde 401 e não executa nenhum check", async () => {
    diagnosticsAuthError = { message: "invalid JWT" };

    const res = await diagnosticsHandler(postDiagnostics({}));

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthenticated" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("full-op-diagnostics (handler real): corpo inválido responde 422 com os campos recusados", async () => {
    const res = await diagnosticsHandler(
      postDiagnostics({ mcp_key_plain: "curta" }),
    );

    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string; fields: { path: string }[] };
    expect(body.error).toBe("validation_failed");
    expect(body.fields.map((f) => f.path)).toContain("mcp_key_plain");
    expect(rpcCalls).toHaveLength(0);
  });

  it("full-op-diagnostics (handler real): RPC que falha vira check 'error', não derruba a resposta", async () => {
    diagnosticsRpcError = { message: "permission denied for function is_dev" };

    const res = await diagnosticsHandler(postDiagnostics({}));

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      checks: Array<{ id: string; status: string; detail: string }>;
      summary: Record<string, number>;
    };
    const isDev = body.checks.find((c) => c.id === "is_dev");
    expect(isDev?.status).toBe("error");
    expect(isDev?.detail).toContain("permission denied");
    expect(body.summary.error).toBeGreaterThan(0);
  });

  it("full-op-diagnostics (handler real): método diferente de POST responde 405", async () => {
    const res = await diagnosticsHandler(
      new Request(`${FUNCTIONS_BASE}/full-op-diagnostics`, { method: "GET" }),
    );

    expect(res.status).toBe(405);
  });

;

  // ─── crm-db-bridge ─────────────────────────────────────────────────────
  it.todo(
    "crm-db-bridge: caminho HTTP sem JWT (401, nunca 500) + fallback de tabela opcional (200 `unavailable:true` na leitura, 503 na escrita) — MANUAL/BLOQUEADO: a edge importa `https://esm.sh/...`, que o loader ESM do vitest nao resolve; exercitar isso exige `deno test` no runtime Deno, nao vitest.",
  );

  it.todo(
    "crm-db-bridge: fallback de tabela opcional (200 `unavailable:true` na leitura, 503 na escrita) — MANUAL: exige cliente CRM externo com o modulo de orcamentos ausente; o teste automatizado usaria um CRM falso e nao provaria nada do contrato real.",
  );

  // ─── external-db-bridge ────────────────────────────────────────────────
  it("external-db-bridge (handler real): descomissionada responde 410 e nunca 429/500", async () => {
    const res = await externalBridgeHandler(
      new Request(`${FUNCTIONS_BASE}/external-db-bridge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "select_companies" }),
      }),
    );

    expect(res.status).toBe(410);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("endpoint_decommissioned");
    expect(body.message).toMatch(/REST nativo/i);
    // A edge e publica: o CORS tem que continuar aberto para o navegador.
    expect(res.headers.get("access-control-allow-origin")).toBeTruthy();
  });

  // ─── connections-auto-test ─────────────────────────────────────────────
  it("connections-auto-test (processBatch real): 5 conexoes rodam em paralelo, sem timeout global", async () => {
    const { processBatch } = await import("../../supabase/functions/connections-auto-test/index.ts");

    const started = Date.now();
    const results = await processBatch({} as never, connectionsFixture);
    const wallMs = Date.now() - started;

    // Cada conexao faz 2 chamadas ao runner (probe + persistencia final).
    expect(runnerCalls).toHaveLength(connectionsFixture.length * 2);
    expect(results).toHaveLength(connectionsFixture.length);
    expect(results.every((r) => r.ok === true)).toBe(true);
    // Serial seriam 10 x DELAY; paralelo tem que caber em ~2 rodadas.
    expect(wallMs).toBeLessThan(connectionsFixture.length * DELAY_MS * 2);
  });

  // ─── e2e-cleanup ───────────────────────────────────────────────────────
  it.todo("e2e-cleanup: usa service role e remove apenas usuários de teste (@e2e.test)");

  // ─── force-global-logout ───────────────────────────────────────────────
  it.todo("force-global-logout: invalida sessão de TODOS os usuários quando flag set");

  // ─── full-op-diagnostics (regressão de tipos) ──────────────────────────
  it.todo("nenhuma edge function vaza `error: unknown` no response");
});
