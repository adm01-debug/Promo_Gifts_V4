import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * useAsiaImageQueue — fila de imagens do fornecedor Asia.
 *
 * Le `public.fn_asia_image_queue_overview()` e escreve por
 * `public.fn_asia_image_queue_requeue(uuid)`, ambas criadas na migration
 * `20261206092000_fila_imagens_asia_destrava_e_expoe`.
 *
 * A tabela `asia_image_import_queue` tem RLS com policy deny-all para
 * `authenticated` (`rls_infra_deny_public`, `USING (false)`), que continua como
 * esta. Ambas funcoes sao SECURITY DEFINER e checam admin por dentro.
 */
export const ASIA_IMAGE_QUEUE_KEY = ['asia-image-queue'] as const;

export interface AsiaQueueTotals {
  itens: number;
  concluidos: number;
  pendentes: number;
  enviando: number;
  com_erro: number;
  tentativas_total: number;
  ultimo_concluido: string | null;
}

export interface AsiaQueueStuckRow {
  queue_id: string;
  sku: string | null;
  produto: string | null;
  status: string;
  tentativas: number;
  erro: string | null;
  tipo_imagem: string | null;
  criada_em: string | null;
  atualizada_em: string | null;
  dias_na_fila: number;
  usa_cdn_proprio: boolean;
}

export interface AsiaQueueOverview {
  generated_at: string;
  totais: AsiaQueueTotals;
  envios_registrados: number;
  travados: AsiaQueueStuckRow[];
}

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function recList(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter(isRec) : [];
}

/** A RPC devolve `json`; valida campo por campo antes de entregar a UI. */
export function parseAsiaQueueOverview(raw: unknown): AsiaQueueOverview | null {
  if (!isRec(raw)) return null;
  const totais = isRec(raw.totais) ? raw.totais : {};
  return {
    generated_at: str(raw.generated_at),
    envios_registrados: num(raw.envios_registrados),
    totais: {
      itens: num(totais.itens),
      concluidos: num(totais.concluidos),
      pendentes: num(totais.pendentes),
      enviando: num(totais.enviando),
      com_erro: num(totais.com_erro),
      tentativas_total: num(totais.tentativas_total),
      ultimo_concluido: strOrNull(totais.ultimo_concluido),
    },
    travados: recList(raw.travados).map((r) => ({
      queue_id: str(r.queue_id),
      sku: strOrNull(r.sku),
      produto: strOrNull(r.produto),
      status: str(r.status),
      tentativas: num(r.tentativas),
      erro: strOrNull(r.erro),
      tipo_imagem: strOrNull(r.tipo_imagem),
      criada_em: strOrNull(r.criada_em),
      atualizada_em: strOrNull(r.atualizada_em),
      dias_na_fila: num(r.dias_na_fila),
      usa_cdn_proprio: r.usa_cdn_proprio === true,
    })),
  };
}

export function useAsiaImageQueue() {
  return useQuery({
    queryKey: ASIA_IMAGE_QUEUE_KEY,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<AsiaQueueOverview | null> => {
      const { data, error } = await supabase.rpc('fn_asia_image_queue_overview');
      if (error) throw error;
      return parseAsiaQueueOverview(data);
    },
  });
}

export function useAsiaImageQueueRequeue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (queueId: string): Promise<{ ok: boolean; motivo: string | null }> => {
      const { data, error } = await supabase.rpc('fn_asia_image_queue_requeue', {
        p_queue_id: queueId,
      });
      if (error) throw error;
      const rec = isRec(data) ? data : {};
      return { ok: rec.ok === true, motivo: strOrNull(rec.motivo) };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ASIA_IMAGE_QUEUE_KEY });
    },
  });
}
