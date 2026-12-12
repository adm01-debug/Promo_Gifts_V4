import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import {
  EngravingAuditLogPanel,
  diffSnapshots,
  formatarData,
  rotuloTabela,
} from '../EngravingAuditLogPanel';

const mockUseEngravingAuditLog = vi.fn();
const mockUseEngravingAuditEntry = vi.fn();

// Mock parcial: só os dois hooks de rede são trocados. `diffSnapshots` continua
// o real, porque é ele que calcula o antes/depois que o painel mostra.
vi.mock('@/hooks/gravacao/useEngravingAuditLog', async () => {
  const real = await vi.importActual('@/hooks/gravacao/useEngravingAuditLog');
  return {
    ...(real as Record<string, unknown>),
    useEngravingAuditLog: () => mockUseEngravingAuditLog(),
    useEngravingAuditEntry: (id: number | null) => mockUseEngravingAuditEntry(id),
  };
});

/** Registros reais de `public.audit_log_gravacao` (produção, 2026-12-07). */
const LINHA_UVDIG = {
  id: 1171,
  tabela_origem: 'tabela_preco_gravacao_oficial',
  operacao: 'UPDATE',
  registro_id: '25a7a804-59f7-4c14-8dd4-2ee2a77ac6d4',
  codigo_tabela: 'UVDIG-PL-02',
  usuario: 'postgres',
  ts: '2026-12-06 18:01:46.256123+00',
};

const LINHA_SERI_UMB = {
  id: 1075,
  tabela_origem: 'tabela_preco_gravacao_oficial',
  operacao: 'UPDATE',
  registro_id: '0ada3001-2b35-4305-95f2-474d73b82490',
  codigo_tabela: 'SERI-UMB-01',
  usuario: 'postgres',
  ts: '2026-06-26 20:22:40.881631+00',
};

const LINHA_FAIXA_DELETE = {
  id: 980,
  tabela_origem: 'tabela_preco_gravacao_oficial_faixa',
  operacao: 'DELETE',
  registro_id: 'aa11bb22-cc33-dd44-ee55-ff6677889900',
  codigo_tabela: 'SERITEX-CAM-A4-01',
  usuario: 'postgres',
  ts: '2026-06-23 20:23:16.940866+00',
};

const LINHA_FAIXA_INSERT = {
  id: 420,
  tabela_origem: 'tabela_preco_gravacao_oficial_faixa',
  operacao: 'INSERT',
  registro_id: 'bb22cc33-dd44-ee55-ff66-778899001122',
  codigo_tabela: 'LASER-MD-01',
  usuario: 'postgres',
  ts: '2026-04-26 01:22:35.944978+00',
};

/** Totais medidos em produção: 1064 eventos, nenhum com `campos_alterados`. */
const BASE = {
  rows: [LINHA_UVDIG, LINHA_SERI_UMB, LINHA_FAIXA_DELETE, LINHA_FAIXA_INSERT],
  total: 1064,
  inserts: 223,
  updates: 828,
  deletes: 13,
  semCamposAlterados: 1064,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
};

const SEM_DETALHE = { snapshots: null, isLoading: false, isError: false, error: null };

beforeEach(() => {
  mockUseEngravingAuditLog.mockReset();
  mockUseEngravingAuditEntry.mockReset();
  mockUseEngravingAuditLog.mockReturnValue(BASE);
  mockUseEngravingAuditEntry.mockReturnValue(SEM_DETALHE);
});

describe('diffSnapshots', () => {
  it('lista só os campos que mudaram de verdade', () => {
    const campos = diffSnapshots(
      { custo_setup: 100, markup_percent: 115, nome: 'UV Digital' },
      { custo_setup: 180, markup_percent: 115, nome: 'UV Digital' },
    );
    expect(campos).toEqual([{ campo: 'custo_setup', antes: '100', depois: '180' }]);
  });

  it('trata array trocado como mudança (caso real do UVDIG-PL-02)', () => {
    const campos = diffSnapshots(
      { materiais_aplicaveis: ['plastico', 'acrilico'] },
      { materiais_aplicaveis: ['plastico', 'acrilico', 'papel', 'kraft', 'couro_sintetico'] },
    );
    expect(campos).toHaveLength(1);
    expect(campos[0].campo).toBe('materiais_aplicaveis');
    expect(campos[0].depois).toContain('couro_sintetico');
  });

  it('num INSERT (sem valor_antes) mostra todo campo como novo', () => {
    const campos = diffSnapshots(null, { preco_unitario: 12.5, quantidade_min: 1 });
    expect(campos.map((c) => c.campo)).toEqual(['preco_unitario', 'quantidade_min']);
    expect(campos.every((c) => c.antes === '—')).toBe(true);
  });

  it('num DELETE (sem valor_depois) mostra todo campo como removido', () => {
    const campos = diffSnapshots({ preco_unitario: 9.9 }, null);
    expect(campos).toEqual([{ campo: 'preco_unitario', antes: '9.9', depois: '—' }]);
  });

  it('não acusa mudança entre null e campo ausente', () => {
    expect(diffSnapshots({ validade_fim: null }, {})).toEqual([]);
  });

  it('dois snapshots iguais não geram nenhuma linha', () => {
    const snapshot = { custo_setup: 180, ativo: true };
    expect(diffSnapshots(snapshot, { ...snapshot })).toEqual([]);
  });
});

describe('formatarData / rotuloTabela', () => {
  it('formata o timestamp do Postgres sem quebrar no espaço', () => {
    expect(formatarData('2026-12-06 18:01:46.256123+00')).toMatch(/06\/12\/2026/);
  });

  it('diz "sem data" para nulo e para lixo', () => {
    expect(formatarData(null)).toBe('sem data');
    expect(formatarData('nao-e-data')).toBe('sem data');
  });

  it('traduz o nome técnico da tabela', () => {
    expect(rotuloTabela('tabela_preco_gravacao_oficial')).toBe('Tabela');
    expect(rotuloTabela('tabela_preco_gravacao_oficial_faixa')).toBe('Faixa de quantidade');
    expect(rotuloTabela('outra_coisa')).toBe('outra_coisa');
  });
});

describe('EngravingAuditLogPanel', () => {
  it('mostra os totais medidos em produção', () => {
    render(<EngravingAuditLogPanel />);
    expect(within(screen.getByTestId('gravacao-auditoria-total')).getByText('1064')).toBeTruthy();
    expect(within(screen.getByTestId('gravacao-auditoria-updates')).getByText('828')).toBeTruthy();
    expect(within(screen.getByTestId('gravacao-auditoria-inserts')).getByText('223')).toBeTruthy();
    expect(within(screen.getByTestId('gravacao-auditoria-deletes')).getByText('13')).toBeTruthy();
  });

  it('avisa que o log nunca gravou a lista de campos alterados', () => {
    render(<EngravingAuditLogPanel />);
    expect(screen.getByTestId('gravacao-auditoria-alerta-campos').textContent).toContain('1064');
  });

  it('não mostra o aviso quando o trigger passa a preencher os campos', () => {
    mockUseEngravingAuditLog.mockReturnValue({ ...BASE, semCamposAlterados: 0 });
    render(<EngravingAuditLogPanel />);
    expect(screen.queryByTestId('gravacao-auditoria-alerta-campos')).toBeNull();
  });

  it('mostra a data da alteração mais recente', () => {
    render(<EngravingAuditLogPanel />);
    expect(screen.getByTestId('gravacao-auditoria-ultima').textContent).toMatch(/06\/12\/2026/);
  });

  it('avisa que a lista está truncada', () => {
    render(<EngravingAuditLogPanel />);
    expect(screen.getByTestId('gravacao-auditoria-truncada').textContent).toContain('4');
  });

  it('lista os códigos de tabela alterados', () => {
    render(<EngravingAuditLogPanel />);
    const rows = screen.getByTestId('gravacao-auditoria-rows');
    expect(within(rows).getByText('UVDIG-PL-02')).toBeTruthy();
    expect(within(rows).getByText('SERI-UMB-01')).toBeTruthy();
    expect(within(rows).getByText('LASER-MD-01')).toBeTruthy();
  });

  it('filtra pelo código da tabela', async () => {
    render(<EngravingAuditLogPanel />);
    await userEvent.type(screen.getByTestId('gravacao-auditoria-busca'), 'SERI-UMB');
    const rows = screen.getByTestId('gravacao-auditoria-rows');
    expect(within(rows).getByText('SERI-UMB-01')).toBeTruthy();
    expect(within(rows).queryByText('UVDIG-PL-02')).toBeNull();
  });

  it('filtra por operação ao clicar no cartão', async () => {
    render(<EngravingAuditLogPanel />);
    await userEvent.click(screen.getByTestId('gravacao-auditoria-deletes'));
    const rows = screen.getByTestId('gravacao-auditoria-rows');
    expect(within(rows).getByText('SERITEX-CAM-A4-01')).toBeTruthy();
    expect(within(rows).queryByText('UVDIG-PL-02')).toBeNull();
  });

  it('avisa quando o filtro não devolve nada', async () => {
    render(<EngravingAuditLogPanel />);
    await userEvent.type(screen.getByTestId('gravacao-auditoria-busca'), 'TABELA-QUE-NAO-EXISTE');
    expect(screen.getByTestId('gravacao-auditoria-sem-resultado')).toBeTruthy();
    expect(screen.queryByTestId('gravacao-auditoria-rows')).toBeNull();
  });

  it('só busca os snapshots da linha aberta', async () => {
    render(<EngravingAuditLogPanel />);
    expect(mockUseEngravingAuditEntry).not.toHaveBeenCalled();

    mockUseEngravingAuditEntry.mockReturnValue({
      snapshots: {
        valor_antes: { custo_setup: 100, markup_percent: 115 },
        valor_depois: { custo_setup: 180, markup_percent: 115 },
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    await userEvent.click(screen.getByText('UVDIG-PL-02'));
    expect(mockUseEngravingAuditEntry).toHaveBeenCalledWith(1171);
    const detalhe = screen.getByTestId('gravacao-auditoria-detalhe');
    expect(within(detalhe).getByText('custo_setup')).toBeTruthy();
    expect(within(detalhe).getByText('180')).toBeTruthy();
    expect(within(detalhe).queryByText('markup_percent')).toBeNull();
  });

  it('mostra o erro do detalhe sem derrubar o painel', async () => {
    mockUseEngravingAuditEntry.mockReturnValue({
      snapshots: null,
      isLoading: false,
      isError: true,
      error: new Error('permission denied for table audit_log_gravacao'),
    });
    render(<EngravingAuditLogPanel />);
    await userEvent.click(screen.getByText('UVDIG-PL-02'));
    expect(screen.getByTestId('gravacao-auditoria-detalhe-erro').textContent).toContain(
      'permission denied',
    );
    expect(screen.getByTestId('gravacao-auditoria-panel')).toBeTruthy();
  });

  it('avisa quando os dois snapshots são iguais', async () => {
    mockUseEngravingAuditEntry.mockReturnValue({
      snapshots: { valor_antes: { ativo: true }, valor_depois: { ativo: true } },
      isLoading: false,
      isError: false,
      error: null,
    });
    render(<EngravingAuditLogPanel />);
    await userEvent.click(screen.getByText('UVDIG-PL-02'));
    expect(screen.getByTestId('gravacao-auditoria-detalhe-vazio')).toBeTruthy();
  });

  it('oferece recarregar quando a consulta falha', () => {
    const refetch = vi.fn();
    mockUseEngravingAuditLog.mockReturnValue({
      ...BASE,
      isError: true,
      error: new Error('timeout'),
      refetch,
    });
    render(<EngravingAuditLogPanel />);
    expect(screen.getByTestId('gravacao-auditoria-erro')).toBeTruthy();
  });

  it('mostra o esqueleto enquanto carrega', () => {
    mockUseEngravingAuditLog.mockReturnValue({ ...BASE, isLoading: true });
    render(<EngravingAuditLogPanel />);
    expect(screen.getByTestId('gravacao-auditoria-loading')).toBeTruthy();
  });

  it('mostra o estado vazio quando não há nenhuma alteração', () => {
    mockUseEngravingAuditLog.mockReturnValue({
      ...BASE,
      rows: [],
      total: 0,
      inserts: 0,
      updates: 0,
      deletes: 0,
      semCamposAlterados: 0,
    });
    render(<EngravingAuditLogPanel />);
    expect(screen.getByTestId('gravacao-auditoria-empty')).toBeTruthy();
  });
});
