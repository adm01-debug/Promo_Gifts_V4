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

describe("P0 — Edge functions com falha", () => {
  let fetchMock: ReturnType<typeof mockEdgeFunctionFetch>;

  beforeEach(() => {
    fetchMock = mockEdgeFunctionFetch({});
    diagnosticsAuthError = null;
    diagnosticsRpcError = null;
    rpcCalls.length = 0;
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
    const body = (await res.json()) as { error: string; fields: Record<string, unknown> };
    expect(body.error).toBe("validation_failed");
    expect(body.fields).toHaveProperty("mcp_key_plain");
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
  it.skip("crm-db-bridge: retorna 503 quando DB externo offline (sem 500)", async () => {
    // TODO(P0): garantir que a função não vaza stack trace e devolve JSON estável.
    fetchMock = mockEdgeFunctionFetch({ "/crm-db-bridge": crmDbBridgeOffline });
    const res = await fetch(`${FUNCTIONS_BASE}/crm-db-bridge`, {
      method: "POST",
      body: JSON.stringify({ action: "select_companies" }),
    });
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.error).toMatch(/unreachable|offline/i);
  });

  it.skip("crm-db-bridge: marca payload como `stale` quando cache servido", async () => {
    fetchMock = mockEdgeFunctionFetch({ "/crm-db-bridge": crmDbBridgeStale });
    const res = await fetch(`${FUNCTIONS_BASE}/crm-db-bridge`, { method: "POST" });
    const data = await res.json();
    expect(data.stale).toBe(true);
    expect(data.lastUpdate).toBeTruthy();
  });

  // ─── external-db-bridge ────────────────────────────────────────────────
  it.skip("external-db-bridge: rate-limit 429 retornado com Retry-After", async () => {
    // TODO(P0): após o fix de typing 19 erros, validar headers de retry.
    const rl: EdgeFnResponseSpec = {
      status: 429,
      body: { error: "rate_limited" },
      headers: { "Retry-After": "30" },
    };
    fetchMock = mockEdgeFunctionFetch({ "/external-db-bridge": rl });
    const res = await fetch(`${FUNCTIONS_BASE}/external-db-bridge`);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
  });

  // ─── connections-auto-test ─────────────────────────────────────────────
  it.skip("connections-auto-test: roda 5 conexões em paralelo sem timeout global");

  // ─── e2e-cleanup ───────────────────────────────────────────────────────
  it.todo("e2e-cleanup: usa service role e remove apenas usuários de teste (@e2e.test)");

  // ─── force-global-logout ───────────────────────────────────────────────
  it.todo("force-global-logout: invalida sessão de TODOS os usuários quando flag set");

  // ─── full-op-diagnostics (regressão de tipos) ──────────────────────────
  it.todo("nenhuma edge function vaza `error: unknown` no response");
});
