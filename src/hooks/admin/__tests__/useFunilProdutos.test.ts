/**
 * Contrato de leitura de fn_dev_funil_produtos (migration 20261211070000): a RPC dev é chamada sem argumentos,
 * o payload é normalizado (números do Postgres podem vir como texto) e o erro da RPC sobe como Error.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => rpcMock(...args),
}));

import { fetchFunilProdutos } from '../useFunilProdutos';

beforeEach(() => {
  rpcMock.mockReset();
});

describe('fetchFunilProdutos', () => {
  it('chama a RPC dev e normaliza fornecedores, estágios e trava', async () => {
    rpcMock.mockResolvedValue({
      data: {
        gerado_em: '2026-12-13T20:00:00Z',
        fornecedores: [
          {
            supplier_id: 'f-1',
            codigo: 'XBZ',
            nome: 'XBZ Brindes',
            linhas_bronze: '14171',
            linhas_bronze_sem_produto: 5,
            pad_pendente: 0,
            pad_rejeitado: 0,
            etapas: [
              { chave: 'bronze', rotulo: 'Bronze', total: '4841', referencia: 4841, perda: 0 },
              {
                chave: 'ativo',
                rotulo: 'Ativo no site',
                total: 4453,
                referencia: 4836,
                perda: 383,
              },
            ],
            trava: { chave: 'ativo', rotulo: 'Ativo no site', perda: 383 },
          },
          { codigo: 'SOMARCAS', etapas: 'invalido', trava: null },
          { sem_codigo: true },
        ],
      },
      error: null,
    });

    const funil = await fetchFunilProdutos();

    expect(rpcMock).toHaveBeenCalledWith('fn_dev_funil_produtos');
    expect(funil.geradoEm).toBe('2026-12-13T20:00:00Z');
    expect(funil.fornecedores).toHaveLength(2);
    expect(funil.fornecedores[0]).toMatchObject({
      codigo: 'XBZ',
      nome: 'XBZ Brindes',
      linhasBronze: 14171,
      linhasBronzeSemProduto: 5,
      trava: { chave: 'ativo', rotulo: 'Ativo no site', perda: 383 },
    });
    expect(funil.fornecedores[0].etapas.map((e) => [e.chave, e.total, e.perda])).toEqual([
      ['bronze', 4841, 0],
      ['ativo', 4453, 383],
    ]);
    expect(funil.fornecedores[1]).toMatchObject({ codigo: 'SOMARCAS', etapas: [], trava: null });
  });

  it('payload vazio ou nulo vira lista vazia', async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });
    expect(await fetchFunilProdutos()).toEqual({ geradoEm: null, fornecedores: [] });
  });

  it('erro da RPC (ex.: 42501 para quem não é dev) sobe como Error com a mensagem', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'forbidden: requer papel dev' } });
    await expect(fetchFunilProdutos()).rejects.toThrow('forbidden: requer papel dev');
  });
});
