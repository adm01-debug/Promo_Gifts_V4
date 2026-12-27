import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { carregarHandler, json, pedido, PESSOAS, token } from './_handler-local.ts';

const { handler, mundo } = await carregarHandler('../force-global-logout/index.ts', PESSOAS);

const CONFIRMA = { confirm: 'FORCE_LOGOUT_ALL' };
const revogadas = () =>
  mundo.chamadas
    .filter((c) => c.caminho === '/rest/v1/rpc/admin_revoke_user_sessions')
    .map((c) => (c.corpo as { _user_id: string })._user_id);

function banco(erroDaRevogacao?: { code: string; message: string }) {
  mundo.chamadas = [];
  mundo.responder = (c) => {
    if (c.caminho === '/auth/v1/admin/users') {
      return json({ users: Object.values(PESSOAS).map((p) => ({ id: p.id })) });
    }
    if (c.caminho === '/rest/v1/rpc/admin_revoke_user_sessions' && erroDaRevogacao) {
      return json(erroDaRevogacao, 403);
    }
    return undefined;
  };
}

Deno.test('logout global: sem login é 401 e não revoga ninguém', async () => {
  banco();
  assertEquals((await handler(pedido(CONFIRMA))).status, 401);
  assertEquals(revogadas(), []);
});

Deno.test('logout global: admin, supervisor e vendedor levam 403', async () => {
  for (const quem of ['admin', 'supervisor', 'vendedor']) {
    banco();
    assertEquals((await handler(pedido(CONFIRMA, token(quem)))).status, 403, quem);
    assertEquals(revogadas(), [], quem);
  }
});

Deno.test('logout global: sem a confirmação literal nada acontece', async () => {
  banco();
  const res = await handler(pedido({ confirm: 'sim' }, token('dev')));
  assertEquals(res.status >= 400 && res.status < 500, true);
  assertEquals(revogadas(), []);
});

Deno.test('logout global: dev revoga todos menos a própria sessão, com o token dele', async () => {
  banco();
  const res = await handler(pedido(CONFIRMA, token('dev')));
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { success: true, signed_out: 3, errors: 0 });
  assertEquals(revogadas(), [PESSOAS.admin.id, PESSOAS.supervisor.id, PESSOAS.vendedor.id]);
});

Deno.test('logout global: banco exigindo segundo fator vira 403, não sucesso', async () => {
  banco({ code: '42501', message: 'aal2 required' });
  assertEquals((await handler(pedido(CONFIRMA, token('dev')))).status, 403);
});
