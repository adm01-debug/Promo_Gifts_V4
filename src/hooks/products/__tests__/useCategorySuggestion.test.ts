import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  category: { data: { name: 'Porta-copos', full_path_readable: 'Bar › Porta-copos', is_active: true }, error: null } as {
    data: { name: string; full_path_readable: string | null; is_active: boolean } | null;
    error: { message: string } | null;
  },
}));

vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: h.rpc }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(h.category) }) }),
    }),
  },
}));

import {
  describeClassification,
  detectClassifier,
  fetchCategorySuggestion,
} from '../useCategorySuggestion';

beforeEach(() => {
  h.rpc.mockReset();
  h.category = {
    data: { name: 'Porta-copos', full_path_readable: 'Bar › Porta-copos', is_active: true },
    error: null,
  };
});

describe('detectClassifier (gate por regex)', () => {
  it.each([
    ['Porta Copo Cortiça Redondo 4 un', 'porta_copo'],
    ['Descanso de copo em MDF', 'porta_copo'],
    ['Porta-retrato digital 10x15', 'porta_retrato'],
    ['Moldura de madeira', 'porta_retrato'],
    ['Porta garrafa de vinho', 'porta_garrafa'],
    ['Cantil 240ml inox', 'porta_whisky'],
    ['Porta whisky com 2 copos', 'porta_whisky'],
    ['Porta caneta organizador de mesa', 'porta_caneta'],
    ['Kit executivo 3 peças caneta couro', 'kit_executivo'],
    ['Conjunto executivo caderneta', 'kit_executivo'],
  ])('%s -> %s', (name, kind) => {
    expect(detectClassifier(name)?.kind).toBe(kind);
  });

  it('kit executivo ganha de porta caneta no mesmo nome', () => {
    expect(detectClassifier('Kit executivo com porta caneta')?.kind).toBe('kit_executivo');
  });

  it('nome sem gate cai no classificador geral', () => {
    expect(detectClassifier('Caneta esferográfica azul')).toBeNull();
    // "COPOS" sozinho não é porta-copo (falso positivo que o gate evita)
    expect(detectClassifier('Copos plásticos 300ml')).toBeNull();
  });
});

describe('describeClassification', () => {
  it('porta-retrato digital 10x15 mostra tipo e tamanho', () => {
    const { details, confidence } = describeClassification(
      'porta_retrato',
      { attributes: { tipo: 'digital', tamanho_foto: '10x15', formato: 'vertical', is_giratoria: false } },
      'Porta retrato digital 10x15',
    );
    expect(details).toContain('tipo: digital');
    expect(details).toContain('foto: 10x15');
    expect(confidence).toBe('alta');
  });

  it('porta-garrafa sem VINHO nem CERVEJA no nome = confiança baixa', () => {
    expect(describeClassification('porta_garrafa', { tipo: 'VINHO' }, 'Porta garrafa mdf').confidence).toBe('baixa');
    expect(describeClassification('porta_garrafa', { tipo: 'VINHO' }, 'Porta garrafa vinho mdf').confidence).toBe('alta');
  });

  it('cantil marca material presumido quando o nome não o diz', () => {
    const presumido = describeClassification(
      'porta_whisky',
      { material: 'Inox', capacidade_ml: 240 },
      'Cantil porta whisky 240ml',
    );
    expect(presumido.details).toContain('material: Inox (presumido)');
    expect(presumido.details).toContain('capacidade: 240 ml');
    const dito = describeClassification('porta_whisky', { material: 'Inox' }, 'Cantil inox 240ml');
    expect(dito.details).toContain('material: Inox');
  });

  it('kit executivo lista peças e o que inclui', () => {
    const { details } = describeClassification(
      'kit_executivo',
      { qtd_pecas: 3, attributes: { inclui_caneta: true, inclui_agenda: false, material_estojo: 'couro' } },
      'Kit executivo 3 peças caneta couro',
    );
    expect(details).toContain('peças: 3');
    expect(details).toContain('estojo: couro');
    expect(details.at(-1)).toBe('inclui/tem: caneta');
  });

  it('porta-caneta marca o material como "a conferir" (regex de material dá falso positivo)', () => {
    const { details } = describeClassification('porta_caneta', { attributes: { material: 'PS' } }, 'Porta caneta');
    expect(details).toContain('material (a conferir): PS');
  });
});

describe('fetchCategorySuggestion', () => {
  it('usa o classificador específico do gate e devolve o caminho da categoria', async () => {
    h.rpc.mockResolvedValue({
      data: { category_id: 'c-copo', category_slug: 'porta-copo-cortica', material: 'CORTICA', attributes: { is_kit: true, qtd_unidades: '4' } },
      error: null,
    });
    const s = await fetchCategorySuggestion('Porta Copo Cortiça Redondo 4 un');
    expect(h.rpc).toHaveBeenCalledWith('classify_porta_copo', { product_name: 'Porta Copo Cortiça Redondo 4 un' });
    expect(s).toMatchObject({
      categoryId: 'c-copo',
      slug: 'porta-copo-cortica',
      label: 'Bar › Porta-copos',
      origin: 'porta_copo',
      confidence: 'alta',
    });
    expect(s?.details).toContain('material: CORTICA');
    expect(s?.details).toContain('unidades: 4');
  });

  it('sem gate usa o classificador geral', async () => {
    h.rpc.mockResolvedValue({ data: { category_id: 'c-pen', category_slug: 'canetas', detected_type: 'CANETA' }, error: null });
    const s = await fetchCategorySuggestion('Caneta esferográfica azul');
    expect(h.rpc).toHaveBeenCalledWith('fn_master_classify_product', {
      p_name: 'Caneta esferográfica azul',
      p_product_id: null,
    });
    expect(s?.origin).toBe('geral');
  });

  it('NAO_CLASSIFICADO ou categoria inativa = sem sugestão (esconde o chip)', async () => {
    h.rpc.mockResolvedValue({ data: { category_id: 'x', detected_type: 'NAO_CLASSIFICADO' }, error: null });
    expect(await fetchCategorySuggestion('Algo qualquer')).toBeNull();

    h.rpc.mockResolvedValue({ data: { category_id: 'c-copo' }, error: null });
    h.category = { data: { name: 'Antiga', full_path_readable: null, is_active: false }, error: null };
    expect(await fetchCategorySuggestion('Porta copo')).toBeNull();
  });

  it('erro do RPC propaga', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(fetchCategorySuggestion('Porta copo')).rejects.toThrow('permission denied');
  });
});
