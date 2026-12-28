/**
 * Item fora do catálogo: formas que o banco devolve e o que a linha do orçamento guarda.
 * O custo nunca entra na linha: ela vai para o rascunho local e para a proposta.
 */
import { z } from 'zod';

export type PriceStatus = 'a_confirmar' | 'firme';

export const COST_UNITS = ['peca', 'duzia', 'cento', 'milheiro', 'lote'] as const;
export type CostUnit = (typeof COST_UNITS)[number];

export const COST_UNIT_LABELS: Record<CostUnit, string> = {
  cento: 'por cento (100)',
  duzia: 'por dúzia',
  lote: 'pelo lote',
  milheiro: 'por milheiro (1.000)',
  peca: 'por peça',
};

/** O que vai junto do pedido de cotação, depois que o orçamento é salvo. */
export interface QuoteRequestData {
  crm_supplier_id?: string | null;
  note?: string | null;
  photo_path?: string | null;
  supplier_name?: string | null;
}

export interface SourcedItemFields {
  sourced_item_id?: string | null;
  sourced_cost_id?: string | null;
  price_status?: PriceStatus | null;
  /** Só na tela, até o orçamento ser salvo. */
  quote_request?: QuoteRequestData;
}

const amount = z.union([z.number(), z.string()]).transform(Number);

export const lookalikeSchema = z.object({
  product_id: z.string(),
  name: z.string(),
  sku: z.string().nullish(),
  sale_price: amount.nullish(),
  image_url: z.string().nullish(),
  stock_quantity: amount.nullish(),
});
export type Lookalike = z.infer<typeof lookalikeSchema>;

export const saveResultSchema = z.object({
  sourced_item_id: z.string(),
  sourced_cost_id: z.string().nullish(),
  name: z.string(),
  price_status: z.enum(['a_confirmar', 'firme']),
  unit_price: amount.nullish(),
  motivo: z.string().nullish(),
  pede_foto: z.boolean().nullish(),
  faixa_de_venda: z.object({ de: amount, ate: amount }).nullish(),
  foto_repetida: z.boolean().nullish(),
});
export type SaveResult = z.infer<typeof saveResultSchema>;

export interface SourcedItemCost {
  cost: number;
  unit: CostUnit;
  piecesPerUnit: number | null;
  engravingIncluded: boolean;
  freightIncluded: boolean;
  ipiIncluded: boolean;
}

export interface SourcedItemInput {
  organizationId: string;
  name: string;
  quantity: number;
  catalogProductId?: string | null;
  categoryId?: string | null;
  crmSupplierId?: string | null;
  supplierName?: string | null;
  photoPath?: string | null;
  note?: string | null;
  /** Linha já salva: o banco reaproveita a cotação que ela tem. */
  quoteItemId?: string | null;
  /** Só de quem `fn_pode_informar_custo()` libera. */
  cost?: SourcedItemCost | null;
}

export const quotationRequestSchema = z.object({
  quote_item_id: z.string(),
  revision: z.number(),
  status: z.enum(['aberta', 'cancelada', 'respondida', 'sem_fornecedor']),
  quantity: z.number(),
  respond_by: z.string().nullish(),
  reason: z.string().nullish(),
});
export type QuotationRequest = z.infer<typeof quotationRequestSchema>;

export const storedSourcedSchema = z.object({
  id: z.string(),
  sourced_item_id: z.string().nullish(),
  sourced_cost_id: z.string().nullish(),
  price_status: z.enum(['a_confirmar', 'firme']).nullish(),
});

export const storedCostSchema = z.object({
  source: z.enum(['compras', 'vendedor']),
  entered_cost: amount,
  unit: z.enum(COST_UNITS),
  pieces_per_unit: z.number(),
  crm_supplier_id: z.string().nullish(),
  supplier_name: z.string().nullish(),
  photo_path: z.string().nullish(),
  engraving_included: z.boolean().nullish(),
  freight_included: z.boolean().nullish(),
  ipi_included: z.boolean().nullish(),
  note: z.string().nullish(),
});
export type StoredCost = z.infer<typeof storedCostSchema>;
