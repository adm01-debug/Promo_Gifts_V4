import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { PACKAGING_COVERAGE_KEY } from '@/hooks/products/usePackagingCoverage';

/**
 * useLinkPackaging — vínculo manual caixa <-> produto (admin).
 *
 * Chama `fn_add_packaging_compatibility`, que calcula o encaixe
 * (`fn_calculate_packaging_fit`), recusa quando não cabe e grava a compatibilidade
 * (upsert por produto + embalagem). A permissão é do banco: policies de INSERT/UPDATE
 * só para admin (migration 20261209170000). O botão na tela também é só para admin.
 *
 * A RPC devolve `{ success, id, fit }` ou `{ success: false, error, fit? }`;
 * `parseLinkResult` traduz isso em um resultado tipado para a UI.
 */
export interface PackagingFit {
  compatible?: boolean;
  fit_rating?: string;
  gap_min_mm?: number | null;
  needs_padding?: boolean;
}

export type LinkPackagingResult =
  | { ok: false; reason: 'erro'; fit: null; message: string }
  | { ok: false; reason: 'nao_cabe'; fit: PackagingFit | null; message: string }
  | { ok: true; id: string | null; fit: PackagingFit | null };

export interface LinkPackagingInput {
  productId: string;
  packagingId: string;
  recommended?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseLinkResult(raw: unknown): LinkPackagingResult {
  if (!isRecord(raw)) {
    return { ok: false, reason: 'erro', fit: null, message: 'Resposta inesperada do servidor.' };
  }
  const fit = isRecord(raw.fit) ? (raw.fit as PackagingFit) : null;
  if (raw.success === true) {
    return { ok: true, id: typeof raw.id === 'string' ? raw.id : null, fit };
  }
  const erro = typeof raw.error === 'string' ? raw.error : 'Não foi possível vincular a caixa.';
  if (erro === 'Não cabe') {
    return { ok: false, reason: 'nao_cabe', fit, message: 'Essa caixa não comporta o produto.' };
  }
  return { ok: false, reason: 'erro', fit: null, message: erro };
}

export function useLinkPackaging() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      productId,
      packagingId,
      recommended = false,
    }: LinkPackagingInput): Promise<LinkPackagingResult> => {
      const { data, error } = await supabase.rpc('fn_add_packaging_compatibility', {
        p_product_id: productId,
        p_packaging_id: packagingId,
        p_source: 'manual',
        p_recommended: recommended,
      });
      if (error) {
        throw new Error(
          error.code === '42501' ? 'Sem permissão para vincular caixas.' : error.message,
        );
      }
      return parseLinkResult(data);
    },
    onSuccess: (resultado) => {
      if (!resultado.ok) return;
      void queryClient.invalidateQueries({ queryKey: PACKAGING_COVERAGE_KEY });
      void queryClient.invalidateQueries({ queryKey: ['packaging-gaps'] });
      void queryClient.invalidateQueries({ queryKey: ['product-packaging-summary'] });
    },
  });
}
