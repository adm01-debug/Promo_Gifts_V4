import { assertEquals, assertMatch, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { antiReplayHeaders } from "./anti-replay.ts";

Deno.test("assina carimbo, id da entrega e corpo juntos", async () => {
  const a = await antiReplayHeaders("segredo", "entrega-1", '{"a":1}', 1_700_000_000_000);
  assertEquals(a["X-Webhook-Timestamp"], "1700000000");
  assertEquals(a["X-Webhook-Delivery-Id"], "entrega-1");
  assertMatch(a["X-Webhook-Signature-V2"] ?? "", /^sha256=[0-9a-f]{64}$/);

  const outroId = await antiReplayHeaders("segredo", "entrega-2", '{"a":1}', 1_700_000_000_000);
  const outraHora = await antiReplayHeaders("segredo", "entrega-1", '{"a":1}', 1_700_000_301_000);
  assertNotEquals(outroId["X-Webhook-Signature-V2"], a["X-Webhook-Signature-V2"]);
  assertNotEquals(outraHora["X-Webhook-Signature-V2"], a["X-Webhook-Signature-V2"]);
});

Deno.test("sem segredo envia carimbo e id, sem assinatura", async () => {
  const headers = await antiReplayHeaders(null, "entrega-1", "{}");
  assertEquals(Object.keys(headers).sort(), ["X-Webhook-Delivery-Id", "X-Webhook-Timestamp"]);
});
