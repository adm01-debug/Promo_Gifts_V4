/**
 * Integration (contrato) — edge `quotes-lifecycle`.
 *
 * Roda o handler REAL (`criarHandler`) com banco/auth/limitador injetados. Prova o
 * contrato que a UI (`src/lib/quotes/quotesLifecycleCall.ts`) depende: CORS em toda
 * resposta, 405 fora de POST, 400 para corpo fora da discriminated union, 429 com
 * `retry-after`, 401 quando a ação é de vendedor sem JWT, e 200 com `{ data, error }`
 * — nunca 4xx com o erro do banco, que a tela já sabe traduzir (`not_allowed`).
 */
import { describe, expect, it } from "vitest";

const { criarHandler } = await import("../../../supabase/functions/quotes-lifecycle/index.ts");

const URL_EDGE = "https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/quotes-lifecycle";
const ORIGIN = "https://www.promogifts.com.br";

type RpcCall = { op: string; params: unknown };

function montar(opts: {
  autorizado?: boolean;
  limitado?: boolean;
  rpcError?: { code: string; message: string } | null;
  rpcData?: unknown;
} = {}) {
  const chamadas: RpcCall[] = [];
  const servico = {
    rpc: async (op: string, params: unknown) => {
      chamadas.push({ op, params });
      return { data: opts.rpcData ?? { ok: true }, error: opts.rpcError ?? null };
    },
  };
  const handler = criarHandler({
    servico: () => servico as never,
    autorizar: async () => opts.autorizado !== false,
    limitador: () =>
      ({
        check: async () => (opts.limitado
          ? { allowed: false, remaining: 0, resetAt: Date.now() + 30_000 }
          : { allowed: true, remaining: 59, resetAt: Date.now() + 60_000 }),
      }) as never,
  });
  return { handler, chamadas };
}

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(URL_EDGE, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}

const QUOTE_ID = "11111111-1111-4111-8111-111111111111";
const SELLER_ID = "22222222-2222-4222-8222-222222222222";

describe("edge quotes-lifecycle — contrato", () => {
  it("preflight responde CORS e não chama o banco", async () => {
    const { handler, chamadas } = montar();
    const res = await handler(new Request(URL_EDGE, { method: "OPTIONS", headers: { origin: ORIGIN } }));
    expect(res.status).toBeLessThan(300);
    expect(res.headers.get("access-control-allow-origin")).toBeTruthy();
    expect(chamadas).toHaveLength(0);
  });

  it("método diferente de POST é 405 com CORS", async () => {
    const { handler } = montar();
    const res = await handler(new Request(URL_EDGE, { method: "GET", headers: { origin: ORIGIN } }));
    expect(res.status).toBe(405);
    expect(res.headers.get("access-control-allow-origin")).toBeTruthy();
    expect(await res.json()).toEqual({ error: "method_not_allowed" });
  });

  it.each([
    ["op desconhecida", { op: "drop_everything", params: { _quote_id: QUOTE_ID } }],
    ["params ausentes", { op: "create_quote_approval_link" }],
    ["uuid inválido", { op: "create_quote_approval_link", params: { _quote_id: "abc" } }],
    ["token curto", { op: "sign_quote_response", params: { _token: "curto", _response: "approved" } }],
  ])("corpo inválido (%s) é 400 e não toca o banco", async (_rotulo, body) => {
    const { handler, chamadas } = montar();
    const res = await handler(post(body));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_body" });
    expect(chamadas).toHaveLength(0);
  });

  it("acima do limite responde 429 com retry-after", async () => {
    const { handler, chamadas } = montar({ limitado: true });
    const res = await handler(post({ op: "create_quote_approval_link", params: { _quote_id: QUOTE_ID } }));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await res.json()).toMatchObject({ error: "rate_limited" });
    expect(chamadas).toHaveLength(0);
  });

  it("ação de vendedor sem JWT válido é 401 e não chama a RPC", async () => {
    const { handler, chamadas } = montar({ autorizado: false });
    const res = await handler(
      post({ op: "convert_quote_to_order", params: { p_quote_id: QUOTE_ID, p_seller_id: SELLER_ID } }),
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(chamadas).toHaveLength(0);
  });

  it("ação do portal não exige JWT (o token da proposta é a prova)", async () => {
    const { handler, chamadas } = montar({ autorizado: false });
    const res = await handler(
      post({
        op: "submit_quote_response",
        params: { _token: "a".repeat(40), _response: "approved" },
      }),
    );
    expect(res.status).toBe(200);
    expect(chamadas).toEqual([
      { op: "submit_quote_response", params: { _token: "a".repeat(40), _response: "approved" } },
    ]);
  });

  it("sucesso devolve { data, error: null } com CORS", async () => {
    const { handler } = montar({ rpcData: { quote_id: QUOTE_ID } });
    const res = await handler(post({ op: "create_quote_approval_link", params: { _quote_id: QUOTE_ID } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBeTruthy();
    expect(await res.json()).toEqual({ data: { quote_id: QUOTE_ID }, error: null });
  });

  it("erro do banco vem em 200 com { data: null, error } — a tela traduz", async () => {
    const { handler } = montar({ rpcError: { code: "P0001", message: "not_allowed" } });
    const res = await handler(
      post({ op: "sign_quote_response", params: { _token: "b".repeat(40), _response: "rejected" } }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: null,
      error: { code: "P0001", message: "not_allowed" },
    });
  });
});
