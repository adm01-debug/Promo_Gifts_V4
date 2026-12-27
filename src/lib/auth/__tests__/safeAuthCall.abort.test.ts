/**
 * Cancelamento do vendedor durante uma chamada de auth/edge.
 *
 * O defeito: `withTimeout` aborta a chamada em curso e o erro classificado como
 * `timeout` e RETENTAVEL, entao o wrapper refazia a requisicao. Em geracao paga
 * isso significava gerar (e cobrar) uma segunda imagem depois do cancelamento.
 * Agora abort do chamador encerra na primeira tentativa.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { safeAuthCall, __resetBreakers } from "@/lib/auth/safeAuthCall";

vi.mock("@/lib/telemetry/structuredLogger", async () => {
  const mod = await import("@/test/mockStructuredLogger");
  return mod.structuredLoggerMockFactory();
});

describe("safeAuthCall ? abort do chamador", () => {
  beforeEach(() => {
    __resetBreakers();
  });

  it("abortar no meio nao repete a chamada (attempts = 1)", async () => {
    const controller = new AbortController();
    const call = vi.fn(() => new Promise<never>(() => { /* nunca resolve */ }));

    const pending = safeAuthCall(call, {
      op: "generateAdImage",
      timeoutMs: 5_000,
      maxRetries: 3,
      signal: controller.signal,
    });

    await new Promise<void>((resolve) => { setTimeout(resolve, 10); });
    controller.abort();
    const result = await pending;

    // So uma chamada: sem retry depois do abort (antes eram 3 tentativas).
    expect(call).toHaveBeenCalledTimes(1);
    expect(result.kind).toBe("err");
  });

  it("signal ja abortado nao chega a chamar", async () => {
    const controller = new AbortController();
    controller.abort();
    const call = vi.fn(() => Promise.resolve({ data: null, error: null }));

    const result = await safeAuthCall(call, {
      op: "generateAdImage",
      maxRetries: 3,
      signal: controller.signal,
    });

    expect(call).not.toHaveBeenCalled();
    expect(result.kind).toBe("err");
  });

  it("cancelar varias vezes nao abre o disjuntor", async () => {
    for (let i = 0; i < 6; i++) {
      const controller = new AbortController();
      const pending = safeAuthCall(() => new Promise<never>(() => {}), {
        op: "generateMockup",
        maxRetries: 1,
        signal: controller.signal,
      });
      controller.abort();
      await pending;
    }
    const call = vi.fn(() => Promise.resolve({ data: "ok", error: null }));

    const result = await safeAuthCall(call, { op: "generateMockup" });

    expect(call).toHaveBeenCalledTimes(1);
    expect(result.kind).toBe("ok");
  });
});
