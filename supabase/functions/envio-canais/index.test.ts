import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { conferirAssinatura } from '../_shared/promo-tarefas/assinatura.ts';
import { criarHandler } from './index.ts';

const ZAPP = { url: 'https://zapp.invalid/vendedor-canais', chave: 'chave-do-gifts' };
const pedido = () => new Request('http://local/envio-canais', { method: 'POST' });

function handler(opts: Partial<Parameters<typeof criarHandler>[0]> = {}) {
  return criarHandler({
    autenticar: () => Promise.resolve('user-1'),
    colaborador: () => Promise.resolve('colab-9'),
    zapp: ZAPP,
    ...opts,
  });
}

Deno.test('pergunta ao Zapp assinado, só com o vendedor, e devolve os canais', async () => {
  let enviado: { corpo: string; headers: Headers } | null = null;
  const res = await handler({
    fetch: (_url, init) => {
      enviado = { corpo: String(init?.body), headers: new Headers(init?.headers) };
      return Promise.resolve(
        Response.json({
          canais: [
            { canal: 'whatsapp', pronto: true },
            { canal: 'email', pronto: false, falta: 'vendedor_sem_conta' },
            { canal: 'sms', pronto: false },
          ],
        }),
      );
    },
  })(pedido());

  assertEquals(await res.json(), {
    canais: [
      { canal: 'whatsapp', pronto: true },
      { canal: 'email', pronto: false, falta: 'vendedor_sem_conta' },
    ],
  });
  const { corpo, headers } = enviado!;
  assertEquals(JSON.parse(corpo), { dp_colaborador_id: 'colab-9' });
  const conferida = await conferirAssinatura({
    segredos: [ZAPP.chave],
    assinatura: headers.get('x-webhook-signature'),
    timestamp: headers.get('x-timestamp'),
    corpo,
  });
  assertEquals(conferida, { ok: true });
});

Deno.test('Zapp mudo, com erro ou fora do formato: a tela deixa enviar', async () => {
  const casos: Array<typeof fetch> = [
    (_url, init) =>
      new Promise((_, recusar) => {
        init?.signal?.addEventListener('abort', () => recusar(new Error('prazo')));
      }),
    () => Promise.resolve(new Response('x', { status: 502 })),
    () => Promise.resolve(Response.json({ outra: 'coisa' })),
  ];
  for (const f of casos) {
    const res = await handler({ fetch: f, prazoMs: 20 })(pedido());
    assertEquals(res.status, 200);
    assertEquals(await res.json(), { canais: null });
  }
});

Deno.test('sem ligação configurada ou sem cadastro de vendedor não chama ninguém', async () => {
  const nunca: typeof fetch = () => Promise.reject(new Error('não deveria chamar'));
  for (const opts of [{ zapp: null }, { colaborador: () => Promise.resolve(null) }]) {
    const res = await handler({ fetch: nunca, ...opts })(pedido());
    assertEquals(await res.json(), { canais: null });
  }
});

Deno.test('sem login é 401', async () => {
  const res = await handler({
    autenticar: () => Promise.reject({ status: 401, message: 'Token de autenticação ausente' }),
  })(pedido());
  assertEquals(res.status, 401);
  await res.body?.cancel();
});
