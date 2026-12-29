/**
 * Integration (contrato) — edge `contract-check`.
 *
 * Roda o handler REAL. Prova o que o painel de dev depende: preflight sem auth,
 * 401 sem role `dev`, e — o ponto crítico — 503 fail-closed quando
 * `SIMULATION_BYPASS_KEY` não existe: sem o bypass a verificação não pode
 * chamar as bridges internas e NÃO pode devolver "tudo verde".
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

// Deno.env precisa existir ANTES do import da edge: o módulo lê SUPABASE_URL no
// topo do handler, não só quando é chamado.
(globalThis as unknown as { Deno: Record<string, unknown> }).Deno = {
  ...(globalThis as unknown as { Deno?: Record<string, unknown> }).Deno,
  env: { get: (k: string) => (k === "SUPABASE_URL" ? "https://proj.supabase.co" : "service-role") },
};

const h = vi.hoisted(() => ({
  auth: { ok: true } as { ok: true } | { ok: false; response: Response },
  bypass: "chave-de-bypass" as string | null,
  served: null as null | ((req: Request) => Promise<Response>),
  fetches: [] as string[],
}));

(globalThis as unknown as { Deno: Record<string, unknown> }).Deno.serve = (
  fn: (req: Request) => Promise<Response>,
) => {
  h.served = fn;
  return {};
};

vi.mock("../../../supabase/functions/_shared/authorize.ts", () => ({
  authorize: async () =>
    h.auth.ok ? { ok: true, user: { id: "dev-1" }, roles: ["dev"] } : h.auth,
}));
vi.mock("../../../supabase/functions/_shared/credentials.ts", () => ({
  resolveCredential: async () => ({ value: h.bypass, source: h.bypass ? "env" : null }),
}));
vi.mock("npm:@supabase/supabase-js@2.49.4", async () => {
  const real = await import("@supabase/supabase-js");
  return {
    createClient: () => ({ from: () => ({ select: async () => ({ data: [], error: null }) }) }),
    createClientReal: real.createClient,
  };
});

vi.mock("https://deno.land/std@0.224.0/encoding/hex.ts", () => ({
  encodeHex: (bytes: Uint8Array) =>
    Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join(""),
}));

globalThis.fetch = (async (input: RequestInfo | URL) => {
  h.fetches.push(String(input));
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
}) as typeof fetch;

await import("../../../supabase/functions/contract-check/index.ts");

const URL_EDGE = "https://proj.supabase.co/functions/v1/contract-check";
const ORIGIN = "https://www.promogifts.com.br";

function chamar(method = "POST"): Promise<Response> {
  return h.served!(new Request(URL_EDGE, { method, headers: { origin: ORIGIN } }));
}

describe("edge contract-check — contrato", () => {
  beforeEach(() => {
    h.auth = { ok: true };
    h.bypass = "chave-de-bypass";
    h.fetches = [];
  });

  it("registra o handler e o preflight não exige permissão", async () => {
    h.auth = { ok: false, response: new Response("no", { status: 401 }) };
    const res = await chamar("OPTIONS");
    expect(res.status).toBeLessThan(300);
  });

  it("sem role dev é 401 e não dispara nenhuma bridge", async () => {
    h.auth = { ok: false, response: new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 }) };
    const res = await chamar();
    expect(res.status).toBe(401);
    expect(h.fetches).toHaveLength(0);
  });

  it("sem SIMULATION_BYPASS_KEY é 503 fail-closed — nunca 'tudo verde'", async () => {
    h.bypass = null;
    const res = await chamar();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toMatchObject({ error: "service_misconfigured" });
    expect(String(body.message)).toContain("SIMULATION_BYPASS_KEY");
    expect(h.fetches).toHaveLength(0);
  });

  it("com bypass devolve os resultados das duas bridges, com CORS", async () => {
    const res = await chamar();
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBeTruthy();
    const body = await res.json();
    expect(body.results.map((r: { name: string }) => r.name)).toEqual([
      "external-db-bridge",
      "webhook-inbound",
    ]);
    expect(h.fetches.every((u) => u.startsWith("https://proj.supabase.co/functions/v1/"))).toBe(true);
  });
});
