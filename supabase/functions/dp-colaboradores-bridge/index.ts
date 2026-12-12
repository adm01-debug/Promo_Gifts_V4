// supabase/functions/dp-colaboradores-bridge/index.ts
//
// Colaboradores da Promo Brindes (nome, cargo, departamento, situação) vivem no
// banco do Departamento Pessoal — não no CRM nem no banco deste app. A fonte
// canônica é o projeto `frjbfeamybqsejlvmqbl`, alcançável apenas pela função
// `public.promo_colaboradores_publicos()`, SECURITY DEFINER, que devolve uma
// lista JÁ REDUZIDA (sem CPF, salário, dados bancários, endereço ou telefone).
//
// Por que uma RPC e não leitura de tabela: o `external-db-bridge` do DP lê com o
// JWT do chamador, e um JWT deste app não é aceito lá. Chamar a RPC pública com
// a chave de serviço resolve o tenant sem expor tabela nem coluna alguma.
//
// Ações: `list` (todos) e `by_email` (usado para descobrir o cargo do usuário
// logado). Ambas exigem sessão autenticada neste app.

import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { getCorsHeaders, handleCorsPreflightIfNeeded } from '../_shared/cors.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { resolveCredentials } from '../_shared/credentials.ts';
import { parseBodyWithSchema } from '../_shared/zod-validate.ts';
import { z } from '../_shared/contracts/_zod.ts';

const FN = 'dp-colaboradores-bridge';

const RequestSchema = z.object({
  action: z.enum(['list', 'by_email']).optional(),
  email: z.string().trim().email().optional(),
});

interface ColaboradorPublico {
  nome: string;
  email: string | null;
  cargo: string;
  departamento: string;
  status: string;
  data_admissao: string | null;
  gestor_nome?: string | null;
}

function json(body: unknown, status: number, corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: FN, requestId, req });
  const corsHeaders = getCorsHeaders(req);

  const preflight = handleCorsPreflightIfNeeded(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405, corsHeaders);
  }

  // --- Autenticação neste app -------------------------------------------
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return json({ error: 'autenticacao_necessaria' }, 401, corsHeaders);
  }
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (!userData?.user || userError) {
    return json({ error: 'token_invalido' }, 401, corsHeaders);
  }

  const parsed = await parseBodyWithSchema(req, RequestSchema, corsHeaders);
  if ('error' in parsed) return parsed.error;
  const { action, email: emailNoBody } = parsed.data;
  const actionResolved = action ?? 'list';

  // --- Credenciais do DP ------------------------------------------------
  const creds = await resolveCredentials([
    'EXTERNAL_DP_URL',
    'EXTERNAL_DP_SERVICE_ROLE_KEY',
  ]);
  const dpUrl = creds.EXTERNAL_DP_URL?.value;
  const dpKey = creds.EXTERNAL_DP_SERVICE_ROLE_KEY?.value;
  if (!dpUrl || !dpKey) {
    log.warn('dp_credentials_missing', {
      has_url: Boolean(dpUrl),
      has_key: Boolean(dpKey),
    });
    // 503 e não 500: é configuração ausente, não defeito de código.
    return json({ error: 'dp_nao_configurado' }, 503, corsHeaders);
  }

  const dp = createClient(dpUrl, dpKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await dp.rpc('promo_colaboradores_publicos');
  if (error) {
    log.error('dp_rpc_failed', { message: error.message, code: error.code });
    return json({ error: 'fonte_indisponivel' }, 502, corsHeaders);
  }

  const todos = (Array.isArray(data) ? data : []) as ColaboradorPublico[];
  const active = todos.filter((c) => c.status !== 'desligado');

  if (actionResolved === 'by_email') {
    const email = (emailNoBody ?? userData.user.email ?? '').trim().toLowerCase();
    if (!email) return json({ colaborador: null }, 200, corsHeaders);
    const encontrado = active.find((c) => (c.email ?? '').toLowerCase() === email) ?? null;
    return json({ colaborador: encontrado }, 200, corsHeaders);
  }

  log.info('dp_list_ok', { total: active.length });
  return json({ colaboradores: active }, 200, corsHeaders);
});
