import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  groups: { data: [] as unknown[], error: null as unknown },
  defs: { data: [] as unknown[], error: null as unknown },
  updates: [] as Array<{ table: string; patch: unknown; id: unknown }>,
  inserts: [] as Array<{ table: string; row: unknown }>,
  usage: 0,
}));

function builder(table: string) {
  const state = { patch: undefined as unknown };
  const result = () => (table === 'attribute_groups' ? h.groups : h.defs);
  const chain: Record<string, unknown> = {};
  chain.select = (_cols?: string, opts?: { head?: boolean }) => {
    if (table === 'product_attributes' || opts?.head) {
      const c: Record<string, unknown> = {};
      c.eq = () => c;
      c.then = (res: (v: unknown) => unknown) => res({ count: h.usage, error: null });
      return c;
    }
    return chain;
  };
  chain.order = () => chain;
  chain.then = (res: (v: unknown) => unknown) => res(result());
  chain.insert = (row: unknown) => {
    h.inserts.push({ table, row });
    return Promise.resolve({ error: null });
  };
  chain.update = (patch: unknown) => {
    state.patch = patch;
    return {
      eq: (_c: string, id: unknown) => {
        h.updates.push({ table, patch, id });
        return Promise.resolve({ error: null });
      },
    };
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (t: string) => builder(t) },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AttributesManager } from '../AttributesManager';

const grupo = (over: Record<string, unknown> = {}) => ({
  id: 'g1',
  organization_id: 'o',
  name: 'Materiais',
  slug: 'materiais',
  description: null,
  icon: 'layers',
  display_order: 1,
  is_active: true,
  ...over,
});
const def = (over: Record<string, unknown> = {}) => ({
  id: 'd1',
  organization_id: 'o',
  group_id: 'g1',
  name: 'material_corpo',
  slug: 'material_corpo',
  display_name: 'Material do corpo',
  description: null,
  data_type: 'select',
  unit: null,
  possible_values: ['Aço', 'Vidro'],
  is_required: false,
  is_filterable: true,
  is_comparable: true,
  is_visible: true,
  is_searchable: false,
  display_order: 1,
  is_active: true,
  ...over,
});

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AttributesManager />
    </QueryClientProvider>,
  );
}

describe('AttributesManager', () => {
  beforeEach(() => {
    h.groups = { data: [grupo()], error: null };
    h.defs = { data: [def()], error: null };
    h.updates = [];
    h.inserts = [];
    h.usage = 0;
    vi.clearAllMocks();
  });

  it('lista grupos com suas definições', async () => {
    renderizar();
    expect(await screen.findByText('Material do corpo')).toBeTruthy();
    expect(screen.getByText('Materiais')).toBeTruthy();
    expect(screen.getByText('material_corpo')).toBeTruthy();
  });

  it('mostra estado vazio com CTA quando não há grupos', async () => {
    h.groups = { data: [], error: null };
    h.defs = { data: [], error: null };
    renderizar();
    expect(await screen.findByText('Nenhum grupo de atributos cadastrado.')).toBeTruthy();
  });

  it('mostra erro com retry', async () => {
    h.groups = { data: [], error: { message: 'x' } };
    renderizar();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Tentar novamente')).toBeTruthy();
  });

  it('desativa definição sem uso direto, sem DELETE', async () => {
    renderizar();
    fireEvent.click(await screen.findByLabelText('Ativar atributo Material do corpo'));
    await waitFor(() => expect(h.updates).toHaveLength(1));
    expect(h.updates[0]).toEqual({
      table: 'attribute_definitions',
      patch: { is_active: false },
      id: 'd1',
    });
  });

  it('pede confirmação ao desativar definição usada em produtos', async () => {
    h.usage = 5;
    renderizar();
    fireEvent.click(await screen.findByLabelText('Ativar atributo Material do corpo'));
    expect(await screen.findByText(/preenchido em 5 produto/)).toBeTruthy();
    expect(h.updates).toHaveLength(0);
  });

  it('não desativa grupo que ainda tem definições ativas', async () => {
    renderizar();
    fireEvent.click(await screen.findByLabelText('Ativar grupo Materiais'));
    expect(toast.error).toHaveBeenCalled();
    expect(h.updates).toHaveLength(0);
  });

  it('recusa criar atributo com chave duplicada', async () => {
    renderizar();
    await screen.findByText('Material do corpo');
    fireEvent.click(screen.getByText('Nova definição'));
    fireEvent.change(await screen.findByLabelText('Nome interno'), {
      target: { value: 'Material corpo' },
    });
    fireEvent.change(screen.getByLabelText('Rótulo exibido'), { target: { value: 'Outro' } });
    fireEvent.click(screen.getByText('Salvar'));
    expect(
      await screen.findByText(/Já existe um atributo com a chave "material_corpo"/),
    ).toBeTruthy();
    expect(h.inserts).toHaveLength(0);
  });
});
