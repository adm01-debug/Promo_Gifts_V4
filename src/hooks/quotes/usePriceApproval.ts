/** Por que este orçamento precisa de aprovação, além do desconto. Vazio quando finaliza direto. */
import { useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCommercialRules } from '@/hooks/quotes/useCommercialRules';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import {
  localPriceReasons,
  priceReasonLabel,
  type PriceApproval,
  type PriceApprovalRefusal,
} from '@/lib/quotes/priceApproval';

export function usePriceApproval(
  items: QuoteItem[],
  refusal: PriceApprovalRefusal | null,
): PriceApproval {
  const { isSupervisorOrAbove } = useAuth();
  const { rules } = useCommercialRules();
  const message = refusal?.items === items ? refusal.message : null;

  return useMemo(() => {
    if (message) return { reasons: [message], refused: true };
    const reasons = localPriceReasons(items, rules.freePriceMode, isSupervisorOrAbove);
    return { reasons: reasons.map(priceReasonLabel), refused: false };
  }, [items, message, rules.freePriceMode, isSupervisorOrAbove]);
}
