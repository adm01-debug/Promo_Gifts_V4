import { supabase } from '@/integrations/supabase/client';
import { degradeOrThrow } from '@/lib/intelligence/degradation';

export interface ProductSupplierRow {
  id: string;
  supplier_id: string | null;
}

/** Mapa produto → nome do fornecedor (quem não tem nome fica fora do mapa). */
export async function fetchProductSupplierNames(
  products: ProductSupplierRow[],
): Promise<Map<string, string>> {
  const ids = [...new Set(products.flatMap((p) => (p.supplier_id ? [p.supplier_id] : [])))];
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from('v_suppliers_public')
    .select('id, name')
    .in('id', ids);
  if (error) {
    return degradeOrThrow(error, 'supplier_sales.suppliers', new Map<string, string>());
  }
  const names = new Map((data ?? []).map((s) => [s.id, s.name]));
  return new Map(
    products.flatMap((p) => {
      const name = p.supplier_id ? names.get(p.supplier_id) : null;
      return name ? [[p.id, name] as const] : [];
    }),
  );
}
