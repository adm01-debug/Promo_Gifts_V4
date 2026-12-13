/**
 * mockupGenerationService — Handles mockup generation API calls and history persistence.
 * Extracted from useMockupGenerator to reduce hook complexity.
 *
 * Contrato de persistência: position_x/position_y/logo_width_cm/logo_height_cm
 * e layout_url são colunas top-level de generated_mockups (migrations
 * 20251215011449 e 20260301135215), escritas via untypedFrom porque o types.ts
 * pode ficar atrás do canônico, e também espelhadas em area_config para
 * backward-compat com linhas antigas. thumbnail_url guarda o mockupUrl.
 */
import { untypedFrom } from '@/lib/supabase-untyped';
import {
  uploadLogoToStorage,
  downloadImageAsPdfFromUrl,
  extractMockupStoragePath,
  resolveMockupAssetUrl,
  signMockupAssetPaths,
} from '@/lib/mockup-storage';
import { toast } from 'sonner';
import { extractMockupStoragePath } from '@/hooks/mockup/useClientMockups';
import type { PersonalizationArea } from '@/components/mockup/MultiAreaManager';

import { logger } from '@/lib/logger';
import { invokeEdge, newIdempotencyKey } from '@/lib/edge/safeInvokeCall';
import { resolveMockupFieldUrl } from './mockupSignedUrls';

export { resolveMockupFieldUrl };

export interface Technique {
  id: string;
  name: string;
  code: string | null;
  [key: string]: unknown;
}

export function createDefaultArea(): PersonalizationArea {
  return {
    id: crypto.randomUUID(),
    name: 'Área 1',
    positionX: 50,
    positionY: 50,
    logoWidth: 10,
    logoHeight: 5,
    logoPreview: null,
  };
}

export interface GeneratedMockup {
  id: string;
  product_id: string | null;
  product_name: string;
  product_sku: string | null;
  technique_id: string | null;
  technique_name: string;
  mockup_url: string;
  layout_url?: string | null;
  logo_url: string | null;
  position_x: number | null;
  position_y: number | null;
  logo_width_cm: number | null;
  logo_height_cm: number | null;
  logo_rotation?: number | null;
  logo_scale?: number | null;
  location_name?: string | null;
  colors_count?: number | null;
  annotations?: Array<Record<string, unknown>> | null;
  client_name?: string | null;
  created_at: string;
  client_id: string | null;
}

import { getTechniquePrompt } from './techniquePrompts';

export { getTechniquePrompt };

// T8 FIX: limit to 200 records (invalid `limit` falls back to it) to prevent unbounded payload.
// Explicit column list (incl. layout_url + area_config). Geometry now lives in
// dedicated top-level columns (position_x/y, logo_width_cm/height_cm — added by
// migration 20251215011449) AND mirrored in area_config for backward-compat with
// older records. client_id/client_name/logo_rotation/logo_scale added by
// migration 20260620000001. Uses untypedFrom because the generated types.ts is stale.
// user_id and thumbnail_url omitted: never used by the mapper below.
const MOCKUP_HISTORY_COLUMNS =
  'id, product_id, product_name, product_sku, technique_id, technique_name, ' +
  'mockup_url, layout_url, logo_url, position_x, position_y, ' +
  'logo_width_cm, logo_height_cm, logo_rotation, logo_scale, ' +
  'client_id, client_name, area_name, area_config, created_at';

interface MockupHistoryRow {
  id: string;
  product_id: string | null;
  product_name: string;
  product_sku: string | null;
  technique_id: string | null;
  technique_name: string;
  mockup_url: string;
  layout_url: string | null;
  thumbnail_url?: string | null;
  logo_url: string | null;
  position_x: number | null;
  position_y: number | null;
  logo_width_cm: number | null;
  logo_height_cm: number | null;
  logo_rotation: number | null;
  logo_scale: number | null;
  client_id: string | null;
  client_name: string | null;
  area_name: string | null;
  area_config: {
    logoUrl?: string | null;
    positionX?: number | null;
    positionY?: number | null;
    logoWidth?: number | null;
    logoHeight?: number | null;
    logoRotation?: number | null;
    logoScale?: number | null;
    clientName?: string | null;
    colorsCount?: number | null;
    annotations?: Array<Record<string, unknown>> | null;
  } | null;
  created_at: string;
}

export async function fetchMockupHistory(userId?: string, limit = 200): Promise<GeneratedMockup[]> {
  let query = untypedFrom('generated_mockups')
    .select(MOCKUP_HISTORY_COLUMNS)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(Math.trunc(limit) > 0 ? Math.trunc(limit) : 200);
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query;
  if (error) throw error;

  const rows: MockupHistoryRow[] = Array.isArray(data)
    ? (data as unknown as MockupHistoryRow[])
    : [];
  return Promise.all(
    rows.map(async (row) => {
      const cfg = row.area_config ?? {};
      const rawLogoUrl = row.logo_url ?? cfg.logoUrl ?? null;
      const [mockupUrl, layoutUrl, logoUrl] = await Promise.all([
        resolveMockupFieldUrl(row.mockup_url),
        resolveMockupFieldUrl(row.layout_url),
        resolveMockupFieldUrl(rawLogoUrl),
      ]);
      return {
        id: row.id,
        product_id: row.product_id,
        product_name: row.product_name,
        product_sku: row.product_sku,
        technique_id: row.technique_id,
        technique_name: row.technique_name,
        mockup_url: mockupUrl ?? row.mockup_url,
        layout_url: layoutUrl,
        logo_url: logoUrl,
        position_x: row.position_x ?? cfg.positionX ?? null,
        position_y: row.position_y ?? cfg.positionY ?? null,
        logo_width_cm: row.logo_width_cm ?? cfg.logoWidth ?? null,
        logo_height_cm: row.logo_height_cm ?? cfg.logoHeight ?? null,
        // BUG-MISSING-COLS FIX: read logo_rotation/logo_scale from top-level columns
        // (added migration 20260620000001), falling back to area_config for older rows.
        logo_rotation: row.logo_rotation ?? cfg.logoRotation ?? null,
        logo_scale: row.logo_scale ?? cfg.logoScale ?? null,
        // BUG-CLIENT-ID FIX: client_id and client_name are now real columns
        // (migration 20260620000001). Fall back to area_config for rows created before the migration.
        client_id: row.client_id,
        client_name: row.client_name ?? cfg.clientName ?? null,
        location_name: row.area_name,
        colors_count: cfg.colorsCount ?? null,
        annotations: cfg.annotations ?? null,
        created_at: row.created_at,
      } satisfies GeneratedMockup;
    }),
  );

  // L131: `mockup-assets` é privado — o banco guarda caminho, a leitura assina.
  // Assina em lote (uma chamada) para não fazer N requisições por página.
  const pathsToSign: string[] = [];
  for (const row of rows) {
    for (const value of [row.mockup_url, row.thumbnail_url, row.layout_url, row.logo_url]) {
      const path = extractMockupStoragePath(value);
      if (path) pathsToSign.push(path);
    }
  }
  const signedPaths = await signMockupAssetPaths(pathsToSign);

  /** Caminho/URL legada → URL assinada; falha de assinatura mantém o valor original. */
  const resolve = (value: string | null): string | null => {
    if (!value) return null;
    const path = extractMockupStoragePath(value);
    return (path && signedPaths.get(path)) || value;
  };

  return rows.map((row) => {
    const cfg = row.area_config ?? {};
    return {
      id: row.id,
      product_id: row.product_id,
      product_name: row.product_name,
      product_sku: row.product_sku,
      technique_id: row.technique_id,
      technique_name: row.technique_name,
      mockup_url: resolve(row.mockup_url) ?? row.mockup_url,
      layout_url: resolve(row.layout_url),
      logo_url: resolve(row.logo_url ?? cfg.logoUrl ?? null),
      position_x: row.position_x ?? cfg.positionX ?? null,
      position_y: row.position_y ?? cfg.positionY ?? null,
      logo_width_cm: row.logo_width_cm ?? cfg.logoWidth ?? null,
      logo_height_cm: row.logo_height_cm ?? cfg.logoHeight ?? null,
      // BUG-MISSING-COLS FIX: read logo_rotation/logo_scale from top-level columns
      // (added migration 20260620000001), falling back to area_config for older rows.
      logo_rotation: row.logo_rotation ?? cfg.logoRotation ?? null,
      logo_scale: row.logo_scale ?? cfg.logoScale ?? null,
      // BUG-CLIENT-ID FIX: client_id and client_name are now real columns
      // (migration 20260620000001). Fall back to area_config for rows created before the migration.
      client_id: row.client_id,
      client_name: row.client_name ?? cfg.clientName ?? null,
      location_name: row.area_name,
      colors_count: cfg.colorsCount ?? null,
      annotations: cfg.annotations ?? null,
      created_at: row.created_at,
    } satisfies GeneratedMockup;
  });
}

export interface SaveMockupParams {
  userId: string;
  product: { id: string; name: string; sku?: string | null };
  technique: Technique;
  client: { id?: string; name?: string; nome_fantasia?: string; razao_social?: string } | null;
  area: PersonalizationArea;
  mockupUrl: string;
  annotations?: { id: string; x: number; y: number; text: string }[];
  extra?: { layoutUrl?: string; locationName?: string; colorsCount?: number };
}

export async function saveMockupToDb(params: SaveMockupParams): Promise<string | null> {
  const { userId, product, technique, client, area, mockupUrl, annotations, extra } = params;

  try {
    // BUG-7 FIX: was `|| ''` which stored empty string when upload fails or preview is
    // absent. Use null so the column receives a proper SQL NULL instead of a
    // semantically-invalid empty string for a URL field.
    let logoUrl: string | null = area.logoPreview ?? null;
    if (logoUrl?.startsWith('data:')) {
      logoUrl = await uploadLogoToStorage(
        userId,
        logoUrl,
        `${product.sku || 'product'}-${technique.code || 'tech'}`,
      );
    }

    // BUG-PRODUCT-EXTRA-SELECT FIX: use product.id directly — no pre-validation SELECT.
    // Same pattern as BUG-A fix in useMockupDraft. The FK violation (23503) is
    // caught below and retried with product_id: null (~200ms saved on every save).
    const safeProductId = product.id || null;

    // BUG-10 FIX: generated_mockups.technique_id has a FK constraint pointing to
    // `personalization_techniques`, but the techniques shown in the UI come from
    // `tabela_preco_gravacao_oficial`. The two tables have ZERO overlapping UUIDs,
    // so inserting a `tabela_preco` UUID into `technique_id` always raises a FK
    // violation, causing saveMockupToDb to silently return null on EVERY invocation.
    // Solution: always null-out technique_id (the technique name is already persisted
    // in the `technique_name` text column, which is what all read paths use). The FK
    // column should only be set once the UI loads techniques from `personalization_techniques`.
    const safeTechniqueId = null;
    // BUG-CLIENT-ID FIX: persist client_id and client_name as top-level columns.
    const safeClientId = client?.id || null;
    const clientName = client?.nome_fantasia || client?.razao_social || client?.name || null;

    const insertPayload = {
      user_id: userId,
      product_id: safeProductId,
      product_name: product.name,
      product_sku: product.sku || null,
      technique_id: safeTechniqueId,
      technique_name: technique.name,
      // L131: persiste o CAMINHO no bucket, nunca a URL assinada (expira em 7 dias).
      mockup_url: extractMockupStoragePath(mockupUrl) ?? mockupUrl,
      thumbnail_url: extractMockupStoragePath(mockupUrl) ?? mockupUrl,
      logo_url: extractMockupStoragePath(logoUrl) ?? logoUrl,
      layout_url: extractMockupStoragePath(extra?.layoutUrl) ?? (extra?.layoutUrl || null),
      position_x: area.positionX,
      position_y: area.positionY,
      logo_width_cm: area.logoWidth,
      logo_height_cm: area.logoHeight,
      // BUG-MISSING-COLS FIX: persist logo_rotation/scale as top-level columns
      // (migration 20260620000001) so they survive without JSONB archaeology.
      logo_rotation: area.logoRotation ?? 0,
      logo_scale: area.logoScale ?? 100,
      // BUG-CLIENT-ID FIX: persist client_id/name as top-level columns.
      client_id: safeClientId,
      client_name: clientName,
      area_name: extra?.locationName || area.name || 'Frente',
      ai_model_used: technique.code || technique.name || 'custom',
      area_config: {
        positionX: area.positionX,
        positionY: area.positionY,
        logoWidth: area.logoWidth,
        logoHeight: area.logoHeight,
        logoRotation: area.logoRotation ?? null,
        logoScale: area.logoScale ?? null,
        logoUrl,
        clientName,
        colorsCount: extra?.colorsCount || null,
        annotations: annotations && annotations.length > 0 ? annotations : null,
      },
    };

    const { data: insertedRow, error } = await untypedFrom('generated_mockups')
      .insert(insertPayload)
      .select('id')
      .single();

    if (error) {
      if (error.code === '23503' && safeProductId) {
        // product_id FK violation — product UUID not in products table; retry with null.
        logger.warn('[saveMockupToDb] FK violation on product_id — retrying with null', {
          productId: safeProductId,
        });
        const { data: retryRow, error: retryError } = await untypedFrom('generated_mockups')
          .insert({
            ...insertPayload,
            product_id: null,
            area_config: {
              ...insertPayload.area_config,
              product_link_warning: { code: '23503', productId: safeProductId },
            },
          })
          .select('id')
          .single();
        if (!retryError) {
          toast.warning('Mockup salvo sem vínculo com o produto', {
            description: 'O histórico não vai conseguir filtrar este mockup pelo produto.',
          });
          return retryRow?.id || null;
        }
        logger.error('[saveMockupToDb] FK retry also failed:', retryError);
      }
      logger.error('Error saving to history:', error);
      toast.error('Mockup gerado, mas não foi possível salvar no histórico.');
      return null;
    }
    return insertedRow?.id || null;
  } catch (error) {
    logger.error('Error saving to history:', error);
    toast.error('Mockup gerado, mas não foi possível salvar no histórico.');
    return null;
  }
}

export interface GenerateMockupParams {
  productImage: string;
  productName: string;
  technique: Technique;
  areas: PersonalizationArea[];
  /** Largura física do produto em cm (WYSIWYG): proporciona escala real do logo gerado. */
  productWidthCm?: number | null;
  /** Altura física do produto em cm (WYSIWYG): proporciona escala real do logo gerado. */
  productHeightCm?: number | null;
  /** Cancelamento (reset do formulário, troca de produto ou saída): vai como `signal` à edge. */
  signal?: AbortSignal;
}

export interface GenerateMockupResult {
  mockupUrl?: string;
  singleUrl?: string | null;
  batchResults: { url: string; areaName: string; areaId?: string }[];
  jobId?: string;
  revisionsLeft?: number;
}

// Q16: um único timeout de 30 s por chamada da edge; o wrapper aborta ao estourar.
const GENERATE_TIMEOUT_MS = 30000;

// BUG-E: SVG logos are rejected up-front — the edge function cannot composite SVGs.
// Detect data: URLs encoding an SVG and fail fast with a friendly PT-BR message
// BEFORE spending an edge-function invocation.
function assertNotSvg(areas: PersonalizationArea[]): void {
  for (const area of areas) {
    if (area.logoPreview?.startsWith('data:image/svg')) {
      throw new Error(
        'Logos SVG não são suportados. Converta o logo para PNG ou JPG e tente novamente.',
      );
    }
  }
}

/**
 * Extracts a human-friendly message from a supabase FunctionsHttpError.
 * The edge function encodes { error, errorCode, message } in the non-2xx body,
 * reachable via `error.context` (a Response). Falls back to the raw message.
 */
async function extractEdgeErrorMessage(error: unknown): Promise<string> {
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body: { error?: string; errorCode?: string; message?: string } = await ctx.json();
      if (body?.message) return body.message;
      if (body?.error) return body.error;
    } catch {
      /* body was not JSON — fall through to the generic message */
    }
  }
  const message = (error as { message?: unknown } | null)?.message;
  if (typeof message === 'string' && message.trim()) return message;
  return error instanceof Error ? error.message : 'Falha ao gerar mockup.';
}

/** Builds the edge function body for a single area. */
function buildMockupPayload(params: GenerateMockupParams, area: PersonalizationArea) {
  // BUG-400c FIX (2026-06-18): the edge function contract expects:
  //   - `logoBase64` for inline data: URLs OR `logoUrl` for an https URL
  //     (it validates logoUrl with isValidHttpUrl, which REJECTS data: URLs);
  //   - `logoWidthCm` / `logoHeightCm` (NOT logoWidth/logoHeight);
  //   - `techniqueName` as a string (NOT a Technique object).
  const logo = area.logoPreview ?? '';
  const isDataUrl = logo.startsWith('data:');
  const logoPayload = isDataUrl ? { logoBase64: logo } : { logoUrl: logo };
  return {
    productImageUrl: params.productImage,
    productName: params.productName,
    techniqueName: params.technique.name,
    techniquePrompt: getTechniquePrompt(params.technique),
    ...logoPayload,
    areaName: area.name,
    positionX: area.positionX,
    positionY: area.positionY,
    logoWidthCm: area.logoWidth,
    logoHeightCm: area.logoHeight,
    logoRotation: area.logoRotation ?? 0,
    logoScale: area.logoScale ?? 100,
    // WYSIWYG: repassa dimensoes fisicas do produto para a edge function.
    // Sem esses valores, posX/posY sao calculados com prodW=0 → fallback /20.
    productWidthCm: params.productWidthCm ?? undefined,
    productHeightCm: params.productHeightCm ?? undefined,
  };
}

/**
 * Invoca a edge function para uma única área: UM timeout de 30 s e UMA tentativa
 * (antes eram três orçamentos empilhados + um race de 60 s que não cancelava nada).
 * O `params.signal` do hook cancela a chamada em voo no reset/troca de produto/saída.
 */
async function invokeMockupForArea(
  params: GenerateMockupParams,
  area: PersonalizationArea,
): Promise<string> {
  const { data, error } = await invokeEdge<{ mockupUrl?: string }>('generate-mockup', {
    body: buildMockupPayload(params, area),
    idempotencyKey: newIdempotencyKey(),
    timeoutMs: GENERATE_TIMEOUT_MS,
    // Em safeAuthCall a opção conta tentativas totais: 1 = sem retry empilhado.
    maxRetries: 1,
    signal: params.signal,
  });
  if (error) throw new Error(await extractEdgeErrorMessage(error));
  if (!data?.mockupUrl) throw new Error('Nenhuma imagem retornada pela API de mockup.');
  return data.mockupUrl;
}

export async function generateMockupApi(
  params: GenerateMockupParams,
): Promise<GenerateMockupResult> {
  // BUG-400d FIX (2026-06-18): only areas that actually have a logo can be
  // composited — a logo-less area would be sent with an empty logo and rejected
  // by the edge function (422/400), surfacing as a spurious "X área(s) não
  // puderam ser geradas" warning. Callers may pass the full area list, so filter
  // defensively here (single source of truth for the contract).
  const areasWithLogos = params.areas.filter((a) => !!a.logoPreview);

  if (areasWithLogos.length === 0) {
    throw new Error('Faça upload de pelo menos um logo antes de gerar o mockup.');
  }

  // BUG-E: pre-validate BEFORE the (expensive) edge invocation.
  assertNotSvg(areasWithLogos);

  // BUG-I: single-area path sends ONLY the relevant area — never the dead areas[] payload.
  if (areasWithLogos.length === 1) {
    const url = await invokeMockupForArea(params, areasWithLogos[0]);
    return { singleUrl: url, batchResults: [] };
  }

  // BATCH: one invocation per area — run all concurrently (BUG-2 FIX: was sequential
  // for-loop which wasted N×latency for N areas; Promise.allSettled lets them run in
  // parallel while still collecting partial failures without short-circuiting on the
  // first error).
  const settled = await Promise.allSettled(
    areasWithLogos.map((area) =>
      invokeMockupForArea(params, area).then((url) => ({
        url,
        areaName: area.name,
        areaId: area.id,
      })),
    ),
  );
  const batchResults: { url: string; areaName: string; areaId?: string }[] = [];
  let failures = 0;
  for (const result of settled) {
    if (result.status === 'fulfilled') {
      batchResults.push(result.value);
    } else {
      failures += 1;
      logger.error('[generateMockupApi] área falhou:', result.reason);
    }
  }

  if (batchResults.length === 0) {
    throw new Error('Nenhum mockup gerado: todas as áreas falharam.');
  }
  if (failures > 0) {
    toast.warning(
      `${failures} área(s) não puderam ser geradas. Mostrando as ${batchResults.length} que deram certo.`,
    );
  }
  return { singleUrl: batchResults[0].url, batchResults };
}

export async function downloadMockupAsPdf(
  mockupUrl: string,
  product?: { sku?: string | null } | null,
  technique?: Pick<Technique, 'code' | 'name'> | null,
): Promise<void> {
  const safeSku = product?.sku?.replace(/[^a-zA-Z0-9]/g, '-') || 'mockup';
  const label = technique?.code || technique?.name || 'personalizacao';
  const safeTechnique = label.replace(/[^a-zA-Z0-9]/g, '-');
  const fileName = `mockup-${safeSku}-${safeTechnique}.pdf`;
  // L131: item do histórico recém-carregado pode estar com URL assinada vencida —
  // reemite antes de baixar (caminho/URL pública passam direto).
  const resolved = await resolveMockupAssetUrl(mockupUrl);
  return downloadImageAsPdfFromUrl(resolved ?? mockupUrl, fileName);
}

export interface MockupUsageReferences {
  quoteNumbers: string[];
  artAttachments: number;
}

/**
 * Mockup anexado a orçamento/arquivo de arte: excluir deixaria a proposta já
 * enviada ao cliente com imagem quebrada.
 */
export class MockupInUseError extends Error {
  readonly code = 'MOCKUP_IN_USE';
  readonly references: MockupUsageReferences;
  constructor(references: MockupUsageReferences) {
    super(buildMockupInUseMessage(references));
    this.name = 'MockupInUseError';
    this.references = references;
  }
}

export function isMockupInUseError(error: unknown): error is MockupInUseError {
  return error instanceof MockupInUseError;
}

function buildMockupInUseMessage(references: MockupUsageReferences): string {
  const parts: string[] = [];
  if (references.quoteNumbers.length > 0) {
    const label = references.quoteNumbers.length === 1 ? 'orçamento' : 'orçamentos';
    parts.push(`${label} ${references.quoteNumbers.join(', ')}`);
  }
  if (references.artAttachments > 0) {
    const label = references.artAttachments === 1 ? 'arquivo' : 'arquivos';
    parts.push(`${references.artAttachments} ${label} de arte`);
  }
  return `Este mockup já está anexado a ${parts.join(' e ')}. Remova o vínculo antes de excluir.`;
}

/** Referências ao mockup fora do histórico. Falha de leitura não bloqueia a exclusão. */
async function findMockupUsage(
  id: string,
  mockupUrl: string | null,
): Promise<MockupUsageReferences | null> {
  // O orçamento guarda o caminho no bucket (seletor de mockups do item) ou a URL
  // completa (legado): a trava confere os dois formatos.
  const storagePath = extractMockupStoragePath(mockupUrl);
  const candidates = Array.from(new Set([mockupUrl, storagePath].filter((v): v is string => !!v)));
  // O embed `quotes(...)` é to-one em runtime (objeto), mas o parser de tipos do
  // PostgREST infere lista: aceita os dois formatos sem asserção.
  type QuoteRef = { quote_number: string | null };
  type QuoteItemUsageRow = { quotes: QuoteRef | QuoteRef[] | null };
  const quoteNumberSet = new Set<string>();
  for (const candidate of candidates) {
    const { data, error } = await untypedFrom('quote_items')
      .select('quote_id, quotes(quote_number)')
      .contains('mockup_urls', [candidate])
      .limit(20);
    if (error) {
      logger.warn('[deleteMockupFromDb] Falha ao checar quote_items (não bloqueia)', error);
      continue;
    }
    const usageRows: QuoteItemUsageRow[] = data ?? [];
    for (const row of usageRows) {
      const refs = Array.isArray(row.quotes) ? row.quotes : row.quotes ? [row.quotes] : [];
      for (const ref of refs) {
        const quoteNumber = ref.quote_number?.trim();
        if (quoteNumber) quoteNumberSet.add(quoteNumber);
      }
    }
  }
  const quoteNumbers = Array.from(quoteNumberSet);

  type ArtAttachmentRow = { id: string };
  const { data: artRows, error: artError } = await untypedFrom('art_file_attachments')
    .select('id')
    .eq('mockup_id', id)
    .limit(20);
  if (artError) {
    logger.warn(
      '[deleteMockupFromDb] Falha ao checar art_file_attachments (não bloqueia)',
      artError,
    );
  }
  const artList: ArtAttachmentRow[] = artRows ?? [];
  const artAttachments = artList.length;

  if (quoteNumbers.length === 0 && artAttachments === 0) return null;
  return { quoteNumbers, artAttachments };
}

/**
 * Lixeira (L1164): a exclusão de mockup é **soft delete** — grava `deleted_at` e
 * mantém os arquivos no storage. Antes era delete físico: um clique errado
 * apagava o mockup e os PNGs sem volta, e a lixeira que a tela já sabe exibir
 * (`useClientMockups.isMockupTrashed`) nunca recebia nada. A limpeza física dos
 * arquivos fica para um purge posterior.
 */
export async function deleteMockupFromDb(id: string, userId?: string): Promise<void> {
  type MockupUrlsRow = { logo_url: string | null; mockup_url: string | null };
  let selectQuery = untypedFrom('generated_mockups').select('logo_url, mockup_url').eq('id', id);
  if (userId) selectQuery = selectQuery.eq('user_id', userId);
  const { data: rows } = await selectQuery.limit(1);
  const row = (rows as MockupUrlsRow[] | null)?.[0] ?? null;
  const mockupUrl = row?.mockup_url ?? null;

  // L1137: mockup anexado a orçamento/arte não pode ir para a lixeira — a
  // proposta já enviada ficaria com imagem quebrada quando o purge do storage rodar.
  const usage = await findMockupUsage(id, mockupUrl);
  if (usage) throw new MockupInUseError(usage);

  // `deleted_at` existe no banco mas ainda não nos types gerados — untypedFrom é o
  // caminho do arquivo para tabelas fora do types.ts (evita depender de regen).
  let trashQuery = untypedFrom('generated_mockups')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);
  if (userId) trashQuery = trashQuery.eq('user_id', userId);
  const { error } = await trashQuery;
  if (error) throw error;

  // Remove both logo and composite mockup PNG from storage after successful DB
  // delete (best-effort — storage failures must not surface to the caller).
  // L131: aceita URL pública legada E URL assinada (`/object/sign/…?token`) — o
  // `?` corta a query antes do regex, então o caminho sai inteiro.
  const pathsToRemove: string[] = [];
  for (const url of [logoUrl, mockupUrl]) {
    const path = extractMockupStoragePath(url);
    if (path) pathsToRemove.push(path);
  }

  if (pathsToRemove.length > 0) {
    // BUG-MOCKUP-STORAGE-REMOVE-SILENT-FAIL FIX: storage.remove returns { data, error } — not throws.
    const { error: storageErr } = await supabase.storage
      .from('mockup-assets')
      .remove(pathsToRemove);
    if (storageErr)
      logger.warn('[deleteMockupFromDb] Storage cleanup failed (non-fatal):', storageErr);
  }
}

export function validateSvgLogo(logoDataUrl: string): { valid: boolean; reason?: string } {
  if (!logoDataUrl.startsWith('data:image/svg')) {
    return { valid: true };
  }
  try {
    const base64 = logoDataUrl.split(',')[1];
    const svgText = atob(base64);
    if (!svgText.includes('<svg') && !svgText.includes('<SVG')) {
      return { valid: false, reason: 'SVG inválido: elemento <svg> ausente' };
    }
    // eslint-disable-next-line no-script-url -- security validation string, not a navigable URL
    if (svgText.includes('<script') || svgText.includes('javascript:')) {
      return { valid: false, reason: 'SVG rejeitado: contém script' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Não foi possível decodificar o SVG' };
  }
}

export function buildTechniqueList(techniquesRaw: unknown[]): Technique[] {
  return techniquesRaw
    .filter(
      (t): t is Record<string, unknown> => !!t && typeof t === 'object' && 'id' in t && 'name' in t,
    )
    .map((t) => ({
      ...t,
      id: String(t.id),
      name: String(t.name),
      code: t.code ? String(t.code) : null,
    }));
}

export { buildMockupToastMessage, toastMockupError, toastMockupSaved } from './mockupToasts';
