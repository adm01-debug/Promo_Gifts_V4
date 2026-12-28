import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoryPrintAreasPanel } from '../CategoryPrintAreasPanel';

const db = vi.hoisted(() => ({ insert: vi.fn(), update: vi.fn() }));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: async (q: { operation: string; data?: unknown }) => {
    if (q.operation === 'insert') db.insert(q.data);
    if (q.operation === 'update') db.update(q.data);
    const row = {
      id: 'a1',
      location_code: 'LADO-A',
      location_name: 'Lado A',
      location_order: 1,
      max_width: 5,
      max_height: 3,
      ativo: true,
    };
    return { records: [row], count: 1 };
  },
}));

function montar() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CategoryPrintAreasPanel categoryId="c1" />
    </QueryClientProvider>,
  );
}

describe('CategoryPrintAreasPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('cria um local na categoria, aceitando vírgula nas medidas', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Novo local' }));
    const preencher = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    preencher('Código do local', 'LADO-B');
    preencher('Nome do local', 'Lado B');
    preencher('Largura máxima', '4,5');
    preencher('Altura máxima', '2');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(db.insert).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: 'c1', location_code: 'LADO-B', max_width: 4.5 }),
      ),
    );
  });

  it('desativa o local em vez de excluir', async () => {
    montar();
    fireEvent.click(await screen.findByRole('switch', { name: 'Ativo: Lado A' }));

    await waitFor(() => expect(db.update).toHaveBeenCalledWith({ ativo: false }));
    expect(screen.queryByRole('button', { name: /excluir/i })).toBeNull();
  });
});
