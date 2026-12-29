/**
 * Edge Function: champions-cadencias
 * Lista as cadências de follow-up ativas do Promo Champions para o vendedor
 * escolher ao enviar o orçamento (dono do dado: Champions; aqui nada é gravado).
 *
 * Porta no Champions: POST /functions/v1/cadencias-para-gifts com a mesma chave
 * entre sistemas do envio de orçamento (QUOTE_SYNC_API_KEY); devolve
 * { cadencias: [...] } de `cadencias_ativas_para_gifts()`.
 * Porta fora do ar ou ainda não publicada → 502, e a tela segue com a cadência
 * padrão do Champions.
 */
import { getCorsHeaders } from '../_shared/cors.ts';
import { authenticateRequest, authErrorResponse } from '../_shared/auth.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';

import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
const CHAMPIONS_CADENCES_URL_FALLBACK =
  'https://usyxfpqlsspldubptrdl.supabase.co/functions/v1/cadencias-para-gifts';

export interface Cadencia {
  id: string;
  nome: string;
  descricao: string | null;
  passos: number;
}

/** Só o que a tela usa; linha sem id ou nome é descartada. */
export function normalizeCadencias(body: unknown): Cadencia[] | null {
  const list = (body as { cadencias?: unknown } | null)?.cadencias;
  if (!Array.isArray(list)) return null;
  return list.flatMap((raw) => {
    const c = (raw ?? {}) as Record<string, unknown>;
    if (typeof c.cadence_id !== 'string' || typeof c.nome !== 'string') return [];
    return [{
      id: c.cadence_id,
      nome: c.nome,
      descricao: typeof c.descricao === 'string' ? c.descricao : null,
      passos: Array.isArray(c.passos) ? c.passos.length : 0,
    }];
  });
}

export async function handler(req: Request): Promise<Response> {
  const cors = getCorsHeaders(req);
  const log = createStructuredLogger({ fn: 'champions-cadencias', requestId: getOrCreateRequestId(req), req });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  try {
    await authenticateRequest(req);
  } catch (err) {
    return authErrorResponse(err, cors);
  }

  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: 'champions-cadencias', requestId, req });

  const { value: apiKey } = await resolveCredential('QUOTE_SYNC_API_KEY');
  if (!apiKey) return json({ error: 'service_misconfigured' }, 503);
  const { value: url } = await resolveCredential('PROMO_CHAMPIONS_CADENCES_URL');

  try {
    const resp = await fetch(url?.trim() || CHAMPIONS_CADENCES_URL_FALLBACK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: '{}',
      signal: AbortSignal.timeout(8000),
    });
    const cadencias = resp.ok ? normalizeCadencias(await resp.json()) : null;
    if (!cadencias) {
<<<<<<< HEAD
      log.warn('champions_cadencias_failed', { status: resp.status });
      return log.respond(json({ error: 'champions_unavailable', champions_status: resp.status }, 502));
    }
    log.info('champions_cadencias_ok', { cadencias: cadencias.length });
    return log.respond(json({ cadencias }));
  } catch (err) {
    log.error('champions_cadencias_unreachable', { message: (err as Error).message });
    return log.respond(json({ error: 'champions_unavailable' }, 502));
=======
      log.error('champions_cadencias_failed', { upstream_status: resp.status });
      return json({ error: 'champions_unavailable', champions_status: resp.status }, 502);
    }
    log.info('champions_cadencias_ok', { total: cadencias.length });
    return json({ cadencias });
  } catch (err) {
    log.error('champions_cadencias_unreachable', { err });
    return json({ error: 'champions_unavailable' }, 502);
>>>>>>> origin/main
  }
}

if (import.meta.main) Deno.serve(handler);
