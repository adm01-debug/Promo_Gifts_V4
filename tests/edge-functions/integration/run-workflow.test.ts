/**
 * Integration (contrato) — edge `run-workflow`.
 *
 * Roda o handler REAL com Supabase em memória. O que o operador depende:
 * supervisor sem permissão é barrado; workflow inativo/sem etapa não executa;
 * etapa que falha derruba a execução com 502 e a linha em `ai_workflow_runs`
 * termina como `failed` (não fica presa em `running`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (req: Request) => Promise<Response>;

const h = vi.hoisted(() => ({
  auth: { ok: true } as { ok: true; userId: string } | { ok: false; response: Response },
  workflow: null as null | { id: string; name: string; status: string; steps: unknown },
  workflowError: null as null | { message: string },
  updates: [] as Array<{ table: string; patch: Record<string, unknown> }>,
  aiResponse: null as null | Response,
  served: null as null | ((req: Request) => Promise<Response>),
}));

(globalThis as unknown as { Deno: Record<string, unknown> }).Deno = {
  ...(globalThis as unknown as { Deno?: Record<string, unknown> }).Deno,
  env: { get: () => undefined },
};

(globalThis as unknown as { Deno: Record<string, unknown> }).Deno.serve = (fn: Handler) => {
  h.served = fn;
  return {};
};

function dbStub() {
  return {
    from: (table: string) => {
      if (table === "ai_workflows") {
        const b: Record<string, unknown> = {};
        const self = () => b;
        b.select = self;
        b.eq = self;
        b.maybeSingle = async () => ({
          data: h.workflow,
          error: h.workflowError,
        });
        return b;
      }
      if (table === "ai_workflow_runs") {
        const b: Record<string, unknown> = {};
        const self = () => b;
        b.insert = self;
        b.update = (patch: Record<string, unknown>) => {
          h.updates.push({ table, patch });
          return b;
        };
        b.select = self;
        b.eq = self;
        b.single = async () => ({ data: { id: "run-1" }, error: null });
        b.then = (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null });
        return b;
      }
      return {};
    },
  };
}

vi.mock("../../../supabase/functions/_shared/authorize.ts", () => ({
  authorize: async () =>
    h.auth.ok ? { ok: true, user: { id: "super-1" }, supabaseAdmin: dbStub() } : h.auth,
}));
vi.mock("../../../supabase/functions/_shared/kill_switch.ts", () => ({
  assertSwitchEnabled: async () => null,
}));
vi.mock("../../../supabase/functions/_shared/rate-limiter.ts", async () => {
  const real = await import("../../../supabase/functions/_shared/rate-limiter.ts");
  return { ...real, applyRateLimit: async () => null };
});
vi.mock("../../../supabase/functions/_shared/credentials.ts", () => ({
  resolveCredential: async () => ({ value: "chave-ia", source: "env" }),
}));
vi.mock("../../../supabase/functions/_shared/ai-usage.ts", () => ({
  callAiWithTracking: async () => h.aiResponse!,
}));

await import("../../../supabase/functions/run-workflow/index.ts");

const URL_EDGE = "https://proj.supabase.co/functions/v1/run-workflow";
const WORKFLOW_ID = "11111111-1111-4111-8111-111111111111";

function chamar(body: unknown = { workflow_id: WORKFLOW_ID, input: "início" }) {
  return h.served!(
    new Request(URL_EDGE, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer token" },
      body: JSON.stringify(body),
    }),
  );
}

function respostaIA(texto: string, status = 200) {
  return new Response(JSON.stringify({ choices: [{ message: { content: texto } }] }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("edge run-workflow — contrato", () => {
  beforeEach(() => {
    h.auth = { ok: true, userId: "super-1" };
    h.workflowError = null;
    h.updates = [];
    h.aiResponse = respostaIA("texto gerado");
    h.workflow = {
      id: WORKFLOW_ID,
      name: "Fluxo de teste",
      status: "active",
      steps: [{ id: "s1", name: "Analisar", type: "agent", prompt: "Analise {{contexto}}" }],
    };
  });

  it("OPTIONS responde preflight sem autorização", async () => {
    const res = await h.served!(new Request(URL_EDGE, { method: "OPTIONS" }));
    expect(res.status).toBe(200);
    await res.text();
  });

  it("sem papel de supervisor devolve a resposta do authorize, sem executar", async () => {
    h.auth = { ok: false, response: new Response("forbidden", { status: 403 }) };
    const res = await chamar();
    expect(res.status).toBe(403);
    expect(h.updates).toHaveLength(0);
  });

  it("workflow_id fora do formato uuid é 400", async () => {
    const res = await chamar({ workflow_id: "nao-e-uuid" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Validação falhou");
  });

  it("workflow inexistente devolve 404", async () => {
    h.workflow = null;
    const res = await chamar();
    expect(res.status).toBe(404);
  });

  it("workflow inativo não executa (409)", async () => {
    h.workflow = { ...h.workflow!, status: "draft" };
    const res = await chamar();
    expect(res.status).toBe(409);
  });

  it("workflow sem etapas é recusado com 422", async () => {
    h.workflow = { ...h.workflow!, steps: [] };
    const res = await chamar();
    expect(res.status).toBe(422);
  });

  it("etapa de agente bem-sucedida encerra em succeeded com o texto da IA", async () => {
    const res = await chamar();
    expect(res.status).toBe(200);
    const corpo = await res.json();
    expect(corpo.status).toBe("succeeded");
    expect(corpo.output).toContain("texto gerado");
    expect(h.updates.at(-1)?.patch.status).toBe("succeeded");
  });

  it("falha do provedor de IA derruba a execução com 502 e registra failed", async () => {
    h.aiResponse = new Response("boom", { status: 500 });
    const res = await chamar();
    expect(res.status).toBe(502);
    const corpo = await res.json();
    expect(corpo.status).toBe("failed");
    expect(corpo.error).toContain("Analisar");
    expect(h.updates.at(-1)?.patch.status).toBe("failed");
    expect(h.updates.at(-1)?.patch.error_message).toContain("500");
  });
});
