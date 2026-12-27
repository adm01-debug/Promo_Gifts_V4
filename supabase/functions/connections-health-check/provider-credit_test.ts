import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { providerNoCreditSummary } from './provider-credit.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

Deno.test('sem recusa por saldo não há aviso', () => {
  assertEquals(providerNoCreditSummary([]), null);
});

Deno.test('diz quantas chamadas e onde', () => {
  assertStringIncludes(
    providerNoCreditSummary([
      { function_name: 'b' },
      { function_name: 'a' },
      { function_name: 'b' },
    ]) ?? '',
    '3 chamadas de IA recusadas por falta de saldo no provedor na última hora (a, b)',
  );
});

Deno.test({
  name: 'o monitor avisa o administrador quando o provedor responde 402',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const { handler, calls } = await loadHandler(
      new URL('./index.ts', import.meta.url).href,
      {
        SUPABASE_URL: 'http://supabase.stub',
        SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
        CRON_SECRET: 'cron-stub',
        LOG_CREDENTIAL_RESOLUTION: 'off',
      },
      ({ url }) => {
        if (url.pathname.startsWith('/rest/v1/rpc/')) return null;
        if (url.pathname === '/rest/v1/user_roles') return [{ user_id: 'admin-1' }];
        if (url.pathname === '/rest/v1/ai_usage_logs') {
          return url.searchParams.get('error_message') === 'ilike.%HTTP 402%'
            ? [{ function_name: 'word-magic' }]
            : [];
        }
        return [];
      },
    );
    const res = await handler(
      new Request('http://edge.local/connections-health-check', {
        method: 'POST',
        headers: { 'x-cron-secret': 'cron-stub' },
      }),
    );
    assertEquals((await res.json()).keys, ['ai_provider_no_credit']);
    const aviso = calls.find(
      (c) => c.method === 'POST' && c.url.pathname === '/rest/v1/workspace_notifications',
    );
    assertStringIncludes(aviso?.body ?? '', 'falta de saldo');
  },
});
