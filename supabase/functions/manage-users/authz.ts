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

/** Papéis que `public.is_admin()` aceita: conta com um deles só é gerida por quem também é admin. */
const ADMIN_ROLES = ['dev', 'admin', 'manager'];

export function isAdminAccount(roles: readonly string[]): boolean {
  return roles.some((role) => ADMIN_ROLES.includes(role));
}
