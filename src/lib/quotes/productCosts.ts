import { z } from 'zod';
import { untypedRpc } from '@/lib/supabase-untyped';

const custosSchema = z.array(
  z.object({ product_id: z.string(), cost_price: z.coerce.number().nullable() }),
);

/**
 * Custo por produto, pela função do servidor. Só responde a supervisor ou acima; para os outros
 * papéis, e em qualquer falha, volta vazio e a tela fica sem margem.
 */
export async function lerCustosVisiveis(productIds: string[]): Promise<Map<string, number>> {
  const custos = new Map<string, number>();
  if (productIds.length === 0) return custos;
  const { data, error } = await untypedRpc('fn_custos_visiveis').in('product_id', productIds);
  if (error) return custos;
  const lidos = custosSchema.safeParse(data);
  if (!lidos.success) return custos;
  for (const { product_id, cost_price } of lidos.data) {
    if (cost_price !== null && cost_price > 0) custos.set(product_id, cost_price);
  }
  return custos;
}
