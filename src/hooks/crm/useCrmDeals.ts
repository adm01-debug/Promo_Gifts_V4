/**
 * Hooks dos negócios do CRM interno (`public.crm_deals`).
 *
 * Substituto do Bitrix24: o negócio é criado/atualizado pela RPC
 * `fn_sync_quote_to_crm` (enviado pelo orçamento). A etapa também pode ser
 * movida pelo funil pela RPC `fn_update_crm_deal_stage` — a permissão de
 * quem pode mover vive no banco (vendedor dono, criador ou admin/coord/
 * supervisor); a RLS já restringe o que cada usuário enxerga.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';
import type {
  CrmDeal,
  CrmDealItem,
  CrmDealStage,
  CrmDealStageSource,
  CrmDealStatus,
} from '@/types/crmDeals';

export const crmDealsQueryKey = ['crm-deals'] as const;

export function crmDealQueryKey(dealId: string | null | undefined) {
  return ['crm-deal', dealId ?? ''] as const;
}

export function useCrmDeals() {
  return useQuery<CrmDeal[]>({
    queryKey: crmDealsQueryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('crm_deals')
        .select(
          'id,quote_id,deal_number,organization_id,title,stage,status,stage_source,amount,currency,quote_number,client_id,contact_id,client_name,client_company,client_email,client_phone,seller_id,pdf_url,source,created_by,created_at,updated_at,last_synced_at,closed_at',
        )
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw new Error(error.message);
      return (data ?? []) as CrmDeal[];
    },
    staleTime: 30_000,
  });
}

export interface CrmDealWithItems {
  deal: CrmDeal;
  items: CrmDealItem[];
}

export function useCrmDeal(dealId: string | null | undefined) {
  return useQuery<CrmDealWithItems | null>({
    queryKey: crmDealQueryKey(dealId),
    queryFn: async () => {
      if (!dealId) return null;

      const { data: deal, error: dealError } = await supabase
        .from('crm_deals')
        .select(
          'id,quote_id,deal_number,organization_id,title,stage,status,stage_source,amount,currency,quote_number,client_id,contact_id,client_name,client_company,client_email,client_phone,seller_id,pdf_url,source,created_by,created_at,updated_at,last_synced_at,closed_at',
        )
        .eq('id', dealId)
        .maybeSingle();

      if (dealError) throw new Error(dealError.message);
      if (!deal) return null;

      const { data: items, error: itemsError } = await supabase
        .from('crm_deal_items')
        .select(
          'id,deal_id,quote_item_id,product_id,product_sku,product_name,color_name,quantity,unit_price,subtotal,created_at',
        )
        .eq('deal_id', dealId)
        .order('created_at', { ascending: true });

      if (itemsError) throw new Error(itemsError.message);

      return { deal: deal as CrmDeal, items: (items ?? []) as CrmDealItem[] };
    },
    enabled: !!dealId,
    staleTime: 30_000,
  });
}

export interface UpdateCrmDealStageInput {
  dealId: string;
  stage: CrmDealStage;
}

export interface UpdateCrmDealStageResult {
  ok: boolean;
  code?: string;
  error?: string;
  deal_id?: string;
  deal_number?: number | null;
  stage?: CrmDealStage;
  status?: CrmDealStatus;
  stage_source?: CrmDealStageSource;
  unchanged?: boolean;
  message?: string;
}

/**
 * Move o negócio para outra etapa do funil. Fechar em `won`/`lost` zera ou
 * preenche `closed_at` no banco; reabrir limpa `closed_at`. A invalidação
 * atualiza a lista e o detalhe do negócio.
 */
export function useUpdateCrmDealStage() {
  const queryClient = useQueryClient();

  return useMutation<UpdateCrmDealStageResult, Error, UpdateCrmDealStageInput>({
    mutationFn: async ({ dealId, stage }) => {
      const { data, error } = await untypedRpc('fn_update_crm_deal_stage', {
        p_deal_id: dealId,
        p_stage: stage,
      });
      if (error) {
        throw new Error(error.message || 'Não foi possível atualizar a etapa do negócio.');
      }
      const result = (data ?? {}) as UpdateCrmDealStageResult;
      if (!result.ok) {
        throw new Error(result.error || 'Não foi possível atualizar a etapa do negócio.');
      }
      return result;
    },
    onSuccess: (_result, { dealId }) => {
      void queryClient.invalidateQueries({ queryKey: crmDealsQueryKey });
      void queryClient.invalidateQueries({ queryKey: crmDealQueryKey(dealId) });
    },
  });
}
