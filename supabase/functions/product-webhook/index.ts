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
  is_active?: boolean;
  /** Fornecedor como veio (código/nome), quando não é UUID. */
  /** Chave do fornecedor (código/nome) quando o payload não trouxe UUID. */
  _supplier_key?: string | null;
  is_featured?: boolean;       // DB column: is_featured (was: featured)
  is_featured_expires_at?: string | null; // destaque sem prazo ficaria eterno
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
  errors: string[];
  /** O que foi aceito com ressalva (sku repetido, destaque sem data). Nunca bloqueia. */
  warnings: string[];
  /** Motivo cru de falha de infraestrutura. Vai para o log e o sync log, nunca para a resposta. */
  motivos_internos: string[];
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

/** Erro de entrada/negócio do webhook: responde 422 com a mensagem, nunca 500. */
class ProductWebhookInputError extends Error {
  readonly code: string;
  constructor(message: string, code = 'validation_failed') {
    super(message);
    this.name = 'ProductWebhookInputError';
    this.code = code;
  }
}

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
      warnings: [],
      motivos_internos: [],
      db_roundtrips: 0,
      duration_ms: 0,
      chunk_metrics: [],
    };

    switch (data.action) {
      case 'upsert': {
        if (!singleProduct) {
          throw new ProductWebhookInputError('Product data is required for upsert action');
        }
        outcome = await upsertProducts(supabase, [singleProduct], BATCH_SIZE);
        break;
      }

      case 'batch_upsert':
      case 'sync': {
        if (!products || products.length === 0) {
          throw new ProductWebhookInputError('Products array is required for batch_upsert/sync action');
        }
        outcome = await upsertProducts(supabase, products, BATCH_SIZE);
        break;
      }

      case 'delete': {
        if (!externalIds || externalIds.length === 0) {
          throw new ProductWebhookInputError('external_ids array is required for delete action');
        }
        // O fornecedor externo só SABE que o produto saiu do catálogo dele. Desligar
        // o produto aqui apagava do site um item que pode continuar disponível em
        // estoque próprio — e sem decisão humana. O fluxo correto é abrir pedido em
        // Descontinuados: alguém decide, com contexto, se o produto sai ou é
        // substituído. `external_ids` não casa com nenhuma coluna canônica
        // (products.external_id não existe), então o lookup é exato por sku; ids que
        // não batem não viram pedido (nada de pedido por identidade errada).
        const { data: alvoRows, error: alvoError } = await supabase
          .from('products')
          .select('id,sku')
          .in('sku', externalIds);
        if (alvoError) throw alvoError;
        const alvoPorSku = new Map(
          ((alvoRows ?? []) as Array<{ id: string; sku: string }>).map((row) => [row.sku, row.id]),
        );
        let pedidosAbertos = 0;
        const semAlvo: string[] = [];
        const pedidoFalhou: string[] = [];
        const pedidoMotivos: string[] = [];
        for (const sku of externalIds) {
          const productId = alvoPorSku.get(sku);
          if (!productId) {
            semAlvo.push(sku);
            continue;
          }
          const { error: pedidoError } = await supabase.rpc('fn_request_product_deactivation', {
            p_product_id: productId,
            p_reason: `fornecedor retirou o sku ${sku} do catálogo`,
          });
          if (pedidoError) {
            pedidoMotivos.push(`sku ${sku}: ${pedidoError.message}`);
            pedidoFalhou.push(`sku ${sku}: falha ao abrir pedido de descontinuação`);
            console.error('[product-webhook] falha ao abrir pedido de descontinuação', {
              sku,
              error: pedidoError.message,
            });
            continue;
          }
          pedidosAbertos += 1;
        }
        outcome = {
          ...outcome,
          processed: pedidosAbertos,
          failed: pedidoFalhou.length,
          errors: [...outcome.errors, ...pedidoFalhou],
          motivos_internos: [...outcome.motivos_internos, ...pedidoMotivos],
          warnings: [
            ...outcome.warnings,
            ...(semAlvo.length > 0
              ? [`skus sem produto correspondente (nenhum pedido aberto): ${semAlvo.join(', ')}`]
              : []),
          ],
          db_roundtrips: 1 + pedidosAbertos,
        };
        console.log(
          `[product-webhook] pedidos de descontinuação abertos=${pedidosAbertos} sem_alvo=${semAlvo.length}`,
        );
        break;
      }

      default:
        throw new Error(`Unknown action: ${(data as { action: string }).action}`);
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
          // O sync log é interno: é aqui que o motivo cru do banco fica registrado.
          error_message: [...outcome.errors, ...outcome.motivos_internos].length > 0
            ? [...outcome.errors, ...outcome.motivos_internos].join('; ')
            : null,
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
        errors: outcome.errors,
        warnings: outcome.warnings,
        sync_log_id: syncLogId,
      }),
      { headers: okHeaders },
    );
  } catch (error) {
    console.error('Product webhook error:', error);
    // Erro de payload (produto ausente, action desconhecida) e de negócio (produto
    // novo sem fornecedor/categoria) são culpa de quem chamou: 422 com a explicação.
    // O que sobra é falha nossa — o motivo vai para o log e o cliente recebe código
    // neutro, sem nome de constraint, tabela ou SQL.
    if (error instanceof ProductWebhookInputError) {
      return new Response(
        JSON.stringify({ code: error.code, message: error.message, fields: [] }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }
    return new Response(
      JSON.stringify({
        code: 'internal_error',
        message: 'Não foi possível processar o webhook. O erro foi registrado.',
        fields: [],
      }),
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
  const rawChunks = chunkArray(products, chunkSize);

  let created = 0;
  let updated = 0;
  let failed = 0;
  let processed = 0;
  let db_roundtrips = 0;
  const errors: string[] = [];
  const warnings: string[] = [];
  // Falha de infraestrutura (upsert que estourou): o motivo real só no log.
  const motivosInternos = new Map<string, string>();
  const chunk_metrics: UpsertOutcome['chunk_metrics'] = [];

  for (const [index, rawChunk] of rawChunks.entries()) {
    const chunkStart = Date.now();
    let chunkRoundtrips = 0;
    let chunkRejected = 0;
    try {
      const skus = Array.from(
        new Set((rawChunk as ProductPayload[]).map((item) => item.sku).filter(Boolean)),
      );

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

      // Normalização roda antes das consultas de fornecedor/categoria porque
      // `resolveCategory` e o laço precisam do payload cru já sanitizado; as
      // resoluções de id acontecem logo abaixo, sobre estes mesmos objetos.

      const chunk = rawChunk.map((raw) =>
        normalizeProduct(raw, {
          existed: existingBySku.has(raw.sku),
          warnings,
        }),
      );


      // Produto novo sem categoria no payload pode ser classificado por nome ou
      // id legado: a resolução acontece no laço, com `resolveCategory`.

      // Resolução de categoria do catálogo próprio, em ordem de confiança:
      //   nome normalizado da categoria (category_name / subcategory do payload).
      //   O apelido de origem externa volta quando a tabela dele existir no banco (20270103121000).
      // categories.bitrix_id continua consultado só como último recurso, para não perder
      // produtos de emissores antigos que ainda mandam o id numérico.
      // Id legado também chega como texto ("47"); sem converter aqui a consulta
      // por bitrix_id nunca acontecia e o produto novo era recusado.
      const legacyCategoryIds = Array.from(
        new Set(
          rawChunk
            .map((raw) => raw.category_id as unknown)
            .map((id) => {
              if (typeof id === 'number') return id;
              if (typeof id === 'string' && /^\d+$/.test(id.trim())) return Number(id.trim());
              return null;
            })
            .filter((id): id is number => id !== null),
        ),
      );
      const rawCategoryNames = collectCategoryNames(rawChunk);
      const supplierKeys = collectSupplierKeys(rawChunk);
      const supplierByKey = new Map<string, string>();
      if (supplierKeys.length > 0) {
        // Emissores mandam o fornecedor como código ("XBZ") ou UUID, conforme a
        // origem; casar só UUID recusava produto novo de fornecedor válido.
        const porCodigo = await supabase
          .from('suppliers')
          .select('id,code,name')
          .in('code', supplierKeys)
          .is('deleted_at', null);
        chunkRoundtrips += 1;
        if (porCodigo.error) throw porCodigo.error;
        const porNome = await supabase
          .from('suppliers')
          .select('id,code,name')
          .in('name', supplierKeys)
          .is('deleted_at', null);
        chunkRoundtrips += 1;
        if (porNome.error) throw porNome.error;
        const supplierRows = [...(porCodigo.data ?? []), ...(porNome.data ?? [])];
        for (const row of new Map(
          supplierRows.map((linha) => [linha.id, linha]),
        ).values() as unknown as Array<{
          id: string;
          code: string | null;
          name: string | null;
        }>) {
          if (row.code && !supplierByKey.has(row.code)) supplierByKey.set(row.code, row.id);
          if (row.name && !supplierByKey.has(row.name)) supplierByKey.set(row.name, row.id);
        }
      }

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
        for (const row of nameRows ?? []) {
          if (row.name && !categoryByName.has(row.name)) {
            categoryByName.set(row.name, row.id);
          }
        }
      }

      const resolveCategory = (raw: (typeof rawChunk)[number]): string | null =>
        resolveCategoryId(
          // Emissor às vezes manda o id legado como texto ("47"); resolve-category
          // só aceita number, então converte antes de desistir do bitrix_id.
          {
            ...raw,
            category_id: (() => {
              const bruto = raw.category_id as unknown;
              if (typeof bruto === 'string' && /^\d+$/.test(bruto.trim())) return Number(bruto.trim());
              return bruto as number | null;
            })(),
          },
          {
            byAlias: new Map(),
            byName: categoryByName,
            byLegacyId: categoryByLegacyId,
          },
        );

      let chunkCreated = 0;
      let chunkUpdated = 0;
      const rows: NormalizedProduct[] = [];
      // Produtos sem destaque e com destaque datado vão em upserts separados.
      const plainRows: NormalizedProduct[] = [];
      const featuredRows: NormalizedProduct[] = [];
      // Kits novos sem categoria resolvida: o trigger fn_auto_classify_kit_product preenche
      // category_id pelo nome. Vão em lote separado para um NOT NULL não derrubar o chunk.
      const kitRows: NormalizedProduct[] = [];

      // Mesmo sku duas vezes no lote: o upsert com onConflict=sku receberia duas
      // linhas para a mesma chave e o Postgres aborta ("cannot affect row a second
      // time"). Vale a última ocorrência — é a mais nova do emissor — e o lote
      // segue; sem isso um payload duplicado derrubava o chunk inteiro.
      const seenSku = new Set<string>();
      const skuRepetido = new Set<string>();

      for (const [itemIndex, item] of chunk.entries()) {
        // A chave crua do fornecedor só existe no payload (o tipo aceita number).
        const supplierKeyRaw = item._supplier_key ?? supplierKeyOf(rawChunk[itemIndex]);
        // 'variations' is NOT a products column (variant data lives in product_variants).
        // Leaving it in the upsert payload 400s the entire chunk (PGRST204), so strip it.
        delete (item as Record<string, unknown>).variations;
        if (seenSku.has(item.sku)) {
          // Vale a ÚLTIMA ocorrência: reescreve a linha já preparada e mantém a
          // posição, para o produto não sumir do lote por estar duplicado.
          if (!skuRepetido.has(item.sku)) {
            skuRepetido.add(item.sku);
            warnings.push(`sku ${item.sku} repetido no lote: vale a última ocorrência`);
          }
          const anterior = [...plainRows, ...featuredRows].find((linha) => linha.sku === item.sku);
          if (!anterior) {
            chunkRejected += 1;
            errors.push(`sku ${item.sku}: repetido no lote e a primeira ocorrência não entrou`);
            continue;
          }
          item.category_id = anterior.category_id ?? item.category_id;
          item.supplier_id = anterior.supplier_id ?? item.supplier_id;
          // A ocorrência antiga sai do lote e a nova assume a posição no lote certo.
          rows.splice(rows.indexOf(anterior), 1);
          const loteAnterior = featuredRows.includes(anterior) ? featuredRows : plainRows;
          loteAnterior.splice(loteAnterior.indexOf(anterior), 1);
          rows.push(item);
          if (item.is_featured === true) featuredRows.push(item);
          else plainRows.push(item);
          continue;
        }
        seenSku.add(item.sku);
        const existing = existingBySku.get(item.sku);
        const resolvedCategoryId = item.category_id ?? resolveCategory(rawChunk[itemIndex]);
        item.category_id = resolvedCategoryId ?? existing?.category_id ?? null;
        item.supplier_id = item.supplier_id ?? existing?.supplier_id ?? null;
        // supplier_id textual que não é UUID é código/nome: troca pelo id real.
        if (!item.supplier_id && supplierKeyRaw) {
          // Código de fornecedor não tem caixa fixa ("xbz" x "XBZ"): casa sem
          // diferenciar maiúscula de minúscula antes de recusar o produto novo.
          item.supplier_id = supplierByKey.get(supplierKeyRaw) ??
            supplierByKey.get(supplierKeyRaw.toUpperCase()) ??
            supplierByKey.get(supplierKeyRaw.toLowerCase()) ?? null;
        }
        delete (item as Record<string, unknown>)._supplier_key;

        if (!item.category_id && item.supplier_id && item.is_kit === true && !existing) {
          kitRows.push(item);
          continue;
        }

        if (!item.category_id || !item.supplier_id) {
          chunkRejected += 1;
          errors.push(
            `sku ${item.sku}: ${!item.category_id ? 'category_id' : 'supplier_id'} não resolvido para produto novo`,
          );
          continue;
        }

        // Desativação pedida pelo emissor num produto que já existe não é escrita no
        // produto: abre pedido em Descontinuados e conta como atualizado (o pedido foi
        // registrado) sem tocar em is_active.
        if (existing && (rawChunk[itemIndex] as { is_active?: boolean }).is_active === false) {
          const { error: descontinuarErr } = await supabase.rpc('fn_request_product_deactivation', {
            p_product_id: existing.id,
            p_reason: `emissor marcou o sku ${item.sku} como inativo`,
          });
          chunkRoundtrips += 1;
          if (descontinuarErr) {
            chunkRejected += 1;
            errors.push(`sku ${item.sku}: falha ao abrir pedido de descontinuação`);
            motivosInternos.set(
              `sku ${item.sku}: falha ao abrir pedido de descontinuação`,
              descontinuarErr.message,
            );
            console.error('[product-webhook] falha ao abrir pedido de descontinuação', {
              sku: item.sku,
              error: descontinuarErr.message,
            });
            continue;
          }
          chunkUpdated += 1;
          continue;
        }

        rows.push(item);
        // Destaque com prazo vai em lote próprio: o upsert em massa grava as
        // colunas do lote inteiro e um produto sem prazo zeraria o prazo do outro.
        if (item.is_featured === true) {
          featuredRows.push(item);
        } else {
          plainRows.push(item);
        }
        if (existing) {
          chunkUpdated += 1;
        } else {
          chunkCreated += 1;
        }
      }

      for (const lote of [featuredRows, plainRows]) {
        if (lote.length === 0) continue;
        const { error: upsertBySkuError } = await supabase
          .from('products')
          .upsert(lote as never, { onConflict: 'sku', ignoreDuplicates: false });
        chunkRoundtrips += 1;
        if (upsertBySkuError) throw new Error(`${upsertBySkuError.code ?? ''} ${upsertBySkuError.message ?? ''} ${JSON.stringify(upsertBySkuError)}`.trim());
      }

      if (kitRows.length > 0) {
        const { error: kitUpsertError } = await supabase
          .from('products')
          .upsert(kitRows as never, { onConflict: 'sku', ignoreDuplicates: false });
        chunkRoundtrips += 1;
        if (kitUpsertError) {
          chunkRejected += kitRows.length;
          errors.push(
            `kits sem categoria (${kitRows.map((k) => k.sku).join(', ')}): ${kitUpsertError.message}`,
          );
        } else {
          chunkCreated += kitRows.length;
          rows.push(...kitRows);
        }
      }

      created += chunkCreated;
      updated += chunkUpdated;
      failed += chunkRejected;
      processed += rows.length;
      db_roundtrips += chunkRoundtrips;

      const chunkDuration = Date.now() - chunkStart;
      chunk_metrics.push({
        chunk: index + 1,
        received: rawChunk.length,
        processed: rows.length,
        duration_ms: chunkDuration,
        db_roundtrips: chunkRoundtrips,
        created: chunkCreated,
        updated: chunkUpdated,
        failed: chunkRejected,
      });

      console.log(
        `[product-webhook][chunk ${index + 1}] received=${rawChunk.length} processed=${rows.length} rejected=${chunkRejected} duration_ms=${chunkDuration} db_roundtrips=${chunkRoundtrips}`,
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unknown error';
      failed += rawChunk.length;
      // Mensagem crua do banco (nome de constraint, coluna, host) nunca vai para a
      // resposta, que o emissor externo lê: fica no log e no sync log.
      const rotulo = `chunk_${index + 1}: ${rawChunk.length} produto(s) não gravado(s)`;
      errors.push(rotulo);
      motivosInternos.set(rotulo, `chunk_${index + 1}: ${errMsg}`);
      db_roundtrips += chunkRoundtrips;
      chunk_metrics.push({
        chunk: index + 1,
        received: rawChunk.length,
        processed: 0,
        duration_ms: Date.now() - chunkStart,
        db_roundtrips: chunkRoundtrips,
        created: 0,
        updated: 0,
        failed: rawChunk.length,
      });
      console.error(`[product-webhook][chunk ${index + 1}] failed:`, err);
    }
  }

  return {
    created,
    updated,
    failed,
    processed,
    errors,
    motivos_internos: Array.from(motivosInternos.values()),
    warnings,
    db_roundtrips,
    duration_ms: Date.now() - startedAt,
    chunk_metrics,
  };
}

/**
 * Chaves de fornecedor presentes no payload (código, nome ou UUID), para a
 * consulta única em `suppliers`. Número não é código nem UUID e nunca casaria.
 */
/** Fornecedor do payload quando não é UUID (código ou nome), para casar no banco. */
function supplierKeyOf(raw: ProductPayload): string | null {
  const bruto: unknown = (raw as { supplier_id?: unknown }).supplier_id;
  if (typeof bruto === 'string') {
    const chave = bruto.trim();
    if (chave && !isUUID(chave)) return chave;
  }
  const nome: unknown = (raw as { supplier_name?: unknown }).supplier_name;
  if (typeof nome === 'string' && nome.trim()) return nome.trim();
  return null;
}

function collectSupplierKeys(chunk: readonly ProductPayload[]): string[] {
  const keys = new Set<string>();
  for (const raw of chunk) {
    const candidatos = [
      (raw as { supplier_id?: unknown }).supplier_id,
      (raw as { supplier_code?: unknown }).supplier_code,
      (raw as { supplier_name?: unknown }).supplier_name,
    ];
    for (const candidato of candidatos) {
      if (typeof candidato === 'string' && candidato.trim().length > 0) {
        keys.add(candidato.trim());
      }
    }
  }
  return [...keys];
}

/**
 * Linha de `products` a partir do payload.
 *
 * `is_active` e o destaque NÃO vêm do payload quando o produto já existe: um sync
 * de preço/estoque sem esses campos reativava produto desativado à mão e apagava
 * o destaque. Produto novo nasce ativo; `is_active: false` explícito continua
 * virando pedido de descontinuação (tratado no laço), não escrita.
 */
function normalizeProduct(
  product: ProductPayload,
  options: { existed: boolean; warnings?: string[] },
): NormalizedProduct {
  const stockQty = product.stock ?? 0;
  // category_id from external systems is a Bitrix numeric ID; DB column is UUID.
  // String "42" would be stored as-is but fail UUID FK lookups. Null it out until
  // a category-reconciliation step looks up the UUID via categories.bitrix_id.
  const categoryId = isUUID(product.category_id) ? (product.category_id as string) : null;
  // supplier_id must be a valid UUID referencing the suppliers table.
  // Fornecedor pode vir como código/nome ("xbz"): aqui só o UUID passa, e o laço
  // de upsert troca o textual pelo id real. Sem a cópia crua, o valor era perdido
  // e produto novo de fornecedor válido era recusado.
  const supplierId = isUUID(product.supplier_id) ? product.supplier_id : null;
  const supplierKeyRaw = isUUID(product.supplier_id)
    ? null
    : String(product.supplier_id ?? '').trim() || null;
  // Merge metadata + kit_items into schema_json (single jsonb column).
  const schemaJson: Record<string, unknown> = {
    ...((product.metadata || {}) as Record<string, unknown>),
    ...(Array.isArray(product.kit_items) && product.kit_items.length > 0
      ? { kit_items: product.kit_items }
      : {}),
  };
  // video_url from V1 payload → videos[] array expected by DB column.
  const videos = product.video_url ? [{ url: product.video_url }] : [];

  // Destaque só existe com prazo. Sem `featured_expires_at` o produto sairia em
  // destaque para sempre no site; avisar (e não derrubar o lote) deixa o
  // operador corrigir o payload sem perder os outros produtos.
  const featuredPayload = product as { featured?: boolean; featured_expires_at?: string | null };
  let isFeatured = false;
  let featuredExpiresAt: string | null = null;
  if (featuredPayload.featured === true) {
    // Só o formato ISO completo é aceito: "2027-01-31" vira 00:00 UTC e o
    // destaque morre no começo do dia para o cliente brasileiro.
    const prazoBruto = featuredPayload.featured_expires_at;
    const prazo = typeof prazoBruto === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(prazoBruto)
      && !Number.isNaN(Date.parse(prazoBruto))
      ? prazoBruto
      : null;
    if (prazo) {
      isFeatured = true;
      featuredExpiresAt = prazo;
    } else {
      options.warnings?.push(
        `sku ${product.sku}: featured sem featured_expires_at — destaque ignorado (destaque sem prazo não é aceito)`,
      );
    }
  }

  const row: NormalizedProduct = {
    sku: product.sku,
    name: product.name,
    description: product.description || null,
    sale_price: product.price,       // webhook 'price' field = sale_price in DB
    min_quantity: product.min_quantity || 1,
    category_id: categoryId,
    supplier_id: supplierId,
    _supplier_key: supplierKeyRaw,
    brand: product.supplier_name || null,
    stock_quantity: stockQty,
    is_stockout: stockQty <= 0,
    sync_status: 'synced',
    is_kit: product.is_kit || false,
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

  // Produto existente mantém o estado comercial que só o time controla:
  // `is_active` e destaque não vêm de sync de preço/estoque. Desativação pedida
  // pelo emissor vira pedido em Descontinuados (tratado antes do upsert).
  if (options.existed) {
    if (isFeatured) {
      row.is_featured = true;
      if (featuredExpiresAt) row.is_featured_expires_at = featuredExpiresAt;
    }
  } else {
    row.is_active = (product as { is_active?: boolean }).is_active !== false;
    row.is_featured = isFeatured;
    if (featuredExpiresAt) row.is_featured_expires_at = featuredExpiresAt;
  }

  return row;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunked: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunked.push(items.slice(i, i + size));
  }
  return chunked;
}

