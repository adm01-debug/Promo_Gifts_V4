// quote-sync-promo-champions: proxy fino chamado pelo frontend.
// - Valida JWT do vendedor e a posse do orçamento
// - Lê do banco o orçamento COMPLETO (cabeçalho + itens + gravações)
// - POSTa em receive-quote-webhook do Promo Champions, a porta que cria
//   cliente + orçamento + itens + venda numa transação (RPC
//   sync_quote_from_webhook). A porta antiga (receive-quote-sync) só gravava o
//   cabeçalho no espelho quotes_inbound, e sem itens o Champions recusa
//   converter o orçamento em pedido ([EMPTY_ITEMS] em fn_convert_quote_to_sale).
// - Autenticação: header x-api-key = QUOTE_SYNC_API_KEY (mesmo valor no Champions).
// - Destino: PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL (cofre/env); sem ele, usa o
//   endereço público do projeto atual do Champions (URL não é segredo).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { z } from "npm:zod@3.23.8";
import { buildPublicCorsHeaders } from "../_shared/cors.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { resolveCredential } from "../_shared/credentials.ts";

const cors = buildPublicCorsHeaders({ allowMethods: "POST, OPTIONS" });
const baseLog = createStructuredLogger({ fn: "quote-sync-promo-champions", requestId: crypto.randomUUID() });

// Projeto atual do Promo Champions: usyxfpqlsspldubptrdl
// (Promo_Champions_V2.1/supabase/config.toml:1). O antigo rapjswienfhkobhlamxb
// não resolve mais no DNS.
export const CHAMPIONS_QUOTE_WEBHOOK_URL_FALLBACK =
  "https://usyxfpqlsspldubptrdl.supabase.co/functions/v1/receive-quote-webhook";
const CHAMPIONS_ACTION = "create_or_update_quote";
const CHAMPIONS_OWNED_STATUSES = new Set(["approved", "rejected", "converted"]);

const Body = z.object({
  quote_id: z.string().uuid(),
  quote_number: z.string().optional().nullable(),
  status: z.string().optional().nullable(),
  client_id: z.string().optional().nullable(),
  client_name: z.string().optional().nullable(),
  total: z.number().optional().nullable(),
  updated_at: z.string().optional().nullable(),
  seller_email: z.string().optional().nullable(),
});

// handler é uma function declaration (hoisted) — Deno.serve pode referenciá-la antes da definição.
// resolveCredential() fica DENTRO do handler (por-request), nunca em module scope.
Deno.serve(handler);
export { normalizeTs };

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return json({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const sb = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const token = authHeader.replace(/^Bearer\s+/i, "");
  const { data: claims, error: claimsErr } = await sb.auth.getClaims(token);
  if (claimsErr || !claims?.claims?.sub) {
    return json({ error: "Unauthorized" }, 401);
  }

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return json({ error: "invalid_body", details: parsed.error.flatten() }, 400);
  }
  const q = parsed.data;

  const { value: apiKey } = await resolveCredential("QUOTE_SYNC_API_KEY");
  if (!apiKey) {
    return json(
      {
        error: "service_misconfigured",
        hint: "QUOTE_SYNC_API_KEY ausente — configure no cofre do projeto (mesmo valor do Promo Champions).",
      },
      503,
    );
  }
  const { value: configuredUrl } = await resolveCredential("PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL");
  const championsUrl = configuredUrl?.trim() || CHAMPIONS_QUOTE_WEBHOOK_URL_FALLBACK;

  // Ownership check: buscar o quote com service_role e validar seller_id.
  // JWT já foi validado acima (claims.claims.sub = auth.uid do vendedor).
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    return json(
      { error: "service_misconfigured", hint: "SUPABASE_SERVICE_ROLE_KEY ausente." },
      503,
    );
  }
  const supabaseAdmin = createClient(supabaseUrl, serviceKey);
  const sellerId = claims.claims.sub;
  const sellerEmail = typeof claims.claims.email === "string" && claims.claims.email.trim()
    ? claims.claims.email.trim().toLowerCase()
    : null;

  const { data: quote, error: quoteErr } = await supabaseAdmin
    .from("quotes")
    .select(
      "id, quote_number, status, seller_id, client_id, contact_id, client_name, client_email, client_phone, client_cnpj, client_company, subtotal, discount_percent, discount_amount, shipping_type, shipping_cost, notes, valid_until, created_at, total, updated_at, sent_at",
    )
    .eq("id", q.quote_id)
    .maybeSingle();

  if (quoteErr) {
    console.error("quote_fetch_failed", { quote_id: q.quote_id, error: quoteErr.message });
    return json({ error: "quote_fetch_failed", details: quoteErr.message }, 500);
  }
  if (!quote) {
    return json({ error: "quote_not_found", hint: "Orçamento não existe" }, 404);
  }
  if (quote.seller_id !== sellerId) {
    return json({ error: "forbidden", hint: "Este orçamento não pertence a você" }, 403);
  }
  // Aprovado/recusado/pedido é status oficial do Champions (volta pelo
  // receive-crm-callback; lista em src/lib/quotes/champions-ownership.ts).
  // Reenviar mandaria status "sent" e o Champions (sync_quote_from_webhook)
  // regravaria o orçamento já decidido como enviado.
  if (CHAMPIONS_OWNED_STATUSES.has(String(quote.status))) {
    return json(
      {
        ok: false,
        error: "status_oficial_no_champions",
        hint: "Este orçamento já foi decidido no Promo Champions; para mudar, crie uma nova versão.",
      },
      409,
    );
  }

  // Itens + gravações: sem eles o Champions não converte o orçamento em pedido.
  const { data: itemRows, error: itemsErr } = await supabaseAdmin
    .from("quote_items")
    .select(
      "id, product_id, product_variant_id, product_name, product_description, product_sku, product_image_url, quantity, unit_price, subtotal, color_name, color_hex, size_code, gender, notes, kit_group_id, kit_name, selected_packaging_id, selected_packaging_name, artwork_urls, mockup_urls, sort_order, engraving_source, sourced_item_id, product:products!quote_items_product_id_fkey(ncm_code, supply_mode), quote_item_personalizations(technique_id, technique_name, location_code, location_name, colors_count, positions_count, personalized_quantity, width_cm, height_cm, area_cm2, notes, supplier_engraved)",
    )
    .eq("quote_id", q.quote_id)
    .order("sort_order", { ascending: true });
  if (itemsErr) {
    console.error("quote_items_fetch_failed", { quote_id: q.quote_id, error: itemsErr.message });
    return json({ ok: false, error: "quote_items_fetch_failed", details: itemsErr.message }, 500);
  }

  // Local da gravação (print_area_techniques.id): Compras e Arte precisam dele para não redigitar.
  const itens = (itemRows ?? []) as unknown as QuoteItemRow[];
  const produtosGravados = [...new Set(
    itens.filter((i) => i.product_id && i.quote_item_personalizations?.length).map((i) => i.product_id),
  )];
  let areas: PrintAreaRow[] = [];
  if (produtosGravados.length > 0) {
    const { data: areaRows, error: areasErr } = await supabaseAdmin
      .from("print_area_techniques")
      .select("id, product_id, location_code, tabela:tabela_preco_gravacao_oficial(codigo_tabela)")
      .in("product_id", produtosGravados)
      .eq("is_active", true);
    // Sem o id o orçamento segue com técnica, local e medidas: não vale perder o envio.
    if (areasErr) console.error("print_areas_fetch_failed", { quote_id: q.quote_id, error: areasErr.message });
    areas = (areaRows ?? []) as unknown as PrintAreaRow[];
  }

  // Item fora do catálogo: o banco diz se Compras já confirmou o custo.
  await Promise.all(itens.filter((i) => i.sourced_item_id).map(async (i) => {
    const { data, error } = await supabaseAdmin.rpc("fn_item_fora_confirmacao", { p_quote_item_id: i.id });
    // Sem resposta, nunca "confirmado": o Champions seguraria um pedido a mais, e não formaria um sem custo.
    if (error) console.error("item_confirmacao_failed", { quote_id: q.quote_id, item_id: i.id, error: error.message });
    i.confirmacao = error || typeof data !== "string" ? "falta_confirmar" : data;
  }));

  const built = buildChampionsQuote(quote as QuoteRowForChampions, itens, areas);
  if (!built.ok) {
    // Recusa ANTES de marcar 'sent' e de gastar a cota do rate limit: o
    // Champions rejeitaria (contrato quoteSync) e o vendedor precisa corrigir.
    console.error("quote_incomplete", { quote_id: q.quote_id, missing: built.missing });
    return json(
      {
        ok: false,
        error: "quote_incomplete",
        missing: built.missing,
        hint: built.missing.some((m) => m.endsWith(".gravacao_do_fornecedor"))
          ? "Informe a técnica e o local da gravação que o fornecedor vai fazer."
          : "O Promo Champions exige ao menos 1 item, nome do cliente e e-mail ou telefone do cliente.",
      },
      422,
    );
  }

  // ─── Rate limiting: 10 syncs/h por (seller × quote) ─────────────────────
  const rlIdentifier = `${sellerId}:${q.quote_id}`;
  const rlEndpoint = "quote-sync-promo-champions";
  const rlWindowMs = 60 * 60 * 1000;
  const rlMaxCalls = 10;

  const { data: rlRow } = await supabaseAdmin
    .from("request_rate_limits")
    .select("id, request_count, window_start, blocked_until")
    .eq("identifier", rlIdentifier)
    .eq("endpoint", rlEndpoint)
    .maybeSingle();

  const nowMs = Date.now();

  if (rlRow?.blocked_until && new Date(rlRow.blocked_until).getTime() > nowMs) {
    return json({
      error: "rate_limit_exceeded",
      hint: "Máximo de 10 sincronizações por orçamento por hora.",
      retry_after: rlRow.blocked_until,
    }, 429);
  }

  const windowExpired = !rlRow ||
    (nowMs - new Date(rlRow.window_start).getTime()) > rlWindowMs;

  if (windowExpired) {
    await supabaseAdmin.from("request_rate_limits").upsert({
      identifier: rlIdentifier,
      endpoint: rlEndpoint,
      request_count: 1,
      window_start: new Date().toISOString(),
      blocked_until: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "identifier,endpoint" });
  } else {
    const newCount = (rlRow?.request_count ?? 0) + 1;
    // Semântica: "10 req/h" ⇒ calls 1..10 passam, a 11ª (newCount=11) bloqueia.
    const exceeded = newCount > rlMaxCalls;
    const blockedUntil = exceeded
      ? new Date(new Date(rlRow!.window_start).getTime() + rlWindowMs).toISOString()
      : null;
    await supabaseAdmin.from("request_rate_limits").update({
      request_count: newCount,
      blocked_until: blockedUntil,
      updated_at: new Date().toISOString(),
    }).eq("identifier", rlIdentifier).eq("endpoint", rlEndpoint);

    if (exceeded) {
      return json({
        error: "rate_limit_exceeded",
        hint: "Máximo de 10 sincronizações por orçamento por hora.",
        retry_after: blockedUntil,
      }, 429);
    }
  }
  // ─────────────────────────────────────────────────────────────────────────



  // Idempotência: o Champions deduplica por
  // `gift_store:<action>:<quote.id>:<timestamp>` (receive-quote-webhook) e, além
  // disso, faz upsert por external_quote_id (sync_quote_from_webhook). Por isso o
  // `timestamp` enviado é o updated_at do orçamento (não o relógio): reenviar o
  // mesmo orçamento sem mudança é ignorado lá, e reenviar depois de editar
  // atualiza o mesmo orçamento — nunca duplica.
  //
  // ⚠️ `updated_at` vem do Postgres como `timestamptz` e pode ser serializado em
  // variantes equivalentes ("Z", "+00:00", com/sem microsegundos). Normalizamos
  // para o ISO canônico para a mesma versão gerar sempre a mesma chave.
  const updatedAtSource = normalizeTs(quote.updated_at ?? q.updated_at);
  const timestamp = updatedAtSource ?? q.quote_id;
  const correlationKey = `gift_store:${CHAMPIONS_ACTION}:${q.quote_id}:${timestamp}`;

  // Fonte da verdade: dados do DB (não do frontend).
  const bodyObj = {
    action: CHAMPIONS_ACTION,
    source: "gifts-store",
    timestamp,
    quote: {
      ...built.quote,
      // E-mail do vendedor vem do JWT (não do corpo enviado pelo front): o
      // Champions usa esse e-mail para achar o vendedor do CRM dono do orçamento.
      seller_email: sellerEmail ?? undefined,
    },
  };
  const bodyStr = JSON.stringify(bodyObj);

  const startedAt = Date.now();
  let resp: Response;
  try {
    resp = await fetch(championsUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "x-correlation-key": correlationKey,
      },
      body: bodyStr,
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    const duration_ms = Date.now() - startedAt;
    console.error("champions_fetch_failed", {
      message: (err as Error).message,
      quote_id: q.quote_id,
      correlation_key: correlationKey,
      duration_ms,
    });
    return json(
      { ok: false, error: "champions_unreachable", details: (err as Error).message },
      502,
    );
  }

  const duration_ms = Date.now() - startedAt;
  const text = await resp.text();

  if (!resp.ok) {
    console.error("champions_non_2xx", {
      status: resp.status,
      quote_id: q.quote_id,
      correlation_key: correlationKey,
      duration_ms,
      details: text.slice(0, 500),
    });
    return json(
      {
        ok: false,
        error: "champions_failed",
        champions_status: resp.status,
        correlation_key: correlationKey,
        details: text.slice(0, 2000),
      },
      resp.status,
    );
  }

  console.log("champions_ok", {
    status: resp.status,
    quote_id: q.quote_id,
    correlation_key: correlationKey,
    duration_ms,
  });

  // Só depois que o Champions aceitou: marcar 'sent' antes do POST deixava o
  // orçamento "enviado" no Gifts mesmo quando o Champions recusava (401/422/500)
  // ou estava fora do ar — o vendedor via enviado e o CRM nunca recebia.
  // Atualiza status para 'sent' (uma vez) — falha aqui não desfaz o envio.
  if (quote.status !== "sent") {
    const nowIso = new Date().toISOString();
    const { error: updateErr } = await supabaseAdmin
      .from("quotes")
      .update({ status: "sent", sent_at: nowIso, last_sent_at: nowIso })
      .eq("id", q.quote_id)
      .eq("seller_id", sellerId);
    if (updateErr) {
      console.error("status_update_failed", {
        quote_id: q.quote_id,
        error: updateErr.message,
      });
    }
  } else {
    // Re-envio: apenas atualiza last_sent_at.
    const { error: reErr } = await supabaseAdmin
      .from("quotes")
      .update({ last_sent_at: new Date().toISOString() })
      .eq("id", q.quote_id)
      .eq("seller_id", sellerId);
    if (reErr) {
      console.error("last_sent_at_update_failed", {
        quote_id: q.quote_id,
        error: reErr.message,
      });
    }
  }

  return json(
    {
      ok: true,
      correlation_key: correlationKey,
      champions_status: resp.status,
      champions_response: safeJson(text),
    },
    200,
  );
}

/**
 * Normaliza um timestamp arbitrário (ISO com/sem "Z", com/sem microssegundos,
 * offset ±HH:MM etc.) para o ISO canônico UTC produzido por `Date#toISOString()`:
 *   "YYYY-MM-DDTHH:mm:ss.sssZ"
 *
 * Usado na `correlation_key` para garantir que a MESMA quote/updated_at gere
 * SEMPRE a mesma chave, independentemente de como o Postgres/driver formatar.
 *
 * Fallback: se `ts` for null/undefined → null; se for inparseável → devolve
 * a string original (não bloqueia o fluxo; apenas perde o efeito de dedup).
 */
function normalizeTs(ts: string | null | undefined): string | null {
  if (ts === null || ts === undefined || ts === "") return null;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toISOString();
}

// ─── Montagem do orçamento no contrato do Champions ─────────────────────────
// Contrato: WebhookContracts.quoteSync em
// Promo_Champions_V2.1/supabase/functions/_shared/webhook-validator.ts. Campos
// opcionais lá NÃO aceitam null (só os marcados .nullable()), por isso `omitNil`.

export interface QuoteRowForChampions {
  id: string;
  quote_number: string | null;
  client_id: string | null;
  /** Contato do CRM (Singu) escolhido no orçamento; ausente em orçamento antigo. */
  contact_id?: string | null;
  client_name: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_cnpj: string | null;
  client_company: string | null;
  seller_id: string | null;
  subtotal: number | string | null;
  discount_percent: number | string | null;
  discount_amount: number | string | null;
  shipping_type: string | null;
  shipping_cost: number | string | null;
  notes: string | null;
  valid_until: string | null;
  created_at: string | null;
  total: number | string | null;
}

interface PersonalizationRow {
  technique_id: string | null;
  technique_name: string | null;
  location_code?: string | null;
  location_name: string | null;
  colors_count: number | null;
  positions_count: number | null;
  personalized_quantity: number | null;
  width_cm?: number | string | null;
  height_cm?: number | string | null;
  area_cm2?: number | string | null;
  /** "<local> — <CÓDIGO DA TABELA> | <L>×<A>cm" (QuoteProductCustomization.tsx) */
  notes?: string | null;
  /** O fornecedor já entrega com esta gravação. */
  supplier_engraved?: boolean | null;
}

export interface PrintAreaRow {
  id: string;
  product_id: string | null;
  location_code: string | null;
  tabela?: { codigo_tabela: string | null } | null;
}

export interface QuoteItemRow {
  id: string;
  product_id: string | null;
  product_name: string | null;
  product_sku: string | null;
  quantity: number | string | null;
  unit_price: number | string | null;
  subtotal: number | string | null;
  color_name: string | null;
  product_variant_id?: string | null;
  product_description?: string | null;
  product_image_url?: string | null;
  color_hex?: string | null;
  size_code?: string | null;
  gender?: string | null;
  notes?: string | null;
  kit_group_id?: string | null;
  kit_name?: string | null;
  selected_packaging_id?: string | null;
  selected_packaging_name?: string | null;
  artwork_urls?: unknown;
  mockup_urls?: unknown;
  product?: { ncm_code: string | null; supply_mode: string | null } | null;
  /** "fornecedor": o preço do item já inclui a gravação dele. */
  engraving_source?: string | null;
  /** Item fora do catálogo. */
  sourced_item_id?: string | null;
  /** fn_item_fora_confirmacao: confirmado, falta_custo, falta_confirmar ou custo_subiu. */
  confirmacao?: string | null;
  quote_item_personalizations?: PersonalizationRow[] | null;
}

/** Contrato "item sem valor" com o Champions: o texto vai à tela e nunca traz custo. */
const A_CONFIRMAR: Record<string, { codigo: string; texto: string }> = {
  falta_custo: { codigo: "sem_valor", texto: "Valor em confirmação com Compras." },
  falta_confirmar: { codigo: "falta_confirmar", texto: "Compras ainda vai confirmar este item." },
  custo_subiu: { codigo: "custo_subiu", texto: "O preço mudou: o vendedor precisa enviar uma nova versão ao cliente." },
};

/** O pedido só nasce com todos os itens "confirmado"; pode haver preço e ainda faltar Compras. */
function situacaoDoValor(it: QuoteItemRow): Record<string, string> {
  if (!it.sourced_item_id) return (num(it.unit_price) ?? 0) > 0 ? { valor_situacao: "confirmado" } : {};
  if (it.confirmacao === "confirmado") return { valor_situacao: "confirmado" };
  const m = A_CONFIRMAR[it.confirmacao ?? ""] ?? A_CONFIRMAR.falta_confirmar;
  return { valor_situacao: "a_confirmar", a_confirmar_motivo: m.codigo, a_confirmar_texto: m.texto };
}

export type BuildResult =
  | { ok: true; quote: Record<string, unknown> }
  | { ok: false; missing: string[] };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function text(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}

function omitNil<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

function textos(v: unknown): string[] | null {
  const lista = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
  return lista.length > 0 ? lista : null;
}

/** Área cadastrada do produto com o mesmo local e a tabela citada na gravação. */
function acharArea(areas: PrintAreaRow[], productId: string | null, p: PersonalizationRow): PrintAreaRow | null {
  const notas = text(p.notes);
  if (!productId || !notas) return null;
  return areas
    .filter((a) => {
      const codigo = a.tabela?.codigo_tabela;
      return a.product_id === productId && !!codigo && notas.includes(codigo) &&
        (a.location_code ?? null) === (p.location_code ?? null);
    })
    // código mais longo primeiro: "FIBER-PL-01" não pode casar com "FIBER-PL-0"
    .sort((a, b) => b.tabela!.codigo_tabela!.length - a.tabela!.codigo_tabela!.length)[0] ?? null;
}

/**
 * Monta `quote` no contrato `create_or_update_quote` do Champions.
 *
 * Rateio de valores: no Gifts o item guarda o preço REAL (sem a margem de
 * negociação) e o total do orçamento = subtotal × (1 + margem) − desconto + frete
 * FOB (quoteHelpers.calculateQuoteTotals). O Champions só converte o orçamento em
 * pedido se a soma dos itens bater com o total (tolerância R$ 0,02,
 * [TOTAL_MISMATCH] em fn_convert_quote_to_sale). Por isso:
 *  - o frete cobrado no orçamento (shipping_type = 'fob_pre') vira um item "Frete";
 *  - os itens recebem o valor que o cliente efetivamente paga: o total sem frete
 *    é rateado proporcionalmente ao subtotal de cada item, e a sobra de
 *    arredondamento vai para o maior item. A soma fecha no centavo;
 *  - a margem de negociação nunca sai em separado (BUG-043): só o efeito dela no
 *    preço, como já aparece para o cliente. Pelo mesmo motivo o custo real da
 *    gravação não é enviado — só a técnica, o local, as medidas e as quantidades.
 *
 * Os nomes `gifts_variante_id`, `tamanho`, `ncm`, `fornecimento` e `gifts_area_id` são os do
 * contrato pedido.formalizado v2: o Champions guarda o item inteiro em quotes.items e o repassa.
 */
export function buildChampionsQuote(
  quote: QuoteRowForChampions,
  items: QuoteItemRow[],
  areas: PrintAreaRow[] = [],
): BuildResult {
  const missing: string[] = [];
  const clientName = text(quote.client_name) ?? text(quote.client_company);
  const emailRaw = text(quote.client_email);
  const email = emailRaw && EMAIL_RE.test(emailRaw) ? emailRaw : null;
  const phone = text(quote.client_phone);
  if (!clientName) missing.push("client_name");
  if (!email && !phone) missing.push("client_email_ou_client_phone");
  if (items.length === 0) missing.push("items");

  const gross = items.map((it) => {
    const qty = num(it.quantity) ?? 0;
    const unit = num(it.unit_price) ?? 0;
    return { it, qty, value: round2(num(it.subtotal) ?? qty * unit) };
  });
  gross.forEach((g, i) => {
    if (!text(g.it.product_name)) missing.push(`items[${i}].product_name`);
    if (!(g.qty > 0)) missing.push(`items[${i}].quantity`);
    if (g.value < 0) missing.push(`items[${i}].subtotal`);
    // Sem técnica e local, Compras pediria a peça lisa ou com a gravação errada.
    const doFornecedor = (g.it.quote_item_personalizations ?? []).filter((p) => p.supplier_engraved === true);
    if (
      (g.it.engraving_source === "fornecedor" && doFornecedor.length === 0) ||
      doFornecedor.some((p) => !text(p.technique_name) || !text(p.location_name))
    ) {
      missing.push(`items[${i}].gravacao_do_fornecedor`);
    }
  });
  if (missing.length > 0) return { ok: false, missing };

  const sumGross = round2(gross.reduce((s, g) => s + g.value, 0));
  const freteCobrado = quote.shipping_type === "fob_pre"
    ? round2(Math.max(0, num(quote.shipping_cost) ?? 0))
    : 0;
  const totalInformado = num(quote.total);
  const total = totalInformado !== null && totalInformado >= 0
    ? round2(totalInformado)
    : round2(sumGross + freteCobrado);
  const frete = freteCobrado <= total ? freteCobrado : 0;
  const alvoItens = round2(total - frete);

  const net = sumGross > 0
    ? gross.map((g) => round2((g.value * alvoItens) / sumGross))
    : gross.map((g) => g.value);
  if (sumGross > 0) {
    const sobra = round2(alvoItens - net.reduce((s, v) => s + v, 0));
    if (sobra !== 0) {
      let maior = 0;
      net.forEach((v, i) => { if (v > net[maior]) maior = i; });
      net[maior] = round2(net[maior] + sobra);
    }
  }

  const championsItems: Record<string, unknown>[] = gross.map((g, i) => {
    const it = g.it;
    const gravacoes = it.quote_item_personalizations ?? [];
    const gravadasPeloFornecedor = gravacoes.filter((p) => p.supplier_engraved === true).length;
    const personalizations = gravacoes.map((p) => {
      const area = acharArea(areas, text(it.product_id), p);
      return omitNil({
        gifts_tecnica_id: p.technique_id,
        technique_id: p.technique_id,
        technique_name: p.technique_name,
        gifts_area_id: area?.id,
        codigo_tabela: area?.tabela?.codigo_tabela,
        location_code: text(p.location_code),
        location_name: p.location_name,
        colors_count: p.colors_count,
        positions_count: p.positions_count,
        personalized_quantity: p.personalized_quantity,
        width_cm: num(p.width_cm),
        height_cm: num(p.height_cm),
        area_cm2: num(p.area_cm2),
        gravacao_externa: p.supplier_engraved === true,
      });
    });
    const supply = text(it.product?.supply_mode);
    return omitNil({
      product_id: text(it.product_id),
      gifts_produto_id: text(it.product_id),
      gifts_item_id: it.id,
      product_name: text(it.product_name),
      product_sku: text(it.product_sku),
      quantity: g.qty,
      unit_price: round4(net[i] / g.qty),
      subtotal: net[i],
      ...situacaoDoValor(it),
      color_name: text(it.color_name),
      gifts_variante_id: text(it.product_variant_id),
      product_description: text(it.product_description),
      product_image_url: text(it.product_image_url),
      color_hex: text(it.color_hex),
      tamanho: text(it.size_code),
      genero: text(it.gender),
      ncm: text(it.product?.ncm_code),
      fornecimento: supply ? (supply === "pronta_entrega_liso" ? "liso" : "fabricado") : null,
      supply_mode: supply,
      item_notes: text(it.notes),
      kit_group_id: text(it.kit_group_id),
      kit_name: text(it.kit_name),
      gifts_embalagem_id: text(it.selected_packaging_id),
      embalagem: text(it.selected_packaging_name),
      artwork_urls: textos(it.artwork_urls),
      mockup_urls: textos(it.mockup_urls),
      // Quem grava, no nome do kit de eventos (pedido.formalizado@2): true = fornecedor; false com gravação = nós;
      // false sem gravação = nenhuma. Parte de cada um: ausente aqui, e vale o de cada gravação.
      gravacao_externa: gravadasPeloFornecedor === 0
        ? false
        : gravadasPeloFornecedor === gravacoes.length ? true : null,
      personalizations,
    });
  });
  if (frete > 0) {
    championsItems.push({
      product_name: "Frete",
      quantity: 1,
      unit_price: frete,
      subtotal: frete,
      gifts_tipo: "frete",
      valor_situacao: "confirmado",
      gravacao_externa: false,
      personalizations: [],
    });
  }

  const discountPercent = num(quote.discount_percent);
  const discountAmount = num(quote.discount_amount);
  const subtotal = num(quote.subtotal);
  const clientId = quote.client_id ? String(quote.client_id) : null;

  return {
    ok: true,
    quote: {
      id: quote.id,
      quote_number: text(quote.quote_number) ?? quote.id,
      // O vendedor clicou "enviar": no Champions vira orçamento enviado (etapa proposta).
      status: "sent",
      total,
      ...omitNil({
        subtotal: subtotal !== null && subtotal >= 0 ? round2(subtotal) : null,
        discount_percent: discountPercent !== null && discountPercent >= 0 && discountPercent <= 100
          ? discountPercent
          : null,
        discount_amount: discountAmount !== null && discountAmount >= 0 ? round2(discountAmount) : null,
        created_at: quote.created_at,
      }),
      // client_id do Gifts = empresa do CRM (Singu) escolhida no ClientPicker.
      client_id: clientId,
      singu_empresa_id: clientId,
      // contact_id do Gifts = contato do CRM (Singu) escolhido no seletor de contato. O Champions
      // precisa dele para publicar pedido.formalizado (o contrato exige empresa e contato).
      ...omitNil({ singu_contato_id: quote.contact_id ? String(quote.contact_id) : null }),
      client_name: clientName,
      client_email: email,
      client_phone: phone,
      client_cnpj: text(quote.client_cnpj),
      client_company: text(quote.client_company),
      seller_id: quote.seller_id,
      notes: text(quote.notes),
      valid_until: quote.valid_until,
      frete: frete > 0 ? frete : undefined,
      items: championsItems,
    },
  };
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function safeJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return text; }
}
