import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import {
  describeMockupCreditosError,
  formatarReais,
  parseMockupCreditoRows,
  type MockupCreditoRow,
} from '@/lib/mockup/creditos';
import { untypedRpc } from '@/lib/supabase-untyped';

export const MOCKUP_CREDITOS_QUERY_KEY = ['admin-mockup-creditos'] as const;
export const MOCKUP_JOBS_QUERY_KEY = ['admin-mockup-jobs'] as const;
export const MOCKUP_EXTRATO_QUERY_KEY = ['admin-mockup-extrato'] as const;
export const MOCKUP_TEMPLATES_QUERY_KEY = ['admin-mockup-templates'] as const;
export const MOCKUP_LINKS_QUERY_KEY = ['admin-mockup-links-aprovacao'] as const;

/** Teto aceito pela RPC (`_limit` e clampado em 500 no banco). */
export const MOCKUP_CREDITOS_LIMIT = 100;
/** Quantas linhas das listas de apoio descem para a tela. */
export const MOCKUP_LISTA_LIMIT = 25;

export interface MockupJobRow {
  id: string;
  userId: string;
  productName: string;
  productSku: string | null;
  techniqueName: string;
  status: string;
  totalMockups: number;
  completedMockups: number | null;
  failedMockups: number | null;
  estimatedCost: number | null;
  actualCost: number | null;
  aiModel: string | null;
  createdAt: string;
}

export interface MockupExtratoRow {
  id: string;
  userId: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
}

export interface MockupTemplateRow {
  id: string;
  name: string;
  productId: string | null;
  usageCount: number;
  isActive: boolean;
  isFeatured: boolean;
}

export interface MockupLinkRow {
  id: string;
  jobId: string;
  isActive: boolean;
  accessCount: number;
  currentUses: number;
  maxUses: number | null;
  expiresAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
}

/**
 * Contas de credito de mockup com o consumo agregado dos jobs.
 *
 * Vem de `fn_admin_mockup_credits_painel` (SECURITY DEFINER + guard
 * `is_admin_or_above`), ainda fora dos types gerados — por isso `untypedRpc`.
 * A RPC junta `mockup_credits` com `auth.users` e com a agregacao de
 * `mockup_generation_jobs`, o que nenhuma consulta de front conseguiria fazer:
 * `auth.users` nao tem grant para `authenticated`.
 */
export function useMockupCreditosPainel(limit = MOCKUP_CREDITOS_LIMIT) {
  return useQuery({
    queryKey: [...MOCKUP_CREDITOS_QUERY_KEY, limit],
    queryFn: async (): Promise<MockupCreditoRow[]> => {
      const { data, error } = await untypedRpc('fn_admin_mockup_credits_painel', {
        _limit: limit,
      });
      if (error) throw error;
      return parseMockupCreditoRows(data);
    },
    staleTime: 30_000,
  });
}

/**
 * Jobs de geracao mais recentes. Antes da migration a tabela ficava em zero
 * porque o app gravava direto em `generated_mockups`; o gatilho
 * `trg_gm_ensure_job` passou a criar 1 job por mockup, e e aqui que o custo
 * estimado de IA aparece pela primeira vez em alguma tela.
 */
export function useMockupJobsRecentes(limit = MOCKUP_LISTA_LIMIT) {
  return useQuery({
    queryKey: [...MOCKUP_JOBS_QUERY_KEY, limit],
    queryFn: async (): Promise<MockupJobRow[]> => {
      const { data, error } = await supabase
        .from('mockup_generation_jobs')
        // prettier-ignore
        .select(
          'id, user_id, product_name, product_sku, technique_name, status, total_mockups, completed_mockups, failed_mockups, estimated_cost, actual_cost, ai_model, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id,
        productName: row.product_name,
        productSku: row.product_sku,
        techniqueName: row.technique_name,
        status: row.status,
        totalMockups: row.total_mockups,
        completedMockups: row.completed_mockups,
        failedMockups: row.failed_mockups,
        estimatedCost: row.estimated_cost,
        actualCost: row.actual_cost,
        aiModel: row.ai_model,
        createdAt: row.created_at,
      }));
    },
    staleTime: 30_000,
  });
}

/** Extrato de credito. RLS: proprio usuario ou `is_coord_or_above`. */
export function useMockupExtrato(limit = MOCKUP_LISTA_LIMIT) {
  return useQuery({
    queryKey: [...MOCKUP_EXTRATO_QUERY_KEY, limit],
    queryFn: async (): Promise<MockupExtratoRow[]> => {
      const { data, error } = await supabase
        .from('mockup_credit_transactions')
        .select('id, user_id, type, amount, balance_after, description, created_at')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id,
        type: row.type,
        amount: row.amount,
        balanceAfter: row.balance_after,
        description: row.description,
        createdAt: row.created_at,
      }));
    },
    staleTime: 30_000,
  });
}

/**
 * Templates de mockup. `usage_count` so sai de zero por
 * `trg_mgj_increment_template_usage`, que depende de existir job — ou seja,
 * esta coluna era inalcancavel antes da migration.
 */
export function useMockupTemplates(limit = MOCKUP_LISTA_LIMIT) {
  return useQuery({
    queryKey: [...MOCKUP_TEMPLATES_QUERY_KEY, limit],
    queryFn: async (): Promise<MockupTemplateRow[]> => {
      const { data, error } = await supabase
        .from('mockup_templates')
        .select('id, name, product_id, usage_count, is_active, is_featured')
        .order('usage_count', { ascending: false, nullsFirst: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        productId: row.product_id,
        usageCount: row.usage_count ?? 0,
        isActive: row.is_active ?? false,
        isFeatured: row.is_featured ?? false,
      }));
    },
    staleTime: 60_000,
  });
}

/** Links publicos de aprovacao de mockup (leitura; o fluxo do cliente e outra fatia). */
export function useMockupLinksAprovacao(limit = MOCKUP_LISTA_LIMIT) {
  return useQuery({
    queryKey: [...MOCKUP_LINKS_QUERY_KEY, limit],
    queryFn: async (): Promise<MockupLinkRow[]> => {
      const { data, error } = await supabase
        .from('mockup_approval_links')
        // prettier-ignore
        .select(
          'id, job_id, is_active, access_count, current_uses, max_uses, expires_at, approved_at, rejected_at, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        id: row.id,
        jobId: row.job_id,
        isActive: row.is_active ?? false,
        accessCount: row.access_count ?? 0,
        currentUses: row.current_uses ?? 0,
        maxUses: row.max_uses,
        expiresAt: row.expires_at,
        approvedAt: row.approved_at,
        rejectedAt: row.rejected_at,
        createdAt: row.created_at,
      }));
    },
    staleTime: 60_000,
  });
}

function invalidarCreditos(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.invalidateQueries({ queryKey: MOCKUP_CREDITOS_QUERY_KEY });
  queryClient.invalidateQueries({ queryKey: MOCKUP_EXTRATO_QUERY_KEY });
}

export interface AjustarCreditoInput {
  userId: string;
  delta: number;
  motivo?: string;
}

/** Ajuste manual de saldo: grava o lancamento em `mockup_credit_transactions`. */
export function useAjustarCreditoMockup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: AjustarCreditoInput): Promise<number | null> => {
      const { data, error } = await untypedRpc('fn_admin_mockup_credits_ajustar', {
        p_user_id: input.userId,
        p_delta: input.delta,
        p_motivo: input.motivo?.trim() === '' ? null : (input.motivo ?? null),
      });
      if (error) throw error;
      return typeof data === 'number' ? data : Number(data ?? Number.NaN);
    },
    onSuccess: (saldo) => {
      toast.success(
        saldo === null || Number.isNaN(saldo)
          ? 'Saldo ajustado.'
          : `Saldo ajustado: agora ${formatarReais(saldo)}.`,
      );
      invalidarCreditos(queryClient);
    },
    onError: (error) => {
      logger.error('fn_admin_mockup_credits_ajustar falhou:', error);
      toast.error(describeMockupCreditosError(error, 'ajustar'));
    },
  });
}

export interface DefinirLimitesInput {
  userId: string;
  dailyLimit: number;
  monthlyLimit: number;
}

/** Limites de gasto. Zero significa sem teto — a cobranca ignora o limite. */
export function useDefinirLimitesMockup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: DefinirLimitesInput): Promise<void> => {
      const { error } = await untypedRpc('fn_admin_mockup_credits_definir_limites', {
        p_user_id: input.userId,
        p_daily_limit: input.dailyLimit,
        p_monthly_limit: input.monthlyLimit,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Limites atualizados.');
      invalidarCreditos(queryClient);
    },
    onError: (error) => {
      logger.error('fn_admin_mockup_credits_definir_limites falhou:', error);
      toast.error(describeMockupCreditosError(error, 'definir os limites de'));
    },
  });
}

/**
 * Roda `reset_mockup_credit_limits()` agora. O cron
 * `mockup-credits-reset-diario` (03:44 UTC) faz isso todo dia; o botao existe
 * para o dia em que o reset atrasar — era o estado permanente antes, quando a
 * funcao nao tinha cron nem chamador.
 */
export function useResetarLimitesMockup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<number> => {
      const { data, error } = await untypedRpc('fn_admin_mockup_credits_resetar');
      if (error) throw error;
      const n = typeof data === 'number' ? data : Number(data ?? 0);
      return Number.isFinite(n) ? n : 0;
    },
    onSuccess: (contas) => {
      toast.success(
        contas === 0
          ? 'Nenhuma conta estava com o reset atrasado.'
          : `Reset aplicado em ${contas} conta(s).`,
      );
      invalidarCreditos(queryClient);
    },
    onError: (error) => {
      logger.error('fn_admin_mockup_credits_resetar falhou:', error);
      toast.error(describeMockupCreditosError(error, 'resetar'));
    },
  });
}
