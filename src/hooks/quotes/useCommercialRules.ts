/**
 * Parâmetros comerciais do orçamento (`quote_commercial_rules`, linha única).
 * Todo usuário logado lê; só a gestão comercial grava (RLS). A regra vale no
 * banco: aqui é só o que a tela mostra.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { DEFAULT_QUOTE_VALIDITY_DAYS, setQuoteValidityDays } from '@/lib/quotes/validity';
import { PRICE_RULES_OFF, toFreePriceMode, type PriceRules } from '@/lib/quotes/priceApproval';
import { RlsDeniedError } from '@/lib/security/sanitize-error';

export type MinOrderMode = 'avisar' | 'bloquear';

export interface CommercialRules {
  defaultDiscountPercent: number;
  minOrderValue: number;
  minOrderMode: MinOrderMode;
  /** Teto da validade da proposta, em dias corridos. */
  validityDays: number;
  /** O que pede aprovação para finalizar, além do desconto. */
  price: PriceRules;
}

/** Valores iniciais decididos pelo dono; usados enquanto a leitura não chega. */
export const DEFAULT_COMMERCIAL_RULES: CommercialRules = {
  defaultDiscountPercent: 10,
  minOrderValue: 3500,
  minOrderMode: 'avisar',
  validityDays: DEFAULT_QUOTE_VALIDITY_DAYS,
  // sem a leitura a tela não antecipa nada: o servidor confere ao finalizar
  price: PRICE_RULES_OFF,
};

export const COMMERCIAL_RULES_KEY = ['quote-commercial-rules'] as const;

export function useCommercialRules() {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: COMMERCIAL_RULES_KEY,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<CommercialRules> => {
      const { data, error } = await supabase
        .from('quote_commercial_rules')
        .select(
          'default_discount_percent, min_order_value, min_order_mode, validity_days, manual_item_mode, catalog_name_mode, engraving_price_mode',
        )
        .single();
      if (error) throw error;
      setQuoteValidityDays(data.validity_days);
      return {
        defaultDiscountPercent: Number(data.default_discount_percent),
        minOrderValue: Number(data.min_order_value),
        minOrderMode: data.min_order_mode === 'bloquear' ? 'bloquear' : 'avisar',
        validityDays: data.validity_days,
        price: {
          manualItem: toFreePriceMode(data.manual_item_mode),
          catalogName: toFreePriceMode(data.catalog_name_mode),
          engravingPrice: toFreePriceMode(data.engraving_price_mode),
        },
      };
    },
  });

  const save = useMutation({
    mutationFn: async (next: CommercialRules) => {
      const { data, error } = await supabase
        .from('quote_commercial_rules')
        .update({
          default_discount_percent: next.defaultDiscountPercent,
          min_order_value: next.minOrderValue,
          min_order_mode: next.minOrderMode,
          validity_days: next.validityDays,
          manual_item_mode: next.price.manualItem,
          catalog_name_mode: next.price.catalogName,
          engraving_price_mode: next.price.engravingPrice,
        })
        .eq('singleton', true)
        .select('singleton');
      if (error) throw error;
      if (!data?.length) {
        throw new RlsDeniedError(
          'Só o Coordenador Comercial ou um administrador altera as regras.',
        );
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: COMMERCIAL_RULES_KEY });
      // o padrão geral muda o limite de quem o segue
      void qc.invalidateQueries({ queryKey: ['admin-seller-discount-limits'] });
      void qc.invalidateQueries({ queryKey: ['seller-discount-limits'] });
    },
  });

  return { rules: query.data ?? DEFAULT_COMMERCIAL_RULES, query, save };
}
