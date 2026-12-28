import { describe, expect, it } from "vitest";
import { createRoleSchema, decideManageUsersAccess } from "./authz.ts";

describe("manage-users: papel atribuível no cadastro", () => {
  it("rejeita os rótulos que passam em is_admin() e não são atribuíveis", () => {
    expect(createRoleSchema.safeParse("admin").success).toBe(false);
    expect(createRoleSchema.safeParse("manager").success).toBe(false);
  });

  it("aceita os papéis operacionais", () => {
    for (const role of ["supervisor", "coordenador", "agente", "vendedor"]) {
      expect(createRoleSchema.safeParse(role).success).toBe(true);
    }
  });

  it("aceita dev — quem concede é que precisa ser dev", () => {
    expect(createRoleSchema.safeParse("dev").success).toBe(true);
  });
});

describe("manage-users: quem pode fazer o quê", () => {
  const conta = ["update_email", "update_password", "update_profile", "delete"];

  it.each(["create", "promote_role", "revoke_sessions", "acao_nova"])(
    "supervisor é recusado em %s",
    (action) => {
      expect(decideManageUsersAccess({ action, callerRoles: ["supervisor"] }).allowed).toBe(false);
    },
  );

  it.each(conta)("supervisor faz %s na equipe, nunca em conta de administrador", (action) => {
    const decide = (alvo: string) =>
      decideManageUsersAccess({ action, callerRoles: ["supervisor"], targetRoles: [alvo] }).allowed;
    expect(decide("vendedor")).toBe(true);
    for (const alvo of ["admin", "dev", "manager"]) expect(decide(alvo)).toBe(false);
  });

  it("admin, manager e dev passam", () => {
    for (const papel of ["admin", "manager", "dev"]) {
      for (const action of ["create", "promote_role", ...conta]) {
        expect(
          decideManageUsersAccess({ action, callerRoles: [papel], targetRoles: ["admin"] }).allowed,
        ).toBe(true);
      }
    }
  });
});
