import { assertEquals, assertFalse } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const DETALHE = 'relation "public.tabela_interna" does not exist';
const { handler } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    CRON_SECRET: 'cron-de-teste',
  },
  ({ url }) => {
    if (url.pathname === '/rest/v1/rpc/audit_ownership_orphans') {
      return new Response(JSON.stringify({ message: DETALHE }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.pathname === '/rest/v1/rpc/get_edge_function_secret') return null;
    return [];
  },
);

Deno.test({
  name: 'ownership-audit: falha do banco responde 500 sem a mensagem interna, que fica no log',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const logs: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => logs.push(args.join(' '));
    try {
      const res = await handler(
        new Request('http://edge.local/ownership-audit', {
          method: 'POST',
          headers: { 'x-cron-secret': 'cron-de-teste', 'Content-Type': 'application/json' },
          body: '{}',
        }),
      );
      const corpo = await res.text();
      assertEquals(res.status, 500);
      assertFalse(corpo.includes('tabela_interna'), corpo);
      assertEquals(JSON.parse(corpo).error, 'Falha interna na auditoria. Tente novamente.');
      assertEquals(
        logs.some((linha) => linha.includes('tabela_interna')),
        true,
      );
    } finally {
      console.error = original;
    }
  },
});
