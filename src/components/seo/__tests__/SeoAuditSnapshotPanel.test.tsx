import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import {
  SeoAuditSnapshotPanel,
  contarProblemas,
  diasDesde,
  faixaDaNota,
  formatarDia,
  lerProblemas,
  tituloDaLinha,
} from '../SeoAuditSnapshotPanel';
import type { SeoAuditRow } from '@/hooks/products/useSeoAuditSnapshot';

const mockUseSeoAuditSnapshot = vi.fn();

// Mock parcial: só o hook de rede é trocado. As funções puras do painel
// (faixaDaNota, lerProblemas, contarProblemas…) continuam as reais.
vi.mock('@/hooks/products/useSeoAuditSnapshot', async () => {
  const real = await vi.importActual('@/hooks/products/useSeoAuditSnapshot');
  return {
    ...(real as Record<string, unknown>),
    useSeoAuditSnapshot: () => mockUseSeoAuditSnapshot(),
  };
});

/** Registros reais da rodada de 2026-07-16 (produção, lidos em 2026-12-07). */
const MOCHILA: SeoAuditRow = {
  entity_id: '11111111-1111-1111-1111-111111111111',
  entity_type: 'product',
  seo_score: 37,
  previous_score: 0,
  issues: [
    'Nome muito curto (mínimo 10 caracteres)',
    'Meta description fora do tamanho ideal (100-170 chars)',
    'Descrição não definida',
    'Descrição curta não definida ou muito breve (ideal 30+ chars)',
    'Sem imagens cadastradas',
  ],
  meta_snapshot: {
    slug: 'mochila-43f8f05b',
    scored_at: '2026-07-16T05:30:00.380547+00:00',
    meta_title: 'Mochila - Outros | Promo Brindes',
  },
  audited_at: '2026-07-16 05:30:00.380547+00',
  audit_trigger: 'scheduled',
};

const ESPADA: SeoAuditRow = {
  entity_id: '22222222-2222-2222-2222-222222222222',
  entity_type: 'product',
  seo_score: 45,
  previous_score: 45,
  issues: [
    'Nome muito curto (mínimo 10 caracteres)',
    'Meta title fora do tamanho ideal (30-70 chars)',
    'Meta description fora do tamanho ideal (100-170 chars)',
    'Descrição não definida',
    'Descrição curta não definida ou muito breve (ideal 30+ chars)',
    'Poucas imagens (ideal 5+)',
  ],
  meta_snapshot: {
    slug: 'espada',
    scored_at: '2026-07-16T05:30:00.380547+00:00',
    meta_title: 'Espada | Promo Brindes',
  },
  audited_at: '2026-07-16 05:30:00.380547+00',
  audit_trigger: 'scheduled',
};

const CANECA: SeoAuditRow = {
  entity_id: '33333333-3333-3333-3333-333333333333',
  entity_type: 'product',
  seo_score: 72,
  previous_score: 72,
  issues: ['Descrição poderia ser mais detalhada (ideal 300+ chars)'],
  meta_snapshot: { slug: 'caneca-ceramica-325ml', meta_title: 'Caneca de cerâmica 325ml' },
  audited_at: '2026-07-16 05:30:00.380547+00',
  audit_trigger: 'scheduled',
};

const SEM_SNAPSHOT: SeoAuditRow = {
  entity_id: '44444444-4444-4444-4444-444444444444',
  entity_type: 'product',
  seo_score: 88,
  previous_score: 88,
  issues: null,
  meta_snapshot: null,
  audited_at: '2026-07-16 05:30:00.380547+00',
  audit_trigger: 'scheduled',
};

/** Totais exatos da rodada de 16/07/2026, medidos no banco. */
const BASE = {
  rows: [MOCHILA, ESPADA, CANECA, SEM_SNAPSHOT],
  total: 7269,
  criticos: 14,
  aMelhorar: 1088,
  bons: 6167,
  rodadaEm: '2026-07-16 05:30:00.380547+00',
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
};

const HOJE = '2026-12-07T12:00:00.000Z';

beforeEach(() => {
  mockUseSeoAuditSnapshot.mockReset();
  mockUseSeoAuditSnapshot.mockReturnValue(BASE);
});

describe('faixaDaNota', () => {
  it('classifica pelas faixas do painel', () => {
    expect(faixaDaNota(37)).toBe('critico');
    expect(faixaDaNota(49)).toBe('critico');
    expect(faixaDaNota(50)).toBe('melhorar');
    expect(faixaDaNota(79)).toBe('melhorar');
    expect(faixaDaNota(80)).toBe('bom');
    expect(faixaDaNota(100)).toBe('bom');
  });

  it('trata nota ausente sem fingir que é zero', () => {
    expect(faixaDaNota(null)).toBe('sem_nota');
    expect(faixaDaNota(Number.NaN)).toBe('sem_nota');
  });
});

describe('lerProblemas', () => {
  it('lê o array do jsonb', () => {
    expect(lerProblemas(['Descrição não definida'])).toEqual(['Descrição não definida']);
  });

  it('lê o array mesmo se vier como texto JSON', () => {
    expect(lerProblemas('["Sem imagens cadastradas"]')).toEqual(['Sem imagens cadastradas']);
  });

  it('devolve lista vazia para nulo, objeto e texto inválido', () => {
    expect(lerProblemas(null)).toEqual([]);
    expect(lerProblemas({ a: 1 })).toEqual([]);
    expect(lerProblemas('nao-e-json')).toEqual([]);
  });

  it('descarta itens que não são texto nem problema', () => {
    expect(lerProblemas(['ok', 7, null])).toEqual(['ok']);
  });

  // product_seo.seo_issues mistura texto e objeto na mesma lista; os `critical`
  // vêm como objeto e sumiam do painel quando só o texto era lido.
  it('lê o problema gravado como objeto, pela mensagem', () => {
    expect(
      lerProblemas([
        'Sem imagens cadastradas',
        {
          code: 'MISSING_PRIMARY_IMAGE',
          message: 'Produto desativado: sem imagem primária em nenhuma fonte.',
          severity: 'critical',
        },
      ]),
    ).toEqual([
      'Sem imagens cadastradas',
      'Produto desativado: sem imagem primária em nenhuma fonte.',
    ]);
  });

  it('cai para o código quando o objeto não traz mensagem', () => {
    expect(lerProblemas([{ code: 'MISSING_PRIMARY_IMAGE', severity: 'critical' }])).toEqual([
      'MISSING_PRIMARY_IMAGE',
    ]);
  });

  it('ignora objeto sem código nem mensagem', () => {
    expect(lerProblemas([{ severity: 'critical' }])).toEqual([]);
  });
});

describe('tituloDaLinha', () => {
  it('usa o meta_title do snapshot', () => {
    expect(tituloDaLinha(MOCHILA)).toEqual({
      titulo: 'Mochila - Outros | Promo Brindes',
      slug: 'mochila-43f8f05b',
    });
  });

  it('cai para o id quando o snapshot está vazio', () => {
    expect(tituloDaLinha(SEM_SNAPSHOT)).toEqual({
      titulo: '44444444-4444-4444-4444-444444444444',
      slug: null,
    });
  });
});

describe('diasDesde / formatarDia', () => {
  it('conta os dias desde a rodada', () => {
    expect(diasDesde('2026-07-16 05:30:00.380547+00', HOJE)).toBe(144);
  });

  it('devolve nulo sem data e para lixo', () => {
    expect(diasDesde(null, HOJE)).toBeNull();
    expect(diasDesde('nao-e-data', HOJE)).toBeNull();
  });

  it('formata o timestamp do Postgres', () => {
    expect(formatarDia('2026-07-16 05:30:00.380547+00')).toBe('16/07/2026');
    expect(formatarDia(null)).toBe('sem data');
  });
});

describe('contarProblemas', () => {
  it('ranqueia os problemas mais comuns', () => {
    const ranking = contarProblemas([MOCHILA, ESPADA, CANECA, SEM_SNAPSHOT], 10);
    // Quatro problemas empatam em 2; o desempate é alfabético, para o ranking
    // não mudar de ordem entre dois carregamentos iguais.
    expect(ranking.slice(0, 4)).toEqual([
      { problema: 'Descrição curta não definida ou muito breve (ideal 30+ chars)', n: 2 },
      { problema: 'Descrição não definida', n: 2 },
      { problema: 'Meta description fora do tamanho ideal (100-170 chars)', n: 2 },
      { problema: 'Nome muito curto (mínimo 10 caracteres)', n: 2 },
    ]);
    expect(ranking).toContainEqual({ problema: 'Poucas imagens (ideal 5+)', n: 1 });
  });

  it('respeita o limite pedido e corta em 6 por padrão', () => {
    expect(contarProblemas([MOCHILA, ESPADA], 2)).toHaveLength(2);
    expect(contarProblemas([MOCHILA, ESPADA, CANECA, SEM_SNAPSHOT])).toHaveLength(6);
  });

  it('não quebra com lista vazia', () => {
    expect(contarProblemas([])).toEqual([]);
  });
});

describe('SeoAuditSnapshotPanel', () => {
  it('mostra as faixas exatas medidas no banco', () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    expect(within(screen.getByTestId('seo-auditoria-total')).getByText('7269')).toBeTruthy();
    expect(within(screen.getByTestId('seo-auditoria-criticos')).getByText('14')).toBeTruthy();
    expect(within(screen.getByTestId('seo-auditoria-melhorar')).getByText('1088')).toBeTruthy();
    expect(within(screen.getByTestId('seo-auditoria-bons')).getByText('6167')).toBeTruthy();
  });

  it('avisa que a auditoria agendada parou', () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    const alerta = screen.getByTestId('seo-auditoria-alerta-parada');
    expect(alerta.textContent).toContain('144 dias');
    expect(alerta.textContent).toContain('16/07/2026');
  });

  it('não acusa parada quando a rodada é recente', () => {
    mockUseSeoAuditSnapshot.mockReturnValue({
      ...BASE,
      rodadaEm: '2026-12-06 05:30:00.380547+00',
    });
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    expect(screen.queryByTestId('seo-auditoria-alerta-parada')).toBeNull();
    expect(screen.getByTestId('seo-auditoria-rodada').textContent).toContain('1 dias');
  });

  it('mostra o ranking de problemas dizendo sobre quantas linhas', () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    const bloco = screen.getByTestId('seo-auditoria-problemas');
    expect(bloco.textContent).toContain('4 produtos de pior nota');
    expect(bloco.textContent).toContain('Descrição não definida');
  });

  it('lista os produtos com nota e problemas', () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    const rows = screen.getByTestId('seo-auditoria-rows');
    expect(within(rows).getByText('Mochila - Outros | Promo Brindes')).toBeTruthy();
    expect(within(rows).getByText('37')).toBeTruthy();
    expect(within(rows).getByText('/espada')).toBeTruthy();
    expect(within(rows).getByText(/Sem imagens cadastradas/)).toBeTruthy();
  });

  it('mostra "sem nota" em vez de inventar zero', () => {
    mockUseSeoAuditSnapshot.mockReturnValue({
      ...BASE,
      rows: [{ ...CANECA, seo_score: null }],
    });
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    expect(within(screen.getByTestId('seo-auditoria-rows')).getByText('sem nota')).toBeTruthy();
  });

  it('avisa que a lista está truncada', () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    expect(screen.getByTestId('seo-auditoria-truncada').textContent).toContain('7269');
  });

  it('filtra por faixa ao clicar no cartão', async () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    await userEvent.click(screen.getByTestId('seo-auditoria-criticos'));
    const rows = screen.getByTestId('seo-auditoria-rows');
    expect(within(rows).getByText('Espada | Promo Brindes')).toBeTruthy();
    expect(within(rows).queryByText('Caneca de cerâmica 325ml')).toBeNull();
  });

  it('busca por título e por slug', async () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    await userEvent.type(screen.getByTestId('seo-auditoria-busca'), 'caneca-ceramica');
    const rows = screen.getByTestId('seo-auditoria-rows');
    expect(within(rows).getByText('Caneca de cerâmica 325ml')).toBeTruthy();
    expect(within(rows).queryByText('Espada | Promo Brindes')).toBeNull();
  });

  it('avisa quando o filtro não devolve nada', async () => {
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    await userEvent.type(screen.getByTestId('seo-auditoria-busca'), 'produto-inexistente');
    expect(screen.getByTestId('seo-auditoria-sem-resultado')).toBeTruthy();
    expect(screen.queryByTestId('seo-auditoria-rows')).toBeNull();
  });

  it('oferece recarregar quando a consulta falha', async () => {
    const refetch = vi.fn();
    mockUseSeoAuditSnapshot.mockReturnValue({
      ...BASE,
      isError: true,
      error: new Error('permission denied for table seo_audit_log'),
      refetch,
    });
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    expect(screen.getByTestId('seo-auditoria-erro').textContent).toContain('permission denied');
    await userEvent.click(screen.getByTestId('seo-auditoria-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra o esqueleto enquanto carrega', () => {
    mockUseSeoAuditSnapshot.mockReturnValue({ ...BASE, isLoading: true });
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    expect(screen.getByTestId('seo-auditoria-loading')).toBeTruthy();
  });

  it('mostra o estado vazio quando a auditoria nunca rodou', () => {
    mockUseSeoAuditSnapshot.mockReturnValue({
      ...BASE,
      rows: [],
      total: 0,
      criticos: 0,
      aMelhorar: 0,
      bons: 0,
      rodadaEm: null,
    });
    render(<SeoAuditSnapshotPanel hoje={HOJE} />);
    expect(screen.getByTestId('seo-auditoria-empty')).toBeTruthy();
  });
});
