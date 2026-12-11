/**
 * useSupplierPipelineHealth — saúde da raspagem por fornecedor (XBZ e Só Marcas) via RPC
 * dev-gated `fn_dev_supplier_pipeline_health` (SECURITY DEFINER, só papel dev; migration
 * 20261209050002). fn_site_pipeline_health e fn_sm_pipeline_health seguem service_role-only.
 *
 * Consumido pelo SupplierPipelineCard em /system/status.
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import {
  parseSupplierPipelineHealth,
  type SupplierPipelineHealth,
} from '@/lib/ops/supplier-pipeline-health';

async function fetchSupplierPipelineHealth(): Promise<SupplierPipelineHealth> {
  const { data, error } = await untypedRpc('fn_dev_supplier_pipeline_health');
  if (error) throw new Error(error.message);
  return parseSupplierPipelineHealth(data);
}

export function useSupplierPipelineHealth() {
  return useQuery({
    queryKey: ['supplier-pipeline-health'],
    queryFn: fetchSupplierPipelineHealth,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
