import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { cabecalhosAssinados } from '../_shared/promo-tarefas/assinatura.ts';
import { criarHandler, type EnvioGravado, MAX_BYTES, PRAZO_MS } from './index.ts';

const CHAVE = 'chave-do-zapp';
const AGORA = Date.parse('2027-01-11T13:00:00Z');
const ENVIO = '7d1c0a52-3b1e-4a57-9d55-2f4f0b7c9a10';
const PDF = new TextEncoder().encode('%PDF-1.4 revista');
const REF = `gifts:envio-cliente/vendedor/${ENVIO}/abc-revista.pdf`;

async function sha(dados: Uint8Array<ArrayBuffer>): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', dados);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function envio(extra: Record<string, unknown> = {}, criado = AGORA): Promise<EnvioGravado> {
  return {
    criado_em: new Date(criado).toISOString(),
    arquivos: [
      {
        ref: REF,
        mime: 'application/pdf',
        bytes: PDF.byteLength,
        sha256: await sha(PDF),
        ...extra,
      },
    ],
  };
}

async function pedir(
  opts: {
    gravado?: EnvioGravado | null;
    ref?: string;
    chave?: string;
    segredos?: string[];
    arquivo?: Uint8Array<ArrayBuffer> | null;
  } = {},
) {
  const gravado = opts.gravado === undefined ? await envio() : opts.gravado;
  const baixados: string[] = [];
  const handler = criarHandler({
    segredos: opts.segredos ?? [CHAVE],
    agoraMs: () => AGORA,
    lerEnvio: () => Promise.resolve(gravado),
    baixar: (caminho) => {
      baixados.push(caminho);
      return Promise.resolve(opts.arquivo === undefined ? PDF : opts.arquivo);
    },
  });
  const corpo = JSON.stringify({ gifts_envio_id: ENVIO, ref: opts.ref ?? REF });
  const res = await handler(
    new Request('http://local/material-arquivo', {
      method: 'POST',
      headers: await cabecalhosAssinados(opts.chave ?? CHAVE, corpo, AGORA),
      body: corpo,
    }),
  );
  return { res, baixados };
}

Deno.test('devolve o arquivo, sem endereço nenhum', async () => {
  const { res, baixados } = await pedir();
  assertEquals(res.status, 200);
  assertEquals(res.headers.get('content-type'), 'application/pdf');
  assertEquals(res.headers.get('location'), null);
  assertEquals(new Uint8Array(await res.arrayBuffer()), PDF);
  assertEquals(baixados, [`vendedor/${ENVIO}/abc-revista.pdf`]);
});

Deno.test('assinatura de outra chave é recusada antes de ler qualquer coisa', async () => {
  const { res, baixados } = await pedir({ chave: 'outra-chave' });
  assertEquals(res.status, 401);
  assertEquals(await res.json(), { erro: 'assinatura_invalida' });
  assertEquals(baixados, []);
});

Deno.test('sem segredo configurado recusa tudo', async () => {
  const { res } = await pedir({ segredos: [] });
  assertEquals(res.status, 500);
  await res.body?.cancel();
});

Deno.test('sem cabeçalho de assinatura é 401', async () => {
  const handler = criarHandler({
    segredos: [CHAVE],
    lerEnvio: () => Promise.resolve(null),
    baixar: () => Promise.resolve(null),
  });
  const res = await handler(new Request('http://local/x', { method: 'POST', body: '{}' }));
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

Deno.test('referência de outro envio e envio inexistente respondem igual', async () => {
  for (const opts of [{ ref: `gifts:envio-cliente/outro/x.pdf` }, { gravado: null }]) {
    const { res, baixados } = await pedir(opts);
    assertEquals(res.status, 404);
    assertEquals(await res.json(), { erro: 'nao_encontrado' });
    assertEquals(baixados, []);
  }
});

Deno.test('depois de 7 dias não entrega', async () => {
  const { res, baixados } = await pedir({ gravado: await envio({}, AGORA - PRAZO_MS - 1000) });
  assertEquals(res.status, 410);
  assertEquals(baixados, []);
  await res.body?.cancel();
});

Deno.test('tamanho acima do limite é recusado, declarado ou real', async () => {
  const declarado = await pedir({ gravado: await envio({ bytes: MAX_BYTES + 1 }) });
  assertEquals(declarado.res.status, 413);
  assertEquals(declarado.baixados, []);
  await declarado.res.body?.cancel();

  const real = await pedir({ arquivo: new Uint8Array(MAX_BYTES + 1) });
  assertEquals(real.res.status, 413);
  await real.res.body?.cancel();
});

Deno.test('conteúdo que não é o anunciado não sai', async () => {
  const trocado = new TextEncoder().encode('<html>nao e pdf!');
  const { res } = await pedir({ arquivo: trocado });
  assertEquals(res.status, 409);
  await res.body?.cancel();
});
