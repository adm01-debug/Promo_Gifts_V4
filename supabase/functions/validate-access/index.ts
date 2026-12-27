import { getRealClientIp } from "../_shared/client-ip.ts";
import { getCorsHeaders, handleCorsPreflightIfNeeded } from '../_shared/cors.ts';
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { countryAllowed, ipAllowed, parseGeoBlocking } from '../_shared/access-rules.ts';
import { z } from "npm:zod@3.23.8";
import {
  invalidJsonResponse,
  missingBodyResponse,
  validationErrorResponse,
} from '../_shared/contracts/errors.ts';

const AccessBodySchema = z.object({
  ip: z.string().max(45).optional(),
  userAgent: z.string().max(512).optional(),
}).passthrough();
// CORS headers are now dynamic — use getCorsHeaders(req) inside the handler
// See _shared/cors.ts for the centralized configuration

interface GeoInfo {
  ip: string;
  city: string;
  region: string;
  country: string;
  org: string;
}

async function getGeoInfo(ip: string): Promise<GeoInfo | null> {
  try {
    // Usa ip-api.com (gratuito para uso não-comercial, 45 req/min)
    const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,city,regionName,countryCode,org,query`);
    const data = await response.json();

    if (data.status === "success") {
      return {
        ip: data.query || ip,
        city: data.city || "Desconhecida",
        region: data.regionName || "",
        country: data.countryCode || "",
        org: data.org || "",
      };
    }
    return null;
  } catch (e) {
    console.error("Erro ao buscar geolocalização:", e);
    return null;
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Autenticar o usuário
    const authHeader = req.headers.get("Authorization");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

    // System/Service bypass: only allowed if it's explicitly internal via header
    const isServiceKey = token === serviceKey || (token?.startsWith("sb_") && serviceKey.startsWith("sb_") && token === serviceKey);
    
    if (token && isServiceKey) {
      // SEC-001: Para evitar que a service_role seja usada indevidamente em endpoints públicos,
      // exigimos o cabeçalho X-Internal-Call: true. Isso garante que testes que tentam
      // usar service_role sem o flag recebam 401, mantendo a consistência da auditoria.
      const isInternal = req.headers.get("X-Internal-Call") === "true";
      
      if (!isInternal) {
        console.warn(`[validate-access] Bloqueada tentativa de service_role sem X-Internal-Call`);
        return new Response(
          JSON.stringify({ 
            error: "unauthorized_service_role", 
            message: "Internal flag required for service_role bypass. Access denied.",
            allowed: false 
          }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({ allowed: true, reason: "service_role_bypass", internal: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!token) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader! } } },
    );

    const { data: { user }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Token inválido" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const userEmail = user.email || "";

    // Obter e validar body da request.
    // Forma do body é estrita (JSON objeto, não vazio) — payload malformado vira
    // 400/422 no envelope canônico em vez de ser silenciosamente ignorado (200).
    // Os CAMPOS (ip/userAgent) continuam tolerantes: o cliente falha aberto em
    // qualquer erro, então um 4xx por UA longo demais desligaria a checagem de IP.
    const rawText = await req.text().catch(() => "");
    if (!rawText.trim()) return missingBodyResponse({ corsHeaders });
    let rawBody: unknown;
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      return invalidJsonResponse({ corsHeaders });
    }
    if (rawBody === null || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return validationErrorResponse(
        [{ path: "$", message: "Body must be a JSON object.", code: "invalid_type" }],
        { corsHeaders },
      );
    }
    const parsedBody = AccessBodySchema.safeParse(rawBody);
    const body = parsedBody.success ? parsedBody.data : {};
    // IP vem SÓ dos headers da conexão — body.ip era forjável (Onda 5).
    const clientIp = getRealClientIp(req) ?? "unknown";
    const userAgent = body.userAgent || req.headers.get("user-agent") || "";

    const blocked = async (reason: string, details: Record<string, unknown> = {}, geo?: GeoInfo) => {
      const { error: blockLogError } = await supabaseAdmin.from("access_blocked_log").insert({
        email: userEmail,
        ip_address: clientIp,
        city: geo?.city,
        state: geo?.region,
        country: geo?.country,
        block_reason: reason,
        user_agent: userAgent,
      });
      if (blockLogError) console.error("[validate-access] access_blocked_log insert failed:", blockLogError.message);
      return new Response(
        JSON.stringify({ allowed: false, reason, details }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    };

    // ============ IP PERMITIDO DA PRÓPRIA PESSOA ============
    // Cadastrado em Segurança > IPs (user_ip_allowlist). Vale mesmo sem as travas gerais.
    const { data: ownIps, error: ownIpsError } = await supabaseAdmin
      .from("user_ip_allowlist")
      .select("ip_address")
      .eq("user_id", user.id)
      .eq("is_active", true);
    if (ownIpsError) console.error("[validate-access] user_ip_allowlist:", ownIpsError.message);
    if (!ipAllowed((ownIps ?? []).map((r) => String(r.ip_address)), clientIp)) {
      return await blocked("user_ip_not_allowed");
    }

    // ============ PAÍS ============
    // Segurança > Países (security_settings.geo_blocking + geo_allowed_countries).
    let geoLookup: Promise<GeoInfo | null> | null = null;
    const lookupGeo = () => (geoLookup ??= getGeoInfo(clientIp));
    const { data: geoSetting } = await supabaseAdmin
      .from("security_settings")
      .select("setting_value")
      .eq("setting_key", "geo_blocking")
      .maybeSingle();
    const geoBlocking = parseGeoBlocking(geoSetting?.setting_value);
    if (geoBlocking.enabled) {
      const { data: countries } = await supabaseAdmin
        .from("geo_allowed_countries")
        .select("country_code")
        .eq("is_active", true);
      // País não identificado (serviço de localização fora) não barra: igual à trava de cidade.
      const geo = await lookupGeo();
      if (geo?.country && !countryAllowed(geoBlocking, (countries ?? []).map((c) => String(c.country_code)), geo.country)) {
        return await blocked("country_not_allowed", { detected_country: geo.country }, geo);
      }
    }

    // Buscar configurações de segurança
    const { data: settings } = await supabaseAdmin
      .from("access_security_settings")
      .select("*")
      .limit(1)
      .single();

    if (!settings) {
      // Sem configurações = acesso livre
      return new Response(
        JSON.stringify({ allowed: true, reason: "no_settings" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const results: { allowed: boolean; reason: string; details?: Record<string, unknown> } = {
      allowed: true,
      reason: "ok",
    };

    // ============ VERIFICAÇÃO DE IP ============
    if (settings.ip_whitelist_enabled) {
      const { data: allowedIps } = await supabaseAdmin
        .from("ip_whitelist")
        .select("ip_address, label")
        .eq("is_active", true);

      const ipList = (allowedIps || []).map((r) => r.ip_address);

      if (!ipAllowed(ipList, clientIp)) {
        results.allowed = false;
        results.reason = "ip_not_whitelisted";

        // Logar tentativa bloqueada
        const { error: blockLogError } = await supabaseAdmin.from("access_blocked_log").insert({
          email: userEmail,
          ip_address: clientIp,
          block_reason: "ip_not_whitelisted",
          user_agent: userAgent,
        });
        if (blockLogError) console.error("[validate-access] access_blocked_log insert failed:", blockLogError.message);
      }
    }

    // ============ VERIFICAÇÃO DE CIDADE ============
    if (settings.city_whitelist_enabled && results.allowed) {
      // Buscar geolocalização do IP
      const geo = await lookupGeo();

      if (geo) {
        const { data: allowedCities } = await supabaseAdmin
          .from("city_whitelist")
          .select("city_name, state, country_code")
          .eq("is_active", true);

        const cityList = allowedCities || [];

        if (cityList.length > 0) {
          // Match por cidade (case insensitive) + estado opcional
          const isAllowed = cityList.some((c) => {
            const cityMatch = c.city_name.toLowerCase() === geo.city.toLowerCase();
            const stateMatch = !c.state || c.state.toLowerCase() === geo.region.toLowerCase();
            const countryMatch = c.country_code.toLowerCase() === geo.country.toLowerCase();
            return cityMatch && stateMatch && countryMatch;
          });

          if (!isAllowed) {
            results.allowed = false;
            results.reason = "city_not_whitelisted";
            results.details = {
              detected_city: geo.city,
              detected_state: geo.region,
              detected_country: geo.country,
            };

            // Logar tentativa bloqueada
            const { error: blockLogError } = await supabaseAdmin.from("access_blocked_log").insert({
              email: userEmail,
              ip_address: clientIp,
              city: geo.city,
              state: geo.region,
              country: geo.country,
              block_reason: "city_not_whitelisted",
              user_agent: userAgent,
            });
            if (blockLogError) console.error("[validate-access] access_blocked_log insert failed:", blockLogError.message);
          }
        }
      }
    }

    // ============ VERIFICAÇÃO DE TENTATIVAS FALHADAS ============
    if (settings.max_failed_attempts > 0) {
      const lockoutTime = new Date(Date.now() - settings.lockout_duration_minutes * 60 * 1000).toISOString();

      // Mesma regra de fn_check_login_allowed: conta por (e-mail, IP) e só depois do
      // último acesso verificado. Só por IP, o erro de um colega barraria o escritório.
      const attemptEmail = userEmail.toLowerCase();
      const { data: lastSuccess } = await supabaseAdmin
        .from("login_attempts")
        .select("created_at")
        .eq("email", attemptEmail)
        .eq("ip_address", clientIp)
        .eq("success", true)
        .eq("verified", true)
        .gte("created_at", lockoutTime)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { count } = await supabaseAdmin
        .from("login_attempts")
        .select("*", { count: "exact", head: true })
        .eq("email", attemptEmail)
        .eq("ip_address", clientIp)
        .eq("success", false)
        .gt("created_at", lastSuccess?.created_at ?? lockoutTime);

      if ((count || 0) >= settings.max_failed_attempts) {
        results.allowed = false;
        results.reason = "too_many_attempts";
        results.details = {
          attempts: count,
          lockout_minutes: settings.lockout_duration_minutes,
        };
      }
    }

    console.log(`Access check for ${userEmail} from ${clientIp}: ${results.allowed ? "ALLOWED" : "BLOCKED"} (${results.reason})`);

    return new Response(
      JSON.stringify(results),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Erro na validação de acesso:", error);
    return new Response(
      JSON.stringify({ error: "Erro interno", allowed: true }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
