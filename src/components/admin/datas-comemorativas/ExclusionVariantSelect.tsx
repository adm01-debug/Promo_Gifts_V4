import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  productId: string;
  /** Vazio = o produto inteiro. */
  value: string;
  onChange: (variantId: string) => void;
}

/** Escolhe se a exclusão da data vale para o produto ou só para uma cor/variação. */
export function ExclusionVariantSelect({ productId, value, onChange }: Props) {
  const variants = useQuery({
    queryKey: ['curation-product-variants', productId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('product_variants')
        .select('id,color_name,size_code,sku')
        .eq('product_id', productId)
        .eq('is_active', true)
        .order('color_name', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (variants.isError) {
    return (
      <p role="alert" className="text-xs text-destructive">
        Não foi possível carregar as cores; a exclusão valerá para o produto inteiro.
      </p>
    );
  }
  if (!variants.data?.length) return null;

  return (
    <label className="block space-y-1 text-xs font-semibold">
      O que excluir
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="block h-9 w-full rounded-md border bg-background px-2 text-sm font-normal"
      >
        <option value="">Produto inteiro</option>
        {variants.data.map((v) => (
          <option key={v.id} value={v.id}>
            {[v.color_name, v.size_code].filter(Boolean).join(' · ') || v.sku}
          </option>
        ))}
      </select>
    </label>
  );
}
