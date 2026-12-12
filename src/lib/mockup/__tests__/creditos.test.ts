/**
 * Regras do painel de creditos de mockup.
 *
 * O que estes casos travam, em ordem de risco:
 *   1. `numeric` do Postgres chega como STRING no PostgREST — somar sem
 *      converter produziria concatenacao ("0" + "25" = "025");
 *   2. limite `null` e limite `0` significam a MESMA coisa (sem teto), porque
 *      a cobranca no banco so verifica `limite > 0`;
 *   3. o ajuste nunca pode deixar o saldo negativo — a RPC recusa com 22023 e
 *      a UI tem de recusar antes de chamar;
 *   4. `reset atrasado` e o sintoma de `reset_mockup_credit_limits()` sem
 *      cron, que era o estado permanente antes da migration.
 */
import { describe, expect, it } from 'vitest';

import {
  describeMockupCreditosError,
  formatarLimite,
  parseMockupCreditoRows,
  percentualDia,
  percentualMes,
  resetAtrasado,
  resumirMockupCreditos,
  semLimite,
  toNumberOrNull,
  validarAjuste,
  validarLimites,
  MOCKUP_CREDITOS_MIGRATION,
  type MockupCreditoRow,
} from '../creditos';

const LINHA_RPC = {
  user_id: '11111111-1111-1111-1111-111111111111',
  email: 'alguem@promo.com',
  balance: '40.00',
  daily_limit: '25.00',
  monthly_limit: '300.00',
  current_day_spent: '25.00',
  current_month_spent: '120.50',
  last_reset_day: '2026-12-08',
  last_reset_month: '2026-12-01',
  lifetime_earned: '500.00',
  lifetime_spent: '460.00',
  jobs_total: '7',
  jobs_custo_estimado: '4.20',
  ultimo_job: '2026-12-08T10:00:00Z',
};

function row(over: Partial<MockupCreditoRow> = {}): MockupCreditoRow {
  const [base] = parseMockupCreditoRows([LINHA_RPC]);
  return { ...base, ...over };
}

describe('parseMockupCreditoRows', () => {
  it('converte numeric em string para numero', () => {
    const [r] = parseMockupCreditoRows([LINHA_RPC]);
    expect(r.balance).toBe(40);
    expect(r.currentMonthSpent).toBe(120.5);
    expect(r.jobsTotal).toBe(7);
    expect(r.jobsCustoEstimado).toBe(4.2);
    expect(r.email).toBe('alguem@promo.com');
  });

  it('preserva limite nulo como null, sem virar zero', () => {
    const [r] = parseMockupCreditoRows([{ ...LINHA_RPC, daily_limit: null, monthly_limit: null }]);
    expect(r.dailyLimit).toBeNull();
    expect(r.monthlyLimit).toBeNull();
  });

  it('descarta linha sem user_id e payload que nao e lista', () => {
    expect(parseMockupCreditoRows([{ ...LINHA_RPC, user_id: null }])).toEqual([]);
    expect(parseMockupCreditoRows(null)).toEqual([]);
    expect(parseMockupCreditoRows({ user_id: 'x' })).toEqual([]);
  });

  it('toNumberOrNull recusa texto nao numerico', () => {
    expect(toNumberOrNull('12,5')).toBeNull();
    expect(toNumberOrNull('12.5')).toBe(12.5);
    expect(toNumberOrNull('')).toBeNull();
    expect(toNumberOrNull(Number.NaN)).toBeNull();
  });
});

describe('limites', () => {
  it('null e 0 sao o mesmo: sem teto', () => {
    expect(semLimite(row({ dailyLimit: null, monthlyLimit: null }))).toBe(true);
    expect(semLimite(row({ dailyLimit: 0, monthlyLimit: 0 }))).toBe(true);
    expect(semLimite(row({ dailyLimit: 0, monthlyLimit: 300 }))).toBe(false);
    expect(formatarLimite(0)).toBe('sem teto');
    expect(formatarLimite(null)).toBe('sem teto');
  });

  it('percentual e null sem teto e 100 no limite cheio', () => {
    expect(percentualDia(row({ dailyLimit: 0 }))).toBeNull();
    expect(percentualDia(row({ dailyLimit: 25, currentDaySpent: 25 }))).toBe(100);
    expect(percentualMes(row({ monthlyLimit: 300, currentMonthSpent: 120.5 }))).toBe(40);
  });

  it('validarLimites recusa negativo e diario acima do mensal', () => {
    expect(validarLimites(25, 300)).toBeNull();
    expect(validarLimites(0, 0)).toBeNull();
    expect(validarLimites(-1, 300)).toMatch(/negativo/);
    expect(validarLimites(400, 300)).toMatch(/maior que o mensal/);
    expect(validarLimites(Number.NaN, 300)).toMatch(/numeros/);
  });
});

describe('validarAjuste', () => {
  it('recusa zero, NaN e saldo negativo; aceita retirada possivel', () => {
    expect(validarAjuste({ balance: 40 }, 0)).toMatch(/diferente de zero/);
    expect(validarAjuste({ balance: 40 }, Number.NaN)).toMatch(/diferente de zero/);
    expect(validarAjuste({ balance: 40 }, -41)).toMatch(/negativo/);
    expect(validarAjuste({ balance: 40 }, -40)).toBeNull();
    expect(validarAjuste({ balance: 0 }, 25)).toBeNull();
  });
});

describe('resetAtrasado', () => {
  it('conta atrasada quando o gasto e de um dia anterior', () => {
    expect(resetAtrasado(row({ lastResetDay: '2026-12-08' }), '2026-12-09')).toBe(true);
    expect(resetAtrasado(row({ lastResetDay: '2026-12-09' }), '2026-12-09')).toBe(false);
    expect(resetAtrasado(row({ lastResetDay: null }), '2026-12-09')).toBe(true);
  });

  it('sem gasto nenhum nao e atraso, mesmo com reset antigo', () => {
    const limpa = row({ lastResetDay: '2026-01-01', currentDaySpent: 0, currentMonthSpent: 0 });
    expect(resetAtrasado(limpa, '2026-12-09')).toBe(false);
  });
});

describe('resumirMockupCreditos', () => {
  it('soma saldo, gasto e jobs e conta os tres alertas', () => {
    const resumo = resumirMockupCreditos(
      [
        row(),
        row({ userId: 'b', dailyLimit: null, monthlyLimit: null, currentDaySpent: 0 }),
        row({ userId: 'c', balance: 10, jobsTotal: 3, jobsCustoEstimado: 1.8 }),
      ],
      '2026-12-09',
    );
    expect(resumo.contas).toBe(3);
    expect(resumo.saldoTotal).toBe(90);
    expect(resumo.jobs).toBe(17);
    expect(resumo.custoEstimado).toBeCloseTo(10.2, 5);
    // duas contas com daily_limit 25 e gasto 25 -> no limite
    expect(resumo.noLimiteDiario).toBe(2);
    expect(resumo.semLimite).toBe(1);
    // as tres tem last_reset_day 2026-12-08 com gasto -> atrasadas
    expect(resumo.resetAtrasado).toBe(3);
  });

  it('lista vazia nao quebra', () => {
    const resumo = resumirMockupCreditos([], '2026-12-09');
    expect(resumo).toMatchObject({ contas: 0, saldoTotal: 0, jobs: 0, resetAtrasado: 0 });
  });
});

describe('describeMockupCreditosError', () => {
  it('42501 fala de permissao', () => {
    expect(describeMockupCreditosError({ code: '42501' })).toMatch(/Sem permissao/);
  });

  it('PGRST202 aponta a migration que falta', () => {
    expect(describeMockupCreditosError({ code: 'PGRST202' })).toContain(MOCKUP_CREDITOS_MIGRATION);
    expect(
      describeMockupCreditosError({ message: 'Could not find the function public.fn_x' }),
    ).toContain(MOCKUP_CREDITOS_MIGRATION);
  });

  it('22023 devolve a mensagem do banco e usa a acao no texto generico', () => {
    expect(
      describeMockupCreditosError({ code: '22023', message: 'Limite nao pode ser negativo.' }),
    ).toBe('Limite nao pode ser negativo.');
    expect(describeMockupCreditosError(null, 'ajustar')).toMatch(/ajustar/);
  });
});
