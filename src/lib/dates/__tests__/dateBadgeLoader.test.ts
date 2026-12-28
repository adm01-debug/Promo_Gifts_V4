import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDateBadgeCache, loadDateBadge } from '../dateBadgeLoader';

const db = vi.hoisted(() => ({ rows: {} as Record<string, unknown[]>, queries: [] as string[] }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      db.queries.push(table);
      const b: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in']) b[m] = () => b;
      b.then = (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) =>
        Promise.resolve({ data: db.rows[table] ?? [], error: null }).then(ok, fail);
      return b;
    },
  },
}));

describe('selo de data no cartão', () => {
  beforeEach(() => {
    clearDateBadgeCache();
    db.queries = [];
  });

  it('consulta em lote e devolve só o produto da data em campanha', async () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 5);
    db.rows.v_commemorative_dates_calendar = [
      {
        id: 'd1',
        name: 'Dia do Cliente',
        slug: 'dia-do-cliente',
        date_day: soon.getDate(),
        date_month: soon.getMonth() + 1,
        campaign_start_days: 30,
        product_count: 1,
      },
    ];
    db.rows.product_commemorative_dates = [{ product_id: 'p1', commemorative_date_id: 'd1' }];

    const labels = await Promise.all([loadDateBadge('p1'), loadDateBadge('p2')]);

    expect(labels).toEqual(['Dia do Cliente', null]);
    expect(db.queries).toEqual(['v_commemorative_dates_calendar', 'product_commemorative_dates']);
  });
});
