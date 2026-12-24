/**
 * Dados reais de produção (doufsxqlfjyuvxuezpln, 2026-12-07):
 * `v_tabela_preco_gravacao_oficial_public` com 58 tabelas ativas em 11 grupos.
 * As 4 linhas abaixo são rows reais (BORD-MOC-01, ETQ1-01, ETQ1-02, UVDIG-CIL-01).
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  OfficialPriceTablesPanel,
  janelaValidadeInconsistente,
  resumirTabelas,
} from '../OfficialPriceTablesPanel';
import type { TabelaPrecoOficialRow } from '@/hooks/gravacao/useTabelasPrecoOficiais';

const mockHook = vi.fn();
vi.mock('@/hooks/gravacao/useTabelasPrecoOficiais', () => ({
  useTabelasPrecoOficiais: () => mockHook(),
}));

const BASE: TabelaPrecoOficialRow = {
  id: 'x',
  codigo: null,
  codigo_curto: null,
  nome: null,
  grupo_tecnica: null,
  ativo: true,
  max_cores: null,
  max_pontos: null,
  cobra_por_cor: false,
  cobra_por_area: false,
  cobra_por_pontos: false,
  cobra_aplicacao: false,
  custo_setup_por_cor: false,
  usa_faixa_dimensional: false,
  preco_minimo_unitario: null,
  preco_maximo_unitario: null,
  area_maxima_cm2: null,
  area_maxima_texto: null,
  validade_inicio: null,
  validade_fim: null,
  ordem_exibicao: null,
};

const ROWS: TabelaPrecoOficialRow[] = [
  {
    ...BASE,
    id: 'fa76b888-b8ce-4f4b-9301-b8a494e8e3b6',
    codigo: 'BORD-MOC-01',
    codigo_curto: 'BMC',
    nome: 'Bordado | Direto | Mochila',
    grupo_tecnica: 'BORDADO',
    max_cores: 1,
    usa_faixa_dimensional: true,
    preco_minimo_unitario: '1.0',
    ordem_exibicao: 42,
  },
  {
    ...BASE,
    id: '43b136c9-b94a-44c2-b4f2-f572f34449ed',
    codigo: 'ETQ1-01',
    codigo_curto: 'ETQ1',
    nome: 'Etiqueta | 1 Cor',
    grupo_tecnica: 'ETIQUETA',
    max_cores: 1,
    preco_minimo_unitario: '0.05',
    preco_maximo_unitario: '4.00',
    ordem_exibicao: 91,
  },
  {
    ...BASE,
    id: 'b78d0346-50eb-4e9e-b7e5-de10a870b55b',
    codigo: 'ETQ1-02',
    codigo_curto: 'ETQ2',
    nome: 'Etiqueta | Full Color',
    grupo_tecnica: 'ETIQUETA',
    preco_minimo_unitario: '0.08',
    preco_maximo_unitario: '6.00',
    ordem_exibicao: 92,
  },
  {
    ...BASE,
    id: '06f85361-cae8-46d9-a63c-e6adccb27539',
    codigo: 'UVDIG-CIL-01',
    codigo_curto: 'UC',
    nome: 'Impressão Digital UV | Rotativo 360° | Sem Verniz | Metal',
    grupo_tecnica: 'UV_DIGITAL',
    max_cores: 10,
    preco_minimo_unitario: '1.00',
    ordem_exibicao: 33,
  },
];

function hookResult(over: Record<string, unknown> = {}) {
  return {
    rows: ROWS,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    truncada: false,
    ...over,
  };
}

beforeEach(() => {
  mockHook.mockReset();
});

describe('OfficialPriceTablesPanel', () => {
  it('lista as tabelas e o total de grupos', () => {
    mockHook.mockReturnValue(hookResult());
    render(<OfficialPriceTablesPanel />);
    expect(screen.getByTestId('official-price-tables-panel')).toBeInTheDocument();
    expect(screen.getByTestId('tabelas-total')).toHaveTextContent('4 em vigor');
    expect(screen.getByTestId('tabelas-total')).toHaveTextContent('3 grupos');
    expect(screen.getByText('BORD-MOC-01')).toBeInTheDocument();
    expect(screen.getByText('UVDIG-CIL-01')).toBeInTheDocument();
  });

  it('mostra erro com botão de retry', () => {
    mockHook.mockReturnValue(hookResult({ error: new Error('permission denied'), rows: [] }));
    render(<OfficialPriceTablesPanel />);
    expect(screen.getByTestId('tabelas-retry')).toBeInTheDocument();
    expect(screen.getByText(/permission denied/)).toBeInTheDocument();
  });

  it('mostra skeleton enquanto carrega', () => {
    mockHook.mockReturnValue(hookResult({ isLoading: true, rows: [] }));
    render(<OfficialPriceTablesPanel />);
    expect(screen.getByTestId('tabelas-loading')).toBeInTheDocument();
  });

  it('mostra estado vazio quando não há tabela ativa', () => {
    mockHook.mockReturnValue(hookResult({ rows: [] }));
    render(<OfficialPriceTablesPanel />);
    expect(screen.getByTestId('tabelas-empty')).toBeInTheDocument();
  });

  it('alerta quando tabela ativa está fora da janela de validade', () => {
    const vencida = { ...ROWS[0], id: 'venc', validade_fim: '2020-01-01' };
    mockHook.mockReturnValue(hookResult({ rows: [...ROWS, vencida] }));
    render(<OfficialPriceTablesPanel />);
    expect(screen.getByTestId('tabelas-inconsistentes')).toHaveTextContent('1 tabela(s)');
  });
});

describe('janelaValidadeInconsistente', () => {
  it('é falso sem prazo nenhum', () => {
    expect(janelaValidadeInconsistente(ROWS[0], '2026-12-07')).toBe(false);
  });

  it('é verdadeiro com validade_fim no passado', () => {
    expect(janelaValidadeInconsistente({ ...BASE, validade_fim: '2026-11-30' }, '2026-12-07')).toBe(
      true,
    );
  });

  it('é verdadeiro com validade_inicio no futuro', () => {
    expect(
      janelaValidadeInconsistente({ ...BASE, validade_inicio: '2027-01-01' }, '2026-12-07'),
    ).toBe(true);
  });

  it('é falso dentro da janela', () => {
    expect(
      janelaValidadeInconsistente(
        { ...BASE, validade_inicio: '2026-01-01', validade_fim: '2027-01-01' },
        '2026-12-07',
      ),
    ).toBe(false);
  });
});

describe('resumirTabelas', () => {
  it('agrupa por grupo técnico e pega o menor piso', () => {
    const resumo = resumirTabelas(ROWS);
    expect(resumo.map((g) => g.grupo)).toEqual(['ETIQUETA', 'BORDADO', 'UV_DIGITAL']);
    const etiqueta = resumo.find((g) => g.grupo === 'ETIQUETA');
    expect(etiqueta?.tabelas).toBe(2);
    expect(etiqueta?.pisoMinimo).toBe(0.05);
    const bordado = resumo.find((g) => g.grupo === 'BORDADO');
    expect(bordado?.faixaDimensional).toBe(1);
  });

  it('cai em SEM GRUPO quando grupo_tecnica é nulo', () => {
    const resumo = resumirTabelas([{ ...BASE, id: 'a' }]);
    expect(resumo[0].grupo).toBe('SEM GRUPO');
    expect(resumo[0].pisoMinimo).toBeNull();
  });
});
