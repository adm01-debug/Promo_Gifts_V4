import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { runConnectionTest, type RunOptions } from "./connection-test-runner.ts";

const service = {} as RunOptions["service"];

async function withFetch(response: Response, run: () => Promise<void>) {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (input: Request | URL | string) => {
    urls.push(String(input));
    return Promise.resolve(response);
  };
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
  return urls;
}

Deno.test("teste do CRM lê uma tabela de verdade", async () => {
  const urls = await withFetch(new Response("[]", { status: 200 }), async () => {
    const result = await runConnectionTest({
      type: "supabase",
      env_key: "crm",
      config: { url: "https://pgxfvjmuubtbowutlide.supabase.co", key: "chave" },
      service,
      skipPersistence: true,
    });
    assertEquals(result.ok, true);
  });
  assertStringIncludes(urls[0] ?? "", "/rest/v1/companies?select=id&limit=1");
});

Deno.test("teste do Promo Champions aceita a chave sem gravar nada", async () => {
  await withFetch(Response.json({ code: "VALIDATION_ERROR" }, { status: 422 }), async () => {
    const result = await runConnectionTest({
      type: "promo_champions",
      config: { url: "https://93.184.216.34/functions/v1/receive-quote-webhook", api_key: "chave" },
      service,
      skipPersistence: true,
    });
    assert(result.ok, result.error);
    assertStringIncludes(result.message ?? "", "Chave aceita");
  });
});
