// supabase/functions/_shared/roles.ts
// --------------------------------------------------------------
// SSOT do modelo de papeis para as edges.
//
// `app_role` no banco tem 7 valores (enum criado em
// supabase/migrations e espelhado em src/contexts/AuthContext.tsx). Antes
// desta unificacao cada helper de edge declarava a sua propria union com 5
// valores e um ROLE_RANK proprio: `manager` e `coordenador` simplesmente nao
// existiam, e `dispatcher-auth.ts` fazia `.filter((r) => r in ROLE_RANK)`,
// descartando o papel em silencio -> usuario com apenas `manager` caia em
// `highestRole = null` e recebia 403 `insufficient_role`.
//
// Ranks espelham o que o banco ja decide em RLS:
//   - `is_supervisor_or_above()` = role IN ('dev','supervisor','admin','manager')
//     -> supervisor/admin/manager sao a mesma tier (2);
//   - `is_coord_or_above()` delega para `is_supervisor_or_above()`, que NAO
//     inclui `coordenador` -> tier-base;
//   - `vendedor`/`agente` sao a tier-base (1);
//   - `dev` e o topo (3).

export const APP_ROLES = [
  "dev",
  "supervisor",
  "admin",
  "manager",
  "coordenador",
  "agente",
  "vendedor",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export const ROLE_RANK: Record<AppRole, number> = {
  vendedor: 1,
  agente: 1,
  coordenador: 1,
  supervisor: 2,
  admin: 2,
  manager: 2,
  dev: 3,
};

/** Rank de um papel desconhecido/nulo: 0 = sem acesso hierarquico. */
export function roleRank(role: string | null | undefined): number {
  return role != null && (APP_ROLES as readonly string[]).includes(role)
    ? ROLE_RANK[role as AppRole]
    : 0;
}
