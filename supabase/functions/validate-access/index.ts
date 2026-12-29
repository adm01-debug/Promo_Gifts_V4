import { getRealClientIp } from "../_shared/client-ip.ts";
import { getCorsHeaders, handleCorsPreflightIfNeeded } from '../_shared/cors.ts';
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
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

/** Casa o IP com uma entrada da lista, aceitando CIDR (`a.b.c.0/24`, `/16`, `/32`). */
function ipMatchesEntry(clientIp: string, entry: string): boolean {
  const rule = entry.trim();
  if (!rule) return false;
  if (!rule.includes("/")) return rule === clientIp;
  const [base, rawBits] = rule.split("/");
  const bits = Number.parseInt(rawBits, 10);
  if (!Number.isFinite(bits) || bits < 0 || bits > 128) return false;
  if (base.includes(":") || clientIp.includes(":")) {
    // IPv6: compara os `bits` primeiros bits.
    const toBits = (addr: string) => {
      const full = addr.split("%")[0];
      const parts = full.split("::");
      const head = parts[0] ? parts[0].split(":") : [];
      const tail = parts[1] ? parts[1].split(":") : [];
      const missing = 8 - head.length - tail.length;
      const groups = [...head, ...Array(Math.max(missing, 0)).fill("0"), ...tail];
      return groups.map((g) => Number.parseInt(g || "0", 16).toString(2).padStart(16, "0")).join("");
    };
    const a = toBits(base), b = toBits(clientIp);
    return a.length === b.length && a.slice(0, bits) === b.slice(0, bits);
  }
  const baseOctets = base.split(".").map((o) => Number.parseInt(o, 10));
  const ipOctets = clientIp.split(".").map((o) => Number.parseInt(o, 10));
  if (baseOctets.length !== 4 || ipOctets.length !== 4) return false;
  if ([...baseOctets, ...ipOctets].some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return false;
  const toInt = (o: number[]) => ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0;
  if (bits === 0) return true;
  const mask = bits >= 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
  return (toInt(baseOctets) & mask) === (toInt(ipOctets) & mask);
}

/**
 * Lista de IPs da própria pessoa (`user_ip_allowlist`). Quando o usuário tem
 * entradas ativas, só entra dos IPs cadastrados — é a trava mais próxima que
 * o admin de segurança oferece na tela "Meus IPs permitidos".
 */
async function checkOwnIpAllowlist(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  userId: string,
  clientIp: string,
): Promise<{ blocked: boolean; allowedCount: number }> {
  const { data, error } = await supabaseAdmin
    .from("user_ip_allowlist")
    .select("ip_address")
    .eq("user_id", userId);
  if (error) {
    console.error("[validate-access] user_ip_allowlist read failed:", error.message);
    return { blocked: false, allowedCount: 0 };
  }
  const rows: unknown[] = Array.isArray(data) ? data : [];
  const entries = rows
    .map((r) => (r && typeof r === "object" && typeof (r as Record<string, unknown>).ip_address === "string"
      ? String((r as Record<string, unknown>).ip_address)
      : null))
    .filter((v): v is string => !!v);
  if (entries.length === 0) return { blocked: false, allowedCount: 0 };
  return { blocked: !entries.some((entry) => ipMatchesEntry(clientIp, entry)), allowedCount: entries.length };
}

/**
 * Bloqueio geográfico (`security_settings.setting_key = 'geo_blocking'` +
 * `geo_allowed_countries`). Sem localização conhecida não barra: derrubar o
 * login por falha do provedor de geo seria pior que permitir.
 */
async function checkCountryAllowlist(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  clientIp: string,
): Promise<{ blocked: boolean; geo: GeoInfo | null }> {
  const { data: settingRows, error: settingError } = await supabaseAdmin
    .from("security_settings")
    .select("setting_value")
    .eq("setting_key", "geo_blocking");
  if (settingError) {
    console.error("[validate-access] security_settings read failed:", settingError.message);
    return { blocked: false, geo: null };
  }
  // A linha de `security_settings` guarda o JSON em `setting_value`; leituras já
  // desembrulhadas (uma linha crua do JSONB) também são aceitas.
  const row = Array.isArray(settingRows) ? settingRows[0] : null;
  const raw: unknown = row && typeof row === "object" && "setting_value" in row ? row.setting_value : row;
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  if (!value || value.enabled !== true) return { blocked: false, geo: null };

  const { data: countryRows } = await supabaseAdmin
    .from("geo_allowed_countries")
    .select("country_code, is_active");
  const countryList: unknown[] = Array.isArray(countryRows) ? countryRows : [];
  const codes = countryList
    .filter((r) => !(r && typeof r === "object" && (r as Record<string, unknown>).is_active === false))
    .map((r) => (r && typeof r === "object" && typeof (r as Record<string, unknown>).country_code === "string"
      ? String((r as Record<string, unknown>).country_code).trim().toUpperCase()
      : ""))
    .filter((c) => c.length > 0);
  if (codes.length === 0) return { blocked: false, geo: null };

  const geo = await getGeoInfo(clientIp);
  const detected = (geo?.country || "").trim().toUpperCase();
  if (!detected) return { blocked: false, geo };

  const listed = codes.includes(detected);
  const mode = value.mode === "blacklist" ? "blacklist" : "whitelist";
  return { blocked: mode === "whitelist" ? !listed : listed, geo };
}

/**
 * Localização do IP. Tenta `ip-api.com` (gratuito, 45 req/min) e, se ele não
 * responder, `ipapi.co` — que é o provedor usado pela tela de bloqueio
 * geográfico no front. Os dois formatos são normalizados aqui.
 */
async function getGeoInfo(ip: string): Promise<GeoInfo | null> {
  try {
    const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,city,regionName,countryCode,org,query`);
    const data = await response.json();

    if (data?.status === "success") {
      return {
        ip: data.query || ip,
        city: data.city || "Desconhecida",
        region: data.regionName || "",
        country: data.countryCode || "",
        org: data.org || "",
      };
    }
    if (data?.error) return await geoFromIpapiCo(ip);
    return null;
  } catch (e) {
    console.error("Erro ao buscar geolocalização:", e);
    return await geoFromIpapiCo(ip);
  }
}

async function geoFromIpapiCo(ip: string): Promise<GeoInfo | null> {
  try {
    const response = await fetch(`https://ipapi.co/${ip}/json/`);
    if (!response.ok) return null;
    const data = await response.json();
    if (data?.error === true || !data?.country_code) return null;
    return {
      ip: data.ip || ip,
      city: data.city || "Desconhecida",
      region: data.region || "",
      country: data.country_code || "",
      org: data.org || "",
    };
  } catch (e) {
    console.error("Erro ao buscar geolocalização (ipapi.co):", e);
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
    const userId = user.id;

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

    // ============ TRAVAS DA TELA DE SEGURANÇA (por pessoa e por país) ============
    const ownIp = await checkOwnIpAllowlist(supabaseAdmin, userId, clientIp);
    if (ownIp.blocked) {
      await supabaseAdmin.from("access_blocked_log").insert({
        email: userEmail,
        ip_address: clientIp,
        block_reason: "user_ip_not_allowed",
        user_agent: userAgent,
      });
      return new Response(
        JSON.stringify({
          allowed: false,
          reason: "user_ip_not_allowed",
          message: "Este IP não está na sua lista de IPs permitidos.",
          details: { detected_ip: clientIp, allowed_entries: ownIp.allowedCount },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const country = await checkCountryAllowlist(supabaseAdmin, clientIp);
    if (country.blocked) {
      const geo = country.geo;
      await supabaseAdmin.from("access_blocked_log").insert({
        email: userEmail,
        ip_address: clientIp,
        city: geo?.city || null,
        state: geo?.region || null,
        country: geo?.country || null,
        block_reason: "country_not_allowed",
        user_agent: userAgent,
      });
      return new Response(
        JSON.stringify({
          allowed: false,
          reason: "country_not_allowed",
          message: "Acesso não permitido a partir deste país.",
          details: {
            detected_country: geo?.country || null,
            detected_city: geo?.city || null,
            detected_state: geo?.region || null,
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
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

      if (ipList.length > 0 && !ipList.includes(clientIp)) {
        // Verificar se o IP faz match parcial (ex: range /24)
        const isAllowed = ipList.some((allowedIp) => {
          if (allowedIp.includes("/")) {
            // CIDR check simplificado (apenas /24 e /16)
            const [base, bits] = allowedIp.split("/");
            const baseParts = base.split(".");
            const ipParts = clientIp.split(".");
            const cidr = parseInt(bits);
            if (cidr === 24) return baseParts.slice(0, 3).join(".") === ipParts.slice(0, 3).join(".");
            if (cidr === 16) return baseParts.slice(0, 2).join(".") === ipParts.slice(0, 2).join(".");
          }
          return allowedIp === clientIp;
        });

        if (!isAllowed) {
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
    }

    // ============ VERIFICAÇÃO DE CIDADE ============
    if (settings.city_whitelist_enabled && results.allowed) {
      // Buscar geolocalização do IP
      const geo = await getGeoInfo(clientIp);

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
