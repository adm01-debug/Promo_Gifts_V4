# SEGREDOS.md — Inventário de Segredos e Variáveis dos Workflows

> **SSOT (E98/E40).** Qualquer PR que adicione `secrets.NOVO_SEGREDO` a um workflow
> DEVE incluir uma linha neste arquivo com dono, escopo e rotação declarados.
> Referência: CLAUDE.md § CI — "Inventário de segredos — E98".
>
> Este arquivo é validado pelo script `scripts/check-secrets-inventory.mjs` (E40).
> Rodar: `node scripts/check-secrets-inventory.mjs --gate` para verificar completude.

Última atualização: 2026-11-09 (Gate 1.14 — SMOKE_HEALTH_FN_URL, TEST_ADMIN_PASSWORD, TEST_SELLER_PASSWORD, vars.SMOKE_BASE_URL adicionados; ci.yml)

---

## Segredos obrigatórios (gates bloqueantes)

| Segredo | Dono | Escopo | Rotação | Workflows consumidores principais |
|---|---|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | DevOps/PO | Repo | 6 meses | `deploy-gates.yml`, `supabase-security-gate.yml`, `supabase-linter-gate.yml`, `db-apply-migration.yml`, `schema-snapshot-export.yml`, `capacity-growth-report.yml`, `inventario-estado-semanal.yml` |
| `SUPABASE_SERVICE_ROLE_KEY` | DevOps/PO | Repo | 6 meses | `deploy-gates.yml` (restore-cart-rpc-gate), `cart-header-quality-gate.yml`, `ci-security-drift.yml` |
| `SUPABASE_DB_PASSWORD` | DevOps/PO | Repo | 6 meses | `schema-snapshot-export.yml`, `db-schema-drift-check.yml`, `db-apply-migration.yml` |
| `SUPABASE_ANON_KEY` | DevOps/PO | Repo | — | `cart-header-quality-gate.yml`, `ci-security-drift.yml`, `restore-seller-cart-rpc.yml` |
| `SUPABASE_URL` | DevOps/PO | Repo | — | `cart-header-quality-gate.yml`, `ci-security-drift.yml`, `restore-seller-cart-rpc.yml` |
| `PGHOST` | DevOps/PO | Repo | — | `db-apply-migration.yml`, `db-schema-drift-check.yml`, `drafts-index-check.yml`, `migration-dry-run.yml`, `contexto.yml` |
| `PGUSER` | DevOps/PO | Repo | — | `db-apply-migration.yml`, `db-schema-drift-check.yml`, `drafts-index-check.yml`, `contexto.yml` |
| `PGPASSWORD` | DevOps/PO | Repo | 6 meses | `db-apply-migration.yml`, `db-schema-drift-check.yml`, `drafts-index-check.yml`, `migration-dry-run.yml`, `contexto.yml` |
| `PGDATABASE` | DevOps/PO | Repo | — | `db-apply-migration.yml`, `db-schema-drift-check.yml`, `drafts-index-check.yml`, `contexto.yml` |
| `PGPORT` | DevOps/PO | Repo | — | `db-apply-migration.yml` (3 refs), `drafts-index-check.yml`, `migration-dry-run.yml`, `contexto.yml` — fallback: `5432` se ausente |

> **Nota `SUPABASE_ANON_KEY` vs `VITE_SUPABASE_PUBLISHABLE_KEY`:** dois nomes para o mesmo valor (chave anon/publishable de `doufsxqlfjyuvxuezpln`). Workflows mais antigos usam `SUPABASE_ANON_KEY`; novos usam `VITE_SUPABASE_PUBLISHABLE_KEY`. Ambos são de conhecimento público por design do Supabase — RLS é a camada de segurança real.
>
> **Nota `SUPABASE_URL` vs `VITE_SUPABASE_URL`:** dois nomes para `https://doufsxqlfjyuvxuezpln.supabase.co`. Workflows mais antigos usam `SUPABASE_URL`; novos usam `VITE_SUPABASE_URL`.

---

## Credenciais E2E (testes de integração/staging)

Estes segredos são credenciais de usuários de teste — nunca são de produção real.
São usados em workflows de E2E/integração que **não fazem parte do Gate Final**.

| Segredo | Dono | Escopo | Rotação | Papel / Workflows |
|---|---|---|---|---|
| `E2E_USER_EMAIL` | DevOps | Repo | Anual | Usuário comprador padrão — 50 refs em workflows de E2E/integração |
| `E2E_USER_PASSWORD` | DevOps | Repo | Anual | Senha do usuário comprador padrão — 45 refs em workflows de E2E/integração |
| `E2E_ADMIN_EMAIL` | DevOps | Repo | Anual | Usuário administrador de testes — deploy-gates.yml, e2e-cart-*.yml (13 refs) |
| `E2E_ADMIN_PASSWORD` | DevOps | Repo | Anual | Senha do admin de testes — 13 refs |
| `E2E_ADMIN_TOTP_SECRET` | DevOps | Repo | Ao recadastrar o MFA | Segredo base32 do fator TOTP do admin de testes (AdminRoute exige AAL2) — `e2e-prova-orfaos-a.yml` |
| `E2E_SELLER_EMAIL` | DevOps | Repo | Anual | Opcional: usuário vendedor de testes para `loginAs('seller')` — e2e.yml, e2e-cart.yml (7 refs). Ausente → fallback para `E2E_USER_EMAIL` (papel vendedor) |
| `E2E_SELLER_PASSWORD` | DevOps | Repo | Anual | Opcional: senha do vendedor de testes — e2e.yml, e2e-cart.yml (7 refs). Ausente → fallback para `E2E_USER_PASSWORD` |
| `E2E_CLEANUP_TOKEN` | DevOps | Repo + Supabase Edge | Semestral | Token dedicado do cleanup escopado — `e2e-quotes.yml` e função `e2e-cleanup`; o valor do repo deve corresponder ao secret runtime da Edge |
| `E2E_DEV_EMAIL` | DevOps | Repo | Anual | Usuário developer (edge-integration-all.yml) — 1 ref |
| `E2E_DEV_PASSWORD` | DevOps | Repo | Anual | Senha do developer de testes — 1 ref |
| `E2E_DEV_TOTP_SECRET` | DevOps | Repo | Ao recadastrar o MFA | Segredo base32 do fator TOTP do developer de testes (DevRoute exige AAL2) — `e2e-prova-orfaos-a.yml` |
| `SUPABASE_TEST_BYPASS_TOKEN` | DevOps | Repo | Semestral | Token de bypass de segurança para testes de carga/stress — `ci-freight-quality.yml` (1 ref), `scripts/massive-load-test.mjs`, `scripts/fuzz-testing.mjs`, `scripts/stress-burst.mjs`, `scripts/freight-quest-load-test.mjs`. **Deve ser o segredo mais controlado do repo** — contorna regras RLS em ambiente de teste |
| `TEST_ADMIN_PASSWORD` | DevOps | Repo | Anual | Senha do usuário admin para testes de integração — `ci.yml` (1 ref); opcional, job pulado se não configurado |
| `TEST_SELLER_PASSWORD` | DevOps | Repo | Anual | Senha do usuário vendedor para testes de integração — `ci.yml` (1 ref); opcional, job pulado se não configurado |
| `SMOKE_HEALTH_FN_URL` | DevOps | Repo | Sob demanda | URL da edge function de health check para smoke tests — `ci.yml` (1 ref) |

---

## Configuração do Supabase (cliente Vite)

| Segredo | Dono | Escopo | Rotação | Observação |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | DevOps | Repo | — | `https://doufsxqlfjyuvxuezpln.supabase.co` — não rotar sem mudança de projeto |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | DevOps | Repo | — | Chave anon/publishable pública de `doufsxqlfjyuvxuezpln` — 53 refs |
| `VITE_SUPABASE_PROJECT_ID` | DevOps | Repo | — | `doufsxqlfjyuvxuezpln` — `kit-coverage-integration.yml` |
| `KIT_FIXTURE_ID` | DevOps | Repo | A cada fixture | UUID do fixture de kit usado em `kit-coverage-integration.yml` |

---

## Deploy Vercel

| Segredo | Dono | Escopo | Rotação | Workflows |
|---|---|---|---|---|
| `VERCEL_TOKEN` | DevOps | Repo | 12 meses | `deploy-vercel.yml` — token de API Vercel para deploy |
| `VERCEL_ORG_ID` | DevOps | Repo | — | `deploy-vercel.yml` — ID da organização Vercel |
| `VERCEL_PROJECT_ID` | DevOps | Repo | — | `deploy-vercel.yml` — ID do projeto Vercel |

---

## Cart / Testes de carrinho

| Segredo | Dono | Escopo | Rotação | Observação |
|---|---|---|---|---|
| `TEST_SELLER_A_JWT` | DevOps | Repo | 6 meses | JWT de teste do vendedor A — `cart-header-quality-gate.yml` |
| `TEST_SELLER_B_JWT` | DevOps | Repo | 6 meses | JWT de teste do vendedor B — `cart-header-quality-gate.yml` |
| `CART_TUNE_PAT` | DevOps | Repo | 6 meses | PAT com `repo` scope para commits de tune — `cart-invariants-smoke.yml` |

---

## Integrações e callbacks

| Segredo | Dono | Escopo | Rotação | Observação |
|---|---|---|---|---|
| `CRM_CALLBACK_API_KEY` | DevOps/PO | Repo | 12 meses | Chave de API para callback CRM — `e2e-crm-callback-approved.yml` |
| `V4_CALLBACK_URL` | DevOps/PO | Repo | — | URL de callback do Promo Gifts V4 — `e2e-crm-callback-approved.yml` |
| `SENTINEL_SLACK_WEBHOOK` | DevOps | Repo | — | Webhook Slack para alertas do sentinel — `branch-protection-sentinel.yml`, `prod-health.yml` |

---

## Token automático do GitHub Actions

Gerado automaticamente em cada run — não armazenado como secret no repositório.

| Token | Escopo | Observação |
|---|---|---|
| `GITHUB_TOKEN` (via `secrets.GITHUB_TOKEN`) | Repo | Permissões mínimas (R1 do Padrão E12). Workflows que escrevem devem declarar o escopo explicitamente. |

---

## Segredos opcionais (gates advisory/opcionais)

| Segredo | Dono | Escopo | Rotação | Observação |
|---|---|---|---|---|
| `LHCI_GITHUB_APP_TOKEN` | DevOps | Repo | Nunca (GitHub App) | Gate 4 Lighthouse CI (`continue-on-error: true`) — allowlistado em check-workflow-contracts |
| `RELEASE_PLEASE_TOKEN` | PO/DevOps | Repo | Anual | PAT com escopo `repo` para `release-please.yml` criar releases/tags em repos com branch protection. Fallback: `GITHUB_TOKEN` (pode falhar com "Resource not accessible by integration"). Criado manualmente em Settings → Secrets → Actions. |
| `RECIBO_TOKEN` | PO/DevOps | Repo | 90 dias | Fine-grained PAT (ou GitHub App) só do repo Promo_Gifts_V4, com `contents:write` e `pull-requests:write`. Usado no job `receipt` de `db-apply-migration.yml` para abrir a PR de recibo: PR aberta com `GITHUB_TOKEN` não dispara workflows e o CI fica em `action_required`. Fallback: `github.token` (sem o segredo, o comportamento é o antigo). |

---

## Variáveis (vars.*) — não são segredos, mas precisam de documentação

| Variável | Dono | Escopo | Observação |
|---|---|---|---|
| `vars.CART_TOTAL_SHARDS` | DevOps | Repo | Número de shards em `cart-invariants-smoke.yml` — default 4 |
| `vars.E2E_BASE_URL` | DevOps | Repo | URL base para E2E em `ci-freight-quality.yml` |
| `vars.CI_SKIP_FREIGHT_E2E` | DevOps | Repo | Flag para pular E2E de frete em `freight-quality-gates.yml` |
| `vars.SMOKE_BASE_URL` | DevOps | Repo | URL base para smoke tests de rota/health — `ci.yml` (2 refs) |
| `vars.KIT_FIXTURE_ID` | DevOps | Repo | UUID do fixture de kit (alternativa ao secret) — `kit-coverage-integration.yml` |

---

## Allowlist (sem valor obrigatório — falha graciosamente)

Estes segredos são referenciados nos workflows mas com fallback ou em contexto de template.
Não precisam de entrada na tabela acima; estão no allowlist de `check-secrets-inventory.mjs`.

| Segredo | Motivo do allowlist |
|---|---|
| `PGPORT` | Fallback hardcoded: `${{ secrets.PGPORT \|\| '5432' }}` — porta padrão 5432 usada se ausente |
| `BRANCH_PROTECTION_READ_TOKEN` | Fallback: `${{ secrets.BRANCH_PROTECTION_READ_TOKEN \|\| github.token }}`. Usado sem fallback no job `actions-policy-guard` (`required-checks-guard.yml`), que lê `/actions/permissions` — `github.token` não tem `administration: read`; sem o segredo o gate resolve `inconclusive` (exit 2) e o job emite `::warning::` em vez de falhar |
| `LHCI_GITHUB_APP_TOKEN` | Gate 4 opcional (Lighthouse) — allowlistado também em check-workflow-contracts |
| `RECIBO_TOKEN` | Fallback: `${{ secrets.RECIBO_TOKEN \|\| github.token }}` no job `receipt` de `db-apply-migration.yml`; sem o segredo vale o `github.token` |

---

## Segredos de Edge Functions (E194)

> **Atenção:** estes segredos são configurados via `supabase secrets set` (não em GitHub Actions Secrets).
> São acessados em runtime via `Deno.env.get("NOME")` nas edge functions em `supabase/functions/`.
> O script `check-secrets-inventory.mjs` verifica edge functions automaticamente (E194 — `--scan-edge`).
>
> Última atualização: 2026-11-13 (E194 — BRIDGE_PATH adicionado; crm-db-bridge/scope_integration_test.ts)

### Auto-injetados pelo Supabase (sempre disponíveis)

Estes segredos são injetados automaticamente pelo Supabase em toda edge function — não precisam de `supabase secrets set`.

| Segredo | Tipo | Usado em |
|---|---|---|
| `SUPABASE_URL` | Supabase Auto | 81+ funções (praticamente todas) |
| `SUPABASE_ANON_KEY` | Supabase Auto | 32+ funções via `_shared/credentials.ts` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Auto | 73+ funções via `_shared/credentials.ts` |
| `CI_VITALITY_REPO` | Config (opcional; padrão `adm01-debug/Promo_Gifts_V4`) | ci-vitality-monitor/index.ts |
| `SUPABASE_DB_URL` | Supabase Auto | `cnpj-lookup`, `tests/` |

### Segredos de serviços externos

Configurados via `supabase secrets set`; obrigatórios para as funções listadas.

| Segredo | Tipo | Rotação | Funções consumidoras |
|---|---|---|---|
| `AI_ROUTER_DISABLE` | Flag de config | — | `_shared/ai-usage.ts` |
| `ALLOW_HTTP_FETCH` | Flag de config | — | `_shared/external-fetch.ts` |
| `ANON_KEY` | Supabase Key | Semestral | `_shared/kill_switch.ts` |
| `ASIA_BASE_URL` | URL serviço | Sob demanda | `asia-ingestion/index.ts` |
| `BITRIX24_WEBHOOK_URL` | URL webhook | Semestral | `bitrix-sync/index.ts` |
| `BRIDGE_PATH` | Config/teste | — | `crm-db-bridge/scope_integration_test.ts` |
| `CF_ORIGIN_SECRET` | Secret Cloudflare | Trimestral | `check-login/index.ts` |
| `CRM_CALLBACK_API_KEY` | API Key CRM | Trimestral | `receive-crm-callback/index.test.ts` |
| `CRM_SUPABASE_ANON_KEY` | Supabase Key (CRM) | Semestral | `crm-db-bridge/singleton-client.test.ts` |
| `CRM_SUPABASE_SERVICE_KEY` | Supabase Key (CRM) | Semestral | `crm-db-bridge/singleton-client.test.ts` |
| `CRM_SUPABASE_URL` | URL Supabase (CRM) | — | `crm-db-bridge/singleton-client.test.ts` |
| `CSRF_SECRET` | Chave CSRF | Semestral | `_shared/security.ts` |
| `E2E_CLEANUP_RATE_LIMIT_MAX` | Config rate limit | — | `e2e-cleanup/index.ts` |
| `E2E_CLEANUP_RATE_LIMIT_WINDOW_SECONDS` | Config rate limit | — | `e2e-cleanup/index.ts` |
| `E2E_CLEANUP_TOKEN` | Token de automação | Semestral | `e2e-cleanup/index.ts`; deve corresponder ao GitHub Actions secret homônimo |
| `E2E_CLEANUP_ALLOWED_EMAILS` | Allowlist CSV | Sob demanda | `e2e-cleanup/index.ts`; somente contas E2E autorizadas, nunca usuários humanos |
| `ENVIRONMENT` | Flag de ambiente | — | `cnpj-lookup/index.ts` |
| `EXTERNAL_PROMOBRIND_SERVICE_ROLE_KEY` | Supabase Key (ext) | Semestral | `_shared/ai-router/index.ts` |
| `EXTERNAL_PROMOBRIND_URL` | URL Supabase (ext) | — | `_shared/ai-router/index.ts` |
| `EXTERNAL_SUPABASE_SERVICE_KEY` | Supabase Key (ext) | Semestral | `_shared/ai-router/index.ts`, `commemorative-dates/index.ts` |
| `EXTERNAL_SUPABASE_SERVICE_ROLE_KEY` | Supabase Key (ext) | Semestral | `_shared/ai-router/index.ts` |
| `EXTERNAL_SUPABASE_URL` | URL Supabase (ext) | — | `_shared/ai-router/index.ts`, `commemorative-dates/index.ts` |
| `IMAGE_PROXY_ALLOW_LOCALHOST` | Flag de config | — | `image-proxy/index.ts` |
| `IMAGE_PROXY_MAX_BYTES` | Config tamanho | — | `image-proxy/index.ts` |
| `LOGGI_FREIGHT_QUOTE_URL` | URL serviço | Sob demanda | `freight-quote/index.ts` (sem ela a cotação Loggi responde "informe manualmente") |
| `LOGGI_SERVICE_KEY` | API key | Semestral | `freight-quote/index.ts` |
| `LOG_CREDENTIAL_RESOLUTION` | Flag de log | — | `_shared/credentials.ts` |
| `LOG_CRM_BRIDGE_VERBOSE` | Flag de log | — | `crm-db-bridge/index.ts` |
| `LOVABLE_API_KEY` | API Key Lovable | Trimestral | `_shared/ai-credentials.ts`, `bi-copilot/index.ts` |
| `MAGAZINE_IP_SALT` | Salt de hash | Anual | `magazine-public-react/index.ts` |
| `N8N_QUOTE_WEBHOOK_URL` | URL webhook N8N | Semestral | `quote-sync/index.ts` |
| `PRODUCT_WEBHOOK_ALLOWED_ORIGINS` | Config CORS | — | `product-webhook/index.ts` |
| `PRODUCT_WEBHOOK_BATCH_SIZE` | Config batch | — | `product-webhook/index.ts` |
| `PROMO_CHAMPIONS_CADENCES_URL` | URL da lista de cadências do Promo Champions (opcional; padrão = `cadencias-para-gifts` do projeto `usyxfpqlsspldubptrdl`) | — | `champions-cadencias/index.ts` |
| `PROMO_EVENTOS_ASSINATURA` | Config dialeto HMAC (`estrito` padrão, só HMAC com `x-timestamp`; `transicao` aceita também quem assina só o corpo cru — dialeto de Champions, Gifts, Design e Estoki) | ? | `eventos-inbox/index.ts` |
| `PROMO_EVENTOS_CONTRATO` | Config validação de contrato (`off` padrão; `avisar` só loga; `exigir` responde 422) | ? | `eventos-inbox/index.ts` |
| `PROMO_EVENTOS_ENVELOPE` | Config versão do envelope (`v1` padrão; `v2` exige `correlacao_id`) | ? | `eventos-inbox/index.ts` |
| `PROMO_EVENTOS_ENVELOPE_SUNSET` | Config data `AAAA-MM-DD` do cabeçalho `Sunset` anunciando o fim do envelope v1 (opcional; vazio = sem cabeçalho) | — | `eventos-inbox/index.ts` |
| `GITHUB_REPO` | Config `owner/repo` (opcional; `site-watch` cai no repositório padrão) | — | `site-watch/index.ts`, `github-credentials-test/index.ts`, `secrets-manager/index.ts` |
| `MATERIAL_ARQUIVO_CHAVE_ZAPP` | Segredo HMAC da chave do Zapp para o arquivo de material (vários por vírgula = rotação; sem ele recusa tudo) | Semestral | `material-arquivo/index.ts` |
| `SENTRY_DSN_SERVER` | DSN do rastreador de erros (opcional; sem ele nada é enviado) | — | `_shared/error-report.ts`, `crm-callback-alerts/index.ts` |
| `ZAPP_CANAIS_URL` | URL do envio de canais do Zapp | — | `envio-canais/index.ts` |
| `ZAPP_CANAIS_CHAVE` | Chave própria do Gifts para o envio de canais do Zapp | Semestral | `envio-canais/index.ts` |
| `PROMO_EVENTOS_WEBHOOK_SECRETS` | Segredo HMAC de entrada (texto com vários valores separados por vírgula = rotação; ou JSON `{"ativa":"...","proxima":"..."}`) | Semestral | `eventos-inbox/index.ts` |
| `PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL` | URL webhook Promo Champions (opcional; padrão = `receive-quote-webhook` do projeto `usyxfpqlsspldubptrdl`) | — | `quote-sync-promo-champions/index.ts` |
| `PROMO_EVENTOS_ASSINATURA` | Config dialeto HMAC (`estrito` padrão, só HMAC com `x-timestamp`; `transicao` aceita também quem assina só o corpo cru — dialeto de Champions, Gifts, Design e Estoki) | — | `eventos-inbox/index.ts` |
| `PROMO_EVENTOS_CONTRATO` | Config validação de contrato (`off` padrão; `avisar` só loga; `exigir` responde 422) | — | `eventos-inbox/index.ts` |
| `PROMO_EVENTOS_ENVELOPE` | Config versão do envelope (`v1` padrão; `v2` exige `correlacao_id`) | — | `eventos-inbox/index.ts` |
| `PROMO_EVENTOS_WEBHOOK_SECRETS` | Segredo HMAC de entrada (texto com vários valores separados por vírgula = rotação; ou JSON `{"ativa":"...","proxima":"..."}`) | Semestral | `eventos-inbox/index.ts` |
| `PROMO_EVENTOS_CRON_SECRET` | Segredo de cron do despachante (`x-cron-secret`); se ausente vale o `promo_eventos_cron_secret` do Vault, conferido pela RPC `eventos_cron_valido` | Semestral | `eventos-despachante/index.ts` |
| `QUOTE_SYNC_API_KEY` | API Key (`x-api-key`) do `receive-quote-webhook` do Promo Champions — mesmo valor nos dois projetos | Trimestral | `quote-sync-promo-champions/index.ts`, `quote-sync/index.ts`, `champions-cadencias/index.ts` |
| `SIMULATION_BYPASS_KEY` | Chave bypass | Trimestral | `cnpj-lookup/index.ts`, `tests/load-resilience.ts` |
| `TEST_ADMIN_JWT` | JWT de teste | Sob demanda | `secrets-manager/list-contract.test.ts` |
| `TEST_SELLER_A_JWT` | JWT de teste | Sob demanda | `tests/seller-carts-rls_test.ts` |
| `TEST_SELLER_B_JWT` | JWT de teste | Sob demanda | `tests/seller-carts-rls_test.ts` |
| `TEST_USER_EMAIL` | Credencial de teste | Sob demanda | `mcp-keys-issue/rls-isolation.test.ts` |
| `TEST_USER_PASSWORD` | Credencial de teste | Sob demanda | `mcp-keys-issue/rls-isolation.test.ts` |
| `TURNSTILE_SECRET_KEY` | Secret Turnstile (CF) | Trimestral | `check-login/index.ts` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase Anon Key | Semestral | `crm-db-bridge/*.test.ts` |
| `VITE_SUPABASE_URL` | URL Supabase | — | `crm-db-bridge/*.test.ts` |
| `WEBHOOK_DISPATCHER_SECRET` | Secret dispatcher | Trimestral | `_shared/dispatcher-auth.ts` |
