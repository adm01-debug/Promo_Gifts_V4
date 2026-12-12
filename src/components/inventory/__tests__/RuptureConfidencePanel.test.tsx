import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import {
  RuptureConfidencePanel,
  classeDoNivel,
  confiancaFraca,
  diasDesde,
  explicarDrift,
  formatarDia,
  paraNumero,
  resumirConfianca,
} from '../RuptureConfidencePanel';
import type {
  RuptureConfidenceRow,
  RuptureDivergenceRow,
} from '@/hooks/stock/useRuptureConfidence';

const mockUseRuptureConfidence = vi.fn();

// Mock parcial: só o hook de rede é trocado. As funções puras do painel
// (resumirConfianca, explicarDrift…) continuam as reais.
vi.mock('@/hooks/stock/useRuptureConfidence', async () => {
  const real = await vi.importActual('@/hooks/stock/useRuptureConfidence');
  return {
    ...(real as Record<string, unknown>),
    useRuptureConfidence: () => mockUseRuptureConfidence(),
  };
});

/** Grupos reais de `vw_rupture_confidence_audit` (produção, 2026-12-07). */
const CONFIANCA: RuptureConfidenceRow[] = [
  {
    supplier_name: 'XBZ Brindes',
    nivel_alerta: 'OK',
    confidence_level: 'ALTA',
    total_vss: 9189,
    pct_confianca_alta_media: '100.0',
  },
  {
    supplier_name: 'XBZ Brindes',
    nivel_alerta: 'RUPTURA',
    confidence_level: 'ALTA',
    total_vss: 3386,
    pct_confianca_alta_media: '100.0',
  },
  {
    supplier_name: 'XBZ Brindes',
    nivel_alerta: 'OK',
    confidence_level: 'BAIXA',
    total_vss: 81,
    pct_confianca_alta_media: '0.0',
  },
  {
    supplier_name: 'XBZ Brindes',
    nivel_alerta: 'OK',
    confidence_level: 'INSUFICIENTE',
    total_vss: 37,
    pct_confianca_alta_media: '0.0',
  },
  {
    supplier_name: 'XBZ Brindes',
    nivel_alerta: 'RUPTURA',
    confidence_level: 'BAIXA',
    total_vss: 13,
    pct_confianca_alta_media: '0.0',
  },
  {
    supplier_name: 'XBZ Brindes',
    nivel_alerta: 'CRÍTICO',
    confidence_level: 'BAIXA',
    total_vss: 4,
    pct_confianca_alta_media: '0.0',
  },
  {
    supplier_name: 'Asia Import',
    nivel_alerta: 'RUPTURA',
    confidence_level: 'BAIXA',
    total_vss: 3,
    pct_confianca_alta_media: '0.0',
  },
];

/** Divergências reais de `vw_rupture_live_divergence`. */
const DIVERGENCIA_ATENCAO: RuptureDivergenceRow = {
  vss_id: 'c148befa-ad42-4a8a-b5a1-278355a6dabc',
  supplier_name: 'Spot | Stricker',
  supplier_sku: '30504-108-G',
  nivel_snapshot: 'ATENÇÃO',
  nivel_live: 'ALERTA',
  stock_snapshot: 881,
  stock_live: 881,
  delta_stock: 0,
  abs_delta: 0,
  ema_diaria: '84.0400',
  lead_time_efetivo: 7,
  cobertura_live: '10.5',
  score_composto: '50.00',
  status_drift: 'DEGRADOU',
  last_synced_at: '2026-12-06 05:40:00.04508+00',
};

const DIVERGENCIA_PARADA: RuptureDivergenceRow = {
  vss_id: '5ff18862-fcc2-4d3c-93d8-ab7e52efc0f2',
  supplier_name: 'Só Marcas',
  supplier_sku: 'KT-90286',
  nivel_snapshot: 'ATENÇÃO',
  nivel_live: 'ALERTA',
  stock_snapshot: 141,
  stock_live: 141,
  delta_stock: 0,
  abs_delta: 0,
  ema_diaria: '6.7265',
  lead_time_efetivo: 14,
  cobertura_live: '21.0',
  score_composto: '50.00',
  status_drift: 'DEGRADOU',
  last_synced_at: '2026-06-23 18:32:00.221206+00',
};

const DIVERGENCIA_CRITICO_OK: RuptureDivergenceRow = {
  vss_id: 'dd10dfd2-8b7c-4448-a936-526bab12883a',
  supplier_name: 'Spot | Stricker',
  supplier_sku: '92839-106',
  nivel_snapshot: 'CRÍTICO',
  nivel_live: 'OK',
  stock_snapshot: 1,
  stock_live: 1,
  delta_stock: 0,
  abs_delta: 0,
  ema_diaria: '0.0100',
  lead_time_efetivo: 7,
  cobertura_live: '9999.0',
  score_composto: '99.99',
  status_drift: 'DEGRADOU',
  last_synced_at: '2026-12-06 05:40:00.04508+00',
};

const BASE = {
  confianca: CONFIANCA,
  divergencias: [DIVERGENCIA_CRITICO_OK, DIVERGENCIA_ATENCAO, DIVERGENCIA_PARADA],
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
};

const HOJE = '2026-12-07T12:00:00.000Z';

beforeEach(() => {
  mockUseRuptureConfidence.mockReset();
  mockUseRuptureConfidence.mockReturnValue(BASE);
});

describe('paraNumero', () => {
  it('aceita o numeric que o PostgREST manda como texto', () => {
    expect(paraNumero('10.5')).toBe(10.5);
    expect(paraNumero(81)).toBe(81);
  });

  it('devolve nulo para nulo e para lixo', () => {
    expect(paraNumero(null)).toBeNull();
    expect(paraNumero(undefined)).toBeNull();
    expect(paraNumero('nao-e-numero')).toBeNull();
  });
});

describe('confiancaFraca', () => {
  it('considera fraca só BAIXA e INSUFICIENTE', () => {
    expect(confiancaFraca('BAIXA')).toBe(true);
    expect(confiancaFraca('INSUFICIENTE')).toBe(true);
    expect(confiancaFraca('MÉDIA')).toBe(false);
    expect(confiancaFraca('ALTA')).toBe(false);
    expect(confiancaFraca(null)).toBe(false);
  });
});

describe('resumirConfianca', () => {
  it('soma os grupos reais do fornecedor', () => {
    expect(resumirConfianca(CONFIANCA)).toEqual({
      itens: 12713,
      fracos: 138,
      rupturaFraca: 16,
      okFraco: 118,
      criticoFraco: 4,
    });
  });

  it('não quebra com lista vazia', () => {
    expect(resumirConfianca([])).toEqual({
      itens: 0,
      fracos: 0,
      rupturaFraca: 0,
      okFraco: 0,
      criticoFraco: 0,
    });
  });

  it('trata total_vss ausente como zero em vez de NaN', () => {
    const resumo = resumirConfianca([
      {
        supplier_name: 'X',
        nivel_alerta: 'RUPTURA',
        confidence_level: 'BAIXA',
        total_vss: null,
        pct_confianca_alta_media: null,
      },
    ]);
    expect(resumo.itens).toBe(0);
    expect(resumo.rupturaFraca).toBe(0);
  });
});

describe('explicarDrift', () => {
  it('dá cobertura e prazo de entrega junto com a mudança de nível', () => {
    // 10,5 dias de cobertura para 7 de entrega e ainda assim vira ALERTA: o
    // corte do classificador não é 1:1, então o painel mostra os dois números
    // em vez de afirmar a regra.
    expect(explicarDrift(DIVERGENCIA_ATENCAO)).toBe(
      'ATENÇÃO → ALERTA · cobertura 10.5 dias, entrega em 7',
    );
  });

  it('mostra o caso em que o CRÍTICO virou OK por falta de demanda', () => {
    expect(explicarDrift(DIVERGENCIA_CRITICO_OK)).toBe(
      'CRÍTICO → OK · cobertura 9999 dias, entrega em 7',
    );
  });

  it('omite os números quando a view não tem prazo de entrega', () => {
    expect(explicarDrift({ ...DIVERGENCIA_ATENCAO, lead_time_efetivo: null })).toBe(
      'ATENÇÃO → ALERTA',
    );
  });
});

describe('classeDoNivel / formatarDia / diasDesde', () => {
  it('dá classe diferente para cada nível conhecido', () => {
    expect(classeDoNivel('CRÍTICO')).toContain('red');
    expect(classeDoNivel('OK')).toContain('emerald');
    expect(classeDoNivel('nivel-novo')).toContain('border-border');
  });

  it('formata o timestamp do Postgres', () => {
    expect(formatarDia('2026-12-06 05:40:00.04508+00')).toBe('06/12/2026');
    expect(formatarDia(null)).toBe('sem data');
  });

  it('conta os dias desde a última sincronização', () => {
    expect(diasDesde('2026-06-23 18:32:00.221206+00', HOJE)).toBe(166);
    expect(diasDesde(null, HOJE)).toBeNull();
  });
});

describe('RuptureConfidencePanel', () => {
  it('mostra os totais somados dos grupos', () => {
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(within(screen.getByTestId('ruptura-itens')).getByText('12713')).toBeTruthy();
    expect(within(screen.getByTestId('ruptura-fracos')).getByText('138')).toBeTruthy();
    expect(within(screen.getByTestId('ruptura-ruptura-fraca')).getByText('16')).toBeTruthy();
    expect(within(screen.getByTestId('ruptura-ok-fraco')).getByText('118')).toBeTruthy();
  });

  it('alerta sobre CRÍTICO sem histórico', () => {
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(screen.getByTestId('ruptura-alerta-critico').textContent).toContain('4 item');
  });

  it('não alerta quando nenhum CRÍTICO tem confiança fraca', () => {
    mockUseRuptureConfidence.mockReturnValue({
      ...BASE,
      confianca: CONFIANCA.filter((row) => row.nivel_alerta !== 'CRÍTICO'),
    });
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(screen.queryByTestId('ruptura-alerta-critico')).toBeNull();
  });

  it('filtra para só os grupos de confiança fraca', async () => {
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(within(screen.getByTestId('ruptura-grupos')).getAllByText(/confiança/).length).toBe(7);

    await userEvent.click(screen.getByTestId('ruptura-fracos'));
    const grupos = screen.getByTestId('ruptura-grupos');
    expect(within(grupos).getAllByText(/confiança/).length).toBe(5);
    expect(within(grupos).queryByText('confiança ALTA')).toBeNull();
  });

  it('lista as divergências com o SKU e a explicação', () => {
    render(<RuptureConfidencePanel hoje={HOJE} />);
    const div = screen.getByTestId('ruptura-divergencias');
    expect(within(div).getByText('30504-108-G')).toBeTruthy();
    expect(within(div).getByText(/cobertura 10.5 dias, entrega em 7/)).toBeTruthy();
  });

  it('marca em vermelho a sincronização velha', () => {
    render(<RuptureConfidencePanel hoje={HOJE} />);
    const div = screen.getByTestId('ruptura-divergencias');
    expect(within(div).getByText('(166 dias atrás)')).toBeTruthy();
  });

  it('avisa quando nada divergiu', () => {
    mockUseRuptureConfidence.mockReturnValue({ ...BASE, divergencias: [] });
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(screen.getByTestId('ruptura-divergencias-vazio')).toBeTruthy();
  });

  it('oferece recarregar quando a consulta falha', async () => {
    const refetch = vi.fn();
    mockUseRuptureConfidence.mockReturnValue({
      ...BASE,
      isError: true,
      error: new Error('permission denied for table variant_supplier_sources'),
      refetch,
    });
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(screen.getByTestId('ruptura-confianca-erro').textContent).toContain('permission denied');
    await userEvent.click(screen.getByTestId('ruptura-confianca-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra o esqueleto enquanto carrega', () => {
    mockUseRuptureConfidence.mockReturnValue({ ...BASE, isLoading: true });
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(screen.getByTestId('ruptura-confianca-loading')).toBeTruthy();
  });

  it('mostra o estado vazio quando as duas views estão vazias', () => {
    mockUseRuptureConfidence.mockReturnValue({ ...BASE, confianca: [], divergencias: [] });
    render(<RuptureConfidencePanel hoje={HOJE} />);
    expect(screen.getByTestId('ruptura-confianca-empty')).toBeTruthy();
  });
});
