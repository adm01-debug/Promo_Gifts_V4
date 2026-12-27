/**
 * IP real de quem chamou a edge, para trava de login e auditoria.
 *
 * Medido em produção em 23/12/2026: `x-forwarded-for` chega como
 * "IP real, ..., proxy interno", e o ÚLTIMO item muda a cada chamada. Usado como
 * chave, o lockout (e-mail + IP) e o limite por IP nunca acumulam.
 * `cf-connecting-ip` traz o IP real, e a Cloudflare responde 403 a quem tenta
 * enviá-lo; um `x-forwarded-for` do cliente não altera o primeiro item.
 *
 * `runBotProtection` usa este IP, menos na chave de limite dos endpoints que o
 * escritório inteiro chama de um IP só (ver `PROXY_KEYED_ENDPOINTS`).
 */
export function getRealClientIp(req: Request): string | null {
  return req.headers.get('cf-connecting-ip')?.trim() ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    null;
}
