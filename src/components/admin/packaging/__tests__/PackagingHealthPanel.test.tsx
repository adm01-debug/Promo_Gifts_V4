/**
 * PackagingHealthPanel. O hook e mockado: o que se trava aqui e o que o painel
 * mostra em cada estado e que ele nao inventa numero quando o banco nao devolve
 * snapshot (caso que acontece se o GRANT da migration 20261206094800 nao tiver
 * sido aplicado).
 */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PackagingHealth } from '@/hooks/products/usePackagingCoverage';

interface HookState {
  data: PackagingHealth | null | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
}

const h = vi.hoisted(() => {
  const state = { data: null, isLoading: false, isError: false, error: null } as HookState;
  return { state };
});

vi.mock('@/hooks/products/usePackagingCoverage', () => ({
  usePackagingHealth: () => h.state,
}));

const { PackagingHealthPanel } = await import('../PackagingHealthPanel');

const SNAPSHOT: PackagingHealth = {
  produtos_ativos_total: 8033,
  produtos_com_compat: 2151,
  produtos_sem_compat: 5882,
  cobertura_compat_pct: 26.8,
  compat_total: 10154,
  compat_tight: 1459,
  compat_good: 2197,
  compat_loose: 6038,
  compat_recomendados: 2054,
  compat_recom_pct: 20.2,
  compat_supplier_indicated: 46,
  pip_total: 1316,
  pip_com_material: 1184,
  pip_material_pct: 90,
  pip_dims_internas: 926,
  pip_personalizaveis: 1160,
  areas_gravacao_total: 2617,
  tecnicas_total: 2765,
  pkgs_catalogados: 14,
  pkgs_com_dims_internas: 13,
  packagings_catalog_entries: 14,
  supplier_packagings_entries: 14,
  config_min_gap: '2mm',
  config_tight_max: '5mm',
  config_good_max: '15mm',
  config_max_gap: '50mm',
  snapshot_at: '2026-12-06T09:19:20+00:00',
};

describe('PackagingHealthPanel', () => {
  beforeEach(() => {
    h.state.data = null;
    h.state.isLoading = false;
    h.state.isError = false;
    h.state.error = null;
  });

  it('mostra skeleton enquanto carrega', () => {
    h.state.isLoading = true;
    render(<PackagingHealthPanel />);
    expect(screen.getByTestId('saude-embalagem-loading')).toBeInTheDocument();
  });

  it('mostra o erro do banco quando a leitura falha', () => {
    h.state.isError = true;
    h.state.error = new Error('permission denied for view vw_packaging_health');
    render(<PackagingHealthPanel />);
    expect(screen.getByTestId('saude-embalagem-error')).toBeInTheDocument();
    expect(screen.getByText(/permission denied/)).toBeInTheDocument();
  });

  it('avisa quando o banco nao devolve snapshot', () => {
    h.state.data = null;
    render(<PackagingHealthPanel />);
    expect(screen.getByTestId('saude-embalagem-vazio')).toBeInTheDocument();
    expect(screen.queryByTestId('saude-embalagem')).not.toBeInTheDocument();
  });

  it('mostra cobertura, encaixes e inclusas do snapshot', () => {
    h.state.data = SNAPSHOT;
    render(<PackagingHealthPanel />);
    expect(screen.getByTestId('saude-embalagem')).toBeInTheDocument();
    expect(screen.getByText('26,8%')).toBeInTheDocument();
    expect(screen.getByText(/2\.151 de 8\.033/)).toBeInTheDocument();
    expect(screen.getByText(/5\.882 sem nenhuma opção/)).toBeInTheDocument();
    expect(screen.getByText('10.154')).toBeInTheDocument();
    expect(screen.getByText('1.459 / 2.197 / 6.038')).toBeInTheDocument();
    expect(screen.getByText(/folga aceita de 2mm a 50mm/)).toBeInTheDocument();
    expect(screen.getByText(/1\.184 com material \(90%\)/)).toBeInTheDocument();
  });

  it('nao quebra com zeros', () => {
    h.state.data = { ...SNAPSHOT, cobertura_compat_pct: 0, produtos_com_compat: 0 };
    render(<PackagingHealthPanel />);
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByTestId('saude-embalagem-cobertura')).toBeInTheDocument();
  });
});
