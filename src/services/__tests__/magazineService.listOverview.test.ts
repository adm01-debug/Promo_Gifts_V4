import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  itemSelects: [] as string[],
  itemBatches: [] as string[][],
}));

const magazineRows = [
  {
    id: 'mag-1',
    owner_id: 'owner-1',
    organization_id: null,
    title: 'Revista 1',
    subtitle: '',
    template_id: 'editorial-vogue',
    branding: {},
    content_settings: {},
    page_order: null,
    status: 'draft',
    public_token: null,
    published_at: null,
    archived_at: null,
    view_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    deleted_at: null,
    edit_version: 0,
  },
  {
    id: 'mag-2',
    owner_id: 'owner-1',
    organization_id: null,
    title: 'Revista 2',
    subtitle: '',
    template_id: 'editorial-vogue',
    branding: {},
    content_settings: {},
    page_order: null,
    status: 'published',
    public_token: 'tok-2',
    published_at: '2026-01-02T00:00:00Z',
    archived_at: null,
    view_count: 3,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    deleted_at: null,
    edit_version: 1,
  },
];

const itemRows = [
  { id: 'item-1', magazine_id: 'mag-1' },
  { id: 'item-2', magazine_id: 'mag-1' },
  { id: 'item-3', magazine_id: 'mag-2' },
];

vi.mock('@/integrations/supabase/magazine-schema', () => ({
  magazineDb: {
    from: (table: string) => {
      const query: Record<string, unknown> = {};
      for (const method of ['eq', 'is', 'order']) query[method] = () => query;
      query.select = (columns: string) => {
        if (table === 'magazine_items') state.itemSelects.push(columns);
        return query;
      };
      query.in = (_column: string, values: string[]) => {
        if (table === 'magazine_items') state.itemBatches.push(values);
        return query;
      };
      query.range = (from: number, to: number) => {
        if (table === 'magazines') {
          return Promise.resolve({ data: magazineRows.slice(from, to + 1), error: null });
        }
        const batch = state.itemBatches[state.itemBatches.length - 1] ?? [];
        const rows = itemRows.filter((row) => batch.includes(row.magazine_id));
        return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
      };
      return query;
    },
  },
}));

describe('magazineService.listOverview', () => {
  it('entrega as capas sem baixar os itens das revistas', async () => {
    state.itemSelects.length = 0;
    state.itemBatches.length = 0;
    const { magazineService } = await import('../magazineService');
    const magazines = await magazineService.listOverview('owner-1');
    expect(magazines.map((m) => m.id)).toEqual(['mag-1', 'mag-2']);
    expect(magazines.every((m) => m.items.length === 0)).toBe(true);
    expect(state.itemBatches).toHaveLength(0);
  });
});

describe('magazineService.countItemsByMagazine', () => {
  it('conta os itens trazendo apenas a coluna magazine_id', async () => {
    state.itemSelects.length = 0;
    state.itemBatches.length = 0;
    const { magazineService } = await import('../magazineService');
    const counts = await magazineService.countItemsByMagazine(['mag-1', 'mag-2']);
    expect(counts.get('mag-1')).toBe(2);
    expect(counts.get('mag-2')).toBe(1);
    expect(state.itemSelects).toEqual(['magazine_id']);
    expect(state.itemBatches).toEqual([['mag-1', 'mag-2']]);
  });

  it('não consulta o banco quando não há revistas', async () => {
    state.itemBatches.length = 0;
    const { magazineService } = await import('../magazineService');
    const counts = await magazineService.countItemsByMagazine([]);
    expect(counts.size).toBe(0);
    expect(state.itemBatches).toHaveLength(0);
  });
});
