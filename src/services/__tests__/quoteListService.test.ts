import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchTodosOrcamentos } from '../quoteListService';

const recentes = vi.hoisted(() => vi.fn());
const range = vi.hoisted(() => vi.fn());
const eq = vi.hoisted(() => vi.fn());

vi.mock('@/services/quoteService', () => ({ quoteService: { fetchQuotes: recentes } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      let inicio = 0;
      let fim = 0;
      const consulta = {
        select: () => consulta,
        order: () => consulta,
        eq: (...args: unknown[]) => {
          eq(...args);
          return consulta;
        },
        range: (de: number, ate: number) => {
          inicio = de;
          fim = ate;
          return consulta;
        },
        overrideTypes: () => range(inicio, fim),
      };
      return consulta;
    },
  },
}));

const linhas = (de: number, ate: number) =>
  Array.from({ length: ate - de }, (_, i) => ({ id: `q${de + i}`, status: 'draft' }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('fetchTodosOrcamentos', () => {
  it('abaixo do teto não faz segunda consulta', async () => {
    recentes.mockResolvedValue(linhas(0, 8));

    await expect(fetchTodosOrcamentos('u1', 'self')).resolves.toHaveLength(8);
    expect(range).not.toHaveBeenCalled();
  });

  it('acima de 500 traz os antigos, sem repetir e no escopo do vendedor', async () => {
    recentes.mockResolvedValue(linhas(0, 500));
    range.mockImplementation((de: number, ate: number) =>
      Promise.resolve({ data: linhas(de, Math.min(ate + 1, 1203)), error: null }),
    );

    const todos = await fetchTodosOrcamentos('u1', 'self');

    expect(todos).toHaveLength(1203);
    expect(new Set(todos.map((q) => q.id)).size).toBe(1203);
    expect(range.mock.calls.map(([de]) => de)).toEqual([490, 990]);
    expect(eq).toHaveBeenCalledWith('seller_id', 'u1');
  });

  it('erro numa página antiga não vira lista cortada', async () => {
    recentes.mockResolvedValue(linhas(0, 500));
    range.mockResolvedValue({ data: null, error: new Error('falhou') });

    await expect(fetchTodosOrcamentos('u1', 'all')).rejects.toThrow('falhou');
  });
});
