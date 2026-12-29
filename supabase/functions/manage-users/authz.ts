import { z } from "npm:zod@3.23.8";

/**
 * Papel atribuível ao cadastrar conta pela edge `manage-users`.
 *
 * `public.is_admin()` aceita dev, admin e manager (migration 20261224230000), mas a
 * guarda desta função só exige supervisor ou acima (`is_supervisor_or_above`). Enquanto
 * o payload aceitava `admin`/`manager`, um supervisor criava uma conta administradora
 * com senha que ele mesmo define e entrava nela — escalada de privilégio dentro do
 * modelo em que supervisor não é admin no banco.
 *
 * `admin` e `manager` continuam válidos em `user_roles` para contas legadas; aqui só
 * define o que o cadastro pode atribuir.
 */
export const createRoleSchema = z.enum([
  'dev',
  'supervisor',
  'coordenador',
  'agente',
  'vendedor',
]);

export type CreateRole = z.infer<typeof createRoleSchema>;

/**
 * Papéis que `public.is_admin()` aceita. Quem os tem administra contas de verdade.
 */
const ADMIN_ROLES = ['dev', 'admin', 'manager'] as const;

/**
 * Ações que um supervisor (não admin) continua podendo executar — sempre em conta
 * que não seja admin. Editar a senha de um admin equivale a virar admin.
 */
const SUPERVISOR_ACTIONS = new Set([
  'update_email',
  'update_password',
  'update_profile',
  'delete',
]);

export type ManageUsersAction =
  | 'create'
  | 'promote_role'
  | 'update_email'
  | 'update_password'
  | 'update_profile'
  | 'delete'
  | (string & {});

export function hasAdminRole(roles: readonly string[] | null | undefined): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((r) => (ADMIN_ROLES as readonly string[]).includes(r));
}

export interface ManageUsersAccessInput {
  action: ManageUsersAction;
  callerRoles: readonly string[] | null | undefined;
  targetRoles?: readonly string[] | null;
}

export interface ManageUsersDecision {
  allowed: boolean;
  reason: string;
}

/**
 * Decisão por ação da edge `manage-users`.
 *
 * A guarda da função só exige `is_supervisor_or_above`, mas criar conta e trocar papel
 * são ações administrativas: um supervisor que cria (`createRoleSchema` já barra
 * admin/manager, mas não `dev`) ou rebaixa contas contorna a hierarquia. Aqui:
 *
 *  - `create` e `promote_role` exigem papel admin;
 *  - `update_*` e `delete` continuam liberados para supervisor, exceto sobre conta admin;
 *  - ação desconhecida cai no default fechado (admin), para que uma ação nova não
 *    nasça liberada por esquecimento.
 */
export function decideManageUsersAccess(
  input: ManageUsersAccessInput,
): ManageUsersDecision {
  const { action, callerRoles, targetRoles } = input;
  const isAdmin = hasAdminRole(callerRoles);

  if (action === 'create' || action === 'promote_role') {
    return isAdmin
      ? { allowed: true, reason: 'admin_required' }
      : { allowed: false, reason: 'admin_required' };
  }

  if (!SUPERVISOR_ACTIONS.has(action)) {
    return isAdmin
      ? { allowed: true, reason: 'admin_required' }
      : { allowed: false, reason: 'admin_required' };
  }

  if (isAdmin) return { allowed: true, reason: 'admin' };
  if (hasAdminRole(targetRoles)) {
    return { allowed: false, reason: 'target_is_admin' };
  }
  return { allowed: true, reason: 'supervisor_non_admin_target' };
}
