/**
 * delivery-metrics — escritor da tabela `webhook_delivery_metrics`
 * (alimenta o painel "Saúde da Aplicação" e a busca por X-Request-Id).
 *
 * Contrato (COMMENT da tabela): sem secrets, tokens nem headers em `metadata`.
 * Nunca lança: métrica é observabilidade, não pode derrubar a entrega.
 */

export interface DeliveryMetric {
  request_id: string;
  direction: "inbound" | "outbound";
  source: string;
  event_type?: string | null;
  endpoint?: string | null;
  http_status?: number | null;
  duration_ms?: number | null;
  attempt?: number;
  success: boolean;
  error_class?: string | null;
  error_message?: string | null;
  payload_bytes?: number | null;
}

/** Subconjunto do cliente Supabase (service_role) usado aqui — facilita o teste. */
export interface MetricsClient {
  from(table: string): {
    insert(row: Record<string, unknown>): PromiseLike<{ error: { message: string } | null }>;
  };
}

const MAX_ERROR_MESSAGE = 500;

/** Só o host: URL de webhook pode carregar token no path ou na query. */
export function endpointHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "invalid-url";
  }
}

/** Mensagens de erro do fetch trazem a URL inteira (path/query podem ter token): fica só o host. */
export function redactUrls(text: string): string {
  return text.replace(/https?:\/\/[^\s)"'<>]+/gi, (u) => endpointHost(u));
}

export async function recordDeliveryMetric(
  client: MetricsClient,
  metric: DeliveryMetric,
): Promise<void> {
  try {
    const { error } = await client.from("webhook_delivery_metrics").insert({
      request_id: metric.request_id,
      direction: metric.direction,
      source: metric.source,
      event_type: metric.event_type ?? null,
      endpoint: metric.endpoint ?? null,
      http_status: metric.http_status ?? null,
      duration_ms: metric.duration_ms == null ? null : Math.max(0, Math.round(metric.duration_ms)),
      attempt: metric.attempt ?? 1,
      success: metric.success,
      error_class: metric.error_class ?? null,
      error_message: metric.error_message
        ? redactUrls(metric.error_message).slice(0, MAX_ERROR_MESSAGE)
        : null,
      payload_bytes: metric.payload_bytes ?? null,
      metadata: {},
    });
    if (error) console.warn("[delivery-metrics] insert falhou:", error.message);
  } catch (err) {
    console.warn("[delivery-metrics] erro ao gravar métrica:", err instanceof Error ? err.message : err);
  }
}
