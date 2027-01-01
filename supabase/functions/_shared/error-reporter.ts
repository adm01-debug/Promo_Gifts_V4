/**
 * error-reporter — ponto único de relato de erro das Edge Functions (E159).
 *
 * Um erro inesperado em qualquer função do servidor vira UM evento no Sentry
 * (o mesmo painel da tela), sem e-mail, CPF, telefone, token nem conteúdo de
 * linha do banco. A máscara replica `src/lib/sentryPrivacidade.ts` (o servidor
 * não importa de `src/`, por isso o clone enxuto vive aqui) — os dois lados
 * são testados com os mesmos casos (tests/edge-functions/error-reporter.test.ts).
 *
 * Regras: sem DSN → não faz nada; rede/Sentry fora → não lança, não bloqueia
 * (timeout curto, falha silenciosa); nunca envia o corpo da requisição.
 */

const DSN_RE = /^https:\/\/([^@\s]+)@([^/\s]+)\/(\d+)\/?$/;

export interface EdgeErrorContext {
  /** Nome da função, ex.: "validate-access". */
  fn: string;
  /** Rótulo do evento, ex.: "request_failed" ou "unhandled". */
  event?: string;
  /** Correlação com o log linha JSON. */
  requestId?: string;
  /** Rota/método — sem query string. */
  path?: string;
  method?: string;
  /** Erro original (ou mensagem solta). */
  err?: unknown;
  /** Campos extras; passam pela máscara (`[cortado]` no que for fundo demais). */
  extra?: Record<string, unknown>;
}

export type EdgeEnvReader = (name: string) => string | undefined;

function envReader(): EdgeEnvReader {
  const g = globalThis as { Deno?: { env?: { get(k: string): string | undefined } } };
  if (g.Deno?.env?.get) return (name) => g.Deno!.env!.get(name);
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return (name) => proc?.env?.[name];
}

/**
 * DSN do servidor: `SENTRY_DSN_SERVER` (nome já usado em crm-callback-alerts)
 * e, de reserva, `SENTRY_DSN_PROMO_GIFTS_V4`. Sem nenhum, sem envio.
 */
export function resolveEdgeSentryDsn(readEnv: EdgeEnvReader = envReader()): string | null {
  for (const name of ["SENTRY_DSN_SERVER", "SENTRY_DSN_PROMO_GIFTS_V4"]) {
    const raw = readEnv(name)?.trim();
    if (raw && DSN_RE.test(raw)) return raw;
  }
  return null;
}

const PADROES: Array<[RegExp, string]> = [
  // Link público: o código no endereço dá acesso ao documento ou à página.
  [
    /(\/(?:assinar-contrato|ciencia-medida|verificar-ciencia|verificar-contrato|aprovacao|aprovar|revista-publica|colecao-publica|kit|r)\/)[^\s/?#"')\]]+/g,
    "$1[codigo]",
  ],
  // Detalhe do Postgres com a linha inteira: `Failing row contains (…).`
  [/Failing row contains \([\s\S]*\)/g, "Failing row contains ([valor])"],
  // Nome de arquivo no Storage costuma levar nome de cliente ou de pessoa.
  [
    /(\/storage\/v1\/(?:object|render\/image)\/(?:(?:upload\/sign|sign|public|authenticated)\/)?[^/\s?#]+\/)[^\s?#"')]+/g,
    "$1[arquivo]",
  ],
  // Token JWT (sessão do Supabase) — nunca pode sair.
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[token]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
  // Detalhe de erro do Postgres: `Key (nome)=(Maria da Silva) already exists`.
  [/\)=\([^)]{1,200}\)/g, ")=([valor])"],
  // Telefone com o código do país colado no DDD (`+5511987654321`).
  [/\+?\b55[\s.-]?\(?[1-9]\d\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, "[telefone]"],
  // Telefone brasileiro: +55, DDD e 8 ou 9 dígitos.
  [/(?:\+?55\s?)?\(?\b[1-9]\d\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, "[telefone]"],
  // Valores de teste com DDD 00 também são tratados como telefone.
  [/(?:0\d[\s.-]?)?\(\d{2}\)[\s.-]?\d{4,5}[\s.-]?\d{4}/g, "[telefone]"],
  [/\b0\d[\s.-]\d{4,5}-\d{4}\b/g, "[telefone]"],
  [/\+55[\s.-]?\(?0\d\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/g, "[telefone]"],
  // CPF com ou sem pontuação.
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[cpf]"],
];

/** Troca e-mail, CPF, telefone, token e valor de chave do Postgres por marcadores. */
export function mascararTextoEdge(texto: string): string {
  let saida = texto;
  for (const [padrao, marcador] of PADROES) saida = saida.replace(padrao, marcador);
  return saida;
}

const PROFUNDIDADE_MAXIMA = 6;

/** Aplica a máscara em todo texto; abaixo da profundidade máxima corta em vez de vazar. */
export function mascararValorEdge(valor: unknown, profundidade = 0): unknown {
  if (typeof valor === "string") return mascararTextoEdge(valor);
  if (valor === null || typeof valor !== "object") return valor;
  if (profundidade >= PROFUNDIDADE_MAXIMA) return "[cortado]";
  if (Array.isArray(valor)) return valor.map((item) => mascararValorEdge(item, profundidade + 1));
  const saida: Record<string, unknown> = {};
  for (const [chave, item] of Object.entries(valor)) {
    saida[chave] = mascararValorEdge(item, profundidade + 1);
  }
  return saida;
}

/** Remove a query string (leva nome de pessoa em filtro `?nome=ilike.*maria*`). */
export function semQueryStringEdge(url: string): string {
  const i = url.indexOf("?");
  return i === -1 ? url : url.slice(0, i);
}

interface ErroSerializado {
  tipo: string;
  mensagem: string;
  pilha?: string[];
}

function serializarErro(err: unknown): ErroSerializado {
  if (err instanceof Error) {
    const pilha = typeof err.stack === "string"
      ? err.stack.split("\n").slice(0, 8).map((l) => mascararTextoEdge(l.trim()))
      : undefined;
    return { tipo: mascararTextoEdge(err.name || "Error"), mensagem: mascararTextoEdge(err.message || "(sem mensagem)"), pilha };
  }
  if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    const msg = typeof obj.message === "string" ? obj.message : JSON.stringify(mascararValorEdge(obj)) ?? "";
    const tipo = typeof obj.name === "string" ? obj.name : "Object";
    return { tipo: mascararTextoEdge(tipo), mensagem: mascararTextoEdge(msg || "(sem mensagem)") };
  }
  if (err === undefined || err === null || err === "") return { tipo: "Unknown", mensagem: "(vazio)" };
  return { tipo: "Unknown", mensagem: mascararTextoEdge(String(err ?? "(vazio)")) };
}

/** Monta o evento (já mascarado) que vai no envelope do Sentry. Exportado para teste. */
export function montarEventoEdge(ctx: EdgeErrorContext, eventId: string, now = new Date()): Record<string, unknown> {
  const erro = serializarErro(ctx.err);
  const fn = String(ctx.fn || "edge");
  const event = String(ctx.event || "error");
  const timestamp = now.getTime() / 1000;
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(mascararValorEdge(ctx.extra ?? {}) as Record<string, unknown>)) {
    if (v !== undefined) extra[k] = v;
  }
  if (ctx.requestId) extra.request_id = String(ctx.requestId);
  if (ctx.path) extra.path = semQueryStringEdge(String(ctx.path));

  return {
    event_id: eventId,
    timestamp,
    platform: "javascript",
    logger: "promo-edge",
    environment: "edge",
    level: "error",
    release: (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env?.get?.("SENTRY_RELEASE") ?? undefined,
    message: mascararTextoEdge(`${fn}: ${event}`),
    logentry: { message: mascararTextoEdge(`${fn}: ${event}`) },
    exception: {
      values: [{
        type: erro.tipo,
        value: erro.mensagem,
        ...(erro.pilha ? { stacktrace: { frames: erro.pilha.map((linha) => ({ filename: linha })) } } : {}),
      }],
    },
    tags: { source: "edge", fn, event, ...(ctx.method ? { method: String(ctx.method).toUpperCase() } : {}) },
    extra,
  };
}

let transport: typeof fetch = (input, init) => fetch(input, init);
/** Injeção de transporte para teste (não usar em produção). */
export function setEdgeErrorTransportForTests(f: typeof fetch | null): void {
  transport = f ?? ((input, init) => fetch(input, init));
}

/** Último envio (só para teste). */
export const __ultimoEnvio: { eventId?: string; status?: number } = {};

/**
 * Envia o erro ao Sentry pelo mesmo DSN/projeto da tela. Nunca lança.
 * Devolve o event_id quando houve tentativa, ou null quando não havia DSN.
 */
export async function reportEdgeError(ctx: EdgeErrorContext, readEnv: EdgeEnvReader = envReader()): Promise<string | null> {
  try {
    const dsn = resolveEdgeSentryDsn(readEnv);
    if (!dsn) return null;
    const m = dsn.match(DSN_RE)!;
    const [, publicKey, host, projectId] = m;
    const eventId = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, "").slice(0, 32);
    const now = new Date();
    const evento = montarEventoEdge(ctx, eventId, now);
    // O DSN nunca vai no corpo (nem em log); entra só no cabeçalho de autenticação.
    const envelopeHeader = JSON.stringify({ event_id: eventId, sent_at: now.toISOString(), dsn });
    const itemHeader = JSON.stringify({ type: "event" });
    const corpo = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify(evento)}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    try {
      const res = await transport(`https://${host}/api/${projectId}/envelope/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-sentry-envelope",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=promo-edge/1.0`,
        },
        body: corpo,
        signal: ctrl.signal,
      });
      __ultimoEnvio.eventId = eventId;
      __ultimoEnvio.status = res.status;
      // Consome o corpo para não deixar conexão pendurada.
      try { await res.text(); } catch { /* ignore */ }
    } finally {
      clearTimeout(timer);
    }
    return eventId;
  } catch {
    return null;
  }
}

export default reportEdgeError;