/**
 * Sentry initialization — LAZY LOADED.
 *
 * O bundle do Sentry (~186KB) NÃO entra no chunk inicial. Carregamos via
 * `import()` dinâmico após `requestIdleCallback` (ou 3s de fallback) para
 * priorizar o First Contentful Paint.
 *
 * Erros disparados antes do load são bufferizados e dispensados no flush.
 */
import type * as SentryNS from '@sentry/react';

import { logger } from '@/lib/logger';
import {
  criarTetoPorSessao,
  limparSpan,
  mascararTexto,
  mascararValor,
  semQueryString,
  semTextoDeTela,
  cortarObjetoCopiado,
} from '@/lib/sentryPrivacidade';
type SentryModule = typeof SentryNS;

let sentryRef: SentryModule | null = null;
let initialized = false;
let loadingPromise: Promise<SentryModule | null> | null = null;

interface BufferedError {
  error: Error;
  context?: Record<string, unknown>;
}
const ERROR_BUFFER: BufferedError[] = [];
let bufferedUser: { id: string; email?: string } | null | undefined;
const BUFFER_MAX = 50;

interface BufferedMessage {
  message: string;
  level: 'error' | 'info' | 'warning';
  tagsAndExtras?: Record<string, unknown>;
}
// Métricas de boot (ttfb/DCL/LCP inicial) são emitidas antes do lazy-load
// do Sentry terminar — sem este buffer elas eram drenadas e descartadas.
const MESSAGE_BUFFER: BufferedMessage[] = [];

/** Prefixo das métricas de navegação emitidas por `navigationMetrics`. */
const PREFIXO_METRICA_NAV = 'nav.metric.';

/**
 * Métrica de navegação vai como MÉTRICA do Sentry, não como mensagem.
 *
 * Mensagem conta na cota de erros (5.000 por mês somando todos os sistemas no
 * plano gratuito); métrica tem cota própria. Devolve `true` quando tratou.
 */
function enviarMetricaDeNavegacao(mod: SentryModule, item: BufferedMessage): boolean {
  if (!item.message.startsWith(PREFIXO_METRICA_NAV)) return false;
  const dados = item.tagsAndExtras ?? {};
  const valor = dados.value;
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return true;
  const attributes: Record<string, string> = {};
  for (const chave of ['route', 'device', 'rating']) {
    const v = dados[chave];
    if (typeof v === 'string') attributes[chave] = v;
  }
  mod.metrics.distribution(item.message, valor, { attributes });
  return true;
}

function sendMessageNow(mod: SentryModule, item: BufferedMessage): void {
  try {
    if (enviarMetricaDeNavegacao(mod, item)) return;
    const tags: Record<string, string> = {};
    const extras: Record<string, unknown> = {};
    if (item.tagsAndExtras) {
      for (const [k, v] of Object.entries(item.tagsAndExtras)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          tags[k] = String(v);
        } else {
          extras[k] = v;
        }
      }
    }
    mod.captureMessage(item.message, { level: item.level, tags, extra: extras });
  } catch {
    /* noop */
  }
}

/**
 * Valida o formato do DSN do Sentry/GlitchTip.
 *
 * Formato esperado: protocol://<public_key>[:<secret_key>]@<host>[:<port>]/<project_id>
 *
 * IMPORTANTE: o parser do `@sentry/utils` (parseDsn) usa `\w` que NÃO aceita
 * hífens no public_key. Se o GlitchTip gerou um DSN com UUID (ex.:
 * `https://66323199-858e-4295-...@host/4`), o SDK rejeita e loga
 * "Invalid Sentry Dsn" no console do usuário.
 *
 * Workaround: validamos aqui ANTES de chamar `mod.init()` e fazemos no-op
 * silencioso se o DSN estiver malformado, evitando poluir o console em prod
 * sem quebrar o build. Em dev, loga warning para alertar o time.
 *
 * Para gerar um DSN compatível no GlitchTip, regenere a Client Key do projeto
 * — versões recentes do GlitchTip emitem chaves alfanuméricas (sem hífens)
 * compatíveis com o SDK Sentry 8.x.
 */
function isValidSentryDsn(dsn: string | undefined): dsn is string {
  if (!dsn) return false;
  // Regex compatível com o parser do @sentry/utils:
  // protocol://public_key[:secret_key]@host[:port]/project_id
  // \w = [A-Za-z0-9_] — não aceita hífens (UUIDs falham aqui).
  const SENTRY_DSN_REGEX = /^(?:(\w+):)\/\/(?:(\w+)(?::(\w+))?@)([\w.-]+)(?::(\d+))?\/(.+)/;
  return SENTRY_DSN_REGEX.test(dsn);
}

/**
 * Params técnicos de recovery de chunk/reload que NUNCA devem vazar para o
 * Sentry: __bare/__bart (boot guard de index.html e sw-register.ts) e _cb
 * (chunk-recovery.ts). O SDK do Sentry popula `event.request.url` e
 * breadcrumbs de navegação automaticamente a partir de `window.location`,
 * então qualquer erro capturado durante a janela de um reload de
 * recuperação carregaria esses params técnicos nos relatórios — ruído sem
 * valor de diagnóstico (não identificam usuário nem contêm dado sensível,
 * mas poluem agrupamento de eventos por URL e dashboards de rota).
 */
const RECOVERY_URL_PARAMS = ['__bare', '__bart', '_cb'];

function scrubRecoveryParamsFromUrl(url: string): string {
  // request.url do Sentry é sempre absoluta; data.to/from de breadcrumbs de
  // navegação (React Router) costumam ser paths relativos — `new URL()`
  // sem base lança para esses. Detecta e usa origin como base só quando
  // necessário, preservando o formato (absoluto vs. relativo) na saída.
  const isAbsolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(url);
  try {
    const base = isAbsolute
      ? undefined
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'https://scrub.invalid';
    const u = base ? new URL(url, base) : new URL(url);
    let changed = false;
    for (const p of RECOVERY_URL_PARAMS) {
      if (u.searchParams.has(p)) {
        u.searchParams.delete(p);
        changed = true;
      }
    }
    if (!changed) return url;
    return isAbsolute ? u.toString() : u.pathname + u.search + u.hash;
  } catch {
    return url;
  }
}

function scrubRecoveryParamsFromQueryString(qs: string): string {
  const filtered = qs
    .split('&')
    .filter((pair) => !RECOVERY_URL_PARAMS.includes(pair.split('=')[0]));
  return filtered.join('&');
}

/**
 * Tira e-mail, CPF, telefone e token de todo texto livre do evento. O Sentry é
 * um serviço externo: só o erro técnico pode sair (decisão do dono, 25/12/2026).
 */
function mascararDadosPessoais(event: SentryNS.ErrorEvent): void {
  if (event.extra) event.extra = cortarObjetoCopiado(event.extra);
  if (event.transaction) event.transaction = mascararTexto(event.transaction);
  if (typeof event.message === 'string') event.message = mascararTexto(event.message);
  for (const exc of event.exception?.values ?? []) {
    if (typeof exc.value === 'string') exc.value = mascararTexto(exc.value);
    if (exc.mechanism?.data) {
      exc.mechanism.data = mascararValor(exc.mechanism.data);
    }
  }
  if (event.extra) event.extra = mascararValor(event.extra);
  if (event.contexts) event.contexts = mascararValor(event.contexts);
  if (event.tags) event.tags = mascararValor(event.tags);
  if (event.user) {
    // Só o identificador interno. Nome, e-mail e IP não saem.
    event.user = event.user.id === undefined ? {} : { id: event.user.id };
  }
  for (const bc of event.breadcrumbs ?? []) {
    if (typeof bc.message === 'string') bc.message = mascararTexto(bc.message);
    if (bc.data) bc.data = mascararValor(bc.data);
  }
}

/** Assinatura do evento para o teto por sessão: tipo + mensagem, sem pilha. */
function assinaturaDoEvento(event: SentryNS.ErrorEvent): string {
  const exc = event.exception?.values?.[0];
  return `${exc?.type ?? ''}|${exc?.value ?? event.message ?? ''}`.slice(0, 300);
}

const cabeNoTetoDaSessao = criarTetoPorSessao();

/**
 * `beforeSend` completo: limpa o evento e aplica o teto por carregamento de
 * página. Devolve `null` para descartar.
 */
export function prepararEvento(event: SentryNS.ErrorEvent): SentryNS.ErrorEvent | null {
  const limpo = scrubBeforeSend(event);
  return cabeNoTetoDaSessao(assinaturaDoEvento(limpo)) ? limpo : null;
}

/**
 * `beforeSend` do Sentry — remove headers sensíveis e params técnicos de
 * recovery antes do evento sair do browser. Exportado (não inline) para
 * ser testável isoladamente sem precisar mockar o SDK inteiro.
 */
export function scrubBeforeSend(event: SentryNS.ErrorEvent): SentryNS.ErrorEvent {
  mascararDadosPessoais(event);
  if (event.request?.headers) {
    delete (event.request.headers as Record<string, unknown>).authorization;
    delete (event.request.headers as Record<string, unknown>).cookie;
    // O endereço de origem pode levar busca ou código na query.
    Reflect.deleteProperty(event.request.headers, 'Referer');
  }
  if (event.request) {
    if (typeof event.request.url === 'string') {
      event.request.url = mascararTexto(scrubRecoveryParamsFromUrl(event.request.url));
    }
    if (typeof event.request.query_string === 'string') {
      event.request.query_string = scrubRecoveryParamsFromQueryString(event.request.query_string);
    }
  }
  if (Array.isArray(event.breadcrumbs)) {
    for (const bc of event.breadcrumbs) {
      const data = bc?.data as Record<string, unknown> | undefined;
      if (!data) continue;
      for (const key of ['to', 'from', 'url']) {
        if (typeof data[key] === 'string') {
          data[key] = scrubRecoveryParamsFromUrl(data[key] as string);
        }
      }
    }
  }
  return event;
}

export interface SentryConfigStatus {
  /** `true` quando o DSN existe e tem formato aceito pelo SDK. */
  configured: boolean;
  /** Por que o monitoramento está desligado. `null` quando configurado. */
  reason: 'invalid' | 'missing' | null;
}

/**
 * Estado da configuração do Sentry, legível pela UI.
 *
 * Sem isso, um DSN removido da Vercel desligava o monitoramento em produção
 * sem nenhum sinal na tela: o próprio app informa o estado em /admin/status.
 */
export function getSentryConfigStatus(): SentryConfigStatus {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn) return { configured: false, reason: 'missing' };
  if (!isValidSentryDsn(dsn)) return { configured: false, reason: 'invalid' };
  return { configured: true, reason: null };
}

/**
 * O túnel resolve o envio de eventos da tela: o host de ingest não libera CORS
 * para nenhuma origem, nem para preview *.vercel.app (medido em 01/01/2027).
 * Com o envio direto o erro da tela nunca chega ao painel.
 *
 * Em produção o túnel é a mesma origem (pi/monitoring.ts da Vercel). Em
 * desenvolvimento o Vite não serve pi/, então só se liga o túnel com
 * VITE_SENTRY_TUNNEL_URL apontando para uma função Vercel ativa (ex.: a URL
 * de preview). Sem essa variável o dev segue direto, como era antes.
 */
function resolverTunnelSentry(): string | undefined {
  if (import.meta.env.PROD) return '/api/monitoring';
  const url = (import.meta.env.VITE_SENTRY_TUNNEL_URL as string | undefined)?.trim();
  return url && /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app(?:\/|$)/i.test(url)
    ? url.replace(/\/$/, '') + '/api/monitoring'
    : undefined;
}

function shouldLoadSentry(): boolean {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  const status = getSentryConfigStatus();
  if (!dsn) {
    // Produção sem DSN = monitoramento cego. Antes isso era silencioso.
    if (import.meta.env.PROD) {
      logger.error(
        '[sentry] VITE_SENTRY_DSN ausente em produção — erros do app não serão monitorados.',
      );
    }
    return false;
  }
  if (!status.configured) {
    if (import.meta.env.DEV) {
      logger.warn(
        '[sentry] VITE_SENTRY_DSN tem formato inválido — Sentry não será inicializado. ' +
          'Formato esperado: https://<public_key>@<host>/<project_id> ' +
          '(public_key sem hífens — UUIDs do GlitchTip não são compatíveis com SDK Sentry 8.x). ' +
          'Regenere a Client Key no GlitchTip para obter uma chave alfanumérica compatível.',
      );
    }
    return false;
  }
  return true;
}

async function loadSentry(): Promise<SentryModule | null> {
  if (sentryRef) return sentryRef;
  if (loadingPromise) return loadingPromise;
  if (!shouldLoadSentry()) return null;

  loadingPromise = (async () => {
    try {
      const mod = await import('@sentry/react');
      sentryRef = mod;

      const dsn = import.meta.env.VITE_SENTRY_DSN as string;
      mod.init({
        dsn,
        environment:
          (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) || import.meta.env.MODE,
        // Release tag = commit SHA do Vercel — permite associar erro ao deploy
        release: (import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA as string | undefined) || undefined,
        // O host de erros não manda `Access-Control-Allow-Origin` para
        // www.promogifts.com.br: o envio direto morria em CORS e o monitoramento
        // ficava cego em produção. O envelope vai pela própria origem (api/monitoring.ts).
        //
        // Só em build de produção: `api/` é função Vercel e o dev server do Vite
        // não a serve (nenhum proxy/middleware em vite.config.ts), então apontar
        // o túnel em dev mandaria todo envelope para um 404 — pior que o envio
        // direto, que ao menos tenta. Em dev segue direto, como era antes.
        tunnel: resolverTunnelSentry(),
        tracesSampleRate: import.meta.env.PROD ? 0.1 : 0,
        // Sem gravação de tela: o Sentry é serviço externo e a regra da casa é
        // que nenhuma informação de pessoa sai do sistema (dono, 25/12/2026).
        // A integração de replay não é carregada; as taxas ficam em 0 por garantia.
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        // GUARD: a partir do SDK 11 a coleta vem LIGADA por padrão (IP do
        // usuário, cookies, cabeçalhos, corpo e query string das requisições).
        // Aqui cada categoria é desligada às claras. Não remover.
        dataCollection: {
          userInfo: false,
          cookies: false,
          // Só o navegador e o sistema de quem teve o erro (ajuda a reproduzir).
          httpHeaders: { allow: ['user-agent'] },
          httpBodies: [],
          urlQueryParams: false,
          graphQL: { document: false, variables: false },
          genAI: { inputs: false, outputs: false },
          mcp: { inputs: false, outputs: false },
          databaseQueryData: false,
          queues: false,
          stackFrameVariables: false,
        },
        integrations: [
          mod.browserTracingIntegration(),
          // Onda 5: captura console.error automaticamente
          // (logger.error → console.error → GlitchTip)
          mod.captureConsoleIntegration({ levels: ['error'] }),
        ],
        // Onda 5: ignorar ruído conhecido (não-bug nosso)
        ignoreErrors: [
          // Browser/extension noise
          'ResizeObserver loop limit exceeded',
          'ResizeObserver loop completed with undelivered notifications',
          'Non-Error promise rejection captured',
          // Network noise (oscilação de conexão dos vendedores)
          'Failed to fetch',
          'NetworkError when attempting to fetch resource',
          'Load failed',
          // Extension noise
          /extension:\/\//,
          /moz-extension:\/\//,
        ],
        // Erro que nasce em extensão do navegador não é defeito nosso.
        denyUrls: [
          /^chrome-extension:\/\//,
          /^moz-extension:\/\//,
          /^safari(-web)?-extension:\/\//,
        ],
        beforeSend: prepararEvento,
        // Spans de desempenho não passam pelo beforeSend: limpeza própria.
        beforeSendSpan: (span) => limparSpan(span),
        beforeBreadcrumb(breadcrumb) {
          if (typeof breadcrumb.message === 'string') {
            const texto = breadcrumb.category?.startsWith('ui.')
              ? semTextoDeTela(breadcrumb.message)
              : breadcrumb.message;
            breadcrumb.message = mascararTexto(texto);
          }
          // Chamada ao banco leva o filtro na query (`?nome=ilike.*maria*`).
          if (
            (breadcrumb.category === 'fetch' || breadcrumb.category === 'xhr') &&
            typeof breadcrumb.data?.url === 'string'
          ) {
            breadcrumb.data.url = semQueryString(breadcrumb.data.url);
          }
          return breadcrumb;
        },
      });
      initialized = true;

      // Flush user e buffer
      if (bufferedUser !== undefined) {
        mod.setUser(bufferedUser);
      }
      while (ERROR_BUFFER.length) {
        const item = ERROR_BUFFER.shift();
        if (!item) break;
        mod.captureException(item.error, { extra: item.context });
      }
      while (MESSAGE_BUFFER.length) {
        const item = MESSAGE_BUFFER.shift();
        if (!item) break;
        sendMessageNow(mod, item);
      }
      return mod;
    } catch {
      // Falha em carregar — bloqueia novas tentativas para não thrashear
      return null;
    }
  })();

  return loadingPromise;
}

/**
 * Agenda o carregamento do Sentry após idle (ou 3s).
 * Idempotente: chamadas múltiplas não duplicam o load.
 */
export function initSentry(): void {
  if (initialized || loadingPromise) return;
  if (!shouldLoadSentry()) return;

  const trigger = () => {
    void loadSentry();
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (
      window as Window & {
        requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void;
      }
    ).requestIdleCallback(trigger, { timeout: 3000 });
  } else {
    setTimeout(trigger, 3000);
  }
}

export function captureException(error: Error, context?: Record<string, unknown>): void {
  if (!shouldLoadSentry()) return;
  if (sentryRef && initialized) {
    sentryRef.captureException(error, { extra: context });
    return;
  }
  // Buffer com cap para não vazar memória
  if (ERROR_BUFFER.length < BUFFER_MAX) {
    ERROR_BUFFER.push({ error, context });
  }
  // Garante que o load foi agendado (caso initSentry não tenha rodado ainda)
  void loadSentry();
}

export function setSentryUser(user: { id: string; email?: string } | null): void {
  if (!shouldLoadSentry()) return;
  // Só o identificador interno sai; e-mail fica no sistema.
  const semEmail = user ? { id: user.id } : null;
  if (sentryRef && initialized) {
    sentryRef.setUser(semEmail);
  } else {
    bufferedUser = semEmail;
    void loadSentry();
  }
}

/**
 * Re-export do ErrorBoundary do Sentry (apenas após o load assíncrono).
 * Não use diretamente — em produção, prefira `EnhancedErrorBoundary` em src/main.tsx
 * que funciona desde o paint inicial.
 */
export function getSentryErrorBoundary(): typeof SentryNS.ErrorBoundary | null {
  return sentryRef?.ErrorBoundary ?? null;
}

/**
 * Envia uma mensagem informativa/aviso ao Sentry (breadcrumb-like). Usado por
 * `navigationMetrics` para reportar Web Vitals com tags de rota/device.
 * Mensagens emitidas antes do Sentry carregar ficam em MESSAGE_BUFFER (cap
 * BUFFER_MAX) e são flushadas quando o init termina — sem isso as métricas
 * de boot se perdiam silenciosamente.
 */
export function captureMessage(
  message: string,
  level: 'error' | 'info' | 'warning' = 'info',
  tagsAndExtras?: Record<string, unknown>,
): void {
  if (!shouldLoadSentry()) return;
  if (!sentryRef || !initialized) {
    if (MESSAGE_BUFFER.length < BUFFER_MAX) {
      MESSAGE_BUFFER.push({ message, level, tagsAndExtras });
    }
    void loadSentry();
    return;
  }
  sendMessageNow(sentryRef, { message, level, tagsAndExtras });
}
