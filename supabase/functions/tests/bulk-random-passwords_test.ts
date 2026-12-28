import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { carregarHandler, json, pedido, PESSOAS, token } from './_handler-local.ts';

const { handler, mundo } = await carregarHandler('../bulk-random-passwords/index.ts', PESSOAS);

const trocas = () => mundo.chamadas.filter((c) => c.metodo === 'PUT');
function banco() {
  mundo.chamadas = [];
  mundo.responder = (c) =>
    c.caminho === '/auth/v1/admin/users' && c.metodo === 'GET'
      ? json({
          users: [{ id: PESSOAS.vendedor.id, email: 'v@teste.invalid' }, { id: 'sem-email' }],
        })
      : c.metodo === 'PUT'
        ? json({ id: PESSOAS.vendedor.id })
        : undefined;
}

Deno.test('senhas em massa: só dev com segundo fator', async () => {
  const casos = [
    ['sem login', undefined, 401],
    ['admin com MFA', token('admin', 'aal2'), 403],
    ['supervisor com MFA', token('supervisor', 'aal2'), 403],
    ['vendedor com MFA', token('vendedor', 'aal2'), 403],
    ['dev sem MFA', token('dev', 'aal1'), 403],
  ] as const;
  for (const [quem, bearer, status] of casos) {
    banco();
    assertEquals((await handler(pedido({ mode: 'apply' }, bearer))).status, status, quem);
    assertEquals(trocas().length, 0, quem);
  }
});

Deno.test('senhas em massa: sem mode=apply só conta, sem trocar nem listar e-mail', async () => {
  banco();
  const res = await handler(pedido({}, token('dev', 'aal2')));
  assertEquals(await res.json(), { mode: 'dry_run', count: 2 });
  assertEquals(trocas().length, 0);
});

Deno.test('senhas em massa: lista restrita não alcança conta sem e-mail', async () => {
  banco();
  const res = await handler(
    pedido({ mode: 'apply', onlyEmails: ['v@teste.invalid'] }, token('dev', 'aal2')),
  );
  assertEquals((await res.json()).count, 1);
  assertEquals(
    trocas().map((c) => c.caminho),
    [`/auth/v1/admin/users/${PESSOAS.vendedor.id}`],
  );
});
