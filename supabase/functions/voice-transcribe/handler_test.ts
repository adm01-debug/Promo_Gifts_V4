import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { invalidateCredentialCache } from '../_shared/credentials.ts';
import { __setSsrfResolverForTests } from '../_shared/external-fetch.ts';
import { loadHandler } from '../_shared/handler-harness.ts';
import { checkWav } from './wav.ts';

let asr: () => Response = () => new Response(JSON.stringify({ text: 'buscar canetas' }));
let allowed = true;

__setSsrfResolverForTests(() => Promise.resolve(['93.184.216.34']));
const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
  },
  ({ url }) => {
    if (url.hostname === 'api.deepseek.com') return asr();
    if (url.pathname.endsWith('/auth/v1/user')) return { id: 'user-1', aud: 'authenticated' };
    if (url.pathname.endsWith('/check_rate_limit')) return { allowed };
    return [];
  },
);

function wav(seconds = 1, rate = 16000): Uint8Array {
  const size = seconds * rate * 2;
  const bytes = new Uint8Array(44 + size);
  const view = new DataView(bytes.buffer);
  const tag = (offset: number, value: string) =>
    bytes.set(
      [...value].map((c) => c.charCodeAt(0)),
      offset,
    );
  tag(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, size, true);
  return bytes;
}

const ask = (audio: Uint8Array | null, headers: Record<string, string> = {}) => {
  const form = new FormData();
  if (audio) form.append('file', new Blob([audio.slice()]), 'voz.wav');
  return handler(
    new Request('https://edge.local/voice-transcribe', {
      method: 'POST',
      headers: {
        authorization: 'Bearer user-jwt',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36',
        'cf-connecting-ip': '203.0.113.9',
        ...headers,
      },
      body: form,
    }),
  );
};

const asrCalls = () => calls.filter((c) => c.url.hostname === 'api.deepseek.com').length;
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test('checkWav confere o conteúdo, não o nome', () => {
  assertEquals(checkWav(wav()), 'ok');
  assertEquals(checkWav(wav(62, 8000)), 'too_long');
  assertEquals(checkWav(new TextEncoder().encode('OggS'.padEnd(64, ' '))), 'invalid');
  assertEquals(checkWav(wav().slice(0, 60)), 'invalid');
});

Deno.test({
  name: 'sem login não chega ao DeepSeek',
  ...opts,
  fn: async () => {
    const before = asrCalls();
    const res = await ask(wav(), { authorization: '' });
    await res.body?.cancel();
    assertEquals([res.status, asrCalls()], [401, before]);
  },
});

Deno.test({
  name: 'sem chave responde 503 ai_not_configured',
  ...opts,
  fn: async () => {
    Deno.env.delete('DEEPSEEK_API_KEY');
    invalidateCredentialCache();
    const res = await ask(wav());
    assertEquals([res.status, (await res.json()).error], [503, 'ai_not_configured']);
  },
});

Deno.test({
  name: 'transcreve o WAV enviado',
  ...opts,
  fn: async () => {
    Deno.env.set('DEEPSEEK_API_KEY', 'sk-stub');
    invalidateCredentialCache();
    const res = await ask(wav());
    assertEquals([res.status, await res.json()], [200, { text: 'buscar canetas' }]);
  },
});

Deno.test({
  name: 'recusa o que não é WAV e o que falta',
  ...opts,
  fn: async () => {
    const before = asrCalls();
    for (const [audio, status] of [
      [new Uint8Array(200), 415],
      // Campo obrigatorio vazio sai pelo contrato (missing_field = 422), nao 400.
      [null, 422],
      // 'audio_too_long' e recusa de duracao: 413 com codigo proprio, nao 415.
      [wav(120), 413],
    ] as const) {
      const res = await ask(audio);
      await res.body?.cancel();
      assertEquals(res.status, status);
    }
    assertEquals(asrCalls(), before);
  },
});

Deno.test({
  name: 'corpo grande demais é cortado',
  ...opts,
  fn: async () => {
    const res = await ask(new Uint8Array(3 * 1024 * 1024));
    await res.body?.cancel();
    assertEquals(res.status, 413);
  },
});

Deno.test({
  name: 'limite por pessoa bloqueia',
  ...opts,
  fn: async () => {
    allowed = false;
    const before = asrCalls();
    const res = await ask(wav());
    await res.body?.cancel();
    assertEquals([res.status, asrCalls()], [429, before]);
    allowed = true;
  },
});

Deno.test({
  name: 'erro do DeepSeek não vaza detalhe',
  ...opts,
  fn: async () => {
    asr = () => new Response('{"error":"chave sk-stub recusada"}', { status: 401 });
    const res = await ask(wav());
    assertEquals([res.status, await res.json()], [502, { error: 'transcription_failed' }]);
  },
});
