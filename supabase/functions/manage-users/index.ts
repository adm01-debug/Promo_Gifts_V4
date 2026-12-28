import { getRealClientIp } from "../_shared/client-ip.ts";
import { getCorsHeaders, handleCorsPreflightIfNeeded } from '../_shared/cors.ts';
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { z } from "npm:zod@3.23.8";
import { castRpcResult } from "../_shared/supabase-client-adapter.ts";
import { compatErrorResponse, parseJsonBody } from "../_shared/contracts/legacy-compat.ts";
import { zodErrorToFieldIssues } from "../_shared/contracts/errors.ts";
import { getOrCreateRequestId, REQUEST_ID_HEADER } from "../_shared/request-id.ts";
import { safeErrorResponse } from "../_shared/error-response.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { readJwtAal } from "../_shared/authorize.ts";
import { createRoleSchema, decideManageUsersAccess } from "./authz.ts";

/** Cerca de 100 anos: a API do Auth não aceita bloqueio sem prazo. */
const BLOQUEIO_CONTA_DESATIVADA = '876000h';

const uuidSchema = z.string().uuid();
const emailSchema = z.string().email().max(255);
// Hierarquia atual: dev > supervisor > vendedor (=agente). admin/manager
// permanecem aceitos como aliases legados de supervisor.
// O cadastro NÃO atribui admin/manager: is_admin() os aceita (20261224230000) e a
// guarda desta função só exige supervisor+, então seria escalada de privilégio.
const promotionRoleSchema = z.enum(['supervisor', 'coordenador', 'agente', 'vendedor']);

const CreateSchema = z.object({
  action: z.literal('create'),
  email: emailSchema,
  password: z.string().min(8).max(128),
  full_name: z.string().max(200).optional().default(''),
  role: createRoleSchema.optional(),
});

const UpdateEmailSchema = z.object({
  action: z.literal('update_email'),
  user_id: uuidSchema,
  new_email: emailSchema,
});

const UpdatePasswordSchema = z.object({
  action: z.literal('update_password'),
  user_id: uuidSchema,
  new_password: z.string().min(8).max(128),
});

const UpdateProfileSchema = z.object({
  action: z.literal('update_profile'),
  user_id: uuidSchema,
  full_name: z.string().trim().max(200).nullable().optional(),
  email: emailSchema.nullable().optional(),
  is_active: z.boolean().optional(),
  avatar_url: z.string().url().max(2048).nullable().optional(),
  // Bucket vatars é privado (20261206080000): o caminho é a fonte da verdade e
  // a URL gravada é uma URL assinada, que não bate com o prefixo público.
  avatar_path: z.string().max(512).nullable().optional(),
});

const DeleteSchema = z.object({
  action: z.literal('delete'),
  user_id: uuidSchema,
});

// Revoga TODAS as sessões de um usuário (GoTrue só oferece signOut global por
// usuário — não há revogação de uma sessão específica). Usado pelo painel de
// sessões ativas (/admin/sessoes).
const RevokeSessionsSchema = z.object({
  action: z.literal('revoke_sessions'),
  user_id: uuidSchema,
});

/**
 * Promoção de papel (agente <-> supervisor) com step-up:
 * exige a senha do próprio caller + justificativa que vai para auditoria.
 */
const PromoteRoleSchema = z.object({
  action: z.literal('promote_role'),
  user_id: uuidSchema,
  new_role: promotionRoleSchema,
  caller_password: z.string().min(1).max(128),
  reason: z.string().trim().min(10, 'Justificativa muito curta').max(500),
});

const PayloadSchema = z.discriminatedUnion('action', [
  CreateSchema,
  UpdateEmailSchema,
  UpdatePasswordSchema,
  UpdateProfileSchema,
  DeleteSchema,
  RevokeSessionsSchema,
  PromoteRoleSchema,
]);

function jsonRes(corsHeaders: Record<string, string>, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: 'manage-users', requestId, req });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Verify the caller is an admin
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonRes(corsHeaders, { error: 'Não autorizado' }, 401);
    }

    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) {
      return jsonRes(corsHeaders, { error: 'Não autorizado' }, 401);
    }

    // Verificação de papel via SECURITY DEFINER (compat com hierarquia atual).
    const { data: isSupOrAbove, error: sopErr } = await castRpcResult<{
      data: boolean | null;
      error: { message: string } | null;
    }>(supabaseAdmin.rpc(
      'is_supervisor_or_above',
      { _user_id: caller.id }
    ));
    if (sopErr || !isSupOrAbove) {
      return jsonRes(corsHeaders, { error: 'Apenas supervisores podem gerenciar usuários' }, 403);
    }

    // Validate input with Zod
    const read = parseJsonBody(await req.text().catch(() => ""));
    if (!read.ok) {
      return compatErrorResponse(read.code, corsHeaders, { error: 'Dados inválidos' }, [], 'Dados inválidos');
    }
    const parsed = PayloadSchema.safeParse(read.body);
    if (!parsed.success) {
      return compatErrorResponse(
        'validation_failed', corsHeaders,
        { error: 'Dados inválidos', details: parsed.error.flatten().fieldErrors },
        zodErrorToFieldIssues(parsed.error),
        'Dados inválidos',
      );
    }

    const payload = parsed.data;

    // Papéis do caller lidos de user_roles com service role: a decisão por ação
    // (authz.ts) não depende de is_admin() já estar atualizado em produção.
    const { data: callerRoleRows, error: callerRoleErr } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', caller.id);
    if (callerRoleErr) {
      log.error('falha ao ler papel do caller', { error: callerRoleErr.message });
      return jsonRes(corsHeaders, { error: 'Falha ao verificar papel' }, 500);
    }
    const callerRoles = (callerRoleRows ?? []).map((r: { role: string }) => r.role);

    let requiresDev = false;
    let targetRoles: string[] | null = null;
    if (payload.action === 'create') {
      requiresDev = payload.role === 'dev';
    } else if (
      payload.action === 'update_email' ||
      payload.action === 'update_password' ||
      payload.action === 'update_profile' ||
      payload.action === 'delete'
    ) {
      const { data: targetRoleRows, error: targetRoleErr } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', payload.user_id);
      if (targetRoleErr) {
        log.error('falha ao ler papel do usuário alvo', {
          target_user_id: payload.user_id,
          error: targetRoleErr.message,
        });
        return jsonRes(corsHeaders, { error: 'Falha ao verificar papel do usuário alvo' }, 500);
      }
      targetRoles = (targetRoleRows ?? []).map((r: { role: string }) => r.role);
      requiresDev = targetRoles.includes('dev');
    }
    const access = decideManageUsersAccess({ action: payload.action, callerRoles, targetRoles });
    if (!access.allowed) {
      return jsonRes(corsHeaders, { error: access.error }, access.status);
    }
    if (requiresDev) {
      const { data: callerIsDev, error: callerDevErr } = await supabaseAdmin.rpc(
        'has_role',
        { _user_id: caller.id, _role: 'dev' }
      );
      if (callerDevErr || !callerIsDev) {
        return jsonRes(corsHeaders, { error: 'Apenas devs podem gerenciar contas Dev' }, 403);
      }
    }

    if (payload.action === 'create') {
      const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: payload.email,
        password: payload.password,
        email_confirm: true,
        user_metadata: { full_name: payload.full_name || '' },
      });

      if (createError) {
        return jsonRes(corsHeaders, { error: createError.message }, 400);
      }

      if (payload.role && payload.role !== 'vendedor' && newUser.user) {
        // O papel padrão nasce por gatilho; sem linha alterada, a pessoa ficou como vendedor.
        const { data: roleRows, error: roleErr } = await supabaseAdmin
          .from('user_roles')
          .update({ role: payload.role })
          .eq('user_id', newUser.user.id)
          .select('user_id');
        if (roleErr || !roleRows?.length) {
          log.error('conta criada sem o papel pedido', {
            target_user_id: newUser.user.id,
            error: roleErr?.message ?? 'nenhuma linha alterada',
          });
          return jsonRes(
            corsHeaders,
            {
              error:
                'Conta criada, mas o papel não foi gravado: ela está como vendedor. Ajuste o papel na lista.',
              user_id: newUser.user.id,
            },
            502,
          );
        }
      }

      return jsonRes(corsHeaders, { success: true, user_id: newUser.user?.id });
    }

    if (payload.action === 'update_email') {
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
        payload.user_id,
        { email: payload.new_email }
      );

      if (updateError) {
        return jsonRes(corsHeaders, { error: updateError.message }, 400);
      }

      await supabaseAdmin.from('profiles').update({ email: payload.new_email }).eq('user_id', payload.user_id);
      return jsonRes(corsHeaders, { success: true });
    }

    if (payload.action === 'update_password') {
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
        payload.user_id,
        { password: payload.new_password }
      );

      if (updateError) {
        return jsonRes(corsHeaders, { error: updateError.message }, 400);
      }

      return jsonRes(corsHeaders, { success: true });
    }

    if (payload.action === 'update_profile') {
      const avatarPrefix = `${supabaseUrl}/storage/v1/object/public/avatars/`;
      const avatarOwner = payload.avatar_path?.split('/')[0];
      if (payload.avatar_path && avatarOwner !== payload.user_id) {
        return jsonRes(corsHeaders, { error: 'Caminho de foto inválido' }, 400);
      }
      if (
        payload.avatar_url &&
        !payload.avatar_url.startsWith(avatarPrefix) &&
        // From 20261206080000 the bucket is private, so uploads register a signed URL.
        !payload.avatar_url.includes('/storage/v1/object/sign/avatars/')
      ) {
        return jsonRes(corsHeaders, { error: 'URL de foto inválida' }, 400);
      }

      const { data: currentProfile, error: currentErr } = await supabaseAdmin
        .from('profiles')
        .select('email')
        .eq('user_id', payload.user_id)
        .maybeSingle();
      if (currentErr) {
        log.error('falha ao ler perfil do usuário alvo', {
          target_user_id: payload.user_id,
          error: currentErr.message,
        });
        return jsonRes(corsHeaders, { error: 'Falha ao ler perfil do usuário' }, 500);
      }
      if (!currentProfile) {
        return jsonRes(corsHeaders, { error: 'Usuário não encontrado' }, 404);
      }

      if (payload.email && payload.email !== currentProfile.email) {
        const { error: emailErr } = await supabaseAdmin.auth.admin.updateUserById(
          payload.user_id,
          { email: payload.email }
        );
        if (emailErr) {
          return jsonRes(corsHeaders, { error: emailErr.message }, 400);
        }
      }

      const updates: Record<string, unknown> = {};
      if (payload.full_name !== undefined) updates.full_name = payload.full_name || null;
      if (payload.email !== undefined) updates.email = payload.email;
      if (payload.is_active !== undefined) updates.is_active = payload.is_active;
      if (payload.avatar_url !== undefined) updates.avatar_url = payload.avatar_url;
      if (payload.avatar_path !== undefined) updates.avatar_path = payload.avatar_path;
      if (Object.keys(updates).length === 0) {
        return jsonRes(corsHeaders, { error: 'Nenhum campo para atualizar' }, 400);
      }

      const { data: updatedRows, error: profileErr } = await supabaseAdmin
        .from('profiles')
        .update(updates)
        .eq('user_id', payload.user_id)
        .select('user_id');
      if (profileErr) {
        log.error('falha ao atualizar perfil', {
          target_user_id: payload.user_id,
          error: profileErr.message,
        });
        return jsonRes(corsHeaders, { error: 'Falha ao atualizar perfil' }, 500);
      }
      if (!updatedRows || updatedRows.length === 0) {
        return jsonRes(corsHeaders, { error: 'Usuário não encontrado' }, 404);
      }

      // P1 (2026-12-02): desativar sem encerrar sessão deixava funcionário
      // desligado logado e operando até o refresh token expirar sozinho.
      // `fn_revoke_sessions_on_deactivate` (migration 20261202144500) só aceita
      // alvo com is_active = false — e o update acima acabou de gravar isso,
      // nesta ordem de propósito.
      //
      // Chamada com callerClient (JWT do caller): a guarda interna usa
      // auth.uid(), que com service role seria NULL.
      //
      // A RPC dev-only admin_revoke_user_sessions não serve aqui: exige papel
      // dev + aal=aal2, e quem desativa é supervisor+.
      let sessionsRevoked: boolean | null = null;
      if (payload.is_active !== undefined) {
        // `profiles.is_active` só é lido na tela de entrada. O bloqueio que vale no
        // servidor é o do Auth, e reativar precisa desfazê-lo.
        const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(payload.user_id, {
          ban_duration: payload.is_active ? 'none' : BLOQUEIO_CONTA_DESATIVADA,
        });
        if (banErr) {
          log.error('falha ao ajustar o bloqueio da conta', {
            target_user_id: payload.user_id,
            error: banErr.message,
          });
          return jsonRes(
            corsHeaders,
            { error: 'Perfil atualizado, mas o bloqueio da conta falhou. Tente de novo.' },
            502,
          );
        }
      }
      if (payload.is_active === false) {
        const { error: revokeErr } = await callerClient.rpc(
          'fn_revoke_sessions_on_deactivate',
          { _user_id: payload.user_id },
        );
        sessionsRevoked = !revokeErr;
        if (revokeErr) {
          // NÃO derruba a desativação: o perfil já está inativo, que é o
          // efeito principal. Mas o chamador tem de saber que a sessão segue
          // viva, senão volta o silêncio que criou este bug.
          log.error('falha ao revogar sessões após desativar usuário', {
            target_user_id: payload.user_id,
            error: revokeErr.message,
          });
        }
      }

      return jsonRes(corsHeaders, { success: true, sessions_revoked: sessionsRevoked });
    }

    if (payload.action === 'delete') {
      if (payload.user_id === caller.id) {
        return jsonRes(corsHeaders, { error: 'Não é possível excluir seu próprio usuário' }, 400);
      }

      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(payload.user_id);

      if (deleteError) {
        return jsonRes(corsHeaders, { error: deleteError.message }, 400);
      }

      return jsonRes(corsHeaders, { success: true });
    }

    if (payload.action === 'revoke_sessions') {
      // Rota /admin/sessoes é devOnly + AAL2 — espelha a restrição aqui no
      // servidor: a guarda global da função só garante supervisor+, então a
      // action exige o papel dev e claim aal=aal2 do JWT do caller.
      const { data: isDev, error: devErr } = await supabaseAdmin.rpc(
        'has_role',
        { _user_id: caller.id, _role: 'dev' }
      );
      if (devErr || !isDev) {
        return jsonRes(corsHeaders, { error: 'Apenas devs podem revogar sessões' }, 403);
      }
      const callerToken = authHeader.replace(/^Bearer\s+/i, '');
      const aal = readJwtAal(callerToken);
      if (aal !== 'aal2') {
        return jsonRes(corsHeaders, { error: 'aal2_required', message: 'MFA assurance level 2 is required' }, 403);
      }

      if (payload.user_id === caller.id) {
        return jsonRes(
          corsHeaders,
          { error: 'Para revogar suas próprias sessões use a opção de logout nos outros dispositivos' },
          400
        );
      }

      // auth.admin.signOut exige o JWT da sessão alvo — um user_id não é
      // aceito. admin_revoke_user_sessions (migration 20261015150000)
      // revoga refresh_tokens + hmac v2 e marca revoke_all_user_tokens.
      // Chamada via callerClient (JWT do dev): auth.uid() com service role
      // seria NULL e a guarda dev+aal2 dentro da RPC rejeitaria a chamada.
      const { error: revokeError } = await callerClient.rpc(
        'admin_revoke_user_sessions',
        { _user_id: payload.user_id }
      );
      if (revokeError) {
        log.error('admin_revoke_user_sessions falhou', {
          target_user_id: payload.user_id,
          error: revokeError.message,
        });
        // Erros SQL não voltam ao cliente — podem expor internals do banco.
        return jsonRes(corsHeaders, { error: 'Falha ao revogar sessões' }, 400);
      }

      const ipAddress = getRealClientIp(req);

      const { error: auditError } = await supabaseAdmin
        .from('admin_audit_log')
        .insert({
          user_id: caller.id,
          action: 'session.revoke_all',
          resource_type: 'auth',
          resource_id: payload.user_id,
          status: 'success',
          source: 'manage-users.revoke_sessions',
          details: { target_user_id: payload.user_id, scope: 'global' },
          ip_address: ipAddress,
          user_agent: req.headers.get('user-agent') ?? null,
        });
      if (auditError) {
        log.error('audit insert falhou após revoke_sessions', {
          target_user_id: payload.user_id,
          error: auditError.message,
        });
      }

      return jsonRes(corsHeaders, { success: true, audit_logged: !auditError });
    }

    if (payload.action === 'promote_role') {
      // Não pode alterar a si mesmo (evita rebaixamento acidental do único supervisor).
      if (payload.user_id === caller.id) {
        return jsonRes(corsHeaders, { error: 'Você não pode alterar seu próprio papel' }, 400);
      }

      // Step-up: revalida a senha do caller via signInWithPassword usando anon client isolado.
      if (!caller.email) {
        return jsonRes(corsHeaders, { error: 'Conta sem e-mail — step-up indisponível' }, 400);
      }
      const stepUpClient = createClient(supabaseUrl, anonKey);
      const { error: stepUpErr } = await stepUpClient.auth.signInWithPassword({
        email: caller.email,
        password: payload.caller_password,
      });
      if (stepUpErr) {
        return jsonRes(corsHeaders, { error: 'Senha incorreta' }, 401);
      }

      // Carrega papel atual do alvo para validar e auditar a transição.
      const { data: targetRows, error: targetErr } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', payload.user_id);
      if (targetErr) {
        return safeErrorResponse(targetErr, { corsHeaders, logLabel: "[manage-users] fetch user_roles error", publicMessage: "db_error" });
      }
      const previousRole = targetRows?.[0]?.role ?? 'vendedor';
      const normalizedPrev =
        previousRole === 'admin' || previousRole === 'manager' ? 'supervisor' : previousRole;
      if (normalizedPrev === 'dev') {
        return jsonRes(
          corsHeaders,
          { error: 'O papel Dev só pode ser alterado por outro Dev em fluxo dedicado' },
          403
        );
      }
      if (normalizedPrev === payload.new_role) {
        return jsonRes(corsHeaders, { error: 'Usuário já possui esse papel' }, 400);
      }

      // Aplica a mudança via service role (bypassa RLS de forma controlada).
      let upsertErr;
      if (targetRows && targetRows.length > 0) {
        ({ error: upsertErr } = await supabaseAdmin
          .from('user_roles')
          .update({ role: payload.new_role })
          .eq('user_id', payload.user_id));
      } else {
        ({ error: upsertErr } = await supabaseAdmin
          .from('user_roles')
          .insert({ user_id: payload.user_id, role: payload.new_role }));
      }
      if (upsertErr) {
        return safeErrorResponse(upsertErr, { corsHeaders, logLabel: "[manage-users] upsert user_roles error", publicMessage: "db_error" });
      }

      // Auditoria
      await supabaseAdmin.from('admin_audit_log').insert({
        user_id: caller.id,
        action: payload.new_role === 'supervisor' ? 'role.promote' : 'role.demote',
        resource_type: 'user_roles',
        resource_id: payload.user_id,
        status: 'success',
        source: 'manage-users.promote_role',
        details: {
          previous_role: previousRole,
          new_role: payload.new_role,
          reason: payload.reason,
        },
        ip_address:
          req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
          req.headers.get('x-real-ip') ??
          null,
        user_agent: req.headers.get('user-agent') ?? null,
      });

      return jsonRes(corsHeaders, {
        success: true,
        previous_role: previousRole,
        new_role: payload.new_role,
      });
    }

    return jsonRes(corsHeaders, { error: 'Ação inválida' }, 400);

  } catch (error: unknown) {
    return safeErrorResponse(error, { corsHeaders, logLabel: "[manage-users] unhandled error", publicMessage: "internal_error" });
  }
});
