/**
 * Chamadas do item fora do catálogo. Sem a migration no banco, as leituras devolvem vazio e a
 * tela do vendedor não aparece. Nada aqui é registrado em log: o pedido pode levar o custo.
 */
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { untypedFrom, untypedRpc } from '@/lib/supabase-untyped';
import { SourcedItemError, toSourcedItemError } from './messages';
import {
  lookalikeSchema,
  quotationRequestSchema,
  saveResultSchema,
  storedCostSchema,
  storedSourcedSchema,
  type Lookalike,
  type QuotationRequest,
  type QuoteRequestData,
  type SaveResult,
  type SourcedItemInput,
  type StoredCost,
} from './types';

const MISSING_CODES = ['42703', '42883', '42P01', 'PGRST202', 'PGRST204', 'PGRST205'];

export const isMissingInDatabase = (error: { code?: string }): boolean =>
  MISSING_CODES.includes(error.code ?? '');

export const PHOTO_BUCKET = 'cotacoes-de-item';
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const PHOTO_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/heic': 'heic',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
export const PHOTO_ACCEPT = Object.keys(PHOTO_EXTENSIONS).join(',');

function parse<T>(schema: z.ZodType<T>, data: unknown, fallback: string): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new SourcedItemError(fallback);
  return parsed.data;
}

export async function fetchManualItemMode(): Promise<string | null> {
  const { data, error } = await untypedFrom('quote_commercial_rules')
    .select('manual_item_mode')
    .maybeSingle();
  if (error) {
    if (isMissingInDatabase(error)) return null;
    throw toSourcedItemError(error, 'Não foi possível ler as regras do orçamento.');
  }
  const row = z.object({ manual_item_mode: z.string() }).safeParse(data);
  return row.success ? row.data.manual_item_mode : null;
}

/** `null` = o banco ainda não tem a função. */
export async function fetchCanInformCost(): Promise<boolean | null> {
  const { data, error } = await untypedRpc('fn_pode_informar_custo');
  if (error) {
    if (isMissingInDatabase(error)) return null;
    throw toSourcedItemError(error, 'Não foi possível conferir a sua liberação.');
  }
  return data === true;
}

export async function fetchLookalikes(name: string): Promise<Lookalike[]> {
  const fallback = 'Não foi possível procurar parecidos no catálogo.';
  const { data, error } = await untypedRpc('fn_catalogo_parecidos', { p_nome: name });
  if (error) {
    if (isMissingInDatabase(error)) return [];
    throw toSourcedItemError(error, fallback);
  }
  return parse(z.array(lookalikeSchema), data ?? [], fallback);
}

/** Envia o orçamento do fornecedor para a pasta de quem está logado; nunca substitui arquivo. */
export async function uploadSupplierPhoto(file: File, userId: string): Promise<string> {
  const extension = PHOTO_EXTENSIONS[file.type];
  if (!extension) throw new SourcedItemError('Envie uma imagem (JPG, PNG, WEBP, HEIC) ou um PDF.');
  if (file.size > PHOTO_MAX_BYTES) throw new SourcedItemError('O arquivo passa de 10 MB.');
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new SourcedItemError('Não foi possível enviar o arquivo. Tente de novo.');
  return path;
}

export async function saveSourcedItem(input: SourcedItemInput): Promise<SaveResult> {
  const fallback = 'Não foi possível salvar o item. Tente de novo.';
  const { cost } = input;
  const { data, error } = await untypedRpc('fn_item_fora_salvar', {
    p_dados: {
      organization_id: input.organizationId,
      name: input.name,
      quantity: input.quantity,
      catalog_product_id: input.catalogProductId ?? null,
      category_id: input.categoryId ?? null,
      crm_supplier_id: input.crmSupplierId ?? null,
      supplier_name: input.supplierName ?? null,
      photo_path: input.photoPath ?? null,
      quote_item_id: input.quoteItemId ?? null,
      ...(cost
        ? {
            cost: cost.cost,
            unit: cost.unit,
            pieces_per_unit: cost.piecesPerUnit,
            engraving_included: cost.engravingIncluded,
            freight_included: cost.freightIncluded,
            ipi_included: cost.ipiIncluded,
            note: input.note ?? null,
          }
        : {}),
    },
  });
  if (error) throw toSourcedItemError(error, fallback);
  return parse(saveResultSchema, data, fallback);
}

export async function requestQuotation(
  quoteItemId: string,
  request: QuoteRequestData,
): Promise<void> {
  const { error } = await untypedRpc('fn_item_fora_pedir_cotacao', {
    p_quote_item_id: quoteItemId,
    p_dados: request,
  });
  if (error) throw toSourcedItemError(error, 'Não foi possível pedir a cotação. Tente de novo.');
}

/** O último pedido de cotação de cada linha. */
export async function fetchQuotationRequests(
  quoteItemIds: string[],
): Promise<Map<string, QuotationRequest>> {
  const latest = new Map<string, QuotationRequest>();
  if (quoteItemIds.length === 0) return latest;
  const fallback = 'Não foi possível ler os pedidos de cotação.';
  const { data, error } = await untypedFrom('sourced_item_requests')
    .select('quote_item_id,revision,status,quantity,respond_by,reason')
    .in('quote_item_id', quoteItemIds);
  if (error) {
    if (isMissingInDatabase(error)) return latest;
    throw toSourcedItemError(error, fallback);
  }
  for (const row of parse(z.array(quotationRequestSchema), data ?? [], fallback)) {
    const current = latest.get(row.quote_item_id);
    if (!current || row.revision > current.revision) latest.set(row.quote_item_id, row);
  }
  return latest;
}

/**
 * Cotação anterior da própria linha, para recalcular outra quantidade. A regra de linha do banco
 * só entrega a quem a digitou e segue liberado; para os demais volta `null`.
 */
export async function fetchStoredCost(costId: string): Promise<StoredCost | null> {
  const { data, error } = await untypedFrom('sourced_item_costs')
    .select(
      'source,entered_cost,unit,pieces_per_unit,crm_supplier_id,supplier_name,photo_path,engraving_included,freight_included,ipi_included,note',
    )
    .eq('id', costId)
    .maybeSingle();
  if (error) return null;
  const row = storedCostSchema.safeParse(data);
  return row.success ? row.data : null;
}

/** O que identifica as linhas cotadas; sem as colunas no banco, vazio. */
export async function fetchStoredSourcedFields(itemIds: string[]) {
  if (itemIds.length === 0) return [];
  const fallback = 'Não foi possível ler os itens cotados do orçamento.';
  const { data, error } = await untypedFrom('quote_items')
    .select('id,sourced_item_id,sourced_cost_id,price_status')
    .in('id', itemIds)
    .not('sourced_item_id', 'is', null);
  if (error) {
    if (isMissingInDatabase(error)) return [];
    throw toSourcedItemError(error, fallback);
  }
  return parse(z.array(storedSourcedSchema), data ?? [], fallback);
}

export async function fetchSavedLines(quoteId: string) {
  const fallback = 'Não foi possível conferir os itens salvos.';
  const { data, error } = await supabase
    .from('quote_items')
    .select('id,product_sku')
    .eq('quote_id', quoteId);
  if (error) throw toSourcedItemError(error, fallback);
  return data ?? [];
}
