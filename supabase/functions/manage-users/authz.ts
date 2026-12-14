/**
 * Autorização por ação da edge manage-users.
 *
 * A guarda de entrada (index.ts) só exige supervisor ou acima. Desde a migration
 * 20261224230000_is_admin_sem_supervisor, supervisor não é mais administrador no banco:
 * `is_admin()` = papéis dev, admin ou manager. A edge usa service role, então sem esta
 * checagem um supervisor criaria conta já como admin ou trocaria a senha de um admin.
 *
 * Regra:
 *  - Criar conta e conceder papel (`create`, `promote_role`) e qualquer outra ação: exige admin.
 *  - Exceção explícita para o supervisor: editar, trocar e-mail/senha e excluir contas da
 *    equipe (SUPERVISOR_ACTIONS), só quando a conta alvo não é de administrador.
 *  - `revoke_sessions` continua exigindo dev + AAL2 no index.ts (dev é admin aqui).
 */

/** Papéis que `public.is_admin(uuid)` aceita (migration 20261224230000). */
export const ADMIN_ROLES: readonly string[] = ['dev', 'admin', 'manager'];

/** Únicas ações que um supervisor sem papel de admin pode executar. */
export const SUPERVISOR_ACTIONS: ReadonlySet<string> = new Set([
  'update_email',
  'update_password',
  'update_profile',
  'delete',
]);

export function hasAdminRole(roles: readonly string[] | null | undefined): boolean {
  return (roles ?? []).some((r) => ADMIN_ROLES.includes(r));
}

export type ManageUsersDecision =
  | { allowed: true }
  | { allowed: false; status: 403; error: string };

export function decideManageUsersAccess(input: {
  action: string;
  callerRoles: readonly string[] | null | undefined;
  /** Papéis da conta alvo, nas ações que têm `user_id`. */
  targetRoles?: readonly string[] | null;
}): ManageUsersDecision {
  if (hasAdminRole(input.callerRoles)) return { allowed: true };

  if (!SUPERVISOR_ACTIONS.has(input.action)) {
    return {
      allowed: false,
      status: 403,
      error: 'Apenas administradores podem criar contas ou alterar papéis',
    };
  }

  if (hasAdminRole(input.targetRoles)) {
    return {
      allowed: false,
      status: 403,
      error: 'Apenas administradores podem alterar contas de administrador',
    };
  }

  return { allowed: true };
}
