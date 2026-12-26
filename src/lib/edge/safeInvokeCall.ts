/**
 * safeInvokeCall — Onda 17: SSOT para `supabase.functions.invoke`.
 * Onda 20: telemetria estruturada + propagação de X-Request-Id.
 *
 * - Timeout, retry, circuit breaker delegados a `safeAuthCall`.
 * - Logger dedicado `edge.invoke` emite `edge_invoke_{start,ok,failed,breaker_open}`
 *   com fnName, request_id, latência e status. Nunca vaza PII (só metadata).
 * - `X-Request-Id` outbound: gerado por chamada (UUID v4) quando o caller não
 *   fornecer; devolvido no resultado para correlação Sentry/edge-logs.
 * - `Idempotency-Key` opcional: o caller gera UMA chave por operação lógica
 *   (ex.: `newIdempotencyKey()` no submit) e ela sobrevive aos retries do
 *   safeAuthCall — edges de escrita podem deduplicar por ela.
 * - Parser defensivo do body (JSON quebrado / HTML de proxy não explode).
 *
 * Uso:
 *   const r = await invokeEdgeSafe('log-login-attempt', { body: { email } });
 *   if (r.kind === 'ok') { ... r.data ... } else { toast.error(r.userMessage); }
 *   console.log('correlation:', r.requestId);
 */
import {
  safeAuthCall,
  type SafeAuthErr,
  type SafeAuthOk,
  type SafeAuthResult,
} from '@/lib/auth/safeAuthCall';
import { supabase } from '@/integrations/supabase/client';
import { isColdStartSignal } from '@/lib/external-db/bridge-status-events';
import { reportPlatformFailure } from '@/lib/telemetry/platformFailureReporter';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';
import { newRequestId, REQUEST_ID_HEADER } from '@/lib/telemetry/requestId';
import { recordInvokeEvent } from '@/lib/edge/invokeTelemetrySink';

/** Header padrão client→edge para deduplicação de escrita. */
export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

/**
 * Gera uma idempotency-key nova (UUID v4). REGRA: uma por OPERAÇÃO LÓGICA
 * (ex.: por clique de submit / por intent de criação), não por tentativa —
 * gerar dentro do retry anula a deduplicação server-side.
 */
export function newIdempotencyKey(): string {
  return newRequestId();
}

export type EdgeErrorKind =
  'client' | 'contract' | 'credential' | 'network' | 'ratelimit' | 'server' | 'timeout' | 'unknown';

/** Resultado estendido: mantém shape do safeAuthCall + requestId de correlação.
 * O erro alarga `errorKind` para incluir `contract` (violação do schema de
 * resposta), que é decisão desta camada e não do safeAuthCall. */
export type SafeInvokeResult<T> =
  | (Omit<SafeAuthErr, 'errorKind'> & { errorKind: EdgeErrorKind; requestId: string })
  | (SafeAuthOk<T> & { requestId: string });

export interface InvokeOptions {
  op?: string;
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
  isDev?: boolean;
  /** Reaproveita um request_id existente (ex.: continuação de fluxo). */
  requestId?: string;
  /** Preserva o JSON de respostas HTTP não-2xx para consumidores que exibem
   * relatórios estruturados (o erro continua não-nulo e deve ser tratado). */
  preserveErrorData?: boolean;
  /** Idempotency-key da operação lógica — enviada como `Idempotency-Key`.
   * Gere com `newIdempotencyKey()` no início da intenção do usuário e reuse
   * em retries/refetches da MESMA operação. */
  idempotencyKey?: string;
  /** Valida o corpo da resposta em runtime (ex.: `zodValidator(schema)`).
   * Se lançar, o resultado vira erro `contract` em vez de entregar dado com
   * formato inesperado para a tela. Roda depois dos retries de rede. */
  validate?: (data: unknown) => unknown;
}

interface NormalizedError {
  message: string;
  status: number;
  name?: string;
  body?: unknown;
}

interface InvokeErrorContext {
  status?: number;
  statusText?: string;
  body?: unknown;
  json?: () => Promise<unknown>;
  text?: () => Promise<string>;
  clone?: () => InvokeErrorContext;
}

function extractBodyMessage(body: unknown): string {
  if (typeof body === 'string') {
    try {
      return extractBodyMessage(JSON.parse(body));
    } catch {
      return body.slice(0, 200);
    }
  }
  if (body && typeof body === 'object') {
    const payload = body as { error?: unknown; message?: unknown };
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return '';
}

async function extractContextBody(context: InvokeErrorContext | undefined): Promise<unknown> {
  if (!context) return undefined;

  if (typeof context.json === 'function') {
    const getClone = (): InvokeErrorContext => {
      if (typeof context.clone !== 'function') return context;
      try {
        return context.clone();
      } catch {
        // Response já consumida: tenta o contexto original e preserva o fallback seguro.
        return context;
      }
    };

    const jsonSource = getClone();
    try {
      return await jsonSource.json?.();
    } catch {
      // JSON inválido/indisponível: tenta o texto ou o body já materializado abaixo.
    }

    const textSource = getClone();
    if (typeof textSource.text === 'function') {
      try {
        return await textSource.text();
      } catch {
        // A mensagem base seguirá como fallback seguro.
      }
    }
  }

  return context.body;
}

/**
 * Normaliza qualquer erro do supabase.functions.invoke em `{message,status,name}`.
 */
export async function normalizeInvokeError(err: unknown): Promise<NormalizedError> {
  if (!err || typeof err !== 'object') {
    return { message: String(err ?? 'unknown'), status: 0 };
  }
  const e = err as {
    name?: string;
    message?: string;
    context?: InvokeErrorContext;
  };
  const name = e.name ?? '';
  const baseMsg = e.message ?? '';
  const ctx = e.context;
  const status = ctx?.status ?? 0;
  const body = await extractContextBody(ctx);
  const bodyMsg = extractBodyMessage(body);

  let outName = name;
  if (
    status === 0 &&
    (name === 'FunctionsRelayError' ||
      name === 'FunctionsFetchError' ||
      name === 'TypeError' ||
      baseMsg.toLowerCase().includes('failed to fetch') ||
      baseMsg.toLowerCase().includes('relay') ||
      baseMsg.toLowerCase().includes('fetch'))
  ) {
    outName = 'TypeError';
  }

  return { message: bodyMsg || baseMsg || 'edge error', status, name: outName, body };
}

/** Logger SSOT do wrapper. Único ponto de emissão da superfície invoke. */
const edgeLog = createClientLogger('edge.invoke');

export async function invokeEdgeSafe<T = unknown>(
  fnName: string,
  options: InvokeOptions = {},
): Promise<SafeInvokeResult<T>> {
  const {
    op = `edge.${fnName}`,
    body,
    headers,
    timeoutMs = 10_000,
    maxRetries = 2,
    signal,
    isDev,
    requestId: providedRequestId,
    idempotencyKey,
    validate,
  } = options;

  // Request-id por chamada — reaproveita se o caller já fornecer (via option
  // ou via header explícito), senão gera. NUNCA sobrescreve intencionalmente.
  const callerHeaderId =
    headers?.[REQUEST_ID_HEADER] ?? headers?.[REQUEST_ID_HEADER.toLowerCase()] ?? undefined;
  const requestId = providedRequestId ?? callerHeaderId ?? newRequestId();
  const callerIdemKey =
    headers?.[IDEMPOTENCY_KEY_HEADER] ?? headers?.[IDEMPOTENCY_KEY_HEADER.toLowerCase()];
  const outboundHeaders = {
    ...(headers ?? {}),
    [REQUEST_ID_HEADER]: requestId,
    ...(idempotencyKey || callerIdemKey
      ? { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey ?? callerIdemKey }
      : {}),
  };
  const startedAt = Date.now();

  edgeLog.info('edge_invoke_start', {
    fn: fnName,
    op,
    request_id: requestId,
    has_body: body !== undefined && body !== null,
    max_retries: maxRetries,
  });
  recordInvokeEvent({ ts: startedAt, kind: 'start', fn: fnName, requestId });

  let saw503 = false;
  let sawColdStart = false;
  let platformError: string | undefined;

  const call = async (): Promise<{ data: T | null; error: NormalizedError | null }> => {
    const supa = supabase;
    // `body` é `unknown` na nossa API pública; o cliente aceita apenas tipos
    // serializáveis. Cast defensivo mantém o contrato do wrapper.
    const { data, error } = await supa.functions.invoke<T>(fnName, {
      body: body as Record<string, unknown> | undefined,
      headers: outboundHeaders,
    });
    if (error) {
      const normalized = await normalizeInvokeError(error);
      const is503 = normalized.status === 503;
      const isColdStart = normalized.status >= 500 && isColdStartSignal(normalized.message);
      if (is503 || isColdStart) platformError = normalized.message;
      saw503 ||= is503;
      sawColdStart ||= isColdStart;
      return { data: null, error: normalized };
    }
    return { data: (data ?? null) as T | null, error: null };
  };

  const inner = (await safeAuthCall<T>(call as never, {
    op,
    timeoutMs,
    maxRetries,
    signal,
    isDev,
  })) as SafeAuthResult<T>;

  const latencyMs = Date.now() - startedAt;

  // Falha de plataforma em qualquer tentativa (mesmo recuperada) -> painel /admin/telemetria.
  if (saw503 || sawColdStart) {
    reportPlatformFailure({
      operation: op,
      durationMs: latencyMs,
      errorMessage: inner.kind === 'ok' ? undefined : platformError,
      is503: saw503,
      isColdStart: sawColdStart,
      retryCount: Math.max(inner.attempts - 1, 0),
    });
  }

  if (inner.kind === 'ok') {
    edgeLog.info('edge_invoke_ok', {
      fn: fnName,
      request_id: requestId,
      latency_ms: latencyMs,
      attempts: inner.attempts,
    });
    recordInvokeEvent({
      ts: Date.now(),
      kind: 'ok',
      fn: fnName,
      requestId,
      latencyMs,
      attempts: inner.attempts,
    });
  } else {
    // Detecta breaker aberto (safeAuthCall devolve attempts=0 e raw.breaker='open').
    const raw = inner.raw as { breaker?: string } | null;
    if (raw?.breaker === 'open') {
      edgeLog.warn('edge_invoke_breaker_open', {
        fn: fnName,
        request_id: requestId,
        latency_ms: latencyMs,
      });
      recordInvokeEvent({
        ts: Date.now(),
        kind: 'breaker_open',
        fn: fnName,
        requestId,
        latencyMs,
      });
    } else {
      // WARN em vez de ERROR: safeAuthCall já emite ERROR estruturado internamente
      // em `<op>_exhausted`. Aqui só espelhamos como sinal do wrapper, sem duplicar
      // ruído no Sentry (memory: Structured Logging & Correlation).
      edgeLog.warn('edge_invoke_failed', {
        fn: fnName,
        request_id: requestId,
        latency_ms: latencyMs,
        error_kind: inner.errorKind,
        attempts: inner.attempts,
      });
      recordInvokeEvent({
        ts: Date.now(),
        kind: 'failed',
        fn: fnName,
        requestId,
        latencyMs,
        errorKind: inner.errorKind,
        attempts: inner.attempts,
      });
    }
  }

  // Validação de contrato do corpo: uma edge que mudasse o formato entregava
  // dado errado para a tela em silêncio. Roda depois dos retries de rede —
  // formato inesperado não é transitório, retentar não resolve.
  let outcome: SafeAuthResult<T> | (Omit<SafeAuthErr, 'errorKind'> & { errorKind: EdgeErrorKind }) =
    inner;
  if (inner.kind === 'ok' && validate) {
    try {
      outcome = { ...inner, data: validate(inner.data) as T };
    } catch (err) {
      const violation = err instanceof Error ? err.message : String(err);
      edgeLog.error('edge_invoke_contract_violation', {
        fn: fnName,
        request_id: requestId,
        latency_ms: latencyMs,
        violation: violation.slice(0, 200),
      });
      recordInvokeEvent({
        ts: Date.now(),
        kind: 'failed',
        fn: fnName,
        requestId,
        latencyMs,
        errorKind: 'contract',
        attempts: inner.attempts,
      });
      outcome = {
        kind: 'err',
        errorKind: 'contract',
        userMessage:
          'O servidor respondeu em um formato inesperado. Atualize a página e tente novamente.',
        raw: err,
        attempts: inner.attempts,
        elapsedMs: inner.elapsedMs,
      };
    }
  }

  return { ...outcome, requestId } as SafeInvokeResult<T>;
}

export interface InvokeCompatError {
  message: string;
  name: string;
  status: number;
  request_id: string;
}

function extractCompatStatus(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0;
  const status = (raw as { status?: unknown }).status;
  return typeof status === 'number' && Number.isFinite(status) && status >= 0 ? status : 0;
}

export async function invokeEdge<T = unknown>(
  fnName: string,
  options: InvokeOptions = {},
): Promise<{ data: T | null; error: InvokeCompatError | null; requestId: string }> {
  const r = await invokeEdgeSafe<T>(fnName, options);
  if (r.kind === 'ok') {
    return { data: (r.data ?? null) as T | null, error: null, requestId: r.requestId };
  }
  const raw = r.raw as NormalizedError | null;
  return {
    data:
      options.preserveErrorData && raw?.body !== null && raw?.body !== undefined
        ? (raw.body as T)
        : null,
    error: {
      message: r.userMessage,
      name: r.errorKind,
      // O adaptador mantém o contrato histórico de erro, mas não pode apagar
      // o status HTTP: consumidores legados usam 410 para o kill-switch e
      // 502/503/504 para sua política específica de retry.
      status: extractCompatStatus(r.raw),
      request_id: r.requestId,
    },
    requestId: r.requestId,
  };
}
