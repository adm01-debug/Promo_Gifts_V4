import { rateLimiters, type RateLimiter } from "./rate-limiter.ts";

/** Teto por pessoa e por função nas chamadas de IA. Devolve a resposta 429 quando estoura. */
export async function aiRateLimit(
  userId: string,
  functionName: string,
  corsHeaders: Record<string, string>,
  limiter: Pick<RateLimiter, "check"> = rateLimiters.ai,
): Promise<Response | null> {
  const result = await limiter.check(`${functionName}:${userId}`);
  if (result.allowed) return null;
  const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
  return new Response(
    JSON.stringify({ error: "Muitos pedidos em pouco tempo. Aguarde um minuto e tente de novo." }),
    {
      status: 429,
      headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(retryAfter) },
    },
  );
}
