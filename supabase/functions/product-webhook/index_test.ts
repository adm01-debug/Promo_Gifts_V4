/** Função real `product-webhook`: assinatura de verdade, banco simulado. */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SECRET = "segredo-de-teste";
const SUPPLIER = "aaaaaaaa-0000-4000-8000-000000000001";
const CATEGORY = "cccccccc-0000-4000-8000-000000000001";
type Handler = (req: Request) => Promise<Response>;
type Row = Record<string, unknown>;

let handler: Handler | null = null;
let existing: Row[] = [];
let upserts: Row[][] = [];
let updates = 0;
let requests: Row[] = [];
let syncLog: Row = {};
let failUpsertWith: Row | null = null;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function load(): Promise<Handler> {
  if (handler) return handler;
  Deno.env.set("SUPABASE_URL", "https://stub.supabase.co");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
  Deno.env.set("N8N_PRODUCT_WEBHOOK_SECRET", SECRET);
  Object.defineProperty(Deno, "serve", { configurable: true, value: (h: Handler) => { handler = h; } });
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    const path = url.pathname.replace("/rest/v1/", "");
    if (path === "products" && req.method === "GET") {
      const wanted = url.searchParams.get("sku") ?? "";
      return json(existing.filter((row) => wanted.includes(String(row.sku))));
    }
    if (path === "products" && req.method === "POST") {
      if (failUpsertWith) return json(failUpsertWith, 400);
      upserts.push(await req.json());
      return json([], 201);
    }
    if (path === "products") {
      updates++;
      return json([]);
    }
    if (path === "suppliers") return json([{ id: SUPPLIER, name: "XBZ Brindes", code: "XBZ" }]);
    if (path === "categories") {
      return json(url.searchParams.has("name") ? [{ id: CATEGORY, name: "Canetas" }] : [{ id: CATEGORY, bitrix_id: 47 }]);
    }
    if (path === "rpc/fn_request_product_deactivation") {
      requests.push(await req.json());
      return json({ ok: true, status: "pending" });
    }
    if (path === "product_sync_logs") {
      if (req.method === "PATCH") syncLog = await req.json();
      return json({ id: "log-1" }, req.method === "POST" ? 201 : 200);
    }
    if (path === "webhook_request_nonces") return json(null, 201);
    return json([]);
  };
  await import("./index.ts");
  if (!handler) throw new Error("index.ts não registrou Deno.serve");
  return handler;
}

async function send(body: unknown): Promise<{ status: number; body: Row }> {
  const h = await load();
  upserts = [];
  requests = [];
  updates = 0;
  syncLog = {};
  const raw = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID();
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${nonce}.${raw}`));
  const signature = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const res = await h(new Request("https://edge.test/product-webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-webhook-signature": signature,
      "x-webhook-timestamp": timestamp,
      "x-webhook-nonce": nonce,
    },
    body: raw,
  }));
  return { status: res.status, body: await res.json() };
}

const product = (over: Row = {}): Row => ({ sku: "SKU-1", name: "Caneta", price: 10, stock: 5, supplier_id: "xbz", category_name: "Canetas", ...over });
const opts = { sanitizeOps: false, sanitizeResources: false };
const reset = () => { existing = []; failUpsertWith = null; };

Deno.test({ name: "produto novo: fornecedor pelo código e categoria pelo nome ou número em texto", ...opts, fn: async () => {
  reset();
  const { status, body } = await send({ action: "batch_upsert", products: [product(), product({ sku: "SKU-2", category_name: undefined, category_id: "47" })] });
  assertEquals([status, body.created, body.failed], [200, 2, 0]);
  assertEquals(upserts.flat().map((r) => [r.supplier_id, r.category_id]), [[SUPPLIER, CATEGORY], [SUPPLIER, CATEGORY]]);
}});

Deno.test({ name: "sync de preço não mexe em destaque nem reativa produto", ...opts, fn: async () => {
  reset();
  existing = [{ id: "p1", sku: "SKU-1", category_id: CATEGORY, supplier_id: SUPPLIER }];
  const { body } = await send({ action: "upsert", product: { sku: "SKU-1", name: "Caneta", price: 12 } });
  assertEquals(body.updated, 1);
  const row = upserts[0]?.[0] ?? {};
  assertEquals(row.sale_price, 12);
  for (const column of ["is_active", "is_featured", "is_featured_expires_at"]) assert(!(column in row), column);
}});

Deno.test({ name: "destaque com data liga; sem data avisa e não derruba o lote", ...opts, fn: async () => {
  reset();
  const { body } = await send({ action: "batch_upsert", products: [
    product({ featured: true, featured_expires_at: "2027-01-31T00:00:00Z" }),
    product({ sku: "SKU-2", featured: true }),
  ] });
  assertEquals([body.created, body.failed], [2, 0]);
  assertEquals(upserts.length, 2);
  assertEquals(upserts[0]?.[0]?.is_featured, true);
  assert(String(body.warnings).includes("featured_expires_at"));
}});

Deno.test({ name: "sku repetido no lote: grava um só e avisa", ...opts, fn: async () => {
  reset();
  existing = [{ id: "p1", sku: "SKU-1", category_id: CATEGORY, supplier_id: SUPPLIER }];
  const { body } = await send({ action: "batch_upsert", products: [product({ price: 10 }), { sku: "SKU-1", name: "Caneta", price: 11 }] });
  assertEquals(upserts.flat().map((r) => r.sale_price), [11]);
  assert(String(body.warnings).includes("repetido"));
}});

Deno.test({ name: "excluir ou inativar abre pedido em Descontinuados e não toca no produto", ...opts, fn: async () => {
  reset();
  existing = [{ id: "p1", sku: "SKU-1", category_id: CATEGORY, supplier_id: SUPPLIER }];
  const removed = await send({ action: "delete", external_ids: ["SKU-1", "NAO-EXISTE"] });
  assertEquals([removed.status, updates, requests.length], [200, 0, 1]);
  assertEquals(requests[0]?.p_product_id, "p1");
  const inactive = await send({ action: "upsert", product: product({ is_active: false }) });
  assertEquals([inactive.body.updated, requests.length], [1, 1]);
  assert(!("is_active" in (upserts[0]?.[0] ?? {})));
}});

Deno.test({ name: "produto novo sem fornecedor é recusado sem derrubar os outros", ...opts, fn: async () => {
  reset();
  const { body } = await send({ action: "batch_upsert", products: [product(), product({ sku: "SKU-2", supplier_id: "nenhum" })] });
  assertEquals([body.created, body.failed], [1, 1]);
  assert(String(body.errors).includes("SKU-2"));
}});

Deno.test({ name: "falha do banco: motivo no registro interno, nunca na resposta", ...opts, fn: async () => {
  reset();
  failUpsertWith = { code: "23505", message: "duplicate key value violates unique constraint products_x" };
  const { body } = await send({ action: "upsert", product: product() });
  assertEquals([body.created, body.failed], [0, 1]);
  assert(!JSON.stringify(body).includes("constraint"));
  assert(String(syncLog.error_message).includes("products_x"));
  assertEquals(syncLog.status, "partial");
}});

Deno.test({ name: "pedido sem produto responde 422, não 500", ...opts, fn: async () => {
  reset();
  assertEquals((await send({ action: "upsert" })).status, 422);
}});
