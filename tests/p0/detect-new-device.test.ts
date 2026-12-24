/**
 * P0 - detect-new-device: handler real com Supabase em memoria.
 *
 * Antes existia apenas um `it.todo` dizendo "dispara notificacao no primeiro
 * login de novo IP" - sem nenhum teste. Aqui a edge de producao e carregada e
 * o banco e um query builder falso que responde por tabela.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type EdgeHandler = (req: Request) => Response | Promise<Response>;

const FUNCTIONS_BASE = "https://doufsnock.invalid/functions/v1";
const USER_ID = "22222222-2222-4222-8222-222222222222";

const tables: Record<string, unknown[]> = {
  user_known_devices: [],
  device_login_notifications: [],
  workspace_notifications: [],
  user_token_revocations: [],
  user_roles: [],
};
const inserts: Array<{ table: string; row: Record<string, unknown> }> = [];
let knownDevices: Array<{ id: string }> = [];
let lastLoginIp: string | null = null;

function builder(table: string) {
  const b: Record<string, unknown> = {};
  const self = () => b;
  b.select = self;
  b.eq = self;
  b.order = self;
  b.limit = self;
  b.update = self;
  b.insert = (row: Record<string, unknown>) => {
    inserts.push({ table, row });
    return b;
  };
  b.maybeSingle = async () => {
    if (table === "user_known_devices") {
      return { data: knownDevices[0] ?? null, error: null };
    }
    if (table === "device_login_notifications") {
      return { data: lastLoginIp ? { ip_address: lastLoginIp } : null, error: null };
    }
    return { data: null, error: null };
  };
  b.single = async () => ({ data: { id: "device-new" }, error: null });
  b.then = (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null });
  return b;
}

vi.mock("npm:@supabase/supabase-js@2.49.4", async () => {
  const real = await import("@supabase/supabase-js");
  return {
    createClient: () => ({
      auth: {
        getUser: async () => ({
          data: { user: { id: USER_ID, email: "user@promo.test" } },
          error: null,
        }),
      },
      from: (table: string) => builder(table),
    }),
    createClientReal: real.createClient,
  };
});

let serveSlot: EdgeHandler | undefined;
(globalThis as unknown as { Deno: unknown }).Deno = {
  serve: (fn: EdgeHandler) => {
    serveSlot = fn;
    return {};
  },
  env: {
    get: (key: string) =>
      ({
        SUPABASE_URL: "https://detect-new-device-contract.invalid",
        SUPABASE_ANON_KEY: "anon-contract-only",
        SUPABASE_SERVICE_ROLE_KEY: "service-role-contract-only",
      })[key],
  },
};

const handler = (await import("../../supabase/functions/detect-new-device/index.ts"),
serveSlot ?? (serveSlot as unknown as EdgeHandler)!) as EdgeHandler;

function post(body: unknown, ip = "203.0.113.10"): Request {
  return new Request(`${FUNCTIONS_BASE}/detect-new-device`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer jwt-p0",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

function body(fingerprint = "fp-abc") {
  return {
    userId: USER_ID,
    userEmail: "user@promo.test",
    deviceInfo: {
      fingerprint,
      userAgent: "Mozilla/5.0",
      browserName: "Chrome",
      osName: "Windows",
      deviceType: "desktop",
    },
  };
}

describe("P0 - detect-new-device (handler real)", () => {
  beforeEach(() => {
    inserts.length = 0;
    knownDevices = [];
    lastLoginIp = null;
    for (const k of Object.keys(tables)) tables[k].length = 0;
  });

  it("primeiro login de dispositivo novo: registra o device e cria alerta de seguranca", async () => {
    const res = await handler(post(body()));
    const json = (await res.json()) as { isNewDevice: boolean; isNewIP: boolean };

    expect(res.status).toBe(200);
    expect(json).toMatchObject({ isNewDevice: true, isNewIP: false });
    expect(inserts.map((i) => i.table)).toEqual([
      "user_known_devices",
      "device_login_notifications",
      "workspace_notifications",
    ]);
    const alert = inserts[2].row;
    expect(alert.type).toBe("security");
    expect(alert.title).toBe("Novo dispositivo detectado");
  });

  it("dispositivo conhecido no mesmo IP: nao dispara alerta", async () => {
    knownDevices = [{ id: "device-1" }];
    lastLoginIp = "203.0.113.10";

    const json = (await (await handler(post(body()))).json()) as {
      isNewDevice: boolean;
      isNewIP: boolean;
    };

    expect(json).toMatchObject({ isNewDevice: false, isNewIP: false });
    expect(inserts.filter((i) => i.table === "workspace_notifications")).toHaveLength(0);
  });

  it("dispositivo conhecido vindo de IP diferente: alerta de novo IP", async () => {
    knownDevices = [{ id: "device-1" }];
    lastLoginIp = "198.51.100.7";

    const json = (await (await handler(post(body()))).json()) as { isNewIP: boolean };

    expect(json.isNewIP).toBe(true);
    expect(inserts[inserts.length - 1].row.title).toBe("Novo IP detectado");
  });

  it("userId do corpo diferente do JWT -> 403 sem tocar o banco", async () => {
    const res = await handler(post({ ...body(), userId: "33333333-3333-4333-8333-333333333333" }));

    expect(res.status).toBe(403);
    expect(inserts).toHaveLength(0);
  });

  it("payload invalido -> 400 com os campos recusados", async () => {
    const res = await handler(post({ userId: USER_ID, userEmail: "nao-e-email" }));

    expect(res.status).toBe(400);
    const json = (await res.json()) as { details: Record<string, unknown> };
    expect(Object.keys(json.details)).toEqual(expect.arrayContaining(["userEmail", "deviceInfo"]));
  });
});
