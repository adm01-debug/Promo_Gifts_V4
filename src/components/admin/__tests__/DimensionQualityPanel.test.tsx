import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import {
  DimensionQualityPanel,
  LIMITE_ABSURDO_CM,
  classeDoStatus,
  explicarDivergencia,
  formatarMedidas,
  formatarPeso,
  maiorMedida,
  medidaAbsurda,
  paraNumero,
} from '../DimensionQualityPanel';
import type {
  DimensionAuditRow,
  DimensionDivergenceRow,
} from '@/hooks/products/useDimensionQuality';

const mockHook = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/products/useDimensionQuality', async () => {
  const real = await vi.importActual('@/hooks/products/useDimensionQuality');
  return {
    ...(real as Record<string, unknown>),
    useDimensionQuality: () => mockHook(),
  };
});

/** Fixtures medidas em produção (doufsxqlfjyuvxuezpln, 2026-12-07). */
function linhaAudit(over: Partial<DimensionAuditRow> = {}): DimensionAuditRow {
  return {
    product_id: '11111111-1111-1111-1111-111111111111',
    sku: 'BRIN-001',
    name: 'Caneta plástica',
    supplier_name: 'XBZ Brindes',
    is_active: true,
    dimensions_source: null,
    length_cm: null,
    width_cm: null,
    height_cm: null,
    weight_g: null,
    sem_dimensoes: true,
    dimensoes_completas: false,
    sem_fonte: true,
    status_qualidade: 'VAZIO',
    ...over,
  };
}

function linhaDivergencia(over: Partial<DimensionDivergenceRow> = {}): DimensionDivergenceRow {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    sku: 'ER143B',
    supplier_name: 'XBZ Brindes',
    dimensions_source: null,
    scalar_length_cm: 330,
    scalar_width_cm: 1400,
    scalar_height_cm: 12,
    weight_g: 1600,
    jsonb_length_cm: null,
    jsonb_width_cm: null,
    jsonb_height_cm: null,
    length_diff_cm: null,
    width_diff_cm: null,
    height_diff_cm: null,
    severity: 'critical',
    ...over,
  };
}

const DIVERGENCIAS: DimensionDivergenceRow[] = [
  linhaDivergencia(),
  linhaDivergencia({
    id: '33333333-3333-3333-3333-333333333333',
    sku: 'P$81085',
    scalar_length_cm: 492,
    scalar_width_cm: 10,
    scalar_height_cm: 10,
    weight_g: 300,
  }),
  linhaDivergencia({
    id: '44444444-4444-4444-4444-444444444444',
    sku: 'IS-01500',
    supplier_name: 'Só Marcas',
    scalar_length_cm: 500,
    scalar_width_cm: 8,
    scalar_height_cm: 8,
    weight_g: 219,
  }),
  linhaDivergencia({
    id: '55555555-5555-5555-5555-555555555555',
    sku: 'VI-18342-BCO',
    supplier_name: 'Só Marcas',
    scalar_length_cm: 340,
    scalar_width_cm: 5,
    scalar_height_cm: 5,
    weight_g: 1,
  }),
];

const DADOS = {
  acaoNecessaria: [
    linhaAudit(),
    linhaAudit({
      product_id: '66666666-6666-6666-6666-666666666666',
      sku: 'ER143B',
      name: 'Mochila executiva',
      status_qualidade: 'CRITICO',
      sem_dimensoes: false,
      length_cm: '330.00',
      width_cm: '1400.00',
      height_cm: '12.00',
      weight_g: 1600,
    }),
    linhaAudit({
      product_id: '77777777-7777-7777-7777-777777777777',
      sku: 'IS-01500',
      name: 'Guarda-sol',
      supplier_name: 'Só Marcas',
      status_qualidade: 'CRITICO',
      sem_dimensoes: false,
      length_cm: 500,
      width_cm: 8,
      height_cm: 8,
      weight_g: 219,
    }),
  ],
  totalAcaoNecessaria: 448,
  truncado: true,
  divergencias: DIVERGENCIAS,
  ativosPorStatus: { COMPLETO: 4032, PARCIAL: 3846, VAZIO: 426, CRITICO: 22 },
  ativosSemDimensoes: 426,
  ativosSemPeso: 378,
  ativosSemFonte: 2951,
};

function estadoOk(over: Record<string, unknown> = {}) {
  return {
    data: DADOS,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    ...over,
  };
}

describe('paraNumero', () => {
  it('aceita número, string numérica e devolve null no resto', () => {
    expect(paraNumero(12)).toBe(12);
    expect(paraNumero('330.00')).toBe(330);
    expect(paraNumero(null)).toBeNull();
    expect(paraNumero('abc')).toBeNull();
  });
});

describe('maiorMedida / medidaAbsurda', () => {
  it('pega a maior das três medidas escalares', () => {
    expect(maiorMedida(linhaDivergencia())).toBe(1400);
    expect(maiorMedida(linhaDivergencia({ scalar_length_cm: '42.5' }))).toBe(1400);
  });

  it('devolve null quando não há nenhuma medida', () => {
    expect(
      maiorMedida(
        linhaDivergencia({
          scalar_length_cm: null,
          scalar_width_cm: null,
          scalar_height_cm: null,
        }),
      ),
    ).toBeNull();
  });

  it('marca como absurda só acima do limite', () => {
    expect(medidaAbsurda(linhaDivergencia())).toBe(true);
    expect(
      medidaAbsurda(
        linhaDivergencia({
          scalar_length_cm: LIMITE_ABSURDO_CM,
          scalar_width_cm: 10,
          scalar_height_cm: 10,
        }),
      ),
    ).toBe(false);
    expect(
      medidaAbsurda(
        linhaDivergencia({
          scalar_length_cm: null,
          scalar_width_cm: null,
          scalar_height_cm: null,
        }),
      ),
    ).toBe(false);
  });

  it('as 4 divergências de produção são todas absurdas', () => {
    expect(DIVERGENCIAS.every(medidaAbsurda)).toBe(true);
  });
});

describe('explicarDivergencia', () => {
  it('sem fonte JSONB, explica pela maior medida', () => {
    expect(explicarDivergencia(linhaDivergencia())).toBe(
      'maior medida 1.400 cm, sem segunda fonte para comparar',
    );
  });

  it('com diff, mostra a divergência entre fontes', () => {
    expect(explicarDivergencia(linhaDivergencia({ length_diff_cm: 7, width_diff_cm: '2' }))).toBe(
      'fontes divergem em até 7 cm',
    );
  });

  it('sem medida e sem fonte, diz exatamente isso', () => {
    expect(
      explicarDivergencia(
        linhaDivergencia({
          scalar_length_cm: null,
          scalar_width_cm: null,
          scalar_height_cm: null,
        }),
      ),
    ).toBe('sem medida escalar e sem segunda fonte');
  });
});

describe('formatarMedidas / formatarPeso', () => {
  it('formata as três medidas e marca as faltantes', () => {
    expect(formatarMedidas(linhaAudit({ length_cm: 10, width_cm: '5.5', height_cm: 2 }))).toBe(
      '10 × 5,5 × 2 cm',
    );
    expect(formatarMedidas(linhaAudit({ length_cm: 10 }))).toBe('10 × ? × ? cm');
    expect(formatarMedidas(linhaAudit())).toBe('sem medida');
  });

  it('converte gramas em kg acima de 1 kg', () => {
    expect(formatarPeso(null)).toBe('sem peso');
    expect(formatarPeso(219)).toBe('219 g');
    expect(formatarPeso(1600)).toBe('1,6 kg');
  });
});

describe('classeDoStatus', () => {
  it('escala a cor por gravidade', () => {
    expect(classeDoStatus('CRITICO')).toContain('red');
    expect(classeDoStatus('VAZIO')).toContain('amber');
    expect(classeDoStatus('PARCIAL')).toContain('muted');
    expect(classeDoStatus('COMPLETO')).toContain('emerald');
    expect(classeDoStatus(null)).toContain('emerald');
  });
});

describe('<DimensionQualityPanel />', () => {
  beforeEach(() => {
    mockHook.mockReset();
  });

  it('mostra o estado de carregamento', () => {
    mockHook.mockReturnValue(estadoOk({ data: undefined, isLoading: true }));
    render(<DimensionQualityPanel />);
    expect(screen.getByTestId('dimensoes-loading')).toBeInTheDocument();
  });

  it('mostra o erro com a mensagem e botão de tentar de novo', async () => {
    const refetch = vi.fn();
    mockHook.mockReturnValue(
      estadoOk({
        data: undefined,
        isError: true,
        error: new Error('permission denied for view v_products_dimensions_audit'),
        refetch,
      }),
    );
    render(<DimensionQualityPanel />);
    expect(screen.getByTestId('dimensoes-erro')).toHaveTextContent('permission denied');
    await userEvent.click(screen.getByTestId('dimensoes-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra o estado vazio quando não há nada a corrigir', () => {
    mockHook.mockReturnValue(
      estadoOk({
        data: {
          ...DADOS,
          acaoNecessaria: [],
          totalAcaoNecessaria: 0,
          truncado: false,
          divergencias: [],
        },
      }),
    );
    render(<DimensionQualityPanel />);
    expect(screen.getByTestId('dimensoes-empty')).toBeInTheDocument();
  });

  it('mostra os totais contados no banco', () => {
    mockHook.mockReturnValue(estadoOk());
    render(<DimensionQualityPanel />);
    expect(screen.getByTestId('dimensoes-sem-dimensao')).toHaveTextContent('426');
    expect(screen.getByTestId('dimensoes-sem-peso')).toHaveTextContent('378');
    expect(screen.getByTestId('dimensoes-criticos')).toHaveTextContent('22');
    expect(screen.getByTestId('dimensoes-sem-fonte')).toHaveTextContent('2.951');
  });

  it('destaca as medidas absurdas com fornecedor e diagnóstico', () => {
    mockHook.mockReturnValue(estadoOk());
    render(<DimensionQualityPanel />);
    const bloco = screen.getByTestId('dimensoes-absurdas');
    expect(bloco).toHaveTextContent('4 produto(s) com medida acima de 200 cm');
    expect(bloco).toHaveTextContent('ER143B');
    expect(bloco).toHaveTextContent('Só Marcas');
    expect(bloco).toHaveTextContent('1,6 kg');
    expect(bloco).toHaveTextContent('sem segunda fonte para comparar');
  });

  it('não mostra o bloco de absurdas quando nenhuma medida passa do limite', () => {
    mockHook.mockReturnValue(
      estadoOk({
        data: {
          ...DADOS,
          divergencias: [
            linhaDivergencia({
              scalar_length_cm: 30,
              scalar_width_cm: 20,
              scalar_height_cm: 10,
            }),
          ],
        },
      }),
    );
    render(<DimensionQualityPanel />);
    expect(screen.queryByTestId('dimensoes-absurdas')).not.toBeInTheDocument();
  });

  it('avisa que a lista está truncada e cita o total do banco', () => {
    mockHook.mockReturnValue(estadoOk());
    render(<DimensionQualityPanel />);
    expect(screen.getByTestId('dimensoes-truncada')).toHaveTextContent('448');
  });

  it('não avisa truncamento quando a lista é completa', () => {
    mockHook.mockReturnValue(
      estadoOk({ data: { ...DADOS, truncado: false, totalAcaoNecessaria: 3 } }),
    );
    render(<DimensionQualityPanel />);
    expect(screen.queryByTestId('dimensoes-truncada')).not.toBeInTheDocument();
  });

  it('lista os produtos que exigem ação com medida, peso e status', () => {
    mockHook.mockReturnValue(estadoOk());
    render(<DimensionQualityPanel />);
    const tabela = screen.getByTestId('dimensoes-rows');
    expect(tabela).toHaveTextContent('Caneta plástica');
    expect(tabela).toHaveTextContent('sem medida');
    expect(tabela).toHaveTextContent('sem peso');
    expect(tabela).toHaveTextContent('VAZIO');
    expect(tabela).toHaveTextContent('CRITICO');
    expect(tabela).toHaveTextContent('330 × 1.400 × 12 cm');
  });

  it('filtra por SKU, nome ou fornecedor', async () => {
    mockHook.mockReturnValue(estadoOk());
    render(<DimensionQualityPanel />);
    await userEvent.type(screen.getByTestId('dimensoes-busca'), 'guarda');
    const tabela = screen.getByTestId('dimensoes-rows');
    expect(tabela).toHaveTextContent('Guarda-sol');
    expect(tabela).not.toHaveTextContent('Caneta plástica');
  });

  it('filtra por fornecedor', async () => {
    mockHook.mockReturnValue(estadoOk());
    render(<DimensionQualityPanel />);
    await userEvent.type(screen.getByTestId('dimensoes-busca'), 'só marcas');
    const tabela = screen.getByTestId('dimensoes-rows');
    expect(tabela).toHaveTextContent('IS-01500');
    expect(tabela).not.toHaveTextContent('ER143B');
  });

  it('avisa quando o filtro não acha nada', async () => {
    mockHook.mockReturnValue(estadoOk());
    render(<DimensionQualityPanel />);
    await userEvent.type(screen.getByTestId('dimensoes-busca'), 'zzzz');
    expect(screen.getByTestId('dimensoes-sem-resultado')).toBeInTheDocument();
    expect(screen.queryByTestId('dimensoes-rows')).not.toBeInTheDocument();
  });
});
