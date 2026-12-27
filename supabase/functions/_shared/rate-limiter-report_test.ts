import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { RateLimiter } from "./rate-limiter.ts";

Deno.test("falha da RPC de rate limit vai ao rastreador uma vez no intervalo", async () => {
  const original = globalThis.fetch;
  const sent: string[] = [];
  Deno.env.set("SUPABASE_URL", "https://banco.invalid");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "teste");
  Deno.env.set("SENTRY_DSN_SERVER", "https://chave@rastreador.invalid/1");
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.includes("rastreador.invalid")) {
      sent.push(String(init?.body));
      return Promise.resolve(new Response("ok"));
    }
    return Promise.resolve(
      new Response(JSON.stringify({ message: "fora do ar" }), { status: 500 }),
    );
  };
  try {
    const limiter = new RateLimiter({ maxRequests: 1, windowMs: 1000, failClosed: false });
    assertEquals((await limiter.check("a")).allowed, true);
    assertEquals((await limiter.check("b")).allowed, true);
    assertEquals(sent.length, 1);
    assertStringIncludes(sent[0] ?? "", "check_edge_rate_limit");
  } finally {
    globalThis.fetch = original;
    Deno.env.delete("SENTRY_DSN_SERVER");
  }
});
