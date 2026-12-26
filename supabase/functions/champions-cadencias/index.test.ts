import { assertEquals } from 'jsr:@std/assert@1';
import { handler, normalizeCadencias } from './index.ts';

Deno.test('normalizeCadencias: guarda só o que a tela usa e descarta linha quebrada', () => {
  assertEquals(
    normalizeCadencias({
      cadencias: [
        { cadence_id: 'c1', nome: 'Rápida', descricao: null, passos: [{}, {}], horario: {} },
        { nome: 'sem id' },
        null,
      ],
    }),
    [{ id: 'c1', nome: 'Rápida', descricao: null, passos: 2 }],
  );
});

Deno.test('normalizeCadencias: resposta fora do contrato não vira lista vazia', () => {
  assertEquals(normalizeCadencias({ error: 'x' }), null);
  assertEquals(normalizeCadencias(null), null);
});

Deno.test('sem login responde 401 e não chama o Champions', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => {
    calls++;
    return Promise.resolve(new Response('{}'));
  };
  try {
    const resp = await handler(new Request('http://x', { method: 'POST' }));
    await resp.text();
    assertEquals(resp.status, 401);
    assertEquals(calls, 0);
  } finally {
    globalThis.fetch = original;
  }
});
