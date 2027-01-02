import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "https://teste.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "chave-de-servico-de-teste");
Deno.env.delete("SENTRY_DSN_SERVER");
const { bellRows, handler } = await import("./index.ts");

const ADMINS = ["a0000000-0000-4000-8000-000000000001", "a0000000-0000-4000-8000-000000000002"];

function stub(results: string[], opts: { bellStatus?: number } = {}) {
  const original = globalThis.fetch;
  const bell: { url: string; prefer: string; rows: Record<string, unknown>[] }[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/crm_callback_events")) return json(results.map((result) => ({ result })));
    if (url.includes("/user_roles")) return json([...ADMINS, ADMINS[0]].map((user_id) => ({ user_id })));
    if (url.includes("/workspace_notifications")) {
      const rows = JSON.parse(String(init?.body));
      bell.push({ url, prefer: new Headers(init?.headers).get("prefer") ?? "", rows });
      return opts.bellStatus ? json({ message: "falhou" }, opts.bellStatus) : json(rows.map((_: unknown, i: number) => ({ id: i })), 201);
    }
    return json(null);
  }) as typeof fetch;
  return { bell, restore: () => (globalThis.fetch = original) };
}
const call = () =>
  handler(new Request("https://x/crm-callback-alerts", {
    method: "POST",
    headers: { authorization: "Bearer chave-de-servico-de-teste" },
  }));
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({ name: "sem falha: não avisa ninguém", ...opts, fn: async () => {
  const s = stub(["applied", "applied", "applied", "applied", "applied"]);
  try {
    const body = await (await call()).json();
    assertEquals(body.severity, "ok");
    assertEquals(body.bell, { skipped: "no_alert" });
    assertEquals(s.bell.length, 0);
  } finally { s.restore(); }
} });

Deno.test({ name: "falhas acima do limite: avisa cada administrador uma vez, sem Sentry", ...opts, fn: async () => {
  const s = stub(["error", "error", "error", "applied", "applied"]);
  try {
    const res = await call();
    const body = await res.json();
    assertEquals(res.status, 200);
    assertEquals(body.severity, "error");
    assertEquals(body.bell, { sent: 2 });
    assertEquals(body.sentry, { skipped: "no_dsn" });
    assertEquals(s.bell[0].rows.map((r) => r.user_id), ADMINS);
    assert(s.bell[0].url.includes("on_conflict=idempotency_key"));
    assert(s.bell[0].prefer.includes("resolution=ignore-duplicates"), "a mesma hora não repete");
  } finally { s.restore(); }
} });

Deno.test({ name: "sino fora do ar: responde erro, não sucesso", ...opts, fn: async () => {
  const s = stub(["exhausted", "exhausted", "exhausted"], { bellStatus: 500 });
  try {
    const res = await call();
    assertEquals(res.status, 500);
    assertEquals((await res.json()).error, "bell_failed");
  } finally { s.restore(); }
} });

Deno.test({ name: "sem senha: 401", ...opts, fn: async () => {
  assertEquals((await handler(new Request("https://x/crm-callback-alerts", { method: "POST" }))).status, 401);
} });

Deno.test("aviso: um por hora e gravidade, sem dado de cliente", () => {
  const alert = { severity: "error" as const, failed: 3, total: 5, windowMinutes: 5 };
  const key = (d: string) => bellRows([ADMINS[0]], alert, new Date(d))[0].idempotency_key;
  assertEquals(key("2026-12-27T10:01:00Z"), key("2026-12-27T10:59:00Z"));
  assert(key("2026-12-27T10:59:00Z") !== key("2026-12-27T11:00:00Z"));
  assertEquals(bellRows([ADMINS[0]], alert)[0].message.startsWith("3 de 5 avisos do Promo Champions"), true);
});
