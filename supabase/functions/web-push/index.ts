/**
 * web-push — avisos no navegador e no celular (Web Push/VAPID).
 *
 *   cron (`x-cron-secret`): action `dispatch` envia as notificações internas ainda não enviadas.
 *   usuário logado: `config`, `register`, `remove`, `test` e `quiet`, sempre só o que é dele.
 *
 * Chaves: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT (scripts/gerar-chaves-vapid.mjs).
 * Enquanto as tabelas ou as chaves não existirem, `config` responde `available: false`.
 */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';
import { authorize } from '../_shared/authorize.ts';
import { getCorsHeaders, handleCorsPreflightIfNeeded } from '../_shared/cors.ts';
import { z } from '../_shared/contracts/_zod.ts';
import { resolveCredential } from '../_shared/credentials.ts';
import { authorizeCron } from '../_shared/dispatcher-auth.ts';
import { RateLimiter } from '../_shared/rate-limiter.ts';
import { getOrCreateRequestId } from '../_shared/request-id.ts';
import { createStructuredLogger } from '../_shared/structured-logger.ts';
import { isAllowedPushEndpoint, sendWebPush, type VapidKeys } from '../_shared/web-push.ts';
import { parseBodyWithSchema, type LegacyErrorKeys } from '../_shared/zod-validate.ts';
import { type DispatchDeps, dispatchPending, readQuietHours } from './logic.ts';

const MAX_DEVICES = 10;
const MISSING_OBJECT = new Set(['42883', '42P01', 'PGRST202', 'PGRST205']);
const testLimiter = new RateLimiter({
  maxRequests: 5,
  windowMs: 10 * 60 * 1000,
  keyPrefix: 'web-push-test',
});

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** Corpo de erro no formato antigo (`{ error }`), mantido para os clientes atuais. */
const LEGACY: LegacyErrorKeys = {
  json: { error: 'Invalid request body' },
  validation: () => ({ error: 'Validation failed' }),
};

const RequestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('config') }),
  z.object({ action: z.literal('dispatch') }),
  z.object({
    action: z.literal('register'),
    endpoint: z.string().max(2000).refine(isAllowedPushEndpoint, 'Serviço de push não reconhecido'),
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}=?$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22}(==)?$/),
    label: z.string().trim().min(1).max(80),
  }),
  z.object({ action: z.literal('remove'), deviceId: z.string().uuid() }),
  z.object({ action: z.literal('test'), deviceId: z.string().uuid() }),
  z.object({ action: z.literal('quiet'), enabled: z.boolean(), start: time, end: time }),
]);

async function vapidKeys(): Promise<VapidKeys | null> {
  const [publicKey, privateKey, subject] = await Promise.all(
    ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'].map(
      async (name) => (await resolveCredential(name)).value,
    ),
  );
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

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

function dispatchDeps(db: SupabaseClient, vapid: VapidKeys): DispatchDeps {
  return {
    claim: async () => check(await db.rpc('push_claim_pending', { p_limit: 200 })) ?? [],
    pushDisabled: async (userIds) => {
      const rows =
        check(
          await db
            .from('user_notification_preferences')
            .select('user_id, category')
            .in('user_id', userIds)
            .eq('push_enabled', false),
        ) ?? [];
      return new Set(rows.map((row) => `${row.user_id}:${row.category}`));
    },
    quietHours: async (userIds) => {
      const rows =
        check(await db.from('profiles').select('user_id, preferences').in('user_id', userIds)) ??
        [];
      return new Map(rows.map((row) => [row.user_id, readQuietHours(row.preferences)]));
    },
    send: (target, payload, urgent) => sendWebPush(target, payload, vapid, { urgent }),
    record: async (deviceId, ids, status) => {
      check(
        await db
          .from('push_deliveries')
          .update({ status })
          .eq('device_id', deviceId)
          .in('notification_id', ids),
      );
    },
    release: async (deviceId, ids) => {
      check(
        await db
          .from('push_deliveries')
          .delete()
          .eq('device_id', deviceId)
          .in('notification_id', ids),
      );
    },
    deactivate: async (deviceId) => {
      check(await db.from('push_devices').update({ is_active: false }).eq('id', deviceId));
    },
    markDevice: async (deviceId, ok) => {
      const now = new Date().toISOString();
      check(
        await db
          .from('push_devices')
          .update(ok ? { last_success_at: now } : { last_error_at: now })
          .eq('id', deviceId),
      );
    },
  };
}

export async function handler(req: Request): Promise<Response> {
  const preflight = handleCorsPreflightIfNeeded(req);
  if (preflight) return preflight;

  const corsHeaders = getCorsHeaders(req);
  const log = createStructuredLogger({ fn: 'web-push', requestId: getOrCreateRequestId(req), req });
  const json = (status: number, body: unknown) =>
    log.respond(
      new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }),
    );
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const isCron = req.headers.has('x-cron-secret');
  let userId: string | null = null;
  if (isCron) {
    const cron = await authorizeCron(req, {
      corsHeaders,
      secretEnvName: 'CRON_SECRET',
      headerName: 'x-cron-secret',
    });
    if (!cron.ok) return log.respond(cron.response);
  } else {
    const auth = await authorize(req);
    if (!auth.ok) return log.respond(auth.response);
    userId = auth.user.id;
  }

  const parsed = await parseBodyWithSchema(req, RequestSchema, corsHeaders, {
    legacy: LEGACY,
  });
  if ('error' in parsed) return log.respond(parsed.error);
  const body = parsed.data;
  if ((body.action === 'dispatch') !== isCron) return json(403, { error: 'forbidden' });

  try {
    const db = adminClient();
    const vapid = await vapidKeys();

    if (body.action === 'dispatch') {
      if (!vapid) return json(200, { available: false, reason: 'sem_chave' });
      const summary = await dispatchPending(dispatchDeps(db, vapid), new Date());
      log.info('web_push_dispatch', { ...summary });
      return json(200, { available: true, ...summary });
    }
    if (!userId) return json(403, { error: 'forbidden' });

    const activeDevices = async () =>
      check(
        await db
          .from('push_devices')
          .select('id, label, endpoint, created_at, last_success_at')
          .eq('user_id', userId)
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
      ) ?? [];

    switch (body.action) {
      case 'config': {
        const devices = await activeDevices();
        if (!vapid) return json(200, { available: false, reason: 'sem_chave' });
        const profile = check(
          await db.from('profiles').select('preferences').eq('user_id', userId).maybeSingle(),
        );
        return json(200, {
          available: true,
          publicKey: vapid.publicKey,
          devices,
          quiet: readQuietHours(profile?.preferences),
        });
      }
      case 'register': {
        const others = (await activeDevices()).filter(
          (device) => device.endpoint !== body.endpoint,
        );
        if (others.length >= MAX_DEVICES) return json(409, { error: 'limite_de_aparelhos' });
        const device = check(
          await db
            .from('push_devices')
            .upsert(
              {
                user_id: userId,
                endpoint: body.endpoint,
                p256dh: body.p256dh,
                auth: body.auth,
                label: body.label,
                is_active: true,
                // Reativar não pode despejar o que chegou enquanto o aparelho estava fora.
                created_at: new Date().toISOString(),
              },
              { onConflict: 'endpoint' },
            )
            .select('id')
            .single(),
        );
        return json(200, { deviceId: device?.id });
      }
      case 'remove': {
        check(await db.from('push_devices').delete().eq('id', body.deviceId).eq('user_id', userId));
        return json(200, { removed: true });
      }
      case 'test': {
        if (!vapid) return json(200, { available: false, reason: 'sem_chave' });
        if (!(await testLimiter.check(userId)).allowed)
          return json(429, { error: 'muitos_testes' });
        const device = check(
          await db
            .from('push_devices')
            .select('id, endpoint, p256dh, auth')
            .eq('id', body.deviceId)
            .eq('user_id', userId)
            .eq('is_active', true)
            .maybeSingle(),
        );
        if (!device) return json(404, { error: 'aparelho_nao_encontrado' });
        const outcome = await sendWebPush(
          device,
          { title: 'Teste de notificação do Promo Gifts', url: '/', tag: 'teste' },
          vapid,
        );
        if (outcome === 'gone') await dispatchDeps(db, vapid).deactivate(device.id);
        return json(200, { outcome });
      }
      case 'quiet': {
        const profile = check(
          await db.from('profiles').select('preferences').eq('user_id', userId).maybeSingle(),
        );
        const current = typeof profile?.preferences === 'object' ? profile.preferences : null;
        check(
          await db
            .from('profiles')
            .update({
              preferences: {
                ...current,
                dnd_enabled: body.enabled,
                dnd_start: body.start,
                dnd_end: body.end,
              },
            })
            .eq('user_id', userId),
        );
        return json(200, { saved: true });
      }
    }
  } catch (error) {
    if (error instanceof DbError && MISSING_OBJECT.has(error.code)) {
      return json(200, { available: false, reason: 'sem_banco' });
    }
    log.error('web_push_failed', { err: error });
    return json(500, { error: 'internal_error' });
  }
}

if (import.meta.main) Deno.serve(handler);
