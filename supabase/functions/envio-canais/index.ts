/**
 * Edge `envio-canais`: quais canais o Zapp consegue usar para ESTE vendedor, consultado
 * antes do clique em "Enviar ao cliente". Nenhum dado do cliente vai na pergunta. Zapp sem
 * resposta em 3 segundos (ou sem ligação configurada) = `canais: null`, e a tela deixa
 * enviar: o resultado do envio diz o que houve.
 *
 * ZAPP_CANAIS_URL e ZAPP_CANAIS_CHAVE (chave própria do Gifts; assinatura do kit).
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { z } from 'npm:zod@3.23.8';
import { authenticateRequest, authErrorResponse } from '../_shared/auth.ts';
import { getCorsHeaders } from '../_shared/cors.ts';
import { cabecalhosAssinados } from '../_shared/promo-tarefas/assinatura.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';

export const PRAZO_MS = 3000;

const Resposta = z.object({
  canais: z.array(
    z.object({ canal: z.string(), pronto: z.boolean(), falta: z.string().max(60).optional() }),
  ),
});

export function criarHandler(deps: {
  autenticar: (req: Request) => Promise<string>;
  colaborador: (userId: string) => Promise<string | null>;
  zapp: { url: string; chave: string } | null;
  fetch?: typeof fetch;
  prazoMs?: number;
}) {
  return async function handler(req: Request): Promise<Response> {
    const cors = getCorsHeaders(req);
    const requestId = getOrCreateRequestId(req);
    const log = createStructuredLogger({ fn: 'envio-canais', requestId, req });
    const responder = (corpo: unknown, status = 200) =>
      log.respond(
        new Response(JSON.stringify(corpo), {
          status,
          headers: { ...cors, 'Content-Type': 'application/json' },
        }),
      );

    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return responder({ error: 'method_not_allowed' }, 405);

    let userId: string;
    try {
      userId = await deps.autenticar(req);
    } catch (err) {
      return log.respond(authErrorResponse(err, cors));
    }

    if (!deps.zapp) return responder({ canais: null });
    try {
      const vendedor = await deps.colaborador(userId);
      if (!vendedor) return responder({ canais: null });
      const corpo = JSON.stringify({ dp_colaborador_id: vendedor });
      const resposta = await (deps.fetch ?? fetch)(deps.zapp.url, {
        method: 'POST',
        headers: await cabecalhosAssinados(deps.zapp.chave, corpo),
        body: corpo,
        signal: AbortSignal.timeout(deps.prazoMs ?? PRAZO_MS),
      });
      if (!resposta.ok) {
        await resposta.body?.cancel();
        log.warn('envio_canais_zapp', { zapp_status: resposta.status });
        return responder({ canais: null });
      }
      const lida = Resposta.parse(await resposta.json());
      return responder({
        canais: lida.canais.filter((c) => c.canal === 'email' || c.canal === 'whatsapp'),
      });
    } catch (err) {
      log.warn('envio_canais_sem_resposta', { err });
      return responder({ canais: null });
    }
  };
}

if (import.meta.main) {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  );
  const url = Deno.env.get('ZAPP_CANAIS_URL');
  const chave = Deno.env.get('ZAPP_CANAIS_CHAVE');

  Deno.serve(
    criarHandler({
      autenticar: async (req) => (await authenticateRequest(req)).userId,
      colaborador: async (userId) => {
        const { data, error } = await supabase
          .from('acesso_usuario')
          .select('dp_colaborador_id')
          .or(`auth_user_id.eq.${userId},user_id.eq.${userId}`)
          .not('dp_colaborador_id', 'is', null)
          .limit(1)
          .maybeSingle();
        if (error) throw new Error(error.code);
        return data?.dp_colaborador_id ?? null;
      },
      zapp: url && chave ? { url, chave } : null,
    }),
  );
}
