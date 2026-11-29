/**
 * P0 — RLS e integridade de dados.
 *
 * Cobre cenários classificados como P0 ("dados corrompidos / vazamento") no RUNBOOK.
 *
 * Estratégia em duas camadas:
 *  1. Casos com asserção de contrato sobre os arquivos `.sql` em supabase/migrations/
 *     — executáveis sem banco real, pegam regressões de remoção/alteração de policy.
 *  2. Casos que exigem schema de teste com seeds permanecem `it.skip` referenciando
 *     `tests/rls/personas.test.ts` (suite gated por env, ver `_mocks.ts`).
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSupabaseClientMock, resetExternalMocks } from "./_mocks";

const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "supabase",
  "migrations",
);

let migrationCorpus = "";

beforeAll(async () => {
  const entries = await fs.readdir(MIGRATIONS_DIR);
  const sql = await Promise.all(
    entries
      .filter((f) => f.endsWith(".sql"))
      .map((f) => fs.readFile(path.join(MIGRATIONS_DIR, f), "utf8")),
  );
  migrationCorpus = sql.join("\n");
});

describe("P0 — RLS e integridade", () => {
  beforeEach(() => {
    // Mock padrão: usuário autenticado comum (não admin).
    createSupabaseClientMock({ user: { id: "user-123", email: "u@example.com" } });
  });
  afterEach(() => resetExternalMocks());

  // ─── user_roles (privilege escalation) ────────────────────────────────
  it("user_roles: existe policy que restringe insert/manage a admins (anti privilege-escalation)", () => {
    // Regressão-alvo: policy pode manter nome "Admins can manage roles",
    // mas ser afrouxada para USING (true). Por isso não basta casar por título.
    const adminManagePolicyWithPredicate =
      /(?:CREATE|ALTER) POLICY[^;]*(?:"Only admins can insert roles"|"Admins can manage roles"|"Admins manage user_roles")[^;]*ON public\.user_roles[\s\S]{0,1200}(?:USING|WITH\s+CHECK)[\s\S]{0,400}(?:has_role\([^)]*'admin'\)|auth\.uid\(\))/i;

    expect(
      adminManagePolicyWithPredicate.test(migrationCorpus),
      "Policy admin-only em public.user_roles sem predicado efetivo (has_role/admin ou auth.uid)"
    ).toBe(true);
  });

  it("user_roles: existe policy que limita SELECT ao próprio usuário", () => {
    // Aceita as variações conhecidas ("Users read own roles", "Users can view own role",
    // "Users can view their own role").
    const re =
      /CREATE POLICY[^;]*"Users (?:can view (?:their )?own role|read own roles)"[^;]*ON public\.user_roles/i;
    expect(re.test(migrationCorpus)).toBe(true);
  });

  // ─── quotes ───────────────────────────────────────────────────────────
  it("quotes: existe policy de isolamento por seller_id (vendedor A não vê quotes de B)", () => {
    // Aceita a policy de isolamento criada em 20260515010000_onda18a_quote_isolation_rls.sql
    // ou a anterior em 20260320171208 (seller_id = auth.uid()).
    const re =
      /(?:CREATE|ALTER) POLICY[\s\S]{0,200}ON public\.quotes[\s\S]{0,500}seller_id\s*=\s*auth\.uid\(\)/i;
    expect(re.test(migrationCorpus)).toBe(true);
  });

  it("quotes: a policy 'Allow all' não está mais ativa (migration de QA 2026-05-22)", () => {
    // Garante que nossa migration de hardening esteja presente.
    const hasDrop =
      /DROP POLICY IF EXISTS "Allow all" ON public\.quotes/i.test(migrationCorpus);
    expect(hasDrop, "Falta DROP POLICY 'Allow all' em public.quotes").toBe(true);

    // Também valida produtos/categorias/suppliers, que sofriam do mesmo bug.
    expect(/DROP POLICY IF EXISTS "Allow all" ON public\.products/i.test(migrationCorpus)).toBe(true);
    expect(/DROP POLICY IF EXISTS "Allow all" ON public\.categories/i.test(migrationCorpus)).toBe(true);
    expect(/DROP POLICY IF EXISTS "Allow all" ON public\.suppliers/i.test(migrationCorpus)).toBe(true);
  });

  it("quotes: aprovação pública por token NÃO expõe outros orçamentos via JOIN", () => {
    // Camada 1: o SELECT de `quotes` é escopado por organização E por vínculo ao
    // usuário (dono/seller/created/assigned). Sem essa conjunção, um JOIN a partir de
    // um token público varreria a tabela. A aprovação por token não pode contornar
    // isso: ela passa por RPC/edge com service role, nunca por SELECT anon.
    const escopo = migrationCorpus.match(
      /CREATE POLICY quotes_select_scope ON public\.quotes FOR SELECT TO authenticated\s+USING \(([\s\S]{0,900}?)\);/i,
    )?.[1];
    expect(escopo, "Policy quotes_select_scope não encontrada").toBeTruthy();
    expect(escopo!).toMatch(/user_is_org_member\(organization_id\)/i);
    expect(escopo!).toMatch(/seller_id = \(SELECT auth\.uid\(\)\)/i);
    // O estado vigente (ultimo CREATE da policy no corpus) nao pode liberar anon/public.
    // A 20260522 criou `TO public`; a 20261129000600 recriou como `TO authenticated`.
    const criacoes = [
      ...migrationCorpus.matchAll(
        /CREATE POLICY quotes_select_scope ON public\.quotes FOR SELECT\s+TO (\w+)/gi,
      ),
    ];
    expect(criacoes.length, "quotes_select_scope ausente no corpus").toBeGreaterThan(0);
    expect(criacoes[criacoes.length - 1][1].toLowerCase()).toBe("authenticated");
  });

  // ─── orders / carts ───────────────────────────────────────────────────
  // Q05 (2026-11-28): era `it.skip` sem corpo porque "exige seed". A garantia
  // real é estrutural e cabe nas migrations — o gate
  // scripts/check-sensitive-tables-rls.mjs faz a checagem completa por estado
  // final (RLS habilitado + nenhuma policy de SELECT/escrita alcançável por
  // anon). Aqui fica a asserção direta sobre o corpus, para que a remoção da
  // policy apareça neste arquivo também.
  it("orders: anônimo NÃO consegue listar orders mesmo com URL direta", () => {
    expect(
      /ALTER TABLE public\.orders ENABLE ROW LEVEL SECURITY/i.test(migrationCorpus),
      "RLS desligado em public.orders",
    ).toBe(true);
    expect(
      /DROP POLICY IF EXISTS orders_select ON public\.orders;[\s\S]{0,300}CREATE POLICY orders_select ON public\.orders FOR SELECT TO authenticated/i.test(
        migrationCorpus,
      ),
      "orders_select não está restrita a authenticated",
    ).toBe(true);
    expect(
      /DROP POLICY IF EXISTS "Sellers can view their own orders" ON public\.orders;/i.test(
        migrationCorpus,
      ),
      '"Sellers can view their own orders" (fantasma, nao existe viva) nao e removida do corpus',
    ).toBe(true);
  });

  it("seller_carts: existe policy de isolamento por seller_id", () => {
    // Foi criada como 'Users can manage own carts' em 20260304014416, e depois
    // sucessivamente substituída. Aceita ambas as formas, contanto que sempre
    // exista uma policy ativa em ON public.seller_carts referenciando o seller.
    const re =
      /CREATE POLICY[^;]*ON public\.seller_carts[\s\S]{0,500}(?:seller_id\s*=\s*auth\.uid\(\)|workspace_id)/i;
    expect(re.test(migrationCorpus)).toBe(true);
  });

  // ─── companies (CRM) ──────────────────────────────────────────────────
  it("companies (external): RLS bloqueia acesso a CNPJ/contatos sem auth válida", () => {
    for (const table of ["companies", "company_contacts"]) {
      expect(
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`, "i").test(migrationCorpus),
        `RLS desligado em public.${table}`,
      ).toBe(true);
    }
    expect(
      /CREATE POLICY "Authenticated users can view companies"[\s\S]{0,120}FOR SELECT TO authenticated/i.test(
        migrationCorpus,
      ),
      "companies: SELECT voltou a valer para PUBLIC",
    ).toBe(true);
    expect(
      /CREATE POLICY "Authenticated users can view contacts"[\s\S]{0,120}FOR SELECT TO authenticated/i.test(
        migrationCorpus,
      ),
      "company_contacts: SELECT voltou a valer para PUBLIC",
    ).toBe(true);
    expect(
      /DROP POLICY IF EXISTS "Sellers can create companies" ON public\.companies;/i.test(
        migrationCorpus,
      ),
      "companies: \"Sellers can create companies\" (fantasma) nao e removida do corpus",
    ).toBe(true);
  });

  // ─── mcp_keys (segurança crítica) ─────────────────────────────────────
  // 2026-06-11: a tabela mcp_keys foi REMOVIDA (fase 1.1, substituída por
  // integration_credentials). Os testes antigos de secret_key/auto-revogação
  // tornaram-se obsoletos; o contrato agora é garantir que o DROP esteja
  // presente para que a tabela legada nunca volte a existir com dados.
  it("mcp_keys: tabela legada foi dropada (substituída por integration_credentials)", () => {
    expect(
      /DROP TABLE IF EXISTS public\.mcp_keys CASCADE/i.test(migrationCorpus),
      "Falta DROP TABLE public.mcp_keys (fase 1.1 — legado Lovable)",
    ).toBe(true);
  });

  // ─── workspace_notifications ──────────────────────────────────────────
  it("workspace_notifications: policy de SELECT restringe ao próprio usuário (user_id = auth.uid())", () => {
    const re =
      /CREATE POLICY "Users can read own notifications"[\s\S]{0,200}ON public\.workspace_notifications FOR SELECT[\s\S]{0,200}USING \(user_id = auth\.uid\(\)\)/i;
    expect(re.test(migrationCorpus)).toBe(true);
  });

  it("workspace_notifications: policy de UPDATE exige user_id = auth.uid() em USING e WITH CHECK", () => {
    const re =
      /CREATE POLICY "Users can update own notifications"[\s\S]{0,200}ON public\.workspace_notifications FOR UPDATE[\s\S]{0,200}USING \(user_id = auth\.uid\(\)\)[\s\S]{0,100}WITH CHECK \(user_id = auth\.uid\(\)\)/i;
    expect(re.test(migrationCorpus)).toBe(true);
  });

  // ─── realtime ──────────────────────────────────────────────────────────
  it("realtime: tópicos sem prefixo `user:<uid>:` são bloqueados", () => {
    // Camada 1: as policies de realtime.messages só liberam o tópico do próprio
    // usuário (`user:<uid>:…`) ou admin. Qualquer outro tópico cai no USING falso.
    const leitura = migrationCorpus.match(
      /CREATE POLICY "authenticated can read own topic"[\s\S]{0,700}?USING \(([\s\S]{0,600}?)\);/i,
    )?.[1];
    expect(leitura, "Policy de leitura de realtime.messages não encontrada").toBeTruthy();
    expect(leitura!).toMatch(/realtime\.topic\(\) LIKE \('user:' \|\| auth\.uid\(\)::text \|\| '%'\)/i);
    // Se não houver prefixo exigido, a policy é catch-all.
    expect(leitura!).not.toMatch(/USING \(\s*true\s*\)/i);
  });

  // ─── Integridade transacional ─────────────────────────────────────────
  it("orçamento aprovado → order: criado em transação atômica (rollback se falha)", () => {
    // Camada 1: `convert_quote_to_order` é uma função plpgsql, logo uma única
    // transação — qualquer RAISE desfaz orders/order_items/personalizations e o
    // UPDATE da quote. A garantia estrutural que se pode afirmar sem banco vivo é:
    // (a) todos os INSERT/UPDATE ocorrem dentro do mesmo bloco plpgsql, sem COMMIT
    //     próprio (que quebraria a atomicidade);
    // (b) as guardas de estado (aprovado / ainda não convertido) vêm ANTES das escritas.
    // Corpus = migrations concatenadas na ordem do arquivo; vale a ULTIMA definicao.
    const definicoes = [
      ...migrationCorpus.matchAll(
        /CREATE OR REPLACE FUNCTION public\.convert_quote_to_order\([\s\S]{0,20000}?\$(?:function)?\$;/gi,
      ),
    ].map((m) => m[0]);
    const fn = definicoes[definicoes.length - 1];
    expect(fn, "convert_quote_to_order não encontrada nas migrations").toBeTruthy();
    expect(fn!).not.toMatch(/^\s*(?:COMMIT|ROLLBACK)\s*;/im);
    const posGuarda = fn!.search(/'approved'/i);
    const posInsert = fn!.search(/INSERT INTO public\.orders/i);
    expect(posGuarda).toBeGreaterThan(-1);
    expect(posInsert).toBeGreaterThan(posGuarda);
    // O UPDATE da quote e multilinha na versao vigente (20260618).
    expect(fn!).toMatch(/UPDATE public\.quotes\s+SET\s+status = 'converted'/i);
    // O historico tambem entra na mesma transacao.
    expect(fn!).toMatch(/INSERT INTO public\.quote_history/i);
  });

  it("ownership-repair: repair_ownership_orphans tem _dry_run=true por default e guarda IF NOT _dry_run em cada mutação", () => {
    // Camada 1: contrato sobre a migration. Garante que (a) o default é dry-run
    // e (b) DELETE/UPDATE só executam dentro de `IF NOT _dry_run`.
    const fnDef = migrationCorpus.match(
      /CREATE OR REPLACE FUNCTION public\.repair_ownership_orphans\([\s\S]{0,20000}?\n\$\$;/i,
    )?.[0];
    expect(fnDef, "Função repair_ownership_orphans não encontrada nas migrations").toBeTruthy();
    expect(fnDef).toMatch(/_dry_run boolean DEFAULT true/i);
    // Toda mutação destrutiva deve estar protegida pelo guard.
    const mutations = fnDef!.match(/EXECUTE format\('(?:DELETE FROM|UPDATE) /gi) ?? [];
    const guards = fnDef!.match(/IF NOT _dry_run THEN/gi) ?? [];
    expect(mutations.length).toBeGreaterThan(0);
    expect(guards.length).toBeGreaterThanOrEqual(mutations.length);
  });
});
