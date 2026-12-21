/**
 * Hooks de leitura dos negócios do CRM interno (`public.crm_deals`).
 *
 * Substituto do Bitrix24: o negócio é criado/atualizado pela RPC
 * `fn_sync_quote_to_crm` (enviado pelo orçamento). Aqui só há leitura —
 * a RLS já restringe o que cada usuário enxerga (vendedor vê os próprios;
 * admin/coord/supervisor veem todos).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { CrmDeal, CrmDealItem } from '@/types/crmDeals';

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
          'id,quote_id,deal_number,organization_id,title,stage,status,amount,currency,quote_number,client_id,contact_id,client_name,client_company,client_email,client_phone,seller_id,pdf_url,source,created_by,created_at,updated_at,last_synced_at,closed_at',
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
          'id,quote_id,deal_number,organization_id,title,stage,status,amount,currency,quote_number,client_id,contact_id,client_name,client_company,client_email,client_phone,seller_id,pdf_url,source,created_by,created_at,updated_at,last_synced_at,closed_at',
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