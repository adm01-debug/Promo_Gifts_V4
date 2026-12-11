import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import {
  EngravingCoveragePanel,
  agruparParadoxos,
  classeDaSeveridade,
  formatarLargura,
  formatarPct,
  paraNumero,
  resumirCobertura,
} from '../EngravingCoveragePanel';
import type {
  CoberturaRow,
  EngravingCoverageData,
  ParadoxoRow,
} from '@/hooks/gravacao/useEngravingCoverage';

const mockUseEngravingCoverage = vi.fn();

// Mock parcial: o hook é trocado, mas PARADOXOS_LIMIT e os tipos continuam os
// reais — o painel cita o limite na mensagem de truncamento.
vi.mock('@/hooks/gravacao/useEngravingCoverage', async () => {
  const real = await vi.importActual('@/hooks/gravacao/useEngravingCoverage');
  return {
    ...(real as Record<string, unknown>),
    useEngravingCoverage: () => mockUseEngravingCoverage(),
  };
});

// ── Dados reais de produção (doufsxqlfjyuvxuezpln, 2026-12-07) ──────────
const COBERTURA: CoberturaRow[] = [
  {
    grupo_tecnica: 'LASER',
    codigo_tabela: 'PLAQ-MOC-01',
    tecnica_nome: 'Plaquinha | Mochila | Integrada de Fábrica',
    tecnica_ativa: true,
    produtos_configurados: 834,
    total_areas_configuradas: 834,
    min_largura_cm: '4.00',
    max_largura_cm: '4.00',
    avg_largura_cm: '4.00',
    pct_produtos_ativos: '10.36',
  },
  {
    grupo_tecnica: 'SERIGRAFIA',
    codigo_tabela: 'SERIUV-CIL-03',
    tecnica_nome: 'Serigrafia Vinílica | UV | Cilíndrica | Plástico',
    tecnica_ativa: true,
    produtos_configurados: 517,
    total_areas_configuradas: 1034,
    min_largura_cm: '6.00',
    max_largura_cm: '8.00',
    avg_largura_cm: '7.79',
    pct_produtos_ativos: '6.42',
  },
  {
    grupo_tecnica: 'TAMPOGRAFIA',
    codigo_tabela: 'TAMPO-PL-01',
    tecnica_nome: 'Tampografia | Plástico',
    tecnica_ativa: true,
    produtos_configurados: 517,
    total_areas_configuradas: 1034,
    min_largura_cm: '3.00',
    max_largura_cm: '3.00',
    avg_largura_cm: '3.00',
    pct_produtos_ativos: '6.42',
  },
  {
    // Técnica ligada que nenhum produto usa: 7 linhas assim em produção.
    grupo_tecnica: 'BORDADO',
    codigo_tabela: 'BORD-BON-01',
    tecnica_nome: 'Bordado | Boné',
    tecnica_ativa: true,
    produtos_configurados: 0,
    total_areas_configuradas: 0,
    min_largura_cm: null,
    max_largura_cm: null,
    avg_largura_cm: null,
    pct_produtos_ativos: '0.00',
  },
  {
    grupo_tecnica: 'LASER',
    codigo_tabela: 'LASER-MD-99',
    tecnica_nome: 'Laser | Madeira | Legado',
    tecnica_ativa: false,
    produtos_configurados: 0,
    total_areas_configuradas: 0,
    min_largura_cm: null,
    max_largura_cm: null,
    avg_largura_cm: null,
    pct_produtos_ativos: null,
  },
];

const PARADOXO_BASE: Omit<ParadoxoRow, 'produto_sku'> = {
  codigo_paradoxo: 'P2',
  descricao: 'Produto ativo sem técnica configurada',
  codigo_tabela: null,
  nome: null,
  grupo_tecnica: null,
  location_code: null,
  detalhe: null,
  severidade: 'MEDIO',
};

const PARADOXOS: ParadoxoRow[] = Array.from({ length: 3 }, (_, i) => ({
  ...PARADOXO_BASE,
  produto_sku: `SKU-${i + 1}`,
}));

const DADOS: EngravingCoverageData = {
  cobertura: COBERTURA,
  grupos: [],
  paradoxos: PARADOXOS,
  totalParadoxos: 4390,
  truncado: true,
};

function estado(over: Partial<ReturnType<typeof base>> = {}) {
  return { ...base(), ...over };
}
function base() {
  return {
    data: DADOS,
    isLoading: false,
    isError: false,
    error: null as Error | null,
    refetch: vi.fn(),
  };
}

beforeEach(() => {
  mockUseEngravingCoverage.mockReset();
});

describe('paraNumero', () => {
  it('aceita o numeric como string, que é como o PostgREST entrega', () => {
    expect(paraNumero('10.36')).toBe(10.36);
  });
  it('aceita número', () => {
    expect(paraNumero(7.79)).toBe(7.79);
  });
  it('devolve null para nulo e para texto que não é número', () => {
    expect(paraNumero(null)).toBeNull();
    expect(paraNumero('sem valor')).toBeNull();
  });
});

describe('resumirCobertura', () => {
  it('conta ativas, desligadas e grupos das linhas reais', () => {
    const r = resumirCobertura(COBERTURA);
    expect(r.tabelas).toBe(5);
    expect(r.ativas).toBe(4);
    expect(r.inativas).toBe(1);
    expect(r.grupos).toBe(4);
  });

  it('separa técnica ligada sem nenhum produto de técnica desligada sem produto', () => {
    const r = resumirCobertura(COBERTURA);
    expect(r.semProduto).toBe(2);
    expect(r.ativasSemProduto).toBe(1);
    expect(r.inativasComProduto).toBe(0);
  });

  it('acusa técnica desligada que ainda tem produto apontando para ela', () => {
    const r = resumirCobertura([
      { ...COBERTURA[4], tecnica_ativa: false, produtos_configurados: 12 },
    ]);
    expect(r.inativasComProduto).toBe(1);
  });

  it('trata produtos_configurados nulo como zero', () => {
    const r = resumirCobertura([{ ...COBERTURA[0], produtos_configurados: null }]);
    expect(r.semProduto).toBe(1);
    expect(r.ativasSemProduto).toBe(1);
  });

  it('devolve zeros para lista vazia', () => {
    expect(resumirCobertura([])).toEqual({
      tabelas: 0,
      ativas: 0,
      inativas: 0,
      semProduto: 0,
      ativasSemProduto: 0,
      inativasComProduto: 0,
      grupos: 0,
    });
  });
});

describe('agruparParadoxos', () => {
  it('agrupa por código e conta as linhas carregadas', () => {
    const r = agruparParadoxos(PARADOXOS);
    expect(r).toHaveLength(1);
    expect(r[0]).toEqual({
      codigo: 'P2',
      descricao: 'Produto ativo sem técnica configurada',
      severidade: 'MEDIO',
      linhas: 3,
    });
  });

  it('ordena do mais frequente para o menos e desempata pelo código', () => {
    const r = agruparParadoxos([
      ...PARADOXOS,
      { ...PARADOXO_BASE, codigo_paradoxo: 'P9', produto_sku: 'X' },
      { ...PARADOXO_BASE, codigo_paradoxo: 'P1', produto_sku: 'Y' },
    ]);
    expect(r.map((x) => x.codigo)).toEqual(['P2', 'P1', 'P9']);
  });

  it('rotula código, descrição e severidade ausentes em vez de quebrar', () => {
    const r = agruparParadoxos([
      {
        ...PARADOXO_BASE,
        codigo_paradoxo: null,
        descricao: null,
        severidade: null,
        produto_sku: 'Z',
      },
    ]);
    expect(r[0].codigo).toBe('sem código');
    expect(r[0].descricao).toBe('sem descrição');
    expect(r[0].severidade).toBe('SEM SEVERIDADE');
  });

  it('devolve lista vazia sem paradoxo', () => {
    expect(agruparParadoxos([])).toEqual([]);
  });
});

describe('classeDaSeveridade', () => {
  it('pinta MEDIO de âmbar, que é a severidade dos 4.390 paradoxos reais', () => {
    expect(classeDaSeveridade('MEDIO')).toContain('amber');
  });
  it('aceita a grafia com acento', () => {
    expect(classeDaSeveridade('MÉDIO')).toContain('amber');
    expect(classeDaSeveridade('CRÍTICO')).toContain('red');
  });
  it('pinta ALTO de vermelho e o desconhecido de neutro', () => {
    expect(classeDaSeveridade('ALTO')).toContain('red');
    expect(classeDaSeveridade(null)).toContain('muted');
  });
});

describe('formatarPct e formatarLargura', () => {
  it('formata percentual em pt-BR', () => {
    expect(formatarPct('10.36')).toBe('10,36%');
  });
  it('mostra travessão quando não há percentual', () => {
    expect(formatarPct(null)).toBe('—');
  });
  it('mostra faixa quando mínimo e máximo diferem', () => {
    expect(formatarLargura('6.00', '8.00')).toBe('6–8 cm');
  });
  it('mostra um só valor quando mínimo e máximo são iguais', () => {
    expect(formatarLargura('4.00', '4.00')).toBe('4 cm');
  });
  it('mostra travessão quando não há largura', () => {
    expect(formatarLargura(null, null)).toBe('—');
  });
});

describe('EngravingCoveragePanel', () => {
  it('mostra o esqueleto enquanto carrega', () => {
    mockUseEngravingCoverage.mockReturnValue(estado({ data: undefined, isLoading: true }));
    render(<EngravingCoveragePanel />);
    expect(screen.getByTestId('gravacao-cobertura-loading')).toBeInTheDocument();
  });

  it('mostra o erro com a mensagem do banco e um botão de tentar de novo', async () => {
    const refetch = vi.fn();
    mockUseEngravingCoverage.mockReturnValue(
      estado({
        data: undefined,
        isError: true,
        error: new Error('permission denied for view v_gravacao_cobertura'),
        refetch,
      }),
    );
    render(<EngravingCoveragePanel />);
    expect(screen.getByTestId('gravacao-cobertura-erro')).toHaveTextContent('permission denied');
    await userEvent.click(screen.getByTestId('gravacao-cobertura-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra o estado vazio quando não há tabela nem paradoxo', () => {
    mockUseEngravingCoverage.mockReturnValue(
      estado({
        data: { cobertura: [], grupos: [], paradoxos: [], totalParadoxos: 0, truncado: false },
      }),
    );
    render(<EngravingCoveragePanel />);
    expect(screen.getByTestId('gravacao-cobertura-empty')).toBeInTheDocument();
  });

  it('usa o total contado no banco, não o tamanho da lista carregada', () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    expect(screen.getByTestId('gravacao-total-paradoxos')).toHaveTextContent('4.390');
  });

  it('avisa que a lista está truncada e de onde vem cada número', () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    expect(screen.getByTestId('gravacao-truncada')).toHaveTextContent('500');
  });

  it('não mostra o aviso de truncamento quando a lista está inteira', () => {
    mockUseEngravingCoverage.mockReturnValue(
      estado({ data: { ...DADOS, totalParadoxos: 3, truncado: false } }),
    );
    render(<EngravingCoveragePanel />);
    expect(screen.queryByTestId('gravacao-truncada')).not.toBeInTheDocument();
  });

  it('destaca a técnica ligada que nenhum produto usa', () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    expect(screen.getByTestId('gravacao-ativas-sem-produto')).toHaveTextContent('1');
  });

  it('mostra o paradoxo com severidade e descrição do banco', () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    const bloco = screen.getByTestId('gravacao-paradoxos');
    expect(bloco).toHaveTextContent('P2');
    expect(bloco).toHaveTextContent('Produto ativo sem técnica configurada');
    expect(bloco).toHaveTextContent('MEDIO');
  });

  it('lista as tabelas com produtos, áreas e largura', () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    const tabela = screen.getByTestId('gravacao-tabelas');
    expect(tabela).toHaveTextContent('PLAQ-MOC-01');
    expect(tabela).toHaveTextContent('834');
    expect(tabela).toHaveTextContent('6–8 cm');
  });

  it('marca a técnica desligada na linha', () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    expect(screen.getByTestId('gravacao-tabelas')).toHaveTextContent('desligada');
  });

  it('filtra por código de tabela', async () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    await userEvent.type(screen.getByTestId('gravacao-busca'), 'TAMPO');
    const tabela = screen.getByTestId('gravacao-tabelas');
    expect(tabela).toHaveTextContent('TAMPO-PL-01');
    expect(tabela).not.toHaveTextContent('PLAQ-MOC-01');
  });

  it('filtra por grupo de técnica', async () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    await userEvent.type(screen.getByTestId('gravacao-busca'), 'serigrafia');
    expect(screen.getByTestId('gravacao-tabelas')).toHaveTextContent('SERIUV-CIL-03');
    expect(screen.getByTestId('gravacao-tabelas')).not.toHaveTextContent('TAMPO-PL-01');
  });

  it('avisa quando o filtro não devolve nada, em vez de tabela vazia', async () => {
    mockUseEngravingCoverage.mockReturnValue(estado());
    render(<EngravingCoveragePanel />);
    await userEvent.type(screen.getByTestId('gravacao-busca'), 'nao-existe-zzz');
    expect(screen.getByTestId('gravacao-sem-resultado')).toBeInTheDocument();
    expect(screen.queryByTestId('gravacao-tabelas')).not.toBeInTheDocument();
  });
});
