// supabase/functions/_shared/rate-limit-guard.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { enforcePublicRateLimit, type RateLimitDeps } from "./rate-limit-guard.ts";

const OPTS = { endpoint: "check-login", maxRequests: 60, windowSeconds: 60, blockSeconds: 120 };

function req(ip = "203.0.113.9"): Request {
  return new Request("https://example.test/functions/v1/check-login", {
    method: "POST",
    headers: { "x-forwarded-for": `${ip}, 10.0.0.1`, "origin": "https://app.test" },
  });
}

function deps(result: unknown, error: { message?: string } | null = null): RateLimitDeps {
  return { rpc: () => Promise.resolve({ data: result, error }) };
}

Deno.test("libera quando a RPC autoriza", async () => {
  const res = await enforcePublicRateLimit(req(), OPTS, deps({ allowed: true }));
  assertEquals(res, null);
});

Deno.test("429 com Retry-After quando a RPC bloqueia", async () => {
  const res = await enforcePublicRateLimit(req(), OPTS, deps({ allowed: false, retry_after_seconds: 42 }));
  assertEquals(res?.status, 429);
  assertEquals(res?.headers.get("Retry-After"), "42");
  assertEquals(res?.headers.get("X-RateLimit-Limit"), "60");
  const body = await res!.json() as { error: string };
  assertEquals(body.error, "rate_limit_excedido");
});

Deno.test("identificador usa o IP real, não o proxy do fim do x-forwarded-for", async () => {
  let seen: Record<string, unknown> = {};
  const spy: RateLimitDeps = {
    rpc: (_fn, args) => {
      seen = args;
      return Promise.resolve({ data: { allowed: true }, error: null });
    },
  };
  await enforcePublicRateLimit(req("198.51.100.7"), OPTS, spy);
  assertEquals(seen._identifier, "ip:198.51.100.7");
  assertEquals(seen._endpoint, "check-login");
  assertEquals(seen._block_duration_seconds, 120);
});

Deno.test("falha aberto quando a RPC devolve erro", async () => {
  const res = await enforcePublicRateLimit(req(), OPTS, deps(null, { message: "boom" }));
  assertEquals(res, null);
});

Deno.test("falha aberto quando a RPC devolve shape inesperado", async () => {
  const res = await enforcePublicRateLimit(req(), OPTS, deps({ ok: true }));
  assertEquals(res, null);
});