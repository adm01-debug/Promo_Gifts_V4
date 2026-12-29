/**
 * Structured Logger SSOT — Edge Functions
 * ----------------------------------------------------------------
 * Emite uma única linha JSON por evento (Logflare/Supabase Analytics
 * indexa direto). Inclui correlation-id (request_id), severity, função,
 * latência e quaisquer campos contextuais.
 *
 * Uso típico em uma edge function:
 *
 *   Handler: `createStructuredLogger` via `../_shared/structured-logger.ts`.
 *   Request ID: `getOrCreateRequestId` via `../_shared/request-id.ts`.
 *
 *   Deno.serve(async (req) => {
 *     const requestId = getOrCreateRequestId(req);
 *     const log = createStructuredLogger({ fn: "minha-fn", requestId, req });
 *     log.info("request_start");
 *     try {
 *       // ... lógica ...
 *       log.info("request_ok", { rows: 42 });
 *       return log.respond(new Response(...));
 *     } catch (err) {
 *       log.error("request_failed", { err });
 *       return log.respond(new Response("error", { status: 500 }));
 *     }
 *   });
 *
 * As linhas saem assim:
 *   {"ts":"2026-...","level":"info","fn":"minha-fn","request_id":"...","event":"request_start","method":"POST","path":"/minha-fn","duration_ms":12,"status":200}
 */

import { REQUEST_ID_HEADER } from "./request-id.ts";
import { isSensitiveLogKey, maskLogText, safeErrorFields } from "./log-safety.ts";
import { reportServerError } from './error-report.ts';

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface StructuredLoggerInit {
  fn: string;
  requestId: string;
  req?: Request;
  /** Campos extras anexados a TODA linha emitida pelo logger. */
  base?: Record<string, unknown>;
}

export interface StructuredLogger {
  requestId: string;
  fn: string;
  /** Marca o início para cálculo de duration_ms. */
  startedAt: number;
  debug: (event: string, fields?: Record<string, unknown>) => void;
  info: (event: string, fields?: Record<string, unknown>) => void;
  warn: (event: string, fields?: Record<string, unknown>) => void;
  error: (event: string, fields?: Record<string, unknown>) => void;
  /** Adiciona request_id ao header de uma resposta e loga `request_end` com status+duration. */
  respond: (res: Response) => Response;
  /** Cria sub-logger com campos extras. */
  child: (extra: Record<string, unknown>) => StructuredLogger;
}

/**
 * Redação de PII/segredos na borda do log: nenhum campo sai cru.
 * Chaves sensíveis viram `[redacted]`; strings passam por `maskLogText`
 * (e-mail, CPF, telefone, JWT, bearer e ref do Supabase são mascarados).
 */
function maskLogValue(key: string, value: unknown, depth = 0): unknown {
  if (isSensitiveLogKey(key)) return "[redacted]";
  if (typeof value === "string") return maskLogText(value);
  if (value === null || typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => maskLogValue(key, v, depth + 1));
  if (typeof value === "object") {
    if (depth >= 3) return "[objeto:profundo]";
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = maskLogValue(k, v, depth + 1);
    }
    return out;
  }
  return value;
}

function serializeError(value: unknown): Record<string, unknown> {
  if (value instanceof Error) {
    const safe = safeErrorFields(value);
    return {
      ...safe,
      stack: value.stack
        ? value.stack.split("\n").slice(0, 5).map((line) => maskLogText(line, 400)).join("\n")
        : undefined,
    };
  }
  if (value && typeof value === "object") return safeErrorFields(value);
  return { value: maskLogText(String(value)) };
}

function emit(
  level: LogLevel,
  fn: string,
  requestId: string,
  event: string,
  base: Record<string, unknown>,
  fields: Record<string, unknown> | undefined,
  startedAt: number,
): void {
  const line: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    fn,
    request_id: requestId,
    event,
    elapsed_ms: Date.now() - startedAt,
  };
  for (const [k, v] of Object.entries(base)) {
    line[k] = maskLogValue(k, v);
  }
  if (fields) {
    for (const [k, v] of Object.entries(fields)) {
      line[k] = k === "err" || k === "error" ? serializeError(v) : maskLogValue(k, v);
    }
  }
  const out = JSON.stringify(line);
  switch (level) {
    case "warn":
      console.warn(out);
      break;
    case "error":
      console.error(out);
      break;
    default:
      console.log(out);
  }
}

export function createStructuredLogger(init: StructuredLoggerInit): StructuredLogger {
  const startedAt = Date.now();
  const base: Record<string, unknown> = { ...(init.base || {}) };
  if (init.req) {
    try {
      const u = new URL(init.req.url);
      base.method = init.req.method;
      base.path = u.pathname;
    } catch {
      // ignore
    }
  }

  // Último erro logado no request: entra no relatório do 5xx em `respond`.
  let lastError: Record<string, unknown> = {};

  const make = (extraBase: Record<string, unknown>): StructuredLogger => {
    const merged = { ...base, ...extraBase };
    const self: StructuredLogger = {
      requestId: init.requestId,
      fn: init.fn,
      startedAt,
      debug: (event, fields) => emit("debug", init.fn, init.requestId, event, merged, fields, startedAt),
      info: (event, fields) => emit("info", init.fn, init.requestId, event, merged, fields, startedAt),
      warn: (event, fields) => emit("warn", init.fn, init.requestId, event, merged, fields, startedAt),
      error: (event, fields) => {
        const err = fields?.err ?? fields?.error;
        if (err !== undefined) lastError = { event, err };
        return emit("error", init.fn, init.requestId, event, merged, fields, startedAt);
      },
      respond: (res: Response) => {
        const headers = new Headers(res.headers);
        if (!headers.has(REQUEST_ID_HEADER)) headers.set(REQUEST_ID_HEADER, init.requestId);
        const wrapped = new Response(res.body, { status: res.status, statusText: res.statusText, headers });
        const lvl: LogLevel = res.status >= 500 ? "error" : res.status >= 400 ? "warn" : "info";
        emit(lvl, init.fn, init.requestId, "request_end", merged, {
          status: res.status,
          duration_ms: Date.now() - startedAt,
        }, startedAt);
        // Todo 5xx que sai pela função é reportado ao rastreador. A dedupe por
        // requestId em reportServerError garante um evento só por request,
        // mesmo que outro ponto da função já tenha reportado.
        if (res.status >= 500) {
          const detalhe = lastError.err;
          reportServerError({
            fn: init.fn,
            status: res.status,
            requestId: init.requestId,
            error: detalhe instanceof Error || (detalhe && typeof detalhe === 'object')
              ? detalhe
              : detalhe === undefined
                ? undefined
                : new Error(String(detalhe)),
            extra: { duration_ms: Date.now() - startedAt, event: lastError.event },
          });
        }
        return wrapped;
      },
      child: (extra) => make({ ...extraBase, ...extra }),
    };
    return self;
  };

  return make({});
}
