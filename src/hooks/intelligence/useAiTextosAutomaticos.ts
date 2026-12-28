import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  CHAVE_CONFIG,
  CHAVE_ESTADO,
  FUNCAO_TEXTOS,
  inicioDoDia,
  lerConfig,
  lerExecucao,
  type LinhaDeGasto,
  somarGasto,
} from '@/lib/ai/textos-automaticos';

export const AI_TEXTOS_QUERY_KEY = ['ai-textos-automaticos'] as const;
const PAGINA = 1000;
const DESISTIU = 'and(status.eq.skipped,last_error.like.Desistiu*)';

async function contarFila(filtro: 'erro' | 'feitos_hoje' | 'na_fila', agora: Date) {
  let consulta = supabase.from('ai_enrichment_queue').select('id', { count: 'exact', head: true });
  if (filtro === 'na_fila') consulta = consulta.in('status', ['pending', 'processing']);
  else if (filtro === 'erro') consulta = consulta.or(`status.eq.error,${DESISTIU}`);
  else {
    consulta = consulta.eq('status', 'done').gte('completed_at', inicioDoDia(agora).toISOString());
  }
  const { count, error } = await consulta;
  if (error) throw error;
  return count ?? 0;
}

async function lerGastos() {
  const linhas: LinhaDeGasto[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await supabase
      .from('ai_usage_logs')
      .select('estimated_cost_usd, created_at, metadata')
      .eq('function_name', FUNCAO_TEXTOS)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(de, de + PAGINA - 1);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < PAGINA) return linhas;
  }
}

async function lerFalhas() {
  const { data, error } = await supabase
    .from('ai_enrichment_queue')
    .select('id, status, attempts, last_error, products(name)')
    .or(`status.eq.error,${DESISTIU},and(status.eq.pending,attempts.gt.0,last_error.not.is.null)`)
    .order('updated_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  return data.map((item) => ({
    id: item.id,
    produto: item.products?.name ?? 'Produto removido',
    tentativas: item.attempts ?? 0,
    vaiTentarDeNovo: item.status === 'pending',
    motivo: item.last_error ?? 'sem detalhe',
  }));
}

async function lerAjustes() {
  const { data, error } = await supabase
    .from('system_settings')
    .select('key, value')
    .in('key', [CHAVE_CONFIG, CHAVE_ESTADO]);
  if (error) throw error;
  const valor = (chave: string) => data.find((linha) => linha.key === chave)?.value;
  return { config: lerConfig(valor(CHAVE_CONFIG)), execucao: lerExecucao(valor(CHAVE_ESTADO)) };
}

export function useAiTextosAutomaticos() {
  return useQuery({
    queryKey: AI_TEXTOS_QUERY_KEY,
    queryFn: async () => {
      const agora = new Date();
      const [naFila, feitosHoje, comErro, gastos, falhas, ajustes] = await Promise.all([
        contarFila('na_fila', agora),
        contarFila('feitos_hoje', agora),
        contarFila('erro', agora),
        lerGastos(),
        lerFalhas(),
        lerAjustes(),
      ]);
      return {
        naFila,
        feitosHoje,
        comErro,
        gasto: somarGasto(gastos, agora),
        falhas,
        ...ajustes,
      };
    },
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
  });
}

export function usePausarTextosAutomaticos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (pausado: boolean) => {
      // Relê antes de gravar para não apagar os tetos ajustados por fora.
      const atual = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', CHAVE_CONFIG)
        .maybeSingle();
      if (atual.error) throw atual.error;
      const valor = atual.data?.value;
      const base =
        typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? valor : {};
      const { error } = await supabase.from('system_settings').upsert(
        {
          key: CHAVE_CONFIG,
          value: { ...base, pausado },
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' },
      );
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: AI_TEXTOS_QUERY_KEY }),
  });
}
