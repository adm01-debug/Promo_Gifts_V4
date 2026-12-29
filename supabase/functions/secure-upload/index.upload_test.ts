import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);
const USER = '11111111-1111-4111-8111-111111111111';

let bucketRecusa: string | null = null;

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') return { id: USER, aud: 'authenticated' };
    if (url.pathname.startsWith('/storage/v1/object/')) {
      if (bucketRecusa && url.pathname.endsWith('.pdf')) {
        return new Response(
          JSON.stringify({ statusCode: '415', error: 'invalid_mime_type', message: bucketRecusa }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return { Key: url.pathname.replace('/storage/v1/object/', ''), Id: 'obj' };
    }
    return [];
  },
);

async function enviar(bytes: Uint8Array<ArrayBuffer>, type: string, name?: string) {
  calls.length = 0;
  const body = new FormData();
  const fileName = name ?? `arte.${type.split('/')[1]?.split('+')[0]}`;
  body.append('file', new File([bytes], fileName, { type }));
  body.append('folder', 'artwork');
  const res = await handler(
    new Request('http://edge.local/secure-upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer h.e.s' },
      body,
    }),
  );
  // Nada sai do sistema: a conferência é toda local.
  assert(
    calls.every((c) => c.url.host === 'supabase.stub'),
    calls.map((c) => c.url.host).join(),
  );
  return {
    status: res.status,
    json: await res.json(),
    stored: calls.find((c) => c.url.pathname.startsWith('/storage/v1/object/'))?.url.pathname,
    log: JSON.parse(calls.find((c) => c.url.pathname === '/rest/v1/file_scan_logs')?.body ?? '{}'),
  };
}

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

const texto = (conteudo: string) => new TextEncoder().encode(conteudo);
const SVG = (corpo: string) => texto(`<svg xmlns="http://www.w3.org/2000/svg">${corpo}</svg>`);
const PDF = (objetos: string) => texto(`%PDF-1.7\n${objetos}\n%%EOF`);

async function recusado(bytes: Uint8Array<ArrayBuffer>, type: string, name?: string) {
  const r = await enviar(bytes, type, name);
  const caso = `${name ?? type}: ${new TextDecoder().decode(bytes)}`;
  assertEquals(r.status, 415, caso);
  assertEquals(r.stored, undefined, caso);
  assertEquals(r.log.scan_result, 'recusado');
  assertEquals(r.log.scan_response.reason, r.json.error);
  return r.json.error as string;
}

it('imagem e PDF conferidos são guardados e registrados como aprovados', async () => {
  const casos: [Uint8Array<ArrayBuffer>, string][] = [
    [PNG, 'image/png'],
    [GIF, 'image/gif'],
    [SVG('<rect width="1" height="1" fill="url(#g)"/><use href="#g"/>'), 'image/svg+xml'],
    [PDF('1 0 obj\n<< /Type /Catalog /OpenAction [2 0 R /Fit] >>\nendobj'), 'application/pdf'],
  ];
  for (const [bytes, type] of casos) {
    const r = await enviar(bytes, type);
    assertEquals(r.status, 200, `${type}: ${JSON.stringify(r.json)}`);
    assert(r.stored?.includes(`/personalization-images/verified/${USER}/artwork/`), r.stored);
    assertEquals(r.log.scan_result, 'aprovado');
    assertEquals(r.log.scan_provider, 'conferencia-de-arquivo');
  }
});

it('tipo não permitido ou diferente do conteúdo é recusado com o motivo', async () => {
  // GIF declarado como PNG: recusa pelo CONTEXTO do conteúdo.
  const divergente = await enviar(GIF, 'image/png');
  const caso = `motivo: ${JSON.stringify(divergente.json?.error)} | log: ${JSON.stringify(divergente.log?.scan_response)}`;
  assertEquals(divergente.status, 415, caso);
  assertEquals(divergente.stored, undefined, caso);
  assertEquals(divergente.log?.scan_result, 'recusado', caso);
  assert(String(divergente.json?.error).includes('diferente do tipo declarado'), caso);
  // Executável: recusa pelo TIPO, e o nome "programa.exe" não pode virar o
  // motivo (a extensão é consequência do tipo, não a causa).
  const executavel = await enviar(texto('MZ....'), 'application/x-msdownload', 'programa.exe');
  const casoExe = `programa.exe: ${JSON.stringify(executavel.json)}`;
  const motivoExe = String(executavel.json?.error);
  assert(motivoExe.includes('Tipo de arquivo não permitido'), casoExe);
  assert(!motivoExe.includes('extensão'), casoExe);
});

it('extensão dupla e nome que não bate com o conteúdo são recusados', async () => {
  for (const name of ['arte.exe.png', 'arte.html .png']) {
    const r = await enviar(PNG, 'image/png', name);
    const caso = `${name}: ${JSON.stringify(r.json)}`;
    assertEquals(r.status, 415, caso);
    assertEquals(r.stored, undefined, caso);
    assertEquals(r.log.scan_result, 'recusado', caso);
    assert(String(r.json?.error).includes('extensão dupla'), caso);
  }
  // "arte.exe" com conteúdo PNG: recusa pela extensão própria de programa
  // (a causa), nunca pelo nome "não bate com o conteúdo".
  const executavel = await enviar(PNG, 'image/png', 'arte.exe');
  const casoExe = `arte.exe: ${JSON.stringify(executavel.json)}`;
  assertEquals(executavel.status, 415, casoExe);
  assertEquals(executavel.stored, undefined, casoExe);
  assertEquals(executavel.log.scan_result, 'recusado', casoExe);
  assert(String(executavel.json?.error).includes('Nome com extensão dupla'), casoExe);
  assertEquals((await enviar(PNG, 'image/png', 'logo.www.empresa.com.br.png')).status, 200);
});

it('SVG com conteúdo ativo é recusado', async () => {
  const ativos = [
    '<script>alert(1)</script>',
    '<rect onload="alert(1)"/>',
    '<a href="jav&#x09;ascript:alert(1)">x</a>',
    '<image href="https://exemplo.invalid/x.png"/>',
    '<foreignObject><p>x</p></foreignObject>',
    '<style>@import "x.css";</style>',
  ];
  for (const corpo of ativos) await recusado(SVG(corpo), 'image/svg+xml');
});

async function comObjetoCompactado(conteudo: string) {
  const fluxo = new Blob([conteudo]).stream().pipeThrough(new CompressionStream('deflate'));
  const dados = new Uint8Array(await new Response(fluxo).arrayBuffer());
  const inicio = texto('%PDF-1.7\n1 0 obj\n<< /Filter /FlateDecode /Type /ObjStm >>\nstream\n');
  const fim = texto('\nendstream\nendobj\n%%EOF');
  return new Uint8Array(await new Blob([inicio, dados, fim]).arrayBuffer());
}

it('PDF com ação, anexo ou senha é recusado', async () => {
  const ativos = [
    PDF('<< /S /JavaScript /JS (app.alert(1)) >>'),
    PDF('<< /S /J#61vaScript >>'),
    PDF('<< /Type /EmbeddedFile >>'),
    PDF('trailer << /Encrypt 5 0 R >>'),
    await comObjetoCompactado('<< /S /Launch /F (x) >>'),
  ];
  for (const bytes of ativos) await recusado(bytes, 'application/pdf');
  assertEquals(
    (await enviar(await comObjetoCompactado('<< /Type /Page >>'), 'application/pdf')).status,
    200,
  );
});

it('tipo que o armazenamento não aceita recebe resposta clara, não erro interno', async () => {
  bucketRecusa = 'mime type application/pdf is not supported';
  const r = await enviar(PDF('<< /Type /Page >>'), 'application/pdf');
  bucketRecusa = null;
  assertEquals(r.status, 415, JSON.stringify(r.json));
  assert(r.json.error.includes('ainda não pode ser guardado'), r.json.error);
});

it('arquivo maior que o limite é recusado antes de guardar', async () => {
  const r = await enviar(new Uint8Array(5 * 1024 * 1024 + 1), 'image/png');
  assertEquals(r.status, 413);
  assertEquals(r.stored, undefined);
  assertEquals(r.log.scan_result, 'recusado');
});
