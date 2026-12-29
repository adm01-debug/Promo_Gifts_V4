import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { QuotaExceededError } from "./ai-usage.ts";

Deno.test("cota esgotada carrega 429 e diz quanto foi usado", () => {
  const error = new QuotaExceededError({ allowed: false, used: 50, limit: 50, remaining: 0 });
  assertEquals(error.status, 429);
  assertStringIncludes(error.message, "Cota mensal de IA esgotada (50 de 50 usos)");
});

Deno.test("falha ao conferir a cota não vira '0 de 0'", () => {
  const error = new QuotaExceededError({
    allowed: false,
    used: 0,
    limit: 0,
    remaining: 0,
    reason: "acquire_failed_security_lock",
  });
  assertEquals(error.status, 429);
  assertStringIncludes(error.message, "Não foi possível conferir a cota");
});
