/**
 * Batch Import Helper — Client-side orchestrator for bulk product imports.
 * Sends products in chunks to external-db-bridge batch_insert/upsert.
 */
import { dbInvoke } from '@/lib/db/postgrest';
import { logger } from '@/lib/logger';
import { untypedRpc } from '@/lib/supabase-untyped';

export type ImportMode = 'insert' | 'upsert';

// Canonical Gold organization (SSOT doufsxqlfjyuvxuezpln). REQUIRED by the products RLS
// INSERT policy is_org_owner_or_admin(organization_id) — without it every imported row is
// rejected ("new row violates row-level security policy"). Kept local so this data-layer
// module has no dependency on the UI layer where the same constant also lives.
const ORGANIZATION_ID = '5db5aee1-064b-4ef4-9193-345dcd8274ea';

export interface ImportRow {
  sku: string;
  name: string;
  sale_price: number;
  // Textos
  description?: string | null;
  short_description?: string | null;
  meta_description?: string | null;
  // Comercial
  brand?: string | null;
  supplier_reference?: string | null;
  supplier_id?: string | null;
  cost_price?: number | null;
  stock_quantity?: number | null;
  min_quantity?: number | null;
  category_id?: string | null;
  main_category_id?: string | null;
  // Dimensões
  height_cm?: number | null;
  width_cm?: number | null;
  length_cm?: number | null;
  diameter_cm?: number | null;
  weight_g?: number | null;
  capacity_ml?: number | null;
  // Embalagem
  packing_type?: string | null;
  packing_classification?: string | null;
  has_commercial_packaging?: boolean | null;
  repacking_type?: string | null;
  packaging_context?: string | null;
  // Caixa
  box_width_mm?: number | null;
  box_height_mm?: number | null;
  box_length_mm?: number | null;
  box_weight_kg?: number | null;
  box_quantity?: number | null;
  box_volume_cm3?: number | null;
  box_image?: string | null;
  // Mídia (NOTE: `products` has no `image_url` column — use `primary_image_url`)
  primary_image_url?: string | null;
  og_image_url?: string | null;
  // Flags
  is_active?: boolean;
  active?: boolean;
  is_featured?: boolean | null;
  is_bestseller?: boolean | null;
  is_new?: boolean | null;
  is_on_sale?: boolean | null;
  is_kit?: boolean | null;
  /** Só vai na linha quando a planilha tem a coluna (ver BulkImportDialog). */
  ships_separately?: boolean;
  // Outros
  gender?: string | null;
  dimensions?: string | null;
  [key: string]: unknown;
}

/**
 * Defensive: `products` has no `image_url` column. If a row still carries one (e.g. a CSV
 * header literally named "image_url"), fold it into `primary_image_url` so the chunk insert
 * does not fail with PGRST204 ("Could not find the 'image_url' column").
 */
export function sanitizeImportRow(row: ImportRow): Record<string, unknown> {
  // Fold the phantom `image_url` into `primary_image_url` (products has no image_url
  // column → PGRST204) AND inject organization_id, which the products RLS INSERT policy
  // is_org_owner_or_admin(organization_id) requires — without it every row is rejected.
  const {
    image_url,
    active: _active,
    dimensions,
    ...rest
  } = row as ImportRow & {
    image_url?: unknown;
  };
  const out: Record<string, unknown> = { ...rest, organization_id: ORGANIZATION_ID };
  if (image_url && !out.primary_image_url) out.primary_image_url = String(image_url);
  if (dimensions && !out.dimensions_display)
    out.dimensions_display = String(dimensions).slice(0, 255);
  return out;
}

/**
 * Em upsert o custo vai por RPC: ON CONFLICT DO UPDATE exige SELECT na coluna gravada e
 * `products.cost_price` não é legível pelo usuário logado. Linha sem custo não apaga o atual.
 */
async function gravarCustos(rows: ImportRow[]): Promise<void> {
  const itens = rows
    .filter((r) => Number(r.cost_price) > 0)
    .map((r) => ({ sku: r.sku, cost_price: Number(r.cost_price) }));
  if (itens.length === 0) return;
  const { error } = await untypedRpc('fn_gravar_custo_importado', { p_itens: itens });
  if (error) throw error;
}

function semCusto(row: Record<string, unknown>): Record<string, unknown> {
  const { cost_price: _custo, ...resto } = row;
  return resto;
}

export interface BatchImportProgress {
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  currentChunk: number;
  totalChunks: number;
}

export interface BatchImportResult {
  succeeded: number;
  failed: number;
  errors: Array<{ chunkIndex: number; startRow: number; endRow: number; message: string }>;
  insertedIds: string[];
}

const CHUNK_SIZE = 25;

/**
 * Check which SKUs already exist in the external DB.
 * Returns a Set of existing SKUs.
 */
export async function checkExistingSkus(skus: string[]): Promise<Set<string>> {
  if (skus.length === 0) return new Set();

  const existingSkus = new Set<string>();
  const uniqueSkus = [...new Set(skus)];

  // Query in chunks of 100 SKUs
  for (let i = 0; i < uniqueSkus.length; i += 100) {
    const chunk = uniqueSkus.slice(i, i + 100);
    try {
      const response = await dbInvoke<{ sku: string }>({
        table: 'products',
        operation: 'select',
        select: 'sku',
        filters: { sku: chunk }, // FIX: array -> .in() (era string 'in.(...)' -> .eq() -> 400)
        limit: 100,
      });

      const records = response.records ?? [];
      if (Array.isArray(records)) {
        records.forEach((r: { sku: string }) => {
          if (r.sku) existingSkus.add(r.sku);
        });
      }
    } catch (err) {
      logger.warn('[batch-import] Error checking SKUs chunk:', err);
    }
  }

  return existingSkus;
}

/**
 * Execute batch import of products.
 * Sends rows in chunks of CHUNK_SIZE to the edge function.
 */
export async function executeBatchImport(
  rows: ImportRow[],
  mode: ImportMode,
  onProgress?: (progress: BatchImportProgress) => void,
): Promise<BatchImportResult> {
  // Um pedido de upsert/insert em lote exige as mesmas chaves em todas as linhas. Lotes são
  // faixas contíguas da planilha: abre-se um novo quando a presença de `ships_separately`
  // muda ou o lote chega a CHUNK_SIZE. Assim a ordem da planilha vale entre pedidos.
  const chunks: ImportRow[][] = [];
  for (const row of rows) {
    const atual = chunks[chunks.length - 1];
    const mesmaForma =
      atual !== undefined &&
      atual.length < CHUNK_SIZE &&
      (atual[0].ships_separately !== undefined) === (row.ships_separately !== undefined);
    if (mesmaForma) atual.push(row);
    else chunks.push([row]);
  }
  const totalChunks = chunks.length;
  const progress: BatchImportProgress = {
    total: rows.length,
    processed: 0,
    succeeded: 0,
    failed: 0,
    currentChunk: 0,
    totalChunks,
  };

  const result: BatchImportResult = {
    succeeded: 0,
    failed: 0,
    errors: [],
    insertedIds: [],
  };

  let i = 0;
  for (const [chunkIndex, chunk] of chunks.entries()) {
    progress.currentChunk = chunkIndex + 1;

    try {
      const response = await dbInvoke<{ id: string; sku: string; name: string }>({
        table: 'products',
        // upsert mode targets the unique `sku` index (onConflict) so existing products are
        // updated instead of a 23505 unique violation; batch_insert is a plain INSERT.
        operation: mode === 'upsert' ? 'upsert' : 'batch_insert',
        // sanitizeImportRow folds the phantom image_url AND injects organization_id (RLS).
        data: chunk
          .map(sanitizeImportRow)
          .map((row) => (mode === 'upsert' ? semCusto(row) : row)) as unknown as Record<
          string,
          unknown
        >,
        ...(mode === 'upsert' ? { onConflict: 'sku' } : {}),
      });

      const records = response.records ?? [];
      const insertedCount = Array.isArray(records) ? records.length : 0;

      result.succeeded += insertedCount;
      result.failed += chunk.length - insertedCount;
      progress.succeeded += insertedCount;
      progress.failed += chunk.length - insertedCount;

      if (Array.isArray(records)) {
        records.forEach((r: { id: string }) => {
          if (r.id) result.insertedIds.push(r.id);
        });
      }

      if (insertedCount < chunk.length) {
        result.errors.push({
          chunkIndex,
          startRow: i + 1,
          endRow: i + chunk.length,
          message: `${chunk.length - insertedCount} registros não foram processados`,
        });
      }

      if (mode === 'upsert') {
        try {
          await gravarCustos(chunk);
        } catch (err) {
          logger.error(`[batch-import] Custo do chunk ${chunkIndex} não gravado:`, err);
          result.errors.push({
            chunkIndex,
            startRow: i + 1,
            endRow: i + chunk.length,
            message: 'Produtos gravados, mas o preço de custo não foi atualizado',
          });
        }
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro desconhecido';
      logger.error(`[batch-import] Chunk ${chunkIndex} failed:`, err);

      result.failed += chunk.length;
      progress.failed += chunk.length;
      result.errors.push({
        chunkIndex,
        startRow: i + 1,
        endRow: i + chunk.length,
        message: errorMessage,
      });
    }

    progress.processed += chunk.length;
    i += chunk.length;
    onProgress?.({ ...progress });
  }

  result.succeeded = progress.succeeded;
  result.failed = progress.failed;
  return result;
}

/**
 * Generate error report as CSV string
 */
export function generateErrorReportCSV(
  errors: BatchImportResult['errors'],
  failedRows?: Array<{ row: number; sku: string; name: string; errors: string[] }>,
): string {
  const BOM = '\uFEFF';
  const lines = ['Linha;SKU;Nome;Erro'];

  if (failedRows?.length) {
    for (const r of failedRows) {
      lines.push(`${r.row};${r.sku || ''};${r.name || ''};${r.errors.join(' | ')}`);
    }
  }

  if (errors.length) {
    for (const e of errors) {
      lines.push(`${e.startRow}-${e.endRow};;Chunk;${e.message}`);
    }
  }

  return BOM + lines.join('\n');
}
