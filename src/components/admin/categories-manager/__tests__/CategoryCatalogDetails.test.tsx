import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CategoryCatalogDetails } from '../CategoryCatalogDetails';

const mocks = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>> }));

vi.mock('@/integrations/supabase/client', () => {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    then: (resolve: (r: unknown) => unknown) => resolve({ data: mocks.rows, error: null }),
  };
  return { supabase: { from: () => builder } };
});

const row = (chave: string, valor: string | null) => ({
  id: chave,
  attribute_key: chave,
  attribute_value: valor,
  is_filterable: false,
});

async function renderAtributos(rows: Array<Record<string, unknown>>) {
  mocks.rows = rows;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <CategoryCatalogDetails categoryId="cat-1" />
    </QueryClientProvider>,
  );
  const itens = await screen.findAllByRole('listitem');
  return itens.map((li) => Array.from(li.children, (c) => c.textContent).join(' | '));
}

describe('CategoryCatalogDetails — atributos legíveis', () => {
  beforeEach(() => {
    mocks.rows = [];
  });

  it('mostra rótulo em português e lista JSON separada por vírgula', async () => {
    expect(
      await renderAtributos([
        row('publico_alvo', '["masculino","feminino","unissex"]'),
        row('min_quantity', '50'),
      ]),
    ).toEqual(['Público-alvo | masculino, feminino, unissex', 'Quantidade mínima | 50']);
  });

  it('mostra Sim/Não em booleano e avisa quando o valor não foi informado', async () => {
    expect(
      await renderAtributos([
        row('tem_post_it', 'true'),
        row('anti_vazamento', 'false'),
        row('inclui_caneta', null),
      ]),
    ).toEqual(['Tem post-it | Sim', 'Antivazamento | Não', 'Inclui caneta | Não informado']);
  });

  it('chave sem rótulo cadastrado perde o sublinhado; texto que não é JSON fica como está', async () => {
    expect(await renderAtributos([row('cor_do_forro', '[sob consulta')])).toEqual([
      'Cor do forro | [sob consulta',
    ]);
  });
});
