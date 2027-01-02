/**
 * O host de ingest do Sentry não libera CORS para nenhuma origem do navegador —
 * nem para preview `*.vercel.app` (medido em 01/01/2027: POST real do browser
 * recebe "No 'Access-Control-Allow-Origin' header"). Por isso o túnel é a
 * única via de envio do erro da tela.
 *
 * Em produção o túnel é a mesma origem (`/api/monitoring`). Em desenvolvimento o
 * Vite não serve `api/`, então o túnel só se liga com `VITE_SENTRY_TUNNEL_URL`
 * apontando para uma função Vercel ativa (ex.: URL de preview); a URL sofre
 * append de `/api/monitoring`.
 */
export interface TunnelSentryEnv {
  PROD?: boolean;
  VITE_SENTRY_TUNNEL_URL?: string;
}

const BASE_VERCEL = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app\/?$/i;

export function resolverTunnelSentry(env: TunnelSentryEnv): string | undefined {
  if (env.PROD) return '/api/monitoring';
  const bruto = (env.VITE_SENTRY_TUNNEL_URL || '').trim();
  if (!bruto) return undefined;
  const comEsquema = /^https?:\/\//i.test(bruto) ? bruto : `https://${bruto}`;
  if (!BASE_VERCEL.test(comEsquema)) return undefined;
  return `${comEsquema.replace(/\/$/, '')}/api/monitoring`;
}