import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);

let vtKey: string | null = 'vt-stub';
let vtStats: Record<string, number> | null = null;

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
      return { Key: url.pathname.replace('/storage/v1/object/', ''), Id: 'obj' };
    }
    if (url.pathname === '/rest/v1/integration_credentials') {
      return vtKey ? [{ secret_value: vtKey, updated_at: '2026-01-01' }] : [];
    }
    return [];
  },
);

const { invalidateCredentialCache } = await import('../_shared/credentials.ts');

async function send(bytes: Uint8Array<ArrayBuffer>, type: string) {
  calls.length = 0;
  invalidateCredentialCache();
  const body = new FormData();
  body.append('file', new File([bytes], `arte.${type.split('/')[1]}`, { type }));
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

it('sem a chave, imagem validada segue sem consulta externa', async () => {
  vtKey = null;
  vtStats = null;
  Deno.env.delete('VIRUSTOTAL_API_KEY');
  const r = await send(PNG, 'image/png');
  assertEquals(r.status, 200, JSON.stringify(r.json));
  assert(!calls.some((c) => c.url.hostname === 'www.virustotal.com'));
});

it('conteúdo que não é do tipo declarado é recusado', async () => {
  vtKey = 'vt-stub';
  vtStats = null;
  const r = await send(GIF, 'image/png');
  assertEquals(r.status, 415);
  assertEquals(r.stored, undefined);
});
