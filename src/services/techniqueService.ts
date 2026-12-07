import { invokeExternalRpc } from '@/lib/external-rpc';

/**
 * Serviço do filtro "Técnicas" do catálogo.
 *
 * Chama a RPC `fn_products_by_technique(p_tecnicas text[])`
 * (migration 20261205170000), que resolve no servidor:
 * print_area_techniques → tabela_preco_gravacao_oficial → tecnicas_gravacao.
 * Aceita id/code de `personalization_techniques` (o painel guarda o id) ou o
 * código de `tecnicas_gravacao`.
 */
export const techniqueService = {
  async getProductsByTechniques(
    tecnicas: string[],
  ): Promise<{ productIds: string[]; count: number }> {
    const rows = await invokeExternalRpc<Array<{ product_id: string | null }> | null>(
      'fn_products_by_technique',
      { p_tecnicas: tecnicas },
    );
    const productIds = (rows ?? [])
      .map((r) => r.product_id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    return { productIds, count: productIds.length };
  },
};
