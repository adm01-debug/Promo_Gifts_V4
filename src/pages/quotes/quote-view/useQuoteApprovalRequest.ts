import { useEffect, useState } from 'react';
import { type DiscountApprovalRequest, useDiscountApproval } from '@/hooks/quotes';

/** Pedido de aprovação de desconto do orçamento, lido só enquanto ele está pendente. */
export function useQuoteApprovalRequest(
  id: string | undefined,
  status: string | undefined,
): DiscountApprovalRequest | null {
  const { getApprovalStatus } = useDiscountApproval();
  const [approvalRequest, setApprovalRequest] = useState<DiscountApprovalRequest | null>(null);

  useEffect(() => {
    if (id && status === 'pending_approval') {
      getApprovalStatus(id).then(setApprovalRequest);
    }
  }, [id, status, getApprovalStatus]);

  return approvalRequest;
}
