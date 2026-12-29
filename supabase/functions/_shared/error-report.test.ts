import { assert, assertEquals, assertFalse } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { maskExternalData, maskExternalText, maskLogText } from './log-safety.ts';
import { buildSentryEnvelope, reportServerError } from './error-report.ts';
import { safeErrorResponse } from './error-response.ts';
import { createStructuredLogger } from './structured-logger.ts';

const DSN = 'https://pub@erros.example.com/7';
const UID = '3f1c2b4a-9d8e-4f70-a1b2-c3d4e5f6a7b8';
const SEGREDOS = [
  'maria@cliente.com.br',
  '123.456.789-09',
  '12.345.678/0001-95',
  '12345678000195',
  '(11) 98888-7777',
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.c2lnbmF0dXJhMTIz',
  'sk-proj-abcdefghijklmnop1234',
  `sbp_${'0123456789abcdef'.repeat(2)}`,
];

Deno.test('máscara: e-mail, CPF, CNPJ, telefone, JWT, chaves e token em URL', () => {
  for (const segredo of SEGREDOS) {
    assertFalse(maskExternalText(`falhou para ${segredo} agora`).includes(segredo), segredo);
  }
  assertFalse(maskLogText('senha=hunter2222').includes('hunter2222'));
  assertEquals(
    maskExternalText('POST https://hooks.example.com/services/T0/B0/XYZsegredo?x=1 falhou'),
    'POST https://hooks.example.com falhou',
  );
});

Deno.test('máscara: corta só depois de mascarar', () => {
  const texto = `${'a '.repeat(115)}maria@cliente.com.br`;
  assertFalse(maskLogText(texto).includes('maria@'));
});

Deno.test('máscara de extras: chave com dado pessoal ou segredo sai inteira', () => {
  assertEquals(
    maskExternalData({ email: 'a@b.co', nome: 'Maria', api_key: 'x', n: 2, lista: ['a@b.co'] }),
    {
      email: '[redacted]',
      nome: '[redacted]',
      api_key: '[redacted]',
      n: 2,
      lista: ['[masked:email]'],
    },
  );
});

Deno.test('envelope: usuário só pelo id interno e nada pessoal no corpo', () => {
  const { url, body } = buildSentryEnvelope(DSN, {
    logger: 'fn',
    level: 'error',
    message: `erro de ${SEGREDOS[0]}`,
    extra: { detalhe: SEGREDOS.join(' | ') },
    userId: UID,
  });
  assertEquals(url, 'https://erros.example.com/api/7/envelope/');
  const event = JSON.parse(body.split('\n')[2] ?? '{}');
  assertEquals(event.user, { id: UID });
  for (const segredo of SEGREDOS) assertFalse(body.includes(segredo), segredo);
  const semId = buildSentryEnvelope(DSN, {
    logger: 'fn',
    level: 'error',
    message: 'm',
    userId: 'a@b.co',
  });
  assertFalse(semId.body.includes('a@b.co'));
});

async function comFetch(
  impl: () => Promise<Response>,
  dsn: string | null,
  corpo: (corpos: string[]) => void | Promise<void>,
): Promise<void> {
  const original = globalThis.fetch;
  const warn = console.warn;
  const erro = console.error;
  const log = console.log;
  const corpos: string[] = [];
  globalThis.fetch = ((_url: string, init?: RequestInit) => {
    corpos.push(String(init?.body));
    return impl();
  }) as typeof fetch;
  console.warn = console.error = console.log = () => {};
  if (dsn) Deno.env.set('SENTRY_DSN_SERVER', dsn);
  else Deno.env.delete('SENTRY_DSN_SERVER');
  try {
    await corpo(corpos);
    await new Promise((r) => setTimeout(r, 0));
  } finally {
    globalThis.fetch = original;
    console.warn = warn;
    console.error = erro;
    console.log = log;
    Deno.env.delete('SENTRY_DSN_SERVER');
  }
}

const ok = () => Promise.resolve(new Response('{}'));

Deno.test('sem SENTRY_DSN_SERVER nada é enviado', async () => {
  await comFetch(ok, null, (corpos) => {
    safeErrorResponse(new Error('boom'), { requestId: 'r-sem-dsn' });
    assertEquals(corpos.length, 0);
  });
});

Deno.test('5xx é enviado uma vez por request, 4xx não', async () => {
  await comFetch(ok, DSN, (corpos) => {
    const logger = createStructuredLogger({ fn: 'minha-fn', requestId: 'r-1' });
    logger.error('falhou', { err: new Error('boom maria@cliente.com.br') });
    logger.respond(new Response('x', { status: 502 }));
    safeErrorResponse(new Error('de novo'), { requestId: 'r-1' });
    createStructuredLogger({ fn: 'minha-fn', requestId: 'r-2' }).respond(
      new Response('x', { status: 404 }),
    );
    assertEquals(corpos.length, 1);
    assert(corpos[0]?.includes('minha-fn: HTTP 502 - Error: boom [masked:email]'));
  });
});

Deno.test('falha no envio não propaga nem segura a resposta', async () => {
  await comFetch(
    () => Promise.reject(new Error('rede')),
    DSN,
    () => {
      const res = safeErrorResponse(new Error('boom'), { requestId: 'r-rede' });
      assertEquals(res.status, 500);
    },
  );
  await comFetch(
    () => new Promise<Response>(() => {}),
    DSN,
    () => {
      reportServerError({ fn: 'f', status: 500, requestId: 'r-pendurado' });
    },
  );
});

Deno.test('tags e fingerprint do chamador chegam ao envio (rate-limiter manda o prefixo)', async () => {
  Deno.env.set('SENTRY_DSN_SERVER', 'https://chave@exemplo.invalid/42');
  const enviados: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = ((_i: RequestInfo | URL, init?: RequestInit) => {
    enviados.push(String(init?.body ?? ''));
    return Promise.resolve(new Response(null, { status: 200 }));
  }) as typeof fetch;
  try {
    reportServerError({
      fn: 'rate-limiter',
      status: 503,
      error: new Error('rpc fora'),
      tags: { limiter: 'ai' },
      fingerprint: ['rate-limiter', 'ai', 'check_edge_rate_limit'],
    });
    await new Promise((r) => setTimeout(r, 50));
  } finally {
    globalThis.fetch = original;
    Deno.env.delete('SENTRY_DSN_SERVER');
  }
  assertEquals(enviados.length >= 1, true, 'nada foi enviado');
  assert(enviados.some((b) => b.includes('"limiter":"ai"')), 'tag do chamador ausente');
  assert(
    enviados.some((b) => b.includes('check_edge_rate_limit')),
    'fingerprint do chamador ausente',
  );
});
