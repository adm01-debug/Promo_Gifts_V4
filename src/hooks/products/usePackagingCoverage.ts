import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * usePackagingCoverage — cobertura de embalagem do catalogo.
 *
 * Le duas views que ja existiam no banco e que nenhuma tela consumia:
 *  - `vw_packagings_catalog`: as embalagens cadastradas, com medidas internas e
 *    externas, custo, fornecedor e `qtd_produtos_compativeis`.
 *  - `vw_products_packaging_info`: um registro por produto, com `qtd_compativeis`,
 *    `qtd_inclusas` e as medidas que o motor de compatibilidade usa.
 *
 * Ambas sao `security_invoker=true` sobre tabelas com policy de SELECT
 * permissiva para `authenticated`, por isso a leitura e direta (sem RPC nova).
 * Os totais vao por `count: 'exact', head: true` para nao trazer 7.504 linhas
 * ao navegador.
 */
export interface PackagingRow {
  id: string;
  sku: string | null;
  name: string | null;
  fornecedor: string | null;
  packaging_material: string | null;
  internal_height_cm: number | null;
  internal_width_cm: number | null;
  internal_length_cm: number | null;
  weight_g: number | null;
  cost_price: number | null;
  qtd_produtos_compativeis: number;
}

export interface PackagingCoverage {
  embalagens: PackagingRow[];
  produtos_ativos: number;
  com_opcao: number;
  sem_opcao: number;
  sem_medida: number;
}

export interface PackagingGapRow {
  id: string;
  sku: string | null;
  name: string | null;
  fornecedor: string | null;
  dimensoes: string | null;
  height_cm: number | null;
  width_cm: number | null;
  length_cm: number | null;
  weight_g: number | null;
}

export const PACKAGING_COVERAGE_KEY = ['packaging-coverage'] as const;

const SEM_MEDIDA_FILTER = 'height_cm.is.null,width_cm.is.null,length_cm.is.null';

export function usePackagingCoverage() {
  return useQuery({
    queryKey: PACKAGING_COVERAGE_KEY,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<PackagingCoverage> => {
      const [catalogo, ativos, comOpcao, semOpcao, semMedida] = await Promise.all([
        supabase
          .from('vw_packagings_catalog')
          .select(
            'id, sku, name, fornecedor, packaging_material, internal_height_cm, internal_width_cm, internal_length_cm, weight_g, cost_price, qtd_produtos_compativeis',
          )
          .order('qtd_produtos_compativeis', { ascending: false, nullsFirst: false }),
        supabase
          .from('vw_products_packaging_info')
          .select('id', { count: 'exact', head: true })
          .eq('active', true),
        supabase
          .from('vw_products_packaging_info')
          .select('id', { count: 'exact', head: true })
          .eq('active', true)
          .gt('qtd_compativeis', 0),
        supabase
          .from('vw_products_packaging_info')
          .select('id', { count: 'exact', head: true })
          .eq('active', true)
          .eq('qtd_compativeis', 0)
          .eq('qtd_inclusas', 0),
        supabase
          .from('vw_products_packaging_info')
          .select('id', { count: 'exact', head: true })
          .eq('active', true)
          .or(SEM_MEDIDA_FILTER),
      ]);

      const erro =
        catalogo.error ?? ativos.error ?? comOpcao.error ?? semOpcao.error ?? semMedida.error;
      if (erro) throw erro;

      const embalagens: PackagingRow[] = (catalogo.data ?? [])
        .filter((row) => typeof row.id === 'string')
        .map((row) => ({
          id: row.id ?? '',
          sku: row.sku,
          name: row.name,
          fornecedor: row.fornecedor,
          packaging_material: row.packaging_material,
          internal_height_cm: row.internal_height_cm,
          internal_width_cm: row.internal_width_cm,
          internal_length_cm: row.internal_length_cm,
          weight_g: row.weight_g,
          cost_price: row.cost_price,
          qtd_produtos_compativeis: row.qtd_produtos_compativeis ?? 0,
        }));

      return {
        embalagens,
        produtos_ativos: ativos.count ?? 0,
        com_opcao: comOpcao.count ?? 0,
        sem_opcao: semOpcao.count ?? 0,
        sem_medida: semMedida.count ?? 0,
      };
    },
  });
}

/** Produtos ativos sem nenhuma opcao de embalagem — a lista acionavel da tela. */
export function usePackagingGaps(busca: string) {
  const termo = busca.trim();
  return useQuery({
    queryKey: ['packaging-gaps', termo] as const,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<PackagingGapRow[]> => {
      let q = supabase
        .from('vw_products_packaging_info')
        .select('id, sku, name, fornecedor, dimensoes, height_cm, width_cm, length_cm, weight_g')
        .eq('active', true)
        .eq('qtd_compativeis', 0)
        .eq('qtd_inclusas', 0);

      if (termo.length >= 2) {
        q = q.or(`sku.ilike.%${termo}%,name.ilike.%${termo}%`);
      }

      const { data, error } = await q.order('sku', { nullsFirst: false }).limit(50);
      if (error) throw error;

      return (data ?? [])
        .filter((row) => typeof row.id === 'string')
        .map((row) => ({
          id: row.id ?? '',
          sku: row.sku,
          name: row.name,
          fornecedor: row.fornecedor,
          dimensoes: row.dimensoes,
          height_cm: row.height_cm,
          width_cm: row.width_cm,
          length_cm: row.length_cm,
          weight_g: row.weight_g,
        }));
    },
  });
}
