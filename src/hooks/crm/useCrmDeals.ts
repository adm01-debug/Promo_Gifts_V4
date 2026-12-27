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
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { RlsDeniedError } from '@/lib/security/sanitize-error';
import { untypedRpc } from '@/lib/supabase-untyped';
import type { CrmDeal, CrmDealItem, CrmDealStage } from '@/types/crmDeals';

const crmDealStageSchema = z.enum([
  'new',
  'qualified',
  'proposal_sent',
  'negotiation',
  'won',
  'lost',
]);
const crmDealStatusSchema = z.enum(['open', 'won', 'lost']);
const crmDealStageSourceSchema = z.enum(['quote', 'manual']);

const crmDealRowSchema = z.object({
  id: z.string(),
  quote_id: z.string().nullable(),
  deal_number: z.coerce.number().nullable(),
  organization_id: z.string().nullable(),
  title: z.string(),
  stage: crmDealStageSchema,
  status: crmDealStatusSchema,
  stage_source: crmDealStageSourceSchema,
  amount: z.coerce.number(),
  currency: z.string(),
  quote_number: z.string().nullable(),
  client_id: z.string().nullable(),
  contact_id: z.string().nullable(),
  client_name: z.string().nullable(),
  client_company: z.string().nullable(),
  client_email: z.string().nullable(),
  client_phone: z.string().nullable(),
  seller_id: z.string().nullable(),
  pdf_url: z.string().nullable(),
  source: z.string(),
  created_by: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  last_synced_at: z.string(),
  closed_at: z.string().nullable(),
});

const crmDealItemRowSchema = z.object({
  id: z.string(),
  deal_id: z.string(),
  quote_item_id: z.string().nullable(),
  product_id: z.string().nullable(),
  product_sku: z.string().nullable(),
  product_name: z.string(),
  color_name: z.string().nullable(),
  quantity: z.coerce.number(),
  unit_price: z.coerce.number(),
  subtotal: z.coerce.number(),
  created_at: z.string(),
});

const crmDealStageUpdateResultSchema = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  error: z.string().optional(),
  deal_id: z.string().optional(),
  deal_number: z.coerce.number().nullable().optional(),
  stage: crmDealStageSchema.optional(),
  status: crmDealStatusSchema.optional(),
  stage_source: crmDealStageSourceSchema.optional(),
  unchanged: z.boolean().optional(),
  message: z.string().optional(),
});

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
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw new Error(error.message);
      const parsed = z.array(crmDealRowSchema).safeParse(data ?? []);
      if (!parsed.success) {
        throw new Error('Resposta inválida ao carregar os negócios do CRM Promo.');
      }
      return parsed.data;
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
        .is('deleted_at', null)
        .maybeSingle();

      if (dealError) throw new Error(dealError.message);
      if (!deal) return null;

      const parsedDeal = crmDealRowSchema.safeParse(deal);
      if (!parsedDeal.success) {
        throw new Error('Resposta inválida ao carregar o negócio do CRM Promo.');
      }

      const { data: items, error: itemsError } = await supabase
        .from('crm_deal_items')
        .select(
          'id,deal_id,quote_item_id,product_id,product_sku,product_name,color_name,quantity,unit_price,subtotal,created_at',
        )
        .eq('deal_id', dealId)
        .order('created_at', { ascending: true });

      if (itemsError) throw new Error(itemsError.message);

      const parsedItems = z.array(crmDealItemRowSchema).safeParse(items ?? []);
      if (!parsedItems.success) {
        throw new Error('Resposta inválida ao carregar os itens do negócio.');
      }

      return { deal: parsedDeal.data, items: parsedItems.data };
    },
    enabled: !!dealId,
    staleTime: 30_000,
  });
}

export interface UpdateCrmDealStageInput {
  dealId: string;
  stage: CrmDealStage;
}

export type UpdateCrmDealStageResult = z.infer<typeof crmDealStageUpdateResultSchema>;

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
      const parsed = crmDealStageUpdateResultSchema.safeParse(data ?? {});
      if (!parsed.success) {
        throw new Error('Resposta inesperada ao atualizar a etapa do negócio.');
      }
      const result = parsed.data;
      if (!result.ok) {
        // `result.error` é a mensagem de negócio escrita na RPC ("Você não tem
        // permissão para alterar este negócio."). RlsDeniedError faz o
        // sanitizeError repassá-la ao vendedor em vez de texto genérico.
        throw new RlsDeniedError(result.error || 'Não foi possível atualizar a etapa do negócio.');
      }
      return result;
    },
    onSuccess: (_result, { dealId }) => {
      void queryClient.invalidateQueries({ queryKey: crmDealsQueryKey });
      void queryClient.invalidateQueries({ queryKey: crmDealQueryKey(dealId) });
    },
  });
}

export interface CreateCrmDealInput {
  title: string;
  clientId?: string | null;
  clientName?: string | null;
  clientCompany?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  amount?: number;
  stage?: CrmDealStage;
  sellerId?: string | null;
  organizationId?: string | null;
}

const crmDealCreateResultSchema = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  error: z.string().optional(),
  deal_id: z.string().optional(),
  deal_number: z.coerce.number().nullable().optional(),
  stage: crmDealStageSchema.optional(),
  status: crmDealStatusSchema.optional(),
  stage_source: crmDealStageSourceSchema.optional(),
});

export type CreateCrmDealResult = z.infer<typeof crmDealCreateResultSchema>;

/**
 * Abre um negócio direto no CRM, sem orçamento — o "negócio avulso" que antes
 * só existia no Bitrix. A RPC `fn_create_crm_deal` valida sessão, título,
 * valor e etapa, e grava `source = 'manual'` / `stage_source = 'manual'`.
 *
 * O envio de orçamento continua sendo `useSyncQuoteToCrm`; este caminho não
 * toca em `quotes`.
 */
export function useCreateCrmDeal() {
  const queryClient = useQueryClient();

  return useMutation<CreateCrmDealResult, Error, CreateCrmDealInput>({
    mutationFn: async (input) => {
      const { data, error } = await untypedRpc('fn_create_crm_deal', {
        p_title: input.title,
        p_client_id: input.clientId ?? null,
        p_client_name: input.clientName ?? null,
        p_client_company: input.clientCompany ?? null,
        p_client_email: input.clientEmail ?? null,
        p_client_phone: input.clientPhone ?? null,
        p_amount: input.amount ?? 0,
        p_stage: input.stage ?? 'new',
        p_seller_id: input.sellerId ?? null,
        p_organization_id: input.organizationId ?? null,
      });
      if (error) {
        throw new Error(error.message || 'Não foi possível criar o negócio.');
      }
      const parsed = crmDealCreateResultSchema.safeParse(data ?? {});
      if (!parsed.success) {
        throw new Error('Resposta inesperada ao criar o negócio.');
      }
      if (!parsed.data.ok) {
        throw new Error(parsed.data.error || 'Não foi possível criar o negócio.');
      }
      return parsed.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: crmDealsQueryKey });
    },
  });
}
