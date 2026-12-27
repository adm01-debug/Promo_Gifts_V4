import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'jwt' } } }) } },
  SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'anon',
}));

import { transcribeAudio, TranscribeUnavailableError } from '../transcribeAudio';

const reply = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('transcribeAudio', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('envia o WAV com o token do usuário e devolve o texto', async () => {
    const fetchMock = reply(200, { text: 'buscar canetas' });
    vi.stubGlobal('fetch', fetchMock);

    await expect(transcribeAudio(new Blob(['x']))).resolves.toBe('buscar canetas');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://x.supabase.co/functions/v1/voice-transcribe');
    expect(init.headers.Authorization).toBe('Bearer jwt');
    expect(init.body.get('file')).toBeInstanceOf(Blob);
  });

  it('marca quando o servidor não tem chave', async () => {
    vi.stubGlobal('fetch', reply(503, { error: 'ai_not_configured' }));
    await expect(transcribeAudio(new Blob(['x']))).rejects.toMatchObject({ notConfigured: true });
  });

  it('falha quando a função responde erro', async () => {
    vi.stubGlobal('fetch', reply(502, { error: 'transcription_failed' }));
    await expect(transcribeAudio(new Blob(['x']))).rejects.toBeInstanceOf(
      TranscribeUnavailableError,
    );
  });
});
