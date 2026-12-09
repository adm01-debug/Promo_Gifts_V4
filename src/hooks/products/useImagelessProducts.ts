import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeError } from '@/lib/security/sanitize-error';

/**
 * Alertas de produto ativo sem imagem (`public.product_qa_image_alerts`).
 *
 * A deteccao ja existe e funciona no banco: trigger
 * `trg_qa_alert_activate_without_image` em `products` e cron 227
 * `qa-imageless-products` (29,59 * * * *). O que faltava era a vitrine — a
 * tabela nao era lida por nenhuma tela, view ou edge function.
 *
 * Permissoes ja existentes (sem migration):
 * - SELECT: policy `qa_alerts_read_authenticated` (qual = true, role authenticated)
 * - UPDATE: policy `qa_alerts_admin_update` (is_admin_or_above(auth.uid()))
 */
export const IMAGELESS_ALERT_TYPE = 'active_without_image';

export interface ImagelessAlert {
  id: string;
  productId: string;
  supplierId: string | null;
  supplierName: string | null;
  skuPromo: string | null;
  productName: string | null;
  detectedAt: string;
  daysOpen: number;
}

export interface ImagelessSummary {
  alerts: ImagelessAlert[];
  openTotal: number;
  over90Days: number;
  oldestDays: number;
  bySupplier: { name: string; count: number }[];
}

const MAX_ROWS = 500;

export const IMAGELESS_KEYS = {
  alerts: ['qa-image-alerts'] as const,
};

function daysSince(iso: string): number {
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

function summarize(alerts: ImagelessAlert[]): ImagelessSummary {
  const counts = new Map<string, number>();
  for (const a of alerts) {
    const key = a.supplierName ?? 'Sem fornecedor';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return {
    alerts,
    openTotal: alerts.length,
    over90Days: alerts.filter((a) => a.daysOpen > 90).length,
    oldestDays: alerts.reduce((max, a) => Math.max(max, a.daysOpen), 0),
    bySupplier: [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
  };
}

/**
 * `supplier_id` nao tem FK para `suppliers`, entao o PostgREST nao resolve o
 * embed automatico: os nomes vem numa segunda consulta pelos ids presentes.
 */
async function fetchSupplierNames(ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const { data, error } = await supabase
    .from('v_suppliers_public')
    .select('id, name')
    .in('id', ids);
  if (error) throw error;
  for (const row of data ?? []) {
    if (row.id && row.name) map.set(row.id, row.name);
  }
  return map;
}

export function useImagelessProducts() {
  return useQuery({
    queryKey: IMAGELESS_KEYS.alerts,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<ImagelessSummary> => {
      const { data, error } = await supabase
        .from('product_qa_image_alerts')
        .select('id, product_id, supplier_id, sku_promo, product_name, detected_at')
        .eq('is_resolved', false)
        .eq('alert_type', IMAGELESS_ALERT_TYPE)
        .order('detected_at', { ascending: true })
        .limit(MAX_ROWS);
      if (error) throw error;

      const rows = data ?? [];
      const supplierIds = [
        ...new Set(rows.map((r) => r.supplier_id).filter((id): id is string => Boolean(id))),
      ];
      const names = await fetchSupplierNames(supplierIds);

      return summarize(
        rows.map((r) => ({
          id: r.id,
          productId: r.product_id,
          supplierId: r.supplier_id,
          supplierName: r.supplier_id ? (names.get(r.supplier_id) ?? null) : null,
          skuPromo: r.sku_promo,
          productName: r.product_name,
          detectedAt: r.detected_at,
          daysOpen: daysSince(r.detected_at),
        })),
      );
    },
  });
}

export interface DismissAlertVars {
  alertId: string;
  notes: string;
}

/** Dispensa um alerta (falso positivo). Exige admin: policy `qa_alerts_admin_update`. */
export function useDismissImagelessAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: DismissAlertVars) => {
      const { error } = await supabase
        .from('product_qa_image_alerts')
        .update({
          is_resolved: true,
          resolved_at: new Date().toISOString(),
          resolution_notes: vars.notes,
        })
        .eq('id', vars.alertId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Alerta dispensado.');
      void queryClient.invalidateQueries({ queryKey: IMAGELESS_KEYS.alerts });
    },
    onError: (error: Error) => {
      toast.error('Nao foi possivel dispensar o alerta.', {
        description: sanitizeError(error),
      });
    },
  });
}
