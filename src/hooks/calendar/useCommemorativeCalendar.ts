/**
 * Calendário de datas comemorativas e os produtos ligados a cada data.
 *
 * O banco tem 45 datas ativas e 35.005 vínculos ativos em
 * `public.product_commemorative_dates` (7.421 produtos distintos) que não
 * apareciam em tela nenhuma: o que existia era o filtro do catálogo e o widget
 * do dashboard, ambos pela edge function `commemorative-dates`, que consulta o
 * banco EXTERNO e não o SSOT.
 *
 * Aqui a leitura é direta por PostgREST no banco oficial:
 *  - grade: `public.v_commemorative_dates_calendar` (GRANT SELECT authenticated);
 *  - produtos da data: `public.product_commemorative_dates` + embed de products.
 *
 * NÃO usar `variant_commemorative_dates` nem as RPCs que dependem dela
 * (`get_variants_by_commemorative_date`, `get_commemorative_dates_by_product`):
 * a tabela tem 0 linhas.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dbInvoke } from '@/lib/db/postgrest';
import { nextMovableOccurrence } from '@/lib/dates/movableDates';

const CALENDAR_SELECT =
  'id, name, slug, date_day, date_month, is_fixed_date, variable_date_rule, category, ' +
  'target_audience, icon_name, color_hex, campaign_start_days, is_featured, formatted_date, ' +
  'month_name, product_count';

const PRODUCTS_SELECT =
  'id, product_id, is_featured, relevance_score, display_order, custom_message, ' +
  'products(id, name, sku, primary_image_url, sale_price, is_active)';

export const DATE_PAGE_SIZE = 48;

export const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export interface CommemorativeDate {
  id: string;
  name: string;
  slug: string;
  dateDay: number | null;
  dateMonth: number | null;
  isFixedDate: boolean;
  variableDateRule: string | null;
  category: string;
  targetAudience: string | null;
  iconName: string | null;
  colorHex: string | null;
  campaignStartDays: number | null;
  isFeatured: boolean;
  formattedDate: string | null;
  monthName: string | null;
  productCount: number;
}

export interface DateProduct {
  linkId: string;
  productId: string;
  name: string;
  sku: string | null;
  imageUrl: string | null;
  salePrice: number | null;
  isActive: boolean;
  isFeatured: boolean;
  relevanceScore: number;
  customMessage: string | null;
}

interface CalendarRow {
  // O PostgREST devolve null para colunas anulaveis; a view pode nao garantir
  // NOT NULL, entao os campos de texto aceitam null e o consumidor normaliza.
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  date_day?: number | null;
  date_month?: number | null;
  is_fixed_date?: boolean | null;
  variable_date_rule?: string | null;
  category?: string | null;
  target_audience?: string | null;
  icon_name?: string | null;
  color_hex?: string | null;
  campaign_start_days?: number | null;
  is_featured?: boolean | null;
  formatted_date?: string | null;
  month_name?: string | null;
  product_count?: number | string | null;
}

interface ProductLinkRow {
  id?: string;
  product_id?: string;
  is_featured?: boolean | null;
  relevance_score?: number | string | null;
  display_order?: number | string | null;
  custom_message?: string | null;
  products?: {
    id?: string;
    name?: string;
    sku?: string | null;
    primary_image_url?: string | null;
    sale_price?: number | string | null;
    is_active?: boolean | null;
  } | null;
}

function num(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

export function mapDate(row: CalendarRow, hoje: Date = new Date()): CommemorativeDate {
  const movel =
    typeof row.date_day === 'number' ? null : nextMovableOccurrence(row.slug ?? '', hoje);
  const diaMes = movel
    ? `${String(movel.getDate()).padStart(2, '0')}/${String(movel.getMonth() + 1).padStart(2, '0')}`
    : null;
  return {
    id: String(row.id ?? ''),
    name: row.name ?? 'Sem nome',
    slug: row.slug ?? '',
    dateDay: typeof row.date_day === 'number' ? row.date_day : null,
    dateMonth: movel
      ? movel.getMonth() + 1
      : typeof row.date_month === 'number'
        ? row.date_month
        : null,
    isFixedDate: row.is_fixed_date === true,
    variableDateRule: row.variable_date_rule ?? null,
    category: row.category ?? 'geral',
    targetAudience: row.target_audience ?? null,
    iconName: row.icon_name ?? null,
    colorHex: row.color_hex ?? null,
    campaignStartDays: typeof row.campaign_start_days === 'number' ? row.campaign_start_days : null,
    isFeatured: row.is_featured === true,
    formattedDate: row.formatted_date ?? diaMes,
    monthName: row.month_name ?? null,
    productCount: num(row.product_count),
  };
}

export function mapDateProduct(row: ProductLinkRow): DateProduct {
  const p = row.products ?? {};
  return {
    linkId: String(row.id ?? ''),
    productId: String(row.product_id ?? p.id ?? ''),
    name: p.name ?? 'Produto sem nome',
    sku: p.sku ?? null,
    imageUrl: p.primary_image_url ?? null,
    salePrice: p.sale_price === null || p.sale_price === undefined ? null : num(p.sale_price),
    isActive: p.is_active !== false,
    isFeatured: row.is_featured === true,
    relevanceScore: num(row.relevance_score),
    customMessage: row.custom_message ?? null,
  };
}

function proximaFixa(date: CommemorativeDate, base: Date): Date | null {
  if (date.dateDay === null || date.dateMonth === null) return null;
  const alvo = new Date(base.getFullYear(), date.dateMonth - 1, date.dateDay);
  return alvo.getTime() < base.getTime()
    ? new Date(base.getFullYear() + 1, date.dateMonth - 1, date.dateDay)
    : alvo;
}

/**
 * Dias até a data neste ano (ou no próximo, se já passou).
 * Datas móveis (sem dia no banco) seguem a regra do calendário.
 */
export function daysUntil(date: CommemorativeDate, hoje: Date): number | null {
  const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const alvo =
    date.dateDay === null ? nextMovableOccurrence(date.slug, base) : proximaFixa(date, base);
  if (!alvo) return null;
  return Math.round((alvo.getTime() - base.getTime()) / 86_400_000);
}

/** Já é hora de montar a oferta: faltam menos dias do que a antecedência da campanha. */
export function isInCampaign(date: CommemorativeDate, hoje: Date): boolean {
  const dias = daysUntil(date, hoje);
  if (dias === null) return false;
  return dias <= (date.campaignStartDays ?? 15);
}

export function groupByMonth(dates: CommemorativeDate[]): CommemorativeDate[][] {
  const meses: CommemorativeDate[][] = Array.from({ length: 12 }, () => []);
  for (const d of dates) {
    const idx = (d.dateMonth ?? 0) - 1;
    const mes = meses[idx];
    if (mes) mes.push(d);
  }
  return meses;
}

export function useCommemorativeCalendar() {
  return useQuery({
    queryKey: ['calendario-comemorativo', 'datas'],
    queryFn: async (): Promise<CommemorativeDate[]> => {
      const { records } = await dbInvoke<CalendarRow>({
        table: 'v_commemorative_dates_calendar',
        operation: 'select',
        select: CALENDAR_SELECT,
        orderBy: { column: 'date_month', ascending: true },
        secondaryOrderBy: { column: 'date_day', ascending: true },
        limit: 200,
      });
      return (records ?? []).map((r) => mapDate(r));
    },
    staleTime: 600_000,
  });
}

export interface DateProductsResult {
  products: DateProduct[];
  total: number;
}

/**
 * Produtos de uma data. Uma data chega a 6.299 vínculos, então desce em
 * páginas de 48 com contagem exata no servidor.
 */
export function useProductsByCommemorativeDate(dateId: string | null, page: number) {
  return useQuery({
    queryKey: ['calendario-comemorativo', 'produtos', dateId, page],
    enabled: dateId !== null && dateId !== '',
    queryFn: async (): Promise<DateProductsResult> => {
      const { records, count } = await dbInvoke<ProductLinkRow>({
        table: 'product_commemorative_dates',
        operation: 'select',
        select: PRODUCTS_SELECT,
        filters: { commemorative_date_id: dateId, is_active: true },
        orderBy: { column: 'relevance_score', ascending: false },
        secondaryOrderBy: { column: 'id', ascending: true },
        limit: DATE_PAGE_SIZE,
        offset: page * DATE_PAGE_SIZE,
        countMode: 'exact',
      });
      return { products: (records ?? []).map(mapDateProduct), total: count ?? 0 };
    },
    staleTime: 300_000,
  });
}

/** Datas com produto, em campanha, ordenadas pela mais próxima — para o topo da tela. */
export function useCampaignHighlights(dates: CommemorativeDate[] | undefined, hoje: Date) {
  return useMemo(() => {
    const lista = (dates ?? []).filter((d) => d.productCount > 0 && isInCampaign(d, hoje));
    return lista
      .map((d) => ({ date: d, dias: daysUntil(d, hoje) ?? 999 }))
      .sort((a, b) => a.dias - b.dias)
      .slice(0, 4);
  }, [dates, hoje]);
}
