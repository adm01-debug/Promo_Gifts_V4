import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const COLUMNS =
  'format_name,ruling_name,sheet_count,weight_gsm,paper_color_name,binding_name,cover_type_name,cover_material_name';

/** Especificação do caderno na ficha do produto; some quando o produto não é caderno. */
export function NotebookSpecsSection({ productId }: { productId: string }) {
  const { data } = useQuery({
    queryKey: ['notebook-specs', productId],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from('vw_product_notebook_complete')
        .select(COLUMNS)
        .eq('product_id', productId)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return row;
    },
  });
  if (!data) return null;

  const items: Array<[string, string | null]> = [
    ['Formato', data.format_name],
    ['Pauta', data.ruling_name],
    ['Folhas', data.sheet_count ? String(data.sheet_count) : null],
    ['Gramatura', data.weight_gsm ? `${data.weight_gsm} g/m²` : null],
    ['Cor do papel', data.paper_color_name],
    ['Encadernação', data.binding_name],
    ['Capa', [data.cover_type_name, data.cover_material_name].filter(Boolean).join(' · ') || null],
  ];

  return (
    <section aria-labelledby="notebook-specs-title">
      <h2 id="notebook-specs-title" className="mb-3 font-display text-lg font-semibold">
        Caderno
      </h2>
      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([label, value]) =>
          value ? (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </section>
  );
}
