/**
 * Origem de onde os eventos da tela saem, para o cabeçalho `referer` do envio.
 *
 * O host de ingest do Sentry só aceita envelope de origem publicada: sem
 * `referer` de `*.vercel.app` ele responde 403 `with_reason: Cors` e o erro da
 * tela nunca chega ao painel. O túnel (`/api/monitoring`) cobre a produção;
 * este valor cobre o envio direto em ambiente de teste, sem tocar em produção
 * (lá o túnel manda e a opção fica desligada).
 *
 * Lê o env do Vite por injeção para poder ser testado sem módulo real.
 */
export interface OrigemSentryEnv {
  VITE_SENTRY_VERCEL_URL?: string;
  VITE_VERCEL_URL?: string;
  VITE_SENTRY_TESTE_URL?: string;
}

const PADRAO_VERCEL = /^https?:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app(?::\d+)?\/?$/i;

/** Devolve a origem (`https://host`) a usar no `referer`, ou `null` se não houver. */
export function montarOrigemSentryVercel(env: OrigemSentryEnv): string | null {
  const bruto =
    (env.VITE_VERCEL_URL || '').trim() ||
    (env.VITE_SENTRY_VERCEL_URL || '').trim() ||
    (env.VITE_SENTRY_TESTE_URL || '').trim();
  if (!bruto) return null;
  const comEsquema = /^https?:\/\//i.test(bruto) ? bruto : `https://${bruto}`;
  if (!PADRAO_VERCEL.test(comEsquema)) return null;
  try {
    return new URL(comEsquema).origin;
  } catch {
    return null;
  }
}