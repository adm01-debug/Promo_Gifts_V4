/**
 * site-watch — vigia do site, da porta de saúde e da última publicação, fora do GitHub Actions.
 *
 *   cron (`x-cron-secret`): action `run`, a cada 5 min.
 *   dev logado: action `status`, para o cartão em /admin/status.
 *
 * Destino do e-mail: `system_settings.ops_alert_config`. Sem RESEND_API_KEY a queda fica
 * registrada na tela e o evento diz que o e-mail não saiu.
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import { authorize } from '../_shared/authorize.ts';
import { getCorsHeaders, handleCorsPreflightIfNeeded } from '../_shared/cors.ts';
import { z } from '../_shared/contracts/_zod.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { authorizeCron } from '../_shared/dispatcher-auth.ts';
import { fetchWithBreaker } from '../_shared/external-fetch.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { parseBodyWithSchema, type LegacyErrorKeys } from '../_shared/zod-validate.ts';
import { alertChannels } from './channels.ts';
import { probeApi, probeDeployment, probeSite, runWatch, type WatchDeps } from './logic.ts';

const DEFAULT_SITE_URL = 'https://www.promogifts.com.br';
const DEFAULT_REPO = 'adm01-debug/Promo_Gifts_V4';
const MISSING_OBJECT = new Set(['42P01', 'PGRST205']);

/** Corpo de erro no formato antigo (`{ error }`), mantido para os clientes atuais. */
const LEGACY: LegacyErrorKeys = {
  json: { error: 'Invalid request body' },
  validation: () => ({ error: 'Validation failed' }),
};

const RequestSchema = z.object({ action: z.enum(['run', 'status']) });

class DbError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function check<T>(result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throw new DbError(result.error.code ?? '', result.error.message);
  return result.data;
}

async function loadConfig(db: SupabaseClient) {
  const row = check(
    await db.from('system_settings').select('value').eq('key', 'ops_alert_config').maybeSingle(),
  );
  const value = typeof row?.value === 'object' && row.value !== null ? row.value : {};
  const text = (key: string): string | null => {
    const found: unknown = Reflect.get(value, key);
    return typeof found === 'string' && found ? found : null;
  };
  return { email: text('email'), siteUrl: text('site_url') ?? DEFAULT_SITE_URL };
}

async function watchDeps(db: SupabaseClient): Promise<WatchDeps> {
  const config = await loadConfig(db);
  const fetcher = (service: string) => (url: string, init?: RequestInit) =>
    fetchWithBreaker(service, url, init);
  const token = (await resolveCredential('GITHUB_TOKEN')).value;
  return {
    statusUrl: new URL('/admin/status', config.siteUrl).href,
    probes: {
      site: () => probeSite(fetcher('watch-site'), config.siteUrl),
      api: () => probeApi(fetcher('watch-api'), config.siteUrl),
      publicacao: () =>
        probeDeployment(
          fetcher('watch-github'),
          Deno.env.get('GITHUB_REPO') || DEFAULT_REPO,
          token,
        ),
    },
    loadStates: async () => check(await db.from('ops_watch_state').select('*')) ?? [],
    saveStates: async (states) => {
      check(await db.from('ops_watch_state').upsert(states, { onConflict: 'target' }));
    },
    channels: alertChannels({
      to: config.email,
      resendKey: async () => (await resolveCredential('RESEND_API_KEY')).value,
      fetcher: fetcher('resend'),
    }),
    addEvents: async (events, delivery) => {
      check(
        await db.from('ops_watch_events').insert(events.map((event) => ({ ...event, delivery }))),
      );
    },
  };
}

export async function handler(req: Request): Promise<Response> {
  const preflight = handleCorsPreflightIfNeeded(req);
  if (preflight) return preflight;

  const corsHeaders = getCorsHeaders(req);
  const log = createStructuredLogger({
    fn: 'site-watch',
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

  const isCron = req.headers.has('x-cron-secret');
  const auth = isCron
    ? await authorizeCron(req, {
        corsHeaders,
        secretEnvName: 'CRON_SECRET',
        headerName: 'x-cron-secret',
      })
    : await authorize(req, { requireRole: 'dev' });
  if (!auth.ok) return log.respond(auth.response);

  const parsed = await parseBodyWithSchema(req, RequestSchema, corsHeaders, {
    legacy: LEGACY,
  });
  if ('error' in parsed) return log.respond(parsed.error);
  if ((parsed.data.action === 'run') !== isCron) return json(403, { error: 'forbidden' });

  try {
    const db = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    if (parsed.data.action === 'run') {
      const { events, delivery } = await runWatch(await watchDeps(db), new Date());
      if (events.length > 0) log.warn('site_watch_alert', { events, delivery });
      return json(200, { available: true, events: events.length, delivery });
    }

    const states = check(await db.from('ops_watch_state').select('*').order('target'));
    const events = check(
      await db
        .from('ops_watch_events')
        .select('id, target, kind, detail, delivery, created_at')
        .order('created_at', { ascending: false })
        .limit(10),
    );
    const { email } = await loadConfig(db);
    const resendKey = (await resolveCredential('RESEND_API_KEY')).value;
    return json(200, {
      available: true,
      states,
      events,
      destination: email,
      emailConfigured: !!resendKey,
    });
  } catch (error) {
    if (error instanceof DbError && MISSING_OBJECT.has(error.code)) {
      return json(200, { available: false, reason: 'sem_banco' });
    }
    log.error('site_watch_failed', { err: error });
    return json(500, { error: 'internal_error' });
  }
}

if (import.meta.main) Deno.serve(handler);
