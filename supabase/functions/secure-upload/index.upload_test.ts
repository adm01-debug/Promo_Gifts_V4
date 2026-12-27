import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);

let vtKey: string | null = 'vt-stub';
let vtStats: Record<string, number> | null = null;
let bucketRecusa: string | null = null;

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    LOG_CREDENTIAL_RESOLUTION: 'off',
  },
  ({ url }) => {
    if (url.hostname === 'www.virustotal.com') {
      return vtStats
        ? { data: { attributes: { last_analysis_stats: vtStats } } }
        : new Response('{}', { status: 404 });
    }
    if (url.pathname === '/auth/v1/user') {
      return { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated' };
    }
    if (url.pathname.startsWith('/storage/v1/object/')) {
      if (bucketRecusa && url.pathname.endsWith('.pdf')) {
        return new Response(
          JSON.stringify({ statusCode: '415', error: 'invalid_mime_type', message: bucketRecusa }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return { Key: url.pathname.replace('/storage/v1/object/', ''), Id: 'obj' };
    }
    if (url.pathname === '/rest/v1/integration_credentials') {
      return vtKey ? [{ secret_value: vtKey, updated_at: '2026-01-01' }] : [];
    }
    return [];
  },
);

const { invalidateCredentialCache } = await import('../_shared/credentials.ts');

async function send(bytes: Uint8Array<ArrayBuffer>, type: string, name?: string) {
  calls.length = 0;
  invalidateCredentialCache();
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

it('imagem que não consta na base segue e fica registrada assim', async () => {
  vtKey = 'vt-stub';
  vtStats = null;
  const r = await send(PNG, 'image/png');
  assertEquals(r.status, 200, JSON.stringify(r.json));
  assert(r.stored?.includes('/personalization-images/verified/'), r.stored);
  assertEquals(r.log.scan_result, 'not_in_database');
  assert(!calls.some((c) => c.url.hostname === 'www.virustotal.com' && c.method !== 'GET'));
});

it('outro tipo que não consta na base aguarda verificação, sem falar em malware', async () => {
  vtKey = 'vt-stub';
  vtStats = null;
  const r = await send(GIF, 'image/gif');
  assertEquals(r.status, 403);
  assert(r.json.error.includes('aguardando verificação'), r.json.error);
  assert(!/malware/i.test(r.json.error));
  assert(r.stored?.includes('/quarantine/suspect/'), r.stored);
  assertEquals(r.log.scan_result, 'pending_review');
});

it('impressão conhecida como maliciosa continua bloqueada', async () => {
  vtKey = 'vt-stub';
  vtStats = { malicious: 3, suspicious: 0 };
  const r = await send(PNG, 'image/png');
  assertEquals(r.status, 403);
  assert(r.json.error.includes('Malware'), r.json.error);
  assert(r.stored?.includes('/quarantine/'), r.stored);
});

const texto = (conteudo: string) => new TextEncoder().encode(conteudo);
const SVG = (corpo: string) => texto(`<svg xmlns="http://www.w3.org/2000/svg">${corpo}</svg>`);
const PDF = (objetos: string) => texto(`%PDF-1.7\n${objetos}\n%%EOF`);

async function semChave(bytes: Uint8Array<ArrayBuffer>, type: string, name?: string) {
  vtKey = null;
  vtStats = null;
  Deno.env.delete('VIRUSTOTAL_API_KEY');
  const r = await send(bytes, type, name);
  assert(!calls.some((c) => c.url.hostname === 'www.virustotal.com'));
  assert(!/malware|limpo|clean/i.test(JSON.stringify([r.json, r.log])), JSON.stringify(r.log));
  assertEquals(r.log.scan_provider, 'sem antivírus', JSON.stringify(r.log));
  return r;
}

it('sem a chave, imagem e PDF conferidos seguem registrados como sem antivírus', async () => {
  const casos: [Uint8Array<ArrayBuffer>, string][] = [
    [PNG, 'image/png'],
    [GIF, 'image/gif'],
    [SVG('<rect width="1" height="1" fill="url(#g)"/><use href="#g"/>'), 'image/svg+xml'],
    [PDF('1 0 obj\n<< /Type /Catalog /OpenAction [2 0 R /Fit] >>\nendobj'), 'application/pdf'],
  ];
  for (const [bytes, type] of casos) {
    const r = await semChave(bytes, type);
    assertEquals(r.status, 200, `${type}: ${JSON.stringify(r.json)}`);
    assertEquals(r.log.scan_result, 'sem antivírus');
    assert(r.stored?.includes('/personalization-images/verified/'), r.stored);
  }
});

it('sem a chave, extensão dupla e nome que não bate com o conteúdo são recusados', async () => {
  for (const name of ['arte.exe.png', 'arte.html .png', 'arte.exe']) {
    const r = await semChave(PNG, 'image/png', name);
    assertEquals(r.status, 415, name);
    assertEquals(r.stored, undefined, name);
    assertEquals(r.log.scan_result, 'rejected');
  }
  assertEquals((await semChave(PNG, 'image/png', 'logo.www.empresa.com.br.png')).status, 200);
});

it('sem a chave, SVG com conteúdo ativo é recusado', async () => {
  const ativos = [
    '<script>alert(1)</script>',
    '<rect onload="alert(1)"/>',
    '<a href="jav&#x09;ascript:alert(1)">x</a>',
    '<image href="https://exemplo.invalid/x.png"/>',
    '<foreignObject><p>x</p></foreignObject>',
    '<style>@import "x.css";</style>',
  ];
  for (const corpo of ativos) {
    const r = await semChave(SVG(corpo), 'image/svg+xml');
    assertEquals(r.status, 415, corpo);
    assertEquals(r.stored, undefined, corpo);
  }
});

async function comObjetoCompactado(conteudo: string) {
  const fluxo = new Blob([conteudo]).stream().pipeThrough(new CompressionStream('deflate'));
  const dados = new Uint8Array(await new Response(fluxo).arrayBuffer());
  const inicio = texto('%PDF-1.7\n1 0 obj\n<< /Filter /FlateDecode /Type /ObjStm >>\nstream\n');
  const fim = texto('\nendstream\nendobj\n%%EOF');
  return new Uint8Array(await new Blob([inicio, dados, fim]).arrayBuffer());
}

it('sem a chave, PDF com ação, anexo ou senha é recusado', async () => {
  const ativos = [
    PDF('<< /S /JavaScript /JS (app.alert(1)) >>'),
    PDF('<< /S /J#61vaScript >>'),
    PDF('<< /Type /EmbeddedFile >>'),
    PDF('trailer << /Encrypt 5 0 R >>'),
    await comObjetoCompactado('<< /S /Launch /F (x) >>'),
  ];
  for (const bytes of ativos) {
    const r = await semChave(bytes, 'application/pdf');
    assertEquals(r.status, 415, new TextDecoder().decode(bytes));
    assertEquals(r.stored, undefined);
  }
  const inofensivo = await comObjetoCompactado('<< /Type /Page >>');
  assertEquals((await semChave(inofensivo, 'application/pdf')).status, 200);
});

it('tipo que o armazenamento não aceita recebe resposta clara, não erro interno', async () => {
  bucketRecusa = 'mime type application/pdf is not supported';
  const r = await semChave(PDF('<< /Type /Page >>'), 'application/pdf');
  bucketRecusa = null;
  assertEquals(r.status, 415, JSON.stringify(r.json));
  assert(r.json.error.includes('ainda não pode ser guardado'), r.json.error);
});

it('com a chave, PDF e SVG continuam como tipo não permitido', async () => {
  vtKey = 'vt-stub';
  vtStats = null;
  assertEquals((await send(SVG(''), 'image/svg+xml')).status, 415);
  assertEquals((await send(PDF(''), 'application/pdf')).status, 415);
});

it('conteúdo que não é do tipo declarado é recusado', async () => {
  vtKey = 'vt-stub';
  vtStats = null;
  const r = await send(GIF, 'image/png');
  assertEquals(r.status, 415);
  assertEquals(r.stored, undefined);
});
