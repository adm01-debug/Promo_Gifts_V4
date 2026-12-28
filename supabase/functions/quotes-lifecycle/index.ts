/**
 * quotes-lifecycle — ações do vendedor no ciclo do orçamento que rodam no servidor.
 *
 * Contrato: POST /functions/v1/quotes-lifecycle, Authorization: Bearer <JWT do usuário>
 *   { op: "convert_quote_to_order", params: { p_quote_id } }
 *   { op: "create_quote_approval_link", params: { _quote_id } }
 *
 * A pessoa vem sempre da sessão; qualquer identificação no corpo é ignorada. O banco
 * (quote_acao_do_vendedor, migration 20270103160000) confere equipe, dono e papel em nome dela.
 *
 * Decisão do dono (13/12/2026, RN-24): aprovação e pedido ficam no Promo Champions. A trava de
 * status do banco recusa a conversão com essa mensagem, e a resposta do cliente por clique
 * (`sign_quote_response`, `submit_quote_response`) é recusada aqui, sem tocar no banco.
 */
import { z } from 'npm:zod@3.23.8';
import { type AuthResult, authenticateRequest, authErrorResponse } from '../_shared/auth.ts';
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { RateLimiter } from '../_shared/rate-limiter.ts';

const RESPOSTA_SO_POR_EMAIL = 'Para aprovar ou recusar este orçamento, responda por e-mail ao seu vendedor.';

const Body = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('convert_quote_to_order'),
    params: z.object({ p_quote_id: z.string().uuid() }),
  }),
  z.object({
    op: z.literal('create_quote_approval_link'),
    params: z.object({ _quote_id: z.string().uuid() }),
  }),
  z.object({ op: z.literal('sign_quote_response') }),
  z.object({ op: z.literal('submit_quote_response') }),
]);

<<<<<<< HEAD
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  });
}

/** Nome literal em cada chamada: é assim que o catálogo de referências confere se a RPC existe. */
function chamarRpc(servico: SupabaseClient, corpo: z.infer<typeof Body>) {
  switch (corpo.op) {
    case 'convert_quote_to_order':
      return servico.rpc('convert_quote_to_order', corpo.params);
    case 'create_quote_approval_link':
      return servico.rpc('create_quote_approval_link', corpo.params);
    case 'sign_quote_response':
      return servico.rpc('sign_quote_response', corpo.params);
    case 'submit_quote_response':
      return servico.rpc('submit_quote_response', corpo.params);
  }
}

function ehAcaoDoPortal(op: string): boolean {
  return (ACOES_DO_PORTAL as readonly string[]).includes(op);
}

/**
 * Monta o handler com as dependências injetadas. Deixar o cliente e o limitador
 * de fora permite testar a autorização sem subir porta nem exigir env.
 */
=======
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
export function criarHandler(deps: {
  autenticar: (req: Request) => Promise<Pick<AuthResult, 'userId' | 'localServiceClient'>>;
  limitador: () => Pick<RateLimiter, 'check'>;
}) {
  return async function handler(req: Request): Promise<Response> {
    const preflight = handleCorsPreflight(req);
    if (preflight) return preflight;

<<<<<<< HEAD
    const requestId = getOrCreateRequestId(req);
    const log = createStructuredLogger({ fn: 'quotes-lifecycle', requestId, req });

    if (req.method !== 'POST') return log.respond(json(405, { error: 'method_not_allowed' }));

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return log.respond(json(400, { error: 'invalid_body' }));

    const { op } = parsed.data;

    // Rate-limit por IP: o portal público é alcançável por anônimo.
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('cf-connecting-ip') ||
      'unknown';
    const rl = await deps.limitador().check(`${ip}:${op}`);
    if (!rl.allowed) {
      const retryAfter = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
      return log.respond(
        new Response(JSON.stringify({ error: 'rate_limited', retry_after_seconds: retryAfter }), {
          status: 429,
          headers: { ...CORS, 'content-type': 'application/json', 'retry-after': String(retryAfter) },
=======
    const cors = getCorsHeaders(req);
    const log = createStructuredLogger({ fn: 'quotes-lifecycle', requestId: getOrCreateRequestId(req), req });
    const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
      log.respond(
        new Response(JSON.stringify(body), {
          status,
          headers: { ...cors, 'content-type': 'application/json', ...extra },
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
        }),
      );

    if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json(400, { error: 'invalid_body' });
    const pedido = parsed.data;

    if (pedido.op === 'sign_quote_response' || pedido.op === 'submit_quote_response') {
      return json(200, {
        data: null,
        error: { code: 'resposta_so_por_email', message: RESPOSTA_SO_POR_EMAIL },
      });
    }

    let pessoa: Pick<AuthResult, 'userId' | 'localServiceClient'>;
    try {
      pessoa = await deps.autenticar(req);
    } catch (err) {
      return log.respond(authErrorResponse(err, cors));
    }

<<<<<<< HEAD
    const { data, error } = await chamarRpc(servico, parsed.data);
=======
    const rl = await deps.limitador().check(`${pessoa.userId}:${pedido.op}`);
    if (!rl.allowed) {
      const espera = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
      return json(429, { error: 'rate_limited', retry_after_seconds: espera }, { 'retry-after': String(espera) });
    }

    const { data, error } = await pessoa.localServiceClient.rpc('quote_acao_do_vendedor', {
      _ator: pessoa.userId,
      _acao: pedido.op === 'convert_quote_to_order' ? 'converter_em_pedido' : 'link_de_aprovacao',
      _quote_id: pedido.op === 'convert_quote_to_order' ? pedido.params.p_quote_id : pedido.params._quote_id,
    });
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
    if (error) {
      log.warn('quotes_lifecycle_rpc_failed', { op: pedido.op, code: error.code, message: error.message });
      // 200 com o erro do banco no corpo: a tela já traduz `not_allowed` e afins.
      return json(200, { data: null, error: { code: error.code, message: error.message } });
    }
    return json(200, { data, error: null });
  };
}

if (import.meta.main) {
  Deno.serve(
    criarHandler({
      autenticar: authenticateRequest,
      limitador: () => new RateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'rl:quotes-lifecycle' }),
    }),
  );
}
