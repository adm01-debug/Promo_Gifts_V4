import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { callAiForFunction, clearRouterCache } from "./ai-router/index.ts";

Deno.test("o roteador de IA lê o banco do próprio projeto, não o externo antigo", async () => {
  const original = globalThis.fetch;
  const hosts = new Set<string>();
  Deno.env.set("SUPABASE_URL", "https://oficial.invalid");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "teste");
  Deno.env.set("EXTERNAL_SUPABASE_URL", "https://antigo.invalid");
  Deno.env.set("EXTERNAL_PROMOBRIND_URL", "https://antigo.invalid");
  globalThis.fetch = (input) => {
    const url = input instanceof Request ? input.url : String(input);
    hosts.add(new URL(url).host);
    return Promise.resolve(
      new Response("[]", { headers: { "content-type": "application/json" } }),
    );
  };
  try {
    clearRouterCache();
    await assertRejects(() =>
      callAiForFunction({ functionName: "sem-rota", userId: "u1", messages: [] })
    );
    assertEquals([...hosts], ["oficial.invalid"]);
  } finally {
    globalThis.fetch = original;
    Deno.env.delete("EXTERNAL_SUPABASE_URL");
    Deno.env.delete("EXTERNAL_PROMOBRIND_URL");
  }
});
