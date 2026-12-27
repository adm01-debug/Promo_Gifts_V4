/**
 * quotes-lifecycle — porta de servidor para as RPCs de orçamento que só
 * `service_role` pode executar.
 *
 * Problema que isto resolve: `convert_quote_to_order`, `create_quote_approval_link`,
 * `sign_quote_response` e `submit_quote_response` têm EXECUTE concedido apenas a
 * `service_role` (o baseline de grants é a fonte). O navegador roda como
 * `authenticated`, então toda chamada daquelas telas morria em `permission denied`
 * — a conversão em pedido, a geração do link de aprovação e a resposta pública do
 * cliente nunca funcionaram pela UI.
 *
 * Aqui a credencial de `service_role` fica só no servidor, e a autorização
 * continua sendo provada em cada caminho:
 *   - `convert_quote_to_order` / `create_quote_approval_link`: JWT obrigatório e
 *     as próprias RPCs revalidam dono/gestão da empresa antes de escrever.
 *   - `sign_quote_response` / `submit_quote_response`: sem JWT (é o portal público);
 *     a prova é o token de aprovação, que as RPCs conferem (expirado, já usado).
 *
 * Contrato:
 *   POST /functions/v1/quotes-lifecycle
 *   Headers: authorization: Bearer <JWT>   (só nas duas ações de vendedor)
 *   Body: { op: "convert_quote_to_order", params: { p_quote_id, p_seller_id, p_organization_id? } }
 *         { op: "create_quote_approval_link", params: { _quote_id } }
 *         { op: "sign_quote_response", params: { _token, _response, ... } }
 *         { op: "submit_quote_response", params: { _token, _response, _response_notes? } }
 *
 * Deploy com verify_jwt = false: quem exige JWT ou não é cada ação, não a porta,
 * porque o portal público do cliente também entra por aqui.
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import { z } from 'npm:zod@3.23.8';
import { buildPublicCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { RateLimiter } from '../_shared/rate-limiter.ts';

const CORS = buildPublicCorsHeaders();

/** Só as quatro RPCs que a UI precisa e que hoje são `service_role`-only. */
const ACOES_DO_VENDEDOR = ['convert_quote_to_order', 'create_quote_approval_link'] as const;
const ACOES_DO_PORTAL = ['sign_quote_response', 'submit_quote_response'] as const;

const Body = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('convert_quote_to_order'),
    params: z.object({
      p_quote_id: z.string().uuid(),
      p_seller_id: z.string().uuid(),
      p_organization_id: z.string().uuid().nullish(),
    }),
  }),
  z.object({
    op: z.literal('create_quote_approval_link'),
    params: z.object({ _quote_id: z.string().uuid() }),
  }),
  z.object({
    op: z.literal('sign_quote_response'),
    params: z.object({
      _token: z.string().min(8).max(512),
      _response: z.string().min(1).max(64),
      _response_notes: z.string().max(4000).nullish(),
      _signer_name: z.string().max(200).nullish(),
      _signer_document: z.string().max(64).nullish(),
      _signature_hash: z.string().max(256).nullish(),
    }),
  }),
  z.object({
    op: z.literal('submit_quote_response'),
    params: z.object({
      _token: z.string().min(8).max(512),
      _response: z.string().min(1).max(64),
      _response_notes: z.string().max(4000).nullish(),
    }),
  }),
]);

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
export function criarHandler(deps: {
  servico: () => SupabaseClient;
  autorizar: (req: Request, servico: SupabaseClient) => Promise<boolean>;
  limitador: () => RateLimiter;
}) {
  return async function handler(req: Request): Promise<Response> {
    const preflight = handleCorsPreflight(req, { public: true });
    if (preflight) return preflight;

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
        }),
      );
    }

    const servico = deps.servico();

    // Ações de vendedor exigem JWT válido; as do portal provam pelo token.
    if (!ehAcaoDoPortal(op)) {
      const autorizado = await deps.autorizar(req, servico);
      if (!autorizado) {
        log.warn('quotes_lifecycle_unauthorized', { op });
        return log.respond(json(401, { error: 'unauthorized' }));
      }
    }

    const { data, error } = await chamarRpc(servico, parsed.data);
    if (error) {
      log.warn('quotes_lifecycle_rpc_failed', { op, code: error.code, message: error.message });
      // 200 com o erro do banco no corpo: a UI já traduz `not_allowed` e afins.
      return log.respond(json(200, { data: null, error: { code: error.code, message: error.message } }));
    }
    return log.respond(json(200, { data, error: null }));
  };
}

if (import.meta.main) {
  const servico = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );

  Deno.serve(
    criarHandler({
      servico: () => servico,
      /** JWT obrigatório e válido contra o Auth (não basta ter o formato). */
      autorizar: async (req) => {
        const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
        if (!token) return false;
        const { data, error } = await servico.auth.getUser(token);
        return !error && !!data?.user;
      },
      limitador: () =>
        new RateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'rl:quotes-lifecycle' }),
    }),
  );
}

export { ACOES_DO_VENDEDOR, ACOES_DO_PORTAL };
