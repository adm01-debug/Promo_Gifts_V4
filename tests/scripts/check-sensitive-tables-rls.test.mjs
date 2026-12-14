import { describe, expect, it } from "vitest";
import {
  buildLiveState,
  checkTable,
  classifyLiveRoles,
  fetchLiveState,
  parsePolicyRole,
  reduceSchema,
  runGate,
  runGateFromState,
  compareStates,
  parsePolicyRole,
  reduceSchema,
  runGate,
  stateFromLive,
  statementEnd,
  stripLineComments,
} from "../../scripts/check-sensitive-tables-rls.mjs";

const RLS_ON = "ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;";

const config = {
  sensitiveTables: [
    { table: "orders", anon_token_select_policies: [], anon_write_policies: [] },
    {
      table: "quotes",
      anon_token_select_policies: [{ policy: "Public can view quotes with valid token", why: "token" }],
      anon_write_policies: [],
    },
  ],
};

function gate(files) {
  return runGate({ files, config });
}

describe("parsePolicyRole", () => {
  it("policy sem TO vale para PUBLIC (inclui anon)", () => {
    const stmt =
      'CREATE POLICY p ON public.orders FOR SELECT USING (created_by = auth.uid() OR public.is_manager_or_admin())';
    expect(parsePolicyRole(stmt)).toBe("public");
  });

  it("TO authenticated nao alcanca anon", () => {
    expect(parsePolicyRole("CREATE POLICY p ON public.orders FOR SELECT TO authenticated USING (true)")).toBe(
      "authenticated",
    );
  });

  it("TO anon alcanca anon", () => {
    expect(parsePolicyRole("CREATE POLICY p ON public.orders FOR SELECT TO anon USING (true)")).toBe("anon");
  });

  it("TO public alcanca anon — a regressao de 20260522021541", () => {
    expect(parsePolicyRole("CREATE POLICY p ON public.orders FOR SELECT TO public USING (true)")).toBe("anon");
  });

  it("TO authenticated, service_role continua restrito", () => {
    expect(
      parsePolicyRole("CREATE POLICY p ON public.orders FOR INSERT TO authenticated, service_role WITH CHECK (true)"),
    ).toBe("authenticated");
  });

  it("ignora funcoes com parenteses na lista de roles", () => {
    expect(parsePolicyRole("CREATE POLICY p ON public.orders FOR SELECT TO authenticated USING (auth.uid() = id)")).toBe(
      "authenticated",
    );
  });
});

describe("statementEnd", () => {
  it("respeita string literal com ponto-e-virgula", () => {
    const sql = "CREATE POLICY p ON public.x USING (a = 'b;c'); SELECT 1;";
    expect(sql.slice(0, statementEnd(sql, 0) + 1)).toBe("CREATE POLICY p ON public.x USING (a = 'b;c');");
  });

  it("trata aspas escapadas '' dentro da string", () => {
    const sql = "CREATE POLICY p ON public.x USING (a = 'it''s; ok'); SELECT 1;";
    expect(statementEnd(sql, 0)).toBe(sql.indexOf("; SELECT"));
  });
});

describe("stripLineComments", () => {
  it("remove policy comentada para nao gerar falso positivo", () => {
    const sql = "-- CREATE POLICY x ON public.orders FOR SELECT USING (true);\nSELECT 1;";
    expect(stripLineComments(sql)).not.toContain("CREATE POLICY");
  });
});

describe("reduceSchema", () => {
  it("DROP POLICY remove a policy do estado final", () => {
    const state = reduceSchema([
      {
        file: "001.sql",
        sql: `${RLS_ON}\nCREATE POLICY "all" ON public.orders FOR ALL USING (true);`,
      },
      { file: "002.sql", sql: 'DROP POLICY IF EXISTS "all" ON public.orders;' },
    ]);
    expect(state.get("orders").policies.size).toBe(0);
  });

  it("a ultima definicao vence (reaplicacao corrige a anterior)", () => {
    const state = reduceSchema([
      { file: "001.sql", sql: `${RLS_ON}\nCREATE POLICY p ON public.orders FOR SELECT TO public USING (true);` },
      { file: "002.sql", sql: "DROP POLICY p ON public.orders;\nCREATE POLICY p ON public.orders FOR SELECT TO authenticated USING (true);" },
    ]);
    expect(state.get("orders").policies.get("p").role).toBe("authenticated");
  });

  it("encontra policy criada dentro de DO $$ ... $$", () => {
    const state = reduceSchema([
      {
        file: "001.sql",
        sql: `${RLS_ON}\nDO $$ BEGIN\n  IF NOT EXISTS (SELECT 1) THEN\n    CREATE POLICY p ON public.orders FOR SELECT USING (true);\n  END IF;\nEND $$;`,
      },
    ]);
    expect(state.get("orders").policies.has("p")).toBe(true);
  });

  it("reconhece RLS dentro de DO block", () => {
    const state = reduceSchema([
      { file: "001.sql", sql: "DO $$ BEGIN ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY; END $$;" },
    ]);
    expect(state.get("orders").rlsOn).toBe(true);
  });
});

describe("checkTable", () => {
  it("reprova policy de escrita alcancavel por anon", () => {
    const state = reduceSchema([
      {
        file: "001.sql",
        sql: `${RLS_ON}\nCREATE POLICY w ON public.orders FOR INSERT USING (true);\nCREATE POLICY r ON public.orders FOR SELECT TO authenticated USING (true);`,
      },
    ]);
    const r = checkTable(state, { table: "orders" });
    expect(r.violations.join("\n")).toMatch(/policy "w" \(escrita/);
  });

  it("reprova SELECT alcancavel por anon sem declaracao", () => {
    const state = reduceSchema([
      {
        file: "001.sql",
        sql: `${RLS_ON}\nCREATE POLICY r ON public.orders FOR SELECT USING (true);\nCREATE POLICY r2 ON public.orders FOR SELECT TO authenticated USING (true);`,
      },
    ]);
    expect(checkTable(state, { table: "orders" }).violations.length).toBeGreaterThan(0);
  });

  it("aceita SELECT anon declarada em anon_token_select_policies", () => {
    const state = reduceSchema([
      {
        file: "001.sql",
        sql: `${RLS_ON}\nALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;\nCREATE POLICY "Public can view quotes with valid token" ON public.quotes FOR SELECT USING (true);\nCREATE POLICY r ON public.quotes FOR SELECT TO authenticated USING (true);`,
      },
    ]);
    expect(checkTable(state, config.sensitiveTables[1]).violations).toEqual([]);
  });

  it("reprova tabela sem RLS habilitado", () => {
    const state = reduceSchema([
      { file: "001.sql", sql: "CREATE POLICY r ON public.orders FOR SELECT TO authenticated USING (true);" },
    ]);
    expect(checkTable(state, { table: "orders" }).violations.join()).toMatch(/ENABLE ROW LEVEL SECURITY/);
  });

  it("reprova tabela que nao aparece nas migrations", () => {
    const state = reduceSchema([]);
    expect(checkTable(state, { table: "orders" }).violations.length).toBe(1);
  });

  it("reprova declaracao de token que nao existe mais como policy", () => {
    const state = reduceSchema([
      { file: "001.sql", sql: `${RLS_ON}\nCREATE POLICY r ON public.quotes FOR SELECT TO authenticated USING (true);` },
    ]);
    expect(checkTable(state, config.sensitiveTables[1]).violations.join()).toMatch(/nao existe mais como policy/);
  });

  it("reprova tabela sem nenhuma policy de SELECT restrita", () => {
    const state = reduceSchema([
      { file: "001.sql", sql: `${RLS_ON}\nCREATE POLICY w ON public.orders FOR INSERT TO authenticated USING (true);` },
    ]);
    expect(checkTable(state, { table: "orders" }).violations.join()).toMatch(/nenhuma policy de SELECT/);
  });
});

describe("runGate", () => {
  it("config vazia nunca passa", () => {
    expect(gate([]).ok).toBe(false);
    expect(runGate({ files: [], config: { sensitiveTables: [] } }).ok).toBe(false);
  });

  it("corpus limpo passa e nao inventa violacao", () => {
    const result = gate([
      {
        file: "001.sql",
        sql: `${RLS_ON}
CREATE POLICY r ON public.orders FOR SELECT TO authenticated USING (true);
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view quotes with valid token" ON public.quotes FOR SELECT USING (is_valid_token(token));
CREATE POLICY r2 ON public.quotes FOR SELECT TO authenticated USING (true);`,
      },
    ]);
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("a migration 20261128160000 fecha o anon nas policies sensiveis", () => {
    const state = reduceSchema([
      {
        file: "20260522021541_bug.sql",
        sql: "ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;\nCREATE POLICY profiles_select ON public.profiles FOR SELECT TO public USING ((SELECT auth.uid()) = id);",
      },
    ]);
    const before = checkTable(state, { table: "profiles" });
    expect(before.violations.length).toBeGreaterThan(0);

    const fixed = reduceSchema([
      {
        file: "20260522021541_bug.sql",
        sql: "ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;\nCREATE POLICY profiles_select ON public.profiles FOR SELECT TO public USING ((SELECT auth.uid()) = id);",
      },
      {
        file: "20261128160000_fix.sql",
        sql: "DROP POLICY IF EXISTS profiles_select ON public.profiles;\nCREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated USING ((SELECT auth.uid()) = id);",
      },
    ]);
    expect(checkTable(fixed, { table: "profiles" }).violations).toEqual([]);
  });
});

describe("classifyLiveRoles", () => {
  it("array vazio (sem TO explicito) vale para PUBLIC — mesmo caso de parsePolicyRole", () => {
    expect(classifyLiveRoles([])).toBe("public");
  });

  it("{public} no array (pg_policies) tambem alcanca anon", () => {
    expect(classifyLiveRoles(["public"])).toBe("anon");
  });

  it("anon no array alcanca anon", () => {
    expect(classifyLiveRoles(["anon"])).toBe("anon");
  });

  it("authenticated + service_role continua restrito", () => {
    expect(classifyLiveRoles(["authenticated", "service_role"])).toBe("authenticated");
  });
});

describe("buildLiveState", () => {
  it("converte linhas vivas para o mesmo formato Map que reduceSchema produz", () => {
    const state = buildLiveState([
      {
        tablename: "orders",
        rls_on: true,
        policies: [{ name: "r", roles: ["authenticated"], cmd: "SELECT" }],
      },
    ]);
    expect(state.get("orders")).toEqual({
      rlsOn: true,
      policies: new Map([["r", { name: "r", role: "authenticated", ops: "SELECT", file: "banco vivo" }]]),
    });
  });

  it("tabela sem nenhuma policy vira Map vazio, nao undefined", () => {
    const state = buildLiveState([{ tablename: "orders", rls_on: true, policies: [] }]);
    expect(state.get("orders").policies.size).toBe(0);
  });

  it("ignora entradas de policy sem nome (FILTER nunca deveria produzir isso, defesa extra)", () => {
    const state = buildLiveState([{ tablename: "orders", rls_on: true, policies: [{ name: null }] }]);
    expect(state.get("orders").policies.size).toBe(0);
  });

  it("checkTable roda sem mudanca sobre o estado vivo — mesma funcao, duas fontes", () => {
    const state = buildLiveState([
      {
        tablename: "orders",
        rls_on: true,
        policies: [{ name: "w", roles: [], cmd: "INSERT" }, { name: "r", roles: ["authenticated"], cmd: "SELECT" }],
      },
    ]);
    const r = checkTable(state, { table: "orders" });
    expect(r.violations.join("\n")).toMatch(/policy "w" \(escrita/);
  });
});

describe("fetchLiveState", () => {
  it("nenhum nome de tabela valido (regex ^[a-z0-9_]+$) retorna missing-config sem consultar a rede", async () => {
    const result = await fetchLiveState(["orders; DROP TABLE x", "Orders"]);
    expect(result).toEqual({ kind: "missing-config" });
  });

  it("lista vazia tambem retorna missing-config", async () => {
    expect(await fetchLiveState([])).toEqual({ kind: "missing-config" });
  });
});

describe("runGateFromState", () => {
  it("delega para checkTable e preserva ok/violations — mesmo resultado que runGate com reduceSchema", () => {
    const files = [
      {
        file: "001.sql",
        sql: `${RLS_ON}\nCREATE POLICY r ON public.orders FOR SELECT TO authenticated USING (true);\nALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;\nCREATE POLICY "Public can view quotes with valid token" ON public.quotes FOR SELECT USING (true);\nCREATE POLICY r2 ON public.quotes FOR SELECT TO authenticated USING (true);`,
      },
    ];
    const fromState = runGateFromState({ state: reduceSchema(files), config, source: "banco vivo" });
    const fromFiles = runGate({ files, config });
    expect(fromState.ok).toBe(fromFiles.ok);
    expect(fromState.violations).toEqual(fromFiles.violations);
    expect(fromState.source).toBe("banco vivo");
  });

  it("runGate (assinatura antiga) continua rotulando a fonte como arquivo", () => {
    expect(runGate({ files: [], config }).source).toBe("arquivo");
  });

  it("sensitiveTables vazio nunca passa, com qualquer fonte", () => {
    expect(runGateFromState({ state: new Map(), config: { sensitiveTables: [] }, source: "banco vivo" }).ok).toBe(
      false,
    );
  });
});
// ─── Fonte viva (pg_policies + pg_class) ────────────────────────────────────
// Linhas copiadas do banco canonico em 2026-12-08 (projeto doufsxqlfjyuvxuezpln).

const LIVE_RELATIONS = [
  { table_name: "companies", rls_on: true },
  { table_name: "orders", rls_on: true },
  { table_name: "profiles", rls_on: true },
  { table_name: "quotes", rls_on: true },
  { table_name: "user_roles", rls_on: true },
];

const LIVE_POLICIES = [
  { tablename: "companies", policyname: "companies_select_authenticated", cmd: "SELECT", roles: "{authenticated}" },
  { tablename: "orders", policyname: "orders_select", cmd: "SELECT", roles: "{authenticated}" },
  { tablename: "orders", policyname: "orders_insert", cmd: "INSERT", roles: "{authenticated}" },
  { tablename: "profiles", policyname: "profiles_select", cmd: "SELECT", roles: "{authenticated}" },
  { tablename: "quotes", policyname: "quotes_select_scope", cmd: "SELECT", roles: "{authenticated}" },
  { tablename: "user_roles", policyname: "Users read own roles", cmd: "SELECT", roles: "{authenticated}" },
];

const liveConfig = {
  sensitiveTables: [
    { table: "orders", anon_token_select_policies: [], anon_write_policies: [] },
    { table: "companies", anon_token_select_policies: [], anon_write_policies: [] },
    { table: "profiles", anon_token_select_policies: [], anon_write_policies: [] },
    {
      table: "quotes",
      anon_token_select_policies: [{ policy: "Public can view quotes with valid token", why: "token" }],
      anon_write_policies: [],
    },
    { table: "user_roles", anon_token_select_policies: [], anon_write_policies: [] },
  ],
};

describe("fonte viva", () => {
  it("classifica roles do pg_policies como o parser de migration", () => {
    expect(classifyLiveRoles("{authenticated}")).toBe("authenticated");
    expect(classifyLiveRoles("{service_role,authenticated}")).toBe("authenticated");
    expect(classifyLiveRoles("{anon,authenticated}")).toBe("anon");
    expect(classifyLiveRoles("{public}")).toBe("anon");
    expect(classifyLiveRoles("{}")).toBe("public");
  });

  it("gate com estado vivo passa sem exigir declaracao morta", () => {
    const state = stateFromLive({ relations: LIVE_RELATIONS, policies: LIVE_POLICIES });
    const result = runGate({ files: [], config: liveConfig, state, strictDeclarations: false });
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("sem strictDeclarations a declaracao morta vira drift, nao violacao", () => {
    const state = stateFromLive({ relations: LIVE_RELATIONS, policies: LIVE_POLICIES });
    const strict = runGate({ files: [], config: liveConfig, state, strictDeclarations: true });
    expect(strict.ok).toBe(false);
    expect(strict.violations.join(" ").toLowerCase()).toContain("public can view quotes with valid token");

    const repoState = reduceSchema([
      {
        file: "001.sql",
        sql: `ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view quotes with valid token" ON public.quotes FOR SELECT USING (approval_token IS NOT NULL);`,
      },
    ]);
    const drift = compareStates(repoState, state, [{ table: "quotes" }]);
    expect(drift.join(" ")).toContain("existe nas migrations e nao no banco");
  });

  it("tabela fantasma (nas migrations, ausente no banco) e violacao", () => {
    const state = stateFromLive({ relations: LIVE_RELATIONS, policies: LIVE_POLICIES });
    const result = runGate({
      files: [],
      config: { sensitiveTables: [{ table: "company_contacts", anon_token_select_policies: [], anon_write_policies: [] }] },
      state,
      strictDeclarations: false,
    });
    expect(result.ok).toBe(false);
    expect(result.violations.join(" ")).toContain("company_contacts");
  });

  it("policy de escrita alcancavel por anon vinda do banco reprova", () => {
    const state = stateFromLive({
      relations: [{ table_name: "orders", rls_on: true }],
      policies: [
        { tablename: "orders", policyname: "anon_insert", cmd: "INSERT", roles: "{anon}" },
        { tablename: "orders", policyname: "orders_select", cmd: "SELECT", roles: "{authenticated}" },
      ],
    });
    const result = runGate({
      files: [],
      config: { sensitiveTables: [{ table: "orders", anon_token_select_policies: [], anon_write_policies: [] }] },
      state,
      strictDeclarations: false,
    });
    expect(result.ok).toBe(false);
    expect(result.violations.join(" ")).toContain("anon_insert");
  });
});
