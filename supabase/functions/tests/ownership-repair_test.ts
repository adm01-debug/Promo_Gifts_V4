import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { carregarHandler, json, pedido, PESSOAS, token } from './_handler-local.ts';

const { handler, mundo } = await carregarHandler('../ownership-repair/index.ts', PESSOAS);

const RPC = '/rest/v1/rpc/repair_ownership_orphans';
const chamadasDaRpc = () => mundo.chamadas.filter((c) => c.caminho === RPC);
function banco(recusa?: string) {
  mundo.chamadas = [];
  mundo.responder = (c) =>
    c.caminho === RPC
      ? recusa
        ? json({ code: '42501', message: recusa }, 403)
        : json({ report_id: 'r1', totals: {} })
      : undefined;
}

Deno.test('reparo de órfãos: sem login é 401 e a RPC não é chamada', async () => {
  banco();
  assertEquals((await handler(pedido({}))).status, 401);
  assertEquals((await handler(pedido({}, 'token-invalido'))).status, 401);
  assertEquals(chamadasDaRpc().length, 0);
});

Deno.test('reparo de órfãos: sem dry_run explícito false é só simulação', async () => {
  for (const corpo of [{}, { dry_run: true }]) {
    banco();
    assertEquals((await handler(pedido(corpo, token('admin')))).status, 200);
    assertEquals((chamadasDaRpc()[0]?.corpo as { _dry_run: boolean })._dry_run, true);
  }
  banco();
  await handler(pedido({ dry_run: false }, token('admin')));
  assertEquals((chamadasDaRpc()[0]?.corpo as { _dry_run: boolean })._dry_run, false);
});

Deno.test(
  'reparo de órfãos: a RPC roda com o token do usuário, não com a chave de serviço',
  async () => {
    banco('forbidden');
    const sessao = token('vendedor');
    const res = await handler(pedido({ dry_run: false }, sessao));
    assertEquals(chamadasDaRpc()[0]?.autorizacao, `Bearer ${sessao}`);
    assertEquals(res.status, 400);
    // A causa do banco fica no registro; quem chamou recebe só a mensagem pública.
    assertEquals((await res.json()).error, 'Não foi possível executar o reparo.');
  },
);
