import { describe, expect, it } from "vitest";
import { createRoleSchema } from "./authz.ts";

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
