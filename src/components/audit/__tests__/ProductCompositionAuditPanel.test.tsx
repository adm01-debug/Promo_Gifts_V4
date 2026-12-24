/**
 * Testes do ProductCompositionAuditPanel.
 *
 * Os números e as linhas abaixo são o payload real de produção
 * (`public.v_product_compositions_public`, projeto doufsxqlfjyuvxuezpln,
 * leitura de 2026-12-07): 8.047 produtos, 6.926 fechando 100%, 907 com
 * material cadastrado e soma errada (de 50% a 250%) e 214 sem material.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import {
  ProductCompositionAuditPanel,
  desvioDeCem,
  materiaisDaLinha,
  paraNumero,
} from '../ProductCompositionAuditPanel';
import type { ProductCompositionRow } from '@/hooks/products/useProductCompositions';

const mockUseProductCompositions = vi.fn();
// Mock parcial: só o hook de rede é trocado. `lerMaterial` continua o real,
// porque é ele que normaliza o `json[]` que o PostgREST devolve.
vi.mock('@/hooks/products/useProductCompositions', async () => {
  const real = await vi.importActual('@/hooks/products/useProductCompositions');
  return {
    ...(real as Record<string, unknown>),
    useProductCompositions: () => mockUseProductCompositions(),
  };
});

const LINHAS: ProductCompositionRow[] = [
  {
    product_id: '17cc5f5a-8168-4d9a-9227-637e8e599b2f',
    product_name: 'Prendedor de embalagem em poliestireno - fumê',
    total_materials: 3,
    total_percentage: '250.00',
    materials_detail: [
      {
        material_id: '2ad2ac4e-3131-4114-a204-b7f2288079a6',
        material_name: 'Poliestireno - PS',
        group_name: 'Plásticos Rígidos',
        part: 'corpo',
        percentage: 100,
      },
      {
        material_id: 'e0a1a83e-7ea7-41c8-87f9-87b2ad85be9e',
        material_name: 'Plástico Genérico',
        group_name: 'Plásticos Rígidos',
        part: 'corpo',
        percentage: 100,
      },
      {
        material_id: '7ca6b9b4-ea7b-4549-b65f-2b0cf5f34e07',
        material_name: 'Metal Genérico',
        group_name: 'Metais',
        part: 'corpo',
        percentage: 50,
      },
    ],
  },
  {
    product_id: '27da8c64-0f86-40ad-9c37-8e271344e4dc',
    product_name: 'Copo plástico em fibra de trigo - vermelho, 400ml',
    total_materials: 3,
    total_percentage: '250.00',
    materials_detail: [
      {
        material_id: '3a45439b-290d-476c-83ca-b89464e6b9e9',
        material_name: 'Plástico - PET',
        group_name: 'Plásticos Flexíveis',
        part: 'corpo',
        percentage: 100,
      },
    ],
  },
  {
    product_id: '0296dbff-dc5f-4559-965b-0708d4487989',
    product_name: 'Prendedores de embalagem em poliestireno - azul - 4 pçs',
    total_materials: 1,
    total_percentage: '50.00',
    materials_detail: null,
  },
  {
    // Caso real: material cadastrado com o percentual em branco, então a
    // soma vem NULL. `neq.100` sozinho descartaria esta linha.
    product_id: 'c8d1b48d-5f3c-4527-b1c6-28624ed657fd',
    product_name: 'Mala de bordo em plástico ABS e poliéster 600D',
    total_materials: 4,
    total_percentage: null,
    materials_detail: [
      {
        material_id: 'c8d1b48d-5f3c-4527-b1c6-28624ed657fd',
        material_name: 'ABS (Acrilonitrila Butadieno Estireno)',
        group_name: 'Plásticos Rígidos',
        part: 'corpo',
        percentage: null,
      },
    ],
  },
];

function estado(overrides: Record<string, unknown> = {}) {
  return {
    rows: LINHAS,
    total: 8047,
    somaCorreta: 6926,
    semMaterial: 214,
    somaInvalida: 907,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    truncada: false,
    ...overrides,
  };
}

describe('paraNumero / desvioDeCem', () => {
  it('converte o numeric que o PostgREST devolve como string', () => {
    expect(paraNumero('250.00')).toBe(250);
    expect(paraNumero(100)).toBe(100);
    expect(paraNumero(null)).toBeNull();
    expect(paraNumero('abc')).toBeNull();
  });

  it('mede o quanto a soma passa ou falta de 100', () => {
    expect(desvioDeCem('250.00')).toBe(150);
    expect(desvioDeCem('50.00')).toBe(-50);
    expect(desvioDeCem('100')).toBe(0);
    expect(desvioDeCem(null)).toBeNull();
  });
});

describe('materiaisDaLinha', () => {
  it('lê os materiais vindos como objeto', () => {
    const materiais = materiaisDaLinha(LINHAS[0]);
    expect(materiais).toHaveLength(3);
    expect(materiais[0].material_name).toBe('Poliestireno - PS');
  });

  it('lê os materiais vindos como string JSON (json[] do PostgREST)', () => {
    const linha: ProductCompositionRow = {
      ...LINHAS[1],
      materials_detail: ['{"material_name":"Algodão","percentage":60}'],
    };
    const materiais = materiaisDaLinha(linha);
    expect(materiais).toHaveLength(1);
    expect(materiais[0].material_name).toBe('Algodão');
  });

  it('não quebra com detalhe nulo ou lixo', () => {
    expect(materiaisDaLinha(LINHAS[2])).toEqual([]);
    const linha: ProductCompositionRow = { ...LINHAS[2], materials_detail: ['{quebrado', null] };
    expect(materiaisDaLinha(linha)).toEqual([]);
  });
});

describe('ProductCompositionAuditPanel', () => {
  beforeEach(() => {
    mockUseProductCompositions.mockReset();
  });

  it('mostra os quatro totais de produção', () => {
    mockUseProductCompositions.mockReturnValue(estado());
    render(<ProductCompositionAuditPanel />);
    expect(screen.getByTestId('composicao-total')).toHaveTextContent('8.047');
    expect(screen.getByTestId('composicao-corretas')).toHaveTextContent('6.926');
    expect(screen.getByTestId('composicao-invalidas')).toHaveTextContent('907');
    expect(screen.getByTestId('composicao-sem-material')).toHaveTextContent('214');
  });

  it('alerta com o total fora do padrão e o percentual', () => {
    mockUseProductCompositions.mockReturnValue(estado());
    render(<ProductCompositionAuditPanel />);
    // 907 + 214 = 1.121 de 8.047 = 13,9%
    const alerta = screen.getByTestId('composicao-alerta');
    expect(alerta).toHaveTextContent('1.121');
    expect(alerta).toHaveTextContent('13,9%');
  });

  it('lista produto, soma, desvio e os materiais cadastrados', () => {
    mockUseProductCompositions.mockReturnValue(estado());
    render(<ProductCompositionAuditPanel />);
    const tabela = screen.getByTestId('composicao-rows');
    expect(
      within(tabela).getByText('Prendedor de embalagem em poliestireno - fumê'),
    ).toBeInTheDocument();
    expect(within(tabela).getAllByText('250%').length).toBeGreaterThan(0);
    expect(within(tabela).getAllByText('+150').length).toBeGreaterThan(0);
    expect(within(tabela).getByText('Metal Genérico 50%')).toBeInTheDocument();
  });

  it('mostra desvio negativo quando a soma fica abaixo de 100', () => {
    mockUseProductCompositions.mockReturnValue(estado());
    render(<ProductCompositionAuditPanel />);
    expect(within(screen.getByTestId('composicao-rows')).getByText('-50')).toBeInTheDocument();
  });

  it('marca como "sem percentual" o produto que tem material mas soma em branco', () => {
    mockUseProductCompositions.mockReturnValue(estado());
    render(<ProductCompositionAuditPanel />);
    const tabela = screen.getByTestId('composicao-rows');
    expect(
      within(tabela).getByText('Mala de bordo em plástico ABS e poliéster 600D'),
    ).toBeInTheDocument();
    expect(within(tabela).getByText('sem percentual')).toBeInTheDocument();
    expect(
      within(tabela).getByText('ABS (Acrilonitrila Butadieno Estireno) —'),
    ).toBeInTheDocument();
  });

  it('filtra por nome do produto', () => {
    mockUseProductCompositions.mockReturnValue(estado());
    render(<ProductCompositionAuditPanel />);
    fireEvent.change(screen.getByTestId('composicao-busca'), { target: { value: 'copo' } });
    const tabela = screen.getByTestId('composicao-rows');
    expect(
      within(tabela).getByText('Copo plástico em fibra de trigo - vermelho, 400ml'),
    ).toBeInTheDocument();
    expect(within(tabela).queryByText('Prendedor de embalagem em poliestireno - fumê')).toBeNull();
  });

  it('avisa quando o filtro não devolve nada', () => {
    mockUseProductCompositions.mockReturnValue(estado());
    render(<ProductCompositionAuditPanel />);
    fireEvent.change(screen.getByTestId('composicao-busca'), { target: { value: 'zzzz' } });
    expect(screen.getByTestId('composicao-sem-resultado')).toBeInTheDocument();
  });

  it('avisa que a lista foi cortada, dizendo quantos de quantos', () => {
    mockUseProductCompositions.mockReturnValue(estado({ truncada: true }));
    render(<ProductCompositionAuditPanel />);
    const aviso = screen.getByTestId('composicao-truncada');
    expect(aviso).toHaveTextContent('4');
    expect(aviso).toHaveTextContent('907');
  });

  it('mostra erro com botão de tentar de novo', () => {
    const refetch = vi.fn();
    mockUseProductCompositions.mockReturnValue(
      estado({ error: new Error('permission denied'), refetch }),
    );
    render(<ProductCompositionAuditPanel />);
    fireEvent.click(screen.getByTestId('composicao-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra o esqueleto enquanto carrega', () => {
    mockUseProductCompositions.mockReturnValue(estado({ isLoading: true }));
    render(<ProductCompositionAuditPanel />);
    expect(screen.getByTestId('composicao-loading')).toBeInTheDocument();
  });

  it('mostra estado vazio quando não há composição cadastrada', () => {
    mockUseProductCompositions.mockReturnValue(
      estado({ rows: [], total: 0, somaCorreta: 0, semMaterial: 0, somaInvalida: 0 }),
    );
    render(<ProductCompositionAuditPanel />);
    expect(screen.getByTestId('composicao-empty')).toBeInTheDocument();
  });
});
