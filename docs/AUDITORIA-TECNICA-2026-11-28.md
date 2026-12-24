*Auditoria técnica · 28/11/2026 · somente leitura*

# Promo Gifts V4

Sistema grande e com muita engenharia boa (RLS em 100% das tabelas, salvamento de orçamento transacional, lint e typecheck zerados), mas com **segredos de produção expostos**, **portões de qualidade que não seguram** e **permissões do banco com furos explorados por qualquer vendedor**. A nota é puxada para baixo pelas dimensões críticas (segurança, autenticação, autorização), que pesam ×3.

Commit auditado `0709571e` (PR \#4213) · Último deploy de produção: 28/11 18:51 (-03), success · Banco: `doufsxqlfjyuvxuezpln` (PG 17.6)

Nota geral ponderada:

**4,8/10**

**Risco imediato — confirmado com evidência primária e por verificador independente**

1.  **Chave mestra do banco exposta.** A chave `service_role` de produção (validade até 2036) está em texto puro em 3 workflows *ativos* do n8n (KITS - Enriquecer dimensões, Sync imagens b24, Sync Produtos Supabase→Bitrix24) e o workflow "Backup - Workflows" copia esse JSON toda sexta para o Google Drive. Com ela, qualquer pessoa lê, altera ou apaga todo o banco, ignorando RLS.
2.  **Repositório público com 7 segredos no histórico.** `visibility: public`; o scan diário do gitleaks falha há 13 dias seguidos ("leaks found: 7") e a issue \#2261 (priority/high) está aberta desde 19/10 sem responsável.
3.  **Conta de admin cai só com a senha.** 6 usuários admin/dev, só 1 com MFA; nenhuma regra do banco exige MFA (0 policies com `aal`); o bloqueio por tentativas roda no navegador — chamar a API de login direto pula tudo.
4.  **Furos de permissão no banco.** 12 regras de catálogo (`material_types`, `material_variations`, `attribute_definitions`, `attribute_groups`) se auto-referenciam e liberam INSERT/UPDATE/DELETE para os 80 vendedores; o usuário pode editar o próprio `profiles.role`/`is_active`. E a migration `20261128160000`, que entrou hoje na main e ainda não foi aplicada, *cria* regras frouxas em orçamentos, pedidos e clientes se alguém rodar o workflow de aplicação.
5.  **O portão de deploy não segura.** PRs \#4221, \#4214 e \#4188 foram mergeados com "Gate Final" vermelho (bypass de admin) e publicados em produção; a Vercel publica ~30 s após o merge, antes do gate terminar; 62 das 111 edge functions em produção diferem do repo (drift-check falhando desde 16/11; último verde em 04/10).
6.  **Dados sem rede de proteção.** Histórico de preço não grava nada desde 09/02 (função vazia; 104 produtos mudaram de preço nesta semana); 60 tarefas agendadas reportam "ok" mesmo quando falham; não há backup de dados fora do Supabase e o PITR é desconhecido.

## 1. Inventário do sistema

|                            |                                                                                                                                                                                                                                                                                                                                            |
|----------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Repositório                | `adm01-debug/Promo_Gifts_V4` · branch `main` · **público** · merge em main = produção                                                                                                                                                                                                                                                      |
| Stack                      | React 19.3 + TypeScript 5.9 (strict) + Vite 8.3 + Tailwind 3.4/shadcn · TanStack Query 5 · Zod 4 · Supabase (Postgres 17.6, Auth, Storage, 111 edge functions Deno) · Vercel (SPA + 4 funções `api/`: health, ready, monitoring, sitemap) · 1 Cloudflare Worker (og-meta-bot)                                                              |
| Integrações                | CRM externo (Supabase `pgxfvjmuubtbowutlide`) via `crm-db-bridge` · n8n (301 workflows, 138 ativos; 24 tocam este banco) · Bitrix24 (em saída) · Promo Champions (Supabase `rapjswienfhkobhlamxb`) · Lovable AI gateway · Resend · ElevenLabs · MiniMax · Dropbox · Cloudflare Images · sites de fornecedores (XBZ, Asia, Spot, Só Marcas) |
| Ambientes                  | Só produção. Sem staging, sem branches Supabase (`list_branches = []`), sem preview para PRs de agentes (`vercel.json` desliga `claude/**` e mais 14 padrões)                                                                                                                                                                              |
| Código                     | 3.108 arquivos .ts/.tsx em src · ~437 mil linhas sem tipos gerados e testes · `types.ts` com 65.414 linhas · edges ~51,8 mil linhas                                                                                                                                                                                                        |
| Testes                     | ~1.989 arquivos unit (Vitest) · 578 specs E2E (Playwright)                                                                                                                                                                                                                                                                                 |
| Banco                      | 452 tabelas · 8.752 colunas · 222 views · 1.374 funções · 432 triggers · 1.083 policies · 1.373 índices · 147 cron jobs · 11 buckets · 3.042 migrations aplicadas (3.149 arquivos no repo)                                                                                                                                                 |
| Rotas / telas              | 135 rotas (inventário de 13/11)                                                                                                                                                                                                                                                                                                            |
| CI                         | 89 workflows (32 ativos, 57 desativados à mão em 14/11) · ~1.032 PRs mergeados em 30 dias (80% de agentes `claude/*`)                                                                                                                                                                                                                      |
| Volume de negócio no banco | 86 usuários (4 admin, 2 dev, 80 vendedores) · 1 organização · 8 orçamentos · 15 itens · 5 pedidos — o módulo de orçamentos está em uso inicial                                                                                                                                                                                             |
| Último deploy              | 28/11/2026 21:51 UTC, commit `0709571e`, status success (API de Deployments do GitHub)                                                                                                                                                                                                                                                     |

O prompt fala em 22 dimensões mas lista 20; auditei as 20 e acrescentei a seção **Integrações externas** (n8n, pontes de CRM, Bitrix24), pedida em "Adaptações por stack". Ela fica fora da média ponderada.

## 2. Análise das 20 dimensões

### 1. Arquitetura

— **6/10** (peso ×2)

Há guardas reais (gate de fronteira entre páginas, wrapper único para chamar edge, 11 ADRs, circuit breaker documentado), mas a organização é por tipo técnico, a camada de serviço quase não existe e a tela fala direto com o banco.

#### Evidências

- 420 chamadas de banco (`.from/.rpc/functions.invoke`) dentro de `src/components` e `src/pages` (≈43% do total); `src/services` tem só 63 em 13 arquivos.
- Camadas invertidas: components→pages em 25 arquivos, hooks→components em 24, lib→hooks em 17.
- 11 ciclos de import em tempo de execução (51 arquivos); o maior (25 arquivos) nasce do barrel `src/hooks/products/index.ts`. Ciclo `supabase/client.ts ↔ lib/auth/session-recovery.ts`.
- `check-boundary-baseline.mjs`: 0 violações novas, mas só cobre página→página.
- Edge functions funcionam como BFF (`crm-db-bridge`, `invokeEdgeSafe`); 12 chamadas diretas congeladas em baseline.

#### Gaps para 10/10

- Regra de camada aplicada por máquina (tela não importa cliente Supabase).
- Serviço/repositório por domínio.
- Zero ciclos de import.
- ADR das camadas do front.

#### Ações corretivas

- **Gate "sem Supabase em .tsx"** — Impacto A · Esforço M — `eslint.config.js` (`no-restricted-imports` em `src/{components,pages}/**/*.tsx`) + baseline de 93 arquivos que só pode cair.
- **Quebrar ciclos de barrel** — Impacto A · Esforço B — `src/hooks/{products,quotes,simulation,ui}/index.ts`; aceite: ≤3 ciclos e gate impedindo novos.
- **ADR 0011 "camadas do front"** (page→hook→service→client) — Impacto M · Esforço B.

### 2. Autenticação

— **4/10** (peso ×3)

Base razoável (Supabase Auth, refresh deduplicado, cadastro público desligado, tela obriga admin a cadastrar MFA), mas o servidor não exige MFA e as defesas contra força bruta rodam no navegador.

#### Evidências

- SQL ao vivo: 6 usuários admin/dev, **1** com fator MFA verificado; **0** policies RLS checam `aal`; só 4 de 112 edges checam aal2.
- `AdminRoute.tsx:75-92` força cadastro de MFA e desafio — proteção só visual; token aal1 (só senha) usa PostgREST direto.
- `AuthContext.tsx:394-429`: lockout (sessionStorage) e edge `check-login` (lista de IP/cidade, Turnstile) rodam antes do `signIn`; `/auth/v1/token` direto pula tudo. Nenhum hook de auth do GoTrue no repo.
- `bulk-random-passwords` (troca a senha de até 1.000 contas, papel dev) sem aal2 (`index.ts:129`).
- Sessão em localStorage com refresh deduplicado e breaker de 3 tentativas/h (`session-recovery.ts`); 6.027 falhas de login em 30 dias (5.591 de contas de teste).
- Desativar usuário só grava `profiles.is_active` (checado no front); não há ban nem revogação de sessão.

#### Gaps para 10/10

- MFA obrigatória e verificada no servidor para admin/dev.
- Lockout e captcha aplicados no GoTrue.
- Política de senha e senha vazada no servidor.
- Desativação = ban + revogação de sessão.

#### Ações corretivas

- **MFA de verdade para privilegiados** — Impacto A · Esforço M — RLS das tabelas admin com `(auth.jwt()->>'aal')='aal2'`, `requireAal2` padrão para supervisor+ em `_shared/authorize.ts`; aceite: JWT aal1 de admin recebe 403 em `user_roles`/`admin_audit_log`; 6/6 com MFA.
- **Proteção de login no servidor** — Impacto A · Esforço M — CAPTCHA + rate limit do GoTrue, senha mínima 12, proteção contra senha vazada; aceite: POST direto em `/auth/v1/token` sem captcha é recusado.
- **Desativar de verdade** — Impacto A · Esforço B — `manage-users` com `ban_duration` + revogação de sessões.

### 3. Autorização

— **4/10** (peso ×3)

RLS ligada em 452/452 tabelas e nenhuma policy de escrita `true`, mas há policies que se auto-referenciam, colunas de papel editáveis pelo próprio usuário e uma migration pendente que afrouxa regras.

#### Evidências (confirmadas ao vivo)

- 12 policies de escrita em `material_types`, `material_variations`, `attribute_definitions`, `attribute_groups` com `organization_id IN (SELECT <tabela>.organization_id FROM profiles WHERE profiles.id = auth.uid())` — sempre verdadeiro (86/86 perfis com `id = user_id`); `authenticated` tem INSERT.
- `profiles_update` sem restrição de coluna e `authenticated` tem UPDATE em `profiles.role`; nenhum trigger BEFORE UPDATE de guarda. A policy de `webhook_dispatcher_log` confia em `profiles.role = 'admin'`.
- Migration `20261128160000` na main, fora do ledger (0 linhas), recria "Authenticated users can create quotes/orders" `WITH CHECK (auth.role()='authenticated')`, "Sellers can update companies" `USING (auth.uid() IS NOT NULL)`, "Authenticated users can manage contacts" FOR ALL e troca `org_members_create_quotes` por versão sem `is_coord_or_above`. Hoje nenhuma dessas existe. O gate Q05 lê arquivos, não o banco.
- `integration_credentials.secret_value` (17 segredos) em texto puro, legível via API por `is_admin_or_above` = dev/supervisor/admin/manager, sem aal2.
- 16 lints ALTA (views sem `security_invoker`); `v_compras_precos_variante` expõe `unit_cost` a qualquer vendedor. 9 funções SECURITY DEFINER executáveis por anon; 0 sem `search_path`.
- Não há pgTAP; 36 testes de RLS (e2e/live). Auditoria de mudança de papel inexistente (`user_roles` sem trigger de audit).

#### Gaps para 10/10

- Nenhuma policy dependendo de coluna que o próprio usuário edita.
- Gate de RLS comparando com o banco vivo.
- Testes por papel (pgTAP).
- Segredos fora de tabela legível pela API.

#### Ações corretivas

- **Neutralizar a migration 20261128160000** — Impacto A · Esforço B — PR de revert (fica aberta para o dono); aceite: policies de quotes/orders/companies vivas inalteradas.
- **Corrigir as 12 policies + travar `profiles`** — Impacto A · Esforço B — migration com `profiles p WHERE p.user_id = auth.uid()` e trigger BEFORE UPDATE bloqueando `role/is_active/organization_id/email`; `webhook_dispatcher_log` passa a usar `is_admin_or_above()`; aceite: vendedor recebe 42501 em INSERT de `material_types`.
- **Cofre para segredos** — Impacto A · Esforço M — mover `integration_credentials.secret_value` para Vault ou `REVOKE SELECT (secret_value)` + leitura só por edge com aal2; depois rotacionar.
- **Gate Q05 contra o banco vivo** — Impacto M · Esforço M — comparar com `pg_policies`/snapshot e reprovar se a regra efetiva afrouxar.

### 4. Banco de dados

— **6/10** (peso ×2)

Estrutura base boa (0 tabelas sem PK, dinheiro em numeric, 100% timestamptz, CHECKs nas tabelas críticas). Pesam contra: ledger de migrations divergente, tarefas agendadas que escondem falha, cascata de triggers e muito objeto morto.

#### Evidências

- 0 tabelas sem PK; 1 FK sem índice (`quote_comments`); 0 colunas de dinheiro em float (135 numeric); 0 `timestamp without time zone`.
- `fn_cron_safe_run` captura `WHEN OTHERS` e retorna texto "ERRO" — o pg_cron grava `succeeded`. Usado por **60** jobs ativos (confirmado ao vivo).
- Ledger × repo: 112 versões só no repo, 10 só no ledger, 5 versões duplicadas; só ~5–7% das migrations têm rollback.
- 152 de 423 tabelas vazias, 10 tabelas de backup em `public`, 391 índices nunca usados (~107 MB), 63 funções de trigger órfãs.
- `products` tem 43 triggers escrevendo em 15 tabelas; 10 ciclos de trigger entre tabelas.
- `types.ts` defasado: faltam 4 tabelas, 4 colunas e 29 funções; o check de drift compara só com o commit anterior.
- Seeds dentro de migrations (rodam em produção); sem `seed.sql`. PITR/backup: não verificável (Management API desligada no snapshot).

#### Gaps para 10/10

- Ledger idêntico ao repo.
- Cron que falha quando dá erro.
- Backup testado e PITR confirmado.
- Limpeza de objetos mortos.
- Tipos gerados e checados contra o banco vivo.

#### Ações corretivas

- **Cron reportar falha** — Impacto A · Esforço B — `fn_cron_safe_run` grava em log e faz `RAISE`; aceite: erro forçado aparece como `failed` em `cron.job_run_details`.
- **Reconciliar ledger** — Impacto A · Esforço M — classificar as 112 + 10 + 5, reparo por versão via workflow; aceite: diff = 0 com exceções documentadas.
- **Tipos ao vivo no CI** — Impacto M · Esforço B — `supabase gen types` + `check-types-inventory-drift --live`.
- **Limpeza** — Impacto B · Esforço M — 38 índices redundantes primeiro; as 10 tabelas de backup apagam dados (decisão do dono).

### 5. CI/CD

— **4/10** (peso ×1)

Os gates são bem desenhados (Gate Final agrega SSOT, auditoria de dependências, lint+TS, testes, integridade do banco, E2E smoke, gitleaks, RLS, build, drift), mas não seguram nada: o admin faz bypass, main fica verde ~55% das vezes e a Vercel publica sem esperar.

#### Evidências (confirmadas por verificador independente)

- Ruleset 16764622: exige só "Gate Final - Deploy Ready", 0 aprovações, `bypass_actors` = papel admin; CODEOWNERS = a própria conta que abre os PRs → revisão de code owner só passa com bypass. 60/60 PRs recentes mergeados por `adm01-debug`.
- \#4221, \#4214, \#4188 mergeados com Gate Final FAILURE e publicados em Production (d44060d9, b2cede3d, ff88d65a); 6 PRs de bot entraram sem gate algum.
- Vercel marca Production success ~30 s após o merge; Deploy Gates do mesmo SHA terminou 9–38 min depois, vermelho, sem rollback.
- Deploy Gates em main, últimas 100 execuções: 55 success, 26 failure, 18 cancelled; mediana 21 min, p90 70 min. Causa típica: E40 schema drift (migration mergeada antes de aplicada).
- Gate 2 roda 69 de ~1.989 arquivos de teste; a suíte completa estava no `ci.yml`, desativado.
- 57 de 89 workflows desativados à mão em 14/11 (inclui `ci.yml`, `security.yml`, `prod-health.yml`, `deployment-failure-alert.yml`). CodeQL: 53 alertas abertos (25 high, 3 em `src/`).

#### Gaps para 10/10

- Gate impossível de contornar.
- Produção condicionada ao gate verde.
- Preview por PR.
- Suíte completa rodando.
- Workflows mortos removidos.

#### Ações corretivas

- **Tirar o bypass e dar conta de máquina aos agentes** — Impacto A · Esforço B/M — ruleset 16764622 + GitHub App; aceite: PR com Gate Final FAILURE não mergeia.
- **Deploy só com gate verde** — Impacto A · Esforço M — Vercel Deployment Checks ou `ignoreCommand`/promoção via `deploy-vercel.yml`; aceite: nenhum Production para SHA sem gate success.
- **Aplicar migration antes do merge** (ou E40 informativo no push) — Impacto A · Esforço M; aceite: main ≥95% verde por 7 dias.
- **Suíte vitest completa em shards (PR ou nightly)** e **remover os 57 workflows desativados** — Impacto M · Esforço B/M.

### 6. Data integrity

— **5/10** (peso ×3)

Salvar orçamento é exemplar (RPC transacional com controle de versão). Mas a trilha de preço e a de papéis estão mortas, a conversão em pedido quebra e há envio ao CRM com valores vindos do navegador.

#### Evidências

- `create_quote_transactional`/`update_quote_transactional` com `_expected_version` e erro 40001 (`quoteService.ts:229-341`); kit idem.
- Confirmado ao vivo: `fn_log_price_change` = `BEGIN RETURN NEW; END`; última linha de `price_history` em 09/02/2026; 104 produtos com preço alterado nos últimos 7 dias.
- Confirmado ao vivo: trigger de `order_items` calcula `qtd×preço + personalização − desconto` (personalização total do item), CHECK exige `qtd×(preço − desconto + personalização)` (por unidade) → todo item com qtd\>1 e personalização ou desconto falha com 23514; 3 itens de orçamento atuais já cairiam nisso; `convert_quote_to_order` executável por authenticated.
- `user_roles` sem trigger de auditoria (funções existem, não estão ligadas); 0 registros de papel em `admin_audit_log`.
- Webhooks: `product-webhook` (HMAC + nonce + upsert) e `asia-ingestion` idempotentes; `receive-crm-callback` perde o efeito quando a RPC falha e o CRM reenvia (vira `duplicate_ignored`).
- Máquina de estados de orçamento só para approved/converted; draft/pending/sent/viewed sem regra. Orçamento é apagado de verdade (cascata em itens, histórico, versões, comentários).
- `quotes.client_cnpj` sem CHECK (2 de 5 com máscara).

#### Gaps para 10/10

- Auditoria completa (preço, papéis, itens).
- Conversão em pedido funcionando.
- Máquina de estados no banco.
- Callbacks reaplicáveis.
- Soft delete de orçamento.

#### Ações corretivas

- **Religar trilha de preço e de papéis** — Impacto A · Esforço B — triggers `AFTER UPDATE OF cost_price, sale_price…` e `AFTER INSERT OR UPDATE OR DELETE ON user_roles` com `fn_audit_row_change`.
- **Alinhar subtotal de `order_items`** — Impacto A · Esforço B — CHECK igual ao trigger (`NOT VALID` + `VALIDATE`); aceite: conversão de orçamento com personalização funciona em teste.
- **Callback reaplicável** — Impacto A · Esforço M — `receive-crm-callback` reaplica evento com `result='error'` em vez de ignorar.
- **Máquina de estados de quotes + soft delete** — Impacto M · Esforço M.

### 7. Documentação

— **5/10** (peso ×1)

Cobertura boa (README de 841 linhas, 11 ADRs, onboarding, runbooks, ER e regras de negócio gerados automaticamente), mas a dispersão é enorme e há contradições que confundem agentes.

#### Evidências

- 1.527 arquivos .md: 707 em `analise-*`, 549 em `docs/`, 61 em `qa/`, 61 em `recovery/`, 16 na raiz; 395 (26%) sem alteração desde 01/10.
- Contradições: `ENVIRONMENTS_PARITY.md` fala em Node 20 e staging via preview (`.nvmrc` = 22, preview desligado); `DISASTER_RECOVERY.md:20` "PITR: status desconhecido".
- OpenAPI cobre 10 de 112 edges (`docs/openapi/edges-publicas.yaml`).
- Branch `contexto` regenera banco/código/regras de hora em hora — ponto forte.

#### Gaps para 10/10

- Raiz e docs enxutos; histórico arquivado.
- Sem contradições.
- API documentada para quem integra.

#### Ações corretivas

- **Arquivar relatórios históricos** (`analise-*`, `qa/`, `audit/`, `medallion/`, relatórios da raiz) numa branch `archive` — Impacto A · Esforço B; aceite: raiz com ≤6 .md e grafo menor.
- **Corrigir `ENVIRONMENTS_PARITY.md` e `DISASTER_RECOVERY.md`** com o estado real — Impacto B · Esforço B.
- **OpenAPI das edges chamadas por terceiros** (callbacks do CRM, webhooks) — Impacto M · Esforço M.

### 8. Infraestrutura / DevOps

— **4/10** (peso ×1)

Front e Supabase são declarativos e o uptime roda a cada 30 min, mas não há staging, nem backup de dados fora do Supabase, nem IaC do worker.

#### Evidências

- `supabase/config.toml` (43 blocos de função, 36 com `verify_jwt=false`) e `vercel.json`; sem Terraform, sem `wrangler.toml` para o og-meta-bot.
- Só produção: sem branches Supabase, sem preview para agentes.
- Backups: só dump de schema (`schema-snapshot-export.yml`, `contexto.yml`); nenhum dump de dados. PITR desconhecido. Issue do DR drill Q4 (#2584) aberta desde 26/10.
- `uptime-monitor.yml`: 381/381 success em 7 dias (roda no próprio GitHub). `api/health.ts`, `api/ready.ts`, edge `health-check`.
- Snapshot `contexto` sem acesso à Management API → não enxerga config de projeto nem edges.

#### Gaps para 10/10

- Staging isolado.
- Backup de dados off-site com restore testado.
- IaC de tudo que roda.

#### Ações corretivas

- **Confirmar plano/PITR e registrar RPO/RTO** — Impacto A · Esforço B — via Management API; aceite: campo preenchido com evidência.
- **pg_dump diário criptografado para R2/S3 (30 dias) + restore trimestral** — Impacto A · Esforço M — workflow novo (PR para o dono).
- **Staging** (Supabase Branching ou projeto próprio) — Impacto M · Esforço M/A — custo: decisão do dono.
- **`SUPABASE_ACCESS_TOKEN` no `contexto.yml`** e `wrangler.toml` do worker — Impacto M · Esforço B.

### 9. Logging / Monitoring

— **5/10** (peso ×1)

Front bem servido (logger estruturado com redação de token, request-id gerado no cliente); nas edges a adoção é parcial e os alertas só viram issue no GitHub.

#### Evidências

- `src/lib/logger.ts` com redação de token/senha/JWT; 754 usos; 4 `console.log` em produção.
- Edges: `_shared/structured-logger.ts` em 37 de 112, `request-id.ts` em 48; 111 `console.log` e 383 `console.*`. `log-safety.ts` mascara JWT, não mascara e-mail/CPF/telefone nem o token na URL do Bitrix.
- Alertas só por issue (`.github/actions/ci-issue`); issues de alerta paradas desde setembro (#1862, \#1867). Nenhum push/WhatsApp/e-mail.
- n8n: 0 de 301 workflows com tratamento de erro; retenção de ~2 execuções / 48 h.
- Retenção de log da Vercel: não verificado (sem log drain; MCP da Vercel sem acesso ao projeto).

#### Gaps para 10/10

- Alerta que chega ao dono.
- Logger estruturado em 100% das edges.
- PII mascarada.
- Retenção definida.

#### Ações corretivas

- **Alerta no celular** (WhatsApp via Evolution ou e-mail via Resend) a partir do `ci-issue`, uptime e Error Workflow do n8n — Impacto A · Esforço B; aceite: falha simulada chega em \<5 min.
- **Migrar 75 edges para structured-logger + request-id** e barrar `console.log` em `supabase/functions` — Impacto M · Esforço M.
- **Mascarar PII e URLs com token** em `log-safety.ts`/`logger.ts` com teste — Impacto M · Esforço B.

### 10. Observabilidade

— **3/10** (peso ×1)

O código para coletar existe; a coleta não está provada. O coletor próprio de erros do front parou de registrar em 21/11.

#### Evidências

- Sentry no front (`src/lib/sentry.ts`, lazy, `tracesSampleRate` 0.1, scrub) só inicializa com `VITE_SENTRY_DSN`; nenhum workflow ou doc define a variável; se está na Vercel: não verificado.
- Coletor próprio (handlers globais → `frontend_telemetry`) guardou 45.815 erros; caiu de ~1,7 mil/dia (12–13/11) para **zero desde 21/11**, enquanto eventos de performance continuam — possível quebra silenciosa.
- Sem `web-vitals`, sem OpenTelemetry/traces. 4 SLOs escritos em `docs/OBSERVABILITY_SLOS.md` com alertas "a configurar".
- Feature flags estáticas (`src/lib/feature-flags.ts`) + `system_kill_switches` no banco — ponto positivo.

#### Gaps para 10/10

- Error tracking ativo e provado.
- Métricas RED e Web Vitals.
- Alertas de SLO com runbook.

#### Ações corretivas

- **Investigar o zero de erros desde 21/11 e ligar o error tracking** (DSN no projeto Vercel e nas edges) — Impacto A · Esforço B; aceite: evento de teste aparece no painel e em `frontend_telemetry`.
- **Web Vitals (LCP/INP/CLS)** gravando na telemetria — Impacto M · Esforço B.
- **4 alertas de SLO ligados a runbook** — Impacto A · Esforço M.

### 11. Lógica de negócio

— **4/10** (peso ×1)

A alçada de desconto no banco é sofisticada (hash de snapshot, versão otimista), mas pode ser burlada pelo preço da linha. O total não é derivado no servidor e o mesmo cálculo existe em pelo menos 8 lugares.

#### Evidências

- **Confirmado ao vivo:** `create_quote_transactional` grava `coalesce((_item->>'unit_price')::numeric,0)` vindo do cliente (usa `product_variants` só para validar a seleção); a guarda `prevent_non_admin_quote_item_price_change` dispara só em UPDATE. O front aceita preço até pela URL (`useQuoteBuilderState.helpers.ts:473`, `product_price`). Vendedor cria item abaixo do catálogo e nenhuma aprovação é pedida.
- **Confirmado ao vivo:** 2 de 8 orçamentos com `total ≠ subtotal − desconto + frete`; `fn_quotes_calc_real_values` só recalcula `real_*`.
- PDF com markup: linhas somam R\$ 10.312,50 e o subtotal mostra R\$ 10.317,48 (simulação de 3 linhas a 7%); teste `markup-divergence.test.ts:33` marcado `it.fails`. 5 de 8 orçamentos têm markup.
- Transições de status só no front: o banco aceita 54 de 69 pares proibidos (ex.: `draft→approved`, `rejected→approved`) segundo `tests/sql/quote-status-transitions`, que não roda no CI.
- Dinheiro em `number`: 8 definições locais de `round2`, 109 `toFixed(2)`, nenhuma lib decimal; banco em `numeric(10,2)`.
- Alçada documentada (15%/30%/PO) ≠ implementada (limite por vendedor, padrão 5%); supervisor+ pula a validação. Validade padrão 7 dias num ponto e 30 no outro. CHECK `valid_until >= CURRENT_DATE` em UTC bloqueia validade "hoje" depois das 21h de Brasília.
- `recalc_order_total` multiplica personalização (já total da linha) pela quantidade — latente, nenhum pedido veio de orçamento ainda.

#### Gaps para 10/10

- Preço e total com uma fonte de verdade no servidor.
- Máquina de estados no banco.
- Markup aplicado igual na linha e no agregado.
- Regra documentada = regra implementada.

#### Ações corretivas

- **Preço do item conferido com o catálogo no servidor** — Impacto A · Esforço M — `create_quote_transactional`, `update_quote_with_discount_approval_transactional` e trigger BEFORE INSERT em `quote_items`; aceite: INSERT abaixo do catálogo por não-admin recebe 42501 ou entra na alçada.
- **Total derivado no servidor** — Impacto A · Esforço B — `fn_quotes_calc_real_values`; aceite: `UPDATE quotes SET total=1` é ignorado; os 2 incoerentes corrigidos.
- **Tabela de transições no banco** + teste SQL no CI — Impacto A · Esforço M; aceite: 0 de 69 pares proibidos aceitos.
- **Markup único linha × agregado** (`quoteMarkup.ts`, `quoteHelpers.ts`, trigger) — Impacto A · Esforço M; aceite: `markup-divergence.test.ts` passa como `it`.

### 12. Manutenibilidade

— **5/10** (peso ×1)

Há ratchet de tamanho de arquivo funcionando, mas muito arquivo grande, código morto e duplicado mensurável, e dependências com versão major atrasada.

#### Evidências

- Produção: 449 arquivos \>300 linhas, 138 \>500, 9 \>1.000 (ex.: `kit-builder/PersonalizationConfig.tsx` 1.402, `tools/VisualSearchPage.tsx` 1.273, `quotes/useQuoteBuilderState.ts` 1.101). Baseline congela em 138, não reduz.
- 106 arquivos de produção sem nenhum import (ex.: `components/admin/ProductPersonalizationManager.tsx` 789 linhas; `src/hooks/useReplenishments.ts` 343).
- `formatCurrency` definido 31 vezes, `formatPrice` 14; `AppRole` copiado em 3 lugares; 450 `queryKey` inline, 281 `staleTime` literais.
- Mock em produção: `src/lib/bi/mockData.ts` como fallback em 5 hooks de BI (com selo "Dados simulados").
- `npm outdated`: 34 desatualizadas, 9 com major atrasado (TypeScript 7, ESLint 10, Tailwind 4, Recharts 3…). 315 scripts no `package.json`.

#### Gaps para 10/10

- Ratchet descendente.
- Gate de código morto.
- Formatadores, papéis e query keys centralizados.
- Nenhum mock em produção.

#### Ações corretivas

- **Remover arquivos mortos confirmados** e adotar knip com baseline (dependência nova) — Impacto A · Esforço M.
- **SSOT de formatação e query keys** (`src/lib/format.ts`, `src/hooks/*/keys.ts`) — Impacto M · Esforço M.
- **Ratchet descendente de tamanho** (meta 120 até 31/01/2027, quebrar os 9 \>1.000) — Impacto M · Esforço B.

### 13. Operacionalidade

— **4/10** (peso ×1)

Resiliência bem pensada (circuit breaker em 18 edges, kill-switch de CRM no banco), mas o deploy das edges não é reproduzível e o rollback nunca foi medido.

#### Evidências

- 62 de 111 edges em produção diferentes do repo; último drift-check verde em 04/10; repo à frente da produção (correções mergeadas e nunca publicadas, ex.: ACH-022 do dispatcher-auth em `_shared`).
- Rollback: Vercel Instant Rollback documentado (`docs/runbooks/HOTFIX_PATH.md:10`), RTO 15 min nunca cronometrado; ~32 deploys de produção por dia com main 55% verde → "último deploy bom" ambíguo.
- Circuit breaker em `_shared/circuit-breaker.ts` + `fetchWithBreaker`; flag `crm_bridge_enabled`; ADR 0005.
- 11 runbooks em duas pastas (`runbooks`/`RUNBOOKS`), sem ligação com alertas.

#### Gaps para 10/10

- Edges publicadas só pelo workflow, sem drift.
- Rollback testado.
- Marca de "deploy bom".

#### Ações corretivas

- **Zerar o drift das 62 edges** via `deploy-edge-functions.yml` e falhar o pós-deploy se houver drift — Impacto A · Esforço M; aceite: drift-check verde 7 dias.
- **Tag/alias "deploy bom" só com Gate Final verde** — Impacto M · Esforço B.
- **Exercício de rollback cronometrado** e cabeçalho de rollback obrigatório em migration nova — Impacto M · Esforço B.

### 14. Performance

— **5/10** (peso ×1)

Banco e rotas bem tratados (lazy, cache, paginação). O peso está no JavaScript inicial, 4,6× acima da meta, e os vitais reais não são medidos.

#### Evidências

- `vite build` local: JS inicial **1.147 KB gzip** (4.008 KB bruto) em 17 chunks pré-carregados em toda página, inclusive `/auth`: `products-filters-panel` 312K, `products-catalog` 231K, `sentry-vendor` 178K, `charts-vendor` 107K. 14 avisos `INEFFECTIVE_DYNAMIC_IMPORT`.
- `bundle-size-baseline.json` mede bytes brutos, sem meta gzip; Lighthouse exige perf ≥0,75 só em `/auth`.
- 124 de 146 rotas lazy; React Query com staleTime padrão 5 min, `refetchOnWindowFocus` desligado; 70 `.range(` e 145 `.limit(`.
- N+1: `useKitFitsValidation.ts:40` (RPC por item em sequência), `RolePermissionsPage.tsx:156,184`.
- Imagens: 158 de 222 `<img>` com `loading="lazy"`; blurhash e Cloudflare Images em uso.
- Consultas mais caras (snapshot): `login_attempts` com OFFSET 13,7 s em média; `product_images` 1,44 s; `variant_supplier_sources` 982 ms.

#### Gaps para 10/10

- JS inicial ≤250 KB gzip com gate.
- LCP/INP reais monitorados.
- Origem das consultas lentas resolvida.

#### Ações corretivas

- **Tirar catálogo, filtros, gráficos e Sentry do pré-carregamento** — Impacto A · Esforço M — `vite.config.ts` (manualChunks), `main.tsx`, `lib/sentry.ts`; aceite: ≤400 KB gzip na 1ª etapa, ≤250 KB depois.
- **Gate gzip do JS inicial** em `check-bundle-size.mjs` — Impacto M · Esforço B.
- **Rastrear as 5 consultas lentas** e aplicar índice/limite — Impacto M · Esforço B.

### 15. Qualidade de código

— **6/10** (peso ×1)

Higiene forte (lint 0/0, husky + commitlint, TODO baseline 6), mas o lint é raso nas regras que pegam bug real, o Prettier não é cobrado e erro engolido é comum.

#### Evidências

- `npm run lint` rodado: 0 erros, 0 warnings (3m16s).
- Regras type-aware retiradas por volume: `no-floating-promises` (588 violações), `no-unsafe-return` (106), `switch-exhaustiveness-check` (34), `no-misused-promises` (`eslint.config.js:1114,1168`). Config com 1.659 linhas, 252 chaves duplicadas, 8 regras no-op.
- 282 `catch` com corpo só de comentário (`/* noop */`, `/* ignore */`…) + 57 `.catch` que engolem erro.
- `prettier --check`: 507 arquivos fora do padrão; nenhum workflow roda `format:check`.
- 172 `eslint-disable` em produção (104 de `exhaustive-deps`).

#### Gaps para 10/10

- Regras de promessa ativas com ratchet.
- Prettier no CI.
- Config enxuta.
- Catch com log ou justificativa.

#### Ações corretivas

- **Ativar `no-floating-promises` e `switch-exhaustiveness-check` por ratchet** — Impacto A · Esforço M.
- **Gate de "catch genérico"** com baseline 127 — Impacto A · Esforço M.
- **`format:check` só nos arquivos alterados + commit de formatação em massa** — Impacto M · Esforço B (workflow: PR para o dono).

### 16. Segurança

— **4/10** (peso ×3)

Cabeçalhos, dependências e webhooks principais em bom nível — mas a chave mestra do banco está exposta fora do sistema e o repositório público carrega segredos no histórico. Isso limita a nota independentemente do resto.

#### Evidências

- **Confirmado:** JWT `service_role` de `doufsxqlfjyuvxuezpln` (emitida 02/01/2026, expira 2036) em texto puro em 3 workflows n8n ativos + 1 inativo; exportada semanalmente ao Google Drive pelo workflow de backup (última execução 28/11, success). Chaves legacy seguem habilitadas.
- **Confirmado:** repo público; gitleaks de histórico com 7 achados, falhando há 13 dias; issue \#2261 sem responsável há 40 dias.
- `vercel.json`: HSTS preload, `X-Frame-Options: DENY`, nosniff, Referrer/Permissions-Policy, CSP sem `unsafe-inline/eval` em script — mas libera `https://cdn.gpteng.co` (script de terceiro) e `*.supabase.co`.
- CORS com allowlist, porém `buildPublicCorsHeaders` devolve `*` escrito como `String.fromCharCode(42)` (`_shared/cors.ts:20,241`) em ~26 edges.
- Storage: 6 buckets aceitam SVG por upload direto; `personalization-images` aceita INSERT em qualquer caminho; anon lista `art-files/quotes/`.
- Webhooks: `product-webhook` e `webhook-inbound` com HMAC + timing-safe; `receive-crm-callback` só com API key estática. 89 webhooks n8n ativos sem autenticação.
- `npm audit`: 0 vulnerabilidades; Dependabot 0 alertas; edges de teste publicadas em produção (`test-cart-rls`, `test-inventory-orchestrator`, `test-contract-orchestrator`).
- LGPD: `anonymize-user` existe; sem registro de consentimento, mas anon grava telemetria/analytics.

#### Gaps para 10/10

- Nenhum segredo fora de cofre; rotação periódica.
- Histórico limpo ou repo privado.
- Upload só pela edge.
- Consentimento LGPD.
- CSP sem terceiros desnecessários.

#### Ações corretivas

- **Rotacionar a service_role e tirar as chaves do n8n** — Impacto A · Esforço M — credencial do n8n com chave `sb_secret_` própria, apagar exports do Drive, desabilitar chaves legacy; aceite: busca por "eyJ" com ref do projeto no export = 0; chave antiga revogada.
- **Repo privado + triagem dos 7 segredos do histórico** — Impacto A · Esforço B — rotacionar os que ainda valem, fechar \#2261; GitHub Pages ativo precisa de decisão.
- **Storage** (tirar SVG dos buckets privados, prefixo `auth.uid()`, signed URL em `art-files`) — Impacto M · Esforço B.
- **CSP sem `cdn.gpteng.co` em produção, despublicar edges `test-*`, CORS literal** — Impacto M · Esforço B.

### 17. Testes

— **6/10** (peso ×2)

Volume grande e cálculos centrais bem cobertos, mas a suíte completa não cabe no CI, o gate roda uma fração dela e os testes SQL que acusam defeitos ficam de fora.

#### Evidências

- 882 arquivos de teste em `src`, 578 specs E2E, 90 de edge, 39 de RLS/segurança; sem pgTAP; carga por scripts próprios (sem k6).
- Suíte completa (`vitest run`) não terminou em 600 s (~20,4 mil testes passando até o corte). Gate 2 do CI roda 69 arquivos.
- Subconjunto `src/lib`, `utils`, `logic`, `hooks/quotes`, `services`: 6.951 passaram, 0 falhas, 150 s. Cobertura: `calculations.ts` 100%, `quoteHelpers.ts` 93,9%, `masks.ts` 100%.
- Thresholds de cobertura 60/60/50/60 (`vitest.config.ts:201`). Desligados: 19 `it.skip`, 16 `describe.skip`, 24 `it.todo`; E2E com 16 `test.skip` incondicionais e 12 `test.fixme`.
- `tests/sql/quote-status-transitions` e `quote-discount-invariant` fora do CI; nenhum teste de `convert_quote_to_order`/`recalc_order_total`; 973 erros de tipo nos arquivos de teste.

#### Gaps para 10/10

- Suíte completa em \<10 min (shards).
- Paridade front × banco testada.
- Testes SQL no CI.
- Testes por papel (pgTAP).

#### Ações corretivas

- **`tests/sql/*` no workflow com Postgres descartável** — Impacto A · Esforço B (workflow: PR para o dono).
- **Teste de paridade front × banco** (mesmo fixture em `calculateQuoteTotals` e nos triggers) — Impacto A · Esforço M.
- **Shardear o vitest** e rodar a suíte inteira em PR ou nightly — Impacto M · Esforço B.

### 18. Tipagem / Type safety

— **6/10** (peso ×2)

Produção compila limpa em `strict` e quase sem `any`, mas há asserções em massa, cliente de banco sem tipo, nenhuma validação de resposta em runtime e testes fora do gate de tipos.

#### Evidências

- `npm run qa:typecheck` rodado: 0 erros (1m26s). Com testes incluídos: **973 erros** vs baseline 855 (+118); o script `check-tsc-tests-baseline.mjs` não roda em nenhum workflow.
- `tsconfig.app.json`: `strict` (l.26), `noImplicitAny` (l.17); `noUncheckedIndexedAccess` ausente (872 erros registrados em baseline advisory).
- 200 chamadas `untypedFrom`/`untypedRpc` via `SupabaseClient<any,any,any>` (`src/lib/supabase-untyped.ts:35`); respostas de edge com `as T` sem validação (`safeInvokeCall.ts:219,308`).
- `as unknown as`: 235; `as <Tipo>`: ~1.753 (baseline); `@ts-ignore`: 0.
- Só 21 arquivos de produção usam Zod; `quote_status` e `Profile.role` como `string`, apesar do enum `app_role` no banco.

#### Gaps para 10/10

- Testes tipados com gate.
- Zero `untypedFrom`.
- Validação em runtime nas bordas.
- Status e papéis derivados do enum do banco.

#### Ações corretivas

- **Ligar `check-tsc-tests-baseline` no Gate 1 e voltar a 855** — Impacto A · Esforço B.
- **Regenerar `types.ts` e zerar `untypedFrom` por ratchet** — Impacto A · Esforço M.
- **Schema opcional em `invokeEdgeSafe<T>(name, {schema})`** começando por quotes, cart, crm — Impacto A · Esforço M.
- **`AppRole` e status a partir de `Database['public']['Enums']`** — Impacto M · Esforço B.

### 19. Validação

— **6/10** (peso ×2)

Banco com bons CHECKs de dinheiro e status, edges validando entrada, XSS controlado. Faltam validação do preço no servidor, transições de status, limites de tamanho no banco e CNPJ alfanumérico.

#### Evidências

- CHECKs em `quotes` (status, desconto 0–100, markup 0–50, valores ≥0) e `quote_items` (qtd\>0, preço ≥0); nenhum CHECK de tamanho em textos de `quotes`/`quote_items` (`notes` ≤2000 só no front).
- Edges: 60 de 112 usam Zod; nenhuma lê `req.json()` sem validador (heurística). Mas `sync-quote-bitrix` aceita `z.record(z.any())`.
- Front: Zod em 21 arquivos; `zodResolver` só em 4 formulários; o builder de orçamento valida à mão (`quoteSchema.ts:73`).
- CPF/CNPJ/CEP/telefone em `utils/masks.ts` com 100% de cobertura, duplicado em `pixMask.ts`; CNPJ alfanumérico (Receita, a partir de jul/2026) é rejeitado (`masks.ts:38`).
- DOMPurify em `lib/security/validation.ts`; um único `dangerouslySetInnerHTML` (CSS de gráfico).
- Mensagens em PT-BR acionáveis; triggers escrevem sem acento ("Orcamento… imutavel").

#### Gaps para 10/10

- Tudo que o front valida também validado no banco.
- Módulo único de documentos BR.
- Formulários padronizados com schema.

#### Ações corretivas

- **CNPJ alfanumérico** (`masks.ts`, `cnpj-schema.ts`, `pixMask.ts`) — Impacto M · Esforço B; aceite: CNPJ alfanumérico válido passa e tem teste.
- **CHECKs de tamanho e formato em `quotes`** (notes ≤2000, e-mail, CNPJ só dígitos/alfanumérico) — Impacto M · Esforço B (migration).
- **Builder de orçamento com `zodResolver`** reaproveitando o schema da RPC — Impacto M · Esforço M.

### 20. Operações (processos do time)

— **4/10** (peso ×1)

As regras estão escritas (AGENTS.md, CONTRIBUTING, template de PR, incident response), mas não há humano no ciclo de revisão e o backlog está sujo.

#### Evidências

- 1.032 PRs mergeados em 30 dias (~34/dia), 80% de agentes, 0 aprovados; CODEOWNERS = a mesma conta que abre os PRs.
- 8 PRs abertas hoje (7 de agentes + release-please); \#4223 em conflito.
- 22 issues abertas; 10 são "\[CI\] … falhou no cron" de workflows já desativados; \#2261 (segredos) sem dono há 40 dias.
- Pastas duplicadas: `docs/incidents`/`docs/INCIDENTS`, `runbooks`/`RUNBOOKS`; 2 postmortems.
- Dependabot semanal ativo (8 runs de atualização falharam em 7 dias); release-please ativo (v1.25 pendente).

#### Gaps para 10/10

- Revisão humana nos caminhos de governança.
- Backlog triado com dono e prazo.
- Rotina de segurança cumprida.

#### Ações corretivas

- **Conta de máquina para agentes + 1 aprovação humana só em governança** (`.github/**`, `supabase/migrations/**`) — Impacto A · Esforço M.
- **Fechar issues órfãs e triagem semanal de CodeQL/gitleaks** — Impacto M · Esforço B.
- **Unificar pastas de incidentes e runbooks** — Impacto B · Esforço B.

## 3. Scorecard consolidado

| Dimensão                    | Peso | Nota   | Gap principal para 10/10                                                            |
|-----------------------------|------|--------|-------------------------------------------------------------------------------------|
| 1\. Arquitetura             | ×2   | 6/10   | Tela fala direto com o banco (420 chamadas); 11 ciclos de import                    |
| 2\. Autenticação            | ×3   | 4/10   | MFA não exigida no servidor (1 de 6 admins com MFA); lockout só no navegador        |
| 3\. Autorização             | ×3   | 4/10   | 12 policies auto-referentes; papel editável pelo usuário; migration pendente frouxa |
| 4\. Banco de dados          | ×2   | 6/10   | 60 jobs mascaram falha; ledger de migrations divergente                             |
| 5\. CI/CD                   | ×1   | 4/10   | Bypass de admin no gate; produção publicada antes do gate                           |
| 6\. Data integrity          | ×3   | 5/10   | Trilha de preço morta desde 09/02; pedido com personalização falha                  |
| 7\. Documentação            | ×1   | 5/10   | 1.527 .md dispersos e com contradições                                              |
| 8\. Infraestrutura / DevOps | ×1   | 4/10   | Sem staging; sem backup de dados; PITR desconhecido                                 |
| 9\. Logging / Monitoring    | ×1   | 5/10   | Alertas viram issue e não chegam a ninguém                                          |
| 10\. Observabilidade        | ×1   | 3/10   | Error tracking não provado; coletor de erros zerado desde 21/11                     |
| 11\. Lógica de negócio      | ×1   | 4/10   | Preço e total vêm do navegador; alçada de desconto burlável                         |
| 12\. Manutenibilidade       | ×1   | 5/10   | 106 arquivos mortos; 31 cópias de `formatCurrency`                                  |
| 13\. Operacionalidade       | ×1   | 4/10   | 62 edges em drift desde out.; rollback nunca testado                                |
| 14\. Performance            | ×1   | 5/10   | JS inicial 1.147 KB gzip (4,6× a meta de 250 KB)                                    |
| 15\. Qualidade de código    | ×1   | 6/10   | Regras de promessa desligadas; 282 catch silenciosos                                |
| 16\. Segurança              | ×3   | 4/10   | service_role no n8n e no Drive; repo público com 7 segredos no histórico            |
| 17\. Testes                 | ×2   | 6/10   | Suíte não cabe no CI; testes SQL fora do CI                                         |
| 18\. Tipagem                | ×2   | 6/10   | 973 erros de tipo nos testes; 200 `untypedFrom`                                     |
| 19\. Validação              | ×2   | 6/10   | Preço sem validação no servidor; CNPJ alfanumérico rejeitado                        |
| 20\. Operações (processos)  | ×1   | 4/10   | Nenhum humano revisa; backlog de segurança sem dono                                 |
| **Nota geral ponderada**    | 33   | 4,8/10 | (4×3 dimensões críticas = 51) + (5×2 altas = 60) + (11×1 padrão = 49) = 160 ÷ 33    |

Integrações externas (fora da média): n8n 3/10 · pontes de dados 6/10 · Bitrix24 3/10, em desligamento.

## 4. Top 10 ações por retorno (impacto ÷ esforço)

| \#  | Ação                                                                                                                            | Dimensão          | Impacto | Esforço | Tipo               | Critério de aceite                                                                       |
|-----|---------------------------------------------------------------------------------------------------------------------------------|-------------------|---------|---------|--------------------|------------------------------------------------------------------------------------------|
| 1   | **Rotacionar a chave mestra do banco** e tirar todas as chaves dos workflows n8n (Credential Store); apagar os exports do Drive | Segurança         | Alto    | Médio   | Config             | 0 JWT com ref do projeto nos workflows; chave antiga revogada; 3 execuções verdes        |
| 2   | **Neutralizar a migration `20261128160000`** antes que alguém a aplique                                                         | Autorização       | Alto    | Baixo   | Migration          | PR de revert aberta; policies vivas de quotes/orders/companies inalteradas               |
| 3   | **Fechar furos de permissão**: 12 policies de catálogo, colunas sensíveis de `profiles`, `webhook_dispatcher_log`               | Autorização       | Alto    | Baixo   | Migration          | Vendedor recebe 42501 ao escrever no catálogo e ao mudar o próprio papel                 |
| 4   | **Repositório privado** + triagem e rotação dos 7 segredos do histórico                                                         | Segurança         | Alto    | Baixo   | Config             | `visibility: private`; \#2261 fechada com cada achado rotacionado ou descartado          |
| 5   | **Preço do item conferido com o catálogo e total calculado no servidor**                                                        | Lógica de negócio | Alto    | Médio   | Migration          | Item abaixo do catálogo entra na alçada; `UPDATE quotes SET total` ignorado              |
| 6   | **Religar auditoria de preço e de papéis, corrigir CHECK de `order_items` e fazer o cron falhar de verdade**                    | Data integrity    | Alto    | Baixo   | Migration          | UPDATE de preço gera log; conversão com personalização funciona; erro forçado = `failed` |
| 7   | **MFA obrigatória no servidor** para admin/dev + captcha e rate limit no GoTrue                                                 | Autenticação      | Alto    | Médio   | Migration + config | JWT aal1 de admin recebe 403 nas tabelas admin; 6/6 com MFA                              |
| 8   | **Travar o portão de deploy**: sem bypass de admin, produção só com Gate Final verde                                            | CI/CD             | Alto    | Médio   | Config/CI          | PR vermelho não mergeia; nenhum Production para SHA sem gate success                     |
| 9   | **Publicar as 62 edges em drift** pelo workflow oficial e barrar drift no pós-deploy                                            | Operacionalidade  | Alto    | Médio   | Deploy             | drift-check verde por 7 dias                                                             |
| 10  | **Alertas que chegam ao dono** + error tracking provado (investigar o zero desde 21/11; Error Workflow no n8n)                  | Observabilidade   | Alto    | Baixo   | Config             | Falha simulada chega no celular em \<5 min                                               |

## 5. Roadmap de correção

Caminho estimado: 4,8 → ~6 com os quick wins (só as dimensões ×3 já sobem 1–2 pontos cada) → ~8 ao fim do Sprint 2 → 9–10 em evolução contínua.

Quick wins · 1–3 dias

- Top 10 nº 1, 2, 3, 4, 6 e 10
- Tirar `cdn.gpteng.co` do CSP de produção e despublicar as edges `test-*`
- Storage: sem SVG nos buckets privados; `art-files` por signed URL
- Corrigir a credencial dos 2 fluxos de imagem do n8n que "passam" sem processar

Sprint 1 · 1–2 semanas

- Top 10 nº 5, 7, 8 e 9
- Backup diário de dados para R2/S3 + PITR confirmado + restore testado
- Segredos de `integration_credentials` no Vault
- Máquina de estados de orçamento no banco; callbacks do CRM reaplicáveis
- Desligar Bitrix24 conforme inventário; autenticar webhooks do n8n
- JS inicial ≤400 KB gzip

Sprint 2 · 2–4 semanas

- Gate de tipos dos testes (973→855→0) e `no-floating-promises` por ratchet
- `untypedFrom` → 0 e Zod nas respostas de edge
- Gate "sem Supabase em .tsx" e quebra dos ciclos de barrel
- Testes SQL no CI, vitest em shards, paridade front × banco
- Reconciliar ledger de migrations; tipos gerados ao vivo no CI
- Staging (decisão de custo); consentimento LGPD; arquivar documentação histórica

Backlog

- Majors atrasados (TypeScript 7, ESLint 10, Tailwind 4, Recharts 3)
- Quebrar os 9 arquivos \>1.000 linhas; remover os 106 órfãos
- Limpeza de 391 índices sem uso e tabelas de backup (apaga dados: com o dono)
- Unificar markup linha × agregado; JS inicial ≤250 KB

## 6. Nota final — 4,8/10

O Promo Gifts V4 tem engenharia acima da média para o porte: RLS em todas as 452 tabelas, salvamento de orçamento transacional com controle de versão, lint e typecheck zerados, circuit breaker, kill-switch e uma documentação do banco que se regenera de hora em hora. O que segura a nota é que as proteções existem no papel e não na prática. A chave mestra do banco circula em texto puro fora do sistema. O portão de qualidade é contornado por padrão. O MFA e o bloqueio de login vivem no navegador. Regras de preço e permissão confiam no que o cliente manda. E falhas ficam invisíveis: cron "verde" com erro, n8n sem alerta, coletor de erros zerado. A maturidade é de um sistema construído rápido por muitos agentes sem um humano no ciclo. A correção mais barata e de maior efeito é de processo e configuração, não de código: rotacionar segredos, fechar o bypass e fazer as falhas chegarem a alguém.

## Integrações externas (fora da média)

### n8n — automações que tocam este banco

3/10

A ingestão de fornecedores (bronze→gold por RPC, upsert idempotente) tem boa arquitetura, mas a operação é frágil e é a origem do vazamento mais grave da auditoria.

- 301 workflows (138 ativos); 24 citam este banco, 12 ativos.
- Chave `service_role` deste banco em texto puro em 3 workflows ativos; `service_role` de outro Supabase em 35 workflows (13 ativos); do CRM em 8 inativos. Tudo exportado ao Drive toda sexta.
- 0 Error Trigger / `errorWorkflow`; nós com `neverError`/`ignoreHttpStatusErrors` transformam falha em "success".
- "SPOT - IMAGENS → CLOUDFLARE" e "SÓ MARCAS - IMAGENS → CLOUDFLARE" usam a chave anon para RPCs que exigem service_role → terminam verdes em 0,2–1,2 s sem processar.
- "XBZ - GESTÃO DE PRODUTOS" falha em todas as execuções visíveis; `fn_enrich_kits_daily` roda 2× por dia (pg_cron job 104 e n8n).
- 89 nós webhook ativos sem autenticação; o de orçamento aceita qualquer POST e baixa URL arbitrária do payload (SSRF).

#### Ações

- Chaves → Credential Store + rotação (ver Top 10 nº 1). Error Workflow global com alerta. Corrigir a credencial dos 2 fluxos de imagem. Header Auth nos webhooks. Retenção de execuções ≥7 dias. Um só agendador para kits.

### Pontes de dados (CRM, MCP, ingestão, workers)

6/10

Boa engenharia: allowlist de tabelas/colunas e escopo por vendedor no `crm-db-bridge`, MFA para escrita, breaker, kill-switch, HMAC+nonce no `product-webhook`, chaves MCP com hash e escopo.

- `receive-crm-callback`: falha transitória da RPC vira dead-letter e o reenvio do CRM é ignorado como duplicado (confirmado).
- `crm-callback-reprocess:164` atualiza `quotes` direto, sem a validação de transição; em lote pode regredir status (confirmado).
- `mcp-server`: contexto da chave em variável global com awaits no meio → uma chave pode ler com o escopo de outra (confirmado; hoje 0 chaves emitidas).
- `crm-db-bridge`: mutações sem validar chaves de `data` contra `COLUMN_SETS`; delete por filtro `{id:{not_null:true}}` sem limite nem auditoria.
- `sync-external-db` autenticado pelo mesmo `CRON_SECRET` de ~10 crons e faz upsert de até 1.000 linhas em `products`; `quote-sync-promo-champions:16` com ref de projeto fixo no código.

## Saída do Bitrix24 — inventário de desligamento

Com a decisão de tirar o Bitrix24 do ecossistema, nada de hardening: estes são os pontos que precisam ser desligados ou removidos. A integração está pouco usada (8 orçamentos no banco) e parte dela já está quebrada (`bitrix-sync` aponta para tabelas `bitrix_clients`, `bitrix_deals`, `sync_logs` que não existem).

| Camada         | O que remover/desligar                                                                                                                                                                                                                                           |
|----------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Edge functions | `bitrix-sync`, `sync-quote-bitrix`, `quote-sync` (legado, acessa o CRM com service_role direto)                                                                                                                                                                  |
| Front          | `src/pages/quotes/quote-view/QuoteBitrixSync.ts`, `handleSyncBitrix` em `QuoteActionHandlers.ts` (duplicado), rótulo em `Breadcrumbs.tsx:56`, `useQuotes.ts:342` (exportado e sem uso)                                                                           |
| Banco          | Credencial `BITRIX24_WEBHOOK_URL` em `integration_credentials` (token em texto puro); colunas `products.bitrix_product_id`, `quote_items.bitrix_product_id`, `profiles.bitrix_id`, `bitrix_quote_id/bitrix_deal_id` (remoção apaga dados — decisão do dono)      |
| n8n            | 74 dos 138 workflows ativos têm tokens Bitrix na URL (13 tokens distintos), entre eles "GIFTS-STORE → Bitrix24 \| Orçamento + Gravação", "Sync Produtos Supabase → Bitrix24" e "Sync imagens b24" — os dois últimos também carregam a `service_role` deste banco |
| Testes         | `e2e/flows/p0/03-quote-blocked.spec.ts` (já em `test.skip`) e testes das edges acima                                                                                                                                                                             |

Falta definir o sistema substituto (CRM/financeiro/RH). Sem isso, o plano é "só desligar".

## Método e limites

- Leitura do código no commit `0709571e`; snapshot horário do banco (branch `contexto`, 28/11 21:18 UTC); consultas SELECT ao vivo no banco de produção; APIs somente leitura do GitHub e do n8n. Nada foi escrito em nenhum sistema.
- Executados de verdade: `npm ci`, `npm run lint` (0/0), `npm run qa:typecheck` (0), tsc com testes (973), `prettier --check`, `npm audit` (0), `npm outdated`.
- Achados críticos passaram por um segundo agente instruído a refutá-los e por consultas SQL diretas; dois foram ajustados (MFA no cliente existe; coletor de erros existe mas parou) e um foi rebaixado (DELETE de organização hoje é barrado pela FK de `profiles`).
- **Não verificado** (sem acesso nesta sessão): variáveis e configuração do projeto na Vercel; PITR e plano do Supabase; configuração do GoTrue (captcha, rate limit, senha vazada); conteúdo e compartilhamento da pasta do Google Drive; se os 7 segredos do histórico ainda valem.
