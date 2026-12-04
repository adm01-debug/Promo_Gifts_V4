/**
 * P0 - connections-auto-test: retry e isolamento do lote.
 *
 * O cenario original ("roda 5 conexoes em paralelo sem timeout global") era
 * `it.skip`. Aqui `processBatch` (exportado pela edge real) roda contra um
 * `runConnectionTest` mockado por conexao, verificando: retry apenas em erro
 * transitorio, preservacao do resultado final e isolamento de excecao.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const runs: Array<{ id: string; attempts: number; skipPersistence: boolean }> = [];
const outcomes = new Map<string, Array<Record<string, unknown>>>();
let active = 0;
let peakConcurrency = 0;

vi.mock("../../supabase/functions/_shared/connection-test-runner.ts", async () => {
  const actual = await vi.importActual<
    typeof import("../../supabase/functions/_shared/connection-test-runner.ts")
  >("../../supabase/functions/_shared/connection-test-runner.ts");
  return {
    ...actual,
    runConnectionTest: vi.fn(async (args: Record<string, unknown>) => {
      const id = args.connection_id as string;
      runs.push({
        id,
        attempts: args.attempts as number,
        skipPersistence: args.skipPersistence === true,
      });
      active += 1;
      peakConcurrency = Math.max(peakConcurrency, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;

      const queue = outcomes.get(id) ?? [];
      const next = queue.length > 1 ? queue.shift()! : (queue[0] ?? { ok: true, latency_ms: 12 });
      return { tested_at: new Date().toISOString(), connection_id: id, ...next };
    }),
  };
});

const { processBatch } = await (async () => {
  (globalThis as unknown as { Deno: unknown }).Deno = {
    serve: () => ({}),
    env: { get: () => "contract-only" },
  };
  return import("../../supabase/functions/connections-auto-test/index.ts");
})();

const service = {} as never;
function conn(id: string) {
  return { id, type: "bitrix", name: id, env_key: null, config: null, created_by: "u" };
}

describe("P0 - connections-auto-test (processBatch real)", () => {
  beforeEach(() => {
    runs.length = 0;
    outcomes.clear();
    active = 0;
    peakConcurrency = 0;
    vi.clearAllMocks();
  });

  it("processa as 5 conexoes do lote em paralelo (sem fila serial)", async () => {
    const batch = ["c1", "c2", "c3", "c4", "c5"].map(conn);

    const results = await processBatch(service, batch);

    expect(results).toHaveLength(5);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(peakConcurrency).toBe(5);
  });

  it("uma conexao lenta nao impede as demais de concluir", async () => {
    outcomes.set("c3", [{ ok: false, error: "timeout", error_kind: "permanent" }]);

    const results = await processBatch(service, ["c1", "c2", "c3", "c4"].map(conn));

    expect(results.filter((r) => r.ok).map((r) => r.id).sort()).toEqual(["c1", "c2", "c4"]);
    expect(results.find((r) => r.id === "c3")?.ok).toBe(false);
  });

  it("erro transitorio (timeout) e reprovado, e o resultado final reflete a retentativa", async () => {
    vi.useFakeTimers();
    try {
      outcomes.set("c1", [
        { ok: false, error: "timeout", error_kind: "timeout" },
        { ok: true, status: 200, latency_ms: 40, error_kind: undefined },
        { ok: true, status: 200, latency_ms: 40, error_kind: undefined },
      ]);
      const promise = processBatch(service, [conn("c1")]);
      await vi.runAllTimersAsync();
      const [result] = await promise;

      expect(result).toMatchObject({ id: "c1", ok: true, attempts: 2 });
      // Duas sondas + uma persistencia final.
      expect(runs.map((r) => r.attempts)).toEqual([1, 2, 2]);
      expect(runs[2].skipPersistence).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("erro permanente (400) nao dispara retentativa", async () => {
    outcomes.set("c1", [{ ok: false, status: 400, error: "bad request", error_kind: "permanent" }]);

    const [result] = await processBatch(service, [conn("c1")]);

    expect(result.attempts).toBe(1);
    expect(runs.map((r) => r.attempts)).toEqual([1, 1]);
  });

  it("excecao em uma conexao nao derruba o lote", async () => {
    outcomes.set("c2", [{ ok: true }]);
    const boom = vi.fn(() => {
      throw new Error("dns lookup failed");
    });
    const spy = vi
      .spyOn(await import("../../supabase/functions/_shared/connection-test-runner.ts"), "runConnectionTest")
      .mockImplementation(async (args: Record<string, unknown>) =>
        args.connection_id === "c2"
          ? (boom() as never)
          : ({ ok: true, latency_ms: 5, tested_at: "", connection_id: args.connection_id } as never),
      );

    const results = await processBatch(service, [conn("c1"), conn("c2"), conn("c3")]);

    expect(results.find((r) => r.id === "c2")).toMatchObject({ ok: false, attempts: 1 });
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    spy.mockRestore();
  });
});
