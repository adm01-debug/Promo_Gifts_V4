/**
 * Contagens só-leitura usadas para compor a mensagem de confirmação das ações
 * destrutivas do Connections Hub (retry de webhooks falhados + limpeza de logs).
 * Extraído de IntegrationsHealthCard.tsx para manter os arquivos sob o limite
 * de 500 linhas do gate de tamanho — comportamento idêntico.
 */
import { supabase } from '@/integrations/supabase/client';

export interface PendingDestructiveCounts {
  retryCandidates: number;
  oldLogs: number;
}

/** Contagem só-leitura p/ compor a mensagem de confirmação do retry/limpeza reais. */
export async function fetchPendingDestructiveCounts(): Promise<PendingDestructiveCounts> {
  const sinceLastHour = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const [retry, outbound, inbound] = await Promise.all([
    supabase
      .from('webhook_deliveries')
      .select('id', { count: 'exact', head: true })
      .eq('success', false)
      .gte('delivered_at', sinceLastHour),
    supabase
      .from('webhook_deliveries')
      .select('id', { count: 'exact', head: true })
      .lt('delivered_at', ninetyDaysAgo),
    // inbound_webhook_events não tem received_at: a data de recebimento é created_at
    // (mesma coluna usada por cleanup_webhook_logs). Com received_at o PostgREST
    // devolvia erro e a contagem caía para 0.
    supabase
      .from('inbound_webhook_events')
      .select('id', { count: 'exact', head: true })
      .lt('created_at', ninetyDaysAgo),
  ]);

  // Erro de leitura não pode virar "0 registros": a confirmação afirmaria que não há
  // nada a apagar enquanto a limpeza real apaga. Propaga para o toast do chamador.
  const failed = [retry, outbound, inbound].find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);

  return {
    retryCandidates: retry.count ?? 0,
    oldLogs: (outbound.count ?? 0) + (inbound.count ?? 0),
  };
}
