import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { withRequestLog } from "./with-request-log.ts";

const req = () => new Request("https://edge.test/rotina", { method: "POST" });

Deno.test("devolve a resposta da função com o id da requisição", async () => {
  const handler = withRequestLog("rotina", () => new Response("ok", { status: 201 }));
  const response = await handler(req());
  assertEquals(response.status, 201);
  assert(response.headers.get("x-request-id"));
  assertEquals(await response.text(), "ok");
});

Deno.test("erro não tratado é registrado e segue adiante", async () => {
  const handler = withRequestLog("rotina", () => {
    throw new Error("falhou");
  });
  await assertRejects(() => handler(req()), Error, "falhou");
});

for (
  const name of [
    "cleanup-novelties",
    "collections-watcher",
    "connections-auto-test",
    "connections-health-check",
    "favorites-watcher",
    "quote-followup-reminders",
  ]
) {
  Deno.test(`${name} registra cada execução`, async () => {
    const source = await Deno.readTextFile(new URL(`../${name}/index.ts`, import.meta.url));
    assert(source.includes(`Deno.serve(withRequestLog("${name}", async`));
  });
}
