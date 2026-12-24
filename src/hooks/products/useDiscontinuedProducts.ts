/**
 * Produtos descontinuados e fluxo de desativacao.
 * RPCs: fn_get_discontinued_stats, fn_get_discontinued_products,
 * fn_request_product_deactivation, fn_bulk_request_deactivation,
 * fn_list_deactivation_requests, fn_approve_product_deactivation,
 * fn_reject_product_deactivation.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

export type DiscontinuedStatus = 'all' | 'has_request' | 'inactive' | 'stock_zero';

export interface DiscontinuedSupplierStat {
  supplier_id: string;
  supplier_code: string;
  supplier_name: string;
  total_ativos: number;
  stock_zero: number;
  inativos: number;
  pendentes: number;
}

export interface DiscontinuedStats {
  total_ativos: number;
  total_stock_zero: number;
  total_inativos: number;
  pendentes_aprovacao: number;
  por_fornecedor: DiscontinuedSupplierStat[];
}

export interface DeactivationRequestSummary {
  id: string;
  status: string;
  reason: string | null;
  reason_code: string | null;
  requested_by: string | null;
  requested_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
}

export interface DiscontinuedProduct {
  id: string;
  sku: string | null;
  name: string;
  supplier_code: string | null;
  supplier_name: string | null;
  supplier_reference: string | null;
  primary_image_url: string | null;
  cost_price: number | null;
  sale_price: number | null;
  stock_quantity: number | null;
  variants_ativas: number;
  variants_com_estoque: number;
  is_active: boolean;
  is_stockout: boolean;
  stock_zero_since: string | null;
  last_sync_at: string | null;
  deactivation_request: DeactivationRequestSummary | null;
}

export interface DiscontinuedPage {
  items: DiscontinuedProduct[];
  total: number;
  limit: number;
  offset: number;
}

export interface DeactivationRequest extends DeactivationRequestSummary {
  product_id: string;
  product_name: string | null;
  supplier_reference: string | null;
  rejection_reason: string | null;
  notes: string | null;
}

export interface RpcResult {
  ok: boolean;
  error: string | null;
  hint: string | null;
}

type Rec = Record<string, Json | undefined>;

function isRec(v: Json | undefined): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function str(v: Json | undefined): string | null {
  return typeof v === 'string' ? v : null;
}
function num(v: Json | undefined): number | null {
  return typeof v === 'number' ? v : null;
}
function bool(v: Json | undefined): boolean {
  return v === true;
}
function list(v: Json | undefined): Rec[] {
  return Array.isArray(v) ? v.filter(isRec) : [];
}

function toRequestSummary(r: Json | undefined): DeactivationRequestSummary | null {
  if (!isRec(r)) return null;
  return {
    id: str(r.id) ?? '',
    status: str(r.status) ?? 'pending',
    reason: str(r.reason),
    reason_code: str(r.reason_code),
    requested_by: str(r.requested_by),
    requested_at: str(r.requested_at),
    approved_by: str(r.approved_by),
    approved_at: str(r.approved_at),
  };
}

function toProduct(r: Rec): DiscontinuedProduct {
  return {
    id: str(r.id) ?? '',
    sku: str(r.sku),
    name: str(r.name) ?? '(sem nome)',
    supplier_code: str(r.supplier_code),
    supplier_name: str(r.supplier_name),
    supplier_reference: str(r.supplier_reference),
    primary_image_url: str(r.primary_image_url),
    cost_price: num(r.cost_price),
    sale_price: num(r.sale_price),
    stock_quantity: num(r.stock_quantity),
    variants_ativas: num(r.variants_ativas) ?? 0,
    variants_com_estoque: num(r.variants_com_estoque) ?? 0,
    is_active: bool(r.is_active),
    is_stockout: bool(r.is_stockout),
    stock_zero_since: str(r.stock_zero_since),
    last_sync_at: str(r.last_sync_at),
    deactivation_request: toRequestSummary(r.deactivation_request),
  };
}

function toResult(raw: Json | null): RpcResult {
  const r = raw ?? undefined;
  if (!isRec(r)) return { ok: false, error: 'resposta_invalida', hint: null };
  return { ok: r.ok === true, error: str(r.error), hint: str(r.hint) };
}

export interface DiscontinuedFilters {
  supplierCode: string | null;
  search: string | null;
  status: DiscontinuedStatus;
  limit: number;
  offset: number;
}

export const DISCONTINUED_KEYS = {
  stats: ['discontinued-stats'] as const,
  products: (f: DiscontinuedFilters) => ['discontinued-products', f] as const,
  requests: (status: string) => ['deactivation-requests', status] as const,
};

export function useDiscontinuedStats() {
  return useQuery({
    queryKey: DISCONTINUED_KEYS.stats,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<DiscontinuedStats | null> => {
      const { data, error } = await supabase.rpc('fn_get_discontinued_stats');
      if (error) throw error;
      const r = data ?? undefined;
      if (!isRec(r)) return null;
      return {
        total_ativos: num(r.total_ativos) ?? 0,
        total_stock_zero: num(r.total_stock_zero) ?? 0,
        total_inativos: num(r.total_inativos) ?? 0,
        pendentes_aprovacao: num(r.pendentes_aprovacao) ?? 0,
        por_fornecedor: list(r.por_fornecedor).map((s) => ({
          supplier_id: str(s.supplier_id) ?? '',
          supplier_code: str(s.supplier_code) ?? '',
          supplier_name: str(s.supplier_name) ?? '',
          total_ativos: num(s.total_ativos) ?? 0,
          stock_zero: num(s.stock_zero) ?? 0,
          inativos: num(s.inativos) ?? 0,
          pendentes: num(s.pendentes) ?? 0,
        })),
      };
    },
  });
}

export function useDiscontinuedProducts(filters: DiscontinuedFilters) {
  return useQuery({
    queryKey: DISCONTINUED_KEYS.products(filters),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<DiscontinuedPage> => {
      const { data, error } = await supabase.rpc('fn_get_discontinued_products', {
        p_supplier_code: filters.supplierCode ?? undefined,
        p_search: filters.search ?? undefined,
        p_status: filters.status,
        p_limit: filters.limit,
        p_offset: filters.offset,
      });
      if (error) throw error;
      const payload = data ?? undefined;
      const r: Rec = isRec(payload) ? payload : {};
      return {
        items: list(r.items).map(toProduct),
        total: num(r.total) ?? 0,
        limit: num(r.limit) ?? filters.limit,
        offset: num(r.offset) ?? filters.offset,
      };
    },
  });
}

export function useDeactivationRequests(status = 'pending') {
  return useQuery({
    queryKey: DISCONTINUED_KEYS.requests(status),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<DeactivationRequest[]> => {
      const { data, error } = await supabase.rpc('fn_list_deactivation_requests', {
        p_status: status,
        p_limit: 100,
      });
      if (error) throw error;
      return list(data ?? undefined).map((r) => ({
        ...(toRequestSummary(r) ?? {
          id: '',
          status: 'pending',
          reason: null,
          reason_code: null,
          requested_by: null,
          requested_at: null,
          approved_by: null,
          approved_at: null,
        }),
        product_id: str(r.product_id) ?? '',
        product_name: str(r.product_name),
        supplier_reference: str(r.supplier_reference),
        rejection_reason: str(r.rejection_reason),
        notes: str(r.notes),
      }));
    },
  });
}

function useInvalidateDiscontinued() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: DISCONTINUED_KEYS.stats });
    void qc.invalidateQueries({ queryKey: ['discontinued-products'] });
    void qc.invalidateQueries({ queryKey: ['deactivation-requests'] });
  };
}

export function useRequestDeactivation() {
  const invalidate = useInvalidateDiscontinued();
  return useMutation({
    mutationFn: async (vars: {
      productId: string;
      reason: string;
      reasonCode?: string;
      notes?: string | null;
    }): Promise<RpcResult> => {
      const { data, error } = await supabase.rpc('fn_request_product_deactivation', {
        p_product_id: vars.productId,
        p_reason: vars.reason,
        p_reason_code: vars.reasonCode ?? 'manual',
        p_notes: vars.notes ?? undefined,
      });
      if (error) throw error;
      return toResult(data);
    },
    onSuccess: invalidate,
  });
}

/** Teto de ids por chamada; o banco recusa acima de 500, a tela fica abaixo. */
export const BULK_DEACTIVATION_MAX = 200;

export interface BulkRequestResult extends RpcResult {
  criados: number;
  pulados: number;
}

function toBulkResult(raw: Json | null): BulkRequestResult {
  const base = toResult(raw);
  const r = raw ?? undefined;
  return {
    ...base,
    criados: isRec(r) ? (num(r.criados) ?? 0) : 0,
    pulados: isRec(r) ? (num(r.pulados) ?? 0) : 0,
  };
}

/** Cria pedidos pendentes de desativacao para varios produtos de uma vez (admin). */
export function useBulkRequestDeactivation() {
  const invalidate = useInvalidateDiscontinued();
  return useMutation({
    mutationFn: async (vars: {
      productIds: string[];
      reason: string;
      reasonCode?: string;
      notes?: string | null;
    }): Promise<BulkRequestResult> => {
      if (vars.productIds.length === 0 || vars.productIds.length > BULK_DEACTIVATION_MAX) {
        throw new Error(`Selecione de 1 a ${BULK_DEACTIVATION_MAX} produtos.`);
      }
      const { data, error } = await supabase.rpc('fn_bulk_request_deactivation', {
        p_product_ids: vars.productIds,
        p_reason: vars.reason,
        p_reason_code: vars.reasonCode ?? 'discontinued',
        p_notes: vars.notes ?? undefined,
      });
      if (error) throw error;
      return toBulkResult(data);
    },
    onSuccess: invalidate,
  });
}

export function useApproveDeactivation() {
  const invalidate = useInvalidateDiscontinued();
  return useMutation({
    mutationFn: async (vars: { requestId: string; notes?: string | null }): Promise<RpcResult> => {
      const { data, error } = await supabase.rpc('fn_approve_product_deactivation', {
        p_request_id: vars.requestId,
        p_notes: vars.notes ?? undefined,
      });
      if (error) throw error;
      return toResult(data);
    },
    onSuccess: invalidate,
  });
}

export function useRejectDeactivation() {
  const invalidate = useInvalidateDiscontinued();
  return useMutation({
    mutationFn: async (vars: { requestId: string; reason: string }): Promise<RpcResult> => {
      const { data, error } = await supabase.rpc('fn_reject_product_deactivation', {
        p_request_id: vars.requestId,
        p_rejection_reason: vars.reason,
      });
      if (error) throw error;
      return toResult(data);
    },
    onSuccess: invalidate,
  });
}
