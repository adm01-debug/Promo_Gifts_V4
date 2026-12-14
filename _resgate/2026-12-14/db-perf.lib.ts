/**
 * Regras do gate `db-performance-audit.mjs`, separadas para poder testar sem rede.
 *
 * O RPC `inspect_query_plan` captura a exceção e devolve o erro como texto
 * (`'Error executing EXPLAIN: ...'`, migration 20260513165451). Quem só olha o
 * `error` do supabase-js lê isso como sucesso e o gate fica verde mesmo quando
 * o EXPLAIN falhou — é o falso verde descrito em PLA-T012.
 */

export const TABLES_TO_EXPLAIN = [
  'quotes',
  'quote_items',
  'orders',
  'order_items',
  'profiles',
  'workspace_notifications',
];

export const RPC_ERROR_PREFIX = 'Error executing EXPLAIN:';

/** Query explicada por tabela: filtro plausível em vez de `SELECT *`. */
export const QUERIES_TO_EXPLAIN = {
  quotes: 'SELECT id, status, created_at FROM quotes ORDER BY created_at DESC LIMIT 100',
  quote_items: 'SELECT id, quote_id FROM quote_items WHERE quote_id IS NOT NULL LIMIT 100',
  orders: 'SELECT id, status, created_at FROM orders ORDER BY created_at DESC LIMIT 100',
  order_items: 'SELECT id, order_id FROM order_items WHERE order_id IS NOT NULL LIMIT 100',
  profiles: 'SELECT id, updated_at FROM profiles ORDER BY updated_at DESC LIMIT 100',
  workspace_notifications:
    'SELECT id, user_id, read_at FROM workspace_notifications WHERE read_at IS NULL LIMIT 100',
};

export interface PlanOutcome {
  ok: boolean;
  /** Motivo quando !ok; null quando o plano foi produzido. */
  reason: string | null;
  /** O plano varreu a tabela inteira (Seq Scan). */
  seqScan: boolean;
}

export function inspectPlanOutput(output: unknown): PlanOutcome {
  if (typeof output !== 'string' || output.trim() === '') {
    return { ok: false, reason: 'plano vazio: o RPC não devolveu plano', seqScan: false };
  }
  if (output.trimStart().startsWith(RPC_ERROR_PREFIX)) {
    const reason = output.trimStart().slice(RPC_ERROR_PREFIX.length).trim();
    return { ok: false, reason: reason || 'erro sem mensagem do RPC', seqScan: false };
  }
  return { ok: true, reason: null, seqScan: /Seq Scan/i.test(output) };
}