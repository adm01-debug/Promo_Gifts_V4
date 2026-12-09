// supabase/functions/_shared/delivery-metrics.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { endpointHost, recordDeliveryMetric, redactUrls, type MetricsClient } from "./delivery-metrics.ts";

function fakeClient(result: { error: { message: string } | null } | Error) {
  const rows: Array<{ table: string; row: Record<string, unknown> }> = [];
  const client: MetricsClient = {
    from(table: string) {
      return {
        insert(row: Record<string, unknown>) {
          rows.push({ table, row });
          if (result instanceof Error) return Promise.reject(result);
          return Promise.resolve(result);
        },
      };
    },
  };
  return { client, rows };
}

Deno.test("grava uma linha em webhook_delivery_metrics com os campos normalizados", async () => {
  const { client, rows } = fakeClient({ error: null });
  await recordDeliveryMetric(client, {
    request_id: "req-12345678",
    direction: "outbound",
    source: "webhook-dispatcher",
    event_type: "order.created",
    endpoint: "api.exemplo.com",
    http_status: 502,
    duration_ms: 120.6,
    attempt: 2,
    success: false,
    error_class: "HttpError",
    error_message: "x".repeat(900),
  });
  assertEquals(rows.length, 1);
  assertEquals(rows[0].table, "webhook_delivery_metrics");
  assertEquals(rows[0].row.duration_ms, 121);
  assertEquals(rows[0].row.attempt, 2);
  assertEquals((rows[0].row.error_message as string).length, 500);
  assertEquals(rows[0].row.metadata, {});
});

Deno.test("engole erro devolvido pelo banco", async () => {
  const { client } = fakeClient({ error: { message: "rls" } });
  await recordDeliveryMetric(client, {
    request_id: "req-12345678", direction: "inbound", source: "x", success: true,
  });
});

Deno.test("engole exceção do cliente (nunca lança)", async () => {
  const { client } = fakeClient(new Error("rede caiu"));
  await recordDeliveryMetric(client, {
    request_id: "req-12345678", direction: "inbound", source: "x", success: true,
  });
});

Deno.test("endpointHost devolve só o host (sem path/query com token)", () => {
  assertEquals(endpointHost("https://hooks.exemplo.com/T000/B000/segredo?token=abc"), "hooks.exemplo.com");
  assertEquals(endpointHost("não é url"), "invalid-url");
});

Deno.test("redactUrls troca a URL do erro de fetch pelo host (sem token no path/query)", () => {
  assertEquals(
    redactUrls("error sending request for url (https://hooks.exemplo.com/T0/B0/segredo?token=abc): dns error"),
    "error sending request for url (hooks.exemplo.com): dns error",
  );
  assertEquals(redactUrls("HTTP 502"), "HTTP 502");
});

Deno.test("recordDeliveryMetric não grava URL com token em error_message", async () => {
  const { client, rows } = fakeClient({ error: null });
  await recordDeliveryMetric(client, {
    request_id: "req-12345678", direction: "outbound", source: "webhook-dispatcher", success: false,
    error_message: "error sending request for url (https://h.exemplo.com/p?token=abc)",
  });
  assertEquals(rows[0].row.error_message, "error sending request for url (h.exemplo.com)");
});
