// supabase/functions/_shared/rate-limit-guard.ts
//
// PLC-38: o limitador transacional (`check_rate_limit`) so existia em parte das
// edges. `RateLimiter` de `rate-limiter.ts` guarda a janela em memoria do isolate
// e nao vale entre instancias, entao aqui a fonte e sempre a RPC no banco.
//
// Politica: falha aberto (log + segue) quando a RPC de protecao cai, porque estes
// endpoints sao leitura publica e derrubar o site por erro de banco e pior que
// aceitar trafego sem contagem por alguns segundos.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "./cors.ts";

export interface PublicRateLimit {
  /** Nome da edge; vai para `_endpoint` da RPC. */
  endpoint: string;
  /** Requisicoes permitidas dentro da janela. */
  maxRequests: number;
  /** Tamanho da janela em segundos. */
  windowSeconds: number;
  /** Tempo de bloqueio apos estourar a janela. */
  blockSeconds?: number;
}

let cachedClient: SupabaseClient | null = null;

function serviceClient(): SupabaseClient | null {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  if (!cachedClient) {
    cachedClient = createClient(url, key, { auth: { persistSession: false } });
  }
  return cachedClient;
}

/**
 * Identificador do chamador. Sem IP confiavel todos caem no mesmo balde, o que
 * protege o serviço (bloqueia) em vez de liberar trafego sem contagem.
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  const ip = first || req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "";
  return ip || "sem-ip";
}

/**
 * Devolve a resposta 429 quando o chamador estourou o teto, ou `null` para
 * seguir com o handler.
 */
export async function enforcePublicRateLimit(
  req: Request,
  options: PublicRateLimit,
): Promise<Response | null> {
  const admin = serviceClient();
  if (!admin) {
    console.error(`[rate-limit] ${options.endpoint}: sem SERVICE_ROLE_KEY; limite nao aplicado`);
    return null;
  }

  const { data, error } = await admin.rpc("check_rate_limit", {
    _identifier: `ip:${clientIp(req)}`,
    _endpoint: options.endpoint,
    _max_requests: options.maxRequests,
    _window_seconds: options.windowSeconds,
    _block_duration_seconds: options.blockSeconds ?? options.windowSeconds,
  });

  if (error || !data || typeof (data as { allowed?: unknown }).allowed !== "boolean") {
    console.error(`[rate-limit] ${options.endpoint}: check_rate_limit indisponivel`, error?.message);
    return null;
  }

  const result = data as { allowed: boolean; retry_after_seconds?: number };
  if (result.allowed) return null;

  const retryAfter = Math.max(1, Math.ceil(result.retry_after_seconds ?? options.windowSeconds));
  return new Response(
    JSON.stringify({
      error: "rate_limit_excedido",
      message: "Muitas requisicoes. Tente novamente em instantes.",
    }),
    {
      status: 429,
      headers: {
        ...getCorsHeaders(req),
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Retry-After": String(retryAfter),
        "X-RateLimit-Limit": String(options.maxRequests),
        "X-RateLimit-Window": String(options.windowSeconds),
      },
    },
  );
}