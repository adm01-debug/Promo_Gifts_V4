import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import type { Database } from '../../../src/integrations/supabase/types.ts';
import { crypto } from 'https://deno.land/std@0.224.0/crypto/mod.ts';
import { encodeHex } from 'https://deno.land/std@0.224.0/encoding/hex.ts';
import { buildPublicCorsHeaders } from '../_shared/cors.ts';
import { parseContract } from '../_shared/contracts/index.ts';
import { getCredential } from '../_shared/credentials.ts';
import {
  ProductWebhookSchemas,
  type ProductWebhookV1Payload,
  type ProductWebhookV2Payload,
} from '../_shared/contracts/schemas/product-webhook.ts';
import {
  collectCategoryNames,
  resolveCategoryId,
} from '../_shared/resolve-category.ts';
import {
  buildSupplierMaps,
  dedupeBySku,
  errorText,
  featuredColumns,
  groupByColumns,
  resolveSupplierId,
  type SupplierMaps,
} from '../_shared/product-webhook-rules.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const configuredBatchSize = Number(Deno.env.get('PRODUCT_WEBHOOK_BATCH_SIZE') ?? '200');
const MAX_BATCH_SIZE = 500;
const MIN_BATCH_SIZE = 100;
const rawBatchSize = Number.isFinite(configuredBatchSize) ? Math.trunc(configuredBatchSize) : 200;
const BATCH_SIZE = Math.min(Math.max(rawBatchSize, MIN_BATCH_SIZE), MAX_BATCH_SIZE);
if (rawBatchSize !== BATCH_SIZE) {
  console.warn(`[product-webhook] PRODUCT_WEBHOOK_BATCH_SIZE=${rawBatchSize} clamped to ${BATCH_SIZE}`);
}
const DEFAULT_WEBHOOK_TOLERANCE_SEC = 300;
const MAX_WEBHOOK_TOLERANCE_SEC = 3600;
const MAX_NONCE_LENGTH = 256;

// UUID v4 regex — validates supplier_id/category_id before writing to UUID columns
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUUID(val: unknown): val is string {
  return typeof val === 'string' && UUID_RE.test(val);
}

const allowedOrigins = new Set(
  (Deno.env.get('PRODUCT_WEBHOOK_ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const CORS_ALLOW_HEADERS = [
  'accept-version',
  'content-type',
  'x-webhook-signature',
  'x-webhook-timestamp',
  'x-webhook-nonce',
];

const PRODUCT_WEBHOOK_CORS_HEADERS = buildPublicCorsHeaders({
  extraAllowHeaders: CORS_ALLOW_HEADERS,
  allowMethods: 'POST, OPTIONS',
});

const UNAUTHORIZED_BODY = JSON.stringify({
  code: 'unauthorized',
  message: 'Unauthorized',
  fields: [],
});

type ProductPayload =
  | NonNullable<ProductWebhookV1Payload['product']>
  | NonNullable<ProductWebhookV2Payload['product']>;

// NormalizedProduct fields must map 1-to-1 to `products` table columns.
// BREAKING HISTORY: original type used `price`, `stock`, `featured`, `new_arrival`,
// `on_sale`, `synced_at` — none of which exist as column names in the DB.
// All upserts were silently failing with column-not-found errors. Fixed 2026-06-18.
type NormalizedProduct = {
  // external_id NÃO é coluna de `products` no schema canônico (baseline
  // 2026-10-15) — nunca chegou a existir em produção e foi removida dos
  // tipos gerados. Enviar a key no upsert quebrava TODA a linha com
  // PGRST204. A identidade de dedupe real é `sku` (products_sku_key).
  sku: string;
  name: string;
  description: string | null;
  sale_price: number;          // DB column: sale_price (was: price)
  min_quantity: number;
  category_id: string | null;  // UUID or null; numeric IDs from webhook are rejected
  supplier_id: string | null;  // UUID or null; validated before insertion
  brand: string | null;        // DB column: brand (was: supplier_name)
  stock_quantity: number;      // DB column: stock_quantity (was: stock)
  is_stockout: boolean;        // DB column: is_stockout (was: stock_status string)
  sync_status: string;         // DB column: sync_status, always 'synced' on webhook write
  is_kit: boolean;
  is_featured?: boolean;       // ausente = preserva o que está no banco
  is_featured_expires_at?: string | null; // obrigatória quando is_featured = true (CHECK)
  is_new: boolean;             // DB column: is_new (was: new_arrival)
  is_on_sale: boolean;         // DB column: is_on_sale (was: on_sale)
  images: string[];
  videos: unknown[];           // DB column: videos jsonb[] (was: video_url string)
  colors: unknown[];
  materials: string[];
  tags: Record<string, unknown>;
  variations: unknown[];
  schema_json: Record<string, unknown>; // DB column: schema_json (metadata + kit_items merged here)
  last_sync_at: string;        // DB column: last_sync_at (was: synced_at)
};

type UpsertOutcome = {
  created: number;
  updated: number;
  failed: number;
  processed: number;
  /** Motivo real, só para o log interno. */
  errors: string[];
  /** O que volta a quem chamou: sem mensagem de banco. */
  client_errors: string[];
  warnings: string[];
  db_roundtrips: number;
  duration_ms: number;
  chunk_metrics: Array<{
    chunk: number;
    received: number;
    processed: number;
    duration_ms: number;
    db_roundtrips: number;
    created: number;
    updated: number;
    failed: number;
  }>;
};

function getRequestCorsHeaders(req: Request): Record<string, string> {
  const requestOrigin = req.headers.get('origin') ?? '';
  const isAllowedOrigin = requestOrigin && allowedOrigins.has(requestOrigin);

  if (requestOrigin && !isAllowedOrigin) {
    return {
      ...PRODUCT_WEBHOOK_CORS_HEADERS,
      'Access-Control-Allow-Origin': 'null',
      Vary: 'Origin',
    };
  }

  return {
    ...PRODUCT_WEBHOOK_CORS_HEADERS,
    'Access-Control-Allow-Origin': requestOrigin || 'https://www.promogifts.com.br',
    Vary: 'Origin',
  };
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return encodeHex(new Uint8Array(sig));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function isReplayNonce(
  // deno-lint-ignore no-explicit-any
  supabase: SupabaseClient<Database>,
  nonce: string,
  timestamp: number,
  toleranceSec: number,
): Promise<boolean> {
  const expiresAt = new Date((timestamp + toleranceSec) * 1000).toISOString();

  const { error } = await supabase.from('webhook_request_nonces' as never).insert({
    source: 'product-webhook',
    nonce,
    request_timestamp: new Date(timestamp * 1000).toISOString(),
    expires_at: expiresAt,
  } as never);

  if (!error) return false;
  if (error.code === '23505') return true;
  throw error;
}

function logAuthFailure(reason: string, req: Request, details: Record<string, unknown> = {}) {
  const sourceIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const origin = req.headers.get('origin') || 'none';
  const ua = req.headers.get('user-agent') || 'unknown';
  console.error(
    JSON.stringify({
      event: 'product_webhook_auth_failed',
      reason,
      origin,
      sourceIp,
      ua,
      timestamp: new Date().toISOString(),
      ...details,
    }),
  );
}

Deno.serve(async (req) => {
  const corsHeaders = getRequestCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient<Database>(supabaseUrl, supabaseServiceKey);

  try {
    const rawBody = await req.text();

    // fix: ssot-bypass + module-scope-credential-read — read from credential vault per-request
    const webhookSecret = await getCredential('N8N_PRODUCT_WEBHOOK_SECRET');
    const configuredWebhookToleranceSec = Number(
      await getCredential('N8N_PRODUCT_WEBHOOK_TOLERANCE_SEC') ?? DEFAULT_WEBHOOK_TOLERANCE_SEC,
    );
    const webhookTimestampToleranceSec =
      Number.isFinite(configuredWebhookToleranceSec) && configuredWebhookToleranceSec > 0
        ? Math.min(Math.floor(configuredWebhookToleranceSec), MAX_WEBHOOK_TOLERANCE_SEC)
        : DEFAULT_WEBHOOK_TOLERANCE_SEC;

    if (!webhookSecret) {
      logAuthFailure('misconfigured_secret', req);
      return new Response(UNAUTHORIZED_BODY, {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const signatureHeader = req.headers.get('x-webhook-signature') || '';
    const nonce = req.headers.get('x-webhook-nonce') || '';
    const timestampHeader = req.headers.get('x-webhook-timestamp') || '';
    const timestamp = Number(timestampHeader);

    if (!signatureHeader || !nonce || !timestampHeader || !Number.isFinite(timestamp)) {
      logAuthFailure('missing_signature_headers', req, {
        hasSignature: Boolean(signatureHeader),
        hasNonce: Boolean(nonce),
        hasTimestamp: Boolean(timestampHeader),
      });
      return new Response(UNAUTHORIZED_BODY, {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (nonce.length > MAX_NONCE_LENGTH) {
      logAuthFailure('nonce_too_long', req, { nonceLength: nonce.length, max: MAX_NONCE_LENGTH });
      return new Response(UNAUTHORIZED_BODY, {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > webhookTimestampToleranceSec) {
      logAuthFailure('timestamp_out_of_window', req, {
        nowSec,
        reqTimestamp: timestamp,
        toleranceSec: webhookTimestampToleranceSec,
      });
      return new Response(UNAUTHORIZED_BODY, {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const signingMessage = `${timestampHeader}.${nonce}.${rawBody}`;
    const expectedSig = await hmacSign(signingMessage, webhookSecret);
    const normalizedProvidedSig = signatureHeader.startsWith('sha256=')
      ? signatureHeader.slice(7)
      : signatureHeader;

    if (!timingSafeEqual(expectedSig, normalizedProvidedSig)) {
      logAuthFailure('invalid_signature', req, {
        providedSigPrefix: normalizedProvidedSig.slice(0, 8),
      });
      return new Response(UNAUTHORIZED_BODY, {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const replayed = await isReplayNonce(supabase, nonce, timestamp, webhookTimestampToleranceSec);
    if (replayed) {
      logAuthFailure('replayed_nonce', req, { nonceSize: nonce.length });
      return new Response(UNAUTHORIZED_BODY, {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const result = await parseContract(req, ProductWebhookSchemas, {
      corsHeaders,
      prereadBody: rawBody,
    });
    if (!result.ok) return result.response;

    const { version, data, responseHeaders } = result;
    const okHeaders = { ...corsHeaders, ...responseHeaders, 'Content-Type': 'application/json' };

    console.log(`[product-webhook] version=${version} action=${data.action}`);

    const products = data.products as ProductPayload[] | undefined;
    const singleProduct = data.product as ProductPayload | undefined;
    const externalIds = data.external_ids as string[] | undefined;
    const productsReceived = products?.length || (singleProduct ? 1 : 0);

    // product_sync_logs vive no schema `public` (baseline canônico) —
    // `.schema('archive')` apontava para um schema inexistente e o log
    // falhava silenciosamente em toda execução.
    const { data: syncLog, error: logError } = await supabase
      .from('product_sync_logs')
      .insert({
        status: 'processing',
        source: version === '2' ? 'n8n_v2' : 'n8n',
        products_received: productsReceived,
      })
      .select()
      .single();

    if (logError) {
      console.error('Error creating sync log:', logError);
    }

    const syncLogId = syncLog?.id;

    let outcome: UpsertOutcome = {
      created: 0,
      updated: 0,
      failed: 0,
      processed: 0,
      errors: [],
      client_errors: [],
      warnings: [],
      db_roundtrips: 0,
      duration_ms: 0,
      chunk_metrics: [],
    };

    // Pedido incompleto é erro de quem chamou: 422 com o motivo, não 500.
    const unprocessable = (message: string) =>
      new Response(JSON.stringify({ code: 'invalid_request', message, fields: [] }), {
        status: 422,
        headers: okHeaders,
      });

    switch (data.action) {
      case 'upsert': {
        if (!singleProduct) {
          return unprocessable('Product data is required for upsert action');
        }
        outcome = await upsertProducts(supabase, [singleProduct], BATCH_SIZE);
        break;
      }

      case 'batch_upsert':
      case 'sync': {
        if (!products || products.length === 0) {
          return unprocessable('Products array is required for batch_upsert/sync action');
        }
        outcome = await upsertProducts(supabase, products, BATCH_SIZE);
        break;
      }

      case 'delete': {
        if (!externalIds || externalIds.length === 0) {
          return unprocessable('external_ids array is required for delete action');
        }
        // Produto só sai do catálogo com aprovação humana: vira pedido em Descontinuados.
        // O casamento é exato por sku; id externo que não bate não derruba nada.
        const { data: found, error: findError } = await supabase
          .from('products')
          .select('id,sku')
          .in('sku', externalIds);
        if (findError) throw findError;
        const requested = await requestDeactivation(supabase, found ?? [], outcome);
        const unknown = externalIds.length - (found?.length ?? 0);
        if (unknown > 0) outcome.warnings.push(`${unknown} sku(s) não encontrado(s)`);
        outcome.processed = requested;
        outcome.db_roundtrips += 1;
        break;
      }

      default:
        return unprocessable(`Unknown action: ${(data as { action: string }).action}`);
    }

    if (syncLogId) {
      const { error: logUpdateError } = await supabase
        .from('product_sync_logs')
        .update({
          status: outcome.failed > 0 ? 'partial' : 'completed',
          products_created: outcome.created,
          products_updated: outcome.updated,
          products_failed: outcome.failed,
          records_processed: outcome.processed,
          duration_ms: outcome.duration_ms,
          payload: {
            batch_size: BATCH_SIZE,
            db_roundtrips: outcome.db_roundtrips,
            chunk_metrics: outcome.chunk_metrics,
          },
          error_message: outcome.errors.length > 0 ? outcome.errors.join('; ') : null,
          completed_at: new Date().toISOString(),
        })
        .eq('id', syncLogId);
      if (logUpdateError) {
        console.error('[product-webhook] Failed to update sync log:', logUpdateError.message);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        created: outcome.created,
        updated: outcome.updated,
        failed: outcome.failed,
        processed: outcome.processed,
        duration_ms: outcome.duration_ms,
        db_roundtrips: outcome.db_roundtrips,
        chunk_metrics: outcome.chunk_metrics,
        errors: outcome.client_errors,
        warnings: outcome.warnings,
        sync_log_id: syncLogId,
      }),
      { headers: okHeaders },
    );
  } catch (error) {
    // O motivo fica no log: mensagem de banco descreve esquema e consulta.
    console.error('Product webhook error:', errorText(error));
    return new Response(
      JSON.stringify({ code: 'internal_error', message: 'Erro interno ao processar o lote', fields: [] }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});

async function upsertProducts(
  // deno-lint-ignore no-explicit-any
  supabase: SupabaseClient<Database>,
  products: ProductPayload[],
  chunkSize: number,
): Promise<UpsertOutcome> {
  const startedAt = Date.now();
  let created = 0;
  let updated = 0;
  let failed = 0;
  let processed = 0;
  let db_roundtrips = 0;
  const errors: string[] = [];
  const client_errors: string[] = [];
  const warnings: string[] = [];
  const chunk_metrics: UpsertOutcome['chunk_metrics'] = [];

  const { data: supplierRows, error: supplierError } = await supabase
    .from('suppliers')
    .select('id,name,code');
  db_roundtrips += 1;
  if (supplierError) throw supplierError;
  const suppliers = buildSupplierMaps(supplierRows ?? []);

  // Produto que já existe herda categoria e fornecedor do banco: qualquer ocorrência serve.
  const seen = new Set<string>();
  const repeated = new Set(products.map((p) => p.sku).filter((sku) => seen.has(sku) || !seen.add(sku)));
  const known = new Set<string | null>();
  if (repeated.size > 0) {
    const { data, error } = await supabase.from('products').select('sku').in('sku', [...repeated]);
    db_roundtrips += 1;
    if (error) throw error;
    for (const row of data ?? []) known.add(row.sku);
  }
  const { indexes, discarded } = dedupeBySku(
    products,
    (product) =>
      known.has(product.sku) ||
      (resolveSupplierId(product, suppliers) !== null &&
        Boolean(product.category_id || product.category_name || product.subcategory)),
  );
  if (discarded > 0) {
    warnings.push(`${discarded} linha(s) com sku repetido no lote: vale a última que dá para gravar`);
  }
  const noExpiry = products.filter((p) => p.featured === true && !p.featured_expires_at);
  if (noExpiry.length > 0) {
    warnings.push(`${noExpiry.length} sku(s) com featured sem featured_expires_at: destaque não ligado`);
  }
  const rawChunks = chunkArray(indexes.map((i) => products[i]), chunkSize);

  for (const [index, rawChunk] of rawChunks.entries()) {
    const chunk = rawChunk.map((product) => normalizeProduct(product, suppliers));
    const chunkStart = Date.now();
    let chunkRoundtrips = 0;
    let chunkRejected = 0;
    try {
      const skus = Array.from(new Set(chunk.map((item) => item.sku).filter(Boolean)));

      let existingRows: Array<{
        id: string;
        sku: string | null;
        category_id: string | null;
        supplier_id: string | null;
      }> = [];
      if (skus.length > 0) {
        // SECURITY (CWE-943): never interpolate caller-controlled sku into the
        // PostgREST `.or()` filter DSL — a value containing ',', ')' or '.' breaks out of
        // the in.(...) list and injects arbitrary filter expressions. Use parameterized
        // `.in()` probes (supabase-js URL-encodes the values) and merge results by id.
        const byId = new Map<string, (typeof existingRows)[number]>();
        const { data, error } = await supabase
          .from('products')
          .select('id,sku,category_id,supplier_id')
          .in('sku', skus);
        chunkRoundtrips += 1;
        if (error) throw error;
        for (const row of data ?? []) byId.set(row.id, row);
        existingRows = Array.from(byId.values());
      }

      const existingBySku = new Map(
        existingRows.filter((row) => row.sku).map((row) => [row.sku as string, row]),
      );

      // Resolução de categoria do catálogo próprio, em ordem de confiança:
      //   nome normalizado da categoria (category_name / subcategory do payload).
      //   O apelido de origem externa volta quando a tabela dele existir no banco (20270103121000).
      // categories.bitrix_id continua consultado só como último recurso, para não perder
      // produtos de emissores antigos que ainda mandam o id numérico.
      const legacyCategoryIds = Array.from(
        new Set(
          rawChunk
            .map((raw) => legacyCategoryId(raw.category_id))
            .filter((id): id is number => id !== null),
        ),
      );
      const rawCategoryNames = collectCategoryNames(rawChunk);

      const categoryByLegacyId = new Map<number, string>();
      const categoryByName = new Map<string, string>();

      if (legacyCategoryIds.length > 0) {
        const { data: categoryRows, error: categoryError } = await supabase
          .from('categories')
          .select('id,bitrix_id')
          .in('bitrix_id', legacyCategoryIds)
          .is('deleted_at', null);
        chunkRoundtrips += 1;
        if (categoryError) throw categoryError;
        for (const row of categoryRows ?? []) {
          if (row.bitrix_id !== null && !categoryByLegacyId.has(row.bitrix_id)) {
            categoryByLegacyId.set(row.bitrix_id, row.id);
          }
        }
      }

      if (rawCategoryNames.length > 0) {
        const { data: nameRows, error: nameError } = await supabase
          .from('categories')
          .select('id,name')
          .in('name', rawCategoryNames)
          .is('deleted_at', null);
        chunkRoundtrips += 1;
        if (nameError) throw nameError;
<<<<<<< HEAD
        const ambiguous = new Set<string>();
        for (const row of nameRows ?? []) {
          if (!row.name) continue;
          if (categoryByName.has(row.name)) ambiguous.add(row.name);
          categoryByName.set(row.name, row.id);
=======
        for (const row of nameRows ?? []) {
          if (row.name && !categoryByName.has(row.name)) {
            categoryByName.set(row.name, row.id);
          }
>>>>>>> origin/main
        }
        // Duas categorias com o mesmo nome em ramos diferentes: não adivinha.
        for (const name of ambiguous) categoryByName.delete(name);
      }

      const resolveCategory = (raw: (typeof rawChunk)[number]): string | null =>
<<<<<<< HEAD
        resolveCategoryId({ ...raw, category_id: legacyCategoryId(raw.category_id) }, {
=======
        resolveCategoryId(raw, {
>>>>>>> origin/main
          byAlias: new Map(),
          byName: categoryByName,
          byLegacyId: categoryByLegacyId,
        });

      let chunkCreated = 0;
      let chunkUpdated = 0;
      let chunkProcessed = 0;
      const rows: NormalizedProduct[] = [];
      // Kits novos sem categoria resolvida: o trigger fn_auto_classify_kit_product preenche
      // category_id pelo nome. Vão em lote separado para um NOT NULL não derrubar o chunk.
      const kitRows: NormalizedProduct[] = [];
      const toDeactivate: Array<{ id: string; sku: string | null }> = [];

      for (const [itemIndex, item] of chunk.entries()) {
        // 'variations' is NOT a products column (variant data lives in product_variants).
        // Leaving it in the upsert payload 400s the entire chunk (PGRST204), so strip it.
        delete (item as Record<string, unknown>).variations;
        const existing = existingBySku.get(item.sku);
        const resolvedCategoryId = item.category_id ?? resolveCategory(rawChunk[itemIndex]);
        item.category_id = resolvedCategoryId ?? existing?.category_id ?? null;
        item.supplier_id = item.supplier_id ?? existing?.supplier_id ?? null;

        if (!item.category_id && item.supplier_id && item.is_kit === true && !existing) {
          kitRows.push(item);
          continue;
        }

        if (!item.category_id || !item.supplier_id) {
          chunkRejected += 1;
          // O sku é dado de quem chamou: pode voltar para ele corrigir.
          const reason = `sku ${item.sku}: ${!item.category_id ? 'category_id' : 'supplier_id'} não resolvido para produto novo`;
          errors.push(reason);
          client_errors.push(reason);
          continue;
        }

        if (existing && rawChunk[itemIndex].is_active === false) {
          toDeactivate.push({ id: existing.id, sku: item.sku });
        }

        rows.push(item);
      }

      // Um grupo que falha não esconde o que já foi gravado nem derruba os outros.
      for (const group of groupByColumns(rows)) {
        const { error: upsertBySkuError } = await supabase
          .from('products')
          .upsert(group as never, { onConflict: 'sku', ignoreDuplicates: false });
        chunkRoundtrips += 1;
        if (upsertBySkuError) {
          chunkRejected += group.length;
          errors.push(`chunk_${index + 1}: ${errorText(upsertBySkuError)}`);
          client_errors.push(`chunk_${index + 1}: falha ao gravar ${group.length} produto(s)`);
          continue;
        }
        chunkProcessed += group.length;
        for (const row of group) {
          if (existingBySku.has(row.sku)) chunkUpdated += 1;
          else chunkCreated += 1;
        }
      }

      if (kitRows.length > 0) {
        const { error: kitUpsertError } = await supabase
          .from('products')
          .upsert(kitRows as never, { onConflict: 'sku', ignoreDuplicates: false });
        chunkRoundtrips += 1;
        if (kitUpsertError) {
          chunkRejected += kitRows.length;
          const skus = kitRows.map((k) => k.sku).join(', ');
          errors.push(`kits sem categoria (${skus}): ${errorText(kitUpsertError)}`);
          client_errors.push(`kits sem categoria: ${skus}`);
        } else {
          chunkCreated += kitRows.length;
          chunkProcessed += kitRows.length;
        }
      }

      if (toDeactivate.length > 0) {
        await requestDeactivation(supabase, toDeactivate, { errors, client_errors, warnings });
      }

      created += chunkCreated;
      updated += chunkUpdated;
      failed += chunkRejected;
      processed += chunkProcessed;
      db_roundtrips += chunkRoundtrips;

      const chunkDuration = Date.now() - chunkStart;
      chunk_metrics.push({
        chunk: index + 1,
        received: chunk.length,
        processed: chunkProcessed,
        duration_ms: chunkDuration,
        db_roundtrips: chunkRoundtrips,
        created: chunkCreated,
        updated: chunkUpdated,
        failed: chunkRejected,
      });

      console.log(
        `[product-webhook][chunk ${index + 1}] received=${chunk.length} processed=${chunkProcessed} rejected=${chunkRejected} duration_ms=${chunkDuration} db_roundtrips=${chunkRoundtrips}`,
      );
    } catch (err) {
      failed += chunk.length;
      errors.push(`chunk_${index + 1}: ${errorText(err)}`);
      client_errors.push(`chunk_${index + 1}: falha interna, ${chunk.length} produto(s) não gravado(s)`);
      db_roundtrips += chunkRoundtrips;
      chunk_metrics.push({
        chunk: index + 1,
        received: chunk.length,
        processed: 0,
        duration_ms: Date.now() - chunkStart,
        db_roundtrips: chunkRoundtrips,
        created: 0,
        updated: 0,
        failed: chunk.length,
      });
      console.error(`[product-webhook][chunk ${index + 1}] failed:`, errorText(err));
    }
  }

  return {
    created,
    updated,
    failed,
    processed,
    errors,
    client_errors,
    warnings,
    db_roundtrips,
    duration_ms: Date.now() - startedAt,
    chunk_metrics,
  };
}

/** Id numérico legado da categoria, como número ou texto ("47"). */
function legacyCategoryId(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw)) return raw;
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) return Number(raw.trim());
  return null;
}

/** Abre o pedido em Descontinuados; quem aprova é uma pessoa. Devolve quantos foram abertos. */
async function requestDeactivation(
  supabase: SupabaseClient<Database>,
  products: ReadonlyArray<{ id: string; sku: string | null }>,
  outcome: Pick<UpsertOutcome, 'client_errors' | 'errors' | 'warnings'>,
): Promise<number> {
  let opened = 0;
  let already = 0;
  for (const product of products) {
    const { data, error } = await supabase.rpc('fn_request_product_deactivation' as never, {
      p_product_id: product.id,
      p_reason: 'Pedido recebido pela integração de produtos',
      p_reason_code: 'discontinued',
      p_notes: null,
    } as never);
    const result = data as { ok?: boolean; error?: string } | null;
    if (error || (!result?.ok && !['produto_ja_inativo', 'ja_existe_solicitacao_pendente'].includes(result?.error ?? ''))) {
      outcome.errors.push(`desativação ${product.sku}: ${error ? errorText(error) : result?.error}`);
      outcome.client_errors.push(`sku ${product.sku}: pedido de desativação não aberto`);
    } else if (result?.ok) opened += 1;
    else already += 1;
  }
  if (opened > 0) {
    outcome.warnings.push(`${opened} pedido(s) de desativação aberto(s): esperam aprovação em Descontinuados`);
  }
  if (already > 0) outcome.warnings.push(`${already} produto(s) já inativo(s) ou com pedido aberto`);
  return opened;
}

function normalizeProduct(product: ProductPayload, suppliers: SupplierMaps): NormalizedProduct {
  const stockQty = product.stock ?? 0;
  // Id numérico e nome são resolvidos por lote, em upsertProducts.
  const categoryId = isUUID(product.category_id) ? product.category_id.toLowerCase() : null;
  const supplierId = resolveSupplierId(product, suppliers);
  // Merge metadata + kit_items into schema_json (single jsonb column).
  const schemaJson: Record<string, unknown> = {
    ...((product.metadata || {}) as Record<string, unknown>),
    ...(Array.isArray(product.kit_items) && product.kit_items.length > 0
      ? { kit_items: product.kit_items }
      : {}),
  };
  // video_url from V1 payload → videos[] array expected by DB column.
  const videos = product.video_url ? [{ url: product.video_url }] : [];

  return {
    sku: product.sku,
    name: product.name,
    description: product.description || null,
    sale_price: product.price,       // webhook 'price' field = sale_price in DB
    min_quantity: product.min_quantity || 1,
    category_id: categoryId,
    supplier_id: supplierId,
    // brand é varchar(100); o contrato aceita nome de até 255.
    brand: product.supplier_name ? Array.from(product.supplier_name).slice(0, 100).join('') : null,
    stock_quantity: stockQty,
    is_stockout: stockQty <= 0,
    sync_status: 'synced',
    is_kit: product.is_kit || false,
    // is_active não vai: produto novo nasce ativo pelo padrão da tabela, produto desativado por
    // uma pessoa não volta por causa de um sync, e desativar vira pedido.
    ...featuredColumns(product),
    is_new: product.new_arrival || false,
    is_on_sale: product.on_sale || false,
    images: product.images || [],
    videos,
    colors: product.colors || [],
    materials: product.materials || [],
    tags: product.tags || {},
    variations: product.variations || [],
    schema_json: schemaJson,
    last_sync_at: new Date().toISOString(),
  };
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunked: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunked.push(items.slice(i, i + size));
  }
  return chunked;
}

