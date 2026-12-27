import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { getBreaker } from './circuit-breaker.ts';

Deno.test('breaker envia um evento ao abrir, não a cada falha', async () => {
  const original = globalThis.fetch;
  const sent: string[] = [];
  Deno.env.set('SENTRY_DSN_SERVER', 'https://chave@rastreador.invalid/1');
  globalThis.fetch = (_input, init) => {
    sent.push(String(init?.body));
    return Promise.resolve(new Response('ok'));
  };
  try {
    const breaker = getBreaker('teste-relato', { failureThreshold: 3 });
    breaker.recordFailure();
    breaker.recordFailure();
    assertEquals(sent.length, 0);
    breaker.recordFailure();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assertEquals(sent.length, 1);
    assertStringIncludes(sent[0] ?? '', 'circuit-breaker:teste-relato');
  } finally {
    globalThis.fetch = original;
    Deno.env.delete('SENTRY_DSN_SERVER');
  }
});
