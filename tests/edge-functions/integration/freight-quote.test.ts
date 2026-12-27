/**
 * Integration (contrato) — edge `freight-quote`.
 *
 * Roda o handler REAL. O que o vendedor depende: preflight sem auth, 401 sem
 * token, 400 antes de gastar rede quando o CEP está errado, 429 com
 * `retry-after`, e 502 amigável (não 401 vazando da Loggi) quando a
 * transportadora recusa a chave.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (req: Request) => Promise<Response>;

const h = vi.hoisted(() => ({
  auth: { ok: true } as { ok: true; userId: string } | { ok: false; status: number; message: string },
  limited: null as null | { headers: Record<string, string> },
  upstream: null as null | { ok: boolean; status: number; body: unknown },
  fetches: 0,
  served: null as null | ((req: Request) => Promise<Response>),
}));

(globalThis as unknown as { Deno: Record<string, unknown> }).Deno = {
  ...(globalThis as unknown as { Deno?: Record<string, unknown> }).Deno,
  env: {
    get: (k: string) =>
      ({
        SUPABASE_URL: "https://proj.supabase.co",
        SUPABASE_ANON_KEY: "anon",
        SUPABASE_SERVICE_ROLE_KEY: "service-role",
        LOGGI_FREIGHT_QUOTE_URL: "https://loggi.invalid/quote",
        LOGGI_SERVICE_KEY: "chave-logg",
      })[k],
  },
};

(globalThis as unknown as { Deno: Record<string, unknown> }).Deno.serve = (fn: Handler) => {
  h.served = fn;
  return {};
};

vi.mock("../../../supabase/functions/_shared/auth.ts", () => ({
  authenticateRequest: async () => {
    if (!h.auth.ok) throw { status: h.auth.status, message: h.auth.message };
    return { userId: h.auth.userId, user: { id: h.auth.userId } };
  },
  authErrorResponse: (err: unknown, cors: Record<string, string>) => {
    const e = err as { status?: number; message?: string };
    return new Response(JSON.stringify({ error: e?.message ?? "Erro de autenticação" }), {
      status: typeof e?.status === "number" ? e.status : 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  },
}));

vi.mock("../../../supabase/functions/_shared/rate-limiter.ts", async () => {
  const real = await import("../../../supabase/functions/_shared/rate-limiter.ts");
  return {
    ...real,
    applyRateLimit: async () =>
      h.limited ? new Response(null, { status: 429, headers: h.limited.headers }) : null,
  };
});

vi.mock("../../../supabase/functions/_shared/external-fetch.ts", async () => {
  const real = await import("../../../supabase/functions/_shared/external-fetch.ts");
  return {
    ...real,
    fetchWithBreaker: async () => {
      h.fetches += 1;
      const up = h.upstream!;
      return new Response(JSON.stringify(up.body), { status: up.status });
    },
  };
});

await import("../../../supabase/functions/freight-quote/index.ts");

const URL_EDGE = "https://proj.supabase.co/functions/v1/freight-quote";

const PEDIDO = {
  origin_cep: "01310-100",
  destination_cep: "04538-133",
  declared_value_brl: 1200.5,
  volumes: [{ weight_g: 2000, height_cm: 10, width_cm: 20, length_cm: 30 }],
};

function chamar(args: { method?: string; body?: unknown; authorization?: string } = {}) {
  const { method = "POST", body, authorization } = args;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (authorization) headers.authorization = authorization;
  return h.served!(
    new Request(URL_EDGE, {
      method,
      headers,
      body: method === "POST" && body !== undefined ? JSON.stringify(body) : undefined,
    }),
  );
}

describe("edge freight-quote — contrato", () => {
  beforeEach(() => {
    h.auth = { ok: true, userId: "user-1" };
    h.limited = null;
    h.fetches = 0;
    h.upstream = {
      ok: true,
      status: 200,
      body: {
        quote_id: "q-1",
        computed_at: "2026-12-27T10:00:00Z",
        options: [
          {
            option_id: "opt-1",
            carrier: "Loggi",
            service: "Expresso",
            price_brl: 42.9,
            transit_business_days: 2,
          },
        ],
      },
    };
  });

  it("OPTIONS responde preflight sem exigir token", async () => {
    const res = await chamar({ method: "OPTIONS" });
    expect(res.status).toBe(200);
    await res.text();
  });

  it("método diferente de POST é 400 de contrato, não 405 cru", async () => {
    const res = await chamar({ method: "GET" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("invalid_request");
  });

  it("sem token devolve 401 e não chega na transportadora", async () => {
    h.auth = { ok: false, status: 401, message: "Token de autenticação ausente" };
    const res = await chamar({ body: PEDIDO });
    expect(res.status).toBe(401);
    expect(h.fetches).toBe(0);
  });

  it("CEP fora do formato é 400 antes de gastar rede", async () => {
    const res = await chamar({ body: { ...PEDIDO, destination_cep: "123" } });
    expect(res.status).toBe(400);
    expect((await res.json()).message).toContain("destination_cep");
    expect(h.fetches).toBe(0);
  });

  it("rate limit devolve 429 com retry-after e request_id", async () => {
    h.limited = { headers: { "retry-after": "30" } };
    const res = await chamar({ body: PEDIDO });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("30");
    const corpo = await res.json();
    expect(corpo.error).toBe("rate_limited");
    expect(corpo.request_id).toBeTruthy();
    expect(h.fetches).toBe(0);
  });

  it("401 da transportadora vira 502 para a tela, sem vazar a causa externa", async () => {
    h.upstream = { ok: false, status: 401, body: {} };
    const res = await chamar({ body: PEDIDO });
    expect(res.status).toBe(502);
    const corpo = await res.json();
    expect(corpo.error).toBe("carrier_error");
    expect(corpo.message).toContain("frete manualmente");
  });

  it("resposta fora do contrato vira 502 em vez de estourar 500", async () => {
    h.upstream = { ok: true, status: 200, body: { algo: "diferente" } };
    const res = await chamar({ body: PEDIDO });
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("carrier_error");
  });

  it("cotação válida passa a resposta da transportadora adiante", async () => {
    const res = await chamar({ body: PEDIDO });
    expect(res.status).toBe(200);
    expect((await res.json()).quote_id).toBe("q-1");
    expect(h.fetches).toBe(1);
  });
});
