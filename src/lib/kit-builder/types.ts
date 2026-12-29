/**
 * Kit Builder Types
 * Tipos para o sistema de montagem de kits de brindes
 */
import { mmToCm as freightMmToCm } from '@/lib/freight/units';

// ============================================
// TIPOS BASE
// ============================================

/** Tipo de kit suportado */
export type KitType = 'montado' | 'original' | 'simples';

export interface KitBox {
  id: string;
  name: string;
  sku: string;
  imageUrl: string | null;
  price: number;
  /** False marks an unavailable/invalid catalog price; never a financial zero. */
  priceKnown?: boolean;
  // Dimensões internas em cm
  internalWidth: number;
  internalHeight: number;
  internalDepth: number;
  // Volume calculado
  internalVolume: number;
  /** False only when the UI is showing a non-authoritative estimate. */
  dimensionsKnown?: boolean;
  // Categoria/tipo de caixa
  boxType?: string;
  // Cor da caixa
  color?: string;
  // Material (primeiro valor — usado para exibição e para a faceta de filtro)
  material?: string;
  /** Todos os materiais do catálogo, para busca textual não perder itens com múltiplos materiais. */
  materials?: string[];
  // Acabamento comercial disponível no catálogo canônico
  finish?: string;
  // Peso em gramas
  weight?: number;
  // Peso máximo suportado em gramas (para validação)
  maxWeight?: number;
  /** Estoque do catálogo no momento da carga; ausente = desconhecido. */
  stock?: number;
}

export interface KitItem {
  id: string;
  /**
   * Stable identifier for one line in a kit. A product can legitimately occur
   * more than once when different variants are selected, therefore `id` alone
   * is not a safe key for UI actions, personalization or persistence.
   *
   * Older JSON snapshots do not contain this field; `getKitItemLineId` keeps
   * them readable and the builder normalizes them on hydration.
   */
  lineId?: string;
  name: string;
  sku: string;
  imageUrl: string | null;
  price: number;
  /** False marks an unavailable/invalid catalog price; never a financial zero. */
  priceKnown?: boolean;
  // Dimensões do item em cm (convertidas de mm se necessário)
  width: number;
  height: number;
  depth: number;
  // Volume calculado
  volume: number;
  /** False only when the UI is showing a non-authoritative estimate. */
  dimensionsKnown?: boolean;
  // Peso em gramas
  weight?: number;
  /**
   * Estoque agregado (soma das variantes ativas) no momento em que o
   * catálogo foi carregado. `null` = desconhecido (produto sem variante
   * ativa encontrada ou consulta ainda não resolvida); `0` = variantes
   * encontradas, mas sem estoque. As duas coisas nunca podem ser
   * confundidas — ver `useKitStockValidation.evaluateKitStock`.
   */
  stock?: number | null;
  // Categoria do item
  category?: string;
  /** Etiquetas do catálogo, usadas só na busca de itens. */
  tags?: string[];
  // Material do item
  material?: string;
  // Cor selecionada
  selectedColor?: {
    name: string;
    hex?: string;
  };
  /** Canonical variant selected for stock, SKU and quote validation. */
  selectedVariantId?: string;
  // Tamanho selecionado
  selectedSize?: string;
  // Quantidade no kit
  quantity: number;
  // Flags de composição (do product_kit_components)
  isOptional?: boolean;
  isReplaceable?: boolean;
  isPackaging?: boolean;
  allowsPersonalization?: boolean;
  // Notas de personalização
  personalizationNotes?: string;
  // Variantes permitidas para troca
  allowedVariantIds?: string[];
  /**
   * The product itself has colour/size variants in the catalog (`products.colors`).
   * Used to offer the variant selector when the composition carries no
   * `allowed_variant_ids`, which is the normal case in production.
   */
  hasVariantOptions?: boolean;
  // Personalização configurada
  personalization?: KitItemPersonalization;
}

export interface KitItemPersonalization {
  enabled: boolean;
  techniqueId?: string;
  techniqueName?: string;
  techniqueCode?: string;
  colors?: number;
  width?: number;
  height?: number;
  /** Stable code returned by the customization catalog for the application area. */
  positionCode?: string;
  /** Human-readable application area. Kept separately from `position` for legacy snapshots. */
  positionName?: string;
  /**
   * Posição da arte na face do produto, em % (0–100), como a edge `generate-mockup`
   * consome (`positionX`/`positionY`). Sem valor, a arte fica no centro (50/50).
   * Antes o mockup aprovava sempre no centro, ignorando o local escolhido pelo
   * vendedor; agora a posição escolhida vai no payload e no registro do mockup.
   */
  artPositionX?: number;
  artPositionY?: number;
  /** @deprecated Legacy display-only area name; use positionCode/positionName for new writes. */
  position?: string;
  /**
   * Optional artwork uploaded by the user for this exact kit line. The image is
   * a source asset for the commercial review; visual previews remain indicative
   * until the production team approves the application area.
   */
  artworkUrl?: string;
  /** Render generated by the mockup service for this exact configuration. */
  generatedMockupUrl?: string;
  /** Palette selected for the artwork, distinct from the billable color count. */
  artworkColors?: string[];
  /** Unit sale price returned by the pricing RPC for `pricedQuantity`. */
  estimatedPrice?: number;
  /** Setup component returned by the pricing RPC, already including its commercial markup. */
  setupCost?: number;
  /** Authoritative amount charged for the complete priced quantity (includes minimum/setup rule). */
  totalPrice?: number;
  /** Exact quantity used by the RPC. A different quantity invalidates all persisted prices. */
  pricedQuantity?: number;
  /**
   * Medida digitada acima do máximo da técnica/área. Bloqueia a revisão do kit
   * enquanto o vendedor não corrigir; o valor usado no preço já vai limitado.
   */
  dimensionIssue?: string;
}

export interface KitPersonalization {
  box: KitItemPersonalization;
  /** Keyed by KitItem.lineId (legacy snapshots may still use the product id). */
  items: Record<string, KitItemPersonalization>;
}

/**
 * Derives the canonical key for an item line without requiring a migration of
 * already persisted drafts.  A product and each selected variant are separate
 * composition lines; the base product is explicitly represented as `base`.
 */
export function getKitItemLineId(
  item: Pick<KitItem, 'id' | 'lineId' | 'selectedVariantId'>,
): string {
  return item.lineId || `${item.id}:${item.selectedVariantId || 'base'}`;
}

/** Returns a persisted-ready item with a deterministic line key. */
export function normalizeKitItemLine(item: KitItem): KitItem {
  const lineId = getKitItemLineId(item);
  return item.lineId === lineId ? item : { ...item, lineId };
}

// ============================================
// ESTADO DO KIT
// ============================================

export interface KitIdentity {
  color: string; // hex
  icon: string; // lucide icon name
  tag?: string; // free text label
  description?: string;
  isFavorite?: boolean;
}

/** How the kit was initiated in this session. Not persisted to DB yet. */
export type KitOrigin = 'ai' | 'manual' | 'template';

export interface KitState {
  name: string;
  kitType: KitType;
  /** Session-only: how the kit was started. Undefined for loaded drafts. */
  origin?: KitOrigin;
  box: KitBox | null;
  items: KitItem[];
  personalization: KitPersonalization;
  identity?: KitIdentity;
  /** Free-text notes for the quote team, entered on the review step. */
  notes?: string;
  // Volumes
  totalItemsVolume: number;
  availableVolume: number;
  volumeUsagePercent: number;
  // Peso total em gramas
  totalWeight: number;
  // Preços
  boxPrice: number;
  itemsPrice: number;
  personalizationPrice: number;
  totalPrice: number;
  // Status
  isValid: boolean;
  validationErrors: string[];
  /**
   * Mesmas pendências de `validationErrors`, tipadas (categoria + destino de
   * correção). Opcional para não quebrar estados montados fora do builder.
   */
  validationIssues?: KitValidationIssue[];
}

/** Categoria de uma pendência que impede revisar/orçar o kit. */
export type KitValidationCategory = 'cadastral' | 'financeira' | 'fisica' | 'personalizacao';

/** Passo do builder onde a pendência é corrigida. */
export type KitValidationTarget = 'box' | 'items' | 'personalization';

export type KitValidationCode =
  | 'box_dimensions_unknown'
  | 'box_missing'
  | 'item_dimensions_unknown'
  | 'item_incompatible'
  | 'items_missing'
  | 'kit_name_missing'
  | 'personalization_dimension_exceeded'
  | 'personalization_incomplete'
  | 'personalization_price_pending'
  | 'price_unknown'
  | 'volume_exceeded'
  | 'weight_exceeded';

export interface KitValidationIssue {
  code: KitValidationCode;
  category: KitValidationCategory;
  message: string;
  target: KitValidationTarget;
  /** Linha da composição envolvida, quando a pendência é de um item. */
  lineId?: string;
}

// ============================================
// COMPATIBILIDADE
// ============================================

export interface CompatibilityResult {
  fits: boolean;
  /**
   * `verified` is reserved for a single item or a composition for which this
   * client could construct a non-overlapping placement.  A volume-only check
   * is useful for ranking, but it must never be presented as a packing proof.
   */
  confidence?: 'estimated' | 'unknown' | 'verified';
  reason?: string;
  volumeAfterAdd?: number;
  percentAfterAdd?: number;
}

// ============================================
// WIZARD
// ============================================

export type KitBuilderStep = 'box' | 'items' | 'personalization' | 'summary';

/**
 * The same editor supports two intentional journeys.  This belongs to the
 * client state for now because existing custom_kits snapshots do not have a
 * dedicated journey column; it must never be inferred from the current step.
 */
export type KitBuilderFlow = 'box-first' | 'items-first';

export interface KitBuilderWizardState {
  currentStep: KitBuilderStep;
  completedSteps: KitBuilderStep[];
  canProceed: boolean;
  flow: KitBuilderFlow;
}

// ============================================
// ASSISTENTE DE COMPOSIÇÃO
// ============================================

/** Semantic constraints returned by the AI. Catalog facts are resolved locally. */
export interface KitAISuggestionBrief {
  kit_type: KitType;
  box_keywords: string[];
  item_keywords: string[];
  target_price_brl: { min: number; max: number };
  narrative: string;
  /** Nome vendável devolvido pelo provedor (etapa 17). Sem ele, mantém o fallback "Kit sugerido N". */
  title?: string;
  description?: string;
  style_tag?: string;
}

/** A deterministic proposal built exclusively from canonical catalog rows. */
export interface KitAIComposition {
  id: string;
  name: string;
  narrative: string;
  description?: string;
  styleTag?: string;
  kitType: KitType;
  box: KitBox;
  items: KitItem[];
  unitPrice: number;
  fitStatus: 'compatible' | 'inconclusive';
}

// ============================================
// FILTROS
// ============================================

export interface BoxFilters {
  search?: string;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  minDepth?: number;
  maxDepth?: number;
  minPrice?: number;
  maxPrice?: number;
  boxType?: string;
  /** Multi-seleção — uma caixa passa se o material dela estiver em qualquer posição da lista. */
  material?: string[];
  finish?: string;
  closure?: string;
}

export interface ItemFilters {
  search?: string;
  category?: string;
  material?: string;
  minPrice?: number;
  maxPrice?: number;
  maxVolume?: number;
  onlyFitting?: boolean;
  onlyMeasured?: boolean;
  onlyPersonalizable?: boolean;
  sort?: 'name' | 'price-asc' | 'price-desc' | 'relevance';
}

// ============================================
// PRODUTO EXTERNO (para conversão)
// ============================================

/** Material object from the external DB */
interface ExternalMaterialEntry {
  name?: string;
  material?: string;
  [key: string]: unknown;
}

/** Color variation from the external DB */
interface ExternalColorEntry {
  color_name?: string;
  color_hex?: string;
  color_code?: string;
  [key: string]: unknown;
}

export interface ExternalProductForKit {
  id: string;
  name: string;
  sku: string;
  sale_price?: number | null;
  image_url: string | null;
  primary_image_url: string | null;
  images?: string[] | null;
  dimensions?:
    | string
    | {
        width_cm?: number;
        height_cm?: number;
        length_cm?: number;
        diameter_cm?: number;
        shape_type?: string;
      }
    | null;
  category_id?: string | null;
  category_name?: string | null;
  tags?: string[] | null;
  colors?: ExternalColorEntry[] | null;
  materials?: (ExternalMaterialEntry | string)[] | null;
  // Tipo do produto (product, packaging, etc.)
  product_type?: string | null;
  // Peso em gramas
  weight_g?: number | null;
  // Material legado
  material?: string | null;
  // Dimensões em mm (compatibilidade)
  length_mm?: number | null;
  width_mm?: number | null;
  height_mm?: number | null;
  /** Capacidade em ml (squeeze, caneca). Serve só para barrar ml lido como cm. */
  capacity_ml?: number | null;
  // Dimensões diretas em cm
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  // Campos específicos para caixas
  box_length_cm?: number | null;
  box_width_cm?: number | null;
  box_height_cm?: number | null;
  // Peso da embalagem vazia em kg. Não é carga útil: não vira `maxWeight`.
  box_weight_kg?: number | null;
  stock_quantity?: number | null;
  internal_length_cm?: number | null;
  internal_width_cm?: number | null;
  internal_height_cm?: number | null;
  is_box?: boolean;
  is_kit?: boolean;
  packing_classification?: string | null;
  packing_type?: string | null;
  packaging_finish?: string | null;
  // Composição de kit
  allows_personalization?: boolean;
  personalization_notes?: string | null;
  is_optional?: boolean;
  is_replaceable?: boolean;
  allowed_variant_ids?: string[] | null;
}

// ============================================
// CONVERSÃO mm → cm
// ============================================

export function mmToCm(mm: number | null | undefined): number | null {
  // Conversao unica do sistema (`lib/freight/units`); no kit, zero e "sem medida".
  const cm = freightMmToCm(mm);
  return cm ? cm : null;
}
