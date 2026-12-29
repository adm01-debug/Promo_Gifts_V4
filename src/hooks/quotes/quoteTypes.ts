/**
 * quoteTypes — Tipos de domínio para orçamentos
 */
import type { QuoteStatus } from '@/types/quote';
import type { Json } from '@/integrations/supabase/types';

export interface QuoteItemPersonalization {
  id?: string;
  quote_item_id?: string;
  technique_id: string;
  technique_name?: string;
  location_code?: string;
  location_name?: string;
  colors_count?: number;
  positions_count?: number;
  area_cm2?: number;
  width_cm?: number;
  height_cm?: number;
  personalized_quantity?: number;
  setup_cost?: number;
  unit_cost?: number;
  total_cost?: number;
  notes?: string;
  /** Gravacao feita pelo fornecedor: nao e cobrada do cliente. */
  supplier_engraved?: boolean;
}
export interface QuoteItem {
  id?: string;
  quote_id?: string;
  product_id: string;
  /** Identidade canônica da variante; cor/SKU não substituem essa referência. */
  product_variant_id?: string | null;
  product_name: string;
  product_description?: string | null;
  product_sku?: string;
  product_image_url?: string;
  has_personalization?: boolean;
  personalization_config?: Json | null;
  personalization_cost?: number;
  mockup_urls?: string[];
  artwork_urls?: string[];
  quantity: number;
  unit_price: number;
  discount_percentage?: number;
  discount_amount?: number;
  subtotal?: number;
  color_name?: string;
  color_hex?: string;
  notes?: string;
  sort_order?: number;
  bitrix_product_id?: number | string | null;
  /** Origem da gravação aplicada ao item (`fornecedor` = fornecida pelo fornecedor). */
  engraving_source?: string | null;
  kit_group_id?: string | null;
  kit_name?: string | null;
  size_code?: string | null;
  gender?: string | null;
  /** Runtime-only (não persistido em quote_items). Hidratado via lookup em products
   * no fetchQuote ou populado ao adicionar o item ao orçamento. Usado para
   * "Agrupar por categoria" no card Resumo. */
  product_category_id?: string | null;
  product_category_name?: string | null;
  /** Runtime-only (não persistido em quote_items). Custo unitário do produto
   * vindo de `products.cost_price`, usado para a margem real no resumo. */
  product_cost?: number | null;
  /** ISO timestamp da última atualização do preço no catálogo externo (SSOT). Usado pelo badge "preço pode estar defasado". */
  price_updated_at?: string | null;
  /** Janela (em dias) configurada por produto para alertar preço defasado. Default 60. */
  price_freshness_threshold_days?: number | null;
  /** Timestamp em que o vendedor confirmou o preço com o fornecedor durante a montagem do orçamento. Quando preenchido, o badge de preço defasado é suprimido neste item. */
  price_confirmed_at?: string | null;
  /** Runtime-only (não persistido em quote_items). Quantidade mínima de venda do
   * fornecedor para este produto/variante; hidratado nos prefills e no seletor de
   * produto. Usado para bloquear a avanço do builder com qty abaixo do mínimo. */
  min_quantity?: number | null;
  selected_packaging_id?: string | null;
  selected_packaging_name?: string | null;
  selected_packaging_unit_cost?: number | null;
  personalizations?: QuoteItemPersonalization[];
  /** Item fora do catalogo: id da linha e do custo consultado. */
  sourced_item_id?: string | null;
  sourced_cost_id?: string | null;
  /** Preco firme ou ainda em confirmacao com o fornecedor. */
  price_status?: 'a_confirmar' | 'firme' | null;
  /** Pedido de cotacao a abrir depois que o orcamento for salvo (so na tela). */
  quote_request?: {
    crm_supplier_id?: string | null;
    note?: string | null;
    photo_path?: string | null;
    supplier_name?: string | null;
  };
}

export interface Quote {
  id?: string;
  quote_number?: string;
  client_id?: string;
  contact_id?: string;
  client_name?: string;
  client_email?: string;
  client_phone?: string;
  client_company?: string;
  client_cnpj?: string;
  seller_id?: string;
  status: QuoteStatus;
  subtotal: number;
  discount_percent: number;
  discount_amount: number;
  total: number;
  notes?: string;
  payment_method?: string;
  payment_terms?: string;
  delivery_time?: string;
  shipping_method?: string;
  shipping_type?: string;
  shipping_cost?: number;
  /** Plano de volumes do frete calculado (objeto StoredFreightPlan com version). NULL = sem plano. */
  freight_plan?: Json | null;
  /** Escolha do vendedor: 'misturar' | 'separar'. NULL = sem escolha. */
  freight_mix_mode?: string | null;
  /** true = o bloco de volumes aparece para o cliente no PDF/proposta. */
  show_freight_plan_to_client?: boolean;
  /** Prazo de produção em dias úteis: calculado pelo card "Prazo de produção" ou ajustado pelo vendedor. */
  estimated_delivery_days?: number | null;
  /** Margem de negociação interna 0–50% (default 0). Infla o subtotal apresentado para criar margem psicológica de desconto. NUNCA exposto ao cliente. */
  negotiation_markup_percent?: number;
  /** Subtotal real (sem markup). Calculado pelo trigger; somente leitura. */
  real_subtotal?: number;
  /** Desconto efetivo real vs real_subtotal (validado contra alçada). Somente leitura. */
  real_discount_percent?: number;
  internal_notes?: string;
  valid_until?: string;
  bitrix_deal_id?: string;
  bitrix_quote_id?: string;
  synced_to_bitrix?: boolean;
  synced_at?: string;
  /** Negócio do CRM interno (substituto do Bitrix24). */
  crm_deal_id?: string;
  crm_synced_at?: string;
  client_response?: string;
  client_response_at?: string;
  client_response_notes?: string;
  created_at?: string;
  updated_at?: string;
  /** Versão de concorrência — incrementado pelo trigger em cada UPDATE. Usado pelo optimistic lock server-side. */
  version?: number;
  items?: QuoteItem[];
  /**
   * Espelho da última `discount_approval_requests` deste orçamento.
   * Coluna real em `quotes`, mantida pelo trigger `trg_sync_quote_dar` (DAR → quotes).
   * Domínio idêntico ao CHECK de `discount_approval_requests.status`.
   */
  discount_approval_status?: 'approved' | 'expired' | 'pending' | 'rejected' | null;
  /** ISO timestamp da última resposta de aprovação de desconto (espelho do DAR). */
  discount_approved_at?: string | null;
}

export interface PersonalizationTechnique {
  id: string;
  name: string;
  description?: string;
  code?: string;
  min_quantity?: number;
  setup_cost?: number;
  unit_cost?: number;
  estimated_days?: number;
  is_active?: boolean;
}
