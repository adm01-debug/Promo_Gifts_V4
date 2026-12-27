import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { carregarHandler, json, pedido, PESSOAS, token } from './_handler-local.ts';

const { handler, mundo } = await carregarHandler('../anonymize-user/index.ts', PESSOAS);

const CONFIRMA = { confirm_phrase: 'EXCLUIR MINHA CONTA' };
const escritas = () =>
  mundo.chamadas.filter(
    (c) => c.metodo !== 'GET' && c.metodo !== 'HEAD' && !c.caminho.startsWith('/auth/v1/user'),
  );

/** PostgREST com `count: exact` devolve o total no cabeçalho content-range. */
const comContagem = (n: number) =>
  new Response('[]', {
    status: 200,
    headers: { 'content-type': 'application/json', 'content-range': `0-0/${n}` },
  });

function banco(falhaNoBan = false) {
  mundo.chamadas = [];
  mundo.responder = (c) => {
    if (c.caminho === '/rest/v1/profiles') return comContagem(1);
    if (c.caminho.startsWith('/auth/v1/admin/users/')) {
      return falhaNoBan ? json({ message: 'falhou' }, 500) : json({ id: PESSOAS.vendedor.id });
    }
    if (c.caminho === '/auth/v1/logout') return new Response(null, { status: 204 });
    return undefined;
  };
}

Deno.test('anonimização: sem login é 401 e nada é escrito', async () => {
  banco();
  assertEquals((await handler(pedido(CONFIRMA))).status, 401);
  assertEquals(escritas(), []);
});

Deno.test('anonimização: sem a frase exata é 400 e nada é escrito', async () => {
  banco();
  const res = await handler(pedido({ confirm_phrase: 'excluir' }, token('vendedor')));
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error, 'confirmation_required');
  assertEquals(escritas(), []);
});

Deno.test('anonimização: só a própria conta, mesmo pedindo a de outro', async () => {
  banco();
  const res = await handler(pedido({ ...CONFIRMA, user_id: PESSOAS.admin.id }, token('vendedor')));
  assertEquals(res.status, 200);
  const alvos = escritas();
  for (const c of alvos.filter((x) => x.caminho === '/rest/v1/profiles')) {
    assertEquals(c.busca.get('user_id'), `eq.${PESSOAS.vendedor.id}`);
  }
  assertEquals(
    alvos.filter((c) => c.caminho.startsWith('/auth/v1/admin/users/')).map((c) => c.caminho),
    [`/auth/v1/admin/users/${PESSOAS.vendedor.id}`],
  );
  assertEquals(
    JSON.stringify(alvos.map((c) => [c.caminho, c.corpo])).includes(PESSOAS.admin.id),
    false,
  );
});

Deno.test('anonimização: se o bloqueio do login falhar, o perfil volta a ficar ativo', async () => {
  banco(true);
  const res = await handler(pedido(CONFIRMA, token('vendedor')));
  assertEquals(res.status, 500);
  const ativacoes = escritas()
    .filter((c) => c.caminho === '/rest/v1/profiles')
    .map((c) => (c.corpo as { is_active?: boolean }).is_active)
    .filter((v) => v !== undefined);
  assertEquals(ativacoes, [false, true]);
});
