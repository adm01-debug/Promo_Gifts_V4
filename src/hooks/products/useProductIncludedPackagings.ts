import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * useProductIncludedPackagings — embalagens que JA VEM com o produto.
 *
 * Le `product_included_packagings` (sem SKU nem preco proprio) com as areas de
 * gravacao (`included_packaging_print_areas`) e as tecnicas possiveis
 * (`included_packaging_techniques`) embutidas num unico select. A esteira de
 * embalagens (M8) ja carregou esses dados; ate aqui nenhuma tela os lia.
 *
 * Leitura direta: as tres tabelas tem policy de SELECT para `authenticated`.
 * `setup_cost` e `unit_cost` das tecnicas sao custo interno: so sao pedidos ao
 * banco quando `includeCosts` e true (coordenacao/admin), e o vendedor nem
 * recebe a coluna.
 */
export interface IncludedPrintArea {
  id: string;
  area_name: string | null;
  position: string | null;
  shape: string | null;
  width_mm: number | null;
  height_mm: number | null;
  diameter_mm: number | null;
  max_colors: number | null;
  display_order: number | null;
}

export interface IncludedTechnique {
  id: string;
  technique_name: string | null;
  is_recommended: boolean | null;
  min_quantity: number | null;
  max_colors: number | null;
  has_custom_pricing?: boolean | null;
  setup_cost?: number | null;
  unit_cost?: number | null;
  display_order: number | null;
}

export interface IncludedPackaging {
  id: string;
  name: string | null;
  description: string | null;
  material: string | null;
  color: string | null;
  finish: string | null;
  has_inner_cradle: boolean | null;
  cradle_material: string | null;
  internal_height_cm: number | null;
  internal_width_cm: number | null;
  internal_length_cm: number | null;
  internal_diameter_cm: number | null;
  can_be_customized: boolean | null;
  supplier_packaging_name: string | null;
  is_default: boolean | null;
  print_areas: IncludedPrintArea[];
  techniques: IncludedTechnique[];
}

export const includedPackagingsKey = (productId: string | undefined, includeCosts: boolean) =>
  ['included-packagings', productId, includeCosts] as const;

const BASE_COLUMNS =
  'id, name, description, material, color, finish, has_inner_cradle, cradle_material, ' +
  'internal_height_cm, internal_width_cm, internal_length_cm, internal_diameter_cm, ' +
  'can_be_customized, supplier_packaging_name, is_default';

const AREA_COLUMNS =
  'id, area_name, position, shape, width_mm, height_mm, diameter_mm, max_colors, display_order, active';

const TECHNIQUE_COLUMNS =
  'id, technique_name, is_recommended, min_quantity, max_colors, display_order, active';

function byOrder<T extends { display_order: number | null }>(a: T, b: T): number {
  return (a.display_order ?? 9999) - (b.display_order ?? 9999);
}

interface RawArea extends IncludedPrintArea {
  active: boolean | null;
}
interface RawTechnique extends IncludedTechnique {
  active: boolean | null;
}
interface RawPackaging extends Omit<IncludedPackaging, 'print_areas' | 'techniques'> {
  included_packaging_print_areas: RawArea[] | null;
  included_packaging_techniques: RawTechnique[] | null;
}

export function mapIncludedPackagings(rows: RawPackaging[]): IncludedPackaging[] {
  return rows.map((row) => {
    const {
      included_packaging_print_areas: areas,
      included_packaging_techniques: techniques,
      ...rest
    } = row;
    return {
      ...rest,
      print_areas: (areas ?? [])
        .filter((a) => a.active !== false)
        .map(({ active: _active, ...area }) => area)
        .sort(byOrder),
      techniques: (techniques ?? [])
        .filter((t) => t.active !== false)
        .map(({ active: _active, ...tech }) => tech)
        .sort(byOrder),
    };
  });
}

export function useProductIncludedPackagings(
  productId: string | undefined,
  options: { includeCosts?: boolean; enabled?: boolean } = {},
) {
  const includeCosts = options.includeCosts === true;
  return useQuery({
    queryKey: includedPackagingsKey(productId, includeCosts),
    enabled: !!productId && options.enabled !== false,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<IncludedPackaging[]> => {
      // O custo não sai pela leitura da tabela: vem de uma função que confere quem pode ver.
      const custos = includeCosts
        ? supabase.rpc('fn_custos_embalagem_inclusa', { p_product_id: productId! })
        : null;
      const { data, error } = await supabase
        .from('product_included_packagings')
        .select(
          `${BASE_COLUMNS}, included_packaging_print_areas(${AREA_COLUMNS}), included_packaging_techniques(${TECHNIQUE_COLUMNS})`,
        )
        .eq('product_id', productId!)
        .eq('active', true)
        .order('is_default', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: true })
        .overrideTypes<RawPackaging[], { merge: false }>();
      if (error) throw error;
      const pacotes = mapIncludedPackagings(data ?? []);
      if (!custos) return pacotes;
      const { data: linhas, error: erroCusto } = await custos;
      if (erroCusto) throw erroCusto;
      const porTecnica = new Map(linhas.map(({ technique_id, ...custo }) => [technique_id, custo]));
      return pacotes.map((p) => ({
        ...p,
        techniques: p.techniques.map((t) => ({ ...t, ...porTecnica.get(t.id) })),
      }));
    },
  });
}
