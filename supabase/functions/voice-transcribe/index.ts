/**
 * voice-transcribe — transcreve a fala do assistente com o DeepSeek (`/v1/tools/asr`).
 * O áudio só passa pela memória: não é gravado nem vai para o log.
 */
import { authenticateRequest, authErrorResponse } from '../_shared/auth.ts';
import { runBotProtection } from '../_shared/bot-protection.ts';
import { getCorsHeaders } from '../_shared/cors.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { fetchWithBreaker } from '../_shared/external-fetch.ts';
import { readLimited } from '../_shared/limited-body.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { checkWav, MAX_AUDIO_BYTES } from './wav.ts';
import { z } from '../_shared/zod-validate.ts';
import {
  invalidJsonResponse,
  validationErrorResponse,
} from '../_shared/contracts/errors.ts';

const ASR_URL = 'https://api.deepseek.com/v1/tools/asr';
const AudioFile = z.instanceof(Blob);
const MAX_BODY_BYTES = MAX_AUDIO_BYTES + 16 * 1024;

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const log = createStructuredLogger({
    fn: 'voice-transcribe',
    requestId: getOrCreateRequestId(req),
    req,
  });
  const reply = (status: number, body: Record<string, unknown>) =>
    log.respond(
      new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }),
    );

  try {
    if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

    let userId: string;
    try {
      userId = (await authenticateRequest(req)).userId;
    } catch (authErr) {
      return log.respond(authErrorResponse(authErr, corsHeaders));
    }

    const protection = await runBotProtection(
      req,
      {
        endpoint: 'voice-transcribe',
        maxRequests: 20,
        windowSeconds: 60,
        blockSeconds: 300,
        customIdentifier: `user:${userId}`,
      },
      corsHeaders,
    );
    if (!protection.allowed) return log.respond(protection.blockResponse!);

    const contentType = req.headers.get('content-type') ?? '';
    if (!contentType.startsWith('multipart/form-data')) {
      // Corpo que não é o formulário do áudio nunca vai virar transcrição: a
      // recusa sai no formato único, com `error` mantido para a tela atual.
      return validationErrorResponse(
        [{ path: 'content-type', code: 'invalid_type', message: 'Use multipart/form-data with the audio in "file".' }],
        { corsHeaders, requestId: log.requestId, legacy: { error: 'unsupported_media_type' } },
      );
    }
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
      return reply(413, { error: 'audio_too_large' });
    }
    const body = await readLimited(new Response(req.body), MAX_BODY_BYTES);
    if (!body) return reply(413, { error: 'audio_too_large' });

    let file: FormDataEntryValue | null;
    try {
      const form = await new Response(body, {
        headers: { 'content-type': contentType },
      }).formData();
      file = form.get('file');
    } catch {
      return invalidJsonResponse({ corsHeaders, requestId: log.requestId });
    }
    const parsed = AudioFile.safeParse(file);
    if (!parsed.success) {
      return validationErrorResponse([{ path: 'file', code: 'invalid_type', message: 'File is required.' }], {
        corsHeaders,
        requestId: log.requestId,
      });
    }
    const audioFile = parsed.data;
    if (audioFile.size > MAX_AUDIO_BYTES) return reply(413, { error: 'audio_too_large' });

    const audio = new Uint8Array(await audioFile.arrayBuffer());
    const check = checkWav(audio);
    if (check === 'too_long') return reply(413, { error: 'audio_too_long' });
    if (check !== 'ok') return reply(415, { error: 'unsupported_audio' });

    const apiKey = (await resolveCredential('DEEPSEEK_API_KEY')).value?.trim();
    if (!apiKey) return reply(503, { error: 'ai_not_configured' });

    const upstreamForm = new FormData();
    upstreamForm.append('file', new Blob([audio], { type: 'audio/wav' }), 'voz.wav');
    const upstream = await fetchWithBreaker('deepseek-asr', ASR_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: upstreamForm,
    });

    if (!upstream.ok) {
      await upstream.body?.cancel();
      log.warn('asr_upstream_error', { upstream_status: upstream.status });
      return reply(upstream.status === 429 ? 429 : 502, { error: 'transcription_failed' });
    }

    const data = await upstream.json();
    if (typeof data?.text !== 'string') return reply(502, { error: 'transcription_failed' });

    log.info('asr_ok', { audio_ms: data.duration_ms, bytes: audio.byteLength });
    return reply(200, { text: data.text });
  } catch (error) {
    log.error('asr_failed', { err: error });
    return reply(502, { error: 'transcription_failed' });
  }
});
