/**
 * Magazine — Tipos SSOT do módulo de criação de revistas de produtos.
 *
 * v2: persistência no BD Gold (doufsxqlfjyuvxuezpln) via magazines/magazine_items.
 * FIX C7 (auditoria): 'archived' adicionado — o BD arquiva rascunhos antigos
 * automaticamente via cron (magazine_auto_archive_stale_drafts), e o front
 * precisa reconhecer esse status sem quebrar a renderização.
 */

import { z } from 'zod';
import type { Product, ProductColor } from '@/types/product-catalog';

export type MagazineTemplateId =
  | 'catalog-giftset'
  | 'catalog-grid-2x3'
  | 'catalog-grid-3x3'
  | 'catalog-list'
  | 'corporate-executive'
  | 'corporate-hero'
  | 'corporate-split'
  | 'editorial-hero-grid'
  | 'editorial-magazine'
  | 'editorial-manifesto'
  | 'editorial-mono'
  | 'editorial-vogue';

/**
 * Categoria semântica da revista — usada pelo SidebarChrome e PageNumberBadge
 * para colorir consistentemente todas as páginas internas. Sistema inspirado
 * no TOC do catálogo Abreez 2026.
 */
export const MAGAZINE_CATEGORIES = [
  'awards',
  'bags',
  'clocks',
  'customized',
  'drinkwares',
  'general',
  'giftsets',
  'id',
  'packaging',
  'pins',
  'signs',
  'stationery',
  'technology',
  'wearables',
] as const;

export type MagazineCategory = (typeof MAGAZINE_CATEGORIES)[number];

export type MagazineTemplateFamily = 'catalog' | 'corporate' | 'editorial';

export interface MagazineTemplateMeta {
  id: MagazineTemplateId;
  name: string;
  family: MagazineTemplateFamily;
  description: string;
  productsPerPage: number;
  /** Fonte Google recomendada para o corpo da revista (heading + body). */
  fonts: { heading: string; body: string };
  /** Paleta padrão (sobreescrita pelas cores do cliente quando presentes). */
  defaultColors: { primary: string; secondary: string; text: string };
  /** Estilo visual em uma frase — exibido no inspector da galeria. */
  visualStyle?: string;
  /** Público-alvo sugerido — exibido no inspector da galeria. */
  audience?: string;
  /** Principais características do layout (3–5 itens). */
  features?: string[];
  /** Casos de uso ideais (chips). */
  useCases?: string[];
}

/** Toggles de conteúdo — quais campos do produto entram na página. */
export interface MagazineContentSettings {
  showPrice: boolean;
  showCode: boolean;
  showPersonalization: boolean;
  showDescription: boolean;
  showDimensions: boolean;
  showMaterials: boolean;
  showColors: boolean;
  /** Agrupar produtos por categoria com quebra de seção. */
  groupByCategory: boolean;
  /** Texto de introdução opcional (exibido antes dos produtos). */
  introText?: string;
  /** Texto de fechamento opcional (exibido após os produtos). */
  closingText?: string;
}

/**
 * Validação só-observabilidade do JSONB `content_settings`/`overrides`
 * (nunca bloqueia a leitura — ver magazineService.ts rowToMagazine/rowToItem).
 * `.partial()` porque o valor persistido é um override esparso, mergeado com
 * DEFAULT_MAGAZINE_CONTENT na leitura — a ausência de um campo é esperada,
 * não é o sinal que queremos logar.
 */
export const magazineContentSettingsSchema: z.ZodType<Partial<MagazineContentSettings>> = z
  .object({
    showPrice: z.boolean(),
    showCode: z.boolean(),
    showPersonalization: z.boolean(),
    showDescription: z.boolean(),
    showDimensions: z.boolean(),
    showMaterials: z.boolean(),
    showColors: z.boolean(),
    groupByCategory: z.boolean(),
    introText: z.string(),
    closingText: z.string(),
  })
  .partial()
  .passthrough();

export interface MagazineClientBranding {
  clientName: string | null;
  clientLogoUrl: string | null;
  clientCrmId: string | null;
  colors: { primary: string; secondary: string; text: string };
  /**
   * Categoria semântica da revista — colore SidebarChrome/PageNumberBadge.
   * `null` = deriva da primeira categoria de produto encontrada (fallback).
   */
  category: MagazineCategory | null;
}

/** Patch parcial de branding: `colors` também aceita só parte das cores. */
export type MagazineClientBrandingPatch = Partial<Omit<MagazineClientBranding, 'colors'>> & {
  colors?: Partial<MagazineClientBranding['colors']>;
};

/** Validação só-observabilidade do JSONB `branding` — mesmo motivo/uso do content settings acima. */
export const magazineClientBrandingSchema = z
  .object({
    clientName: z.string().nullable(),
    clientLogoUrl: z.string().nullable(),
    clientCrmId: z.string().nullable(),
    colors: z.object({ primary: z.string(), secondary: z.string(), text: z.string() }),
    category: z.enum(MAGAZINE_CATEGORIES).nullable(),
  })
  .partial()
  .passthrough();

/** Item da revista — 1 produto por posição, com override de variação/imagem. */
export interface MagazineItem {
  id: string;
  productId: string;
  /** Snapshot do produto (congelado na hora do add — evita quebrar se produto sair). */
  productSnapshot: MagazineProductSnapshot;
  /** Cor selecionada (nome). null = imagem principal do produto. */
  variantColorName: string | null;
  /**
   * FIX C3 (auditoria BD): position é NUMERIC no BD (não INTEGER) para permitir
   * reordenação sem violar UNIQUE(magazine_id, position) durante o rewrite.
   * Ex.: mover item da posição 3 para entre 1 e 2 → position = 1.5.
   */
  position: number;
  /** Página forçada — null = layout automático. */
  pageNumber: number | null;
  /** Override de campos por item — sobrepõe as flags globais. */
  overrides: Partial<MagazineContentSettings>;
}

/** Snapshot mínimo do produto para renderização estável. */
export interface MagazineProductSnapshot {
  id: string;
  name: string;
  sku: string;
  shortDescription: string;
  description: string | null;
  price: number;
  sale_price?: number;
  image_url: string;
  images: string[];
  colors: ProductColor[];
  category_name: string | null;
  category_id: string | null;
  materials: string[];
  hasPersonalization: boolean | null;
  dimensions?: Product['dimensions'];
}

/**
 * Validação só-observabilidade do JSONB `product_snapshot` (nunca bloqueia
 * a leitura — ver magazineService.ts rowToItem). Ao contrário dos schemas de
 * branding/content acima, este NÃO é `.partial()`: snapshot é congelado
 * inteiro no add do item, então um campo ausente (ex.: `colors`/`materials`
 * em dado legado — achado real da auditoria de 2026-09-24, PR #1899) é
 * exatamente o sinal que queremos capturar no log, não algo a tolerar.
 */
export const magazineProductSnapshotSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    sku: z.string(),
    shortDescription: z.string(),
    description: z.string().nullable(),
    price: z.number(),
    sale_price: z.number(),
    image_url: z.string(),
    images: z.array(z.string()),
    colors: z.array(
      z.object({ name: z.string(), hex: z.string(), group: z.string() }).passthrough(),
    ),
    category_name: z.string().nullable(),
    category_id: z.string().nullable(),
    materials: z.array(z.string()),
    hasPersonalization: z.boolean().nullable(),
    dimensions: z
      .object({
        height_cm: z.number().nullable(),
        width_cm: z.number().nullable(),
        length_cm: z.number().nullable(),
        diameter_cm: z.number().nullable(),
        circumference_cm: z.number().nullable(),
        weight_g: z.number().nullable(),
        capacity_ml: z.number().nullable(),
      })
      .partial()
      .passthrough(),
  })
  .partial({ sale_price: true, dimensions: true })
  .passthrough();

/** Tipos persistentes de página no formato estruturado v2. */
export type MagazineStructuredPageKind =
  | 'back-cover'
  | 'contact'
  | 'cover'
  | 'institutional'
  | 'products'
  | 'section';

/**
 * Definição persistida em `magazines.page_order`.
 * IDs de itens são referências; snapshots continuam em `magazine_items`.
 */
export interface MagazinePageDefinition {
  id: string;
  kind: MagazineStructuredPageKind;
  title?: string;
  body?: string;
  itemIds?: string[];
}

/** Envelope versionado para distinguir o modelo novo dos arrays legados. */
export interface MagazinePageOrderV2 {
  version: 2;
  pages: MagazinePageDefinition[];
}

/** Arrays numéricos antigos continuam aceitos e usam paginação automática. */
export type MagazinePageOrder = MagazinePageOrderV2 | number[] | null;

/**
 * Valida o formato persistente antes de atravessar a fronteira RPC.
 * A validação referencial dos itemIds permanece no banco, dentro do mesmo
 * lock/CAS da gravação; aqui rejeitamos estruturas impossíveis e payloads
 * legados que não sejam listas numéricas finitas.
 */
export function isValidMagazinePageOrder(value: unknown): value is MagazinePageOrder {
  if (value === null) return true;
  if (Array.isArray(value)) {
    return (
      value.length <= 200 &&
      value.every((entry) => Number.isSafeInteger(entry) && entry >= 0) &&
      new Set(value).size === value.length
    );
  }
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Partial<MagazinePageOrderV2>;
  if (candidate.version !== 2 || !Array.isArray(candidate.pages)) return false;
  if (candidate.pages.length < 2 || candidate.pages.length > 200) return false;

  const allowedKinds = new Set<MagazineStructuredPageKind>([
    'back-cover',
    'contact',
    'cover',
    'institutional',
    'products',
    'section',
  ]);
  const pageIds = new Set<string>();
  const globallyAssignedItems = new Set<string>();
  let covers = 0;
  let closings = 0;
  let assignedItems = 0;

  for (const page of candidate.pages) {
    if (!page || typeof page !== 'object') return false;
    if (Object.keys(page).some((key) => !['id', 'kind', 'title', 'body', 'itemIds'].includes(key)))
      return false;
    if (typeof page.id !== 'string' || page.id.trim().length < 1 || page.id.length > 120)
      return false;
    if (pageIds.has(page.id) || !allowedKinds.has(page.kind)) return false;
    pageIds.add(page.id);
    if (page.kind === 'cover') covers += 1;
    if (page.kind === 'contact' || page.kind === 'back-cover') closings += 1;
    if (page.title !== undefined && (typeof page.title !== 'string' || page.title.length > 120))
      return false;
    if (page.body !== undefined && (typeof page.body !== 'string' || page.body.length > 800))
      return false;
    if (page.itemIds !== undefined) {
      if (page.kind !== 'products' || !Array.isArray(page.itemIds) || page.itemIds.length > 500)
        return false;
      for (const itemId of page.itemIds) {
        if (
          typeof itemId !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId) ||
          globallyAssignedItems.has(itemId)
        )
          return false;
        globallyAssignedItems.add(itemId);
        assignedItems += 1;
        if (assignedItems > 500) return false;
      }
    }
  }

  const lastKind = candidate.pages.at(-1)?.kind;
  return (
    candidate.pages[0]?.kind === 'cover' &&
    (lastKind === 'contact' || lastKind === 'back-cover') &&
    covers === 1 &&
    closings === 1
  );
}

export interface Magazine {
  id: string;
  ownerId: string;
  organizationId: string | null;
  title: string;
  subtitle: string;
  templateId: MagazineTemplateId;
  branding: MagazineClientBranding;
  content: MagazineContentSettings;
  items: MagazineItem[];
  /** Ordem de páginas customizada; null/array legado = layout automático. */
  pageOrder: MagazinePageOrder;
  /**
   * FIX C7 (auditoria BD): 'archived' adicionado ao contrato de tipos.
   * O BD arquiva rascunhos com mais de 365 dias sem edição automaticamente
   * (cron magazine-cleanup-nightly → magazine_auto_archive_stale_drafts).
   * Trate 'archived' como somente-leitura na UI (mesmo tratamento de 'draft'
   * para renderização, mas sem permitir novas edições sem reativar).
   */
  status: 'archived' | 'draft' | 'published';
  publicToken: string | null;
  /** Read-only — managed by DB triggers/cron, not writable from the client. */
  viewCount: number;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Monotonic database CAS token. Never derive it from timestamps. */
  editVersion: number;
}

/** Página derivada pela paginação — usada pelo renderer de template. */
export interface MagazinePage {
  index: number;
  kind: MagazineStructuredPageKind;
  /** ID persistente no layout estruturado; ausente no modo automático legado. */
  pageId?: string;
  /** Título de seção (quando kind = 'section'). */
  sectionTitle?: string;
  /** Conteúdo editorial para páginas institucionais e de contato. */
  title?: string;
  body?: string;
  items: MagazineItem[];
}

export const DEFAULT_MAGAZINE_CONTENT: MagazineContentSettings = {
  showPrice: true,
  showCode: true,
  showPersonalization: true,
  showDescription: true,
  showDimensions: false,
  showMaterials: false,
  showColors: true,
  groupByCategory: false,
};

export const DEFAULT_BRANDING: MagazineClientBranding = {
  clientName: null,
  clientLogoUrl: null,
  clientCrmId: null,
  colors: {
    primary: '#2e4a3a',
    secondary: '#e86f2e',
    text: '#1a1a1a',
  },
  category: 'technology',
};

/**
 * FIX A12 (auditoria BD): limites de tamanho espelhando as CHECK constraints
 * do banco (magazines_title_len, magazines_subtitle_len, e o limite de 500
 * itens por revista/import). Use estes limites para validar no client ANTES
 * de enviar ao BD — evita round-trip desnecessário com erro 23514.
 */
export const MAGAZINE_LIMITS = {
  TITLE_MAX_LENGTH: 200,
  SUBTITLE_MAX_LENGTH: 300,
  MAX_ITEMS_PER_MAGAZINE: 500,
  MAX_BOOKMARKS_PER_DEVICE: 500,
} as const;
