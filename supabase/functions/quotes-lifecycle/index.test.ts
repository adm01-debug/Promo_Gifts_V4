import { assertEquals } from 'jsr:@std/assert@1';
import { criarHandler } from './index.ts';

const VENDEDOR = '10000000-0000-4000-8000-000000000001';
const OUTRO = '10000000-0000-4000-8000-000000000002';
const QUOTE = '50000000-0000-4000-8000-000000000001';

function montar(resposta: { data: unknown; error: unknown } = { data: null, error: null }, logado = true) {
  const chamadas: { fn: string; args: Record<string, unknown> }[] = [];
  const handler = criarHandler({
    autenticar: () => {
      if (!logado) return Promise.reject({ status: 401, message: 'Token de autenticação ausente' });
      return Promise.resolve({
        userId: VENDEDOR,
        localServiceClient: {
          rpc: (fn: string, args: Record<string, unknown>) => {
            chamadas.push({ fn, args });
            return Promise.resolve(resposta);
          },
        } as never,
      });
    },
    limitador: () => ({ check: () => Promise.resolve({ allowed: true, remaining: 1, resetAt: 0 }) as never }),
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
    params: { p_quote_id: QUOTE, p_seller_id: OUTRO, p_organization_id: OUTRO },
  });
  assertEquals(r, { status: 200, body: { data: { id: 'o1' }, error: null } });
  assertEquals(chamadas, [
    { fn: 'quote_acao_do_vendedor', args: { _ator: VENDEDOR, _acao: 'converter_em_pedido', _quote_id: QUOTE } },
  ]);
});

Deno.test('link de aprovação sai em nome da pessoa logada', async () => {
  const { chamadas, chamar } = montar({ data: [{ token: 't' }], error: null });
  const r = await chamar({ op: 'create_quote_approval_link', params: { _quote_id: QUOTE } });
  assertEquals(r.body.data, [{ token: 't' }]);
  assertEquals(chamadas[0].args._acao, 'link_de_aprovacao');
  assertEquals(chamadas[0].args._ator, VENDEDOR);
});

Deno.test('sem login responde 401 e não toca no banco', async () => {
  const { chamadas, chamar } = montar(undefined, false);
  const r = await chamar({ op: 'create_quote_approval_link', params: { _quote_id: QUOTE } });
  assertEquals(r.status, 401);
  assertEquals(chamadas.length, 0);
});

Deno.test('resposta do cliente por clique é recusada sem tocar no banco', async () => {
  const { chamadas, chamar } = montar();
  for (const op of ['sign_quote_response', 'submit_quote_response']) {
    const r = await chamar({ op, params: { _token: 'abcdefgh', _response: 'approved' } });
    assertEquals(r.body.error.code, 'resposta_so_por_email');
  }
  assertEquals(chamadas.length, 0);
});

Deno.test('recusa do banco chega à tela com código e mensagem', async () => {
  const { chamar } = montar({ data: null, error: { code: '42501', message: 'not_allowed' } });
  const r = await chamar({ op: 'convert_quote_to_order', params: { p_quote_id: QUOTE } });
  assertEquals(r, { status: 200, body: { data: null, error: { code: '42501', message: 'not_allowed' } } });
});

Deno.test('corpo fora do contrato responde 400', async () => {
  const { chamadas, chamar } = montar();
  assertEquals((await chamar({ op: 'convert_quote_to_order', params: { p_quote_id: 'x' } })).status, 400);
  assertEquals((await chamar({ op: 'drop' })).status, 400);
  assertEquals(chamadas.length, 0);
});
