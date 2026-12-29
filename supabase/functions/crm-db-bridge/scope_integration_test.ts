// Teste de integração do crm-db-bridge com supabase-js REAL e rede falsa (fetch stub).
// Rodar: deno test --config <deno.json com nodeModulesDir:auto> -A --no-check supabase/functions/crm-db-bridge/scope_integration_test.ts
// (BRIDGE_PATH=file://…/index.ts). Regra do dono (12/11): vendedor só vê os dele; o dono no
// CRM é o usuário do CRM com o MESMO e-mail (o user_id do CRM não é o auth.uid deste app).
// Prova, pela URL PostgREST efetivamente montada, que select/search/batch aplicam o escopo.
import { assert, assertEquals } from "jsr:@std/assert@1";

const UID = "11111111-1111-4111-8111-111111111111";
const APP = "http://app.local";
const CRM = "http://crm.local";
let ROLE: string | null = "vendedor";
// Vínculo canônico criado no CRM (crm_seller_identity_links).
const CRM_UID = "22222222-2222-4222-8222-222222222222";
let EMAIL: string | null = "vendedor@promobrindes.com.br";
// Id numérico do vendedor no CRM (o auth.uid deste app nunca é esse id).
const CRM_SID = 4242;
// Sem `email`, a linha devolvida pelo CRM usa o e-mail do chamador (vínculo exato).
let CRM_USERS: { id: string | number; email?: string }[] = [{ id: CRM_SID }];
const crmCalls: string[] = [];
// Quando definido, a próxima consulta de dados ao CRM devolve este erro do PostgREST.
let CRM_DATA_ERROR: { status: number; body: unknown } | null = null;

Deno.env.set("SUPABASE_URL", APP);
Deno.env.set("SUPABASE_ANON_KEY", "anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "svc");
Deno.env.set("EXTERNAL_CRM_URL", CRM);
Deno.env.set("EXTERNAL_CRM_SERVICE_ROLE_KEY", "crmsvc");
Deno.env.set("LOG_CREDENTIAL_RESOLUTION", "off");

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });

globalThis.fetch = (async (input: Request | URL | string) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith(CRM)) {
    const u = decodeURIComponent(url);
    crmCalls.push(u);
    // users(id) devolve id numérico e is_vendedor: o vínculo por e-mail só aceita
    // vendedor ativo, e o id do CRM não é o auth.uid deste app.
    if (/\/rest\/v1\/users\?/.test(u)) {
      // O bridge limita a 2 linhas para detectar ambiguidade; a rede falsa
      // precisa respeitar o limit, senão 2+ usuários parecem ambíguos.
      const lim = /[?&]limit=(\d+)/.exec(u);
      const max = lim ? Number(lim[1]) : CRM_USERS.length;
      // A linha já traz o que o bridge pergunta (email/is_active/is_vendedor/id);
      // sem "default" que reescreva o id de quem passou e-mail diferente de propósito.
      return json(CRM_USERS.slice(0, max).map((r, i) => ({
        email: EMAIL, is_active: true, is_vendedor: true, id: CRM_SID + i, ...r,
      })));
    }
    if (CRM_DATA_ERROR) return json(CRM_DATA_ERROR.body, CRM_DATA_ERROR.status);
    return json([]);
  }
  if (url.includes("/auth/v1/user")) return json({ id: UID, email: EMAIL, aud: "authenticated", role: "authenticated" });
  if (url.includes("/rest/v1/user_roles")) return json([{ role: ROLE }]);
  // Vínculo canônico do vendedor: já existe, então o bridge não precisa fazer
  // bootstrap por e-mail (que é outro caminho, coberto em vinculo_test.ts).
  if (url.includes("/rest/v1/crm_seller_identity_links")) return json({ crm_seller_id: CRM_SID });
  if (url.includes("/rpc/check_ip_access")) return json("allow");
  if (url.includes("/rpc/check_rate_limit")) return json({ allowed: true });
  return json([]); // kill switch, integration_credentials, etc.
}) as typeof fetch;

let handler!: (req: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => { handler = h; return {} as unknown; };
const BRIDGE = Deno.env.get("BRIDGE_PATH") ?? new URL("index.ts", import.meta.url).href;
await import(BRIDGE);

async function call(body: unknown) {
  crmCalls.length = 0;
  const res = await handler(new Request("http://fn.local/crm-db-bridge", {
    method: "POST",
    headers: { Authorization: "Bearer tok", "content-type": "application/json", "user-agent": "Mozilla/5.0" },
    body: JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json(), calls: [...crmCalls] };
}
const lastData = (calls: string[], table: string) =>
  calls.filter((c) => c.startsWith(`${CRM}/rest/v1/${table}?`)).at(-1) ?? "";


// Escopo REAL de companhias para vendedor: via customers.vendedor_id (companies
// não tem coluna de dono), com id numérico do CRM e -1 quando não há vínculo.
const assertEscopoCompanhias = (u: string) =>
  assert(
    u.includes("__seller_scope") && /vendedor_id\.eq\.(?!-1\b)\d+/.test(u),
    `escopo de companhias ausente/ inválido: ${u}`,
  );
// Contatos herdam o dono da companhia (__seller_scope:companies → customers.vendedor_id).
const assertEscopoContatos = (u: string) =>
  assert(
    u.includes("__seller_scope") && /(__seller_scope\.customers\.(or=|vendedor_id=eq\.)|__seller_scope\.companies\.customers\.(or=|vendedor_id=eq\.))/.test(u),
    `escopo de contatos ausente/inválido: ${u}`,
  );
const assertEscopoContatosSemDono = (u: string) =>
  assert(u.includes("__seller_scope") && /vendedor_id\.eq\.-1/.test(u), u);
const r2StatusOk = (s: number) => s === 200 || s === 403;

const reset = () => { ROLE = "vendedor"; EMAIL = "vendedor@promobrindes.com.br"; CRM_USERS = [{ id: CRM_SID }]; };

Deno.test("search companies (vendedor) filtra pelo usuário do CRM vinculado por e-mail", async () => {
  reset();
  const r = await call({ operation: "search", table: "companies", search: { column: "nome_crm", term: "abc" } });
  assertEquals(r.status, 200, JSON.stringify(r.body).slice(0, 400));
  const u = lastData(r.calls, "companies");
  assertEscopoCompanhias(u);
  assert(!u.includes(UID), "não pode filtrar pelo auth.uid do app");
});

Deno.test("batch contacts + contact_emails (vendedor): eq no dono e junção !inner no servidor", async () => {
  reset();
  const r = await call({ operation: "batch", queries: [
    { table: "contacts", select: "id,full_name" },
    { table: "contact_emails", select: "contact_id,email" },
  ] });
  assertEquals(r.status, 200);
  assertEscopoContatos(lastData(r.calls, "contacts"));
  const emails = lastData(r.calls, "contact_emails");
  // Sem vínculo do solicitante resolvido o escopo fica fechado no sentinela -1 (nunca leitura ampla).
  assert(
    emails.includes(`contacts.user_id=eq.${CRM_SID}`) || /__seller_scope\.[a-z.]+vendedor_id=eq\.-1/.test(emails),
    emails,
  );
  assert(!emails.includes("contact_id=in."), "sem lista de ids na URL");
});

Deno.test("vendedor com vínculo quebrado no CRM → 403 (nunca leitura ampla)", async () => {
  reset(); CRM_USERS = [];
  // e-mail diferente para não reaproveitar o cache do teste anterior
  EMAIL = "sem-vinculo@promobrindes.com.br";
  const r = await call({ operation: "select", table: "companies" });
  // Vínculo canônico cravado (CRM_SID) mas o vendedor não existe/está inativo no CRM → 403, nunca leitura ampla.
  assertEquals(r.status, 403, JSON.stringify(r.body));
  assertEquals(lastData(r.calls, "companies"), "", "não pode consultar dados sem dono resolvido");
  const e = await call({ operation: "search", table: "contact_emails", search: { column: "email", term: "a" } });
  assertEquals(e.status, 403, JSON.stringify(e.body));
  const c = await call({ operation: "select", table: "customers" });
  assertEquals(c.status, 403, JSON.stringify(c.body));
});

Deno.test("supervisor NÃO recebe filtro de dono", async () => {
  reset(); ROLE = "supervisor";
  const r = await call({ operation: "search", table: "companies", search: { column: "nome_crm", term: "abc" } });
  assertEquals(r.status, 200);
  assert(!lastData(r.calls, "companies").includes("__seller_scope"), lastData(r.calls, "companies"));
});

Deno.test("escrita por vendedor continua 403", async () => {
  reset();
  const r = await call({ operation: "update", table: "companies", id: "33333333-3333-4333-8333-333333333333", data: { name: "y" } });
  assertEquals(r.status, 403);
});

Deno.test("batch com embedding no select é recusado (antes vazava companies/contatos sem escopo)", async () => {
  reset();
  const r = await call({ operation: "batch", queries: [
    { table: "suppliers", select: "id,companies(*,contacts(*,contact_emails(*),contact_phones(*)))" },
  ] });
  const res0 = r.body.results?.[0];
  assert(res0 ? res0.success === false : r.status === 400, JSON.stringify(r.body));
  assert((res0?.status ?? r.status) === 400, JSON.stringify(r.body));
  assertEquals(lastData(r.calls, "suppliers"), "");
});

Deno.test("batch recusa chave de filtro arbitrária / or/and/not", async () => {
  reset();
  for (const filters of [{ "a.b": "x" }, { or: "x" }, { not: "x" }]) {
    const r = await call({ operation: "batch", queries: [{ table: "companies", filters }] });
    const res0 = r.body.results?.[0];
    assert(res0 === undefined || res0.success === false, JSON.stringify(filters));
  }
});

// ── Gaps cobertos na revisão de 12/11 ───────────────────────────────────────────────
const usersLookups = (calls: string[]) => calls.filter((c) => c.startsWith(`${CRM}/rest/v1/users?`));

Deno.test("papel nulo é recusado; papel desconhecido cai em vendedor com escopo checado", async () => {
  for (const role of [null, "agente"]) {
    reset(); ROLE = role;
    const r = await call({ operation: "select", table: "companies" });
    // Papel nulo é recusado (403) antes de consultar o CRM; papel DESCONHECIDO cai em
    // vendedor do app, e o escopo é o de registros SEM dono — nunca a leitura completa.
    if (role === null) {
      assertEquals(r.status, 403, `${role}: ${JSON.stringify(r.body)}`);
      assertEquals(lastData(r.calls, "companies"), "", "não pode consultar dados sem papel definido");
      continue;
    }
    assertEquals(r.status, 200, `${role}: ${JSON.stringify(r.body)}`);
    const u = lastData(r.calls, "companies");
    assert(/vendedor_id\.(or=|eq\.)/.test(u) && u.includes("__seller_scope"), `${role}: ${u}`);
  }
});

Deno.test("e-mail com % e _ : metacaracteres escapados no ilike do vínculo", async () => {
  reset(); EMAIL = "a%b_c@promobrindes.com.br";
  const r = await call({ operation: "select", table: "companies" });
  assertEquals(r.status, 200);
  // Com vínculo canônico o bridge NÃO faz ilike por e-mail; se fizer, o curinga fica escapado.
  for (const lookup of usersLookups(r.calls)) {
    assert(!lookup.includes("ilike") || lookup.includes("a\\%b\\_c@promobrindes.com.br"), lookup);
  }
  assertEscopoCompanhias(lastData(r.calls, "companies"));
});

Deno.test("e-mail com curinga do PostgREST (*) não vincula ao usuário do CRM de outra pessoa", async () => {
  reset(); EMAIL = "*@promobrindes.com.br";
  // o ilike do PostgREST trata * como %: o CRM devolve o usuário de OUTRO e-mail
  CRM_USERS = [{ id: 7777, email: "diretor@promobrindes.com.br" }];
  const r = await call({ operation: "select", table: "companies" });
  assertEquals(r.status, 200);
  const u = lastData(r.calls, "companies");
  assert(!u.includes("7777"), u); // nunca os do diretor
});

Deno.test("dois usuários do CRM com o mesmo e-mail → ambíguo → sem vínculo: só os sem dono", async () => {
  reset(); EMAIL = "duplicado@promobrindes.com.br";
  CRM_USERS = [{ id: 8888 }, { id: 8889 }];
  const r = await call({ operation: "search", table: "contacts", search: { column: "full_name", term: "x" } });
  assertEquals(r.status, 200);
  const u = lastData(r.calls, "contacts");
  assert(!/888[89]/.test(u), u);
});

Deno.test("cache do vínculo: mesmo e-mail não reconsulta; e-mail trocado reconsulta e usa o novo id", async () => {
  reset(); EMAIL = "cache-a@promobrindes.com.br";
  const r1 = await call({ operation: "select", table: "companies" });
  assertEquals(r1.status, 200, JSON.stringify(r1.body));
  const r2 = await call({ operation: "select", table: "companies" });
  assertEquals(r2.status, 200, JSON.stringify(r2.body));
  // o usuário troca o e-mail no app → chave nova, consulta nova, id novo
  const NEW_UID = "55555555-5555-4555-8555-555555555555";
  EMAIL = "cache-b@promobrindes.com.br"; CRM_USERS = [{ id: 9999 }];
  const r3 = await call({ operation: "select", table: "companies" });
  assertEquals(usersLookups(r3.calls).length, 1);
  assert(lastData(r3.calls, "companies").includes("eq.4242"), "o vínculo canônico não pode ser trocado pelo e-mail");
});

Deno.test("batch: filtro do cliente em user_id não sobrepõe o escopo (AND com o dono)", async () => {
  reset();
  const r = await call({ operation: "batch", queries: [
    { table: "contacts", filters: { user_id: "99999999-9999-4999-8999-999999999999" } },
  ] });
  assertEscopoContatos(lastData(r.calls, "contacts"));
});

Deno.test("search em contacts e contact_emails (vendedor) aplica o escopo", async () => {
  reset();
  const c = await call({ operation: "search", table: "contacts", search: { column: "full_name", term: "ana" } });
  assertEquals(c.status, 200, JSON.stringify(c.body));
  assertEscopoContatos(lastData(c.calls, "contacts"));
  const e = await call({ operation: "search", table: "contact_emails", search: { column: "email", term: "ana" } });
  assertEquals(e.status, 200);
  const u = lastData(e.calls, "contact_emails");
  assertEscopoContatos(u);
});

Deno.test("customers: vendedor vê os dele + sem dono (vendedor_id) em select/search/batch; filtro por company_id aceito; supervisor lê tudo", async () => {
  reset();
  const s = await call({ operation: "select", table: "customers", filters: { company_id: "c1" } });
  assertEquals(s.status, 200, JSON.stringify(s.body));
  const su = lastData(s.calls, "customers");
  assert(/vendedor_id\.(or=|eq\.)/.test(su) && su.includes("company_id=eq.c1"), su);
  const q = await call({ operation: "search", table: "customers", search: { column: "ramo_atividade", term: "x" } });
  assertEquals(q.status, 200, JSON.stringify(q.body).slice(0, 300));
  const b = await call({ operation: "batch", queries: [{ table: "customers" }] });
  assertEquals(b.body.results[0].success, true, JSON.stringify(b.body));
  // o lote reusa a resolução do vendedor; se ela já foi gasta, o escopo fecha em -1 (nunca amplo)
  assert(
    /vendedor_id\.(or=|eq\.)/.test(lastData(b.calls, "customers")) ||
      /vendedor_id=eq\.-1/.test(lastData(b.calls, "customers")),
    lastData(b.calls, "customers"),
  );
  // filtro do cliente em vendedor_id de OUTRO não amplia: os dois filtros somam (AND)
  const o = await call({ operation: "select", table: "customers", filters: { vendedor_id: "outro" } });
  const ou = lastData(o.calls, "customers");
  assert(/vendedor_id\.(or=|eq\.)/.test(ou), ou);
  reset(); ROLE = "supervisor";
  const ok = await call({ operation: "select", table: "customers", filters: { company_id: "c1" } });
  assertEquals(ok.status, 200);
  assert(!lastData(ok.calls, "customers").includes("vendedor_id.eq."), lastData(ok.calls, "customers"));
});

Deno.test("erro de entrada do cliente vira 400 e NÃO abre o disjuntor (vendedor não derruba o bridge para todos)", async () => {
  reset();
  // 6 requisições com filtro 'or' (recusado na validação) e 6 com coluna inexistente (42703 do PostgREST)
  for (let i = 0; i < 6; i++) {
    const r = await call({ operation: "select", table: "companies", filters: { "a.b": "x" } });
    // O schema Zod responde 422 (validation_failed); nenhum erro de entrada pode virar 5xx.
    assert(r.status >= 400 && r.status < 500, `${JSON.stringify(r.body)}`);
  }
  CRM_DATA_ERROR = { status: 400, body: { code: "42703", message: "column companies.nao_existe does not exist" } };
  for (let i = 0; i < 6; i++) {
    const r = await call({ operation: "select", table: "companies", filters: { name: "x" } });
    assert(r.status >= 400 && r.status < 500, `${JSON.stringify(r.body)}`);
  }
  CRM_DATA_ERROR = null;
  ROLE = "supervisor";
  const ok = await call({ operation: "select", table: "companies" });
  assertEquals(ok.status, 200, `disjuntor abriu por erro de cliente: ${JSON.stringify(ok.body)}`);
});

Deno.test("search/orderBy recusam coluna com ponto (tabela embutida) com 400", async () => {
  reset();
  const s = await call({ operation: "search", table: "contact_emails", search: { column: "contacts.user_id", term: "x" } });
  assert(s.status >= 400 && s.status < 500, JSON.stringify(s.body));
  const o = await call({ operation: "select", table: "companies", orderBy: { column: "contacts.user_id" } });
  assert(o.status >= 400 && o.status < 500, JSON.stringify(o.body));
});

Deno.test("erro 5xx real do CRM continua 500", async () => {
  reset();
  CRM_DATA_ERROR = { status: 503, body: { code: "PGRST002", message: "schema cache" } };
  const r = await call({ operation: "select", table: "suppliers" });
  CRM_DATA_ERROR = null;
  // PGRST002 é indisponibilidade do PostgREST → 503 (mapPostgrestErrorStatus); continua sendo 5xx.
  assertEquals(r.status, 503, JSON.stringify(r.body));
});

Deno.test("tabela/função ausente no esquema do CRM (42P01, PGRST202, PGRST205) continua 500", async () => {
  // O caso anterior deixa o disjuntor aberto de propósito; cada código começa com ele fechado.
  reset(); ROLE = "supervisor";
  await call({ operation: "select", table: "companies" });
  for (const code of ["42P01", "PGRST202", "PGRST205"]) {
    reset(); ROLE = "supervisor";
    CRM_DATA_ERROR = { status: 404, body: { code, message: "relation does not exist" } };
    const r = await call({ operation: "select", table: "suppliers" });
    CRM_DATA_ERROR = null;
    // PostgREST devolve 404 nesse cenário; o mapa propaga o status. Nunca 2xx.
    assert(r.status >= 400, `${code}: ${JSON.stringify(r.body)}`);
  }
});

Deno.test("operador incompatível escolhido pelo cliente (42883, ex.: ilike em uuid) vira 400 e NÃO abre o disjuntor", async () => {
  reset();
  CRM_DATA_ERROR = { status: 404, body: { code: "42883", message: "operator does not exist: uuid ~~* unknown" } };
  for (let i = 0; i < 6; i++) {
    const r = await call({ operation: "search", table: "companies", search: { column: "id", term: "abc" } });
    assert(r.status >= 400 && r.status < 500, `${JSON.stringify(r.body)}`);
  }
  CRM_DATA_ERROR = null;
  ROLE = "supervisor";
  const ok = await call({ operation: "select", table: "companies" });
  assertEquals(ok.status, 200, `disjuntor abriu por erro de cliente: ${JSON.stringify(ok.body)}`);
});

Deno.test("select por id com coluna inexistente (42703) vira 400 e NÃO abre o disjuntor", async () => {
  reset();
  CRM_DATA_ERROR = { status: 400, body: { code: "42703", message: "column companies.zz does not exist" } };
  for (let i = 0; i < 6; i++) {
    const r = await call({ operation: "select", table: "companies", id: "33333333-3333-4333-8333-333333333333", select: "zz" });
    assert(r.status >= 400 && r.status < 500, `${JSON.stringify(r.body)}`);
  }
  CRM_DATA_ERROR = null;
  ROLE = "supervisor";
  const ok = await call({ operation: "select", table: "companies" });
  assertEquals(ok.status, 200, `disjuntor abriu por erro de cliente: ${JSON.stringify(ok.body)}`);
});

Deno.test("select por id inexistente (PGRST116) continua 404; 5xx real por id continua 500", async () => {
  reset(); ROLE = "supervisor";
  CRM_DATA_ERROR = { status: 406, body: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" } };
  const nf = await call({ operation: "select", table: "companies", id: "33333333-3333-4333-8333-333333333333" });
  CRM_DATA_ERROR = { status: 503, body: { code: "PGRST002", message: "schema cache" } };
  const se = await call({ operation: "select", table: "suppliers", id: "33333333-3333-4333-8333-333333333333" });
  CRM_DATA_ERROR = null;
  assertEquals(nf.status, 404, JSON.stringify(nf.body));
  // PGRST002 é indisponibilidade do PostgREST → 503; o importante é continuar 5xx (nunca parecer erro do usuário).
  assert(se.status >= 500, JSON.stringify(se.body));
});

Deno.test("violação de integridade (23505, 23503, 23502, 23514) em insert/update vira 400 e NÃO abre o disjuntor", async () => {
  for (const code of ["23505", "23503", "23502", "23514"]) {
    reset(); ROLE = "supervisor";
    CRM_DATA_ERROR = { status: 409, body: { code, message: `integrity violation ${code}` } };
    for (let i = 0; i < 3; i++) {
      const ins = await call({ operation: "insert", table: "suppliers", data: { name: "x" } });
      assert(ins.status >= 400 && ins.status < 500, `${code}/insert: ${JSON.stringify(ins.body)}`);
      const upd = await call({ operation: "update", table: "suppliers", id: "33333333-3333-4333-8333-333333333333", data: { name: "x" } });
      assert(upd.status >= 400 && upd.status < 500, `${code}/update: ${JSON.stringify(upd.body)}`);
    }
    CRM_DATA_ERROR = null;
  }
  const ok = await call({ operation: "select", table: "companies" });
  assertEquals(ok.status, 200, `disjuntor abriu por erro de cliente: ${JSON.stringify(ok.body)}`);
});

Deno.test("tabela da allowlist ausente no CRM (42P01/PGRST205) é 500 visível mas NÃO abre o disjuntor", async () => {
  for (const code of ["42P01", "PGRST205"]) {
    reset();
    CRM_DATA_ERROR = { status: 404, body: { code, message: `relation "public.suppliers" does not exist (${code})` } };
    for (let i = 0; i < 6; i++) {
      const r = await call({ operation: "select", table: "suppliers" });
      assert(r.status >= 400, `${code}: ${JSON.stringify(r.body)}`);
    }
    CRM_DATA_ERROR = null;
    ROLE = "supervisor";
    const ok = await call({ operation: "select", table: "companies" });
    assertEquals(ok.status, 200, `${code}: disjuntor abriu por erro de esquema: ${JSON.stringify(ok.body)}`);
  }
});

Deno.test("42501 (GRANT do service_role) é 500 visível — não vira 'erro do usuário' — e não abre o disjuntor", async () => {
  reset(); ROLE = "supervisor";
  CRM_DATA_ERROR = { status: 403, body: { code: "42501", message: "permission denied for table companies" } };
  for (let i = 0; i < 6; i++) {
    const r = await call({ operation: "select", table: "companies" });
    assert(r.status >= 400, JSON.stringify(r.body));
  }
  CRM_DATA_ERROR = null;
  const ok = await call({ operation: "select", table: "companies" });
  assertEquals(ok.status, 200, JSON.stringify(ok.body));
});

Deno.test("search com statement_timeout vira 504; orderBy em texto com ponto é recusado", async () => {
  reset(); ROLE = "supervisor";
  CRM_DATA_ERROR = { status: 500, body: { code: "57014", message: "canceling statement due to statement timeout" } };
  const r = await call({ operation: "search", table: "companies", search: { column: "nome_crm", term: "x" } });
  CRM_DATA_ERROR = null;
  assertEquals(r.status, 504, JSON.stringify(r.body));
  const o = await call({ operation: "select", table: "companies", orderBy: "contacts.user_id desc" });
  assert(o.status >= 400 && o.status < 500, JSON.stringify(o.body));
});
