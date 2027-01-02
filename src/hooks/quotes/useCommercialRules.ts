/**
 * Parâmetros comerciais do orçamento (`quote_commercial_rules`, linha única).
 * Todo usuário logado lê; só a gestão comercial grava (RLS). A regra vale no
 * banco: aqui é só o que a tela mostra.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { RlsDeniedError } from '@/lib/security/sanitize-error';
import { DEFAULT_QUOTE_VALIDITY_DAYS } from '@/lib/quotes/validity';

export type MinOrderMode = 'avisar' | 'bloquear';

export interface CommercialRules {
  defaultDiscountPercent: number;
  minOrderValue: number;
  minOrderMode: MinOrderMode;
  /** Ausente enquanto o banco não tiver a coluna `validity_days` (20270106100000). */
  validityDays?: number;
}

/** Intervalo que a tela e o banco aceitam para o parâmetro de validade. */
export const MIN_VALIDITY_DAYS = 1;
export const MAX_VALIDITY_DAYS = 90;

/** Valores iniciais decididos pelo dono; usados enquanto a leitura não chega. */
export const DEFAULT_COMMERCIAL_RULES: CommercialRules = {
  defaultDiscountPercent: 10,
  minOrderValue: 3500,
  minOrderMode: 'avisar',
};

export const COMMERCIAL_RULES_KEY = ['quote-commercial-rules'] as const;

async function fetchCommercialRules(): Promise<CommercialRules> {
  // `*`: pedir `validity_days` pelo nome derrubaria a leitura antes de a coluna existir
  const { data, error } = await supabase.from('quote_commercial_rules').select('*').single();
  if (error) throw error;
  return {
    defaultDiscountPercent: Number(data.default_discount_percent),
    minOrderValue: Number(data.min_order_value),
    minOrderMode: data.min_order_mode === 'bloquear' ? 'bloquear' : 'avisar',
    ...(data.validity_days ? { validityDays: Number(data.validity_days) } : {}),
  };
}

const rulesQuery = {
  queryKey: COMMERCIAL_RULES_KEY,
  staleTime: 5 * 60_000,
  queryFn: fetchCommercialRules,
};

/** Validade vigente em dias; 7 se a leitura falhar. */
export async function fetchQuoteValidityDays(): Promise<number> {
  try {
    return (await fetchCommercialRules()).validityDays ?? DEFAULT_QUOTE_VALIDITY_DAYS;
  } catch {
    return DEFAULT_QUOTE_VALIDITY_DAYS;
  }
}

/**
 * O mesmo, para componentes. Lê a cada montagem e não usa react-query: a visualização do
 * orçamento, o construtor e a prévia do kit também montam sem o provedor dele.
 */
export function useQuoteValidityDays(): number {
  const [days, setDays] = useState(DEFAULT_QUOTE_VALIDITY_DAYS);
  useEffect(() => {
    let montado = true;
    void fetchQuoteValidityDays().then((lido) => {
      if (montado) setDays(lido);
    });
    return () => {
      montado = false;
    };
  }, []);
  return days;
}

export function useCommercialRules() {
  const qc = useQueryClient();

  const query = useQuery(rulesQuery);

  const save = useMutation({
    mutationFn: async (next: CommercialRules) => {
      const { data, error } = await supabase
        .from('quote_commercial_rules')
        .update({
          default_discount_percent: next.defaultDiscountPercent,
          min_order_value: next.minOrderValue,
          min_order_mode: next.minOrderMode,
          // só vai quando mudou: sem a coluna (ou sem a permissão dela) o resto ainda grava
          ...(next.validityDays !== undefined && next.validityDays !== query.data?.validityDays
            ? { validity_days: next.validityDays }
            : {}),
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
