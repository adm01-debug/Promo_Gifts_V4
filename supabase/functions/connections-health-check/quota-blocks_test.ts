import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { quotaBlockedSummary } from "./quota-blocks.ts";

Deno.test("sem bloqueio não há aviso", () => {
  assertEquals(quotaBlockedSummary([]), null);
});

Deno.test("conta pedidos e pessoas", () => {
  assertStringIncludes(
    quotaBlockedSummary([{ user_id: "a" }, { user_id: "a" }, { user_id: "b" }]) ?? "",
    "3 pedidos de IA barrados por cota na última hora (2 pessoas)",
  );
  assertStringIncludes(quotaBlockedSummary([{ user_id: "a" }]) ?? "", "1 pedido de IA barrado");
});
