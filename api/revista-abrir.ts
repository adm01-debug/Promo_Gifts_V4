/**
 * POST /api/revista-abrir — registra a abertura de um link de revista por cliente.
 *
 * Por que passa pela Vercel: só aqui chegam a cidade/UF/país do leitor (cabeçalhos
 * x-vercel-ip-*) e o IP real. O navegador chama esta rota; ela repassa para a RPC
 * pública `magazine_recipient_open` (migration 20261223150000) com a chave publicável
 * e devolve o token público da revista + o id da abertura (para o progresso de página).
 */

const CANONICAL_PROJECT_ID = 'doufsxqlfjyuvxuezpln';
const CANONICAL_SUPABASE_URL = `https://${CANONICAL_PROJECT_ID}.supabase.co`;
const RPC_PATH = '/rest/v1/rpc/magazine_recipient_open';
const TIMEOUT_MS = 5_000;
const CODE_RE = /^[a-z0-9]{10}$/;
const SLUG_RE = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  end(): void;
}

export type DeviceType = 'celular' | 'tablet' | 'computador' | 'desconhecido';

export interface ParsedUserAgent {
  deviceType: DeviceType;
  browser: string | null;
  os: string | null;
}

export function parseUserAgent(ua: string | null | undefined): ParsedUserAgent {
  const s = ua ?? '';
  let deviceType: DeviceType = 'desconhecido';
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(s)) deviceType = 'tablet';
  else if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(s)) deviceType = 'celular';
  else if (/Windows NT|Macintosh|X11|CrOS|Linux x86_64/i.test(s)) deviceType = 'computador';

  let browser: string | null = null;
  if (/Instagram/i.test(s)) browser = 'Instagram';
  else if (/FBAN|FBAV/i.test(s)) browser = 'Facebook';
  else if (/Edg\//.test(s)) browser = 'Edge';
  else if (/OPR\//.test(s)) browser = 'Opera';
  else if (/SamsungBrowser/.test(s)) browser = 'Samsung Internet';
  else if (/CriOS|Chrome\//.test(s)) browser = 'Chrome';
  else if (/FxiOS|Firefox\//.test(s)) browser = 'Firefox';
  else if (/Safari\//.test(s)) browser = 'Safari';

  let os: string | null = null;
  if (/iPhone|iPad|iPod/.test(s)) os = 'iOS';
  else if (/Android/.test(s)) os = 'Android';
  else if (/Windows/.test(s)) os = 'Windows';
  else if (/CrOS/.test(s)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/.test(s)) os = 'macOS';
  else if (/Linux/.test(s)) os = 'Linux';

  return { deviceType, browser, os };
}

function header(req: ApiRequest, name: string): string | null {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && value.trim() !== '' ? value.trim() : null;
}

function decodeHeader(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function clientIp(req: ApiRequest): string | null {
  const real = header(req, 'x-real-ip');
  if (real) return real;
  const forwarded = header(req, 'x-forwarded-for');
  return forwarded ? forwarded.split(',')[0].trim() || null : null;
}

function refererHost(req: ApiRequest, fromBody: unknown): string | null {
  const candidate = typeof fromBody === 'string' && fromBody ? fromBody : header(req, 'referer');
  if (!candidate) return null;
  try {
    return new URL(candidate).host || null;
  } catch {
    return null;
  }
}

function readBody(body: unknown): Record<string, unknown> {
  if (typeof body === 'string') {
    try {
      const parsed: unknown = JSON.parse(body);
      return parsed && typeof parsed === 'object' ? { ...parsed } : {};
    } catch {
      return {};
    }
  }
  return body && typeof body === 'object' ? { ...body } : {};
}

function asText(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, max) : null;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ status: 'method_not_allowed' });
    return;
  }

  const body = readBody(req.body);
  // Valida o texto inteiro (sem cortar antes): código de 11 caracteres é inválido.
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const slug = typeof body.slug === 'string' && body.slug.trim() !== '' ? body.slug.trim() : null;
  if (!CODE_RE.test(code) || (slug !== null && !SLUG_RE.test(slug))) {
    res.status(404).json({ status: 'invalid' });
    return;
  }

  const supabaseUrl = (process.env.VITE_SUPABASE_URL || CANONICAL_SUPABASE_URL).replace(/\/$/, '');
  const key = (process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (supabaseUrl !== CANONICAL_SUPABASE_URL || !key) {
    res.status(503).json({ status: 'not_configured' });
    return;
  }

  const ua = header(req, 'user-agent');
  const parsedUa = parseUserAgent(ua);
  const payload = {
    p_code: code,
    p_slug: slug,
    p_device_fp: asText(body.fp, 128),
    p_ip: clientIp(req),
    p_user_agent: ua ? ua.slice(0, 500) : null,
    p_device_type: parsedUa.deviceType,
    p_browser: parsedUa.browser,
    p_os: parsedUa.os,
    p_city: decodeHeader(header(req, 'x-vercel-ip-city')),
    p_region: decodeHeader(header(req, 'x-vercel-ip-country-region')),
    p_country: header(req, 'x-vercel-ip-country'),
    p_referer_host: refererHost(req, body.referrer),
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${supabaseUrl}${RPC_PATH}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      res.status(502).json({ status: 'upstream_error', http_status: response.status });
      return;
    }
    const result: unknown = await response.json();
    const data: Record<string, unknown> = result && typeof result === 'object' ? { ...result } : {};
    const status = typeof data.status === 'string' ? data.status : 'invalid';
    if (status !== 'ok' || typeof data.public_token !== 'string') {
      res.status(status === 'unavailable' ? 410 : 404).json({ status });
      return;
    }
    res.status(200).json({
      status: 'ok',
      publicToken: data.public_token,
      openId: typeof data.open_id === 'string' ? data.open_id : null,
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError';
    res.status(timedOut ? 504 : 502).json({ status: timedOut ? 'timeout' : 'unreachable' });
  } finally {
    clearTimeout(timeout);
  }
}
