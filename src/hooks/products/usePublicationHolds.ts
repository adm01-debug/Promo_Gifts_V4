import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

/**
 * Fila "Portão de publicação" (migration 20261209070000_portao_publicacao_produto_novo).
 *
 * Produto NOVO criado pela esteira sem foto ou sem preço nasce `is_active = false` com o
 * motivo em `product_publication_holds`; assim que tiver os dois, o gatilho
 * `trg_zz_product_publication_release` publica sozinho e preenche `released_at`.
 * Esta leitura usa a RPC `fn_admin_list_publication_holds` (SECURITY DEFINER, só admin:
 * levanta 42501 para quem não é `is_admin_or_above`). A tela é somente leitura — a
 * liberação é automática e ninguém precisa clicar em nada.
 */

export const PUBLICATION_HOLD_LIMIT = 200;

export type PublicationHoldReason = 'sem_imagem' | 'sem_preco';

export interface PublicationHold {
  productId: string;
  productName: string | null;
  sku: string | null;
  supplierReference: string | null;
  supplierName: string | null;
  reasons: string[];
  createdAt: string;
  releasedAt: string | null;
}

interface RpcRow {
  product_id: string;
  product_name: string | null;
  sku: string | null;
  supplier_reference: string | null;
  supplier_name: string | null;
  reasons: string[] | null;
  created_at: string;
  released_at: string | null;
}

export const PUBLICATION_HOLD_REASON_LABEL: Record<string, string> = {
  sem_imagem: 'Sem foto',
  sem_preco: 'Sem preço',
};

export function publicationHoldReasonLabel(reason: string): string {
  return PUBLICATION_HOLD_REASON_LABEL[reason] ?? reason;
}

export function usePublicationHolds(onlyOpen: boolean) {
  return useQuery({
    queryKey: ['publication-holds', onlyOpen],
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<PublicationHold[]> => {
      const { data, error } = await untypedRpc('fn_admin_list_publication_holds', {
        p_only_open: onlyOpen,
        p_limit: PUBLICATION_HOLD_LIMIT,
      });
      if (error) throw error;
      const rows: RpcRow[] = data ?? [];
      return rows.map((r) => ({
        productId: r.product_id,
        productName: r.product_name,
        sku: r.sku,
        supplierReference: r.supplier_reference,
        supplierName: r.supplier_name,
        reasons: r.reasons ?? [],
        createdAt: r.created_at,
        releasedAt: r.released_at,
      }));
    },
  });
}
