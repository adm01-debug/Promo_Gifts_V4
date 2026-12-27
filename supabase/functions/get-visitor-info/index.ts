import { getRealClientIp } from '../_shared/client-ip.ts';
import { safeErrorResponse } from '../_shared/error-response.ts';
import { ipGeoUrl, parseIpGeo } from '../_shared/ip-geo.ts';
import { publicCorsHeaders } from '../_shared/cors.ts';
import { runBotProtection } from '../_shared/bot-protection.ts';
import { fetchWithBreaker } from '../_shared/external-fetch.ts';

// E097: validar IPv4 e IPv6 antes de interpolar na URL
const IPV4_RE = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/;
const IPV6_RE = /^[0-9a-fA-F:]{2,39}$/;

function isValidIp(ip: string): boolean {
  return IPV4_RE.test(ip) || IPV6_RE.test(ip);
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: publicCorsHeaders });
  }

  const headers = { ...publicCorsHeaders, 'Content-Type': 'application/json' };

  const botResult = await runBotProtection(
    req,
    { endpoint: 'get-visitor-info', maxRequests: 30, windowSeconds: 60 },
    publicCorsHeaders,
  );
  if (!botResult.allowed) return botResult.blockResponse!;

  try {
    const ip = getRealClientIp(req);

    // E097: validar IP antes de interpolar na URL — IP inválido → 400
    if (ip && ip !== 'unknown' && !isValidIp(ip)) {
      return new Response(JSON.stringify({ error: 'IP inválido' }), { status: 400, headers });
    }

    let city: string | null = null;
    let countryCode: string | null = null;

    // Server-side geolocation lookup via HTTPS (E097: trocar http:// → https://)
    if (ip && ip !== 'unknown') {
      try {
        // E097: fetchWithBreaker para registrar falhas no circuit breaker
        const geoRes = await fetchWithBreaker('ip-geo', ipGeoUrl(ip));
        if (geoRes.ok) {
          const geo = parseIpGeo(await geoRes.json(), ip);
          city = geo?.city ?? null;
          countryCode = geo?.country ?? null;
        }
      } catch {
        // Geo lookup failed, still return IP
      }
    }

    return new Response(
      JSON.stringify({ ip, city, country_code: countryCode }),
      { status: 200, headers }
    );
  } catch (error: unknown) {
    return safeErrorResponse(error, { corsHeaders: headers, req, publicMessage: 'internal_error', logLabel: '[get-visitor-info]' });
  }
});
