// supabase/functions/_shared/rate-limit-guard.ts
//
// PLC-38: nem toda edge pública passa pelo `RateLimiter` de `rate-limiter.ts`
// (que usa a RPC `check_edge_rate_limit`). Este guard usa a outra RPC
// transacional do banco, `check_rate_limit`, e é a via para endpoints públicos
// de autenticação, onde o balde é por IP e não por chave de negócio.
//
// A janela vive no banco (`request_rate_limits`), não no isolate: vale entre
// instâncias. Política: falha aberto (log + segue) quando a RPC de proteção
// cai — derrubar o login por erro de banco é pior que aceitar tráfego sem
// contagem por alguns segundos.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.49.4";
import { getCorsHeaders } from "./cors.ts";
import { getRealClientIp } from "./client-ip.ts";

export interface PublicRateLimit {
  /** Nome da edge; vai para `_endpoint` da RPC. */
  endpoint: string;
  /** Requisições permitidas dentro da janela. */
  maxRequests: number;
  /** Tamanho da janela em segundos. */
  windowSeconds: number;
  /** Tempo de bloqueio após estourar a janela. */
  blockSeconds?: number;
}

type RateLimitRpcResult = { data: unknown; error: { message?: string } | null };

export interface RateLimitDeps {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<RateLimitRpcResult>;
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

function liveDeps(): RateLimitDeps | null {
  const client = serviceClient();
  if (!client) return null;
  return { rpc: (fn, args) => Promise.resolve(client.rpc(fn, args)) };
}

/**
 * Devolve a resposta 429 quando o chamador estourou o teto, ou `null` para
 * seguir com o handler.
 */
export async function enforcePublicRateLimit(
  req: Request,
  options: PublicRateLimit,
  deps?: RateLimitDeps,
): Promise<Response | null> {
  const source = deps ?? liveDeps();
  if (!source) {
    console.error(`[rate-limit] ${options.endpoint}: sem SERVICE_ROLE_KEY; limite não aplicado`);
    return null;
  }

  const { data, error } = await source.rpc("check_rate_limit", {
    _identifier: `ip:${getRealClientIp(req) ?? "unknown"}`,
    _endpoint: options.endpoint,
    _max_requests: options.maxRequests,
    _window_seconds: options.windowSeconds,
    _block_duration_seconds: options.blockSeconds ?? options.windowSeconds,
  });

  if (error || !data || typeof (data as { allowed?: unknown }).allowed !== "boolean") {
    console.error(`[rate-limit] ${options.endpoint}: check_rate_limit indisponível`, error?.message);
    return null;
  }

  const result = data as { allowed: boolean; retry_after_seconds?: number };
  if (result.allowed) return null;

  const retryAfter = Math.max(1, Math.ceil(result.retry_after_seconds ?? options.windowSeconds));
  return new Response(
    JSON.stringify({
      error: "rate_limit_excedido",
      message: "Muitas requisições. Tente novamente em instantes.",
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