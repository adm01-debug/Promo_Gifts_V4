// Contrato do handler de `quotes-lifecycle`: a pessoa vem sempre da sessão e toda
// escrita passa por `quote_acao_do_vendedor` (RN-24: aprovação e pedido ficam no
// Promo Champions, então as operações de resposta do cliente recusam sem tocar no banco).
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { criarHandler } from '../quotes-lifecycle/index.ts';

const QUOTE = '00000000-0000-4000-d000-000000000001';
const CORPO = { op: 'convert_quote_to_order', params: { p_quote_id: QUOTE } };

type Deps = Parameters<typeof criarHandler>[0];

function montar(opcoes: { autorizado?: boolean; liberado?: boolean; erro?: boolean } = {}) {
  const chamadas: unknown[][] = [];
  const handler = criarHandler({
    autenticar: (req: Request) => {
      if (opcoes.autorizado === false) throw Object.assign(new Error('Unauthorized'), { status: 401 });
      return Promise.resolve({
        userId: '00000000-0000-4000-a000-00000000000a',
        localServiceClient: {
          rpc: (...args: unknown[]) => {
            chamadas.push(args);
            return Promise.resolve(
              opcoes.erro
                ? { data: null, error: { code: 'P0001', message: 'not_allowed' } }
                : { data: 'pedido-1', error: null },
            );
          },
        },
      }) as unknown as ReturnType<Deps['autenticar']> extends Promise<infer T> ? T : never;
    },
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

Deno.test('conversão: sem sessão é 401 e a RPC não roda', async () => {
  const { chamar, chamadas } = montar({ autorizado: false });
  assertEquals((await chamar(CORPO)).status, 401);
  assertEquals(chamadas, []);
});

Deno.test('conversão: operação desconhecida, id torto ou GET não chegam ao banco', async () => {
  const { chamar, chamadas } = montar();
  assertEquals((await chamar({ ...CORPO, op: 'delete_quote' })).status, 400);
  assertEquals((await chamar({ ...CORPO, params: { p_quote_id: '1' } })).status, 400);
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
  assertEquals(chamadas.length, 1);
  const [fn, args] = chamadas[0] as [string, Record<string, unknown>];
  assertEquals(fn, 'quote_acao_do_vendedor');
  assertEquals(args._acao, 'converter_em_pedido');
  assertEquals(args._quote_id, QUOTE);
  assertEquals(typeof args._ator, 'string');
});

Deno.test('conversão: recusa do banco volta no corpo, sem virar sucesso', async () => {
  const { chamar } = montar({ erro: true });
  assertEquals(await (await chamar(CORPO)).json(), {
    data: null,
    error: { code: 'P0001', message: 'not_allowed' },
  });
});

Deno.test('RN-24: resposta do cliente por clique é recusada sem tocar no banco', async () => {
  const { chamar, chamadas } = montar();
  const res = await chamar({ op: 'sign_quote_response' });
  assertEquals(res.status, 200);
  const corpo = await res.json() as { data: unknown; error: { code: string } };
  assertEquals(corpo.data, null);
  assertEquals(corpo.error.code, 'resposta_so_por_email');
  assertEquals(chamadas, []);
});
