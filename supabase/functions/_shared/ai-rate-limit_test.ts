import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { aiRateLimit } from "./ai-rate-limit.ts";

const limiter = (allowed: boolean) => {
  const keys: string[] = [];
  return {
    keys,
    check: (key: string) => {
      keys.push(key);
      return Promise.resolve({ allowed, remaining: 0, resetAt: Date.now() + 30_000 });
    },
  };
};

Deno.test("dentro do limite segue em frente, contando por função e pessoa", async () => {
  const fake = limiter(true);
  assertEquals(await aiRateLimit("u1", "bi-copilot", {}, fake), null);
  assertEquals(fake.keys, ["bi-copilot:u1"]);
});

Deno.test("acima do limite responde 429 com CORS e mensagem clara", async () => {
  const response = await aiRateLimit("u1", "bi-copilot", { "Access-Control-Allow-Origin": "x" }, limiter(false));
  assertEquals(response?.status, 429);
  assertEquals(response?.headers.get("Access-Control-Allow-Origin"), "x");
  assertStringIncludes((await response?.text()) ?? "", "Aguarde um minuto");
});

for (const name of ["bi-copilot", "kit-ai-builder", "trends-insights"]) {
  Deno.test(`${name} aplica o limite por minuto`, async () => {
    const source = await Deno.readTextFile(new URL(`../${name}/index.ts`, import.meta.url));
    assertStringIncludes(source, `aiRateLimit(`);
  });
}
