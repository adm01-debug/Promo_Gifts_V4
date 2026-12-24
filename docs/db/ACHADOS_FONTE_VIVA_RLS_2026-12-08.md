# Achados da fonte viva de RLS (2026-12-08)

Origem: `scripts/check-sensitive-tables-rls.mjs` passou a ler `pg_policies` +
`pg_class.relrowsecurity` do banco canônico (`doufsxqlfjyuvxuezpln`) como fonte
primária, mantendo a redução das migrations como fallback sem credencial e como
checagem secundária de divergência (`[drift]`).

## 1. `public.company_contacts` é tabela fantasma

- Existe nas migrations (`20260108014732` cria a tabela e as policies).
- **Não existe** em `public` no banco canônico (`to_regclass` nulo; a
  `20261129000600` já a trata como fantasma e só executa DROP POLICY guardado).
- Efeito no gate antigo: cobria uma tabela inexistente e ficava verde.
- Ação tomada: entrada removida de `.security/sensitive-tables-rls.json`
  (registrada em `removed_2026_12_08`). O CRM nominal real é
  `public.enriched_contacts`.

## 2. `Public can view quotes with valid token` não existe no banco

- A policy é criada em `20250103110000_rls_policies.sql:316` **apenas** se
  `quotes.approval_token` existir. A coluna existe no banco (63 colunas em
  `quotes`), mas a policy **não** está em `pg_policies`.
- Nenhuma migration a remove — logo o bloco condicional não rodou nesse banco.
- Efeito no gate antigo: a redução por arquivo via a policy e liberava a
  declaração `anon_token_select_policies` de `quotes` como se ela existisse.
- Ação tomada: nenhuma DDL (regra 8). O gate agora reporta a divergência como
  `[drift]` não bloqueante; a declaração segue no JSON.
- **Pendência**: decidir se a leitura pública de orçamento por token deve
  existir por policy (recriar) ou se o fluxo atual é só via
  `quote_approval_tokens` + RPC/edge function com service role. Enquanto não
  decidido, o link público de aprovação depende exclusivamente desse caminho.

## Verificação

- `npm run check:sensitive-rls` sem credencial: fonte `migrations`, 5 tabelas OK,
  exit 0 (comportamento anterior preservado).
- Fonte viva simulada (servidor HTTP local respondendo às duas consultas):
  `[fonte] pg_policies + pg_class.relrowsecurity`, 5 tabelas OK, drift listado;
  com policy anon injetada em `orders` → `[FAIL]` e exit 1.
- `npx vitest run tests/scripts/check-sensitive-tables-rls.test.mjs`: 28/28.
- `actionlint .github/workflows/deploy-gates.yml`: exit 0.
