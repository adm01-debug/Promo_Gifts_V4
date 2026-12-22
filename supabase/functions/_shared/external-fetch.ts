/**
 * Wrapper resiliente para fetch a APIs externas com circuit breaker integrado.
 *
 * BUG-A14 FIX (26/05/2026): `Retry-After` era hardcoded como 60s para todos os
 * serviços. CNPJA tem limite diário (pode levar horas), Dropbox tem recovery rápido.
 * `circuitOpenResponse` agora aceita `retryAfterSeconds` opcional (default: 60).
 * Cada função pode passar o valor correto para o serviço que está chamando.
 */
import { getBreaker, getAllBreakerStatuses } from "./circuit-breaker.ts";
import { assertSafeFetchTarget, type SsrfOptions } from "./ssrf-guard.ts";

export { getAllBreakerStatuses };

export class CircuitOpenError extends Error {
  constructor(public service: string, public retryAfterSeconds = 60) {
    super(`circuit_open:${service}`);
    this.name = "CircuitOpenError";
  }
}

/**
 * Destino recusado por nao ser https.
 *
 * A mensagem NAO carrega a URL. A URL de um webhook costuma ter o segredo no
<<<<<<< HEAD
 * proprio caminho (ex.: `https://<host>/hooks/<token>`), e 10 edge
 * functions que chamam `fetchWithBreaker` devolvem `err.message` no corpo da
 * resposta de erro (expert-chat, cnpj-lookup,
 * dropbox-list, elevenlabs-tts, elevenlabs-scribe-token, get-visitor-info,
 * send-transactional-email). Com a URL na mensagem, bastava
 * uma credencial salva como `http://` para o token sair na resposta —
 * documentado por `tests/p0/webhooks-resilience.test.ts` ("credencial http://
=======
 * proprio caminho (ex.: `https://<host>/webhook/<id>/<token>/`), e as edge
 * functions que chamam `fetchWithBreaker` devolvem `err.message` no corpo da
 * resposta de erro (quote-sync-promo-champions, expert-chat, cnpj-lookup,
 * dropbox-list, elevenlabs-tts, elevenlabs-scribe-token, get-visitor-info,
 * send-transactional-email). Com a URL na mensagem, bastava uma credencial
 * salva como `http://` para o token sair na resposta — documentado por `tests/p0/webhooks-resilience.test.ts` ("credencial http://
>>>>>>> 2ab233f24e (chore(bitrix): remover Bitrix24 do código, admin e CSP (E3/E4/E5))
 * faz a resposta vazar o token do webhook").
 *
 * `maskLogText` de `_shared/log-safety.ts` nao resolve isso: ele mascara JWT,
 * Bearer, segredo em query string e ref do Supabase, nao segredo em segmento de
 * caminho. Por isso a correcao e na origem.
 *
 * A URL continua disponivel em `.url` para quem precisa dela em log proprio.
 */
export class InsecureUrlError extends Error {
  constructor(public url: string) {
    super("insecure_url");
    this.name = "InsecureUrlError";
  }
}

/** Destino recusado pelo ssrf-guard (IP privado/reservado, metadata cloud, host interno). */
export class SsrfBlockedError extends Error {
  constructor(public url: string, public reason: string) {
    super(`ssrf_blocked:${reason}`);
    this.name = "SsrfBlockedError";
  }
}

/** Resolvedor DNS injetavel so para testes (default: DNS do runtime, via ssrf-guard). */
let guardResolve: SsrfOptions["resolve"];
export function __setSsrfResolverForTests(fn: SsrfOptions["resolve"]): void {
  guardResolve = fn;
}

async function assertSafeTarget(url: string): Promise<void> {
  const verdict = await assertSafeFetchTarget(url, {
    allowHttp: Deno.env.get("ALLOW_HTTP_FETCH") === "1",
    resolve: guardResolve,
  });
  if (!verdict.ok) throw new SsrfBlockedError(url, verdict.reason);
}

const MAX_REDIRECTS = 5;

/**
 * Segue redirect manualmente, revalidando CADA destino no ssrf-guard. Com o
 * `redirect: "follow"` padrao, um host publico podia responder 302 para
 * 169.254.169.254 ou localhost e o runtime seguiria sem checagem.
 * Semantica do fetch preservada: 303 (e 301/302 de POST) vira GET sem corpo;
 * Authorization sai quando o redirect troca de origem.
 */
async function fetchFollowingSafeRedirects(url: string, init: RequestInit): Promise<Response> {
  let current = url;
  let reqInit: RequestInit = { ...init, redirect: "manual" };
  for (let hop = 0; ; hop++) {
    const res = await fetch(current, reqInit);
    const location = res.headers.get("location");
    if (res.status < 300 || res.status > 399 || res.status === 304 || !location) return res;
    if (hop >= MAX_REDIRECTS) {
      await res.body?.cancel();
      throw new SsrfBlockedError(current, "Redirects demais");
    }
    const next = new URL(location, current).toString();
    await res.body?.cancel();
    await assertSafeTarget(next);
    const method = (reqInit.method ?? "GET").toUpperCase();
    if (res.status === 303 ? method !== "HEAD" : (res.status === 301 || res.status === 302) && method === "POST") {
      reqInit = { ...reqInit, method: "GET", body: undefined };
    }
    if (new URL(next).origin !== new URL(current).origin && reqInit.headers) {
      const headers = new Headers(reqInit.headers);
      headers.delete("authorization");
      reqInit = { ...reqInit, headers };
    }
    current = next;
  }
}

function assertSecureUrl(url: string | URL): void {
  const allowHttp = Deno.env.get("ALLOW_HTTP_FETCH") === "1";
  const u = typeof url === "string" ? url : url.toString();
  if (allowHttp) return;
  if (!u.startsWith("https://")) {
    throw new InsecureUrlError(u);
  }
}

/** Mapa de Retry-After por serviço (segundos). Sobrescreve o default 60s. */
const SERVICE_RETRY_AFTER: Record<string, number> = {
  cnpja: 3600,          // CNPJA: limite diário ~35 req/dia — esperar 1h
  "image-cdn": 10,      // CDN de imagens: recovery rápido
  dropbox: 15,          // Dropbox: recupera em segundos
  elevenlabs: 30,       // ElevenLabs: rate limit por minuto
  bitrix: 5,            // Bitrix: normalmente transiente
  loggi: 20,            // Cotacao de frete: breaker aberto volta em 20s
};

/** Mapa de timeout de fetch por serviço (ms). Default: 10_000ms.
 * E091: upstream que pendura nunca registrava falha no breaker — AbortSignal.timeout corrige. */
const SERVICE_TIMEOUT_MS: Record<string, number> = {
  cnpja: 15_000,       // CNPJA: resposta pode ser lenta
  "image-cdn": 5_000,  // CDN de imagens: deve ser rápido
  elevenlabs: 30_000,  // ElevenLabs: geração de áudio demora
  "kit-ai": 25_000,    // LLM calls
  loggi: 8_000,        // Cotacao de frete: timeout vira 504 para a tela
};
const DEFAULT_FETCH_TIMEOUT_MS = 10_000;

/**
 * P0 #41 (auditoria 2026-11-28): falha transiente de upstream (5xx/timeout) era
 * definitiva — um 502 passageiro do Bitrix derrubava o webhook inteiro. Aqui a
 * tentativa é repetida com backoff exponencial + jitter.
 *
 * Só repete o que é transiente: 5xx e timeout/rede. 4xx não repete (o pedido
 * está errado; repetir só gasta cota) e resposta 2xx/3xx nunca é repetida.
 * O breaker conta a chamada LÓGICA, não cada tentativa: um erro final continua
 * registrando 1 falha e um sucesso 5xx passageiro não abre o circuito.
 */
const FETCH_MAX_ATTEMPTS = 3;
const FETCH_BASE_DELAY_MS = 250;
const FETCH_MAX_DELAY_MS = 4_000;

/** Jitter multiplicativo em [0.75, 1.25] — evita rajada sincronizada de retries. */
function retryDelayMs(attempt: number, retryAfterHeader: string | null): number {
  const suggested = Number(retryAfterHeader);
  if (Number.isFinite(suggested) && suggested > 0 && suggested <= 30) {
    return Math.min(suggested * 1000, FETCH_MAX_DELAY_MS);
  }
  const base = Math.min(FETCH_BASE_DELAY_MS * 2 ** (attempt - 1), FETCH_MAX_DELAY_MS);
  return Math.round(base * (0.75 + Math.random() * 0.5));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Timeout e falha de rede são transientes; abort explícito do chamador não é. */
function isRetryableError(err: unknown, callerSignal: AbortSignal | null | undefined): boolean {
  if (callerSignal?.aborted) return false;
  if (err instanceof SsrfBlockedError || err instanceof InsecureUrlError) return false;
  if (err instanceof CircuitOpenError) return false;
  return true;
}

export async function fetchWithBreaker(
  service: string,
  url: string | URL,
  init?: RequestInit,
): Promise<Response> {
  assertSecureUrl(url);
  // P0 #42 (auditoria 2026-11-28): destino validado contra SSRF antes do fetch.
  // Erro de destino nao conta como falha do upstream no breaker.
  await assertSafeTarget(url.toString());

  const breaker = getBreaker(service);
  if (!breaker.canRequest()) {
    const retryAfter = SERVICE_RETRY_AFTER[service] ?? 60;
    throw new CircuitOpenError(service, retryAfter);
  }

  // E091: AbortSignal.timeout para evitar que upstream que pendura nunca registre falha no breaker
  const timeoutMs = SERVICE_TIMEOUT_MS[service] ?? DEFAULT_FETCH_TIMEOUT_MS;
  const follow = init?.redirect === undefined || init.redirect === "follow";
  const callerSignal = init?.signal ?? null;

  let lastError: unknown;
  for (let attempt = 1; attempt <= FETCH_MAX_ATTEMPTS; attempt++) {
    const initWithTimeout: RequestInit = {
      ...init,
      // Signal novo por tentativa: AbortSignal.timeout dispara uma vez e o
      // retry herdaria um signal já abortado.
      signal: callerSignal ?? AbortSignal.timeout(timeoutMs),
    };

    let res: Response;
    try {
      res = follow
        ? await fetchFollowingSafeRedirects(url.toString(), initWithTimeout)
        : await fetch(url, initWithTimeout);
    } catch (err) {
      lastError = err;
      const canRetry = attempt < FETCH_MAX_ATTEMPTS && isRetryableError(err, callerSignal);
      if (!canRetry) {
        if (!(err instanceof SsrfBlockedError)) breaker.recordFailure();
        throw err;
      }
      await sleep(retryDelayMs(attempt, null));
      continue;
    }

    const retryableStatus = res.status >= 500;
    if (!retryableStatus || attempt === FETCH_MAX_ATTEMPTS) {
      if (retryableStatus) breaker.recordFailure();
      else breaker.recordSuccess();
      return res;
    }

    // Drena o corpo antes de repetir para liberar a conexão. Lê do clone: o
    // original continua legível caso o upstream devolva o MESMO objeto (mock
    // reaproveitando a Response entre chamadas).
    const delay = retryDelayMs(attempt, res.headers.get("retry-after"));
    try {
      await res.clone().text();
    } catch {
      // Melhor esforço: corpo que não pode ser lido não impede o retry.
    }
    await sleep(delay);
  }

  // Inalcançável: o laço sai por `return` ou `throw`.
  throw lastError;
}

/**
 * Helper para responder 503 + Retry-After quando circuito aberto.
 * Use em catch blocks:
 *   `if (err instanceof CircuitOpenError) return circuitOpenResponse(err, corsHeaders);`
 */
export function circuitOpenResponse(
  err: CircuitOpenError,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(
    JSON.stringify({
      error: "Service temporarily unavailable",
      service: err.service,
      retry_after_seconds: err.retryAfterSeconds,
    }),
    {
      status: 503,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Retry-After": String(err.retryAfterSeconds),
      },
    },
  );
}
