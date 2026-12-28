// supabase/functions/send-notification/index.ts
// BUG-EF-003 FIXED: Removido o primeiro handler OPTIONS duplicado (sem CORS headers)
//   que tornava o segundo handler (correto) inacessivel.
// BUG-NOTIF-003 FIXED: DND check agora passa user_id explicitamente à RPC
//   is_dnd_active, evitando dependência de auth.uid() que é NULL quando a função
//   é chamada com service_role_key (sem JWT de usuário autenticado).
import { getCorsHeaders } from '../_shared/cors.ts';
// BULK-SDK-FIX: Changed from esm.sh URL to npm: direct — removes import_map dependency.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { z } from "npm:zod@3.23.8";
import { castRpcResult } from "../_shared/supabase-client-adapter.ts";
import { authorizeCron } from "../_shared/dispatcher-auth.ts";
import { renderNotificationTemplate } from "./template.ts";

const NotificationSchema = z.object({
  user_id: z.string().uuid(),
  // title/message prontos OU template_code (+ variables) renderizado de notification_templates.
  title: z.string().min(1).max(500).optional(),
  message: z.string().min(1).max(5000).optional(),
  template_code: z.string().min(1).max(100).optional(),
  variables: z.record(z.union([z.string().max(1000), z.number(), z.boolean()])).optional(),
  type: z.string().max(50).optional().default('info'),
  category: z.string().max(50).optional().default('system'),
  action_url: z.string().max(2000).optional().nullable(),
  metadata: z.record(z.unknown()).optional().nullable(),
  // P08: chave determinística para deduplicação em retry
  idempotency_key: z.string().max(128).optional().nullable(),
}).refine((v) => v.template_code || (v.title && v.message), {
  message: 'Informe template_code ou title + message',
  path: ['template_code'],
});

function jsonRes(corsHeaders: Record<string, string>, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  // BUG-EF-003 FIX: Apenas UM handler OPTIONS, com getCorsHeaders(req) correto.
  // Antes havia dois: o primeiro retornava 204 sem headers CORS (bloqueando preflight),
  // o segundo nunca era alcancado.
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // Cron: exige x-cron-secret para evitar chamadas diretas nao autorizadas
  const cronAuth = await authorizeCron(req, {
    corsHeaders,
    secretEnvName: "CRON_SECRET",
    headerName: "x-cron-secret",
  });
  if (!cronAuth.ok) return cronAuth.response;

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const rawBody = await req.json();
    const parsed = NotificationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonRes(corsHeaders, { error: 'Invalid payload', details: parsed.error.flatten().fieldErrors }, 400);
    }

    const payload = parsed.data;

    // Template: busca ativo via service_role e renderiza; title/message explícitos têm precedência.
    let title = payload.title;
    let message = payload.message;
    if (payload.template_code) {
      const { data: tpl, error: tplError } = await supabase
        .from('notification_templates')
        .select('subject, body_template')
        .eq('code', payload.template_code)
        .eq('is_active', true)
        .maybeSingle();
      if (tplError) throw tplError;
      if (!tpl) {
        return jsonRes(corsHeaders, { error: 'template_not_found', template_code: payload.template_code }, 400);
      }
      const rendered = renderNotificationTemplate(tpl, payload.variables ?? {});
      if (!rendered.ok) {
        return jsonRes(corsHeaders, { error: 'missing_variables', missing: rendered.missing }, 400);
      }
      title = title ?? rendered.title;
      message = message ?? rendered.message;
    }

    // BUG-NOTIF-003 FIX: Passa p_user_id explicitamente à RPC is_dnd_active.
    // Sem isso, a RPC dependia de auth.uid() que é NULL ao usar service_role_key,
    // fazendo o DND nunca funcionar corretamente (always returning null/false).
    const { data: isDND } = await castRpcResult<{
      data: boolean | null;
      error: { message: string } | null;
    }>(supabase.rpc('is_dnd_active', { p_user_id: payload.user_id }));

    // If DND is active and not urgent, skip
    if (isDND && payload.type !== 'urgent') {
      return jsonRes(corsHeaders, {
        success: true,
        skipped: true,
        reason: 'DND active',
      });
    }

    // P08: upsert com idempotency_key — ON CONFLICT DO NOTHING quando key presente
    const row = {
      user_id: payload.user_id,
      title,
      message,
      type: payload.type,
      category: payload.category,
      action_url: payload.action_url || null,
      metadata: payload.metadata || null,
      is_read: false,
      ...(payload.idempotency_key ? { idempotency_key: payload.idempotency_key } : {}),
    };

    const { data: notification, error } = payload.idempotency_key
      ? await supabase
          .from('workspace_notifications')
          .upsert(row, { onConflict: 'idempotency_key', ignoreDuplicates: true })
          .select()
          .maybeSingle()
      : await supabase
          .from('workspace_notifications')
          .insert(row)
          .select()
          .single();

    if (error) throw error;

    // ignoreDuplicates: true retorna null quando duplicata — idempotente OK
    return jsonRes(corsHeaders, {
      success: true,
      notification_id: notification?.id ?? null,
      deduplicated: notification === null,
    });

  } catch (error) {
    console.error('[send-notification] error:', error instanceof Error ? error.message : 'unknown');
    return jsonRes(corsHeaders, { error: 'internal_error' }, 500);
  }
});
