/**
 * Envio de erro para o rastreador (Sentry/GlitchTip) a partir das edges.
 * Todo evento passa pela máscara de `log-safety.ts`; o usuário vai só com o id interno.
 * Sem `SENTRY_DSN_SERVER` no ambiente, nada é enviado.
 */
import { maskExternalData, maskExternalText } from './log-safety.ts';

export interface TrackedError {
  logger: string;
  level: 'error' | 'warning';
  message: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  userId?: string;
  fingerprint?: string[];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEND_TIMEOUT_MS = 3_000;
const MAX_REMEMBERED = 200;
const reported = new Set<string>();

export function buildSentryEnvelope(dsn: string, ev: TrackedError) {
  const m = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!m) throw new Error('invalid_sentry_dsn');
  const [, publicKey, host, projectId] = m;
  const eventId = crypto.randomUUID().replace(/-/g, '');
  const now = new Date().toISOString();
  const item = JSON.stringify({
    event_id: eventId,
    timestamp: now,
    platform: 'javascript',
    logger: ev.logger,
    level: ev.level,
    message: { formatted: maskExternalText(ev.message) },
    tags: maskExternalData(ev.tags ?? {}),
    extra: maskExternalData(ev.extra ?? {}),
    user: ev.userId && UUID_RE.test(ev.userId) ? { id: ev.userId } : undefined,
    fingerprint: ev.fingerprint?.map((f) => maskExternalText(f)),
  });
  return {
    eventId,
    url: `https://${host}/api/${projectId}/envelope/`,
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=deno-fetch/1.0`,
    },
    body: [
      JSON.stringify({ event_id: eventId, sent_at: now, dsn }),
      JSON.stringify({ type: 'event' }),
      item,
    ].join('\n'),
  };
}

export interface ServerError {
  fn: string;
  status: number;
  error?: unknown;
  requestId?: string;
  userId?: string;
  extra?: Record<string, unknown>;
  tags?: Record<string, string>;
  fingerprint?: string[];
}

async function send(dsn: string, ev: TrackedError): Promise<void> {
  try {
    const { url, headers, body } = buildSentryEnvelope(dsn, ev);
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    await res.body?.cancel();
  } catch (err) {
    console.warn('[error-report] envio falhou:', err instanceof Error ? err.name : 'erro');
  }
}

/**
 * Reporta um 5xx sem segurar a resposta e sem propagar falha do envio.
 * Um `requestId` é reportado uma vez (o primeiro ponto que o vir, com o detalhe).
 */
export function reportServerError(input: ServerError): void {
  try {
    const dsn = Deno.env.get('SENTRY_DSN_SERVER');
    if (!dsn || input.status < 500) return;
    if (input.requestId) {
      if (reported.has(input.requestId)) return;
      if (reported.size >= MAX_REMEMBERED) reported.clear();
      reported.add(input.requestId);
    }
    const { error } = input;
    // Erro do PostgREST é objeto simples: vale a `message` dele.
    const detail = error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'object' && error && 'message' in error
        ? error.message
        : error;
    const pending = send(dsn, {
      logger: input.fn,
      level: 'error',
      message: `${input.fn}: HTTP ${input.status}${detail ? ` - ${String(detail)}` : ''}`,
      tags: {
        function: input.fn,
        status: String(input.status),
        ...(input.requestId ? { request_id: input.requestId } : {}),
        ...input.tags,
      },
      extra: {
        ...input.extra,
        ...(error instanceof Error && error.stack ? { stack: error.stack } : {}),
      },
      userId: input.userId,
      fingerprint: input.fingerprint ?? [input.fn, String(input.status), error instanceof Error ? error.name : 'http'],
    });
    // Mantém o isolate vivo até o envio terminar, sem atrasar a resposta.
    (
      globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }
    ).EdgeRuntime?.waitUntil(pending);
  } catch {
    // Rastreador de erro nunca pode derrubar a função.
  }
}
