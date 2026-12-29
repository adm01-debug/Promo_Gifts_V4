/** Função real `magazine-reader-state-write`: o link público foi desligado, nada é consultado. */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

type Handler = (req: Request) => Response | Promise<Response>;

let handler: Handler | null = null;
let chamadas = 0;

async function load(): Promise<Handler> {
  if (handler) return handler;
  Object.defineProperty(Deno, "serve", { configurable: true, value: (h: Handler) => { handler = h; } });
  globalThis.fetch = () => {
    chamadas += 1;
    return Promise.resolve(Response.json([]));
  };
  await import("./index.ts");
  if (!handler) throw new Error("index.ts não registrou Deno.serve");
  return handler;
}

const opts = { sanitizeOps: false, sanitizeResources: false };
const URL_FN = "https://edge.test/fn?token=" + "a".repeat(48);

for (const method of ["GET", "POST"]) {
  Deno.test(`${method} com token antigo: 410 sem consultar nem devolver dado`, opts, async () => {
    const h = await load();
    const res = await h(new Request(URL_FN, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(method === "POST" ? { body: JSON.stringify({ token: "a".repeat(48) }) } : {}),
    }));
    assertEquals(res.status, 410);
    const corpo = await res.json();
<<<<<<< HEAD
    assertEquals(Object.keys(corpo).sort(), ["error", "request_id"]);
=======
    assertEquals(Object.keys(corpo).sort(), ["error", "message", "request_id"]);
>>>>>>> origin/main
    assertEquals(corpo.error, "link_unavailable");
    assertEquals(chamadas, 0);
  });
}

Deno.test("preflight do navegador continua respondendo", opts, async () => {
  const h = await load();
  const res = await h(new Request("https://edge.test/fn", { method: "OPTIONS" }));
  assert(res.ok);
  await res.body?.cancel();
});
