import { beforeEach, describe, expect, it, vi } from 'vitest';

import { enrichKitComponent, hasEnrichableMeasures } from '../api';
import { EMPTY_FORM } from '../types';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: vi.fn(), dbInvokeDelete: vi.fn() }));
vi.mock('@/lib/supabase-untyped', () => ({ untypedFrom: vi.fn() }));

describe('hasEnrichableMeasures', () => {
  it('e falso sem nenhuma medida', () => {
    expect(hasEnrichableMeasures(EMPTY_FORM)).toBe(false);
  });

  it('ignora zero e negativos', () => {
    expect(hasEnrichableMeasures({ ...EMPTY_FORM, height_mm: 0, weight_g: -5 })).toBe(false);
  });

  it('e verdadeiro com qualquer medida positiva (inclusive de embalagem)', () => {
    expect(hasEnrichableMeasures({ ...EMPTY_FORM, weight_g: 120 })).toBe(true);
    expect(hasEnrichableMeasures({ ...EMPTY_FORM, pkg_int_height_mm: 30 })).toBe(true);
  });
});

describe('enrichKitComponent', () => {
  beforeEach(() => h.rpc.mockReset());

  it('envia inteiros em mm/g e omite o que esta vazio', async () => {
    h.rpc.mockResolvedValue({
      data: { ok: true, enrichment_status: 'partial' },
      error: null,
    });
    const res = await enrichKitComponent('comp-1', {
      ...EMPTY_FORM,
      length_mm: 200.4,
      width_mm: 100.6,
      weight_g: 350,
      pkg_material: ' Papelão ',
    });
    expect(h.rpc).toHaveBeenCalledWith('rpc_enrich_kit_component', {
      p_kit_component_id: 'comp-1',
      p_source: 'manual_admin',
      p_length_mm: 200,
      p_width_mm: 101,
      p_height_mm: undefined,
      p_diameter_mm: undefined,
      p_weight_g: 350,
      p_pkg_ext_length_mm: undefined,
      p_pkg_ext_width_mm: undefined,
      p_pkg_ext_height_mm: undefined,
      p_pkg_int_length_mm: undefined,
      p_pkg_int_width_mm: undefined,
      p_pkg_int_height_mm: undefined,
      p_pkg_material: 'Papelão',
    });
    expect(res).toEqual({ ok: true, enrichmentStatus: 'partial', error: null });
  });

  it('trata component not found ({ok:false}) sem lancar', async () => {
    h.rpc.mockResolvedValue({ data: { ok: false, error: 'component not found' }, error: null });
    const res = await enrichKitComponent('x', { ...EMPTY_FORM, weight_g: 10 });
    expect(res).toEqual({ ok: false, enrichmentStatus: null, error: 'component not found' });
  });

  it('trata resposta invalida', async () => {
    h.rpc.mockResolvedValue({ data: null, error: null });
    const res = await enrichKitComponent('x', { ...EMPTY_FORM, weight_g: 10 });
    expect(res.ok).toBe(false);
    expect(res.error).toBe('resposta_invalida');
  });

  it('lanca quando o banco recusa (permissao)', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Acesso negado' } });
    await expect(enrichKitComponent('x', { ...EMPTY_FORM, weight_g: 10 })).rejects.toThrow(
      'Acesso negado',
    );
  });
});
