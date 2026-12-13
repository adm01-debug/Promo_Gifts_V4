/**
 * Store de idempotencia da geracao paga (generate-ad-image/idempotency.ts).
 *
 * Regras que o handler depende e que o teste comportamental da edge nao alcanca:
 * resultado expira, chave em andamento nao vaza para sempre e o teto de chaves
 * nao deixa a imagem base64 acumular na memoria do isolate.
 */
import { describe, expect, it } from "vitest";
import {
  createIdempotencyStore,
  IDEMPOTENCY_MAX_KEYS,
  IDEMPOTENCY_TTL_MS,
} from "../../supabase/functions/generate-ad-image/idempotency.ts";

describe("idempotencia do generate-ad-image ? store do isolate", () => {
  it("primeira reserva prossegue, segunda com o mesmo par (escopo, key) esta em andamento", () => {
    const store = createIdempotencyStore();
    const first = store.reserve("u1", "k");
    expect(first.kind).toBe("proceed");
    expect(store.reserve("u1", "k").kind).toBe("in_flight");
  });

  it("depois de concluir, a mesma key reproduz o corpo guardado", () => {
    const store = createIdempotencyStore();
    const first = store.reserve("u1", "k");
    if (first.kind !== "proceed") throw new Error("esperava proceed");
    store.complete(first.handle, 200, { imageUrl: "https://cdn/x.png" });

    const replay = store.reserve("u1", "k");
    expect(replay).toEqual({
      kind: "replay",
      status: 200,
      body: { imageUrl: "https://cdn/x.png" },
    });
  });

  it("escopos diferentes nao colidem (a mesma key de dois usuarios)", () => {
    const store = createIdempotencyStore();
    expect(store.reserve("u1", "k").kind).toBe("proceed");
    expect(store.reserve("u2", "k").kind).toBe("proceed");
  });

  it("release devolve a chave para uma nova tentativa; completo nao e liberado por release", () => {
    const store = createIdempotencyStore();
    const first = store.reserve("u1", "k");
    if (first.kind !== "proceed") throw new Error("esperava proceed");
    store.release(first.handle);
    expect(store.reserve("u1", "k").kind).toBe("proceed");

    const second = store.reserve("u1", "k2");
    if (second.kind !== "proceed") throw new Error("esperava proceed");
    store.complete(second.handle, 200, { ok: true });
    store.release(second.handle);
    expect(store.reserve("u1", "k2").kind).toBe("replay");
  });

  it("resultado expira depois do TTL e volta a gerar", () => {
    const store = createIdempotencyStore(1_000);
    const t0 = 1_000_000;
    const first = store.reserve("u1", "k", t0);
    if (first.kind !== "proceed") throw new Error("esperava proceed");
    store.complete(first.handle, 200, { ok: true }, t0);

    expect(store.reserve("u1", "k", t0 + 999).kind).toBe("replay");
    expect(store.reserve("u1", "k", t0 + 1_001).kind).toBe("proceed");
  });

  it("chave em andamento tambem expira (isolate nao trava o vendedor)", () => {
    const store = createIdempotencyStore(1_000);
    store.reserve("u1", "k", 0);
    expect(store.reserve("u1", "k", 2_000).kind).toBe("proceed");
  });

  it("respeita o teto de chaves, descartando a mais antiga", () => {
    const store = createIdempotencyStore(IDEMPOTENCY_TTL_MS, 2);
    store.reserve("u1", "a");
    store.reserve("u1", "b");
    store.reserve("u1", "c");
    expect(store.size()).toBe(2);
    // "a" foi descartada: pode ser reservada de novo.
    expect(store.reserve("u1", "a").kind).toBe("proceed");
  });

  it("teto padrao e finito (nao acumula imagem no isolate)", () => {
    expect(IDEMPOTENCY_MAX_KEYS).toBeGreaterThan(0);
    expect(IDEMPOTENCY_MAX_KEYS).toBeLessThanOrEqual(64);
  });
});