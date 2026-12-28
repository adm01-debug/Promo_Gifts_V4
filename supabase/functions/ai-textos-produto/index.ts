/**
 * ai-textos-produto — escreve o texto de venda dos produtos que estão na fila
 * `ai_enrichment_queue`, com o DeepSeek Flash e teto de gasto. No mesmo ciclo e com o
 * mesmo teto, completa nomes repetidos (chave `system_settings.ai_nomes_produto`).
 *
 * Só o agendador chama (`x-cron-secret` = `CRON_SECRET`), a cada 10 minutos.
 * Pausa, tamanho do lote e tetos: `system_settings.ai_textos_produto`.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { getCorsHeaders, handleCorsPreflightIfNeeded } from '../_shared/cors.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { authorizeCron } from '../_shared/dispatcher-auth.ts';
import { fetchWithBreaker } from '../_shared/external-fetch.ts';
import { executarNomes } from './nomes-run.ts';
import { criarStoreNomes } from './nomes-store.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { executarLote } from './run.ts';
import { criarStore } from './store.ts';

const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';
const DEEPSEEK_TIMEOUT_MS = 45_000;

export async function handler(req: Request): Promise<Response> {
  const preflight = handleCorsPreflightIfNeeded(req);
  if (preflight) return preflight;

  const corsHeaders = getCorsHeaders(req);
  const log = createStructuredLogger({
    fn: 'ai-textos-produto',
    requestId: getOrCreateRequestId(req),
    req,
  });
  const json = (status: number, body: unknown) =>
    log.respond(
      new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }),
    );
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const auth = await authorizeCron(req, {
    corsHeaders,
    secretEnvName: 'CRON_SECRET',
    headerName: 'x-cron-secret',
  });
  if (!auth.ok) return log.respond(auth.response);

  try {
    const db = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { value: chave } = await resolveCredential('DEEPSEEK_API_KEY', db);
    const inicio = Date.now();
    const deps = {
      store: criarStore(db),
      agora: () => new Date(),
      temChave: !!chave,
      chamar: (corpo: unknown) =>
        fetchWithBreaker('deepseek', DEEPSEEK_API_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(corpo),
          signal: AbortSignal.timeout(DEEPSEEK_TIMEOUT_MS),
        }),
    };
    const estado = await executarLote(deps);
    if (estado.motivo && estado.motivo !== 'pausado') {
      log.warn('ai_textos_interrompido', { ...estado });
    } else {
      log.info('ai_textos_lote', { ...estado });
    }
    // Uma falha nos nomes não desfaz o que o texto já gravou neste ciclo.
    let nomes = null;
    try {
      nomes = await executarNomes(
        { ...deps, nomes: criarStoreNomes(db), loadConfig: () => deps.store.loadConfig() },
        inicio,
      );
      if (nomes) log.info('ai_nomes_lote', { ...nomes });
    } catch (error) {
      log.error('ai_nomes_falhou', { err: error });
    }
    return json(200, { ...estado, nomes });
  } catch (error) {
    log.error('ai_textos_falhou', { err: error });
    return json(500, { error: 'internal_error' });
  }
}

if (import.meta.main) Deno.serve(handler);
