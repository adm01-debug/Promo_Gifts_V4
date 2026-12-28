import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { criarHandler } from '../quotes-lifecycle/index.ts';

const QUOTE = '00000000-0000-4000-d000-000000000001';
const SELLER = '00000000-0000-4000-a000-00000000000a';
const CORPO = { op: 'convert_quote_to_order', params: { p_quote_id: QUOTE, p_seller_id: SELLER } };

type Deps = Parameters<typeof criarHandler>[0];

function montar(opcoes: { autorizado?: boolean; liberado?: boolean; erro?: boolean } = {}) {
  const chamadas: unknown[][] = [];
  const handler = criarHandler({
    servico: () =>
      ({
        rpc: (...args: unknown[]) => {
          chamadas.push(args);
          return Promise.resolve(
            opcoes.erro
              ? { data: null, error: { code: 'P0001', message: 'not_allowed' } }
              : { data: 'pedido-1', error: null },
          );
        },
      }) as unknown as ReturnType<Deps['servico']>,
    autorizar: () => Promise.resolve(opcoes.autorizado ?? true),
    limitador: () =>
      ({
        check: () =>
          Promise.resolve({
            allowed: opcoes.liberado ?? true,
            remaining: 0,
            resetAt: Date.now() + 30_000,
          }),
      }) as unknown as ReturnType<Deps['limitador']>,
  });
  const chamar = (corpo: unknown, metodo = 'POST') =>
    handler(
      new Request('https://edge.invalid/quotes-lifecycle', {
        method: metodo,
        body: metodo === 'POST' ? JSON.stringify(corpo) : undefined,
      }),
    );
  return { chamadas, chamar };
}

Deno.test('conversão: sem autorização é 401 e a RPC de serviço não roda', async () => {
  const { chamar, chamadas } = montar({ autorizado: false });
  assertEquals((await chamar(CORPO)).status, 401);
  assertEquals(chamadas, []);
});

Deno.test('conversão: operação desconhecida, id torto ou GET não chegam ao banco', async () => {
  const { chamar, chamadas } = montar();
  assertEquals((await chamar({ ...CORPO, op: 'delete_quote' })).status, 400);
  assertEquals(
    (await chamar({ ...CORPO, params: { p_quote_id: '1', p_seller_id: SELLER } })).status,
    400,
  );
  assertEquals((await chamar(CORPO, 'GET')).status, 405);
  assertEquals(chamadas, []);
});

Deno.test('conversão: acima do limite é 429 antes de qualquer consulta', async () => {
  const { chamar, chamadas } = montar({ liberado: false });
  const res = await chamar(CORPO);
  assertEquals(res.status, 429);
  assertEquals(Number(res.headers.get('retry-after')) > 0, true);
  assertEquals(chamadas, []);
});

Deno.test('conversão: chama só a RPC prevista, com os parâmetros validados', async () => {
  const { chamar, chamadas } = montar();
  const res = await chamar({ ...CORPO, params: { ...CORPO.params, p_extra: 'x' } });
  assertEquals(await res.json(), { data: 'pedido-1', error: null });
  assertEquals(chamadas, [['convert_quote_to_order', CORPO.params]]);
});

Deno.test('conversão: recusa do banco volta no corpo, sem virar sucesso', async () => {
  const { chamar } = montar({ erro: true });
  const res = await chamar(CORPO);
  assertEquals(await res.json(), {
    data: null,
    error: { code: 'P0001', message: 'not_allowed' },
  });
});
