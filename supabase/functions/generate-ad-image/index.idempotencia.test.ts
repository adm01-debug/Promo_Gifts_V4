/**
 * generate-ad-image ? idempotencia da geracao PAGA do Magic Up.
 *
 * Cenario real do defeito: `invokeEdge` repete a requisicao em falha de rede. Se o
 * provedor ja gerou a imagem e a resposta se perdeu, o retry cobrava OUTRA imagem
 * para o mesmo clique do vendedor. Correcao: a edge honra `Idempotency-Key` ? o
 * retry recebe o mesmo corpo (imagem ja gerada) e, enquanto a primeira requisicao
 * ainda roda, o segundo pedido recebe 409 `generation_in_progress` em vez de
 * disparar outro provedor.
 *
 * Roda pelo shim `tests/edge-functions/generate-ad-image.idempotencia.test.ts`: o stub de `Deno.serve` captura o handler e o
 * teste entrega requisicoes POST de verdade. A prova de que o provedor NAO foi
 * chamado duas vezes vem do mock de `callAiWithTracking`.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ callAiWithTracking: vi.fn(), userId: "user-1" }));

vi.mock("../_shared/auth.ts", () => ({
  authenticateRequest: async () => ({ userId: mocks.userId }),
  authErrorResponse: () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 }),
}));
vi.mock("../_shared/ai-usage.ts", () => ({
  callAiWithTracking: mocks.callAiWithTracking,
  QuotaExceededError: class QuotaExceededError extends Error {},
}));
vi.mock("../_shared/bot-protection.ts", () => ({
  runBotProtection: async () => ({ allowed: true, blockResponse: null }),
}));
vi.mock("../_shared/ai-credentials.ts", () => ({
  resolveAiApiKey: async () => ({ apiKey: "test-key" }),
}));

const PRODUCT_URL = "https://cdn.example.com/products/mug.png";
const GENERATED_URL = "https://cdn.example.com/out/ad.png";
type AdImageHandler = (req: Request) => Promise<Response>;
let handler: AdImageHandler;

beforeAll(async () => {
  (globalThis as unknown as { Deno: { serve: (h: AdImageHandler) => void } }).Deno = {
    serve: (h: AdImageHandler) => {
      handler = h;
    },
  };
  await import("./index.ts");
});

beforeEach(() => {
  mocks.userId = "user-1";
  mocks.callAiWithTracking.mockReset();
  mocks.callAiWithTracking.mockImplementation(async () =>
    new Response(
      JSON.stringify({
        choices: [{ message: { images: [{ image_url: { url: GENERATED_URL } }], content: "ok" } }],
      }),
      { status: 200 },
    )
  );
});

function postAdImage(body: Record<string, unknown>, idempotencyKey?: string): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return handler(
    new Request("https://example.supabase.co/functions/v1/generate-ad-image", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

function validBody(): Record<string, unknown> {
  return {
    productImageUrl: PRODUCT_URL,
    scenePrompt: "clean studio scene",
    logoBase64: "data:image/png;base64,iVBORw0KGgo=",
  };
}

describe("generate-ad-image ? idempotencia da geracao paga", () => {
  it("retry com a MESMA key devolve a imagem ja gerada sem chamar o provedor de novo", async () => {
    const key = "idem-retry-1";
    const first = await postAdImage(validBody(), key);
    const firstBody = await first.json();
    expect(first.status).toBe(200);
    expect(mocks.callAiWithTracking).toHaveBeenCalledTimes(1);
    expect(first.headers.get("Idempotency-Replayed")).toBeNull();

    const retry = await postAdImage(validBody(), key);
    const retryBody = await retry.json();

    expect(retry.status).toBe(200);
    expect(retry.headers.get("Idempotency-Replayed")).toBe("true");
    expect(retryBody).toEqual(firstBody);
    expect(mocks.callAiWithTracking).toHaveBeenCalledTimes(1);
  });

  it("key diferente e outra intencao: gera de novo", async () => {
    const a = await postAdImage(validBody(), "idem-distinta-a");
    const b = await postAdImage(validBody(), "idem-distinta-b");

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.headers.get("Idempotency-Replayed")).toBeNull();
    expect(mocks.callAiWithTracking).toHaveBeenCalledTimes(2);
  });

  it("pedido concorrente com a mesma key recebe 409 generation_in_progress", async () => {
    const key = "idem-concorrente-1";
    let releaseProvider: ((value: Response) => void) | null = null;
    mocks.callAiWithTracking.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          releaseProvider = resolve;
        })
    );

    const inFlight = postAdImage(validBody(), key);
    // Deixa a primeira requisicao reservar a chave e entrar no provedor.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const second = await postAdImage(validBody(), key);
    const secondBody = await second.json();
    expect(second.status).toBe(409);
    expect(secondBody.error).toBe("generation_in_progress");

    (releaseProvider as unknown as (value: Response) => void)(
      new Response(
        JSON.stringify({
          choices: [{ message: { images: [{ image_url: { url: GENERATED_URL } }], content: "ok" } }],
        }),
        { status: 200 },
      )
    );
    const first = await inFlight;
    expect(first.status).toBe(200);
    expect(mocks.callAiWithTracking).toHaveBeenCalledTimes(1);
  });

  it("falha do provedor libera a key: a proxima tentativa roda de verdade", async () => {
    const key = "idem-falha-1";
    mocks.callAiWithTracking.mockImplementationOnce(
      async () => new Response("upstream", { status: 500 })
    );

    const failed = await postAdImage(validBody(), key);
    expect(failed.status).toBe(500);

    const retry = await postAdImage(validBody(), key);
    expect(retry.status).toBe(200);
    expect(mocks.callAiWithTracking).toHaveBeenCalledTimes(2);
  });

  it("a key e por usuario: dois vendedores com a mesma key geram cada um a sua", async () => {
    const key = "idem-mesma-key-dois-usuarios";

    const fromUser1 = await postAdImage(validBody(), key);
    expect(fromUser1.status).toBe(200);

    mocks.userId = "user-2";
    const fromUser2 = await postAdImage(validBody(), key);
    expect(fromUser2.status).toBe(200);
    expect(fromUser2.headers.get("Idempotency-Replayed")).toBeNull();
    expect(mocks.callAiWithTracking).toHaveBeenCalledTimes(2);
  });

  it("sem Idempotency-Key o comportamento antigo permanece (dois pedidos, duas geracoes)", async () => {
    await postAdImage(validBody());
    await postAdImage(validBody());
    expect(mocks.callAiWithTracking).toHaveBeenCalledTimes(2);
  });
});