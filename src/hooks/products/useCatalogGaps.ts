/**
 * Lacunas do cadastro dos produtos ativos, por fornecedor e por campo. O servidor
 * conta (`head: true`) e só a página aberta da lista vem para o navegador.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const LACUNAS_POR_PAGINA = 25;

export const CAMPOS_COM_LACUNA = [
  { campo: 'area', rotulo: 'Sem área de gravação' },
  { campo: 'foto_cor', rotulo: 'Com foto sem cor' },
  { campo: 'capacidade', rotulo: 'Sem capacidade' },
  { campo: 'embalagem', rotulo: 'Sem tipo de embalagem' },
] as const;

export type CampoComLacuna = (typeof CAMPOS_COM_LACUNA)[number]['campo'];

export interface LacunasDoFornecedor {
  id: string;
  nome: string;
  ativos: number;
  faltas: Record<CampoComLacuna, number>;
}

const EMBUTIDOS: Partial<Record<CampoComLacuna, string>> = {
  area: ', print_area_techniques!left(id)',
  foto_cor: ', product_images!inner(id)',
};

/** Produtos ativos com a lacuna; `colunas` são as de `products` que voltam. */
function consultar(campo: CampoComLacuna | null, colunas: string, somenteContar: boolean) {
  const embutido: string = (campo && EMBUTIDOS[campo]) || '';
  const consulta = supabase
    .from('products')
    .select(`${colunas}${embutido}`, { count: 'exact', head: somenteContar })
    .eq('is_active', true);
  if (campo === 'area') {
    return consulta.eq('print_area_techniques.is_active', true).is('print_area_techniques', null);
  }
  if (campo === 'foto_cor') {
    return consulta.eq('product_images.is_active', true).is('product_images.color_id', null);
  }
  if (campo === 'capacidade') return consulta.is('capacity_ml', null);
  if (campo === 'embalagem') return consulta.is('packing_type_canonical', null);
  return consulta;
}

async function contar(campo: CampoComLacuna | null, fornecedorId: string): Promise<number> {
  const { count, error } = await consultar(campo, 'id', true).eq('supplier_id', fornecedorId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

async function buscarResumo(): Promise<LacunasDoFornecedor[]> {
  const { data, error } = await supabase.from('v_suppliers_public').select('id, name');
  if (error) throw new Error(error.message);

  const linhas = await Promise.all(
    (data ?? []).map(async ({ id, name }) => {
      if (!id) return null;
      const ativos = await contar(null, id);
      if (ativos === 0) return null;
      const [area, fotoCor, capacidade, embalagem] = await Promise.all([
        contar('area', id),
        contar('foto_cor', id),
        contar('capacidade', id),
        contar('embalagem', id),
      ]);
      const faltas = { area, foto_cor: fotoCor, capacidade, embalagem };
      return { id, nome: name ?? 'Sem nome', ativos, faltas };
    }),
  );
  return linhas.flatMap((l) => (l ? [l] : [])).sort((a, b) => b.ativos - a.ativos);
}

export interface ProdutoComLacuna {
  id: string;
  name: string;
  sku: string | null;
}

async function buscarPagina(campo: CampoComLacuna, fornecedorId: string | null, pagina: number) {
  const inicio = (pagina - 1) * LACUNAS_POR_PAGINA;
  let consulta = consultar(campo, 'id, name, sku', false);
  if (fornecedorId) consulta = consulta.eq('supplier_id', fornecedorId);
  const { data, count, error } = await consulta
    .order('name')
    .order('id')
    .range(inicio, inicio + LACUNAS_POR_PAGINA - 1)
    .overrideTypes<ProdutoComLacuna[], { merge: false }>();
  if (error) throw new Error(error.message);
  return { produtos: data ?? [], total: count ?? 0 };
}

export function useCatalogGapSummary() {
  return useQuery({
    queryKey: ['catalog-gaps', 'resumo'],
    queryFn: buscarResumo,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCatalogGapList(
  campo: CampoComLacuna,
  fornecedorId: string | null,
  pagina: number,
) {
  return useQuery({
    queryKey: ['catalog-gaps', 'lista', campo, fornecedorId, pagina],
    queryFn: () => buscarPagina(campo, fornecedorId, pagina),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });
}
