/**
 * useProductPrintAttributes — marcas de gravação do produto (product_print_attributes).
 *
 * A produção marca "corpo cilíndrico", "preparado para sublimação" e "parede simples/dupla".
 * Ao salvar, o gatilho trg_ppa_sync_tecnicas (migration 20261206200000) liga ou desliga no
 * produto as técnicas do modelo da categoria que dependem da marca (ex.: UV 360°, decalque em
 * borossilicato). Escrita só para admin (RLS); leitura para quem está logado.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { untypedFrom } from '@/lib/supabase-untyped';
import { sanitizeError } from '@/lib/security/sanitize-error';

export type Parede = 'a_confirmar' | 'dupla' | 'simples';

export interface ProductPrintAttributes {
  product_id: string;
  corpo_cilindrico: boolean;
  preparado_sublimacao: boolean;
  parede: Parede;
  origem: string | null;
  updated_at: string | null;
}

export type ProductPrintAttributesPatch = Partial<
  Pick<ProductPrintAttributes, 'corpo_cilindrico' | 'parede' | 'preparado_sublimacao'>
>;

export const PRINT_ATTRIBUTES_DEFAULT: Omit<ProductPrintAttributes, 'product_id'> = {
  corpo_cilindrico: false,
  preparado_sublimacao: false,
  parede: 'a_confirmar',
  origem: null,
  updated_at: null,
};

export function useProductPrintAttributes(productId: string | undefined) {
  const queryClient = useQueryClient();
  const queryKey = ['product-print-attributes', productId];

  const query = useQuery({
    queryKey,
    enabled: !!productId,
    queryFn: async (): Promise<ProductPrintAttributes> => {
      const { data, error } = await untypedFrom<ProductPrintAttributes>('product_print_attributes')
        .select('product_id, corpo_cilindrico, preparado_sublimacao, parede, origem, updated_at')
        .eq('product_id', productId!)
        .maybeSingle();
      if (error) throw error;
      return data ?? { product_id: productId!, ...PRINT_ATTRIBUTES_DEFAULT };
    },
  });

  const mutation = useMutation({
    mutationFn: async (patch: ProductPrintAttributesPatch) => {
      if (!productId) throw new Error('Salve o produto antes de marcar a gravação.');
      const current = query.data ?? { product_id: productId, ...PRINT_ATTRIBUTES_DEFAULT };
      const { error } = await untypedFrom('product_print_attributes').upsert(
        {
          product_id: productId,
          corpo_cilindrico: patch.corpo_cilindrico ?? current.corpo_cilindrico,
          preparado_sublimacao: patch.preparado_sublimacao ?? current.preparado_sublimacao,
          parede: patch.parede ?? current.parede,
          origem: 'tela',
        },
        { onConflict: 'product_id' },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      // o gatilho muda as técnicas do produto: recarrega a lista de áreas
      queryClient.invalidateQueries({ queryKey: ['print-area-techniques', productId] });
      toast.success('Marca de gravação salva; técnicas do produto atualizadas.');
    },
    onError: (e: unknown) => toast.error(sanitizeError(e)),
  });

  return {
    attributes: query.data,
    isLoading: query.isLoading,
    loadError: query.error,
    save: mutation.mutate,
    isSaving: mutation.isPending,
  };
}
