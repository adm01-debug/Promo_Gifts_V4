/**
 * check-login — Edge Function pública (verify_jwt: false)
 *
 * Chamada ANTES de supabase.auth.signIn() para verificar se
 * o login deve ser permitido segundo as regras de
 * access_security_settings (IP whitelist, city whitelist, lockout).
 *
 * Delega toda a lógica para fn_check_login_allowed() no Postgres
 * (SECURITY DEFINER — acessa access_security_settings mesmo sem JWT).
 *
 * POST /functions/v1/check-login
 * Body: { email: string, turnstile_token?: string }
 *   `turnstile_token` é obrigatório quando a edge tem TURNSTILE_SECRET_KEY.
 * Response 200: { allowed: true,  reason: 'allowed', ... }
 * Response 403: { allowed: false, reason: string, blocked_until?: string }
 *   Recusas do Turnstile: 'turnstile_required' (sem token), 'turnstile_failed'
 *   (token recusado) e 'turnstile_unavailable' (verificador fora do ar).
 *   Sem conferir as regras: 'security_check_unavailable' e 'internal_error_fail_closed'.
 *
 * Implantada em 2026-06-15 como Peça 4 do enforcement de segurança.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { buildPublicCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { CheckLoginBodySchema } from '../_shared/contracts/schemas/check-login.ts';
import { compatErrorResponse, parseJsonBody } from '../_shared/contracts/legacy-compat.ts';
import { zodErrorToFieldIssues } from '../_shared/contracts/errors.ts';
import { enforcePublicRateLimit } from '../_shared/rate-limit-guard.ts';
import { getRealClientIp } from '../_shared/client-ip.ts';

const CORS = buildPublicCorsHeaders({ allowMethods: 'POST, OPTIONS' });

// ── Cloudflare Turnstile — anti-bot no login ───────────────────────
// Enforcement é controlado pela presença de TURNSTILE_SECRET_KEY nos secrets
// da edge: com secret configurada, o body PRECISA trazer turnstile_token
// válido (cliente envia quando VITE_TURNSTILE_SITE_KEY renderiza o widget).
// Sem secret → verificação desligada (feature inerte).
type TurnstileResult = 'passed' | 'failed' | 'unreachable';

async function verifyTurnstile(token: string, ip: string, secret: string): Promise<TurnstileResult> {
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }).toString(),
      // 5s: sem timeout próprio, um siteverify pendurado segura a invocação
      // da edge até o limite da plataforma, consumindo capacidade.
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return 'unreachable';
    const data = (await res.json()) as { success?: boolean };
    return data?.success === true ? 'passed' : 'failed';
  } catch {
    return 'unreachable';
  }
}

// O lockout é por (e-mail, IP): precisa ser o MESMO IP que log-login-attempt grava.
function extractIP(req: Request): string {
  return getRealClientIp(req) ?? 'unknown';
}

Deno.serve(async (req: Request) => {
  const __reqId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: 'check-login', requestId: __reqId, req });
  log.info('request_start');
  const preflight = handleCorsPreflight(req, { public: true });
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'method_not_allowed' }),
      { status: 405, headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  }

  // Rajada por IP: o lockout de fn_check_login_allowed é por e-mail e cada
  // chamada é uma consulta ao banco, então nada impede um anônimo de varrer
  // e-mails nesta edge. 60/min por IP cobre escritório atrás de NAT e corta
  // rajada automatizada; o guard falha aberto se a RPC cair.
  const limited = await enforcePublicRateLimit(req, {
    endpoint: 'check-login',
    maxRequests: 60,
    windowSeconds: 60,
    blockSeconds: 120,
  });
  if (limited) return limited;

  try {
    // `error: 'invalid_email'` segue no corpo: é o que os clientes antigos leem.
    const legacy = { error: 'invalid_email' };
    const read = parseJsonBody(await req.text().catch(() => ''));
    if (!read.ok) return compatErrorResponse(read.code, CORS, legacy);
    const parsed = CheckLoginBodySchema.safeParse(read.body);
    if (!parsed.success) {
      return compatErrorResponse(
        'validation_failed', CORS, legacy, zodErrorToFieldIssues(parsed.error),
      );
    }
    const body = parsed.data;
    const email = body.email;
    // City MUST come from a trusted Cloudflare-proxied header — never from client body.
    // cf-ray alone is NOT sufficient: any caller can forge arbitrary headers on direct
    // Supabase URL calls, including cf-ray and cf-ipcity.
    // Guard: verify a pre-shared secret that Cloudflare Transform Rules inject as
    // X-Cf-Origin-Secret. Only when this secret matches CF_ORIGIN_SECRET (Supabase
    // Edge Function secret) do we trust cf-ipcity as Cloudflare-authoritative.
    // Without a matching secret, city = null — fn_check_login_allowed fails-closed
    // when city_whitelist_enabled=true, blocking the login from an unknown city.
    // Ops: set CF_ORIGIN_SECRET in Supabase secrets and configure Cloudflare Transform
    // Rule to inject X-Cf-Origin-Secret on every request to this function.
    const CF_ORIGIN_SECRET = Deno.env.get('CF_ORIGIN_SECRET') ?? null;
    const cfOriginSecret   = req.headers.get('x-cf-origin-secret');
    const isTrustedOrigin  = CF_ORIGIN_SECRET !== null && CF_ORIGIN_SECRET !== '' && cfOriginSecret !== null && cfOriginSecret !== '' && cfOriginSecret === CF_ORIGIN_SECRET;
    const city             = isTrustedOrigin ? (req.headers.get('cf-ipcity') ?? null) : null;
    const ipAddress  = extractIP(req);
    const userAgent  = req.headers.get('user-agent') ?? null;

    // Turnstile: secret configurada → token obrigatório e válido.
    // 'turnstile_unavailable' é tratado como falha operacional (fail-open) pelo
    // cliente — não bloqueia logins por indisponibilidade do verificador.
    const TURNSTILE_SECRET = Deno.env.get('TURNSTILE_SECRET_KEY') ?? '';
    if (TURNSTILE_SECRET) {
      const turnstileToken = body.turnstile_token ?? '';
      const turnstile: TurnstileResult = turnstileToken
        ? await verifyTurnstile(turnstileToken, ipAddress, TURNSTILE_SECRET)
        : 'failed';
      if (turnstile !== 'passed') {
        const reason = !turnstileToken
          ? 'turnstile_required'
          : turnstile === 'unreachable'
            ? 'turnstile_unavailable'
            : 'turnstile_failed';
        return new Response(
          JSON.stringify({ allowed: false, reason }),
          { status: 403, headers: { ...CORS, 'Content-Type': 'application/json', 'X-Request-Id': __reqId } }
        );
      }
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false } }
    );

    const { data, error } = await supabase.rpc('fn_check_login_allowed', {
      p_email:      email,
      p_ip_address: ipAddress,
      p_city:       city,
      p_user_agent: userAgent,
    });

    if (error) {
      console.error('[check-login] RPC error:', error.message);
      return new Response(
        JSON.stringify({ allowed: false, reason: 'security_check_unavailable' }),
        { status: 403, headers: { ...CORS, 'Content-Type': 'application/json' } }
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    const allowed = row?.allowed ?? false;

    return new Response(
      JSON.stringify({
        allowed,
        reason:        row?.reason        ?? 'unknown',
        blocked_until: row?.blocked_until ?? null,
        // check_details NÃO é repassado: o blob interno (settings_source,
        // contadores, whitelist hits) vazava o estado do lockout para o
        // chamador anônimo. Segue registrado em access_blocked_log.
      }),
      { status: allowed ? 200 : 403, headers: { ...CORS, 'Content-Type': 'application/json' } }
    );

  } catch (err) {
    console.error('[check-login] unhandled error:', err);
    return new Response(
      JSON.stringify({ allowed: false, reason: 'internal_error_fail_closed' }),
      { status: 403, headers: { ...CORS, 'Content-Type': 'application/json', 'X-Request-Id': __reqId } }
    );
  }
});
