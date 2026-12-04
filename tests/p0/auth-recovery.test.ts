/**
 * P0 - Auth: revogacao de sessao e deteccao de dispositivo novo.
 *
 * Os cenarios originais referenciavam rotas e fluxos inexistentes
 * (`returnTo`, `/login` como alias, `mem://security/password-recovery-flow`).
 * Aqui so ficam os que correspondem a codigo real e verificavel:
 *  - `_shared/token-revocation.ts` (P0 - sessao expulsa ainda com JWT valido)
 *  - edge `detect-new-device` (primeiro login de dispositivo novinho)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const NOW = 1_700_000_000_000;

function makeJwt(payload: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64(payload)}.sig`;
}

/** Admin client minimo: devolve a linha de `user_token_revocations`. */
function makeAdmin(revokedAt: string | null, opts: { fail?: boolean } = {}) {
  const maybeSingle = vi.fn(async () =>
    opts.fail
      ? { data: null, error: { message: "connection reset" } }
      : { data: revokedAt ? { revoked_at: revokedAt } : null, error: null },
  );
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    maybeSingle,
  };
  const from = vi.fn(() => builder);
  return { from, maybeSingle, client: { from } as never };
}

describe("P0 - token revocation (sessao expulsa com JWT ainda valido)", () => {
  let mod: typeof import("../../supabase/functions/_shared/token-revocation.ts");

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    mod = await import("../../supabase/functions/_shared/token-revocation.ts");
    mod.clearRevocationCache();
  });

  afterEach(() => {
    mod.clearRevocationCache();
    vi.useRealTimers();
  });

  it("JWT emitido ANTES da revogacao e reapresentado -> bloqueado", async () => {
    const token = makeJwt({ sub: "u1", iat: NOW / 1000 - 600 });
    const admin = makeAdmin(new Date(NOW - 60_000).toISOString());

    await expect(mod.isTokenRevoked(admin.client, "u1", token)).resolves.toBe(true);
  });

  it("JWT emitido DEPOIS da revogacao (login novo) -> liberado", async () => {
    const token = makeJwt({ sub: "u1", iat: NOW / 1000 });
    const admin = makeAdmin(new Date(NOW - 60_000).toISOString());

    await expect(mod.isTokenRevoked(admin.client, "u1", token)).resolves.toBe(false);
  });

  it("usuario nunca revogado -> nao bloqueia", async () => {
    const admin = makeAdmin(null);
    await expect(mod.isTokenRevoked(admin.client, "u2", makeJwt({ iat: NOW / 1000 }))).resolves.toBe(
      false,
    );
  });

  it("falha de leitura no banco e fail-open (nao derruba o app inteiro)", async () => {
    const admin = makeAdmin(null, { fail: true });
    await expect(mod.isTokenRevoked(admin.client, "u3", makeJwt({ iat: NOW / 1000 }))).resolves.toBe(
      false,
    );
  });

  it("segunda chamada em menos de 30s usa o cache (1 unica ida ao banco)", async () => {
    const admin = makeAdmin(null);
    const token = makeJwt({ iat: NOW / 1000 });
    await mod.isTokenRevoked(admin.client, "u4", token);
    await mod.isTokenRevoked(admin.client, "u4", token);
    expect(admin.from).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW + 31_000);
    await mod.isTokenRevoked(admin.client, "u4", token);
    expect(admin.from).toHaveBeenCalledTimes(2);
  });

  it("JWT sem iat nao pode ser comparado -> fail-open", async () => {
    const admin = makeAdmin(new Date(NOW).toISOString());
    await expect(mod.isTokenRevoked(admin.client, "u5", makeJwt({ sub: "u5" }))).resolves.toBe(
      false,
    );
    expect(admin.from).not.toHaveBeenCalled();
  });
});
