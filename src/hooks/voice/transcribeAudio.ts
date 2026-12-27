import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/integrations/supabase/client';

export class TranscribeUnavailableError extends Error {
  constructor(
    public status: number,
    /** Sem chave no servidor: não adianta tentar de novo nesta sessão. */
    public notConfigured = false,
  ) {
    super(`transcribe_unavailable_${status}`);
    this.name = 'TranscribeUnavailableError';
  }
}

const TIMEOUT_MS = 30_000;

export async function transcribeAudio(wav: Blob, signal?: AbortSignal): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const form = new FormData();
  form.append('file', wav, 'voz.wav');
  // `AbortSignal.any` não existe em Safari antigo.
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  const timeout = setTimeout(abort, TIMEOUT_MS);

  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/voice-transcribe`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${session?.access_token || SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: form,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || typeof data?.text !== 'string') {
      throw new TranscribeUnavailableError(response.status, data?.error === 'ai_not_configured');
    }
    return data.text;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
