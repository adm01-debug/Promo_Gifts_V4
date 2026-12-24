/**
 * useCatalogQuality — qualidade do cadastro de produtos, apurada no servidor.
 *
 * Chama a RPC `fn_products_quality_dashboard()`, que já existia em produção
 * com EXECUTE para `authenticated` e nenhuma tela a consumia: a cobertura de
 * cada campo do cadastro (imagem, dimensões, peso, NCM, descrição), a fila de
 * enriquecimento por IA e a nota de nome dos produtos só existiam no banco.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface CatalogQuality {
  totais: { total: number; ativos: number; inativos: number; is_deleted: number };
  cobertura_pct: Record<string, number>;
  estoque: { com: number; ruptura: number; avg_qty: number };
  ai_queue: { done: number; pending: number; error: number };
  nome_grade: Record<string, number>;
  seo: { sem_meta: number; sem_slug: number };
  por_fornecedor: Array<{ supplier: string; total: number; ativos: number }>;
  snapshot_at: string;
}

/** Guarda de forma: evita asserção de tipo sobre o `json` da RPC (Gate 1.9). */
function hasQualityShape(raw: unknown): raw is Partial<CatalogQuality> {
  if (raw === null || typeof raw !== 'object') return false;
  return 'totais' in raw && 'cobertura_pct' in raw;
}

/** A RPC devolve `json`; valida a forma mínima antes de entregar à UI. */
function parseCatalogQuality(raw: unknown): CatalogQuality | null {
  if (!hasQualityShape(raw)) return null;
  const obj = raw;
  if (!obj.totais || !obj.cobertura_pct) return null;
  return {
    totais: obj.totais,
    cobertura_pct: obj.cobertura_pct ?? {},
    estoque: obj.estoque ?? { com: 0, ruptura: 0, avg_qty: 0 },
    ai_queue: obj.ai_queue ?? { done: 0, pending: 0, error: 0 },
    nome_grade: obj.nome_grade ?? {},
    seo: obj.seo ?? { sem_meta: 0, sem_slug: 0 },
    por_fornecedor: Array.isArray(obj.por_fornecedor) ? obj.por_fornecedor : [],
    snapshot_at: obj.snapshot_at ?? '',
  };
}

export function useCatalogQuality() {
  return useQuery({
    queryKey: ['catalog-quality'] as const,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: 1,
    queryFn: async (): Promise<CatalogQuality | null> => {
      const { data, error } = await supabase.rpc('fn_products_quality_dashboard');
      if (error) throw error;
      return parseCatalogQuality(data);
    },
  });
}
