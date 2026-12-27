/**
 * Smoke das 20 funções críticas: cada uma sobe, responde ao preflight e recusa
 * uma chamada sem credencial sem cair (nada de 5xx nem de 2xx com dado).
 * Critério da lista: dinheiro, acesso, integração com outro sistema ou link público.
 */
import { assert } from "https://deno.land/std@0.224.0/assert/mod.ts";

type Handler = (req: Request) => Response | Promise<Response>;

const CRITICAL = [
  "check-login",
  "connection-tester",
  "crm-db-bridge",
  "expert-chat",
  "freight-quote",
  "generate-mockup",
  "get-visitor-info",
  "kit-ai-builder",
  "log-login-attempt",
  "magazine-public-view",
  "manage-users",
  "quote-sync-promo-champions",
  "quotes-lifecycle",
  "secrets-manager",
  "send-notification",
  "send-transactional-email",
  "semantic-search",
  "validate-access",
  "webhook-dispatcher",
  "webhook-inbound",
];

/** Abertas de propósito: recebem chamada sem login. */
const PUBLIC = new Set([
  "check-login",
  "get-visitor-info",
  "log-login-attempt",
  "magazine-public-view",
]);

Deno.env.set("SUPABASE_URL", "https://stub.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");

const SEM_SESSAO = {
  servico: () => ({}),
  autorizar: () => Promise.resolve(false),
  limitador: () => ({
    check: () => Promise.resolve({ allowed: true, remaining: 1, resetAt: Date.now() + 60_000 }),
  }),
};

async function load(name: string): Promise<Handler> {
  let captured: Handler | undefined;
  Object.defineProperty(Deno, "serve", {
    configurable: true,
    value: (first: unknown, second?: unknown) => {
      captured = (typeof first === "function" ? first : second) as Handler;
    },
  });
  const module = await import(`../${name}/index.ts`);
  // Algumas só sobem como programa principal e exportam o handler ou a fábrica dele.
  const factory = module.criarHandler as ((deps: unknown) => Handler) | undefined;
  const handler = captured ?? (module.handler as Handler | undefined) ?? factory?.(SEM_SESSAO);
  assert(handler, `${name} não registrou handler`);
  return handler;
}

for (const name of CRITICAL) {
  Deno.test({
    name: `smoke ${name}`,
    sanitizeOps: false,
    sanitizeResources: false,
    fn: async () => {
      const original = globalThis.fetch;
      globalThis.fetch = () => Promise.resolve(Response.json([], { status: 200 }));
      try {
        const handler = await load(name);
        const url = `https://stub.supabase.co/functions/v1/${name}`;

        const preflight = await handler(
          new Request(url, { method: "OPTIONS", headers: { Origin: "http://localhost:8080" } }),
        );
        assert(preflight.status < 300, `preflight ${preflight.status}`);
        await preflight.body?.cancel();

        const anonymous = await handler(
          new Request(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          }),
        );
        assert(anonymous.status < 500, `sem credencial respondeu ${anonymous.status}`);
        if (!PUBLIC.has(name)) {
          assert(anonymous.status >= 400, `sem credencial respondeu ${anonymous.status}`);
        }
        await anonymous.body?.cancel();
      } finally {
        globalThis.fetch = original;
      }
    },
  });
}
