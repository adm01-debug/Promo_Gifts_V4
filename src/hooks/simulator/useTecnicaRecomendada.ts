/**
 * useTecnicaRecomendada — consome `fn_recomendar_tecnica` (ranking de até 5
 * técnicas por cenário). Só aconselha: nunca bloqueia a escolha da técnica.
 * Resultado vazio = "sem recomendação segura" (a função só devolve pontuação >= 150).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { TecnicaRecomendadaParams } from '@/lib/simulator/tecnicaRecomendadaParams';

export interface TecnicaRecomendada {
  rank: number;
  codigoTabela: string;
  nome: string;
  grupoTecnica: string | null;
  motivo: string | null;
  alerta: string | null;
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Converte o retorno cru do RPC (RETURNS TABLE) no formato exibido; descarta linhas inválidas. */
export function parseTecnicaRows(raw: unknown): TecnicaRecomendada[] {
  if (!Array.isArray(raw)) return [];
  const out: TecnicaRecomendada[] = [];
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue;
    if (!('rank' in r && 'codigo_tabela' in r && 'nome' in r)) continue;
    if (typeof r.rank !== 'number' || typeof r.codigo_tabela !== 'string') continue;
    if (typeof r.nome !== 'string') continue;
    out.push({
      rank: r.rank,
      codigoTabela: r.codigo_tabela,
      nome: r.nome,
      grupoTecnica: 'grupo_tecnica' in r ? str(r.grupo_tecnica) : null,
      motivo: 'motivo' in r ? str(r.motivo) : null,
      alerta: 'alerta' in r ? str(r.alerta) : null,
    });
  }
  return out;
}

export function useTecnicaRecomendada(params: TecnicaRecomendadaParams | null) {
  return useQuery<TecnicaRecomendada[]>({
    queryKey: ['tecnica-recomendada', params],
    enabled: params !== null,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!params) return [];
      const { data, error } = await supabase.rpc('fn_recomendar_tecnica', params);
      if (error) throw error;
      // O tipo gerado de `data` resolve para `never` neste RPC: valida o shape em runtime.
      return parseTecnicaRows(data);
      // O tipo gerado de `data` resolve para `never` neste RPC; tipa o shape real
      // (RETURNS TABLE da função) no ponto de uso.
      const rows = (data ?? []) as unknown as Array<{
        rank: number;
        codigo_tabela: string;
        nome: string;
        grupo_tecnica: string | null;
        motivo: string | null;
        alerta: string | null;
      }>;
      return rows.map((r) => ({
        rank: r.rank,
        codigoTabela: r.codigo_tabela,
        nome: r.nome,
        grupoTecnica: r.grupo_tecnica ?? null,
        motivo: r.motivo ?? null,
        alerta: r.alerta ?? null,
      }));
    },
  });
}
