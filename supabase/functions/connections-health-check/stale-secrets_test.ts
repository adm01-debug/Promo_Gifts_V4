import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { staleSecretNames } from "./stale-secrets.ts";

const CUTOFF = "2026-09-01T00:00:00Z";

Deno.test("aponta credencial parada há mais que o prazo mesmo sem registro de rotação", () => {
  assertEquals(
    staleSecretNames([{ secret_name: "CRM_KEY", changed_at: "2026-01-10T00:00:00+00:00" }], CUTOFF),
    ["CRM_KEY"],
  );
});

Deno.test("troca recente anula o registro antigo de rotação", () => {
  assertEquals(
    staleSecretNames(
      [
        { secret_name: "CRM_KEY", changed_at: "2026-01-10T00:00:00Z" },
        { secret_name: "CRM_KEY", changed_at: "2026-12-01T00:00:00Z" },
        { secret_name: "SEM_DATA", changed_at: null },
      ],
      CUTOFF,
    ),
    [],
  );
});
