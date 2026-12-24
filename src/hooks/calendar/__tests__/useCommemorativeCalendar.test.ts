import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  DATE_PAGE_SIZE,
  daysUntil,
  groupByMonth,
  isInCampaign,
  mapDate,
  mapDateProduct,
  useCommemorativeCalendar,
  useProductsByCommemorativeDate,
  type CommemorativeDate,
} from '../useCommemorativeCalendar';

const dbInvoke = vi.fn();

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: (...args: unknown[]) => dbInvoke(...args),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

type QueryLike<T> = { queryFn: () => Promise<T>; enabled?: boolean; queryKey: unknown[] };

function data(over: Partial<CommemorativeDate> = {}): CommemorativeDate {
  return {
    id: 'd1',
    name: 'Natal',
    slug: 'natal',
    dateDay: 25,
    dateMonth: 12,
    isFixedDate: true,
    variableDateRule: null,
    category: 'comercial',
    targetAudience: null,
    iconName: null,
    colorHex: '#FF0000',
    campaignStartDays: 30,
    isFeatured: true,
    formattedDate: '25/12',
    monthName: 'Dezembro',
    productCount: 3994,
    ...over,
  };
}

beforeEach(() => {
  dbInvoke.mockReset();
});

describe('mapDate', () => {
  it('traduz a linha da view, inclusive product_count como string', () => {
    const d = mapDate({
      id: 'x',
      name: 'Dia do Consumidor',
      slug: 'dia-consumidor',
      date_day: 15,
      date_month: 3,
      is_fixed_date: true,
      category: 'comercial',
      color_hex: '#FFD700',
      campaign_start_days: 15,
      formatted_date: '15/03',
      product_count: '6299',
    });
    expect(d.productCount).toBe(6299);
    expect(d.dateMonth).toBe(3);
    expect(d.isFixedDate).toBe(true);
  });
  it('aceita data movel sem dia', () => {
    const d = mapDate({ name: 'Páscoa', date_day: null, variable_date_rule: 'domingo de Páscoa' });
    expect(d.dateDay).toBeNull();
    expect(d.variableDateRule).toBe('domingo de Páscoa');
  });
});

describe('mapDateProduct', () => {
  it('achata o embed de products', () => {
    const p = mapDateProduct({
      id: 'link1',
      product_id: 'prod1',
      is_featured: true,
      relevance_score: '80',
      products: {
        id: 'prod1',
        name: 'Caneca',
        sku: 'CN-1',
        primary_image_url: 'https://x/y.jpg',
        sale_price: '19.90',
        is_active: true,
      },
    });
    expect(p.name).toBe('Caneca');
    expect(p.salePrice).toBe(19.9);
    expect(p.isFeatured).toBe(true);
    expect(p.relevanceScore).toBe(80);
  });
  it('nao quebra quando o embed vem nulo', () => {
    const p = mapDateProduct({ id: 'l2', product_id: 'p2', products: null });
    expect(p.name).toBe('Produto sem nome');
    expect(p.salePrice).toBeNull();
    expect(p.productId).toBe('p2');
  });
});

describe('daysUntil', () => {
  it('conta os dias no mesmo ano', () => {
    expect(daysUntil(data(), new Date(2026, 11, 20))).toBe(5);
  });
  it('vira o ano quando a data ja passou', () => {
    expect(daysUntil(data({ dateDay: 1, dateMonth: 1 }), new Date(2026, 11, 20))).toBe(12);
  });
  it('devolve null em data movel', () => {
    expect(daysUntil(data({ dateDay: null }), new Date(2026, 11, 20))).toBeNull();
  });
});

describe('isInCampaign', () => {
  it('entra em campanha dentro da antecedencia da data', () => {
    expect(isInCampaign(data({ campaignStartDays: 30 }), new Date(2026, 11, 20))).toBe(true);
  });
  it('fica fora quando falta mais que a antecedencia', () => {
    expect(isInCampaign(data({ campaignStartDays: 7 }), new Date(2026, 11, 1))).toBe(false);
  });
  it('usa 15 dias quando a data nao define antecedencia', () => {
    expect(isInCampaign(data({ campaignStartDays: null }), new Date(2026, 11, 15))).toBe(true);
  });
});

describe('groupByMonth', () => {
  it('monta 12 meses e ignora data sem mes', () => {
    const meses = groupByMonth([
      data({ id: 'a', dateMonth: 1 }),
      data({ id: 'b', dateMonth: 1 }),
      data({ id: 'c', dateMonth: 12 }),
      data({ id: 'd', dateMonth: null }),
    ]);
    expect(meses).toHaveLength(12);
    expect(meses[0]).toHaveLength(2);
    expect(meses[11]).toHaveLength(1);
    expect(meses.flat()).toHaveLength(3);
  });
});

describe('useCommemorativeCalendar', () => {
  it('le a view do calendario ordenada por mes e dia', async () => {
    dbInvoke.mockResolvedValue({ records: [{ id: 'a', product_count: 10 }], count: null });
    const q = useCommemorativeCalendar() as unknown as QueryLike<CommemorativeDate[]>;
    const rows = await q.queryFn();
    expect(dbInvoke).toHaveBeenCalledWith(
      expect.objectContaining({
        table: 'v_commemorative_dates_calendar',
        operation: 'select',
        orderBy: { column: 'date_month', ascending: true },
        secondaryOrderBy: { column: 'date_day', ascending: true },
      }),
    );
    expect(rows[0].productCount).toBe(10);
  });
});

describe('useProductsByCommemorativeDate', () => {
  it('fica desligado sem data selecionada', () => {
    const q = useProductsByCommemorativeDate(null, 0) as unknown as QueryLike<unknown>;
    expect(q.enabled).toBe(false);
  });
  it('pede a pagina certa com contagem exata', async () => {
    dbInvoke.mockResolvedValue({ records: [], count: 6299 });
    const q = useProductsByCommemorativeDate('d1', 2) as unknown as QueryLike<{ total: number }>;
    const res = await q.queryFn();
    expect(dbInvoke).toHaveBeenCalledWith(
      expect.objectContaining({
        table: 'product_commemorative_dates',
        filters: { commemorative_date_id: 'd1', is_active: true },
        limit: DATE_PAGE_SIZE,
        offset: 2 * DATE_PAGE_SIZE,
        countMode: 'exact',
      }),
    );
    expect(res.total).toBe(6299);
  });
});
