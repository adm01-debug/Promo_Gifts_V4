import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * useSystemHealth — saude do banco, apurada no proprio banco.
 *
 * Le `public.fn_system_health_overview()`, criada na migration
 * `20261206094500_saude_banco_para_de_mentir`. Essa RPC chama
 * `fn_system_health_summary()` dentro de bloco EXCEPTION e devolve o erro em
 * `summary_error` quando ela falha — antes da migration a funcao abortava com
 * 42P01 em toda chamada (tabela `_bkp_kit_dims_20260619` apagada) enquanto a
 * view de checks reportava PASS so por ela existir.
 */
export const SYSTEM_HEALTH_KEY = ['system-health'] as const;

export interface HealthCheckRow {
  nome: string;
  resultado: string;
  ok: boolean;
}

export interface SystemHealthSummary {
  checks_pass: number;
  checks_fail: number;
  checks_total: number;
  saudavel: boolean;
  tabelas_sem_rls: number;
  backups_expostos: number;
  backups_total: number;
  variantes_ativas: number;
  variantes_com_reposicao: number;
  produtos_ativos: number;
  produtos_com_ia: number;
  produtos_pendentes_ia: number;
  enriquecimento_pct: number;
  produtos_vendidos_90d: number;
  faturamento_90d: number;
  listas_favoritos: number;
}

export interface SystemHealth {
  generated_at: string;
  summary: SystemHealthSummary | null;
  summary_error: string | null;
  checks: HealthCheckRow[];
}

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

function bloco(raw: Record<string, unknown>, chave: string): Record<string, unknown> {
  const valor = raw[chave];
  return isRec(valor) ? valor : {};
}

function parseSummary(raw: unknown): SystemHealthSummary | null {
  if (!isRec(raw)) return null;
  const checks = bloco(raw, 'health_checks');
  const rls = bloco(raw, 'rls_coverage');
  const backups = bloco(raw, 'backup_tables');
  const variantes = bloco(raw, 'product_variants');
  const produtos = bloco(raw, 'products');
  const vendas = bloco(raw, 'sales_90d');
  const favoritos = bloco(raw, 'favorite_lists');

  return {
    checks_pass: num(checks.pass),
    checks_fail: num(checks.fail),
    checks_total: num(checks.total),
    saudavel: checks.healthy === true,
    tabelas_sem_rls: num(rls.tables_without_rls),
    backups_expostos: num(backups.exposed),
    backups_total: num(backups.total),
    variantes_ativas: num(variantes.active),
    variantes_com_reposicao: num(variantes.with_restock_date),
    produtos_ativos: num(produtos.total_active),
    produtos_com_ia: num(produtos.ai_enriched),
    produtos_pendentes_ia: num(produtos.pending_enrichment),
    enriquecimento_pct: num(produtos.enrichment_pct),
    produtos_vendidos_90d: num(vendas.products_sold),
    faturamento_90d: num(vendas.total_revenue),
    listas_favoritos: num(favoritos.active_lists),
  };
}

/** A RPC devolve `json`; valida campo por campo antes de entregar a UI. */
export function parseSystemHealth(raw: unknown): SystemHealth | null {
  if (!isRec(raw)) return null;
  const lista = Array.isArray(raw.checks) ? raw.checks.filter(isRec) : [];
  return {
    generated_at: str(raw.generated_at),
    summary: parseSummary(raw.summary),
    summary_error: strOrNull(raw.summary_error),
    checks: lista.map((c) => {
      const resultado = str(c.resultado);
      return { nome: str(c.nome), resultado, ok: resultado.includes('PASS') };
    }),
  };
}

export function useSystemHealth() {
  return useQuery({
    queryKey: SYSTEM_HEALTH_KEY,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<SystemHealth | null> => {
      const { data, error } = await supabase.rpc('fn_system_health_overview');
      if (error) throw error;
      return parseSystemHealth(data);
    },
  });
}
