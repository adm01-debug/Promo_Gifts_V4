/** Função real `validate-access` com a rede simulada (banco, Auth e geolocalização). */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
type Handler = (req: Request) => Promise<Response>;

let handler: Handler | null = null;
let ownIps: string[] = [];
let geoSetting: unknown = null;
let countries: string[] = [];
let visitorCountry: string | null = "BR";
let settings: Record<string, unknown> | null = null;
let blockedLog: Array<Record<string, unknown>> = [];
let geoCalls = 0;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function load(): Promise<Handler> {
  if (handler) return handler;
  Deno.env.set("SUPABASE_URL", "https://stub.supabase.co");
  Deno.env.set("SUPABASE_ANON_KEY", "anon");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
  Object.defineProperty(Deno, "serve", { configurable: true, value: (h: Handler) => { handler = h; } });

  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (url.hostname === "ip-api.com") {
      geoCalls++;
      return visitorCountry
        ? json({ status: "success", query: "203.0.113.9", city: "Campinas", regionName: "São Paulo", countryCode: visitorCountry })
        : json({ status: "fail" });
    }
    switch (url.pathname) {
      case "/auth/v1/user":
        return json({ id: USER_ID, email: "pessoa@ex.com", aud: "authenticated", role: "authenticated" });
      case "/rest/v1/user_ip_allowlist":
        assertEquals(url.searchParams.get("user_id"), `eq.${USER_ID}`);
        return json(ownIps.map((ip_address) => ({ ip_address })));
      case "/rest/v1/security_settings":
        return json(geoSetting === null ? [] : [{ setting_value: geoSetting }]);
      case "/rest/v1/geo_allowed_countries":
        return json(countries.map((country_code) => ({ country_code })));
      case "/rest/v1/access_security_settings":
        return settings ? json(settings) : json({ code: "PGRST116", message: "0 rows" }, 406);
      case "/rest/v1/access_blocked_log":
        blockedLog.push(await req.json());
        return json([], 201);
      default:
        return json({ error: `stub sem rota: ${url.pathname}` }, 500);
    }
  };
  await import("./index.ts");
  if (!handler) throw new Error("index.ts não registrou Deno.serve");
  return handler;
}

async function check(clientIp = "203.0.113.9") {
  const h = await load();
  blockedLog = [];
  geoCalls = 0;
  const res = await h(new Request("https://edge.test/validate-access", {
    method: "POST",
    headers: { Authorization: "Bearer jwt", "Content-Type": "application/json", "cf-connecting-ip": clientIp },
    body: JSON.stringify({ userAgent: "teste" }),
  }));
  assertEquals(res.status, 200);
  return await res.json();
}

function scenario(over: Partial<{ ownIps: string[]; geo: unknown; countries: string[]; country: string | null }>) {
  ownIps = over.ownIps ?? [];
  geoSetting = over.geo ?? null;
  countries = over.countries ?? [];
  visitorCountry = over.country === undefined ? "BR" : over.country;
  settings = null;
}

const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({ name: "sem nenhuma restrição cadastrada, entra e não consulta localização", ...opts, fn: async () => {
  scenario({});
  assertEquals((await check()).allowed, true);
  assertEquals(geoCalls, 0);
  assertEquals(blockedLog.length, 0);
}});

Deno.test({ name: "IP fora da lista da própria pessoa é barrado e registrado", ...opts, fn: async () => {
  scenario({ ownIps: ["198.51.100.1"] });
  const body = await check();
  assertEquals([body.allowed, body.reason], [false, "user_ip_not_allowed"]);
  assertEquals(blockedLog.map((l) => [l.email, l.ip_address, l.block_reason]), [["pessoa@ex.com", "203.0.113.9", "user_ip_not_allowed"]]);
}});

Deno.test({ name: "IP da lista, ou dentro da faixa, entra", ...opts, fn: async () => {
  scenario({ ownIps: ["198.51.100.1", "203.0.113.9"] });
  assertEquals((await check()).allowed, true);
  scenario({ ownIps: ["203.0.113.0/25"] });
  assertEquals((await check()).allowed, true);
  assertEquals((await check("203.0.113.200")).allowed, false);
}});

Deno.test({ name: "país fora da lista é barrado, com o país no registro", ...opts, fn: async () => {
  scenario({ geo: { enabled: true, mode: "whitelist" }, countries: ["BR"], country: "US" });
  const body = await check();
  assertEquals([body.allowed, body.reason, body.details.detected_country], [false, "country_not_allowed", "US"]);
  assertEquals(blockedLog[0]?.country, "US");
}});

Deno.test({ name: "país permitido, trava desligada ou local desconhecido não barram", ...opts, fn: async () => {
  scenario({ geo: { enabled: true, mode: "whitelist" }, countries: ["BR"], country: "BR" });
  assertEquals((await check()).allowed, true);
  scenario({ geo: { enabled: false, mode: "whitelist" }, countries: ["BR"], country: "US" });
  assertEquals((await check()).allowed, true);
  scenario({ geo: { enabled: true, mode: "whitelist" }, countries: ["BR"], country: null });
  assertEquals((await check()).allowed, true);
}});
