// Edge `eventos-despachante`: entrega a outbox aos destinos, assinada.
// Chamada pelo cron (pg_cron + pg_net) a cada minuto com `x-cron-secret`.
// Segredo do cron: o valor de `promo_eventos_cron_secret` no Vault, conferido pelo banco
// (eventos_cron_valido) — o mesmo que o job do pg_cron lê, então não há cópia para
// ficar fora de sincronia. PROMO_EVENTOS_CRON_SECRET, se existir, também vale.
// Segredos de destino: um por destino (nome em evento_destinos.segredo_env), na env var
// ou no Vault com o mesmo nome em minúsculas (eventos_segredo_destino).
// O segredo do destino pode guardar várias chaves com nome ({"ativa":"...","proxima":"..."});
// a usada é a de evento_destinos.nome_chave.
// Deploy com verify_jwt = false (a autenticação é o x-cron-secret).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { criarFilaSupabase, criarHandlerDespachante } from '../_shared/promo-tarefas/eventos.ts';
import { createStructuredLogger, getOrCreateRequestId } from '../_shared/structured-logger.ts';

// Só nomes com o prefixo do kit podem ser lidos como segredo de destino.
const daEnv = (nome: string) => (nome.startsWith('PROMO_EVENTOS_') ? Deno.env.get(nome) : undefined);

// Dentro do guarda: assim o módulo pode ser importado em teste sem subir porta
// nem exigir SUPABASE_URL (EX-03).
if (import.meta.main) {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const handler = criarHandlerDespachante({
    segredoCron: Deno.env.get('PROMO_EVENTOS_CRON_SECRET'),
    validarCron: async (token) => {
      const { data, error } = await supabase.rpc('eventos_cron_valido', { p_token: token });
      return !error && data === true;
    },
    fila: criarFilaSupabase(supabase),
    // Env var primeiro; sem ela, o Vault (eventos_segredo_destino: nome do segredo
    // no Vault = segredo_env em minúsculas). Assim o projeto que não consegue
    // gravar env var de edge configura o destino só pelo banco.
    segredoDe: async (nome) => {
      const env = daEnv(nome);
      if (env) return env;
      const { data, error } = await supabase.rpc('eventos_segredo_destino', { p_nome: nome });
      return !error && typeof data === 'string' && data !== '' ? data : undefined;
    },
  });

  // O handler da malha não emite log estruturado: um lote rejeitado pelo cron
  // ficaria invisível para consulta. Aqui a linha herda request_id e status e o
  // resumo do lote (entregues/falhas) para achar destino travado em minutos.
  Deno.serve(async (req) => {
    const log = createStructuredLogger({
      fn: 'eventos-despachante',
      requestId: getOrCreateRequestId(req),
      req,
    });
    const res = await handler(req);
    if (!res.ok) {
      log.warn('despacho_recusado', { status: res.status });
      return log.respond(res);
    }
    const resumo = await res
      .clone()
      .json()
      .catch(() => null);
    log.info('despacho_ok', {
      status: res.status,
      entregues: (resumo as { entregues?: unknown } | null)?.entregues ?? null,
      falhas: (resumo as { falhas?: unknown } | null)?.falhas ?? null,
    });
    return log.respond(res);
  });
}
