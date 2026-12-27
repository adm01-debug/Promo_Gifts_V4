import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    EXTERNAL_PROMOBRIND_URL: 'http://catalogo.stub',
    EXTERNAL_PROMOBRIND_SERVICE_ROLE_KEY: 'catalogo-stub',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') {
      return { id: 'u-1', aud: 'authenticated', role: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/user_roles') return [{ role: 'vendedor' }];
    if (url.pathname === '/rest/v1/categories_tree_visual') return [{ id: 'c-1', sort_path: 'a' }];
    if (url.pathname === '/rest/v1/categories') return [{ id: 'c-2', name: 'Canecas' }];
    return [];
  },
);

const pedir = (body: unknown, auth = true) =>
  handler(
    new Request('http://edge.local/categories-api', {
      method: 'POST',
      headers: auth ? { Authorization: 'Bearer jwt-stub' } : {},
      body: JSON.stringify(body),
    }),
  );
const chamadasAoCatalogo = () => calls.filter((c) => c.url.host === 'catalogo.stub').length;
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({
  ...opts,
  name: 'categories-api: sem JWT responde 401 e não consulta o catálogo',
  fn: async () => {
    const antes = chamadasAoCatalogo();
    const res = await pedir({ action: 'tree' }, false);
    await res.body?.cancel();
    assertEquals(res.status, 401);
    assertEquals(chamadasAoCatalogo(), antes);
  },
});

Deno.test({
  ...opts,
  name: 'categories-api: tree e all respondem 200 com os dados do catálogo',
  fn: async () => {
    const tree = await pedir({ action: 'tree' });
    assertEquals([tree.status, (await tree.json()).data], [200, [{ id: 'c-1', sort_path: 'a' }]]);
    const all = await pedir({ action: 'all' });
    assertEquals([all.status, (await all.json()).data], [200, [{ id: 'c-2', name: 'Canecas' }]]);
  },
});

Deno.test({
  ...opts,
  name: 'categories-api: ação desconhecida responde 400 sem consultar o catálogo',
  fn: async () => {
    const antes = chamadasAoCatalogo();
    const res = await pedir({ action: 'apagar_tudo' });
    assertEquals([res.status, (await res.json()).error], [400, 'Validation failed']);
    assertEquals(chamadasAoCatalogo(), antes);
  },
});
