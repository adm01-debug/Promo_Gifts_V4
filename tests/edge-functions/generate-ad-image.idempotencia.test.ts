import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import "../../supabase/functions/generate-ad-image/index.idempotencia.test.ts";

it("generate-ad-image honra Idempotency-Key antes do provedor (Magic Up pago)", () => {
  const src = readFileSync(
    path.resolve(process.cwd(), "supabase/functions/generate-ad-image/index.ts"),
    "utf8",
  );
  expect(src).toContain("req.headers.get(\"Idempotency-Key\")");
  expect(src.indexOf("idemStore.reserve(")).toBeLessThan(src.indexOf("await callAiWithTracking({"));
});