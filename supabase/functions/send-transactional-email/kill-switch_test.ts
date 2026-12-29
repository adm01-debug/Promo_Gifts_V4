import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "https://stub.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");

Deno.test("e-mail transacional respeita o desligamento antes de qualquer trabalho", async () => {
  const original = globalThis.fetch;
  const chamadas: string[] = [];
  globalThis.fetch = (input: Request | URL | string) => {
    chamadas.push(String(input instanceof Request ? input.url : input));
    return Promise.resolve(Response.json([{ enabled: false, legacy_message: "Envio pausado." }]));
  };
  try {
    const { handler } = await import("./index.ts");
    const response = await handler(new Request("https://edge.test/x", { method: "POST" }));
    assertEquals(response.status, 410);
    assertEquals((await response.json()).message, "Envio pausado.");
    assertEquals(chamadas.length, 1);
  } finally {
    globalThis.fetch = original;
  }
});
