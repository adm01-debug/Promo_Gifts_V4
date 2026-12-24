/**
 * GUARD (Magic Up, geracao paga): retry e cancelamento do `invokeEdge`.
 *
 * Dois contratos que, quebrados, voltam a cobrar imagem a mais:
 *  1. a geracao manda Idempotency-Key e AbortSignal pelo wrapper;
 *  2. cancelamento nao e repetido pelo `safeAuthCall` (sem retry apos abort).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), "utf8");

const generation = read("src/hooks/intelligence/useMagicUpGeneration.ts");
const safeAuthCall = read("src/lib/auth/safeAuthCall.ts");
const edge = read("supabase/functions/generate-ad-image/index.ts");

describe("Magic Up ? geracao paga idempotente e cancelavel", () => {
  it("a chamada de generate-ad-image leva Idempotency-Key e signal", () => {
    const start = generation.indexOf("invokeEdge<{");
    const call = generation.slice(start, start + 2_000);
    expect(call).toContain("'generate-ad-image'");
    expect(call).toContain("idempotencyKey: newIdempotencyKey()");
    expect(call).toContain("signal: controller.signal");
  });

  it("a chave e do inicio do fluxo: mesma key nas duas tentativas do wrapper", () => {
    // `idempotencyKey` e resolvida UMA vez por handleGenerate, fora do retry.
    const handleStart = generation.indexOf("const handleGenerate = useCallback(");
    const handleEnd = generation.indexOf("const handleRunQualityScore = useCallback(");
    const body = generation.slice(handleStart, handleEnd);
    expect(body.match(/newIdempotencyKey\(\)/g)).toHaveLength(1);
  });

  it("a trava de clique duplo e checada antes de chamar o provedor", () => {
    expect(generation).toContain("if (inFlightRef.current) {");
    expect(generation.indexOf("if (inFlightRef.current) {")).toBeLessThan(
      generation.indexOf("'generate-ad-image'"),
    );
  });

  it("cancelamento devolve resultado marcado e nao mostra erro de falha", () => {
    expect(generation).toContain("if (controller.signal.aborted) {");
    expect(generation).toContain("canceled: true");
    expect(generation).toContain("cancelGeneration,");
  });

  it("safeAuthCall nao repete a chamada depois de abort do chamador", () => {
    expect(safeAuthCall).toContain("if (signal?.aborted) break;");
  });

  it("a edge honra Idempotency-Key: replay do corpo e 409 enquanto roda", () => {
    expect(edge).toContain('req.headers.get("Idempotency-Key")');
    expect(edge).toContain('"generation_in_progress"');
    expect(edge).toContain('"Idempotency-Replayed": "true"');
    // Resultado guardado antes de responder e antes do retorno do provedor.
    expect(edge.indexOf("idemStore.complete(")).toBeGreaterThan(
      edge.indexOf("callAiWithTracking({"),
    );
    expect(edge.indexOf("idemStore.reserve(")).toBeLessThan(
      edge.indexOf("callAiWithTracking({"),
    );
  });
});