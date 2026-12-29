import { assertEquals } from 'jsr:@std/assert@1';
import { criarHandler } from './index.ts';

const QUOTE = '50000000-0000-4000-8000-000000000001';
const VENDEDOR = '10000000-0000-4000-8000-000000000001';
const OUTRO = '10000000-0000-4000-8000-000000000002';

function montar(
  resposta: { data: unknown; error: unknown } = { data: null, error: null },
  logado = true,
) {
  const chamadas: { fn: string; args: Record<string, unknown> }[] = [];
  const handler = criarHandler({
    servico: () =>
      ({
        rpc: (fn: string, args: Record<string, unknown>) => {
          chamadas.push({ fn, args });
          return Promise.resolve(resposta);
        },
      }) as never,
    autorizar: () => Promise.resolve(logado),
    limitador: () => null,
  });
  const chamar = async (body: unknown) => {
    const r = await handler(
      new Request('http://x/quotes-lifecycle', { method: 'POST', body: JSON.stringify(body) }),
    );
    return { status: r.status, body: await r.json() };
  };
  return { chamadas, chamar };
}

Deno.test('a pessoa vem da sessão: vendedor e empresa do corpo são ignorados', async () => {
  const { chamadas, chamar } = montar({ data: { id: 'o1' }, error: null });
  const r = await chamar({
    op: 'convert_quote_to_order',
    params: { p_quote_id: QUOTE, p_seller_id: VENDEDOR, p_organization_id: OUTRO },
  });
  assertEquals(r, { status: 200, body: { data: { id: 'o1' }, error: null } });
  assertEquals(chamadas.length, 1);
  assertEquals(chamadas[0].fn, 'convert_quote_to_order');
});

Deno.test('sem login responde 401 e não toca no banco', async () => {
  const { chamadas, chamar } = montar(undefined, false);
  const r = await chamar({
    op: 'convert_quote_to_order',
    params: { p_quote_id: QUOTE, p_seller_id: VENDEDOR },
  });
  assertEquals(r.status, 401);
  assertEquals(chamadas.length, 0);
});

Deno.test('op do portal encerrado é recusada sem tocar no banco', async () => {
  // Decisao de 27/12/2026: o link publico de aprovacao saiu do Gifts.
  const { chamadas, chamar } = montar();
  for (const op of [
    'create_quote_approval_link',
    'sign_quote_response',
    'submit_quote_response',
  ]) {
    const r = await chamar({ op, params: { _quote_id: QUOTE, _token: 'abcdefgh' } });
    assertEquals(r.status, 400);
  }
  assertEquals(chamadas.length, 0);
});

Deno.test('recusa do banco chega à tela com código e mensagem', async () => {
  const { chamar } = montar({ data: null, error: { code: '42501', message: 'not_allowed' } });
  const r = await chamar({
    op: 'convert_quote_to_order',
    params: { p_quote_id: QUOTE, p_seller_id: VENDEDOR },
  });
  assertEquals(r, {
    status: 200,
    body: { data: null, error: { code: '42501', message: 'not_allowed' } },
  });
});

Deno.test('corpo fora do contrato responde 400', async () => {
  const { chamadas, chamar } = montar();
  assertEquals((await chamar({ op: 'convert_quote_to_order', params: { p_quote_id: 'x' } })).status, 400);
  assertEquals((await chamar({ op: 'drop' })).status, 400);
  assertEquals(chamadas.length, 0);
});