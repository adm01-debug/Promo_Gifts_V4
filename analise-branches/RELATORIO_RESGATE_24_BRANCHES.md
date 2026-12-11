# Resgate de 24 branches abandonadas sem PR — relatório

Sessão: 2026-12-10. SHA de `main` no início da auditoria: `192c5e89f9c25f49b5b697fbdce5aecb4e73bdb5`.

## Resultado

**Nenhuma das 24 branches precisa de PR nova.** Todas as 24 já estão incorporadas em `main` —
13 por conteúdo byte-a-byte idêntico, 8 confirmadas por arquivo (migration/script/workflow/teste
já presentes com conteúdo igual), e 3 superadas por uma versão mais segura/completa aplicada depois
em produção. Nenhuma escrita foi feita no GitHub (sem branch nova de código, sem PR de código, sem
merge) — só esta PR docs-only com o relatório.

Método: para cada branch, `git diff <merge-base> <branch>` deu a lista de arquivos tocados; cada
arquivo foi comparado byte a byte (`diff`) contra o mesmo caminho em `origin/main` HEAD
(`192c5e89f`). Nenhuma escrita em banco de produção foi feita; o Supabase MCP de produção
(`SUPABASE - GESTÃO DE PRODUTOS`) pediu novo login nesta sessão e não foi usado — a evidência de
aplicação em produção vem do próprio `supabase/MIGRATIONS_SYNC_LOG.md` em `main`, que documenta
hash, workflow run e data de cada apply.

## Grupo A — 18 branches com migration/DDL/RLS/REVOKE/governança

Todas **JÁ IMPLEMENTADA**. Nenhuma PR aberta, nenhum merge, nenhuma escrita em banco.

| Branch | Arquivo-chave | Veredito | Evidência |
|---|---|---|---|
| `claude/fix-rls-select-leak-261130-0130` | `supabase/migrations/20261130011644_fix_select_self_reference_catalog_policies.sql` | JÁ IMPLEMENTADA (main tem versão **mais segura**: trava de precondição acrescentada em 2026-12-02, ausente nesta branch) | `MIGRATIONS_SYNC_LOG.md` em main cita literalmente: "Trabalho originado na branch `claude/fix-rls-select-leak-261130-0130` (outra sessão), resgatado após conferência byte-a-byte contra a main." Aplicada em produção em 2026-12-07 (run 47752155632). |
| `claude/fix-rls-select-selfref-261202-0300` | mesmo arquivo acima | JÁ IMPLEMENTADA — conteúdo **idêntico byte a byte** ao de main (é a versão com a trava; prevalece sobre a de `fix-rls-select-leak`) | `diff` vazio contra `origin/main`. |
| `claude/fix-anon-kit-maker-fns-261203-1330` | `20261202160300_revoke_anon_execute_kit_maker_fns.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio; rollback e entrada no `MIGRATIONS_SYNC_LOG.md` presentes em main. |
| `claude/fix-revoke-anon-submit-quote-response-261203-1330` | `20261202160200_revoke_anon_execute_submit_quote_response.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio; rollback + log presentes. |
| `claude/db-drop-tabelas-backup-261202-1345` | `20260916200000`, `20260916201000`, `20261013180500` (linha `-- Rollback:` + 3 rollbacks + gate de teste) | JÁ IMPLEMENTADA | As 3 migrations, os 3 rollbacks, o teste `tests/scripts/check-migrations-sync-log-gate.test.mjs` e a linha de cabeçalho já existem em main; `MIGRATIONS_SYNC_LOG.md` registra as 3 "aplicada em produção... em 2026-12-04". |
| `claude/fix-fk-auth-users-on-delete-261202-1540` | `20261202154500_fk_auth_users_on_delete.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio; log registra "aplicada em produção em 2026-12-04". |
| `claude/fix-cart-delete-secdef-261203-1330` | `20261111222500_fix_touch_seller_cart_secdef.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio. |
| `claude/fix-mcp-key-revoke-trigger-261203-1330` | `20261202160500_mcp_key_auto_revoke_trigger_user_roles.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio; rollback + log presentes. |
| `claude/fix-quote-price-server-261202-0320` | `20261130013904_fn_quote_assert_server_price.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio; `.security/lint-0029-allowlist.json` já tem a entrada; log documenta origem na PR #4254/branch irmã, "conferência byte-a-byte contra produção". |
| `claude/fix-quote-price-update-path-261202-1330` | `20261202134500_fn_quote_assert_server_price_on_update.sql` | JÁ IMPLEMENTADA (main tem versão **mais completa**: nota sobre `md5(prosrc)` pós-apply para o Gate 2.5, ausente na branch) | Log: "aplicada em produção (`doufsxqlfjyuvxuezpln`) em 2026-12-04"; branch não tinha a segunda correção (CNPJ `CASE WHEN`) que o log registra ter sido resgatada separadamente. |
| `claude/fix-kit-quote-discount-sign-261202-0410` | `20261202033000_fix_kit_quote_assert_server_price_discount_sign.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio. |
| `claude/fix-realtime-publication-261203-1330` | `20261202160600_add_realtime_publication_kits_prefs_analytics.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio; rollback + log presentes. |
| `claude/fix-revoga-sessao-ao-desativar-261202-1440` | `20261202144500_fn_revoke_sessions_on_deactivate.sql` + `supabase/functions/manage-users/index.ts` + `tests/db/revoke-sessions-twins.test.ts` | JÁ IMPLEMENTADA, idêntica | Migration, edge function e teste já em main com conteúdo igual. |
| `claude/fix-storage-recibos-entrega-261202-1425` | `20261202143000_fix_recibos_entrega_storage_policies.sql` | JÁ IMPLEMENTADA (main tem versão **mais robusta**: cria o bucket com `INSERT INTO storage.buckets` quando ausente, em vez de abortar com `RAISE EXCEPTION`) | Log: "aplicada em produção em 2026-12-04". |
| `claude/feat-quote-items-audit-trigger-261203-1330` | `20261202160700_audit_trigger_quote_items.sql` | JÁ IMPLEMENTADA, idêntica | `diff` vazio; rollback + log presentes. |
| `claude/chore-regulariza-migrations-pendentes-261202-0540` | `20261202040000_drop_mal_public_select_active.sql` + 2 rollbacks | JÁ IMPLEMENTADA, idêntica | `diff` vazio. |
| `claude/fix-geo-blocking-config-261203-1330` | `20261202161500_seed_security_settings_geo_blocking.sql` + `src/hooks/admin/useGeoBlocking.ts` | JÁ IMPLEMENTADA, idêntica | Migration e hook já em main; log: "aplicada em produção em 2026-12-04". |
| `claude/infra-guard-actions-policy-261202-0350` | `scripts/check-actions-policy.mjs` + `package.json` + `scripts/automation.config.json` + teste | JÁ IMPLEMENTADA, idêntica (sem DDL — governança CI) | `diff` vazio em todos os arquivos; `automation.config.json` em main tem o bloco `legacy-actions-policy-guard`. |

## Grupo B — 6 branches de app/edge function

Todas **JÁ IMPLEMENTADA**. Nenhuma PR aberta.

| Branch | Arquivo-chave | Veredito | Evidência |
|---|---|---|---|
| `claude/feat-alerta-cron-falho-261202-0600` | `.github/workflows/cron-failure-report.yml` + `scripts/cron-failure-check.mjs` + teste | JÁ IMPLEMENTADA, idêntica | `diff` vazio nos 3 arquivos; `automation.config.json` em main tem o bloco `legacy-cron-failure-check`. |
| `claude/feat-guarda-search-path-secdef-261202-1500` | `scripts/check-secdef-search-path-safety.mjs` + `package.json` + teste | JÁ IMPLEMENTADA, idêntica | `diff` vazio; `automation.config.json` em main tem o bloco `legacy-secdef-search-path-safety`. |
| `claude/fix-e2e-trace-secret-leak-261202-0425` | `e2e/reporters/redact-secrets.ts` + `playwright.config.ts` + 2 testes | JÁ IMPLEMENTADA, idêntica | `diff` vazio nos 4 arquivos. |
| `claude/fix-kanban-erro-carregamento-261203-1330` | `src/pages/quotes/QuotesKanbanPage.tsx` | JÁ IMPLEMENTADA, idêntica | `main:QuotesKanbanPage.tsx:186` tem exatamente o mesmo bloco `{error ? <EmptyState variant="error" .../> : <QuoteKanbanBoard .../>}` que a branch introduzia. |
| `claude/fix-quote-client-placeholder-261203-1330` | `src/pages/kit-builder/useKitBuilderQuote.ts` | JÁ IMPLEMENTADA, idêntica — **confirma o aviso da tarefa**: já resolvido pela PR #4879 (supersede #4606), mergeada em 2026-12-10 13:22 UTC | `main:useKitBuilderQuote.ts:221` grava `client_name: client.client_name?.trim() || ''`, idêntico à mudança da branch (era `'Cliente a definir'`). |
| `claude/fix-step-up-otp-email-261202-1410` | `supabase/functions/step-up-verify/index.ts` + `send-transactional-email/index.ts` + schema + teste de contrato | JÁ IMPLEMENTADA, idêntica (edge function — seria AGUARDANDO_HUMANO se não estivesse já em main) | `diff` vazio nos 4 arquivos. |

## Nenhuma PR aberta nesta sessão

Checado contra as **303 PRs abertas** do repositório (`github_list_pull_requests`, 4 páginas): nenhuma
das 24 branches tem PR aberta com ela no `head`. Não havia conflito a evitar — simplesmente não havia
necessidade de abrir PR, porque não há diff a aplicar.

## AGUARDANDO_HUMANO

Nenhuma. Não há migration, DDL, segredo ou workflow pendente de aprovação desta auditoria — tudo já
decidido e aplicado por sessões anteriores.

## Bloqueios

- Supabase MCP de produção (`SUPABASE - GESTÃO DE PRODUTOS`) pediu novo login nesta sessão; não foi
  usado. Não bloqueou a conclusão porque a evidência de aplicação em produção já está documentada em
  `supabase/MIGRATIONS_SYNC_LOG.md` (hash, workflow run, data) para as 3 migrations que o exigiriam.

## Como foi verificado (reprodutível)

```
git merge-base origin/main origin/<branch>
git diff --stat <merge-base> origin/<branch>              # lista de arquivos tocados
git show origin/<branch>:<arquivo> > a; git show origin/main:<arquivo> > b; diff a b
```

Repetido para os 24 branches e todos os arquivos que cada um toca (migrations, rollbacks, scripts,
workflows, testes, código de app e de edge function).
