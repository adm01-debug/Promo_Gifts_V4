/**
 * Regras puras do painel de creditos do gerador de mockup (/admin/prompts-ia).
 *
 * O subsistema inteiro existia no banco sem nenhuma porta de entrada: medido em
 * 09/12/2026 no projeto doufsxqlfjyuvxuezpln, `mockup_credits` (4 contas),
 * `mockup_credit_transactions` (4 lancamentos), `mockup_generation_jobs` (0),
 * `mockup_templates` (0) e `mockup_approval_links` (0) aparecem em UM unico
 * arquivo de `src/`: `integrations/supabase/types.ts`. Nenhuma tela, hook ou
 * edge function lia qualquer uma delas.
 *
 * As quatro RPCs consumidas aqui nascem na migration
 * `20261209171000_mockup_job_e_credito_porta_de_entrada.sql`, todas
 * SECURITY DEFINER com guard `is_admin_or_above`:
 *   fn_admin_mockup_credits_painel(_limit)
 *   fn_admin_mockup_credits_ajustar(p_user_id, p_delta, p_motivo)
 *   fn_admin_mockup_credits_definir_limites(p_user_id, p_daily_limit, p_monthly_limit)
 *   fn_admin_mockup_credits_resetar()
 *
 * Contrato de limite: `null` ou `0` significam SEM limite configurado — e foi
 * exatamente esse o estado que tornava `daily_limit`/`monthly_limit`
 * decorativos antes da migration, que passou a verifica-los na cobranca.
 */

export const MOCKUP_CREDITOS_MIGRATION = '20261209171000_mockup_job_e_credito_porta_de_entrada';

export interface MockupCreditoRow {
  userId: string;
  email: string | null;
  balance: number;
  dailyLimit: number | null;
  monthlyLimit: number | null;
  currentDaySpent: number;
  currentMonthSpent: number;
  lastResetDay: string | null;
  lastResetMonth: string | null;
  lifetimeEarned: number;
  lifetimeSpent: number;
  jobsTotal: number;
  jobsCustoEstimado: number;
  ultimoJob: string | null;
}

export interface MockupCreditosResumo {
  contas: number;
  saldoTotal: number;
  gastoDia: number;
  gastoMes: number;
  jobs: number;
  custoEstimado: number;
  semLimite: number;
  noLimiteDiario: number;
  resetAtrasado: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** `numeric` do Postgres chega como string no PostgREST; `null` continua `null`. */
export function toNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const t = value.trim();
    if (t === '') return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toNumber(value: unknown): number {
  return toNumberOrNull(value) ?? 0;
}

function toInt(value: unknown): number {
  return Math.trunc(toNumber(value));
}

/** Linhas sem `user_id` sao descartadas (payload parcial do PostgREST). */
export function parseMockupCreditoRows(value: unknown): MockupCreditoRow[] {
  if (!Array.isArray(value)) return [];
  const rows: MockupCreditoRow[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const userId = toText(item.user_id);
    if (!userId) continue;
    rows.push({
      userId,
      email: toText(item.email),
      balance: toNumber(item.balance),
      dailyLimit: toNumberOrNull(item.daily_limit),
      monthlyLimit: toNumberOrNull(item.monthly_limit),
      currentDaySpent: toNumber(item.current_day_spent),
      currentMonthSpent: toNumber(item.current_month_spent),
      lastResetDay: toText(item.last_reset_day),
      lastResetMonth: toText(item.last_reset_month),
      lifetimeEarned: toNumber(item.lifetime_earned),
      lifetimeSpent: toNumber(item.lifetime_spent),
      jobsTotal: toInt(item.jobs_total),
      jobsCustoEstimado: toNumber(item.jobs_custo_estimado),
      ultimoJob: toText(item.ultimo_job),
    });
  }
  return rows;
}

/** Limite ausente ou zerado = sem teto; a cobranca ignora o limite nesse caso. */
export function semLimite(row: MockupCreditoRow): boolean {
  return (
    (row.dailyLimit === null || row.dailyLimit <= 0) &&
    (row.monthlyLimit === null || row.monthlyLimit <= 0)
  );
}

/** Percentual do limite diario ja gasto; `null` quando nao existe teto diario. */
export function percentualDia(row: MockupCreditoRow): number | null {
  if (row.dailyLimit === null || row.dailyLimit <= 0) return null;
  const pct = Math.round((row.currentDaySpent / row.dailyLimit) * 100);
  return Math.min(999, Math.max(0, pct));
}

/** Percentual do limite mensal ja gasto; `null` quando nao existe teto mensal. */
export function percentualMes(row: MockupCreditoRow): number | null {
  if (row.monthlyLimit === null || row.monthlyLimit <= 0) return null;
  const pct = Math.round((row.currentMonthSpent / row.monthlyLimit) * 100);
  return Math.min(999, Math.max(0, pct));
}

/**
 * O reset esta atrasado quando `last_reset_day` ficou num dia anterior a
 * `hoje` (ou nunca aconteceu) e ainda ha gasto registrado — o sintoma exato de
 * `reset_mockup_credit_limits()` sem cron, que a migration passou a agendar.
 */
export function resetAtrasado(row: MockupCreditoRow, hojeISO: string): boolean {
  if (row.currentDaySpent <= 0 && row.currentMonthSpent <= 0) return false;
  if (row.lastResetDay === null) return true;
  return row.lastResetDay < hojeISO;
}

export function resumirMockupCreditos(
  rows: readonly MockupCreditoRow[],
  hojeISO: string,
): MockupCreditosResumo {
  const resumo: MockupCreditosResumo = {
    contas: rows.length,
    saldoTotal: 0,
    gastoDia: 0,
    gastoMes: 0,
    jobs: 0,
    custoEstimado: 0,
    semLimite: 0,
    noLimiteDiario: 0,
    resetAtrasado: 0,
  };
  for (const row of rows) {
    resumo.saldoTotal += row.balance;
    resumo.gastoDia += row.currentDaySpent;
    resumo.gastoMes += row.currentMonthSpent;
    resumo.jobs += row.jobsTotal;
    resumo.custoEstimado += row.jobsCustoEstimado;
    if (semLimite(row)) resumo.semLimite += 1;
    const pctDia = percentualDia(row);
    if (pctDia !== null && pctDia >= 100) resumo.noLimiteDiario += 1;
    if (resetAtrasado(row, hojeISO)) resumo.resetAtrasado += 1;
  }
  return resumo;
}

/** Ajuste invalido: zero, nao numerico ou que deixaria o saldo negativo. */
export function validarAjuste(
  row: Pick<MockupCreditoRow, 'balance'>,
  delta: number,
): string | null {
  if (!Number.isFinite(delta) || delta === 0) {
    return 'Informe um valor diferente de zero.';
  }
  if (row.balance + delta < 0) {
    return `O ajuste deixaria o saldo negativo (saldo atual ${formatarReais(row.balance)}).`;
  }
  return null;
}

/** Limite invalido: negativo ou nao numerico. Zero e aceito e significa "sem teto". */
export function validarLimites(diario: number, mensal: number): string | null {
  if (!Number.isFinite(diario) || !Number.isFinite(mensal)) {
    return 'Informe os dois limites em numeros.';
  }
  if (diario < 0 || mensal < 0) return 'Limite nao pode ser negativo.';
  if (mensal > 0 && diario > mensal) {
    return 'O limite diario nao pode ser maior que o mensal.';
  }
  return null;
}

export function formatarReais(valor: number | null): string {
  if (valor === null) return '—';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatarLimite(valor: number | null): string {
  if (valor === null || valor <= 0) return 'sem teto';
  return formatarReais(valor);
}

/**
 * Traduz o erro do PostgREST para linguagem de operacao. As RPCs levantam
 * 42501 para nao-admin; em ambiente sem a migration aplicada o PostgREST
 * devolve PGRST202 (funcao fora do cache de schema).
 */
export function describeMockupCreditosError(error: unknown, acao = 'carregar'): string {
  const base = `Falha ao ${acao} os creditos de mockup.`;
  if (!isRecord(error)) return `${base} Tente novamente.`;
  const code = toText(error.code);
  const message = toText(error.message);
  if (code === '42501') {
    return 'Sem permissao para administrar creditos de mockup. Confirme se sua conta e administradora.';
  }
  if (code === '22023') {
    return message ?? `${base} Valor recusado pelo banco.`;
  }
  if (code === 'PGRST202' || (message !== null && /could not find the function/i.test(message))) {
    return `O painel depende da migration ${MOCKUP_CREDITOS_MIGRATION}, ainda nao aplicada neste ambiente.`;
  }
  return message ? `${base} ${message}` : `${base} Tente novamente.`;
}
