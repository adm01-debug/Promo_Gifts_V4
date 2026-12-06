/**
 * Contrato da RPC `public.fn_system_alerts_list()`: mapeamento das 5 colunas,
 * normalização da severidade, ordenação por gravidade e mapa de ação por código.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => rpcMock(...args),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

import {
  countBySeverity,
  mapAlert,
  normalizeSeverity,
  sortBySeverity,
  useSystemAlerts,
  type SystemAlert,
} from '../useSystemAlerts';

beforeEach(() => {
  rpcMock.mockReset();
});

const ROW = {
  codigo: 'PRODUCTS_NO_NCM',
  severidade: 'critical',
  mensagem: '73 produtos ativos sem NCM',
  detalhe: '73',
  apurado_em: '2026-12-06T14:23:21.421848Z',
};

describe('normalizeSeverity', () => {
  it('mantém critical e warning', () => {
    expect(normalizeSeverity('critical')).toBe('critical');
    expect(normalizeSeverity('warning')).toBe('warning');
  });

  it('cai para info em valor nulo ou desconhecido', () => {
    expect(normalizeSeverity(null)).toBe('info');
    expect(normalizeSeverity('info')).toBe('info');
    expect(normalizeSeverity('qualquer-coisa')).toBe('info');
  });
});

describe('mapAlert', () => {
  it('mapeia as colunas da RPC', () => {
    expect(mapAlert(ROW)).toEqual({
      codigo: 'PRODUCTS_NO_NCM',
      severidade: 'critical',
      mensagem: '73 produtos ativos sem NCM',
      detalhe: '73',
      apuradoEm: '2026-12-06T14:23:21.421848Z',
      acaoHref: null,
    });
  });

  it('usa o código como mensagem quando a view não traz texto', () => {
    expect(mapAlert({ ...ROW, mensagem: null }).mensagem).toBe('PRODUCTS_NO_NCM');
    expect(mapAlert({ ...ROW, mensagem: '  ' }).mensagem).toBe('PRODUCTS_NO_NCM');
  });

  it('liga o alerta à tela onde ele se resolve', () => {
    expect(mapAlert({ ...ROW, codigo: 'PRODUCTS_NO_IMAGE' }).acaoHref).toBe(
      '/admin/produtos-sem-foto',
    );
    expect(mapAlert({ ...ROW, codigo: 'AI_QUEUE_STALE' }).acaoHref).toBe('/admin/consumo-ia');
    expect(mapAlert({ ...ROW, codigo: 'STOCK_CRITICAL_LOW' }).acaoHref).toBe('/estoque');
    expect(mapAlert({ ...ROW, codigo: 'SCHEMA_DRIFT_DETECTED' }).acaoHref).toBe('/admin/infra-ops');
  });

  it('não inventa link para código sem tela (PRODUCTS_NO_NCM)', () => {
    expect(mapAlert(ROW).acaoHref).toBeNull();
  });

  it('preserva detalhe como texto — nunca número', () => {
    const drift = mapAlert({ ...ROW, codigo: 'SCHEMA_DRIFT_DETECTED', detalhe: 'cols +624/-173' });
    expect(drift.detalhe).toBe('cols +624/-173');
    const ts = mapAlert({ ...ROW, detalhe: '2026-12-03 09:02:19.355822+00' });
    expect(ts.detalhe).toBe('2026-12-03 09:02:19.355822+00');
  });
});

describe('sortBySeverity', () => {
  it('coloca crítico antes de atenção e atenção antes de informativo', () => {
    const lista: SystemAlert[] = [
      mapAlert({ ...ROW, codigo: 'AI_QUEUE_STALE', severidade: 'info' }),
      mapAlert({ ...ROW, codigo: 'VSS_NO_PREFERRED', severidade: 'warning' }),
      mapAlert(ROW),
    ];
    expect(sortBySeverity(lista).map((a) => a.severidade)).toEqual(['critical', 'warning', 'info']);
  });
});

describe('countBySeverity', () => {
  it('conta por gravidade', () => {
    const lista = [
      mapAlert(ROW),
      mapAlert({ ...ROW, codigo: 'VSS_NO_PREFERRED', severidade: 'warning' }),
      mapAlert({ ...ROW, codigo: 'SUPPLIER_SYNC_STALE', severidade: 'warning' }),
      mapAlert({ ...ROW, codigo: 'AI_QUEUE_STALE', severidade: 'info' }),
    ];
    expect(countBySeverity(lista)).toEqual({ critical: 1, warning: 2, info: 1 });
  });
});

describe('useSystemAlerts', () => {
  it('chama a RPC e devolve a lista ordenada', async () => {
    rpcMock.mockResolvedValue({
      data: [{ ...ROW, codigo: 'AI_QUEUE_STALE', severidade: 'info' }, ROW],
      error: null,
    });
    const opts = useSystemAlerts() as unknown as { queryFn: () => Promise<SystemAlert[]> };
    const out = await opts.queryFn();

    expect(rpcMock).toHaveBeenCalledWith('fn_system_alerts_list');
    expect(out.map((a) => a.codigo)).toEqual(['PRODUCTS_NO_NCM', 'AI_QUEUE_STALE']);
  });

  it('propaga o erro da RPC (ex.: 42501 para quem não é supervisor)', async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: 'acesso restrito a administradores', code: '42501' },
    });
    const opts = useSystemAlerts() as unknown as { queryFn: () => Promise<SystemAlert[]> };
    await expect(opts.queryFn()).rejects.toMatchObject({ code: '42501' });
  });

  it('devolve lista vazia quando não há alerta', async () => {
    rpcMock.mockResolvedValue({ data: [], error: null });
    const opts = useSystemAlerts() as unknown as { queryFn: () => Promise<SystemAlert[]> };
    expect(await opts.queryFn()).toEqual([]);
  });
});
