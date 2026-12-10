/**
 * useCustomizationPrice — Hook para calcular preço de gravação
 *
 * Chama fn_get_customization_price via external-db-bridge.
 * Formato de resposta v6 (flat, conforme briefing 12/02/2026).
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { invokeExternalRpc } from '@/lib/external-rpc';
import { validateRpcPayload } from '@/lib/personalization/rpc-validator';
import { PRICE_CONTRACT } from '@/lib/personalization/rpc-contracts';
import type { CustomizationPriceResponseV6 } from '@/types/customization';

export interface CalculatePriceParamsV6 {
  areaId: string; // technique_id from fn_get_product_customization_options
  quantidade: number;
  numCores?: number;
  larguraCm?: number | null;
  alturaCm?: number | null;
}

/** Erro de técnica com faixa por dimensão chamada sem largura/altura (Passo 4 da RPC). */
export function isDimensionRequiredError(message: string | null | undefined): boolean {
  return !!message && /dimens(õ|o)es obrigat/i.test(message);
}

export interface CalculatePriceDetailedResult {
  result: CustomizationPriceResponseV6 | null;
  error: string | null;
  /** true = a RPC respondeu success:false (regra de negócio); ausente = falha técnica/rede. */
  rejected?: boolean;
}

export function useCustomizationPriceCalculator() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculatePriceDetailed = useCallback(
    async (params: CalculatePriceParamsV6): Promise<CalculatePriceDetailedResult> => {
      setLoading(true);
      setError(null);

      try {
        const rpcParams: Record<string, unknown> = {
          p_area_id: params.areaId,
          p_quantidade: params.quantidade,
          p_num_cores: params.numCores ?? 1,
        };

        if (typeof params.larguraCm === 'number' && params.larguraCm > 0) {
          rpcParams.p_largura_cm = params.larguraCm;
        }
        if (typeof params.alturaCm === 'number' && params.alturaCm > 0) {
          rpcParams.p_altura_cm = params.alturaCm;
        }

        const result = await invokeExternalRpc<CustomizationPriceResponseV6>(
          'fn_get_customization_price',
          rpcParams,
        );

        setLoading(false);
        if (!result?.success) {
          const message = result?.error || 'Erro no cálculo de preço';
          setError(message);
          return { result: null, error: message, rejected: true };
        }
        validateRpcPayload(PRICE_CONTRACT, result as unknown as Record<string, unknown>);
        return { result, error: null };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao calcular preço';
        setError(message);
        setLoading(false);
        return { result: null, error: message };
      }
    },
    [],
  );

  const calculatePrice = useCallback(
    async (params: CalculatePriceParamsV6): Promise<CustomizationPriceResponseV6 | null> =>
      (await calculatePriceDetailed(params)).result,
    [calculatePriceDetailed],
  );

  return { calculatePrice, calculatePriceDetailed, loading, error };
}

/**
 * Hook reativo que recalcula o preço automaticamente com debounce.
 */
export function useCustomizationPriceReactive(
  techniqueId: string | null,
  quantidade: number,
  numCores = 1,
  larguraCm?: number | null,
  alturaCm?: number | null,
  usaDimensao = false,
) {
  const requestKey = JSON.stringify({
    alturaCm,
    larguraCm,
    numCores,
    quantidade,
    techniqueId,
    usaDimensao,
  });
  const [priceState, setPriceState] = useState<{
    key: string;
    value: CustomizationPriceResponseV6;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A RPC respondeu `a_confirmar` (tabela de preço desligada → sem preço). */
  const [aConfirmar, setAConfirmar] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    if (!techniqueId || quantidade <= 0) {
      setPriceState(null);
      setLoading(false);
      setError(null);
      setAConfirmar(false);
      return;
    }

    // If dimensions are required but not provided, don't calculate
    if (usaDimensao && (!larguraCm || larguraCm <= 0 || !alturaCm || alturaCm <= 0)) {
      setPriceState(null);
      setLoading(false);
      setError(null);
      setAConfirmar(false);
      return;
    }

    // Supersede guard: when inputs change while the debounced RPC is in flight,
    // the cleanup flips `cancelled` so an out-of-order response cannot overwrite
    // the price computed for the newer inputs.
    let cancelled = false;
    setPriceState(null);
    setAConfirmar(false);

    timerRef.current = setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        const rpcParams: Record<string, unknown> = {
          p_area_id: techniqueId,
          p_quantidade: quantidade,
          p_num_cores: numCores,
        };

        if (usaDimensao && larguraCm && alturaCm) {
          rpcParams.p_largura_cm = larguraCm;
          rpcParams.p_altura_cm = alturaCm;
        }

        const result = await invokeExternalRpc<CustomizationPriceResponseV6>(
          'fn_get_customization_price',
          rpcParams,
        );

        if (cancelled) return;
        if (result?.success) {
          validateRpcPayload(PRICE_CONTRACT, result as unknown as Record<string, unknown>);
          setPriceState({ key: requestKey, value: result });
        } else {
          setError(result?.error || 'Erro no cálculo');
          setAConfirmar(result?.a_confirmar === true);
          setPriceState(null);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Erro ao calcular preço');
        setPriceState(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 500); // debounce 500ms

    return () => {
      cancelled = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = undefined;
      }
    };
  }, [techniqueId, quantidade, numCores, larguraCm, alturaCm, usaDimensao, requestKey]);

  return {
    price: priceState?.key === requestKey ? priceState.value : null,
    loading,
    error,
    aConfirmar,
  };
}
