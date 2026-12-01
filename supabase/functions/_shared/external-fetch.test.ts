import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import {
  __setSsrfResolverForTests,
  fetchWithBreaker,
  SsrfBlockedError,
} from "./external-fetch.ts";

// DNS falso: nomes "*.interno.test" resolvem para IP privado; o resto, para IP publico.
__setSsrfResolverForTests(async (host) =>
  host.endsWith(".interno.test") ? ["10.0.0.5"] : ["93.184.216.34"]
);

type Call = { url: string; init: RequestInit };
function stubFetch(responder: (url: string, init: RequestInit) => Response): { calls: Call[]; restore: () => void } {
  const original = globalThis.fetch;
  const calls: Call[] = [];
  globalThis.fetch = ((input: string | URL | Request, init: RequestInit = {}) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push({ url, init });
    return Promise.resolve(responder(url, init));
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = original; } };
}

const redirectTo = (location: string, status = 302) =>
  new Response(null, { status, headers: { location } });

Deno.test("bloqueia metadata cloud 169.254.169.254 sem chamar fetch", async () => {
  const f = stubFetch(() => new Response("x"));
  try {
    await assertRejects(
      () => fetchWithBreaker("t-meta", "https://169.254.169.254/latest/meta-data/"),
      SsrfBlockedError,
    );
    assertEquals(f.calls.length, 0);
  } finally { f.restore(); }
});

Deno.test("bloqueia localhost sem chamar fetch", async () => {
  const f = stubFetch(() => new Response("x"));
  try {
    await assertRejects(() => fetchWithBreaker("t-local", "https://localhost/hook"), SsrfBlockedError);
    assertEquals(f.calls.length, 0);
  } finally { f.restore(); }
});

Deno.test("bloqueia host publico cujo DNS resolve para IP interno", async () => {
  const f = stubFetch(() => new Response("x"));
  try {
    await assertRejects(
      () => fetchWithBreaker("t-dns", "https://n8n.interno.test/webhook/abc", { method: "POST", body: "{}" }),
      SsrfBlockedError,
    );
    assertEquals(f.calls.length, 0);
  } finally { f.restore(); }
});

Deno.test("host publico passa e usa redirect manual", async () => {
  const f = stubFetch(() => new Response("ok", { status: 200 }));
  try {
    const res = await fetchWithBreaker("t-ok", "https://api.example.com/v1");
    assertEquals(res.status, 200);
    assertEquals(await res.text(), "ok");
    assertEquals(f.calls.length, 1);
    assertEquals(f.calls[0].init.redirect, "manual");
  } finally { f.restore(); }
});

Deno.test("redirect para metadata cloud e bloqueado antes do segundo fetch", async () => {
  const f = stubFetch(() => redirectTo("https://169.254.169.254/latest/meta-data/"));
  try {
    await assertRejects(() => fetchWithBreaker("t-redir-meta", "https://cdn.example.com/a.jpg"), SsrfBlockedError);
    assertEquals(f.calls.length, 1);
  } finally { f.restore(); }
});

Deno.test("redirect para host publico continua sendo seguido (image-proxy/CDN)", async () => {
  const f = stubFetch((url) =>
    url === "https://cdn.example.com/a.jpg"
      ? redirectTo("/b.jpg", 301)
      : new Response("img", { status: 200, headers: { "content-type": "image/jpeg" } })
  );
  try {
    const res = await fetchWithBreaker("t-redir-ok", "https://cdn.example.com/a.jpg");
    assertEquals(res.status, 200);
    assertEquals(await res.text(), "img");
    assertEquals(f.calls.map((c) => c.url), ["https://cdn.example.com/a.jpg", "https://cdn.example.com/b.jpg"]);
  } finally { f.restore(); }
});

Deno.test("303 vira GET sem corpo e Authorization sai ao trocar de origem", async () => {
  const f = stubFetch((url) =>
    new URL(url).origin === "https://api.example.com" ? redirectTo("https://other.example.org/r", 303) : new Response("ok")
  );
  try {
    await fetchWithBreaker("t-303", "https://api.example.com/v1", {
      method: "POST",
      body: "{}",
      headers: { Authorization: "Bearer segredo", "Content-Type": "application/json" },
    });
    const second = f.calls[1].init;
    assertEquals(second.method, "GET");
    assertEquals(second.body, undefined);
    assertEquals(new Headers(second.headers).get("authorization"), null);
  } finally { f.restore(); }
});

Deno.test("redirect explicito do chamador e respeitado", async () => {
  const f = stubFetch(() => redirectTo("https://169.254.169.254/"));
  try {
    const res = await fetchWithBreaker("t-manual", "https://api.example.com/v1", { redirect: "manual" });
    assertEquals(res.status, 302);
    assertEquals(f.calls.length, 1);
  } finally { f.restore(); }
});
