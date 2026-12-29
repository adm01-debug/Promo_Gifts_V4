import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ramoAtividadeService } from '../ramoAtividadeService';

const { rows, insert, remove } = vi.hoisted(() => ({
  rows: vi.fn(),
  insert: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        eq: () => query,
        order: () => query,
        then: (ok: (value: unknown) => unknown) => Promise.resolve(rows(table)).then(ok),
      };
      return {
        select: () => query,
        insert: (data: unknown) => {
          insert(data);
          return { select: () => ({ single: () => Promise.resolve({ data, error: null }) }) };
        },
        delete: () => ({
          eq: (_column: string, id: string) => {
            remove(id);
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
  },
}));

describe('ramoAtividadeService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('descarta segmento cujo ramo não está ativo', async () => {
    rows.mockImplementation((table: string) =>
      table === 'ramo_atividade'
        ? { data: [{ id: 'r1', nome: 'Saúde', slug: 'saude', ordem: 1 }], error: null }
        : {
            data: [
              { id: 's1', nome: 'Clínicas', slug: 'clinicas', ordem: 1, ramo_atividade_id: 'r1' },
              { id: 's2', nome: 'Órfão', slug: 'orfao', ordem: 2, ramo_atividade_id: 'r9' },
            ],
            error: null,
          },
    );

    const { segmentos, count } = await ramoAtividadeService.getSegmentosCompletos();

    expect(count).toBe(1);
    expect(segmentos[0]).toMatchObject({ segmento_id: 's1', ramo_name: 'Saúde' });
  });

  it('atualizar os ramos do produto só insere o que falta e remove o que saiu', async () => {
    rows.mockReturnValue({
      data: [
        { id: 'a1', ramo_atividade_filho_id: 's1' },
        { id: 'a2', ramo_atividade_filho_id: 's2' },
      ],
      error: null,
    });

    await ramoAtividadeService.updateRamosDoProduto('p1', ['s2', 's3']);

    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith({ produto_id: 'p1', ramo_atividade_filho_id: 's3' });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('a1');
  });

  it('erro do banco vira exceção', async () => {
    rows.mockReturnValue({ data: null, error: { message: 'negado' } });

    await expect(ramoAtividadeService.getRamos()).rejects.toThrow('negado');
  });
});
