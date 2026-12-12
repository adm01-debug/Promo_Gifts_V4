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

/**
 * usePackagingHealth — snapshot agregado de `vw_packaging_health`.
 *
 * A view existia no banco com 27 metricas calculadas e NENHUM grant de
 * aplicacao (so postgres e service_role), por isso nenhuma tela conseguia
 * le-la. A migration 20261206094800 concede SELECT a `authenticated`; como a
 * view e `security_invoker=true` sobre tabelas que `authenticated` ja le, o
 * grant nao amplia exposicao — apenas evita refazer a conta no navegador.
 */
export const PACKAGING_HEALTH_KEY = ['packaging-health'] as const;

export interface PackagingHealth {
  produtos_ativos_total: number;
  produtos_com_compat: number;
  produtos_sem_compat: number;
  cobertura_compat_pct: number;
  compat_total: number;
  compat_tight: number;
  compat_good: number;
  compat_loose: number;
  compat_recomendados: number;
  compat_recom_pct: number;
  compat_supplier_indicated: number;
  pip_total: number;
  pip_com_material: number;
  pip_material_pct: number;
  pip_dims_internas: number;
  pip_personalizaveis: number;
  areas_gravacao_total: number;
  tecnicas_total: number;
  pkgs_catalogados: number;
  pkgs_com_dims_internas: number;
  packagings_catalog_entries: number;
  supplier_packagings_entries: number;
  config_min_gap: string;
  config_tight_max: string;
  config_good_max: string;
  config_max_gap: string;
  snapshot_at: string;
}

function n(valor: number | null | undefined): number {
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : 0;
}

function s(valor: string | null | undefined): string {
  return typeof valor === 'string' ? valor : '';
}

export function usePackagingHealth() {
  return useQuery({
    queryKey: PACKAGING_HEALTH_KEY,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<PackagingHealth | null> => {
      const { data, error } = await supabase
        .from('vw_packaging_health')
        .select(
          'produtos_ativos_total, produtos_com_compat, produtos_sem_compat, cobertura_compat_pct, compat_total, compat_tight, compat_good, compat_loose, compat_recomendados, compat_recom_pct, compat_supplier_indicated, pip_total, pip_com_material, pip_material_pct, pip_dims_internas, pip_personalizaveis, areas_gravacao_total, tecnicas_total, pkgs_catalogados, pkgs_com_dims_internas, packagings_catalog_entries, supplier_packagings_entries, config_min_gap, config_tight_max, config_good_max, config_max_gap, snapshot_at',
        )
        .maybeSingle();
      if (error) throw error;
      if (data === null) return null;

      return {
        produtos_ativos_total: n(data.produtos_ativos_total),
        produtos_com_compat: n(data.produtos_com_compat),
        produtos_sem_compat: n(data.produtos_sem_compat),
        cobertura_compat_pct: n(data.cobertura_compat_pct),
        compat_total: n(data.compat_total),
        compat_tight: n(data.compat_tight),
        compat_good: n(data.compat_good),
        compat_loose: n(data.compat_loose),
        compat_recomendados: n(data.compat_recomendados),
        compat_recom_pct: n(data.compat_recom_pct),
        compat_supplier_indicated: n(data.compat_supplier_indicated),
        pip_total: n(data.pip_total),
        pip_com_material: n(data.pip_com_material),
        pip_material_pct: n(data.pip_material_pct),
        pip_dims_internas: n(data.pip_dims_internas),
        pip_personalizaveis: n(data.pip_personalizaveis),
        areas_gravacao_total: n(data.areas_gravacao_total),
        tecnicas_total: n(data.tecnicas_total),
        pkgs_catalogados: n(data.pkgs_catalogados),
        pkgs_com_dims_internas: n(data.pkgs_com_dims_internas),
        packagings_catalog_entries: n(data.packagings_catalog_entries),
        supplier_packagings_entries: n(data.supplier_packagings_entries),
        config_min_gap: s(data.config_min_gap),
        config_tight_max: s(data.config_tight_max),
        config_good_max: s(data.config_good_max),
        config_max_gap: s(data.config_max_gap),
        snapshot_at: s(data.snapshot_at),
      };
    },
  });
}
