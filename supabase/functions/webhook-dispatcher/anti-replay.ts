import { assinar } from "../_shared/promo-tarefas/assinatura.ts";

/**
 * Cabeçalhos para o destino barrar reenvio de uma chamada capturada: carimbo,
 * identificador da entrega (igual em todas as tentativas) e HMAC-SHA256 sobre
 * `timestamp.id.corpo`. A assinatura antiga, só do corpo, continua sendo enviada.
 */
export async function antiReplayHeaders(
  secret: string | null | undefined,
  deliveryId: string,
  body: string,
  nowMs: number = Date.now(),
): Promise<Record<string, string>> {
  const timestamp = String(Math.floor(nowMs / 1000));
  const headers: Record<string, string> = {
    "X-Webhook-Timestamp": timestamp,
    "X-Webhook-Delivery-Id": deliveryId,
  };
  if (secret) {
    headers["X-Webhook-Signature-V2"] = await assinar(secret, `${timestamp}.${deliveryId}`, body);
  }
  return headers;
}
