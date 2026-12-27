import { beforeEach, describe, expect, it, vi } from 'vitest';
import { comMargens, lerMargensFornecedor, margemParaSalvar } from '../supplierMargins';

const untypedRpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc }));

describe('lerMargensFornecedor', () => {
  beforeEach(() => untypedRpc.mockReset());

  it('devolve a margem por fornecedor, inclusive a vazia', async () => {
    untypedRpc.mockResolvedValue({
      data: [
        { supplier_id: 'a', default_markup_percent: 50 },
        { supplier_id: 'b', default_markup_percent: null },
      ],
      error: null,
    });
    const margens = await lerMargensFornecedor();
    expect(untypedRpc).toHaveBeenCalledWith('fn_margens_fornecedor');
    expect(margens?.get('a')).toBe(50);
    expect(margens?.get('b')).toBeNull();
  });

  it('devolve null quando a pessoa não pode ver ou a leitura falha', async () => {
    untypedRpc.mockResolvedValueOnce({ data: [], error: null });
    expect(await lerMargensFornecedor()).toBeNull();
    untypedRpc.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    expect(await lerMargensFornecedor()).toBeNull();
    untypedRpc.mockResolvedValueOnce({ data: [{ outro: 1 }], error: null });
    expect(await lerMargensFornecedor()).toBeNull();
  });
});

describe('comMargens', () => {
  it('junta a margem e avisa quando ela não é conhecida', async () => {
    untypedRpc.mockResolvedValueOnce({
      data: [{ supplier_id: 'a', default_markup_percent: 50 }],
      error: null,
    });
    expect(await comMargens([{ id: 'a' }, { id: 'b' }])).toEqual({
      lista: [
        { id: 'a', default_markup_percent: 50 },
        { id: 'b', default_markup_percent: null },
      ],
      conhecidas: true,
    });
    untypedRpc.mockResolvedValueOnce({ data: [], error: null });
    expect(await comMargens([{ id: 'a' }])).toEqual({
      lista: [{ id: 'a', default_markup_percent: null }],
      conhecidas: false,
    });
  });
});

describe('margemParaSalvar', () => {
  it('não envia o campo quando a tela não sabe o valor atual', () => {
    expect(margemParaSalvar(null, false)).toEqual({});
    expect(margemParaSalvar(undefined, false)).toEqual({});
  });

  it('envia o que foi digitado e permite limpar quando o valor é conhecido', () => {
    expect(margemParaSalvar(30, false)).toEqual({ default_markup_percent: 30 });
    expect(margemParaSalvar(null, true)).toEqual({ default_markup_percent: null });
    expect(margemParaSalvar(0, true)).toEqual({ default_markup_percent: 0 });
  });
});
