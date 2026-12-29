// Contrato de erro das Edge Functions, exercitado nos handlers REAIS.
//
// Cada função de CONTRATOS é importada com `Deno.serve` capturado e o Supabase
// trocado por um dublê, e recebe corpo vazio, JSON quebrado, campo ausente, tipo
// errado, valor vazio e um corpo válido. Toda recusa tem de sair no formato de
// `_shared/contracts/errors.ts`: `{ code, message, fields[] }` + `X-Error-Code`.
//
// Função nova que lê corpo precisa entrar em CONTRATOS; o último teste falha se
// ela ficar de fora.
//
// Rodar: deno test -A --no-check --config supabase/functions/deno.json \
//          supabase/functions/tests/contract-envelope_test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

type Json = Record<string, unknown>;
type Handler = (req: Request) => Response | Promise<Response>;

const UUID = "11111111-1111-4111-8111-111111111111";
const SEGREDO = "segredo-de-teste-0123456789-abcdef";

// ---------------------------------------------------------------------------
// Ambiente e dublê do Supabase
// ---------------------------------------------------------------------------

for (
  const [nome, valor] of Object.entries({
    SUPABASE_URL: "https://fake-project.supabase.co",
    SUPABASE_ANON_KEY: "anon-de-teste",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-de-teste",
    CRON_SECRET: SEGREDO,
    WEBHOOK_DISPATCHER_SECRET: SEGREDO,
    E2E_CLEANUP_TOKEN: SEGREDO,
    E2E_CLEANUP_ALLOWED_EMAILS: "e2e@example.com",
    N8N_PRODUCT_WEBHOOK_SECRET: SEGREDO,
    CRM_CALLBACK_API_KEY: SEGREDO,
    WEBHOOK_HMAC_TESTE: SEGREDO,
    EXTERNAL_CRM_URL: "https://fake-crm.supabase.co",
    EXTERNAL_CRM_SERVICE_ROLE_KEY: "service-role-de-teste",
    EXTERNAL_PROMOBRIND_URL: "https://fake-catalogo.supabase.co",
    EXTERNAL_PROMOBRIND_SERVICE_ROLE_KEY: "service-role-de-teste",
    ELEVENLABS_API_KEY: SEGREDO,
    ROBOFLOW_API_KEY: SEGREDO,
    LOVABLE_API_KEY: SEGREDO,
  })
) Deno.env.set(nome, valor);

const b64url = (v: unknown) =>
  btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const agora = Math.floor(Date.now() / 1000);
const JWT = [
  b64url({ alg: "HS256", typ: "JWT" }),
  b64url({ sub: UUID, aud: "authenticated", role: "authenticated", aal: "aal2", iat: agora, exp: agora + 3600 }),
  "assinatura",
].join(".");

const USUARIO = {
  id: UUID,
  aud: "authenticated",
  role: "authenticated",
  email: "e2e@example.com",
  app_metadata: {},
  user_metadata: {},
};

const RPC: Record<string, unknown> = {
  check_edge_rate_limit: [{
    allowed: true,
    remaining: 100,
    reset_at: new Date(Date.now() + 60_000).toISOString(),
  }],
  check_rate_limit: { allowed: true, remaining: 100 },
  check_ip_access: "none",
  fn_check_login_allowed: { allowed: true },
  is_dev: true,
  is_supervisor_or_above: true,
  has_role: true,
  can_grant_mcp_full: true,
};

const TABELAS: Record<string, Json[]> = {
  user_roles: [{ role: "dev" }, { role: "admin" }],
  inbound_webhook_endpoints: [{
    id: UUID,
    slug: "teste",
    source_system: "teste",
    hmac_secret_ref: "WEBHOOK_HMAC_TESTE",
    allowed_events: null,
    allowed_ips: null,
  }],
};

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init);
  const { hostname, pathname, searchParams } = new URL(req.url);
  await req.body?.cancel();
  const json = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), {
      status,
      headers: { "content-type": "application/json", "content-range": "0-0/0" },
    });
  if (!hostname.endsWith(".supabase.co")) return json({ error: "sem rede no teste" }, 503);
  if (pathname.startsWith("/auth/v1/user")) return json(USUARIO);
  if (pathname.startsWith("/rest/v1/rpc/")) return json(RPC[pathname.split("/").pop()!] ?? null);
  const linhas = (TABELAS[pathname.split("/").pop()!] ?? []).filter((linha) =>
    Object.entries(linha).every(([coluna, valor]) => {
      const filtro = searchParams.get(coluna);
      return !filtro?.startsWith("eq.") || filtro === `eq.${valor}`;
    })
  );
  if (req.headers.get("accept")?.includes("pgrst.object")) {
    return linhas[0]
      ? json(linhas[0])
      : json({ code: "PGRST116", details: "The result contains 0 rows", message: "no rows" }, 406);
  }
  return json(linhas);
}) as typeof fetch;

// Os handlers registram logs de erro esperados; aqui eles só escondem a falha.
for (const nivel of ["log", "info", "warn", "error", "debug"] as const) console[nivel] = () => {};

let capturado: Handler | null = null;
(Deno as unknown as { serve: unknown }).serve = (...args: unknown[]) => {
  capturado = args.find((a) => typeof a === "function") as Handler;
  return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
};

const handlers = new Map<string, Handler>();
async function handlerDe(nome: string): Promise<Handler> {
  if (!handlers.has(nome)) {
    capturado = null;
    const modulo = await import(new URL(`../${nome}/index.ts`, import.meta.url).href);
    // Funções com `if (import.meta.main) Deno.serve(...)` exportam o handler.
    capturado ??= modulo.handler;
    assert(capturado, `${nome}: Deno.serve não foi chamado`);
    handlers.set(nome, capturado);
  }
  return handlers.get(nome)!;
}

async function hmac(texto: string): Promise<string> {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    enc.encode(SEGREDO),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(texto)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------
// Tabela de contratos
// ---------------------------------------------------------------------------

interface Contrato {
  /** Menor corpo aceito (na versão padrão, quando há versões). */
  valido: Json;
  /** Campos sem os quais o corpo é recusado. */
  obrigatorios?: string[];
  /** Campo e valor de tipo errado. */
  tipoErrado: [campo: string, valor: unknown];
  /** Campo e valor vazio recusado. */
  vazio?: [campo: string, valor: unknown];
  /** A função trata corpo vazio como `{}` (chamada sem parâmetros). */
  semCorpo?: true;
  /** Contrato versionado: a outra versão além da padrão e um corpo aceito nela. */
  versao?: { padrao: "1" | "2"; outra: "1" | "2"; valido: Json };
  headers?: (corpo: string) => Record<string, string> | Promise<Record<string, string>>;
  query?: string;
  /** Corpo que não é JSON (multipart): `enviar` manda só este `Content-Type`. */
  contentType?: string;
}

const HEX = "a".repeat(64);
const cron = () => ({ "x-cron-secret": SEGREDO });
const PRODUTO = { sku: "CAN-1", name: "Caneta", price: 1.5 };

const CONTRATOS: Record<string, Contrato> = {
  // Webhooks
  "product-webhook": {
    valido: { action: "upsert", product: PRODUTO },
    obrigatorios: ["action"],
    tipoErrado: ["product", "texto"],
    vazio: ["action", ""],
    versao: {
      padrao: "1",
      outra: "2",
      valido: {
        action: "upsert",
        product: { ...PRODUTO, external_id: "EXT-1" },
        idempotency_key: UUID,
      },
    },
    headers: async (corpo) => {
      const ts = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID();
      return {
        "x-webhook-timestamp": ts,
        "x-webhook-nonce": nonce,
        "x-webhook-signature": `sha256=${await hmac(`${ts}.${nonce}.${corpo}`)}`,
      };
    },
  },
  "webhook-inbound": {
    valido: { event: "order.created", occurred_at: "2026-12-01T10:00:00Z", data: {} },
    obrigatorios: ["event", "occurred_at", "data"],
    tipoErrado: ["data", "texto"],
    vazio: ["event", ""],
    versao: { padrao: "2", outra: "1", valido: { qualquer: "formato antigo" } },
    query: "?slug=teste",
    headers: async (corpo) => ({ "x-webhook-signature": await hmac(corpo) }),
  },
  "webhook-dispatcher": {
    valido: { event: "quote.sent", payload: {} },
    obrigatorios: ["event"],
    tipoErrado: ["test_mode", "sim"],
    vazio: ["event", ""],
    versao: { padrao: "1", outra: "2", valido: { mode: "dispatch", event: "quote.sent", payload: {} } },
    headers: () => ({ "x-dispatcher-secret": SEGREDO }),
  },
  "receive-crm-callback": {
    valido: {
      external_quote_id: UUID,
      event_type: "approved",
      occurred_at: new Date(Date.now() - 60_000).toISOString(),
    },
    obrigatorios: ["external_quote_id", "event_type", "occurred_at"],
    tipoErrado: ["payload", "texto"],
    vazio: ["external_quote_id", ""],
    versao: {
      padrao: "1",
      outra: "2",
      valido: {
        external_quote_id: UUID,
        crm_quote_id: UUID,
        event_type: "approved",
        occurred_at: new Date(Date.now() - 60_000).toISOString(),
        payload: {},
      },
    },
    headers: () => ({ "x-api-key": SEGREDO }),
  },

  // Edge Functions versionadas
  "bi-copilot": {
    valido: { question: "Qual o ticket médio?" },
    obrigatorios: ["question"],
    tipoErrado: ["history", "texto"],
    vazio: ["question", ""],
    versao: { padrao: "1", outra: "2", valido: { question: "Qual o ticket médio?", context: {} } },
  },
  "block-ip-temporarily": {
    valido: { ip: "203.0.113.7" },
    obrigatorios: ["ip"],
    tipoErrado: ["hours", "24"],
    vazio: ["ip", ""],
    versao: { padrao: "1", outra: "2", valido: { ip: "203.0.113.7", reason: "abuso", hours: 24 } },
  },
  "e2e-cleanup": {
    valido: { email: "e2e@example.com", dryRun: true },
    tipoErrado: ["dryRun", "sim"],
    vazio: ["email", ""],
    versao: {
      padrao: "1",
      outra: "2",
      valido: { email: "e2e@example.com", dryRun: true, confirm: true, idempotency_key: UUID },
    },
    headers: () => ({ "x-e2e-cleanup-token": SEGREDO }),
  },
  "force-global-logout": {
    valido: { confirm: "FORCE_LOGOUT_ALL" },
    obrigatorios: ["confirm"],
    tipoErrado: ["confirm", true],
    vazio: ["confirm", ""],
    versao: { padrao: "1", outra: "2", valido: { confirm: "FORCE_LOGOUT_ALL", idempotency_key: UUID } },
  },
  "kit-ai-builder": {
    valido: { prompt: "kit de boas-vindas" },
    obrigatorios: ["prompt"],
    tipoErrado: ["prompt", 10],
    vazio: ["prompt", ""],
    versao: { padrao: "1", outra: "2", valido: { prompt: "kit de boas-vindas", idempotency_key: UUID } },
  },
  "market-intelligence-insights": {
    valido: { days: 30 },
    tipoErrado: ["days", "30"],
    vazio: ["focus", ""],
    versao: { padrao: "1", outra: "2", valido: { days: 30 } },
  },
  "ownership-audit": {
    valido: { triggered_by: "teste" },
    tipoErrado: ["triggered_by", 1],
    versao: { padrao: "1", outra: "2", valido: { triggered_by: "teste" } },
  },
  "ownership-repair": {
    valido: { dry_run: true },
    tipoErrado: ["dry_run", "sim"],
    versao: {
      padrao: "1",
      outra: "2",
      valido: { dry_run: true, triggered_by: "teste", idempotency_key: UUID },
    },
  },
  "send-transactional-email": {
    valido: { event_type: "quote_sent", recipient_email: "cliente@example.com" },
    obrigatorios: ["event_type", "recipient_email"],
    tipoErrado: ["data", "texto"],
    vazio: ["recipient_email", ""],
    versao: {
      padrao: "1",
      outra: "2",
      valido: {
        event_type: "quote_sent",
        recipient_email: "cliente@example.com",
        data: {},
        idempotency_key: UUID,
      },
    },
  },
  "simulation-orchestrator": {
    valido: { count: 1 },
    tipoErrado: ["count", "1"],
    vazio: ["mode", ""],
    versao: {
      padrao: "1",
      outra: "2",
      valido: { targetFunctions: ["webhook-inbound"], mode: "fuzzing", idempotency_key: UUID },
    },
  },
  "step-up-verify": {
    valido: { step: "cancel", challenge_id: UUID },
    obrigatorios: ["step"],
    tipoErrado: ["otp", 123456],
    vazio: ["step", ""],
    versao: { padrao: "1", outra: "2", valido: { step: "cancel", challenge_id: UUID } },
  },
  "sync-external-db": {
    valido: { table: "products" },
    obrigatorios: ["table"],
    tipoErrado: ["direction", 1],
    vazio: ["table", ""],
    versao: {
      padrao: "1",
      outra: "2",
      valido: { table: "products", direction: "from-external", idempotency_key: UUID },
    },
    headers: cron,
  },
  "trends-insights": {
    valido: { days: 30 },
    tipoErrado: ["days", "30"],
    versao: { padrao: "1", outra: "2", valido: { days: 30 } },
  },

  // Edge Functions sem versão
  "ai-recommendations": {
    valido: { client: { name: "ACME" }, products: [] },
    obrigatorios: ["client", "products"],
    tipoErrado: ["products", "texto"],
    vazio: ["client", {}],
  },
  "analyze-logo-colors": {
    valido: { imageBase64: "data:image/png;base64,AAAA" },
    obrigatorios: ["imageBase64"],
    tipoErrado: ["imageBase64", 1],
    vazio: ["imageBase64", ""],
  },
  "anonymize-user": {
    valido: { confirm_phrase: "EXCLUIR MINHA CONTA" },
    obrigatorios: ["confirm_phrase"],
    tipoErrado: ["confirm_phrase", true],
    vazio: ["confirm_phrase", ""],
    semCorpo: true,
  },
  "app-vitals-ingest": {
    valido: { metrics: [{ name: "lcp", value: 1200 }] },
    obrigatorios: ["metrics"],
    tipoErrado: ["metrics", "texto"],
    vazio: ["metrics", []],
  },
  "bulk-random-passwords": {
    valido: { mode: "dry_run" },
    tipoErrado: ["maxUsers", "10"],
    vazio: ["mode", ""],
    semCorpo: true,
  },
  "categories-api": {
    valido: { action: "tree" },
    obrigatorios: ["action"],
    tipoErrado: ["categoryIds", "texto"],
    vazio: ["action", ""],
    semCorpo: true,
  },
  "cnpj-lookup": {
    valido: { cnpj: "11222333000181" },
    obrigatorios: ["cnpj"],
    tipoErrado: ["cnpj", 11222333000181],
    vazio: ["cnpj", ""],
  },
  "commemorative-dates": {
    valido: { action: "get_active_dates" },
    obrigatorios: ["action"],
    tipoErrado: ["params", "texto"],
    vazio: ["action", ""],
  },
  "comparison-ai-advisor": {
    valido: { products: [{ id: "1", name: "A", price: 1 }, { id: "2", name: "B", price: 2 }] },
    obrigatorios: ["products"],
    tipoErrado: ["products", "texto"],
    vazio: ["products", []],
    semCorpo: true,
  },
  "connections-hub-audit": {
    valido: { confirm: false },
    tipoErrado: ["confirm", "sim"],
    semCorpo: true,
  },
  "crm-callback-reprocess": {
    valido: { event_id: UUID },
    tipoErrado: ["event_id", 1],
    vazio: ["event_id", ""],
  },
  "crm-db-bridge": {
    valido: { operation: "select", table: "companies" },
    obrigatorios: ["operation"],
    tipoErrado: ["limit", "10"],
    vazio: ["table", ""],
  },
  "detect-new-device": {
    valido: {
      userId: UUID,
      userEmail: "e2e@example.com",
      deviceInfo: {
        fingerprint: "abc",
        userAgent: "ua",
        browserName: "Chrome",
        osName: "Linux",
        deviceType: "desktop",
      },
    },
    obrigatorios: ["userId", "userEmail", "deviceInfo"],
    tipoErrado: ["deviceInfo", "texto"],
    vazio: ["userEmail", ""],
  },
  "dp-colaboradores-bridge": {
    valido: { action: "list" },
    tipoErrado: ["email", 1],
    vazio: ["email", ""],
  },
  "dropbox-list": {
    valido: { action: "check" },
    tipoErrado: ["path", 1],
    vazio: ["action", ""],
    semCorpo: true,
  },
  "elevenlabs-tts": {
    valido: { text: "olá" },
    obrigatorios: ["text"],
    tipoErrado: ["voiceId", 1],
    vazio: ["text", ""],
  },
  "external-db-inspect": {
    valido: { mode: "tables" },
    tipoErrado: ["tableName", 1],
    vazio: ["tableName", ""],
    semCorpo: true,
  },
  "full-op-diagnostics": {
    valido: { step_up_action: "secret_rotation" },
    tipoErrado: ["mcp_key_plain", 1],
    vazio: ["step_up_action", ""],
    semCorpo: true,
  },
  "generate-ad-image": {
    valido: { productImageUrl: "https://example.com/p.png", logoUrl: "https://example.com/l.png", scenePrompt: "mesa" },
    obrigatorios: ["productImageUrl", "scenePrompt"],
    tipoErrado: ["negativePrompt", "texto"],
    vazio: ["scenePrompt", ""],
  },
  "generate-ad-prompt": {
    valido: { productName: "Caneta" },
    obrigatorios: ["productName"],
    tipoErrado: ["numberOfPrompts", "3"],
    vazio: ["productName", "   "],
  },
  "generate-mockup": {
    valido: { productImageUrl: "https://example.com/p.png", logoUrl: "https://example.com/l.png" },
    tipoErrado: ["techniqueName", 1],
  },
  "generate-product-seo": {
    valido: { product: { name: "Caneta" } },
    obrigatorios: ["product"],
    tipoErrado: ["product", "texto"],
    vazio: ["product", { name: "" }],
  },
  "intelligence-substitute-applied": {
    valido: { axis: "productId", substituteId: "1", days: 30 },
    obrigatorios: ["axis", "substituteId", "days"],
    tipoErrado: ["days", "30"],
    vazio: ["substituteId", ""],
  },
  "kit-identity-suggest": {
    valido: { name: "Kit" },
    tipoErrado: ["items", "texto"],
    semCorpo: true,
  },
  "load-test": {
    valido: { totalRequests: 1, concurrency: 1 },
    tipoErrado: ["concurrency", "1"],
    semCorpo: true,
  },
  "magazine-import-local": {
    valido: { magazines: [] },
    obrigatorios: ["magazines"],
    tipoErrado: ["magazines", "texto"],
    vazio: ["magazines", [{ localId: "" }]],
  },
  "magic-up-score": {
    valido: { imageUrl: "https://example.com/p.png" },
    obrigatorios: ["imageUrl"],
    tipoErrado: ["productName", 1],
    vazio: ["imageUrl", ""],
  },
  "materials-api": {
    valido: { action: "groups" },
    tipoErrado: ["limit", "10"],
    vazio: ["productId", ""],
    semCorpo: true,
  },
  "mcp-keys-issue": {
    valido: { name: "Chave", scopes: ["products:read"] },
    obrigatorios: ["name", "scopes"],
    tipoErrado: ["scopes", "texto"],
    vazio: ["scopes", []],
  },
  "mcp-keys-revoke": {
    valido: { key_id: UUID },
    obrigatorios: ["key_id"],
    tipoErrado: ["reason", 1],
    vazio: ["key_id", ""],
  },
  "mcp-keys-rotate": {
    valido: { source_key_id: UUID },
    obrigatorios: ["source_key_id"],
    tipoErrado: ["justification", 1],
    vazio: ["source_key_id", ""],
  },
  "mcp-keys-update": {
    valido: { key_id: UUID, name: "Chave" },
    obrigatorios: ["key_id"],
    tipoErrado: ["scopes", "texto"],
    vazio: ["name", ""],
  },
  "mockup-assistant": {
    valido: { message: "oi" },
    obrigatorios: ["message"],
    tipoErrado: ["history", "texto"],
    vazio: ["message", "   "],
  },
  "notify-quote-client-response": {
    valido: { token: HEX },
    obrigatorios: ["token"],
    tipoErrado: ["token", 1],
    vazio: ["token", ""],
    semCorpo: true,
  },
  "product-visual-search": {
    valido: { imageBase64: "data:image/png;base64,AAAA" },
    obrigatorios: ["imageBase64"],
    tipoErrado: ["searchTerms", "texto"],
    vazio: ["imageBase64", ""],
  },
  "rate-limit-check": {
    valido: { endpoint: "api" },
    tipoErrado: ["endpoint", 1],
    vazio: ["endpoint", ""],
    semCorpo: true,
  },
  "run-workflow": {
    valido: { workflow_id: UUID },
    obrigatorios: ["workflow_id"],
    tipoErrado: ["input", 1],
    vazio: ["workflow_id", ""],
  },
  "semantic-search": {
    valido: { query: "caneta azul" },
    obrigatorios: ["query"],
    tipoErrado: ["limit", "10"],
    vazio: ["query", ""],
  },
  "send-notification": {
    valido: { user_id: UUID, title: "Oi", message: "Teste" },
    obrigatorios: ["user_id"],
    tipoErrado: ["variables", "texto"],
    vazio: ["title", ""],
    headers: cron,
  },
  "verify-email": {
    valido: { token_hash: "abc", type: "email" },
    obrigatorios: ["token_hash"],
    tipoErrado: ["type", 1],
    vazio: ["token_hash", ""],
  },
  "visual-search": {
    valido: { imageBase64: "data:image/png;base64,AAAA" },
    obrigatorios: ["imageBase64"],
    tipoErrado: ["category", 1],
    vazio: ["imageBase64", ""],
  },
  "voice-agent": {
    valido: { transcript: "buscar canetas" },
    obrigatorios: ["transcript"],
    tipoErrado: ["transcript", 1],
    vazio: ["transcript", ""],
  },
  "word-magic": {
    valido: { product_id: UUID },
    obrigatorios: ["product_id"],
    tipoErrado: ["force_regenerate", "sim"],
    vazio: ["product_id", ""],
  },

  // Login, usuários e cofre
  "secrets-manager": {
    valido: { action: "status", names: ["N8N_BASE_URL"] },
    obrigatorios: ["action"],
    tipoErrado: ["names", "N8N_BASE_URL"],
    vazio: ["action", ""],
  },
  "check-login": {
    valido: { email: "e2e@example.com" },
    obrigatorios: ["email"],
    tipoErrado: ["turnstile_token", 1],
    vazio: ["email", ""],
  },
  "log-login-attempt": {
    valido: { email: "e2e@example.com", success: false },
    obrigatorios: ["email", "success"],
    tipoErrado: ["success", "sim"],
    vazio: ["email", ""],
  },
  "manage-users": {
    valido: { action: "revoke_sessions", user_id: UUID },
    obrigatorios: ["action", "user_id"],
    tipoErrado: ["user_id", 1],
    vazio: ["user_id", ""],
  },
  "verify-2fa-token": {
    valido: { action: "verify", token: "123456" },
    obrigatorios: ["action"],
    tipoErrado: ["is_admin_bypass", "sim"],
    vazio: ["action", ""],
  },
  // Cron: a autenticação vem do x-cron-secret, não do JWT do usuário.
  "site-watch": {
    valido: { action: "run" },
    obrigatorios: ["action"],
    tipoErrado: ["action", 1],
    vazio: ["action", ""],
    headers: cron,
  },
  "web-push": {
    valido: { action: "quiet", enabled: false, start: "22:00", end: "07:00" },
    obrigatorios: ["action"],
    tipoErrado: ["enabled", "sim"],
    vazio: ["action", ""],
    headers: cron,
  },
  "voice-transcribe": {
    valido: { file: new Blob([new Uint8Array(4)]) },
    tipoErrado: ["file", 1],
    semCorpo: true,
    contentType: "multipart/form-data; boundary=----promo",
  },
};

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

async function enviar(nome: string, corpo: string, versao?: string) {
  const contrato = CONTRATOS[nome];
  const handler = await handlerDe(nome);
  const res = await handler(
    new Request(`https://fake-project.supabase.co/functions/v1/${nome}${contrato.query ?? ""}`, {
      method: "POST",
      headers: {
        "content-type": contrato.contentType ?? "application/json",
        authorization: `Bearer ${JWT}`,
        "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0",
        "x-forwarded-for": "203.0.113.10",
        ...(versao ? { "accept-version": versao } : {}),
        ...(await contrato.headers?.(corpo)),
      },
      body: corpo,
    }),
  );
  const texto = await res.text();
  let json: Json = {};
  try {
    json = JSON.parse(texto);
  } catch { /* resposta de sucesso pode não ser JSON */ }
  return { status: res.status, headers: res.headers, json };
}

type Resposta = Awaited<ReturnType<typeof enviar>>;

/** Confere o envelope único e devolve os caminhos recusados. */
function conferirErro(r: Resposta, status: number, code: string): string[] {
  const contexto = JSON.stringify(r.json).slice(0, 300);
  assertEquals([r.status, r.json.code], [status, code], contexto);
  assertEquals(r.headers.get("x-error-code"), code);
  assert(typeof r.json.message === "string" && r.json.message !== "", contexto);
  assert(Array.isArray(r.json.fields), contexto);
  const campos = r.json.fields as Json[];
  for (const campo of campos) {
    assert(typeof campo.path === "string" && campo.path !== "", contexto);
    assert(typeof campo.message === "string" && campo.message !== "", contexto);
    assert(typeof campo.code === "string", contexto);
  }
  assertEquals(campos.length > 0, code === "validation_failed", contexto);
  return campos.map((c) => c.path as string);
}

function conferirRecusa(r: Resposta, campo: string) {
  const caminhos = conferirErro(r, 422, "validation_failed");
  assert(
    caminhos.some((c) => c === "$" || c === campo || c.startsWith(`${campo}.`) || c.startsWith(`${campo}[`)),
    `esperava "${campo}" em ${JSON.stringify(caminhos)}`,
  );
}

/**
 * O corpo passou pelo schema. O que vem depois (banco, IA, step-up) é do dublê e
 * pode falhar; só os erros de contrato levam `X-Error-Code`.
 */
function conferirAceito(r: Resposta) {
  assertEquals(r.headers.get("x-error-code"), null, JSON.stringify(r.json));
}

const semCampo = (corpo: Json, campo: string) =>
  Object.fromEntries(Object.entries(corpo).filter(([k]) => k !== campo));

const teste = (nome: string, fn: () => Promise<void>) =>
  Deno.test({ name: nome, fn, sanitizeOps: false, sanitizeResources: false });

for (const [nome, c] of Object.entries(CONTRATOS)) {
  if (c.contentType) continue; // corpo não-JSON tem teste próprio abaixo
  teste(`${nome}: corpo inválido sai no formato único`, async () => {
    conferirErro(await enviar(nome, "{ quebrado"), 400, "invalid_json");
    if (!c.semCorpo) conferirErro(await enviar(nome, ""), 400, "missing_body");
    conferirErro(await enviar(nome, "[]"), 422, "validation_failed");

    for (const campo of c.obrigatorios ?? []) {
      conferirRecusa(await enviar(nome, JSON.stringify(semCampo(c.valido, campo))), campo);
    }
    const [campoTipo, valorTipo] = c.tipoErrado;
    conferirRecusa(await enviar(nome, JSON.stringify({ ...c.valido, [campoTipo]: valorTipo })), campoTipo);
    if (c.vazio) {
      const [campoVazio, valorVazio] = c.vazio;
      conferirRecusa(await enviar(nome, JSON.stringify({ ...c.valido, [campoVazio]: valorVazio })), campoVazio);
    }
  });

  teste(`${nome}: corpo válido passa pelo contrato`, async () => {
    const r = await enviar(nome, JSON.stringify(c.valido));
    conferirAceito(r);
  });

  if (!c.versao) continue;
  const { padrao, outra, valido: validoOutra } = c.versao;
  teste(`${nome}: v1 e v2 convivem durante a descontinuação`, async () => {
    // Quem não pede versão continua na padrão; a v1 avisa que vai sair de linha.
    const recusado = await enviar(nome, "{ quebrado");
    assertEquals(recusado.headers.get("x-contract-version"), padrao);

    const v1 = await enviar(nome, "{ quebrado", "1");
    assertEquals(v1.headers.get("x-contract-version"), "1");
    assert(v1.headers.get("deprecation"), "v1 sem Deprecation");
    assert(!Number.isNaN(Date.parse(v1.headers.get("sunset") ?? "")), "v1 sem Sunset");
    assert(v1.headers.get("link")?.includes("MIGRATION_GUIDE.md#"), "v1 sem guia de migração");

    const v2 = await enviar(nome, "{ quebrado", "2");
    assertEquals(v2.headers.get("x-contract-version"), "2");
    assertEquals(v2.headers.get("deprecation"), null);

    const naOutra = await enviar(nome, JSON.stringify(validoOutra), outra);
    conferirAceito(naOutra);

    conferirErro(await enviar(nome, JSON.stringify(c.valido), "9"), 406, "unsupported_version");
  });
}

// ---------------------------------------------------------------------------
// Cobertura
// ---------------------------------------------------------------------------

/** Funções que leem corpo e validam com Zod, mas ainda respondem fora do formato único. */
const FORA_DO_FORMATO: Record<string, string> = {
  "freight-quote": "status 400 combinado com a tela (QUOTE_ERROR_CODES); o corpo já leva code e fields",
  "validate-access": "ip/userAgent fora do padrão são ignorados de propósito: recusar desligaria a checagem de IP na tela",
  "connection-tester": "padronização pendente: ainda responde 400",
  "expert-chat": "em alteração na PR 6029",
  "secure-upload": "padronização pendente: recebe multipart e responde 400",
  "quote-sync-promo-champions": "em alteração na PR 6032",
  "quotes-lifecycle": "em alteração nas PRs 6029 e 6032",
};

const LE_CORPO =
  /\breq\w*\.(json|text|formData|arrayBuffer|blob|clone)\(|\breq\.body\b|\bsafeJson\(|\bparse(Contract|BodyWithSchema)\(/;

Deno.test("toda função que lê corpo tem contrato testado", () => {
  const raiz = new URL("../", import.meta.url);
  const semContrato: string[] = [];
  for (const pasta of Deno.readDirSync(raiz)) {
    if (!pasta.isDirectory || pasta.name in CONTRATOS || pasta.name in FORA_DO_FORMATO) continue;
    let codigo: string;
    try {
      codigo = Deno.readTextFileSync(new URL(`${pasta.name}/index.ts`, raiz));
    } catch {
      continue; // pasta sem função (`_shared`, `tests`)
    }
    if (LE_CORPO.test(codigo)) semContrato.push(pasta.name);
  }
  assertEquals(semContrato, [], "inclua a função em CONTRATOS neste arquivo");
});

Deno.test("função fora do formato único ainda valida o corpo com Zod", () => {
  for (const nome of Object.keys(FORA_DO_FORMATO)) {
    const codigo = Deno.readTextFileSync(new URL(`../${nome}/index.ts`, import.meta.url));
    assert(/\.safeParse\(|\bparse(Contract|BodyWithSchema)\(/.test(codigo), `${nome} lê corpo sem validar`);
  }
});

teste("voice-transcribe: recusa não-multipart no envelope único, mantendo a chave da tela", async () => {
  // Sem `contentType` o teste manda JSON, que é o caso de "não é o formulário do áudio".
  const { contentType: _ignorado, ...semMultipart } = CONTRATOS["voice-transcribe"];
  CONTRATOS["voice-transcribe"] = semMultipart;
  try {
    const r = await enviar("voice-transcribe", "{}");
    conferirErro(r, 422, "validation_failed");
    assertEquals(r.json.error, "unsupported_media_type");
    // Corpo multipart que não é o formulário: mesma recusa, no mesmo envelope.
    CONTRATOS["voice-transcribe"] = {
      ...semMultipart,
      contentType: "multipart/form-data; boundary=----promo",
    };
    conferirErro(await enviar("voice-transcribe", "{ quebrado"), 400, "invalid_json");
  } finally {
    CONTRATOS["voice-transcribe"] = { ...semMultipart, contentType: "multipart/form-data; boundary=----promo" };
  }
});

teste("validate-access: recusa corpo quebrado, tolera ip/userAgent", async () => {
  CONTRATOS["validate-access"] = { valido: {}, tipoErrado: ["", null] };
  try {
    conferirErro(await enviar("validate-access", ""), 400, "missing_body");
    conferirErro(await enviar("validate-access", "{ quebrado"), 400, "invalid_json");
    conferirErro(await enviar("validate-access", "[]"), 422, "validation_failed");
    const tolerado = await enviar("validate-access", JSON.stringify({ ip: 1, userAgent: "x".repeat(600) }));
    conferirAceito(tolerado);
    assertEquals([tolerado.status, tolerado.json.allowed], [200, true]);
  } finally {
    delete CONTRATOS["validate-access"];
  }
});

teste("freight-quote: mantém 400, com code e fields no corpo", async () => {
  CONTRATOS["freight-quote"] = { valido: {}, tipoErrado: ["", null] };
  try {
    const r = await enviar("freight-quote", "{}");
    assertEquals([r.status, r.json.code], [400, "validation_failed"], JSON.stringify(r.json));
    assert((r.json.fields as Json[]).every((c) => typeof c.path === "string" && typeof c.message === "string"));
    assert((r.json.fields as Json[]).length > 0);
  } finally {
    delete CONTRATOS["freight-quote"];
  }
});
