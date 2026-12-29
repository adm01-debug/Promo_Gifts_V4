/**
 * Parâmetros comerciais do orçamento (`quote_commercial_rules`, linha única).
 * Todo usuário logado lê; só a gestão comercial grava (RLS). A regra vale no
 * banco: aqui é só o que a tela mostra.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { DEFAULT_QUOTE_VALIDITY_DAYS, setQuoteValidityDays } from '@/lib/quotes/validity';
import { RlsDeniedError } from '@/lib/security/sanitize-error';

export type MinOrderMode = 'avisar' | 'bloquear';

export interface CommercialRules {
  defaultDiscountPercent: number;
  minOrderValue: number;
  minOrderMode: MinOrderMode;
  /** Teto da validade da proposta, em dias corridos. */
  validityDays: number;
}

/** Valores iniciais decididos pelo dono; usados enquanto a leitura não chega. */
export const DEFAULT_COMMERCIAL_RULES: CommercialRules = {
  defaultDiscountPercent: 10,
  minOrderValue: 3500,
  minOrderMode: 'avisar',
  validityDays: DEFAULT_QUOTE_VALIDITY_DAYS,
};

export const COMMERCIAL_RULES_KEY = ['quote-commercial-rules'] as const;

/** A regra é da tabela `quote_commercial_rules`; o teto de validade veio depois dela. */
type RulesRow = {
  default_discount_percent: number;
  min_order_value: number;
  min_order_mode: string;
  validity_days?: number | null;
};

export function useCommercialRules() {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: COMMERCIAL_RULES_KEY,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<CommercialRules> => {
      // `*` e não a lista de colunas: assim a leitura não quebra se o teto ainda não subiu
      const { data, error } = await supabase
        .from('quote_commercial_rules')
        .select('*')
        .single();
      if (error) throw error;
      const row = data as unknown as RulesRow;
      const validityDays = Number(row.validity_days ?? DEFAULT_QUOTE_VALIDITY_DAYS);
      setQuoteValidityDays(validityDays);
      return {
        defaultDiscountPercent: Number(row.default_discount_percent),
        minOrderValue: Number(row.min_order_value),
        minOrderMode: row.min_order_mode === 'bloquear' ? 'bloquear' : 'avisar',
        validityDays,
      };
    },
  });

  const save = useMutation({
    mutationFn: async (next: CommercialRules) => {
      const patch: Record<string, unknown> = {
        default_discount_percent: next.defaultDiscountPercent,
        min_order_value: next.minOrderValue,
        min_order_mode: next.minOrderMode,
      };
      // o teto só vai quando a coluna existe no banco; antes disso ele vale pelo padrão
      if (query.data?.validityDays !== undefined) patch.validity_days = next.validityDays;
      const { data, error } = await supabase
        .from('quote_commercial_rules')
        .update(patch as never)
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
