/**
 * P0 #56 — guarda da alçada máxima de desconto.
 *
 * `max_discount_percent` apenas exige aprovação do gestor. Acima de
 * `approval_required_above` (alçada máxima) o desconto não tem como ser
 * autorizado por ninguém: nem a RPC `request_discount_approval_transactional`
 * nem a tela de admin aceitam. Por isso o orçamento é bloqueado no cliente.
 */
import { toast } from 'sonner';

interface DiscountApprovalGuardInput {
  status: 'draft' | 'pending_approval' | 'pending';
  isDiscountBeyondApproval: boolean;
  realDiscountPercent: number;
  myBlockingThreshold: number | null;
}

/** Retorna `true` quando o salvamento deve ser abortado. */
export function blockIfDiscountBeyondApproval({
  status,
  isDiscountBeyondApproval,
  realDiscountPercent,
  myBlockingThreshold,
}: DiscountApprovalGuardInput): boolean {
  if (status === 'draft' || !isDiscountBeyondApproval) return false;
  toast.error('Desconto acima da alçada máxima', {
    description: `O desconto real é de ${realDiscountPercent.toFixed(2)}%, mas a alçada máxima é ${(myBlockingThreshold ?? 0).toFixed(2)}%. Reduza o desconto para até esse valor.`,
    duration: 8000,
  });
  return true;
}

/** `true` quando o desconto real passa do teto informado (teto nulo = sem teto). */
export function exceedsThreshold(realPercent: number, threshold: number | null): boolean {
  if (threshold === null) return false;
  return realPercent > threshold;
}
