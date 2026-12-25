# 🔬 Auditoria Técnica Exaustiva — Promo Gifts V4 (Round 4)

> **Data:** 2026-12-25 · **HEAD auditado:** `cdadf5b6` (`main` de 25/12 05:10 UTC). Produção na Vercel às 06:06 UTC: `b68a3ff1`, um commit à frente, `READY`.
> **Nota geral ponderada:** **4,9 / 10** (auditoria de 28/11: 4,8)
> **Método:** 20 dimensões, pesos crítico ×3 / alto ×2 / padrão ×1. É uma re-auditoria: cada achado de 28/11 foi reconferido e marcado CORRIGIDO, PARCIAL, PERSISTE ou PIOROU, e os achados novos entram com a letra N.
> **Fontes:** clone da `main`; retrato de produção da branch `contexto` (25/12, 05:21–05:48 UTC: policies, grants, corpo das funções, cron, lints, estatísticas); ao vivo e só leitura: API do GitHub (rulesets, workflows, execuções, CodeQL, secret scanning, Dependabot, PRs), advisors e lista de edges do Supabase `doufsxqlfjyuvxuezpln`, Vercel (projeto e deploys), n8n (307 workflows) e sentry.io.
> **Antecessora:** `docs/AUDITORIA-TECNICA-2026-11-28.md` (nota 4,8, mesmo roteiro).
> **Escopo:** auditoria e registro. Nenhuma correção foi aplicada e nada foi alterado em banco, GitHub, Vercel, Supabase ou n8n. Nenhum furo foi explorado. Este documento não contém valor de segredo nem dado pessoal: segredo aparece só como arquivo e linha.

O roteiro pedido cita 22 dimensões e descreve 20. Foram auditadas as 20 descritas.

## Resumo

**A nota ficou praticamente onde estava: 4,9 contra 4,8.** O time fechou muita coisa do que a auditoria de 28/11 apontou, mas esta rodada olhou mais fundo e achou um vazamento grave que a anterior não viu.

**O que melhorou, com prova (22 achados de 28/11 fechados):**

- Dados: histórico de preço voltou a ser gravado; subtotal do pedido bate com a regra; conversão de orçamento em pedido ficou restrita; mudança de papel de usuário passou a ser auditada; callback do CRM com erro é reaplicado; a troca de status do orçamento é validada no banco.
- Acesso: o próprio usuário não consegue mais mudar seu papel no perfil; reset de senha em massa exige MFA; a policy do log de webhooks foi corrigida; a migration de segurança pendente foi substituída e aplicada.
- Banco e deploy: o cron que escondia falha agora falha de verdade; migration nova só entra com rollback (96,9%); o bypass de administrador saiu da proteção da `main`.
- Outros: CSP sem domínio de terceiro; contexto por requisição no `mcp-server`; reprocesso do callback pela RPC; `recalc_order_total` corrigido; validade do orçamento em fonte única; CNPJ alfanumérico aceito; status do orçamento tipado; todas as páginas carregadas sob demanda; pasta `art-files` fechada para anônimo.

**Avançaram sem fechar:** o ledger de migrations caiu de 112 pendências para 1; a sessão de quem é desativado passou a ser revogada, mas a conta não é banida; o preço do orçamento é conferido no servidor, mas só no caminho oficial.

**O que impede a nota de subir** está na tabela de risco imediato abaixo. Três itens são de peso triplo (segurança, autorização, integridade): segredo de infraestrutura legível por qualquer usuário logado, chave mestra do banco sem rotação comprovada num repositório público que publica o próprio mapa de permissões, e ausência de um backup de dados que funcione.

## Risco imediato

Ordem de gravidade. A coluna "primeiro passo" é o menor movimento que tira o risco; o detalhe está na dimensão indicada.

| # | Risco | Evidência | Primeiro passo |
|---|---|---|---|
| 1 | **Qualquer usuário logado lê segredos de infraestrutura.** 8 funções do banco devolvem token do Cloudflare, chaves de fornecedor (Asia, Spot, Só Marcas) e o segredo que abre 15 edges de cron, que rodam com a chave mestra. | Dim. 3 (N1) e 16 (N1): `fn_get_cf_api_token`, `fn_get_cf_credentials`, `fn_get_cf_account_id`, `fn_get_asia_api_key`, `fn_get_asia_secret_key`, `fn_get_spot_access_key`, `fn_get_sm_session_cookie`, `get_edge_function_secret`: `SECURITY DEFINER`, sem guarda, EXECUTE para `authenticated` (retrato de 25/12). | Migration que revoga o EXECUTE e, em seguida, rotação de tudo o que elas expõem. |
| 2 | **Chave mestra do banco (`service_role`) sem rotação comprovada.** Segue escrita em 2 workflows inativos do n8n; a chave pública da mesma emissão (02/01/2026) continua sendo a oficial do app. | Dim. 16 (item 1): `PENDENCIAS.md:1049`; `secret_rotation_log` com 0 linhas; n8n ao vivo: 18 ocorrências em 2 workflows. | Janela de rotação decidida pelo dono; depois, desligar as chaves legacy. |
| 3 | **O repositório é público e publica o próprio mapa de ataque.** A branch `contexto` exporta de hora em hora policies, grants e o corpo das 1.558 funções; o scan de segredos do histórico falha há 11 execuções; a issue #4928 está sem dono. | Dim. 16 (N3, item 2); API do GitHub: `visibility: public`, Pages ativo. | Decisão do dono: repositório privado, ou ao menos a branch `contexto` num repositório privado. |
| 4 | **Não existe backup de dados que funcione.** O workflow criado em dezembro rodou 2 vezes e falhou as 2; PITR é desconhecido. Quando passar, o desenho atual publica o dump sem cifra como artifact de um repositório público. | Dim. 4 (N1) e 8: `db-data-backup.yml:161-169`; 0 artifacts; `docs/DISASTER_RECOVERY.md:20`. | Cifrar e gravar fora do GitHub antes de fazer o workflow passar; dono confirma o PITR no painel. |
| 5 | **E-mail oficial como arma de phishing.** Qualquer usuário logado escolhe o destinatário e injeta HTML e link num e-mail que sai do domínio da empresa. | Dim. 16 (N2): `supabase/functions/send-transactional-email/index.ts:35,50,56`. | Escapar o HTML, validar o link, restringir o destinatário e limitar a taxa. |
| 6 | **Escalada de papel e custo exposto.** Uma função de teste em produção dá `admin` a um perfil por e-mail, e o e-mail do perfil é editável pelo dono; preço de custo é legível por qualquer vendedor, contra a regra do dono de 16/12; credenciais de integração estão em texto puro numa tabela. | Dim. 3 (N3, N4) e `integration_credentials.secret_value`; `AGENTS.md:115-119`. | Remover as funções de teste, travar `profiles.email`, liberar custo só por coluna. |
| 7 | **Preço e total do orçamento ainda são contornáveis.** A conferência de preço existe só no caminho oficial (RPC); a tabela aceita escrita direta, `personalization_cost` aceita valor negativo, e o envio ao Promo Champions confia no total gravado e não valida o estado. | Dim. 11 (achados 1 e 3, N1, N2) e 19 (V1 a V3). | Trigger de preço na tabela, total derivado no servidor, envio só de orçamento elegível. |
| 8 | **Produção não espera o portão verde.** 10 de 53 deploys de produção `READY` são de commits com o Deploy Gates vermelho; 29% das execuções na `main` falharam; 101 edges com conteúdo divergente em 24/12; a suíte de testes completa está num workflow desativado. | Dim. 5, 13 e 17 ("Conferido ao vivo"). | Promover na Vercel só o commit aprovado; religar a suíte em fatias. |
| 9 | **Ninguém é avisado quando algo quebra.** Os dois monitores criados em dezembro falham desde que nasceram; alerta só vira issue no GitHub; não há prova de que o rastreio de erros funciona; no n8n, 143 de 143 workflows ativos estão sem tratamento de erro. | Dim. 9, 10 e integrações (n8n). | Consertar os 2 monitores e criar um canal que chegue ao celular. |

## 1. Inventário (Fase 0)

Contagens medidas em 25/12, não herdadas da rodada anterior.

| Item | Valor | Fonte |
|---|---|---|
| Stack | React 19.3, TypeScript 5.9 (`strict`), Vite 8.4, Tailwind 3.4, TanStack Query 5, Zod 4; Supabase (PostgreSQL 17.6, Auth, Storage, edge functions em Deno); Vercel; Cloudflare (worker `og-meta-bot`, Images) | `package.json`, retrato |
| Arquivos versionados | 13.254 | `git ls-files` |
| Código do app | 3.834 `.ts/.tsx` em `src` (2.615 de produção, ~496,9 mil linhas, fora o `types.ts` de 66.396 linhas); 235 páginas e 1.123 componentes `.tsx` | clone |
| Testes | 1.213 arquivos em `src` + 1.105 em `tests/` (o Vitest coleta 2.308); 582 specs E2E; 100 testes de edge | clone |
| Edge functions | 112 no repo (~45,4 mil linhas); **111 publicadas** (36 com `verify_jwt=false`); 9 do repo sem deploy e 8 publicadas sem código | clone; Supabase ao vivo |
| Migrations | 3.441 arquivos; 3.446 versões no ledger; 459 rollbacks | clone; retrato |
| Workflows | 94 arquivos; 116 registrados no GitHub (41 ativos e 59 desativados entre os 100 primeiros) | clone; API do GitHub |
| Projeto | versão 1.29.1; 325 scripts npm; Node `.nvmrc` 22.22.1 (projeto na Vercel: 24.x) | `package.json`; Vercel |
| Documentação | 1.762 arquivos `.md` | `git ls-files` |
| Banco | 521 tabelas (462 em `public`), 9.491 colunas, 231 views, 1.558 funções, 527 triggers, 1.247 policies, 1.530 índices, 11 buckets, 18 extensões, 6,4 GB, `max_connections` 90, 86 usuários | retrato de 25/12 |
| Cron | 175 jobs (171 ativos); 16 com falha nas 3 últimas execuções | retrato |
| Alertas do banco | Retrato: 166 lints (27 de severidade alta). Advisors ao vivo: 26 de nível erro (1 `auth_users_exposed`, 2 tabelas sem RLS, 23 views `security definer`), 510 funções `SECURITY DEFINER` executáveis por `authenticated`, 7 por `anon` | retrato; Supabase ao vivo |
| GitHub | repositório **público**; 97 PRs abertas; CodeQL 53 abertos (26 high, 27 medium); secret scanning 0; Dependabot 0; Pages ativo (`gh-pages` órfã) | API do GitHub |
| Vercel | projeto `promo-gifts-v4` (Vite), funções em `iad1`, domínio `promogifts.com.br`; nos 100 deploys de produção de 14 a 25/12: 55 `READY`, 26 `CANCELED`, 6 `BLOCKED` | Vercel ao vivo |
| n8n | 307 workflows (143 ativos); 23 citam o projeto do Gifts (13 ativos) | n8n ao vivo |
| Integrações | CRM externo via `crm-db-bridge`; Promo Champions (orçamento e pedido); fornecedores XBZ, Spot, Asia e Só Marcas (ingestão por pg_cron); n8n; GlitchTip (erros); VirusTotal e Turnstile | clone; retrato |

## 2. Análise das 20 dimensões

Cada dimensão traz: nota de hoje e de 28/11, veredito, o que foi conferido ao vivo, a situação de cada achado de 28/11, o checklist do roteiro, achados novos, gaps para 10/10 e ações (impacto · esforço · tipo · arquivos · critério de aceite; A = alto, M = médio, B = baixo).

Como ler as evidências: caminho com linha (`arquivo:linha`) é do clone da `main` em `cdadf5b6`. `contexto:` ou `ctx:` indica arquivo da branch `contexto`, em `docs/contexto/supabase/`; `fn:<nome>` é `docs/contexto/supabase/functions/public/<nome>__<hash>.sql`. Nome de script sem caminho (`dim4_b.py`, `importgraph.py` etc.) é script de medição desta auditoria, não versionado. Os números de linha da branch `contexto` valem para o retrato de 25/12 e mudam a cada coleta.

### 1. Arquitetura — 6/10 (28/11: 6) · peso ×2

**Veredito.** Menos banco chamado direto da tela (420 → 358) e menos ciclos de import (11 → 9), mas nenhuma regra de camada é cobrada por máquina, as inversões cresceram e não há ADR novo desde 02/10.

**Conferido ao vivo em 25/12.** `ci-security-drift.yml`, único lugar onde roda o gate de chamada direta de edge, está `disabled_manually`. O barramento de eventos (`eventos-inbox`, kit `promo-tarefas`) não está na `main`: vive nas PRs abertas #5811 e #5694.

Chamadas de banco em tela caíram, serviços cresceram e há menos ciclos, mas as inversões de camada aumentaram, não existe regra de camada por máquina, não há ADR novo e o único gate do wrapper de edge está desligado.

#### Achados de 28/11
- **Banco chamado da tela (420; services 63 em 13 arquivos) — PARCIAL.** Hoje 358 em `src/components` (273) + `src/pages` (85), 144 arquivos, 33,1% de 1.082 (`dbcalls.py`; por `grep "\.from\(['\"\`]|\.rpc\(|functions\.invoke"` sem testes: 353). `src/services`: 91 em 21 arquivos (8,4%). `src/hooks`: 589 (54,4%). Das 358, 181 estão em 97 `.tsx`; o resto está em hooks `use*.ts` guardados dentro de components/pages. `.tsx` de tela que importam o cliente Supabase: 108 (28/11 falava em 93).
- **Camadas invertidas (25/24/17) — PIOROU.** Por `grep "from '@/…'"` sem testes: components→pages 29, hooks→components 31, lib→hooks 21. Só imports de execução (sem `import type`, com relativos): 30 / 12 / 1. Maior fonte: `@/pages/magic-up/magicUpStrategy` (13 components) e `@/pages/admin/telemetry/use*` (13 arquivos).
- **11 ciclos, 51 arquivos, maior 25 — PARCIAL.** Hoje 9 componentes fortemente conexos, 33 arquivos, maior 12 (`importgraph.py`, imports estáticos sem `import type`). O maior ainda passa por `src/hooks/products/index.ts` e `src/hooks/favorites/index.ts` ↔ `src/components/filters/*`. Persistem `src/integrations/supabase/client.ts:7` ↔ `src/lib/auth/session-recovery.ts:19` e os barrels `hooks/{simulation,ui,kit-builder,crm,quotes}/index.ts`. Meta "≤3 e gate" não atingida; só há `check-chunk-cycles` pós-build (`package.json:50`).
- **Gate de fronteira só página→página — PERSISTE.** `.boundary-baseline.json`: 14 violações (11 de produção); bloqueante em `.github/workflows/deploy-gates.yml:347`.
- **Edge como BFF; 12 chamadas diretas congeladas — PIOROU.** Hoje 14 `supabase.functions.invoke` reais; 3 fora do baseline: `src/components/admin/security/CorsAuditPanel.tsx:95`, `src/hooks/admin/useProductVisualSearch.ts:136`, `src/hooks/admin/useWorkflows.ts:259`. O baseline é por `arquivo:linha` (`scripts/check-invoke-direct-calls.mjs:132-135`) e 5 linhas de `useUserManagement.ts` já mudaram. O gate só existe em `.github/workflows/ci-security-drift.yml:120`, workflow `disabled_manually` desde 14/11/2026 (último run #869). Wrapper: `invokeEdge(` em 84 pontos/69 arquivos, `invokeEdgeSafe` em 5/3.
- **11 ADRs — PERSISTE.** 11 arquivos em `docs/adr`; o mais recente é `0010-csp-img-src-https-amplo.md` (02/10/2026). Nenhum sobre camadas do front ou comunicação. Duas numerações para o mesmo tema (`0007-…` e `ADR-001-…`); `docs/ADR_FRONTEIRA_MOCKUP_MAGICUP.md` fora da pasta.
- **Ações de 28/11:** gate "sem Supabase em .tsx" NÃO FEITO; quebrar ciclos PARCIAL (11→9); ADR 0011 NÃO FEITO.

#### Checklist
- Separação UI/lógica/dados: **em parte** (97 `.tsx` falam com o banco).
- Padrão explícito e consistente: **não atende** (por tipo técnico; 102 hooks dentro de components/pages; sem ADR).
- Pastas previsíveis: **em parte** (components 1.301, hooks 513, lib 343, pages 316; `src/logic`, `src/constants`, `src/config` com 1 arquivo cada).
- Desacoplamento / boundary: **em parte** (só entre pages).
- Sem ciclos: **não atende** (9).
- Inversão de dependências: **não atende** (29/31/21; `src/services/quoteService.ts` e `quote-items-insert.ts` importam hooks).
- Comunicação entre serviços: **em parte**. BFF por edge com wrapper único (`src/lib/edge/safeInvokeCall.ts:180,353`), bridges (`crm-db-bridge`, `external-db-bridge`), outbox de webhooks em produção (`contexto:supabase/tables/public/webhook_outbox.md`, drenado a cada 2 min — `contexto:supabase/cron.md:166`), `webhook-dispatcher`/`webhook-inbound`/`process-queue`; pgmq: nenhum (`contexto:supabase/queues.md`). `eventos-inbox`, `eventos-despachante`, `promo-tarefas`, `vendor/`: 0 ocorrências na main (`git grep`); a issue #5762 (24/12) diz que o barramento está nas PRs abertas #5759 e #5694 — não li as PRs.
- ADRs: **em parte**. Extensibilidade: **em parte**.

#### O que o ESLint barra de fato em camada
Nada. `no-restricted-imports` (`eslint.config.js:1077`), `@typescript-eslint/no-restricted-imports` (`:524`, `:575`) e `no-restricted-syntax` (`:895`, `:1267`) estão em `'error'` sem opções, ou seja, sem efeito. A única restrição real é `AvatarLogo` em páginas/listas (`:1643-1657`). Não há `import/no-cycle`.

#### Achados novos
- Gate do wrapper de edge desligado há 41 dias e com chave frágil (acima).
- `src/lib/routePrefetch.ts` importa 29 páginas e `src/lib/lazyWithRetry.ts` importa components.

#### Gaps para 10/10
Regra de camada por máquina; zero ciclos com gate em fonte; repositório/serviço por domínio; ADR de camadas e de comunicação; gate de edge ativo em PR.

#### Ações
- **Regra de camada com ratchet** — Impacto A · Esforço M · Config · `eslint.config.js`, `.eslint-baseline.json` · critério: baseline inicial gravado e nenhuma violação nova.
  ```js
  const layer = (files, groups) => ({ files, ignores: ['**/*.test.{ts,tsx}', '**/__tests__/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: groups.map(([group, message]) =>
      ({ group, message, allowTypeImports: true })) }] } });
  // fim do array; o último bloco que casa substitui a regra, então juntar aqui o AvatarLogo de :1643
  layer(['src/lib/**','src/utils/**','src/services/**'], [[['@/hooks/**','@/components/**','@/pages/**'], 'camada de baixo não importa UI']]),
  layer(['src/hooks/**'], [[['@/components/**','@/pages/**'], 'hook não importa UI']]),
  layer(['src/components/**'], [[['@/pages/**'], 'components não importa pages'], [['@/integrations/supabase/client'], 'tela não fala com o banco']]),
  layer(['src/pages/**'], [[['@/integrations/supabase/client'], 'tela não fala com o banco']]),
  ```
- **Religar o gate de invoke direto em PR** — A · B · Config · `.github/workflows/deploy-gates.yml` (novo step `node scripts/check-invoke-direct-calls.mjs`), `scripts/check-invoke-direct-calls.mjs` (chave `arquivo#ocorrência`, sem linha), `.invoke-direct-baseline.json` · migrar os 3 novos para `invokeEdge` · critério: gate verde em PR e baseline ≤ 11.
- **Zerar os 9 ciclos e criar gate em fonte** — A · M · Código · barrels acima; `client.ts` recebe `maybeRecoverFromError` por injeção · novo `scripts/check-import-cycles.mjs` (Tarjan, sem dependência) com baseline 9 → 0.
- **Tirar lógica de `src/pages`** — M · B · Código · mover `pages/magic-up/magicUpStrategy.ts` para `src/lib/magic-up/` e `pages/admin/telemetry/use*.ts` para `src/hooks/admin/telemetry/` · critério: components→pages ≤ 6.
- **ADR 0011 (camadas do front) e 0012 (comunicação: BFF, outbox, eventos)** — M · B · Documentação · `docs/adr/` · unificar a numeração.

### 2. Autenticação — 4,5/10 (28/11: 4) · peso ×3

**Veredito.** Fecharam-se o reset de senha em massa sem MFA e a sessão viva de quem é desativado. O essencial não mudou: 1 fator MFA em 86 contas, nenhuma policy exige `aal2`, e quem chama o Auth direto pula bloqueio, captcha e a checagem de conta inativa.

**Conferido ao vivo em 25/12.** 36 edges publicadas com `verify_jwt=false` (o repo declara 37). A PR #5561 ("supervisor+ passa a exigir MFA (aal2) no servidor") está aberta, não mergeada. Configuração do Auth em produção: NÃO AUDITÁVEL (ver seção 10).

#### Achados de 28/11

| Achado (28/11) | Hoje | Evidência e número |
|---|---|---|
| 6 admin/dev, 1 com MFA | PERSISTE | 1 fator TOTP verificado em 86 usuários (`contexto:stats.json` → `db_stats.auth.mfa_factors`). Quantos são admin/dev não consta no retrato. |
| 0 policies com `aal` | PERSISTE | 0 de 1.247 (`grep -ci aal policies.md` = 0). Avanço lateral: 3 RPCs exigem aal2 no banco (`contexto:functions/public/admin_revoke_user_sessions…sql:12`, `admin_active_sessions`, `admin_execute_role_migration_batch`). |
| 4 de 112 edges com aal2 | PARCIAL | 5 de 113: `block-ip-temporarily/index.ts:31`, `bulk-random-passwords/index.ts:131`, `simulation-orchestrator/index.ts:116`, `manage-users/index.ts:350` (só `revoke_sessions`), `crm-db-bridge/index.ts:898,1026` (só mutações). `requireAal2` segue opcional (`_shared/authorize.ts:22,124`); 26 das 30 edges supervisor/dev não exigem (ex.: `secrets-manager`, `run-workflow`, `migrate-helper`). |
| `AdminRoute` só visual | PERSISTE | `src/components/layout/AdminRoute.tsx:74-92`; idem `DevRoute.tsx:127-140`. |
| Lockout/captcha no navegador; `/auth/v1/token` direto pula; sem hook | PERSISTE | Lockout local em `sessionStorage` (`src/lib/auth/rate-limit.ts:3-8`); gate `check-login` é chamado pelo cliente (`AuthContext.tsx:412`); conta inativa e IP liberado são conferidos depois do login, no cliente (`src/pages/auth/Auth.tsx:390-396,416`). `supabase/config.toml:164-166` só tem `enable_signup`/`enable_anonymous_sign_ins = false`: sem `[auth.captcha]`, `[auth.rate_limit]`, `[auth.hook.*]` nem senha mínima. 0 funções de hook no banco. Melhorou o gate em si: fail-closed com Turnstile, IP real pelo último XFF (`check-login/index.ts:59-68`), sucesso só zera o contador se verificado (`log-login-attempt/index.ts:210-227`). Captcha do GoTrue: cliente pronto (`checkLoginGate.ts:44`), flag ausente em `.env.production`; estado em produção NÃO VERIFICÁVEL. |
| `bulk-random-passwords` sem aal2 | CORRIGIDO | `index.ts:131` — `requireRole:'dev', requireAal2:true`. |
| Sessão em localStorage, refresh deduplicado, breaker 3/h | PERSISTE | `src/integrations/supabase/client.ts:113-118,145`; `session-recovery.ts:48-49,57`. |
| 6.027 falhas de login/30 d | NÃO VERIFICÁVEL | Retrato não exporta linhas (`login_attempts` ~84,3 mil). |
| Desativar só grava `is_active` | PARCIAL | Agora revoga refresh tokens e marca revogação (`manage-users/index.ts:304-309` → `fn_revoke_sessions_on_deactivate`, aplicada: `contexto:migrations.md:3193`). Sem `ban_duration`: a senha segue válida no GoTrue e nenhuma policy consulta `profiles.is_active` (0 de 1.247; nas funções, só a guarda do próprio perfil e 2 alertas de estoque) — o desativado entra de novo pela API. |
| Migration de MFA/AAL2 | NÃO EXISTE NA MAIN | Os 4 arquivos com `aal` são RPCs anteriores, todos aplicados. Repo × ledger em paridade (1 só-no-repo de 3.436). |

#### Checklist

- Mecanismo: **atende** — Supabase Auth, e-mail/senha (86 usuários), cadastro público desligado.
- Login/logout/refresh testado: **em parte** — 102 arquivos de teste com auth/login/sessão/MFA/senha no nome; nenhum testa o bypass direto do GoTrue.
- Expiração com refresh: **em parte** — `autoRefreshToken` + watchdog T-5 min (`AuthContext.tsx:282-314`) + `recoverSession`; expiração do JWT não verificável.
- Roubo de token: **não atende** — localStorage, sem HttpOnly.
- MFA: **não atende** no servidor.
- Rate limit em auth: **em parte** — só nas edges; GoTrue não verificável.
- Força bruta: **em parte** — lockout 5 falhas/30 min existe no banco (`fn_check_login_allowed`), mas é consultivo.
- Política de senha: **não atende** — mínimo 8 (`manage-users/index.ts:23,36`; `PasswordStrengthIndicator.tsx:46`); senha vazada só no cliente.
- Recuperação: **em parte** — `resetPasswordForEmail` (`authService.ts:75`) + fila mediada com rate guard.
- Logout server-side: **em parte** — `scope:'global'` (`authService.ts:152`); o access JWT vale até expirar no PostgREST; revogação é checada em cerca de 47 de 113 edges (as que usam `authorize` ou `_shared/auth`).
- Corrida no refresh: **em parte** — dedup por aba, dois gatilhos de refresh, sem teste multi-aba.

#### Achados novos

- `manage-users` não usa `authorize()`: não checa revogação nem aal2 em `update_password`/`update_email`/`delete`/`create` (`index.ts:124-133`). Supervisor troca a senha de admin/manager só com o papel (`:212-222`).
- `promote_role` faz step-up por senha, não por MFA (`manage-users/index.ts:419-430`).
- `check_login_rate_limit` é executável por `anon` e devolve o estado de bloqueio de qualquer e-mail.
- Com 1 fator MFA em toda a base, as operações que exigem aal2 só rodam por 1 conta.

#### Justificativa da nota

Fecharam-se o reset em massa sem MFA e a sessão viva do desativado; o gate de login ficou mais difícil de burlar por dentro. O essencial não mudou: MFA não é exigida pelo banco, 1 fator em 86 contas, e quem chama o GoTrue direto pula lockout, captcha e a checagem de conta inativa.

#### Gaps e ações

Gaps: MFA exigida no servidor para tier ≥ supervisor · lockout/captcha/senha no GoTrue · ban na desativação · configuração de Auth visível no retrato · token fora do localStorage (ou CSP rígida + sessão curta).

- **MFA de verdade** — Impacto A · Esforço M · Migration + Código · `_shared/authorize.ts`, `_shared/auth.ts`, nova migration · policy RESTRICTIVE nas tabelas administrativas e `requireAal2` padrão para rank ≥ 2; cadastrar TOTP em todos os privilegiados.
  ```sql
  CREATE POLICY integration_credentials_aal2 ON public.integration_credentials
    AS RESTRICTIVE FOR ALL TO authenticated
    USING ((SELECT auth.jwt()->>'aal') = 'aal2')
    WITH CHECK ((SELECT auth.jwt()->>'aal') = 'aal2');
  ```
  Aceite: JWT aal1 de admin recebe 42501 em `user_roles` (escrita), `integration_credentials` e `admin_audit_log`; fatores verificados = nº de privilegiados.
- **Proteção de login no GoTrue** — A · M · Config · `supabase/config.toml` + painel · declarar e aplicar:
  ```toml
  [auth]
  minimum_password_length = 12
  password_requirements = "lower_upper_letters_digits"
  [auth.captcha]
  enabled = true
  provider = "turnstile"
  secret = "env(TURNSTILE_SECRET_KEY)"
  [auth.rate_limit]
  sign_in_sign_ups = 10
  [auth.hook.password_verification_attempt]
  enabled = true
  uri = "pg-functions://postgres/public/hook_password_verification"
  ```
  O hook aplica o lockout e recusa `is_active = false`. Senha vazada é opção do painel (não há chave no `config.toml`). Aceite: POST direto em `/auth/v1/token` sem captcha é recusado; 6ª tentativa errada bloqueia sem passar pelo front.
- **Desativar = banir** — A · B · Código · `manage-users/index.ts:269-309` · `auth.admin.updateUserById(id, { ban_duration: '876000h' })` ao desativar e `'none'` ao reativar. Aceite: login do desativado falha no GoTrue.
- **`manage-users` no helper comum** — M · B · Código · trocar a autenticação inline por `authorize(req,{requireRole:'supervisor',requireAal2:true})`.
- **Auth no retrato** — M · B · Config · habilitar a Management API no workflow `contexto.yml`. Aceite: `auth.md` lista captcha, rate limit, senha mínima, hooks e expiração do JWT.

### 3. Autorização — 3,5/10 (28/11: 4) · peso ×3

**Veredito.** Quatro achados de 28/11 fechados (guarda de colunas privilegiadas em `profiles`, policy do log de webhooks, migration pendente, auditoria de papéis). A nota cai porque esta rodada achou segredo de infraestrutura ao alcance de qualquer usuário logado, uma via de escalada para admin e custo aberto contra a regra do dono de 16/12.

**Conferido ao vivo em 25/12.** Conferi no retrato o corpo e o privilégio das 8 funções-cofre: todas `SECURITY DEFINER`, sem guarda no corpo, com EXECUTE para `authenticated`. Advisors do Supabase ao vivo: 510 funções `SECURITY DEFINER` executáveis por `authenticated` e 7 por `anon`; 23 views `security definer`; 2 tabelas sem RLS; a view `public.v_system_health_dashboard` expõe dados de `auth.users` (`auth_users_exposed`); o GraphQL expõe 691 objetos a `authenticated` e 49 a `anon`; 116 ocorrências de policies permissivas sobrepostas. Nada foi explorado.

#### Achados de 28/11

| Achado (28/11) | Hoje | Evidência e número |
|---|---|---|
| 12 policies auto-referentes no catálogo | PARCIAL | `material_types`/`material_variations` (6): escrita exige `is_org_owner_or_admin`. `attribute_definitions`/`attribute_groups` (6): tautologia só saiu em 24/12, depois de regredir em produção (`supabase/migrations/20261224160000_corrige_tautologia_rls_atributos.sql:4-11`); UPDATE exige owner/admin no `WITH CHECK`, mas INSERT e DELETE (4 policies) valem para qualquer membro da organização — hoje todos os 86 perfis (`:33-42,56-65`; `contexto:policies.md`). |
| `profiles.role`/`is_active` editáveis pelo dono | CORRIGIDO | Trigger BEFORE `trg_profiles_guard_privileged_columns` trava `role`, `is_active`, `organization_id`, `user_id`, `id` (`contexto:triggers.md:384`). GRANT UPDATE de tabela permanece; `email` e `bitrix_id` continuam editáveis. |
| `webhook_dispatcher_log` confia em `profiles.role` | CORRIGIDO | Policy usa `has_role(admin|dev)`. |
| Migration `20261128160000` pendente | CORRIGIDO | Saiu da main sem ser aplicada; substituída por `20261129000600` (`:1-8`; aplicada, `contexto:migrations.md:3165`). `quotes`, `orders`, `companies` têm policies restritas; `contacts`/`company_contacts` não existem no banco. Gate Q05 passou a ler `pg_policies` (`scripts/check-sensitive-tables-rls.mjs:21-25`) e há baseline assinado de 1.144 policies = total vivo nos schemas cobertos (`archive` e `storage` ficam fora). Resultado dos runs no CI: NÃO VERIFICADO. |
| `integration_credentials.secret_value` em texto puro | PERSISTE | ~20 linhas (eram 17); `authenticated` tem SELECT da tabela inteira; policy = dev/supervisor/admin/manager, sem aal2, fora do Vault (`contexto:tables/public/integration_credentials.md`). Avanço vizinho: credenciais de fornecedor foram para o Vault em 13/12 e `suppliers.api_credentials` saiu do grant. |
| 16 lints ALTA (views) | PIOROU | 27 ALTA = 2 `rls_disabled` + 25 `view_security_definer`; 2 são falso positivo do coletor (`security_invoker=on` em `v_compras_catalogo` e `v_compras_precos_faixa`) → 23 reais. `v_compras_precos_variante` segue expondo `unit_cost` a `authenticated`. Os 166: 81 `policy_auth_fn_not_wrapped`, 23 `no_primary_key`, 17 `fk_without_index`, 7 `rpc_anon_executable`, 5 `realtime_replica_identity`, 4 `rls_no_policies`, 2 `extension_in_public`. |
| 9 SECURITY DEFINER executáveis por anon; 0 sem `search_path` | PARCIAL | 7 por anon; 0 de 744 sem `search_path`. |
| RLS 452/452; nenhuma escrita `true` | PIOROU | 512 de 521 (public 460/462). 2 policies de escrita `true` fora de `service_role`: `frontend_telemetry` e `password_reset_requests` — anulam as versões validadas, por serem permissivas. 14 tabelas com RLS e 0 policy (deny-all). Grants de escrita a `anon`: 8 tabelas, só INSERT (eram 56 em 02/12, `docs/pendencias/_p1-revalidado-2026-12-02.md:236`). |
| Sem pgTAP; 36 testes de RLS | PERSISTE | Não há `supabase/tests`. `tests/rls`: 9 arquivos, 101 casos; 46 testam um espelho em JS de policies que não existem em produção (`critical-tables-rls.test.ts:1-8,24-30`); os 9 de persona pulam sem senha; passo de CI opcional e `continue-on-error` (`.github/workflows/ci.yml:204-212`). |
| `user_roles` sem auditoria | CORRIGIDO | `trg_user_roles_audit` → `admin_audit_log` (`contexto:triggers.md:492`). |

#### Checklist

- RBAC explícito: **em parte** — enum `app_role` com 7 papéis, 3 tiers (`_shared/roles.ts:33-41`). `docs/RBAC_MATRIX.md` cobre só edges e está em 108 funções de 02/10 (manifest: 113).
- RLS em 100%: **não atende** — 512/521.
- Policies testadas (positivo e negativo): **não atende**.
- Middleware no backend: **em parte** — manifest cobre 113/113; 4 mecanismos diferentes (`_shared/auth` 31, getUser inline 24, cron 22, `authorize` 16).
- `verify_jwt = false`: 37 edges, todas com autenticação própria ou públicas por desenho — 21 por segredo/HMAC (helpers `authorizeCron`/`authorizeDispatcher` fail-closed, tempo constante), 5 por JWT + papel, 3 por chave própria, 8 públicas com rate limit (código lido em 8). Allowlist tem 36: falta `ci-vitality-monitor`.
- Rotas no front + servidor: **em parte** — guards com teste de contrato; o servidor depende da RLS.
- Menor privilégio: **não atende** — ver N2; 83 de 113 edges referenciam `service_role`.
- Segregação de papéis: **não atende** — supervisor = admin = manager; `coordenador` é tier-base embora exista `is_coord_or_above`.
- Trilha de auditoria: **em parte** — `admin_audit_log` (~21,4 mil linhas), triggers em `user_roles` e `profiles`; qualquer logado insere linhas em nome próprio (`admin_audit_log_insert_self`), sem trigger de imutabilidade.
- Escalada de privilégio: **não atende** — N1 e N3.
- Nível de campo: **em parte** — N4.

#### Achados novos

- **N1 · CRÍTICO — segredos do Vault legíveis por qualquer usuário logado.** 8 funções SECURITY DEFINER sem guarda têm EXECUTE para `authenticated`: `fn_get_cf_api_token`, `fn_get_cf_credentials`, `fn_get_cf_account_id`, `fn_get_asia_api_key`, `fn_get_asia_secret_key`, `fn_get_spot_access_key`, `fn_get_sm_session_cookie` e `get_edge_function_secret(_name)`, que devolve `CRON_SECRET`, `WEBHOOK_DISPATCHER_SECRET` e mais 5 (`contexto:functions.md:518,523,554,555,1162` e corpos em `functions/public/`). Esses segredos de cron autenticam edges `verify_jwt=false` que rodam com `service_role` (21 usam `authorizeCron`). Nenhuma das 8 está na allowlist `lint-0029`.
- **N2 · ALTO — causa raiz.** Os default privileges de `postgres` em `public` dão EXECUTE em função e DML em tabela a `authenticated` (`contexto:snapshot.json` → `grants.default_privileges`). Efeito: 510 SECURITY DEFINER executáveis por `authenticated` (433 não-trigger); 267 sem referência a `auth.uid`/papel no corpo (heurística por regex; 12 lidas à mão, 12 sem guarda; falso positivo quando a guarda fica em auxiliar, como `magazine_*_v2`); 122 escrevem, ex. `registrar_entrada_estoque`, `sincronizar_estoque_spot`, `fn_pgrst_reload`. A allowlist `lint-0029` tem 154; 360 nomes vivos ficam fora; em PR o gate só valida o JSON (`.github/workflows/supabase-linter-gate.yml:49-71`).
- **N3 · ALTO — escalada vendedor → admin (condicional).** `seed_discount_test_users()` é executável por `authenticated` e dá `admin` ao perfil com o e-mail da persona admin de teste; `profiles.email` é editável pelo dono e não é único. Depende de existir um perfil com o e-mail da persona vendedor (`tests/rls/README.md:9-10`) ou de uma segunda conta.
- **N4 · ALTO — regra do dono de 16/12 descumprida** (`AGENTS.md:115-119`). `authenticated` tem SELECT de tabela inteira em `products.cost_price` (a policy libera todo produto ativo), `variant_supplier_sources.cost_price_1..5` (qualquer membro), `produtos_padronizacao(_variantes)` (`USING true`), `tabela_preco_gravacao_oficial` (custos e markup) e `markup_configurations`. Cumprida em 3 tabelas: `suppliers`, `stock_snapshots`, `stock_daily_summary`.
- **N5 · MÉDIO** — `_bkp_profiles_org_20261206` e `_bkp_products_padronizacao_id_20261221` sem RLS e com DML completo para `authenticated` (`contexto:lints.md:7-8`); 38 tabelas `_bkp` em `public`.
- **N6 · MÉDIO** — `user_roles` tem 13 policies permissivas sobrepostas; `user_roles_select_v2 USING true` deixa todo logado ler o papel de todos; admin/manager inserem qualquer papel ≠ dev direto no PostgREST, sem step-up.
- **N7 · BAIXO** — policy "Admins can view audit logs" compara `auth.jwt()->>'role'` com admin/dev/supervisor (nunca verdadeiro); supervisor apaga linhas de `user_token_revocations`.

#### Justificativa da nota

Quatro achados de 28/11 foram corrigidos e o catálogo em parte; os gates passaram a olhar o banco. Mas hoje há segredo de infraestrutura ao alcance de qualquer vendedor, uma via de escalada para admin, custo aberto contra a regra do dono e RLS abaixo de 100%. Com N1 a N3 fechados, sobe para perto de 5.

#### Gaps e ações

Gaps: nenhum segredo alcançável por `authenticated` · default privileges fechados · RLS 100% · custo e credencial só por coluna · testes por papel bloqueantes · RBAC documentado por tabela.

- **Fechar as funções-cofre** — Impacto A · Esforço B · Migration + Processo · nova migration · revogar e depois rotacionar token Cloudflare, chaves Asia/SPOT, cookie Só Marcas e os segredos de cron/dispatcher.
  ```sql
  REVOKE EXECUTE ON FUNCTION public.fn_get_cf_api_token(), public.fn_get_cf_credentials(),
    public.fn_get_cf_account_id(), public.fn_get_asia_api_key(), public.fn_get_asia_secret_key(),
    public.fn_get_spot_access_key(), public.fn_get_sm_session_cookie(),
    public.get_edge_function_secret(text) FROM PUBLIC, anon, authenticated;
  ```
  Aceite: `has_function_privilege('authenticated', …, 'EXECUTE')` = false nas 8.
- **Trocar o padrão e varrer** — A · M · Migration + CI · `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM authenticated, anon;` (e `REVOKE ALL ON TABLES`); revogar as 267 e devolver só as que o front chama (coluna "código" de `functions.md`); gate 0029 com `--require-live` também em PR. Aceite: funções vivas fora da allowlist = 0.
- **Tirar funções de teste de produção e travar `profiles.email`** — A · B · Migration · `DROP FUNCTION seed_discount_test_users, cleanup_discount_test_data`; incluir `email` e `bitrix_id` na guarda. Aceite: vendedor recebe 42501 ao mudar o próprio e-mail.
- **Custo só por coluna** — A · M · Migration + Código · `REVOKE SELECT ON products, variant_supplier_sources, produtos_padronizacao, produtos_padronizacao_variantes, tabela_preco_gravacao_oficial, markup_configurations FROM authenticated` + `GRANT SELECT (colunas sem custo)`; custo via view `security_invoker` para supervisor+; ajustar os 34 arquivos de `src/` que citam `cost_price`. Aceite: vendedor em `products?select=cost_price` → 42501.
- **`integration_credentials` no Vault** — A · M · Migration + Código · `REVOKE SELECT` da tabela e `GRANT SELECT` só nas colunas sem `secret_value` (revogar coluna não desfaz grant de tabela); leitura do valor só por edge dev + aal2; rotacionar.
- **RLS 100% e limpeza** — M · B · Migration · ligar RLS nas 2 tabelas e mover as 38 `_bkp` para `archive`.
- **Policies** — M · B · Migration · `attribute_*` INSERT/DELETE com `is_org_owner_or_admin`; reduzir `user_roles` a 4 policies; remover as 2 `true` duplicadas.
- **Views** — M · M · Migration + Código · 23 views para `security_invoker` ou sem grant; corrigir o coletor para aceitar `=on` (`snapshot.py:436,716`).
- **Testes por papel** — A · M · Código + Processo · pgTAP em `supabase/tests` (anon, vendedor, supervisor, dev; positivo e negativo) contra projeto de teste; remover `continue-on-error`. Aceite: PR que afrouxa policy quebra o CI.
- **RBAC documentado** — B · B · Documentação · gerar `RBAC_MATRIX.md` do manifest no CI e acrescentar matriz papel × tabela.

### 4. Banco de dados — 6/10 (28/11: 6) · peso ×2

**Veredito.** O cron que escondia falha foi corrigido, o ledger de migrations está quase reconciliado (112 → 1 pendente) e rollback virou regra (96,9% desde 29/11). O ganho é anulado por backup que nunca concluiu, tipos mais defasados e mais objeto morto (29 tabelas sem PK, 38 backups em `public`, 545 índices sem uso).

**Conferido ao vivo em 25/12.** O Supabase Branching existe no projeto, mas a branch `main` está em `MIGRATIONS_FAILED`, assim como as de preview das PRs #5800 e #5573. Advisors: 18 índices duplicados, 81 policies com `auth.*` sem `(select …)`, 4 materialized views expostas na API, 2 extensões em `public`. `db-data-backup.yml`: 2 execuções, 2 falhas, 0 artifacts.

**Risco imediato nº 6 de 28/11 ("dados sem rede de proteção") — hoje:** histórico de preço CORRIGIDO · cron que mascara falha CORRIGIDO · backup de dados fora do Supabase PERSISTE (workflow existe, 2 execuções, 2 falhas, 0 dump) · PITR PERSISTE desconhecido.

#### Achados de 28/11

| Achado | 28/11 | Hoje | Situação | Evidência |
|---|---|---|---|---|
| Tabelas sem PK | 0 | **29** (23 `public._bkp_*`, 6 `archive.*_20261216`) | PIOROU | `contexto:lints.md` (`no_primary_key` ×23) |
| FKs sem índice | 1 | **17** (`quote_comments` saiu; entraram `stock_daily_summary.variant_id`, `stock_snapshots.supplier_branch_id`, `products/product_variants(id,promo_code)`…) | PIOROU | `contexto:lints.md` (`fk_without_index` ×17) |
| Dinheiro em float | 0 | 0 (179 colunas `numeric`; 6 float são telemetria) | MANTIDO | `dim4_b.py` |
| `timestamp without time zone` | 0 | 0 (1.019 `timestamptz`) | MANTIDO | `dim4_b.py` |
| `fn_cron_safe_run` engole erro | `WHEN OTHERS` → texto | `RAISE WARNING` + `RAISE EXCEPTION` | CORRIGIDO | `contexto:functions/public/fn_cron_safe_run__4cf0cca9417d79c0.sql`; `supabase/migrations/20261130015015_fn_cron_safe_run_surface_failures.sql:193-195` |
| Jobs ativos no wrapper | 60 | 83 de 171 | — | `contexto:cron.md` |
| Ledger × repo (só repo / só ledger / duplicadas) | 112 / 10 / 5 | **1 / 11 / 5** | PARCIAL | só repo: `20261226110000` (pendente, `supabase/MIGRATIONS_SYNC_LOG.md:3643`); só ledger: `001`–`005`, 5 malformadas de jun–jul, `20261223150000` (colisão renumerada), todas em `scripts/migration-ledger-remote-only-allowlist.json:1`; duplicadas = pares `*_repair_only_marker.sql`. Drift-check verde em 24/12 (run 51556578035) |
| Migrations com rollback | ~5–7% | 13,2% (454/3.436); **96,9% desde 29/11** (279/288) | PARCIAL | `supabase/rollbacks/` (459 arquivos); rollback não é exercitado em CI |
| Tabelas vazias | 152/423 | 169/462 em `public` (202/521 no total) | PERSISTE | `contexto:stats.json` |
| Tabelas de backup em `public` | 10 | **38 `_bkp_*`** (≈24 MB), 2 sem RLS e com DML para `authenticated` (`_bkp_profiles_org_20261206`, `_bkp_products_padronizacao_id_20261221`) | PIOROU | `contexto:lints.md` (`rls_disabled` ×2); `contexto:grants.md` |
| Índices nunca usados | 391 / ~107 MB | **545 / 187 MB** (não-PK/UNIQUE, 0 scans); 19 pares idênticos | PIOROU | `contexto:stats.json` |
| Funções de trigger órfãs | 63 | 57 | PERSISTE | `dim4_trg.py`; regra do dono "não descartar" em `docs/orfaos-banco/CATALOGO_ORFAOS_2026-12-09.md:3` |
| Triggers em `products` / ciclos | 43 → 15 tabelas / 10 | **49** → 17 tabelas diretas (23 com chamadas) / 7 pares A↔B + 2 componentes cíclicos (heurística própria, método difere) | PIOROU | `contexto:triggers.md`; `dim4_cycles.py` |
| `types.ts` defasado | 4 tabelas, 4 colunas, 29 funções | **26 tabelas** (+38 `_bkp`, +14 partições), 11 views, **34 colunas**, **161 funções** (118 chamáveis por anon/authenticated) fora; 36 tabelas no arquivo que já não existem em `public` | PIOROU | `dim4_types.py`; regeneração só manual (`.github/workflows/regenerate-supabase-types.yml:28`); gate sem `--live` (`.github/workflows/deploy-gates.yml:250`) |
| Seeds em migrations, sem `seed.sql` | sim | sim (3 novas `seed_*` em dez.) | PERSISTE | `ls supabase/seed*` vazio |
| PITR/backup | não verificável | PITR desconhecido; backup de dados nunca concluiu | PERSISTE | `docs/DISASTER_RECOVERY.md:20`; `docs/db/BACKUP_STATUS.md:12`; `contexto:project-config.md` |

Schema `archive`: 26 tabelas, 41 MB, sem `USAGE` para anon/authenticated (`contexto:schemas.md`).

#### Checklist

| Item | Veredito | Evidência |
|---|---|---|
| Schema normalizado | em parte | `products` com 187 colunas, 43 índices, 49 triggers |
| Migrations versionadas e reproduzíveis | em parte | replay = dump-base + migrations recentes, não do zero (`db-schema-drift-check.yml:252-316`); 14 versões com data futura; aplicação direta em produção continua (40 versões em 10/12, allowlist) |
| Índices adequados | em parte | 1.530 índices; 545 sem uso; 17 FKs sem índice; EXPLAIN não auditável |
| FK com ON DELETE/UPDATE explícitos | em parte | ON DELETE em 347/462 (75%); 115 implícitas; ON UPDATE em 2/462 |
| Constraints críticas | em parte | 474 CHECK, 219 UNIQUE; faltam `quotes.client_cnpj`, `orders.quote_id`; 18/50 colunas `status` sem CHECK |
| Tipos corretos | atende | acima |
| Partitioning | em parte | 2 tabelas mensais com manutenção diária (jobs 572, 603; partições até 2027-12 + DEFAULT); `stock_daily_summary` (1,78 GB, 3,8 M linhas, índices > heap) sem partição nem retenção; histórico "arquiva, nunca apaga" no mesmo banco (6,8 GB) |
| Backup com restore testado | não atende | 4.3-N1 |
| Connection pooling | em parte | app via PostgREST (31 conexões `authenticator`), CI via pooler de sessão; 50/90 conexões às 05h30; pooler não auditável; `docs/DB_CONNECTION_POOL.md` é de 24/05 |
| Seed data | não atende | acima |
| Naming | em parte | snake_case (exceção `product_variants.CodigoXbz`); 14 tabelas e 62 colunas em PT entre EN; views `v_` (103) × `vw_` (89); 33 funções `_vN` |
| Views/functions documentadas | em parte | COMMENT: tabelas 99,5%, views 58,9%, funções 62,3%, colunas 20,8% |
| Trigger chains auditadas | não atende | sem mapa nem gate |
| Dead tables/columns | não atende | acima |
| Supabase: gen types no pipeline · pooler · Branching | não · em parte · existe, com falha (ao vivo: `MIGRATIONS_FAILED`) | `supabase/config.toml` só tem `[db]`, `[auth]` e 45 `[functions.*]` |

#### Achados novos

- **N1 — Backup de dados nunca concluiu e nasce com desenho de vazamento.** `db-data-backup.yml` rodou 2 vezes (17/12 e 24/12), falhou as 2 no passo `pg_dump`; 0 artifacts. Quando passar, sobe o dump sem cifra como artifact (`.github/workflows/db-data-backup.yml:162-169`) num repositório público (`visibility: public`, conferido hoje) — artifact de repo público é baixável por qualquer conta GitHub autenticada.
- **N2 — 16 jobs com falha nas últimas 3 execuções (22 de 470 runs).** Erro real em 5: `check-dead-letters-daily` 3/3, `ci-vitality-monitor` 3/3 (secret não autorizado), `refresh-all-materialized-views` 2/3 (timeout 600 s), `seo-recalculate-stale-scores` 2/3, `refresh-mv-product-images-audit` 1/3. Outros 11 com `job startup timeout` em 25/12 03h–05h (171 jobs × `max_worker_processes=6`). `contexto:cron-runs.md`.
- **N3 — CHECK não imutável** `valid_until_not_expired_for_active` usa `CURRENT_DATE`: orçamento enviado e vencido falha em qualquer UPDATE e pode quebrar a carga de um restore (`contexto:tables/public/quotes.md`).
- **N4 —** `stock_daily_summary`: 2 índices de FK sem uso (≈60 MB) e a FK `variant_id` sem índice; CHECKs duplicados em `crm_callback_events`; docs defasados (`supabase/MIGRATIONS_README.md:31` diz "1.564 arquivos").

#### Justificativa da nota

As duas ações de impacto alto andaram: o cron foi corrigido e o ledger está quase reconciliado (1 pendente, 11 em allowlist); o rollback virou regra. O ganho é anulado por backup sem nenhuma execução boa, tipos muito mais defasados e crescimento de objeto morto (29 tabelas sem PK, 38 backups, 545 índices sem uso).

#### Gaps para 10/10 e ações

Gaps: backup restaurável e PITR confirmado; tipos = banco; zero `_bkp` em `public`; índices limpos; cron sem falha; cadeia de triggers mapeada; seed separado.

- **Backup que conclui e não vaza** — A · M · Config — `.github/workflows/db-data-backup.yml`, `docs/db/BACKUP_STATUS.md` — corrigir o passo `pg_dump`; cifrar antes do upload (`age -r "$BACKUP_PUBKEY" -o dump.age dump`) ou gravar em bucket privado; conferir linhas de `quotes`/`products` no restore; dono confirma PITR — aceite: 1 run verde, artifact só cifrado, §1 preenchido.
- **Tipos gerados no CI** — A · B · Config — `regenerate-supabase-types.yml`, `deploy-gates.yml:250` — `schedule` diário e `--live` no gate — aceite: `dim4_types.py` devolve 0 tabela/coluna/função exposta faltando.
- **Tirar backups de `public`** — M · B · Migration — `ALTER TABLE public._bkp_x SET SCHEMA archive; ALTER TABLE archive._bkp_x ENABLE ROW LEVEL SECURITY;` e regra "backup nasce em `archive` com PK" — aceite: lints `no_primary_key`=0 e `rls_disabled`=0.
- **Índices** — M · B · Migration — `CREATE INDEX CONCURRENTLY` nas 17 FKs; `DROP INDEX CONCURRENTLY` nos 19 duplicados e nos 2 de `stock_daily_summary` — aceite: lint `fk_without_index`=0.
- **Crons** — A · B · Migration — corrigir os 5 com erro, espaçar horários, alerta sobre `cron.job_run_details.status='failed'` — aceite: 0 `failed` em 7 dias.
- **`stock_daily_summary`** — M · M · Migration — particionar por mês e definir retenção.
- **CHECK de validade** — M · B · Migration — trocar por trigger `BEFORE INSERT OR UPDATE OF status, valid_until`.
- **`seed.sql` + mapa de triggers de `products`** — B · M · Documentação.

### 5. CI/CD — 4/10 (28/11: 4) · peso ×1

**Veredito.** O bypass de admin saiu do ruleset e surgiu um porteiro de deploy, mas produção continua sem esperar o portão verde, a fila do CI piorou e a suíte completa está num workflow desativado.

**Conferido ao vivo em 25/12.** **Ruleset** "Protect main" (atualizado em 16/12): `bypass_actors: []`, 1 check exigido ("Gate Final - Deploy Ready"), 0 aprovações, revisão de code owner exigida; `.github/required-checks.json` lista 3 checks e diverge do ruleset. Além do ruleset há uma proteção clássica na `main` (`strict: true`, `enforce_admins: true`): a PR só entra se estiver em dia com a `main`, então cada merge obriga as outras PRs abertas a atualizar a branch e rodar o CI de novo, o que alimenta a fila. **Workflows:** 41 ativos e 59 `disabled_manually` entre os 100 primeiros de 116; desativados incluem `ci.yml`, `security.yml`, `ci-security-drift.yml`, `ssot-supabase.yml`, `e2e.yml`, `contract-tests.yml`, `prod-health.yml` e `deployment-failure-alert.yml`. **Deploy Gates em push na `main`**, últimas 100 execuções (14/12 18:25 → 25/12 06:06 UTC): 67 verdes, 29 vermelhas, 2 canceladas, 2 na fila; duração mediana 16 min, p90 145 min, máximo 564 min; 5 falhas seguidas entre 24/12 07:55 e 25/12 00:47; o HEAD auditado seguia na fila uma hora depois do push. **Vercel**, 100 deploys de produção do mesmo período cruzados por commit: de 53 `READY` com gate concluído, 10 são de commits com gate vermelho; no sentido oposto, 20 commits com gate verde terminaram `CANCELED` ou `BLOCKED`. O porteiro da Vercel e o portão do GitHub não andam juntos.

**Risco imediato nº 5 de 28/11 ("o portão de deploy não segura") — PARCIAL.** Existe porteiro (`vercel.json:22` → `scripts/check-vercel-promotion-gate.mjs`), mas ele libera sem veredito nos dois estados mais prováveis logo após o push (`:82` commit sem run; `:92` run em fila) e, quando bloqueia (run em andamento), nada re-promove depois do verde (nenhum workflow dispara deploy da Vercel após o gate: 0 deploy hook; `deploy-vercel.yml` é só manual). Efeito registrado: produção congelada 04→11/12 (`docs/postmortems/POSTMORTEM_2026-12-11_…:5-8`) e 12 deploys cancelados em 23/12 (`script:26`). Drift de edges: redeploy em massa em 01/12 (148 recibos, 111/111 slugs).

Justificativa: houve engenharia nova (porteiro Vercel, ledger de migrations reconciliado, rollback obrigatório), mas o efeito central não foi atingido (produção não espera gate verde), a fila de CI piorou muito (p95 9h16) e dezembro teve 3 paradas originadas no próprio CI/CD. Ao vivo, o ruleset já não tem bypass, mas `ci.yml` e `security.yml` seguem desativados; por isso a nota fica em 4.

#### Achados de 28/11
- **Ruleset só "Gate Final", 0 aprovações, bypass admin; CODEOWNERS = mesma conta** — PARCIAL. Ao vivo: bypass de admin removido (`bypass_actors: []`); seguem 1 check exigido e 0 aprovações. No repo: `.github/required-checks.json:9-23` lista 3 checks (o ruleset tinha 1 em 28/11); CODEOWNERS 57/57 linhas → mesma conta (PERSISTE); `docs/runbooks/HOTFIX_PATH.md:14-15` documenta "merge manual admin".
- **PRs mergeadas com gate vermelho e publicadas** — PERSISTE NA PRÁTICA. Ao vivo: nos últimos 100 pushes na `main` (14–25/12), 29 execuções do Deploy Gates falharam, e 10 desses commits têm deploy de produção `READY` na Vercel.
- **Vercel publica ~30 s após o merge** — PARCIAL (ver o parágrafo do porteiro, acima). `GATE_VERCEL_FORCE` (`script:128`) é escape sem registro em runbook.
- **Deploy Gates 55% verde; mediana 21 min, p90 70 min** — PIOROU (métrica do próprio repo, semana 08–15/12, `docs/ci/METRICAS_SEMANAIS.md:11-18,69`): 500 runs, 32 falhas, **444 cancelados (89%)**, p95(30d) **556 min**; repo inteiro 4.321 runs/7d, 3.122 cancelados (72%). Causa E40 melhorou: 1 migration do repo sem aplicar (era 107) — `mig_pending.py`.
- **Gate 2 roda 69 de ~1.989** — PERSISTE: 69 (+1 `webhook-scenario-matrix`) de **2.318** arquivos vitest em `src`+`tests` (3,0%) — `package.json:110`, `deploy-gates.yml:564-572`. `nightly-full.yml:73` roda `test:ci-core:coverage` (3 arquivos). Suíte inteira só em `ci.yml:144` e `ci-security-drift.yml:134` (ambos `disabled_manually`, conferido ao vivo).
- **57 de 89 workflows desativados** — PERSISTE. Ao vivo: 59 `disabled_manually` e 41 ativos entre os 100 primeiros de 116 registrados; nada foi removido: **94 arquivos** hoje (+5). O repo registra "Workflows ativos: 50" (`METRICAS_SEMANAIS.md:11`) e "63 de 111 `disabled_manually`", incl. `ci.yml`, `security.yml` (`docs/pendencias/_p1-revalidado-2026-12-02.md:2085`). `ci.yml`, `security.yml`, `prod-health.yml`, `deployment-failure-alert.yml` continuam no repo.

#### Anatomia medida
- 94 workflows: 52 gate/teste (20 `e2e*`), 14 segurança/governança, 12 monitor/drift/relatório, 9 housekeeping/backup/contexto, 7 deploy/release/DB. Gatilhos: 24 `pull_request`, 44 `push`, 40 `schedule`, 11 só-dispatch, 4 `workflow_call`.
- Em PR (24): bundle-size-report, ci, codeql, contract-tests, cross-reference-issues, deploy-gates, drafts-index-check, e2e-critical-flows, edge-functions-deno-tests, edge-functions-drift-check (paths), edge-integration-all, magazine-mutation, magazine-unit-tests, p0-suites, pdf-quality, personalization-trace-diagnostics, pr-size-guard, required-checks-guard, security, sentinel-self-test, ssot-supabase, static-checks, supabase-security-gate, ts-unused-ratchet.
- Gate Final (`deploy-gates.yml:1005-1122`) agrega: SSOT, npm audit, dependency-review, lint+tsc (+15 sub-gates), unit, PG17 integridade, E2E smoke, SEO, RPC restore-cart, RLS sensível, build+bundle, E40 schema drift, gitleaks. Lighthouse é opcional (`:732`).
- Higiene: 377/377 `uses:` fixados por SHA; `permissions:` no topo em 94/94; 0 `pull_request_target`; campos não confiáveis só via `env:`; forks sem segredo (`:581-583`, `:968-971`).

#### Checklist
- Build automatizado — atende (`:842-927`, SBOM).
- Lint+format — em parte: lint baseline sim; `format:check` só no lint-staged, 0 ocorrências em workflows.
- Testes — em parte (3% da suíte no gate).
- Type check — atende para `src`; `api/*.ts` fora (`tsconfig.app.json:30-32`).
- Security scan — atende (gitleaks, CodeQL, dependency-review, npm audit).
- Preview/staging por PR — não atende: `vercel.json:4-19` desliga 15 padrões (`claude/**`…); o Supabase Branching existe no projeto, mas em `MIGRATIONS_FAILED` (ao vivo) e sem uso nos workflows (0 ocorrências).
- Deploy com approval gate — em parte: edge com `environment: production` (`deploy-edge-functions.yml:205`); **migration sem aprovação** (`db-apply-migration.yml:8-11,136`); front ver o parágrafo do porteiro, acima.
- Rollback — em parte (`HOTFIX_PATH.md`; `deploy-vercel.yml:94-196` só no fallback manual).
- SemVer+changelog — atende: release-please 1.25.0→1.29.1 (6 releases desde 28/11; última 14/12).
- Cache — atende (`setup-node-ci/action.yml:38-40`, cache Playwright).
- Notificação de falha — não atende: só issue (`ci-issue`, 9 workflows); Slack opcional em 2 workflows e o repo registra "nenhum secret de alerta" (`_p1-revalidado:2169`); 0 WhatsApp/e-mail/Resend/Evolution.
- Branch protection — em parte. Ao vivo: ruleset "Protect main" sem bypass, 1 check exigido, 0 aprovações, revisão de code owner exigida; `docs/BRANCH_PROTECTION.md:25,35-39` descreve outro repo e outros checks.

#### Achados novos
- **E14 trata não-doc como docs-only**: filtro `code` (`deploy-gates.yml:99-123`) não inclui `api/**`, `vercel.json`, `index.html`, `public/**`, `cloudflare-workers/**`, `.gitleaks.toml`, `.github/{required-checks.json,CODEOWNERS,dependabot.yml}` → PR só nesses arquivos passa com lint/tsc/testes/build pulados (`:127-128`).
- **DDL em produção sem clique humano** (decisão do dono de 14/11, `db-apply-migration.yml:8-11`); `approved_by` é texto livre (`:29-31`).
- **Segredos de produção em workflows de PR** (branches internas): `SUPABASE_SERVICE_ROLE_KEY` (ci, deploy-gates, magazine-unit-tests), `SUPABASE_ACCESS_TOKEN` (deploy-gates, drift-check, supabase-security-gate), `PG*` (drafts-index-check). Um PR que edite o workflow exfiltra.
- **Paradas**: CI morta ~7 h em 01–02/12 (`POSTMORTEM_2026-12-02…`), produção congelada 7 dias, 12 deploys cancelados em 23/12 (sem postmortem).
- `required-checks.json:15-18` declara CodeQL required, mas `codeql.yml:6-12` tem filtro de paths → ao vivo, o ruleset exige só o Gate Final: o JSON diverge do ruleset.
- Recibos por PR não fecham: 19 PRs `e15-receipt-*` conflitando entre si (`docs/agentes/resgates/2026-12-17-…:34-40`); ledger de edges parado em 08/12.
- `gitleaks` baixado sem checksum (`deploy-gates.yml:990-995`).

#### Gaps para 10/10 e ações
- **Promover só com gate verde** — A · M · Config/CI · `vercel.json`, `check-vercel-promotion-gate.mjs`, novo `promote-on-green.yml` · main nunca auto-promove; workflow promove o SHA aprovado:
  ```yaml
  on: {workflow_run: {workflows: ['Deploy Gates'], types: [completed], branches: [main]}}
  jobs:
    promote:
      if: github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push'
      environment: production
      steps: [{run: 'vercel deploy --prod  # checkout em head_sha'}]
  ```
  remover os ramos `:82` e `:92` · aceite: 0 Production de SHA sem Gate Final success em 7 dias.
- **Fechar o furo E14** — A · B · CI · `deploy-gates.yml:99-131` · inverter o filtro (opção `predicate-quantifier` do `dorny/paths-filter`, conferida na doc da action):
  ```yaml
  with:
    predicate-quantifier: 'every'
    filters: |
      nao_docs:
        - '**'
        - '!**/*.md'
        - '!docs/**'
  # docs_only = PR && steps.filter.outputs.nao_docs == 'false'
  ```
  e incluir `api/` no tsc/eslint · aceite: PR só em `vercel.json` roda Gates 1/2/6.
- **Pré-condição automática para DDL + segredos fora de PR** — A · B · Config · `db-apply-migration.yml`, environments · aplicar só se a versão está em `main` com Gate Final verde; mover service_role/access token/PG* para environment protegido · aceite: workflow de PR não enxerga os 3 segredos.
- **Capacidade de CI** — A · M · Config · apagar workflows desativados, reduzir fan-out (24 em PR, 44 em push) · aceite: Deploy Gates p95 ≤ 30 min, cancelados < 20%.
- **Suíte inteira em shards + `format:check`** — M · M · CI · `nightly-full.yml:73`, Gate 1 · `vitest run --shard=${{matrix.shard}}/8` · aceite: 2.318 arquivos/dia.
- **Alerta no celular** — A · B · Config · `.github/actions/ci-issue/action.yml` · passo Resend/Evolution em uptime, deploy e gate de main · aceite: falha simulada chega em < 5 min.

### 6. Data integrity — 6,5/10 (28/11: 5) · peso ×3

**Veredito.** Seis dos nove achados de 28/11 fechados com prova no retrato de produção (histórico de preço, subtotal do pedido, conversão restrita, auditoria de papéis, callback reaplicado, máquina de estados). Seguram a nota: escrita direta que contorna a conferência de preço, delete físico ainda possível, número de pedido frágil, monitor de dead-letter quebrado e auditoria que falha calada.

**Nota do consolidado.** A análise isolada desta dimensão sugeria 7. O consolidado fica em 6,5 porque os furos de escrita direta achados nas dimensões 11 e 19 (`UPDATE quotes SET total = …` persiste; `personalization_cost` negativo; INSERT direto em `quote_items` sem conferência de preço) são falhas de integridade de valor monetário.

#### Achados de 28/11

| Achado | Hoje | Situação | Evidência |
|---|---|---|---|
| `create/update_quote_transactional` com versão | `FOR UPDATE`, `_expected_version` obrigatório para autenticado, erro 40001, preço conferido no servidor (`fn_quote_assert_server_price`) | MANTIDO, melhorou | `contexto:functions/public/update_quote_transactional__0b8a7680bd933e19.sql:47-63` |
| `fn_log_price_change` = `RETURN NEW` | grava `price_history` para `sale_price` e `cost_price` (`AFTER UPDATE OF sale_price, cost_price ON products`); ~4.236 linhas (data da última: NÃO VERIFICÁVEL) | CORRIGIDO | `contexto:functions/public/fn_log_price_change__12ae32cb1ec02d01.sql`; `supabase/migrations/20261201000849_price_history_trigger_and_read_access.sql` |
| CHECK de `order_items` ≠ trigger | mesma fórmula nos dois (qtd×preço + personalização − desconto) | CORRIGIDO | `contexto:tables/public/order_items.md:49`; `supabase/migrations/20261130020002_fix_order_items_subtotal_check.sql` |
| `convert_quote_to_order` por authenticated | só `service_role`; decisão de 13/12: pedido nasce no Promo Champions | CORRIGIDO (por restrição) | `contexto:functions.md:176`; `src/services/quoteLifecycleService.ts:35-38` |
| `user_roles` sem auditoria | `trg_user_roles_audit` (I/U/D) → `admin_audit_log` | CORRIGIDO | `supabase/migrations/20261201050003_restore_user_roles_audit_trigger.sql` |
| `receive-crm-callback` perde evento com erro | reenvio com `result='error'` é reaplicado | CORRIGIDO | `supabase/functions/receive-crm-callback/index.ts:249-279` |
| Máquina de estados só approved/converted | matriz dos 10 status em `trg_quotes_assert_status_transition` | CORRIGIDO | `supabase/migrations/20261203190000_quotes_status_transitions_guard.sql` |
| Orçamento apagado em cascata | approved/converted bloqueados; cancelar = `soft_delete_quote`; demais status ainda apagáveis por admin da organização, com cascata em 6 tabelas; sem `deleted_at` | PARCIAL | `supabase/migrations/20261201050005_quotes_block_delete_approved_converted.sql`; `src/services/quoteService.ts:485` |
| `quotes.client_cnpj` sem CHECK | sem CHECK (`suppliers`, `supplier_branches`, `issuer_companies` têm) | PERSISTE | `contexto:tables/public/quotes.md` |

#### Checklist

| Item | Veredito | Evidência |
|---|---|---|
| Transações atômicas | atende | 7 RPCs `*_transactional` em plpgsql |
| Idempotência | em parte | kit: `request_id` + advisory lock + hash (`kit_quote_requests`); callback: UNIQUE `(external_quote_id,event_type,occurred_at)`; webhook-inbound: UNIQUE `(endpoint_id,idempotency_key)`; nonces: UNIQUE. Falta em `create_quote_transactional`; `docs/IDEMPOTENCY_MANIFESTO.md:24` mantém "demais edges: pendente" desde 11/10 |
| Validação server-side | em parte | RPC confere preço, variante ativa, URLs; `quotes` ainda aceita UPDATE/DELETE direto, protegido só por triggers |
| Consistência por FK | em parte | 199 de 590 colunas uuid `*_id` sem FK (34%): `orders.quote_id`, `quotes.converted_to_order_id`, `order_items.quote_item_id`, `crm_deals.*`; `client_id`/`contact_id` (CRM externo) entram sem validação nem espelho — a consistência é só o snapshot de nome/e-mail/CNPJ |
| Soft/hard delete | em parte | política só para tabelas novas (`docs/db/POLITICA_SOFT_DELETE.md`; 563 isentas em `.soft-delete-baseline.json`); 20 de 435 tabelas com `deleted_at`/`archived_at` |
| Concorrência | em parte | `version` em 8 tabelas; `FOR UPDATE` em 42 funções; advisory lock em 34 |
| Deduplicação na ingestão | atende | UNIQUE natural em bronze (`supplier_id,supplier_sku`), silver (`supplier_id,supplier_reference`), gold (`sku`; `variant_id,supplier_id`); `ON CONFLICT` em 144 funções |
| Sanitização | em parte | RPC valida tipo e tamanho; HTML/XSS fora deste escopo |
| Encoding UTF-8 | em parte | 6.3-N2 |
| NULL com regra | em parte | 57% das colunas anuláveis; `quotes.status/total/created_at`, `orders.status/seller_id`, `order_items.order_id` anuláveis; 110/318 `created_at` anuláveis |
| Audit log (LGPD) | em parte | `fn_audit_row_change` em 7 tabelas (quotes, quote_items, orders, profiles, discount_approval_requests, seller_carts, suppliers) com PII redigida; sem trilha em `order_items`, `custom_kits`, `markup_configurations` |

#### Achados novos

- **N1 — Monitor de dead-letter do CRM quebrado.** `fn_check_dead_letters` filtra por `created_at`, coluna que não existe em `crm_callback_events` (é `received_at`); job 533 falha 3/3. O corpo vem de `supabase/migrations/20260707113531_205c38da-b21e-455b-bf0a-fe762e894e57.sql:24`. Evento com `result='error'` não gera alerta.
- **N2 — Texto corrompido em RPC de produção.** `update_quote_transactional` tem U+FFFD em 4 mensagens ("Or�amento n�o encontrado", "Conflito de vers�o"); vai para a tela e para `quote_history.description`. Origem: `supabase/migrations/20261223090000_rpc_quote_grava_estimated_delivery_days.sql:334,339,553,566`. Também em `fn_revoke_sessions_on_deactivate` e em 3 comentários de `quotes`. O gate não olha `.sql` (`scripts/check-mojibake.mjs:21`).
- **N3 — Número de pedido por `count(*)+1`**, sem lock e SECURITY INVOKER: colide no UNIQUE após qualquer exclusão ou inserção concorrente (`contexto:functions/public/generate_order_number_v5__12ae32cb1ec02d01.sql`). O de orçamento usa MAX+1 com advisory lock (bom), mas reaproveita número se o último for apagado.
- **N4 —** `orders.quote_id` sem FK nem UNIQUE; `convert_quote_to_order` checa duplicidade sem `FOR UPDATE`.
- **N5 — Auditoria falha em silêncio:** `fn_audit_row_change` e `audit_user_role_changes` terminam em `EXCEPTION WHEN OTHERS → WARNING`; com ator nulo o evento é atribuído ao dono da linha. Qualquer autenticado insere linha própria em `admin_audit_log` (policy `admin_audit_log_insert_self`).
- **N6 —** callback: insert otimista `applied` e RPC de efeito não são atômicos (`index.ts:236-246` e `:308`); queda entre os dois vira `duplicate_ignored`.
- **N7 —** `price_history.variant_id ON DELETE CASCADE` apaga a trilha junto com a variante; faixas `cost_price_1..5` sem trilha.

#### Justificativa da nota

Seis dos nove achados de 28/11 fecharam com prova no retrato de produção: preço, papéis, subtotal, conversão, estados, callback. Seguram a nota o delete físico ainda possível, referências sem FK, número de pedido frágil, monitor de dead-letter quebrado e auditoria que falha calada.

#### Gaps para 10/10 e ações

Gaps: FK/CHECK nas referências de negócio; soft delete único; idempotência na criação de orçamento; auditoria sem lacuna; encoding limpo; dead-letter monitorado.

- **Consertar o monitor de dead-letter** — A · B · Migration — `fn_check_dead_letters`: `created_at` → `received_at`, chamar via `fn_cron_safe_run` — aceite: job 533 `succeeded` e alerta com 1 evento `error` forçado.
- **Número de pedido e vínculo com orçamento** — A · B · Migration — `CREATE SEQUENCE orders_number_seq; … 'PED-'||to_char(now(),'YY')||'-'||lpad(nextval('orders_number_seq')::text,4,'0')`; `CREATE UNIQUE INDEX CONCURRENTLY uq_orders_quote ON orders(quote_id) WHERE quote_id IS NOT NULL;` e FK `ON DELETE RESTRICT` — aceite: duas conversões simultâneas, uma falha com 23505.
- **Regravar a RPC em UTF-8 e ampliar o gate** — M · B · Migration + Código — `update_quote_transactional`, `scripts/check-mojibake.mjs` (incluir `.sql` e `\uFFFD`), corrigir `quote_history.description` — aceite: `grep -rP '\x{FFFD}'` = 0 no retrato e no repo.
- **Fechar o delete físico de orçamento** — M · B · Migration — remover a policy `org_admins_delete_quotes`; tela usa `soft_delete_quote` — aceite: DELETE por admin devolve 0 linhas.
- **Idempotência em `create_quote_transactional`** — M · M · Migration + Código — parâmetro `_request_id` com o padrão de `create_kit_quote_transactional` — aceite: duplo envio devolve o mesmo `id`.
- **`client_cnpj`** — M · B · Migration — normalizar para dígitos e `CHECK (client_cnpj IS NULL OR client_cnpj ~ '^\d{14}$') NOT VALID` + `VALIDATE`.
- **Auditoria sem lacuna** — M · B · Migration — falha grava em tabela de falhas, ator nulo vira UUID sentinela; ligar trigger em `order_items`, `custom_kits`, `markup_configurations`.
- **Callback atômico** — M · M · Migration + Código — uma RPC faz insert e efeito na mesma transação.

**Não verificado:** data da última linha de `price_history`, CNPJs com máscara e orçamentos já apagados (precisam de SELECT ao vivo); PITR, pooler e branches (Management API desligada no retrato); causa exata da falha do `pg_dump` (o log lido mostra só o encerramento do contêiner).

### 7. Documentação — 4,5/10 (28/11: 5) · peso ×1

**Veredito.** A documentação cresceu (1.527 → 1.762 arquivos `.md`), mas os documentos de entrada (README, onboarding, deploy, paridade de ambientes) estão errados e contradizem o `AGENTS.md`. A branch `contexto` segue sendo a melhor fonte viva.

#### Achados de 28/11
- **1.527 `.md` dispersos — PIOROU:** 1.762 (`git ls-files '*.md' | wc -l`). `docs/` 649 (era 549), `analise-prs` 608 + `analise-branches` 219 = 827 (era 707), `qa` 61, `recovery` 61, raiz 17 (era 16). Nada foi para branch `archive`; existe `docs/arquivo/` (92) dentro da main. "Sem alteração desde 01/10": NÃO VERIFICÁVEL (clone raso); por data no nome, 386 datados, 212 de 09/2026 ou antes.
- **`ENVIRONMENTS_PARITY.md` Node 20 — PERSISTE:** `docs/ENVIRONMENTS_PARITY.md:3,20,26` (rev. 25/05, "Node.js 20 LTS") × `.nvmrc` 22.22.1 e `package.json:468`; ainda descreve staging por preview, desligado para 15 padrões de branch (`vercel.json:3-20`).
- **`DISASTER_RECOVERY.md` PITR desconhecido — PERSISTE:** `docs/DISASTER_RECOVERY.md:20`; `contexto:supabase/project-config.md` = "Management API desabilitada".
- **OpenAPI 10 de 112 — PERSISTE:** `docs/openapi/edges-publicas.yaml` (10 paths) × 112 edges com `index.ts` (113 diretórios contando `tests/`). Fora: `quote-sync-promo-champions`, `webhook-dispatcher`. Sem validação em CI.
- **Branch `contexto` horária — MANTIDO:** índice de 25/12 05:21 UTC; 438 de 462 tabelas `public` comentadas (94,8%); colunas 1.192 de 8.545 (13,9%).

#### Checklist
- **README — atende em parte.** 841 linhas; contribuição em `CONTRIBUTING.md`. Defasado: `README.md:91` (Node 20.20.2 "fixado em .nvmrc"), `:463` (Bitrix24), `:492-501` (deploy "Lovable Cloud", produção `…lovable.app`), `:426,441` (3.147 migrations/112 edges × 3.441/113), `:533-536` (métricas de 22/05: 82 edges). `npm run docs:counts:check` falha hoje; o gate só roda em PR que toca `.md` (`.github/workflows/ssot-supabase.yml:3-20,69`).
- **OpenAPI — não atende** (9%).
- **ADRs — atende em parte.** 11 em `docs/adr` (0001–0010 + `ADR-001-…` repetindo o tema do 0007); último de 02/10. Sem ADR para saída do Bitrix24, CRM interno, contrato com Champions, ingestão em pg_cron. `docs/architecture` (9) e `docs/arquitetura` (4) não são ADRs: duas pastas, mesmo assunto.
- **Comentários de "porquê" — atende** (`api/monitoring.ts:1-56`, funções SQL com `fix_version`).
- **ER — atende em parte.** Sem diagrama: `contexto:supabase/relationships.md` termina em "Diagrama omitido: mais de 120 tabelas" (o README do retrato promete Mermaid). `docs/SCHEMA_REFERENCE.md` é de 16/09 (383 tabelas × 462).
- **Dicionário — atende em parte.** `docs/DATA_DICTIONARY.md` com banner "DESATUALIZADO" (63 tabelas, 17/04); fonte viva = `contexto:supabase/tables/`.
- **Runbook — atende em parte.** `docs/runbooks` (9), `docs/RUNBOOKS` (3), `RUNBOOK.md` (25/05), `ONCALL.md` (19/10).
- **Onboarding — não atende.** `docs/ONBOARDING.md:9` clona `adm01-debug/Promo_Gifts.git`; `:37` "Node 20+"; `:49` ".env gerado pelo Lovable Cloud"; `:60` `mem://index.md`; `:61` "50 funções"; `:91` "Supabase dashboard: não tem". Contradiz `AGENTS.md` e não cita a branch `contexto`.
- **CHANGELOG — atende.** release-please, 1.29.1 em 14/12; entradas repetidas entre versões (linhas 1065 e 1346).
- **Integrações — atende em parte.** `docs/integracoes/BITRIX24-SUBSTITUICAO.md` (21/12, bom); `docs/promo-champions/README.md` com banner "porta antiga"; `docs/suppliers/` (5). `docs/estado/11_INTEGRACOES.md` (16/08) ainda descreve `quote-sync`.

#### Achados novos
- `docs/DEPLOYMENT.md:73,130` (rev. 22/05): "Produção real: Lovable; Vercel = staging" — o oposto de `AGENTS.md`.
- `docs/ARQUITETURA_ECOSSISTEMA_PROMO.md:43-47`: diz envelope HMAC para `receive-quote-sync`; o código usa `x-api-key` para `receive-quote-webhook` (`quote-sync-promo-champions/index.ts:9-11`).
- `docs/INDEX.md` (índice canônico, 02/10) não aponta para a branch `contexto`, onboarding, runbooks, ADRs, `docs/reports/` nem para a auditoria de 28/11; link `db/MIGRATIONS_SYNC_LOG.md` quebrado.
- Pastas duplicadas persistem: `docs/INCIDENTS` (2) × `docs/incidents` (1, arquivo idêntico); `docs/RUNBOOKS` × `docs/runbooks` (`CF_RECONCILIATION.md` diferente nas duas); `docs/audit` (4) × `docs/audits` (14) × `docs/auditoria` × `/audit` (7) × `/auditoria-supabase` (39). Em disco sem distinção de caixa as duas primeiras colidem.
- `docs/OBSERVABILITY_SLOS.md:20-21` cita edges removidas.

#### Gaps para 10/10
Documentos de entrada verdadeiros; uma pasta por assunto; OpenAPI das edges de terceiros; ER navegável; ADR das decisões de 2026-H2; índice único que leve à branch `contexto`.

#### Ações
- **Corrigir os 5 documentos de entrada** — Impacto A · Esforço B · Documentação · `README.md`, `docs/ONBOARDING.md`, `docs/DEPLOYMENT.md`, `docs/ENVIRONMENTS_PARITY.md`, `docs/ARQUITETURA_ECOSSISTEMA_PROMO.md` · trocar Lovable→Vercel, Node 20→`.nvmrc`, repo, tirar Bitrix, apontar para `contexto` · aceite: `rg -i 'lovable cloud|Node(\.js)? 20|Promo_Gifts\.git' README.md docs/ONBOARDING.md docs/DEPLOYMENT.md docs/ENVIRONMENTS_PARITY.md` vazio.
- **Gate de contagens em toda PR** — M · B · Config · `.github/workflows/ssot-supabase.yml` · tirar o filtro de paths do passo `docs:counts:check` (ou rodar `docs:counts` no release-please) · aceite: check verde na main.
- **Unificar pastas e arquivar** — A · M · Processo · `docs/INCIDENTS`→`incidents`, `RUNBOOKS`→`runbooks`, `audit*`→`audits`; `analise-*`, `qa/`, `recovery/`, relatórios da raiz → branch `archive` · aceite: raiz ≤6 `.md`, 0 pares que diferem só por caixa.
- **OpenAPI de terceiros + teste de contrato** — M · M · Documentação/Código · `docs/openapi/`, `scripts/` · cobrir `quote-sync-promo-champions`, `receive-crm-callback`, `webhook-inbound`, `product-webhook`, `webhook-dispatcher`; script que falha se path não existir em `supabase/functions` · aceite: gate no CI.
- **Registrar a auditoria no índice** — B · B · Documentação · `docs/reports/README.md` · linhas para 02/10, 14/11, 28/11 e r4.
- **ER por domínio no produtor do retrato** — B · M · Código · `scripts/supabase_snapshot/snapshot.py` · um Mermaid por domínio.
- **3 ADRs** (saída do Bitrix24; Champions por `x-api-key` + callback; ingestão em pg_cron) — M · B · Documentação.

### 8. Infraestrutura / DevOps — 4/10 (28/11: 4) · peso ×1

**Veredito.** Continua existindo só produção. O backup de dados criado em dezembro nunca concluiu e, do jeito que está desenhado, publicaria o dump sem cifra. PITR, DR testado e IaC do worker seguem ausentes; o monitor de disponibilidade roda dentro do GitHub e falha.

**Conferido ao vivo em 25/12.** Vercel: proteção por login desligada no projeto (o incidente de dezembro está corrigido); projeto em Node 24.x contra `.nvmrc` 22.22.1; Web Analytics nunca habilitado; funções na região `iad1`. A integração Supabase × Vercel cria variáveis de preview por branch (36 em 3 branches, incluindo chave de serviço e senha do banco das branches de preview). Nomes das variáveis de produção vieram truncados pelo conector: NÃO AUDITÁVEL. Supabase Branching: há branches de preview com projeto ativo e migrations em falha (PRs #5800 e #5573); vale conferir se geram cobrança.

Justificativa: surgiu backup de dados com teste de restore, mas ele sobe o dump sem cifra como artifact de repositório público e não tinha rodado até 15/12; PITR, staging, DR testado e IaC do worker seguem ausentes, e o uptime degradou.

#### Achados de 28/11
- **`config.toml` 43 blocos/36 `verify_jwt=false`; sem Terraform/`wrangler.toml`** — PERSISTE: 45 blocos, 37 `false`, 8 `true`; 0 `wrangler.*`/`*.tf`/Dockerfile; worker publicado "CF Dashboard > colar código" (`cloudflare-workers/og-meta-bot.js:4`).
- **Só produção** — PERSISTE: "Não há staging real" (`security-definer-acl-multi-env.yml:13-14`); E2E do gate usa o Supabase de produção (`deploy-gates.yml:695`).
- **Sem dump de dados; PITR desconhecido; drill aberto** — PARCIAL: `db-data-backup.yml` (semanal `:35`; `pg_dump` de 9 schemas; `pg_restore` em PG17 efêmero). Limites: artifact de 30 dias no próprio GitHub (`:161-169`), sem cifra; "sem run" em 15/12 (`METRICAS_SEMANAIS.md:29,99`); validação = "≥ 1 tabela" (`:147-158`); RPO 7 dias; sem auth/storage/vault/cron. PITR "status desconhecido" (`docs/DISASTER_RECOVERY.md:20`; `docs/db/BACKUP_STATUS.md:7-15`, caixas vazias). Drill: só lembrete, sem evidência de execução.
- **Uptime 381/381 a cada 30 min, dentro do GitHub** — PIOROU: 53 runs em 7 dias (esperado 336), 13 falhas (25%), p95 32m50s (`METRICAS_SEMANAIS.md:72`); mudo por ~7 h em 01–02/12. `api/health.ts`, `api/ready.ts` (auth + PostgREST, timeout 3 s) e edge `health-check` existem.
- **Snapshot sem Management API** — PERSISTE por decisão documentada (`contexto:supabase/project-config.md:3`; `contexto.yml:20-22`).

#### Checklist
- IaC — em parte (`config.toml`, `vercel.json`); worker, segredos e config de projeto Vercel/Supabase fora do repo.
- Ambientes isolados — não atende.
- Secrets — em parte: `docs/ci/SEGREDOS.md` (215 linhas, Gate 1.14; "última atualização 2026-11-09" `:10`), `.env.example` sem valor real, `.env.production` só flag pública; rotação declarada sem evidência; segredos de edge só no painel (`DISASTER_RECOVERY.md:25-26`).
- DNS/SSL — NÃO AUDITÁVEL (Vercel); HSTS preload em `vercel.json:114-115`.
- CDN — atende (Vercel + cache imutável; Cloudflare Images em 17 arquivos).
- Sizing — em parte: banco 6,7 GB, `max_connections` 90 (`inventario/estado/banco.json`, 21/12).
- DR documentado e testado — não atende (doc de 02/10; RTO de banco "a definir" `:70-71`).
- Health checks — atende.
- Imagem base — n/a (sem container próprio; CI usa `postgres:17` por tag).
- DB não público — NÃO AUDITÁVEL; indício: runners do GitHub conectam por `PGHOST`+senha (pooler na internet). Restrições de rede: NÃO AUDITÁVEL.
- Backup off-site — não atende.

#### Achados novos
- **Dump de produção em artifact de repo público (P0)**: o workflow declara o repo público (`db-data-backup.yml:20`) e publica o `.dump` do schema `public`, que contém `integration_credentials`, `mcp_api_keys`, `profiles`, `companies`, `quotes` (`contexto:supabase/tables/public/`). Em repo público, artifact do Actions fica acessível a qualquer conta GitHub autenticada (regra geral da plataforma — validar ao vivo). Precedente: senha E2E em artifact público (`docs/pendencias/_ordem.md:23`). Ao vivo: 2 execuções (17/12 e 24/12), as duas falharam no `pg_dump`; 0 artifacts.
- **Config da Vercel fora do repo derrubou o site**: `ssoProtection=all` mandava cliente para login da Vercel; ação 4 do postmortem (check periódico) "a definir"; `grep ssoProtection scripts .github` = 0.
- **Monitor externo da CI nunca funcionou**: cron 765 falha toda hora, "Nome de secret nao autorizado: CI_VITALITY_SECRET" (`contexto:supabase/cron-runs.md:1467-1473`); 0 linhas em `ci_vitality_snapshots`/`alerts` (`stats.md:406,464`); edge sem deploy (`banco.json`).
- **Docs de ambiente contraditórios**: `ENVIRONMENTS_PARITY.md:3,20,26` (25/05, Node 20) × `.nvmrc` 22.22.1; `docs/DEPLOYMENT.md:73-75` (produção "Lovable", outro projeto Vercel); `DISASTER_RECOVERY.md:69` (uptime 15 min) × `uptime-monitor.yml:16`; `AGENTS.md:127` (contexto 10 min) × `contexto.yml:52` (horário).

#### Gaps e ações
- **Tirar o dump do artifact** — A · B · CI · `db-data-backup.yml:161-169` ·
  ```yaml
  - run: |
      age -r "$BACKUP_AGE_RECIPIENT" -o "$FILE.age" "$FILE" && shred -u "$FILE"
      aws s3 cp "$FILE.age" "s3://$R2_BUCKET/pg/" --endpoint-url "$R2_ENDPOINT"
  ```
  apagar artifacts `db-data-backup-*`; diário; 30 dias + 12 mensais · aceite: 0 artifact com dump; restore do `.age` validado no job.
- **PITR, RPO e RTO** — A · B · Config/Doc · `BACKUP_STATUS.md §1`, `DISASTER_RECOVERY.md §2/§4` · aceite: campos com data e evidência.
- **Uptime externo + consertar cron 765** — A · B · Config/Migration · monitor fora do GitHub em `/api/ready` (1–5 min, WhatsApp/e-mail); incluir `CI_VITALITY_SECRET` na allowlist de `get_edge_function_secret` e publicar a edge · aceite: queda simulada alerta < 5 min; cron `succeeded`.
- **Drill de restore trimestral** — M · M · Processo · `docs/dr/DRILL-2027-Q1.md` com tempo medido.
- **Staging** — M · M/A · Config · Supabase Branching ou projeto próprio; tirar `claude/**` de `deploymentEnabled`; E2E contra staging (custo: decisão do dono).
- **IaC do que falta** — M · B · Código · `cloudflare-workers/wrangler.toml` + deploy por workflow; `scripts/check-vercel-project-config.mjs` agendado · aceite: falha se `ssoProtection` cobrir produção.

### 9. Logging / Monitoring — 5/10 (28/11: 5) · peso ×1

**Veredito.** Logger do front bem adotado e `log-safety` agora mascara e-mail, CPF, telefone e JWT. Nas edges, só 38 de 112 usam o logger estruturado, e nenhum alerta chega a uma pessoa: tudo vira issue no GitHub.

**Conferido ao vivo em 25/12.** Os dois monitores criados em dezembro (dead-letter do CRM, job 533; vitalidade da CI, job 765) falham em toda execução registrada no retrato. No n8n, 143 de 143 workflows ativos estão sem workflow de erro.

#### Achados de 28/11
- **Logger do front (754 usos, 4 `console.log`) — MANTIDO:** 832 chamadas `logger.*` em 321 arquivos; `console.log(` fora de teste: 3 reais (`src/utils/performance-budget.ts:36`, `src/lib/notifications-metrics.ts:188`, `src/lib/telemetry/structuredLogger.ts:85`); gate `check-console-baseline.mjs`: 0 regressões.
- **Edges: logger 37/112, request-id 48 — PERSISTE:** 38/112 e 47/112; 62 edges sem nenhum dos dois. `console.log` 90 e `console.*` 300 nos `index.ts` (129/407 contando testes; base 111/383, método não documentado).
- **`log-safety.ts` sem máscara de e-mail/CPF/telefone/token — CORRIGIDO em parte:** `supabase/functions/_shared/log-safety.ts:6-12` mascara e-mail, CPF, telefone, JWT, Bearer, ref do Supabase e segredo em query string; testes em `_shared/structured-logger.test.ts:45-140`. Falta token no caminho da URL (webhook Bitrix, ainda lido em `_shared/connection-test-runner.ts:311-317`).
- **Alertas só por issue — PERSISTE:** `ci-issue` em 9 de 94 workflows; Slack opcional em 2 (`prod-health.yml:161-173`, `branch-protection-sentinel.yml:230-245`); zero WhatsApp/e-mail em `.github/`; alertas do banco = `RAISE WARNING` + `workspace_notifications`. Issues #1862/#1867: NÃO VERIFICÁVEL; `docs/pendencias/itens-2026-12-14.csv:165,175,204` registram "alertas não chegam a ninguém".
- **n8n sem tratamento de erro — NÃO AUDITÁVEL daqui.** **Retenção de log da Vercel — NÃO VERIFICÁVEL**; `docs/OBSERVABILITY.md:132` admite ≤7 dias no Supabase, sem drain.

#### Checklist
- **JSON estruturado — atende em parte:** edge emite `ts, level, fn, request_id, event, elapsed_ms, method, path` (`structured-logger.ts:103-110`), sem `user_id` padrão; no front há dois loggers (`logger` em 321 arquivos, sem request_id × `createClientLogger` em 40).
- **Correlação — atende em parte:** `src/integrations/supabase/client.ts:121-140` injeta `X-Request-Id` em toda chamada `/functions/v1/`; 47 edges leem; gate de propagação OK para 17 críticas; no banco só 14 tabelas têm `request_id`; chamadas `/rest/v1` (maioria do app) sem id.
- **Níveis — atende em parte:** em produção o front só emite `error` (`logger.ts:82-113`); `createClientLogger.info` usa `console.log` (`structuredLogger.ts:85`), removido no build (`vite.config.ts:62`).
- **Retenção — atende nas tabelas:** `frontend_telemetry` 30 d (job 617); `login_attempts` 90 d (job 210); `bot_detection_log` 90 d e `admin_audit_log` sem expurgo por idade, salvo `client_error` 7 d (job 550); `app_vitals` 30 d; `cron.job_run_details` 14 d. Jobs 617 e 550 `succeeded` nas 3 últimas execuções (`contexto:supabase/cron-runs.md`).
- **Dashboards — atende:** `/admin/observabilidade`, `/telemetria`, `/status`, `/alertas`, `/infra-ops` (`src/routes/admin-routes.tsx:129-203`).
- **Health — atende:** `api/health.ts`, `api/ready.ts`, edges `health-check` e `ema-pipeline-health`.
- **Uptime externo — atende em parte:** `.github/workflows/uptime-monitor.yml:16`, cron `*/30` (era 15 min), 4 sondas, abre/fecha issue com link para o runbook de DR. É cron do GitHub Actions: sem pontualidade garantida, sem push, não sonda `/api/ready`.
- **Alertas críticos — não atende.** **Stack + contexto — atende.** **Zero PII — atende em parte.**

#### Achados novos
1. **Monitor de vitalidade da CI quebrado desde que nasceu:** job 765 falha toda hora com "Nome de secret nao autorizado: CI_VITALITY_SECRET"; `get_edge_function_secret` aceita 7 nomes e não esse (`contexto:supabase/functions/public/get_edge_function_secret__783a25ef36b57b87.sql`); a migration `20261224170000_ci_vitality_monitor.sql:215-237` só confere que o comando cita o segredo. `ci_vitality_snapshots`/`_alerts` = 0 linhas.
2. **Alerta de dead-letter quebrado:** job 533 falha em 22, 23 e 24/12 com `column "created_at" does not exist`; a coluna de `crm_callback_events` é `received_at`.
3. **Gate de logger falha na main:** `node scripts/check-edge-structured-logging.mjs` → exit 1 (`freight-quote`, `mockup-assistant`, `notify-quote-client-response`, `run-workflow`); passo bloqueante em `ci.yml:179-180`. Estado do run: NÃO VERIFICADO.
4. **Token público em telemetria:** `src/lib/error-reporter.ts:144` grava `window.location.href` inteiro em `frontend_telemetry.url`; rotas públicas levam token no caminho (`src/routes/public-routes.tsx:61,64,68`); o `beforeSend` do Sentry só remove `__bare/__bart/_cb` (`sentry.ts:92,133-157`).
5. **Falha do coletor é muda:** `error-reporter.ts:102,104` usa `logger.warn`, que não emite em produção.
6. **pg_cron saturando:** 11 jobs com "job startup timeout" entre 03:07 e 05:21 UTC de 25/12 (10 deles entre 04:46 e 05:21); amostra de 175 jobs: 448 ok / 22 falhas; `refresh-all-materialized-views` estourou 600 s em 22 e 23/12. Sem aviso.
7. `quote-sync-promo-champions/index.ts:19`: logger com `requestId` em escopo de módulo; handler usa `console.*` cru.

#### Gaps para 10/10
Alerta que chega ao dono; 100% das edges no logger; id de correlação até o banco; drain de logs; URL e mensagem saneadas.

#### Ações
- **Destravar os dois monitores** — A · B · Migration:
  ```sql
  -- 1) recriar get_edge_function_secret com 'CI_VITALITY_SECRET' na lista do IN
  -- 2) fn_check_dead_letters
  WHERE result = 'error' AND received_at >= now() - make_interval(hours => _window_hours);
  ```
  aceite: jobs 765 e 533 `succeeded`; `ci_vitality_snapshots` > 0.
- **Canal de alerta único** — A · M · Código/Config · nova edge `alert-notify` (Resend ou Evolution) chamada por `ci-issue`, `fn_alert_dispatcher_failures`, `fn_check_dead_letters`, `ci-vitality-monitor`, `crm-callback-alerts` · aceite: falha simulada chega em <5 min.
- **Sanear URL e mensagem** — A · B · Código · `src/lib/error-reporter.ts`, `src/lib/sentry.ts`:
  ```ts
  const safeUrl = (h: string) => h.replace(/\/(aprovar|aprovacao|revista-publica)\/[^/?#]+/, '/$1/[token]').split('#')[0];
  ```
  + `stripTokens(error.message)` · aceite: teste unitário; 0 linhas com token.
- **Migrar as 4 edges novas e reduzir a allowlist** — M · M · Código · aceite: gate exit 0; allowlist <81.
- **Falha do coletor visível** — M · B · Código · trocar `logger.warn` por `logger.error` com amostragem.
- **Sonda externa de 1–5 min** (Sentry Uptime/UptimeRobot) em `/api/ready` — M · B · Config.
- **Alerta de cron** — M · B · Migration · job que lê `cron.job_run_details` (falhas em 1 h) e chama o canal único.

### 10. Observabilidade — 3/10 (28/11: 3) · peso ×1

**Veredito.** Há instrumentação nova (Web Vitals, monitor da CI), mas nenhuma gravou dado: `app_vitals` e `ci_vitality_*` têm 0 linhas. Error tracking segue sem prova de funcionamento e os SLOs continuam sem medição.

**Conferido ao vivo em 25/12.** Nas duas organizações do sentry.io que o conector alcança não há projeto do Gifts recebendo evento: o único projeto com eventos em 30 dias é de outro sistema (os commits das suas releases não existem neste repositório). O destino configurado no código é um GlitchTip próprio, fora do alcance desta sessão. Conclusão: error tracking NÃO PROVADO.

**Nota do consolidado.** A análise isolada sugeria 3,5. O consolidado mantém 3 porque nada do que foi instrumentado desde 28/11 produz dado.

#### Achados de 28/11
- **Sentry só com `VITE_SENTRY_DSN`, não provado — PARCIAL:** init lazy, `tracesSampleRate` 0,1, replay em erro 100% com máscara, `captureConsole(error)`, túnel `/api/monitoring` (`src/lib/sentry.ts:217-262`); `/admin/status` mostra DSN ausente/inválido (`src/components/system/SentryConfigCard.tsx`). DSN na Vercel: NÃO VERIFICÁVEL. Evidência contra: `api/monitoring.ts:40-53` registra que em 18/11 o DSN do bundle apontava para projeto inexistente (404) e o túnel passou a responder 202 e descartar. Edges: nenhum `_shared/sentry*`; só `crm-callback-alerts` enviaria, e `SENTRY_DSN_SERVER` não está no Vault (`contexto:supabase/vault.md`, 21 nomes).
- **Coletor próprio zerado desde 21/11 — NÃO VERIFICÁVEL** (retrato sem linhas; `frontend_telemetry` ~31,4 mil em 30 d, sem quebra por tipo). O código existe e está ligado: `src/main.tsx:25-27` → `error-reporter.ts:101`; a policy `ft_insert_validated` aceita `error`. Nenhum documento registra a investigação.
- **Sem web-vitals/OpenTelemetry — PARCIAL:** `src/lib/telemetry/navigationMetrics.ts` coleta TTFB/CLS/LCP/INP aprox. por API nativa, amostra 10%, envia ao Sentry e à edge `app-vitals-ingest`; ligado em `.env.production:13`. Mas `public.app_vitals` = 0 linhas (`contexto:supabase/stats.md:335`). OpenTelemetry: 0 dependências.
- **4 SLOs com alertas "a configurar" — PERSISTE:** `docs/OBSERVABILITY_SLOS.md` (11/10) inalterado; `docs/OBSERVABILITY.md` é de 27/04.
- **Feature flags + kill switches — MANTIDO:** `src/lib/feature-flags.ts` (estático); `system_kill_switches` 7 linhas; `assertSwitchEnabled` em 7 edges (ai-recommendations, bi-copilot, crm-db-bridge, expert-chat, generate-mockup, run-workflow, webhook-dispatcher).

#### Checklist
- **3 pilares — atende em parte** (logs parciais; métricas só do banco; traces não).
- **Tracing distribuído — não atende.**
- **RED por endpoint — atende em parte:** `request_end` com status e duração em 38 edges (`structured-logger.ts:155-163`), sem agregação.
- **USE — atende em parte:** `ops.pgss_history`, `ops.table_size_history`, `wraparound-monitor-report.yml`; job 574 `monitor-connections` desligado; CPU/memória não auditável.
- **Métricas de negócio — atende em parte:** BI interno (`bi_quotes_summary`, `v_quote_seller_kpis`), sem alvo nem alerta.
- **Profiling — atende:** `pg_stat_statements` 1.11, top consultas (`stats.md:711`), `pgss-slo-report.yml` semanal.
- **Error tracking — não provado.** **SLOs — atende em parte** (escritos, sem medição).
- **Runbook ligado a alerta — atende em parte** (só a issue de uptime).
- **Debug sem deploy — atende.**

#### Achados novos
- `setSentryUser` nunca é chamado (`sentry.ts:327`): evento sem usuário.
- `crm-callback-alerts` foi agendado (job 636, 1/min), mas sem DSN roda em "dry-run" (`index.ts:203-218`).
- "succeeded" em jobs `net.http_post` (636, 765, 209, 211) só prova o enfileiramento; `dispatcher-log-sync` (558), que leria a resposta, está inativo.
- `frontend_telemetry` (108 MB) sem índice em `created_at`/`event_type`.
- Painel de Web Vitals em `/admin/telemetria` lê tabela vazia.

#### Gaps para 10/10
Error tracking provado no front e nas edges; Web Vitals chegando; RED agregado; SLO medido com alerta e runbook; trace front→edge→banco.

#### Ações
- **Provar o error tracking** — A · B · Config/Processo · conferir `VITE_SENTRY_DSN` na Vercel e o projeto no GlitchTip; rodar `SELECT event_type, count(*), max(created_at) FROM frontend_telemetry GROUP BY 1`; `api/monitoring.ts`: contar recusas permanentes e mostrar em `/admin/status` · aceite: erro de teste aparece no painel e na tabela.
- **Sentry nas edges** — A · M · Código · `_shared/sentry.ts` chamado por `log.error` · aceite: 500 forçado vira evento com `request_id`.
- **Achar por que `app_vitals` está vazia** — M · B · Código · aceite: p75 de LCP com ≥50 amostras em 7 d.
- **RED agregado** — M · M · Migration/Código · `edge_request_metrics` (fn, status, duration_ms) gravada em `log.respond` com amostragem + view p95/erro.
- **SLO com medição** — A · M · Config · 4 alertas apontando runbook; atualizar `OBSERVABILITY_SLOS.md`.
- **Índice** — B · B · Migration: `CREATE INDEX CONCURRENTLY ON frontend_telemetry (event_type, created_at DESC);`

### 11. Lógica de negócio — 5/10 (28/11: 4) · peso ×1

**Veredito.** Os RPCs de orçamento passaram a conferir preço e gravação no servidor, a matriz de status foi para o banco e a validade tem fonte única. Não sobe mais porque preço e total ainda são contornáveis por escrita direta, o envio ao Promo Champions não valida estado e a matriz nova criou uma quebra latente no cron de expiração.

#### Achados de 28/11

1. **Preço do item vindo do cliente; guarda só em UPDATE → PARCIAL.** Os RPCs agora conferem: `fn_quote_assert_server_price` (igual, em centavos, a `products.sale_price`) e `fn_quote_assert_personalization_price` (`fn:create_quote_transactional:55-56`, `fn:update_quote_transactional:62-63`; kit em `fn:create_kit_quote_transactional:91`). Furos que restam:
   - `personalization_cost` do item entra do payload sem conferência e sem CHECK ≥ 0 (`fn:create_quote_transactional:178`; `ctx:tables/public/quote_items.md`). Negativo reduz subtotal e total (`fn:fn_quotes_recalc_subtotal_from_items:40`) com `real_discount_percent` = 0 → sem alçada.
   - `authenticated` tem INSERT/UPDATE direto em `quote_items` (`ctx:grants.md:773`) e não há trigger de preço em INSERT; `trg_prevent_non_admin_quote_item_price_change` segue só UPDATE (`ctx:triggers.md:398`).
   - Linha com `product_id` NULL não é conferida (`fn:fn_quote_assert_server_price:22`); gravação com `total_cost ≤ 0`, sem código de tabela ou sem área casada passa (`fn:fn_quote_assert_personalization_price:33,57,72`).
2. **Front aceita preço pela URL → PERSISTE no front, mitigado no servidor (caminho RPC).** `useQuoteBuilderState.helpers.ts:491,519`; origem `ProductDetailHero.tsx:367,600`.
3. **Total não derivado no servidor; 2 de 8 divergentes → PARCIAL.** Escrita de item recalcula `subtotal/discount_amount/total` (`ctx:triggers.md:403`); UPDATE só no cabeçalho não: `fn_quotes_calc_real_values` grava apenas `real_*` e `authenticated` tem UPDATE em `quotes` (`ctx:grants.md:779`) → `UPDATE quotes SET total=1` persiste. Medição do time em 13/12: 2 de 8 (`docs/quotes/relatorio-total-divergente.md`); recontagem hoje NÃO VERIFICÁVEL (sem SQL).
4. **Markup linha × agregado; teste `it.fails` → PARCIAL.** Front por linha (`quoteHelpers.ts:62,112`) e teste virou `it` (`src/lib/quotes/__tests__/markup-divergence.test.ts:33`). O banco segue agregado (`fn:fn_quotes_recalc_subtotal_from_items:46`) e sobrescreve o front: 1,01 × 7 a 13% → 7,98 no front, 7,99 no banco (`nv_round.mjs`). Aberto em `docs/quotes/rpcs-transacionais-formulas.md:130-141`.
5. **Transições só no front; 54 de 69 proibidas aceitas; teste fora do CI → CORRIGIDO no banco, PERSISTE no CI.** `trg_quotes_assert_status_transition` (`ctx:triggers.md:411`) espelha `QUOTE_VALID_TRANSITIONS` (`src/lib/quote-status-config.ts:120-131`) → 0 de 69 por leitura (execução NÃO VERIFICADA, sem Docker). `test:quote-transitions:postgres` segue fora de workflow: só 3 das 10 suítes `:postgres` rodam (`deploy-gates.yml:608-620`).
6. **8 `round2`, 109 `toFixed(2)`, sem lib decimal → PERSISTE.** Hoje 8 `round2` (7 em `src`, 1 em edge), 115 `toFixed(2)` em 70 arquivos de produção, sem lib. O novo `src/lib/money.ts` (centavos, 6 arquivos) convive com `round2` (11 arquivos) e arredondam diferente: o desconto % usa `round2` (`quoteHelpers.ts:115`) e diverge do `ROUND` do Postgres em 161 de 43.248 casos simulados (13,70 × 15% → 2,05 contra 2,06).
7. **Alçada documentada ≠ implementada → PERSISTE.** `docs/contexto/regras/manual/regras.md:103-105` segue 15%/30%/PO (e `:57` usa status inexistentes). Implementado: limite por vendedor (default 5), supervisor+ isento, qualquer supervisor/manager/admin aprova qualquer % (`fn:can_manage_quotes`); novo: alçada por valor (`fn:fn_quotes_validate_discount_amount`).
8. **Validade 7 × 30 dias → CORRIGIDO no front.** Fonte única `src/lib/quotes/validity.ts:10` (6 consumidores). Resíduo: default `30` em `quote_templates.validity_days` (`ctx:tables/public/quote_templates.md:40`).
9. **CHECK `valid_until >= CURRENT_DATE` em UTC → PERSISTE** (`ctx:tables/public/quotes.md:118`; nenhuma role define TimeZone; o do servidor não consta no retrato — padrão Supabase UTC). Como o CHECK roda em todo UPDATE, após as 21h de Brasília do último dia falham também o callback de aprovação do Champions e `mark_quote_token_viewed`.
10. **`recalc_order_total` multiplicava a personalização → CORRIGIDO** (`fn:recalc_order_total`; CHECK `order_items_subtotal_match`). Pedido hoje nasce no Champions.

#### Checklist

- Camada própria — **em parte**: `src/logic/quotes/calculations.ts` (2 consumidores) convive com `hooks/quotes/quoteHelpers.ts` e `lib/money.ts`; `preço × quantidade` inline em 16 `.tsx`.
- Testes das regras críticas — **atende**: ~351 casos em `src/hooks/quotes`, 308 em `src/lib/freight`, 105 em `src/lib/kit-builder`. Lacuna: nenhum teste de `fn_quote_assert_server_price` no orçamento normal.
- Edge cases — **em parte**: front cobre zero/negativo/NaN; banco aceita `personalization_cost` negativo e item a R$ 0 ("Sob consulta" só na vitrine).
- Configurável — **em parte**: limite por vendedor em tabela; hardcoded: teto de markup 50 (5 pontos no front + CHECK + 2 triggers), validade 7 dias, aprovação válida 30 dias (`fn:respond_discount_approval_transactional:93`).
- Linguagem ubíqua — **não atende** (documento e banco usam status diferentes).
- State machine — **em parte**: matriz em TS + 2 triggers com cópia própria + lista própria no callback + cron.
- Datas — **em parte**: front cuidadoso (`src/lib/quotes/expiration.ts`), feriados em `business_calendar`; banco em UTC.
- Precisão decimal — **em parte**: banco `numeric(10,2)`; front `number` com dois algoritmos.
- Fonte única no backend — **em parte**: gravação sim (`fn_get_customization_price`, reconferida ao salvar); totais e markup não.
- Aprovação — **em parte**: fluxo sólido (hash de snapshot, versão otimista, cron 781); a regra escrita é outra.

#### Achados novos

- **N1 (alto) — Envio ao Promo Champions sem validar estado.** O edge só recusa `approved/rejected/converted` (`supabase/functions/quote-sync-promo-champions/index.ts:122-131`); `pending_approval` (desconto ainda não aprovado), `expired` e `cancelled` são enviados. O desktop esconde o botão em `pending_approval` (`QuoteViewPage.tsx:198`); a barra mobile só em `draft` (`:435`). Depois do POST, o `UPDATE status='sent'` falha na matriz e vira apenas `console.error` (`index.ts:311-323`).
- **N2 (alto) — O edge confia em `quotes.total`** (`index.ts:492-495`) e rateia os itens para fechar nele; com o cabeçalho gravável direto (achado 3), o valor que chega ao Champions pode ser rebaixado sem alçada.
- **N3 (alto, latente) — O cron de expiração quebra com o primeiro `approved` ou `pending_approval` vencido.** `fn:fn_expire_overdue_quotes:24-25` inclui esses status num único UPDATE; a matriz não tem `approved→expired` nem `pending_approval→expired` (`fn:fn_quotes_assert_status_transition:24,28`) e não há exceção para o cron → 23514 aborta o lote. Hoje passa (`ctx:cron-runs.md`, job 780) porque produção só tem draft, pending e expired (`supabase/migrations/20261224190000_trava_status_champions_em_quotes.sql:46`). Mesmo conflito em `viewed→approved` (o callback só aceita `draft/sent`).
- **N4 (médio) — Rascunho trava quando o preço do catálogo muda.** Preço antigo é recusado por `fn_quote_assert_server_price`; preço novo, por `prevent_non_admin_quote_item_price_change`. O front mostra o preço somente leitura (`QuoteItemsList.tsx:239`), sem "atualizar preços"; duplicar e nova versão reenviam o antigo (`useQuotes.ts:301`, `useQuoteVersions.ts:201`).
- **N5 (médio) — `approval_required_above` é inerte**: `fn:quote_discount_approval_threshold:14` só devolve valor quando a alçada é maior que o máximo, e aí a condição equivale a `real ≤ max`.
- **N6 (médio) — MOQ só em INSERT** (`ctx:triggers.md:399`): baixar a quantidade pelo `update_quote_transactional` não revalida.
- **N7 (baixo)** — desconto por linha entra no subtotal do item e é ignorado no agregado; `generate_order_number_v5` segue `count(*)+1` sem lock (`fn:generate_order_number_v5:9`), legado enquanto o pedido nasce no Champions.

#### Justificativa da nota

Avanço real: conferência de preço e gravação nos RPCs, matriz de status no banco, markup por linha no front, validade em fonte única. Não sobe mais porque preço e total ainda são contornáveis por quatro caminhos, o envio ao Champions não valida estado e confia no total gravado, e a matriz nova criou uma quebra latente do cron.

#### Gaps para 10/10 e ações

Gaps: preço e total sem fonte única; state machine em 5 lugares; markup front ≠ banco; regra documentada ≠ implementada; datas em UTC; dois arredondamentos.

- **Fechar os furos de preço** — Impacto A · Esforço M · Migration · `quote_items`, RPCs · derivar `personalization_cost` só de `quote_item_personalizations` e levar a conferência para trigger (ou revogar a escrita direta):
  ```sql
  ALTER TABLE public.quote_items
    ADD CONSTRAINT chk_qi_pers_cost_nonneg CHECK (personalization_cost IS NULL OR personalization_cost >= 0);
  CREATE TRIGGER trg_quote_items_assert_price
    BEFORE INSERT OR UPDATE OF unit_price, product_id, personalization_cost ON public.quote_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_quote_items_assert_price_row();
  ```
  Aceite: `personalization_cost: -900` e `POST /rest/v1/quote_items` com preço ≠ catálogo recebem 23514/42501, com teste no Gate 2.5.
- **Total do cabeçalho derivado** — A · B · Migration · `fn_quotes_calc_real_values` · recalcular `subtotal/discount_amount/total` dos itens em todo INSERT/UPDATE editável. Aceite: `UPDATE quotes SET total=1` não muda o total.
- **Envio só de orçamento elegível** — A · B · Código · `quote-sync-promo-champions/index.ts`, `QuoteViewPage.tsx:435` · 409 para status fora de `draft/pending/sent/viewed`, aprovação pendente ou validade vencida; total recalculado dos itens. Aceite: teste com `pending_approval` → 409.
- **Matriz única com ator** — A · M · Migration+CI · tabela `quote_status_transitions(from_status, to_status, actor)` lida por um trigger; incluir `approved→expired` e `pending_approval→expired` (cron/Champions) e `viewed→approved`; ligar `test:quote-transitions:postgres` no Gate 2.5. Aceite: 0 de 69; cron expira `approved` vencido.
- **Markup do trigger por linha** — A · B · Migration · `fn_quotes_recalc_subtotal_from_items`: `SUM(quantity * ROUND(unit_price * f, 2))` + personalizações arredondadas uma a uma. Aceite: `scripts/audit-quote-totals.sql` com 0 divergentes.
- **Atualizar preços do rascunho** — M · M · Código+Migration · RPC `refresh_quote_item_prices(_quote_id)` + botão. Aceite: vendedor salva rascunho após mudança de preço.
- **Datas em Brasília** — M · B · Migration · `(now() AT TIME ZONE 'America/Sao_Paulo')::date` no CHECK, `mark_quote_token_viewed`, `generate_quote_number`. Aceite: UPDATE às 22h do último dia passa.
- **Documento = regra** — M · B · Documentação · `regras.md` §4–§6; decidir `approval_required_above`.
- **Um arredondamento** — M · M · Código · trocar as 8 `round2` por `@/lib/money` + regra de lint. Aceite: paridade com Postgres sem divergência.
- **MOQ em UPDATE** — M · B · Migration · `BEFORE INSERT OR UPDATE OF quantity`.

### 12. Manutenibilidade — 4,5/10 (28/11: 5) · peso ×1

**Veredito.** Os ratchets seguram regressão por arquivo, mas não reduzem: mais arquivos grandes (490 acima de 300 linhas), 31 cópias de `formatCurrency`, mock ainda em produção, 576 funções com complexidade acima de 15 e 1.644 arquivos de resgate versionados (12,4% do repositório).

**Conferido ao vivo em 25/12.** 97 PRs abertas em 25/12 (a issue #5762 falava em 104).

Os ratchets seguram regressão por arquivo, mas não reduzem: mais arquivos grandes, mesma duplicação, mock ainda em produção, mais scripts, pasta de resgate nova e registro de débito parado.

#### Achados de 28/11
- **Tamanho (449 / 138 / 9) — PIOROU em >300 e >1.000, melhorou em >500.** Hoje 490 / 133 / 10 (`filesizes.py`, mesma contagem do gate). `kit-builder/PersonalizationConfig.tsx` 1.402→1.499; `tools/VisualSearchPage.tsx` 1.274; `quotes/useQuoteBuilderState.ts` 1.103. `.file-size-baseline.json` foi regravado em 16/12 (134 entradas; `PersonalizationConfig` aceito com 1.569). `meta.target: 100` até 31/01/2027 é só texto: o script não lê `meta` (`scripts/check-file-size-baseline.mjs:80-104`).
- **106 arquivos sem importador — PARCIAL.** Hoje 54 sem nenhum importador (9.831 linhas) + 20 importados só por testes (3.140 linhas) (`importgraph.py`; método de 28/11 não documentado). Os dois exemplos de 28/11 continuam: `src/components/admin/ProductPersonalizationManager.tsx` (789) e `src/hooks/useReplenishments.ts` (343). Sem knip nem gate; só locais não usados têm ratchet (`.tsc-ratchet-baseline` = 0).
- **Duplicação — PERSISTE/PIOROU.** `formatCurrency` 31→31 (o SSOT `src/lib/format.ts:22` tem 47 importadores e convive com 30 cópias); `formatPrice` 14→15; `AppRole` 3→4 (`src/contexts/AuthContext.tsx:39`, `src/lib/roles.ts:8`, `src/hooks/admin/useRoleMigration.ts:15`, `src/pages/admin/RolePermissionsPage.tsx:17`). `queryKey` inline: 681 (`queryKey:\s*\[`; 429 só em `src/hooks`; 28/11: 450, método não documentado). `staleTime` literal: 442 de 469 (28/11: 281). Chaves centralizadas só em `src/hooks/freight/keys.ts` e `src/hooks/tecnicas/keys.ts`.
- **Mock em produção — PERSISTE.** `src/lib/bi/mockData.ts` (247 linhas) importado por 5 hooks (`src/hooks/bi/useClientAffinity.ts:8`, `useClientSeasonality.ts:10`, `useClientCategoryAffinity.ts:12`, `useIndustryTrends.ts:11`, `useIndustryCategoryTrends.ts:13`).
- **Dependências (34 atrasadas, 9 majors) — NÃO VERIFICÁVEL: não medido com `npm outdated`.** Pelo lock, os quatro majors citados seguem: typescript 5.9.3, eslint 9.39.4, tailwindcss 3.4.19, recharts 2.15.4. Majors de react, vite, typescript e toolchain do ESLint são ignorados por política (`.github/dependabot.yml:48-70`). Dependabot semanal ativo: 7 PRs abertas, entre elas #5617 (35 pacotes de produção, 21/12), #5661 (10 de dev) e #5619 (rollup 4→5).
- **315 scripts — PIOROU:** 325 (`jq '.scripts|length' package.json`).

#### Checklist
- Nenhuma função com complexidade >15: **não atende** — 576 funções >15 em 464 arquivos, 39 >50, máxima 106 em `src/pages/admin/AdminProductFormPage.tsx:241` (`complexity.cjs`, AST do TypeScript global). Não há regra `complexity` no ESLint.
- <200 linhas por arquivo: **não atende** — 916 de 2.614 (35%).
- Duplicação: **não atende**. Dead code: **não atende**.
- Naming: **em parte** — hooks 504 camel × 9 kebab; `src/lib` 184 kebab × 158 camel; três módulos de formatação (`lib/format.ts`, `lib/format-utils.ts`, `utils/currency.ts`).
- Configs externalizadas: **não atende** — 442 `staleTime`, 91 `gcTime`, 32 `refetchInterval` e 117 `setTimeout/Interval` com número literal.
- Facilidade de refatoração: **em parte** (25 baselines na raiz; 1.172 funções >100 linhas).
- Débito registrado: **em parte** — `PENDENCIAS.md` (1.090 linhas) lista falhas de CI e parou em 09/11 (`PENDENCIAS.md:3-4`); `docs/DIVIDA_CRONICA.md` é de 19/10; `STATUS.md:31` manda para issues `tech-debt`, e a API mostra 0 abertas com esse label. `.todo-baseline.json` = 6, que não são débito (ver dim. 15).
- Guia de code review: **em parte** (`CONTRIBUTING.md:85`, `.coderabbit.yaml`, `CODEOWNERS`).
- Dependências atualizadas: **em parte**.

#### Achados novos
- **Resgate e arquivo na raiz: 1.644 arquivos versionados (12,4% de 13.254).** `analise-prs` 666, `recovery` 521, `analise-branches` 237, `qa` 96, `auditoria-supabase` 63, `medallion` 24, `_resgate` 18, `audit` 10, `inventario` 9; mais `docs/arquivo` 99 e 17 `.md/.txt` soltos na raiz. `_resgate/2026-12-14/` é novo e guarda `.ts/.tsx` fora de `src` ("não está integrada e não é buildada", `README.md:9`). Indica que trabalho de agente é guardado no repositório em vez de ser decidido.
- **104 PRs abertas** segundo a issue #5762 (não contei).
- `src/pages/tools/VisualSearchPage.tsx` está fora do Prettier por "TSX sintaticamente inválido" (`.prettierignore:15-16`).
- `BoxSelector` é uma função de 1.212 linhas (`src/components/kit-builder/BoxSelector.tsx:60`).

#### Gaps para 10/10
Ratchets que descem; zero arquivo morto e mock; formatadores, papéis, chaves e tempos de cache únicos; complexidade com teto; raiz limpa; um só registro de débito.

#### Ações
- **Apagar os 54 sem importador e decidir os 20 só-teste** — A · B · Código · começar pelos dois de 789 e 343 linhas · gate `scripts/check-orphan-files.mjs` com baseline · critério: 0 órfãos.
- **Ratchet que desce** — M · B · Config · `scripts/check-file-size-baseline.mjs` · critério: CI falha se a contagem subir ou se a meta vencer.
  ```js
  const n = Object.keys(current).length, m = baseline.meta ?? {};
  if (n > (m.currentCount ?? n)) fail(`subiu: ${n} > ${m.currentCount}`);
  if (m.deadline && new Date() > new Date(m.deadline) && n > m.target) fail(`meta vencida: ${n} > ${m.target}`);
  ```
- **SSOT de formatação e papéis** — M · M · Código · trocar 30 `formatCurrency` e 15 `formatPrice` por `@/lib/format`; `AppRole` só em `src/lib/roles.ts` · gate por `grep` com baseline 45 → 0.
- **Chaves e tempos de cache** — M · M · Código · `src/lib/query/stale-times.ts` + `keys.ts` por domínio no molde de `src/hooks/freight/keys.ts` · critério: `staleTime` literal ≤ 100.
- **Remover `src/lib/bi/mockData.ts`** — M · B · Código · os 5 hooks devolvem estado vazio · critério: arquivo apagado.
- **Tirar o arquivo morto da raiz** — M · B · Processo · mover as 9 pastas para uma branch ou repositório de arquivo · critério: raiz sem elas.
- **Teto de complexidade** — M · M · Config · `complexity: ['error', 15]` aceito no baseline do ESLint e reduzido por PR.
- **Registro único de débito** — B · B · Processo · issues com label `tech-debt`; arquivar `PENDENCIAS.md`.

### 13. Operacionalidade — 4,5/10 (28/11: 4) · peso ×1

**Veredito.** Rollback virou obrigatório em migration nova e há postmortems. Mas o drift das edges voltou, o deploy de edge segue manual, o rollback nunca foi cronometrado e produção ficou 7 dias congelada em dezembro sem ninguém notar.

**Conferido ao vivo em 25/12.** Supabase ao vivo: 111 edges publicadas, atualizadas pela última vez entre 01/12 e 14/12; 9 funções do repo sem deploy (`app-vitals-ingest`, `cart-concurrency`, `cart-limit`, `cart-rls`, `ci-vitality-monitor`, `dp-colaboradores-bridge`, `freight-quote`, `notify-quote-client-response`, `run-workflow`) e 8 publicadas sem código no repo (`bitrix-sync`, `quote-sync`, `sync-quote-bitrix`, `test-cart-concurrency`, `test-cart-limit`, `test-cart-rls`, `test-contract-orchestrator`, `xbz-image-uploader`). O `edge-functions-drift-check` falhou na `main` nas 3 últimas execuções (24/12 09:13, 19:32 e 20:24 UTC); o log da última registra divergência de conteúdo em 101 funções, além de faltantes e órfãs.

**Nota do consolidado.** A análise isolada sugeria 5. O consolidado fica em 4,5 porque o drift corrigido em 01/12 voltou.

Justificativa: o drift das edges foi atacado (redeploy total em 01/12; drift-check quase todo verde na semana 08–15/12), rollback virou obrigatório em migration nova e há postmortems; mas produção ficou 7 dias sem receber deploy sem ninguém notar, rollback continua sem medição e o deploy de edge segue manual.

#### Achados de 28/11
- **62 de 111 edges em drift; último verde 04/10** — CORRIGIDO EM 01/12 E VOLTOU (ver "Conferido ao vivo"): 148 recibos em 01/12 cobrindo 111/111 slugs (`supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md`); drift-check 26 runs/1 falha (`METRICAS_SEMANAIS.md:78`). Resta: deploy só por dispatch (`deploy-edge-functions.yml:42`) → merge não publica; inventário 21/12: 9 edges no repo sem deploy, 5 publicadas sem código (`test-cart-*`, `test-contract-orchestrator`, `xbz-image-uploader`).
- **Rollback nunca cronometrado; "último deploy bom" ambíguo** — PERSISTE: 0 registros de exercício; `docs/incident-response.md:29` afirma "< 5 min" sem evidência; revert agora passa pelo `ignoreCommand` e o escape não está em runbook.
- **Circuit breaker em 18 edges; kill switch** — IGUAL: 19 de 112 edges (17 diretas + `external-fetch`); ~20 edges com `fetch(` cru; 7 kill switches com `rollout_percentage` (`contexto:…/system_kill_switches.md`; `stats.md:369`).
- **11 runbooks em duas pastas, sem ligação com alertas** — PERSISTE: 9 em `docs/runbooks` + 3 em `docs/RUNBOOKS` (`CF_RECONCILIATION.md` nas duas, divergente) + 5 `RUNBOOK*.md` soltos; só o uptime linka (DR).
- **Rollback obrigatório em migration nova** — CORRIGIDO para novas: 283/292 (96,9%) desde 28/11 com arquivo em `supabase/rollbacks`; total 452/3.439 (13,1%); cobrado em `scripts/preflight-migration-apply.mjs:15-17`.

#### Checklist
- Deploy reproduzível e documentado — em parte: front reproduzível (lockfile + dry-run de peers, `setup-node-ci/action.yml:61-68`); `docs/DEPLOYMENT.md` (22/05) descreve arquitetura antiga e rollback de edge por MCP (`:136`), contra `AGENTS.md:91`.
- Rollback < 5 min testado — não atende.
- Feature flags — em parte: 16 flags estáticas (`src/lib/feature-flags.ts:161-183`; `setFeatureFlag` sem chamador) → mudar flag exige deploy; kill switches no banco funcionam.
- Migrations reversíveis — em parte (rollback escrito, nunca executado em CI).
- Zero-downtime — em parte: Vercel atômico; `lock_timeout` 1 s e `psql -1` (`db-apply-migration.yml:149,285`); mas a ordem é merge → front → DDL (`:81` checkout de `main`): hoje há 1 migration mergeada e não aplicada (`20261226110000_…`).
- Procedimento de incidente — atende, com erros: `incident-response.md:17` (15 min) e `:51` (fallback GitHub Pages em `deploy-gates.yml` não existe).
- On-call — em parte: `docs/ONCALL.md` (19/10), 1 pessoa, sem canal de página.
- Circuit breaker por integração — em parte (19/112).
- Graceful degradation — em parte (`CloudStatusBanner`, 503+`Retry-After`, 410).
- Runbooks — em parte.

#### Achados novos
- **Produção 7 dias sem deploy e site atrás de login da Vercel**, achados por inspeção manual; ações 4 e 5 do postmortem "próximo agente · a definir"; o comentário sobre exit 75 que a ação 5 mandou revisar segue igual (`check-vercel-promotion-gate.mjs:29-31`).
- **Ledger de edges não reflete produção**: último recibo 08/12; 111/111 publicadas com versão 4–6 acima do último recibo (`edge_ledger_vs_inv.mjs`, inventário 21/12). Não prova drift de código, mas quebra a rastreabilidade.
- **Caminho primário sem smoke pós-deploy nem rollback automático** (só o fallback manual tem).
- **Versões de migration no futuro**: `20261227*` aplicadas em 25/12 (`contexto:supabase/migrations.md:3451-3452`); colisão de versão em 23/12 (`MIGRATIONS_SYNC_LOG.md:3650`).
- **Pastas que só diferem por caixa** (`runbooks`/`RUNBOOKS`, `incidents`/`INCIDENTS`) colidem em Windows/macOS (`AGENTS.md:14` cita `C:\`).

#### Gaps e ações
- **Edge publicada no merge, com aprovação** — A · M · CI · `deploy-edge-functions.yml:42` · `push` em `main` com `paths: supabase/functions/**` chamando o workflow; apagar as 5 sem código · aceite: 0 "repo sem deploy"; drift verde 7 dias.
- **Smoke + rollback automático no caminho primário** — A · M · CI · workflow em `deployment_status` success → `/api/ready` → `vercel rollback` (reusar `deploy-vercel.yml:94-196`).
- **DDL antes do front** — A · M · CI/Processo · a promoção espera o recibo E15 das versões do SHA · aceite: 0 migration mergeada sem aplicar por > 1 h.
- **Exercício de rollback cronometrado + runbook do `GATE_VERCEL_FORCE`** — M · B · Processo/Doc · `HOTFIX_PATH.md` · aceite: tempo ≤ 5 min registrado.
- **Flags remotas** — M · M · Código/Migration · overrides lidos de tabela no boot · aceite: flag muda sem deploy.
- **Recibo sem PR** — M · B · CI · gravar recibos em tabela/branch única de bot · aceite: ledger = produção.
- **Uma pasta de runbooks e uma de postmortems; alerta com link** — B · B · Doc · inclui postmortem de 23/12 e dono/prazo nas ações abertas.

### 14. Performance — 5/10 (28/11: 5) · peso ×1

**Veredito.** Rotas 100% lazy (156 de 172, nenhuma página importada estaticamente) e Sentry adiado. O que pesava continua: os dois chunks do catálogo (1,18 MB e 0,93 MB brutos) presos ao shell, sem gate de gzip, Lighthouse não bloqueante e nenhuma medição real de Web Vitals.

**Conferido ao vivo em 25/12.** Advisors do Supabase: 81 policies reavaliam `auth.*` a cada linha (`auth_rls_initplan`), 18 índices duplicados e 116 ocorrências de policies permissivas sobrepostas, custo que entra em toda consulta dessas tabelas.

#### Achados de 28/11

| Achado | 28/11 | Hoje | Situação | Evidência |
|---|---|---|---|---|
| JS inicial | 1.147 KB gzip | **NÃO VERIFICÁVEL** (build não executado; `reportCompressedSize: false` em `vite.config.ts:55`; nenhum artefato registra gzip) | causa-raiz PERSISTE | ver N1/N2 |
| Chunks pesados | filters-panel 312K, catalog 231K, sentry 178K, charts 107K (gzip) | brutos em 15/12: `products-filters-panel` **1.179.110 B**, `products-catalog` **925.418 B**, `sentry-vendor` 467.216 B, `charts-vendor` 440.519 B | PERSISTE | `bundle-size-baseline.json` → `snapshot.topChunks`, `criticalChunks` |
| Baseline em bytes brutos, sem meta gzip | — | igual | PERSISTE | "raw JS bytes"; `scripts/check-bundle-size.mjs:40`; tetos: chunk 1.350.714 B, total 13.573.100 B; total em 15/12 = 13.138.867 B em 444 chunks (96,8% do teto) |
| Lighthouse perf ≥0,75 só em `/auth` | — | igual; `/` é `warn`; sem asserção de LCP/peso | PERSISTE | `.lighthouserc.json:26,41`; Gate 4 `continue-on-error: true` e fora do `deploy-ready` (`deploy-gates.yml:732,1020`) |
| Rotas lazy | 124/146 | **156/172**; 0 página importada estaticamente (11 redirects, 4 `DeprecatedRoute`, 1 wrapper) | CORRIGIDO | `src/routes/lazy-pages.ts` (133 `lazy`), `routes_lazy.py` |
| React Query | stale 5 min, focus off | `staleTime` por prefixo, fallback 10 min; `refetchOnWindowFocus: false` | mantido | `src/lib/query-config.ts:19,241-246,327`; 40 `refetchInterval` (18× 60 s, 10× 30 s) |
| `.range(` / `.limit(` | 70 / 145 | **82 / 190** | melhorou | `rg` em produção |
| N+1 | 2 pontos | os mesmos 2 | PERSISTE | `useKitFitsValidation.ts:40-42` (RPC por item, em série); `RolePermissionsPage.tsx:156-181,184-188` |
| Imagens lazy | 158/222 | **161/232 (69%)**; 65 sem `loading`; **0** com `width`+`height` | igual | `img_lazy.py`; `<OptimizedImage>` 48 usos; blurhash em 13 arquivos; Cloudflare Images em 23 |
| `login_attempts` com OFFSET | 13,7 s | **4.794,57 ms × ~180 chamadas** | PERSISTE (menor) | contexto:`stats.md:722`. A consulta é `select * … LIMIT/OFFSET` sem ORDER BY nem filtro; nenhum leitor em `src/` tem essa forma (`useLoginAttempts.ts:36-39`, `RateLimitDashboardPage.tsx:39-42` ordenam por `created_at`) → origem fora do front, não identificada. Não há índice só por `created_at` (contexto:`tables/public/login_attempts.md:45-49`) |
| `product_images` 1,44 s; `variant_supplier_sources` 982 ms | — | fora do top-15 de hoje | NÃO VERIFICÁVEL | retrato lista 15 consultas |
| Vitais reais não medidos | não | coleta existe, **0 dados no banco** | PARCIAL | `src/lib/telemetry/navigationMetrics.ts` (LCP, INP aprox., CLS, TTFB; amostra 10%; ligado em `.env.production:13`) → Sentry + edge `app-vitals-ingest` → `public.app_vitals`. A tabela (migration `20261209210002`) tem 0 linhas e 0 scans em 16 dias (contexto:`stats.md:335`, `stats.json`). `web-vitals` não está no `package.json`. Lado Sentry: não auditável aqui |

#### Checklist
- **LCP <3 s** — não auditável (sem Lighthouse executado e sem RUM com dado).
- **N+1 eliminadas** — não atende: 39 laços com `await` de banco/edge (`nplus1.py`); ~15 são N+1 reais, o resto é lote/paginação.
- **Paginação server-side** — em parte: heurística aponta 241 de 588 leituras sem `limit/range/single`, mas a amostra de 4 estava limitada por `.in(ids)` ou paginação → inconclusivo.
- **Cache em camadas** — atende: SW v19 (`public/sw.js:131-137`), `/assets` imutável por 1 ano e HTML `no-store` (`vercel.json`), React Query, `_shared/external-db-cache.ts`, 13 materialized views.
- **Lazy loading** — atende em rotas; parcial em imagens.
- **Imagens otimizadas** — em parte.
- **Bundle inicial ≤250 KB gzip** — não atende / não medido; sem gate.
- **Connection pooling** — atende (PostgREST + pgbouncer; contexto:`stats.md:731-742`; `statement_timeout` anon 3 s / authenticated 30 s em `roles.md:7-8`).
- **Rate limiting em endpoints públicos** — em parte: 37 funções `verify_jwt=false`; 36 com rate limit, `runBotProtection` (RPC `check_rate_limit`, `_shared/bot-protection.ts:176-205`) ou segredo interno; `magazine-import-local` valida JWT no código (heurística por `rg`).
- **Debounce** — atende (24 arquivos; catálogo 400 ms em `useCatalogState.ts:263`).
- **Web Vitals monitorados** — em parte (instrumentado, sem dados).
- **Índices para as top 20** — não auditável sem EXPLAIN. Sinais (contexto:`stats.md:714-728`): listagem em `v_products_public` 616 ms × ~4,7k, 297 ms × ~4,2k, 382 ms × ~2,4k; `v_super_filtro_options` 1.337 ms × ~1,1k; RPC `(p_days, p_supplier_id)` 6.748 ms × ~100; `fn_get_product_intelligence_all` ~22,7k chamadas × 57 ms. Índices nunca usados: 135 listados (`stats.md:548-688`); em `stats.json`, 545 de 739 não-únicos com 0 scans (187 MB de 1.016 MB).

#### Achados novos
- **N1 — Barrel arrasta catálogo e filtros para toda página autenticada.** Fecho estático de `MainLayout` = 453 módulos / 2,85 MB de fonte: 14 arquivos de `components/filters` (9 de `filter-panel/`), 68 de `hooks/products`, 38 de `hooks/intelligence`, 17 de `hooks/simulation`, 16 de `hooks/mockup`. Cadeia: `MainLayout.tsx:39` → `contexts/SellerCartContext.tsx:21` (`from '@/hooks/products'`, barrel de 56 exports usado por 113 arquivos) → `useCatalogState.ts` → `filters/FilterPanel.tsx` → `filter-panel/types.ts`. Com `includeDependenciesRecursively: true` e grupos por diretório (`vite.config.ts:75-77,152-170`), isso puxa os chunks `products-filters-panel` e `products-catalog` inteiros. `sideEffects` ausente no `package.json`.
- **N2 — Sentry volta ao grafo estático do App**: `routes/tools-routes.tsx:6` e `public-routes.tsx:17` → `MagazineErrorBoundary.tsx:24` → `lib/telemetry/magazineMetrics.ts:12` (`import * as Sentry from '@sentry/react'`), anulando o carregamento ocioso de `src/lib/sentry.ts:213`.
- **N3 — N+1 ao salvar orçamento**: 1 insert de personalizações por item (`src/services/quote-items-insert.ts:33-58`); também `usePersonalizationManager.ts:424,466,487,511`, `GroupInheritance.tsx:64,86,111`, `useEngravingWizard.ts:286`.
- **N4 — `app-vitals-ingest` exige JWT** (`supabase/config.toml:88-89`): `/auth` e a revista pública nunca reportam vitais.
- **N5 — Documentação defasada**: `PERFORMANCE-ANALYSIS.md` (sem data) descreve problema já corrigido (`CartHeaderButton.tsx:149-154`, `enabled: open`); `docs/PERFORMANCE_AUDIT.md` diz "última auditoria 2026-04-17, revisão trimestral" (duas revisões vencidas); `docs/PERFORMANCE.md:11,16-17` cita Redis (inexistente), "Lighthouse > 95" (config exige 0,75) e nega a coleta de vitais que o próprio arquivo documenta.

#### Justificativa da nota
Rotas 100% lazy, Sentry adiado e instrumentação de vitais são avanços, mas o que pesava em 28/11 continua: os dois chunks de catálogo seguem do mesmo tamanho e presos ao shell, não há gate de gzip nem de JS inicial, o Lighthouse não bloqueia e o RUM não tem uma linha gravada.

#### Gaps para 10 e ações
- **Cortar o barrel do shell** — A · B · Código · `src/contexts/SellerCartContext.tsx:21` importar dos arquivos específicos (`@/hooks/products/useSellerCarts` etc.); regra ESLint `no-restricted-imports` para `@/hooks/products` em `src/contexts/**`, `src/components/layout/**`, `src/components/providers/**` · aceite: fecho estático de `MainLayout` sem arquivos de `components/filters`, `hooks/intelligence`, `hooks/mockup`, `hooks/simulation`; JS inicial ≤400 KB gzip na 1ª etapa, ≤250 KB depois.
- **Tirar o Sentry do grafo estático** — A · B · Código · `src/lib/telemetry/magazineMetrics.ts:12`: trocar `import * as Sentry` pelos wrappers de `@/lib/sentry` (`captureMessage`/`captureException`) · aceite: `sentry-vendor` fora dos `modulepreload` e dos imports estáticos do chunk do App.
- **Gate de JS inicial em gzip** — A · B · Código · `scripts/check-bundle-size.mjs`: ler `dist/index.html`, somar `gzipSync` (`node:zlib`) do `<script type="module">` e dos `<link rel="modulepreload">`, mais os imports estáticos do chunk de `App`; novo limite `limits.maxInitialGzipBytes` no baseline, ratchet descendente · aceite: PR que aumente o JS inicial falha no Gate 1.6.
- **Lighthouse bloqueante com métricas** — M · B · Config · `.lighthouserc.json` + tirar `continue-on-error` do Gate 4:
  ```json
  "largest-contentful-paint": ["error", {"maxNumericValue": 2500}],
  "total-blocking-time": ["error", {"maxNumericValue": 300}],
  "resource-summary:script:size": ["error", {"maxNumericValue": 400000}]
  ```
  incluir uma rota autenticada (sessão mock) além de `/auth`.
- **RUM com dado** — A · B · Config · confirmar o deploy de `app-vitals-ingest`, aceitar chamadas anônimas com rate limit (rota pública), alerta se `count(*)` de `app_vitals` em 24 h = 0 · aceite: p75 de LCP/INP/CLS por rota visível em `get_app_health_summary`.
- **`login_attempts`** — M · B · Migration/Processo · identificar o chamador pelo log do PostgREST; `CREATE INDEX CONCURRENTLY idx_login_attempts_created_at ON public.login_attempts (created_at DESC);`; trocar `count: 'exact'` por `'estimated'` em `useLoginAttempts.ts:37` · aceite: consulta fora do top-15, média <100 ms.
- **N+1** — M · M · Código/Migration · RPC em lote `fn_check_items_fit(p_packaging_id, p_items jsonb)`; RPC única `set_role_permissions(p_add jsonb, p_remove jsonb)`; em `quote-items-insert.ts`, um único `insert` com todas as personalizações achatadas · aceite: 1 round-trip por operação.
- **Imagens** — M · B · Código · `loading="lazy" decoding="async"` e `width`/`height` nos 65 `<img>` crus, ou regra que obrigue `<OptimizedImage>`.
- **Consultas do catálogo** — M · M · Migration · `EXPLAIN (ANALYZE, BUFFERS)` nas 3 listagens de `v_products_public` e em `v_super_filtro_options` (candidata a materialized view) · aceite: média <200 ms.
- **Documentação** — B · B · Documentação · datar ou arquivar `PERFORMANCE-ANALYSIS.md`; corrigir `docs/PERFORMANCE.md`; refazer `docs/PERFORMANCE_AUDIT.md`.

### 15. Qualidade de código — 5,5/10 (28/11: 6) · peso ×1

**Veredito.** Husky, commitlint, template de PR e lint com baseline zero continuam bons. Nenhuma das três ações de 28/11 foi feita: regras de promessa seguem fora do ESLint, o Prettier não é cobrado no CI (≥ 635 arquivos fora do padrão) e os `catch` mudos subiram para 288.

Husky, commitlint, template de PR e TODO continuam bons. Nenhuma das três ações de 28/11 foi feita: regras de promessa seguem fora, o Prettier não é cobrado e piorou, e os erros engolidos cresceram.

#### Achados de 28/11
- **Lint 0/0 — NÃO VERIFICÁVEL hoje** (sem `node_modules`). `.eslint-baseline.json`: `totalErrors: 0` (21/11); gate bloqueante em `deploy-gates.yml:232`, que falha com qualquer warning (`scripts/check-eslint-baseline.mjs:9`).
- **Regras type-aware fora; config de 1.659 linhas — PERSISTE.** Avaliei o config com plugins simulados: `no-floating-promises`, `no-misused-promises`, `no-unsafe-return` e `switch-exhaustiveness-check` não existem na config efetiva (só nos comentários `eslint.config.js:777,1114,1168`). 1.659 linhas; no bloco principal, 253 de 377 chaves têm mais de uma definição (682 redundantes; 28/11: 252); 7 regras `no-restricted-*` sem opções (28/11: 8). `reportUnusedDisableDirectives: 'off'` (`:66`).
- **Erros engolidos (282 + 57) — PIOROU/PERSISTE.** `catch` vazio ou só com comentário: 288 (2 + 286) de 1.221; só 612 (50%) têm log, rethrow ou toast (heurística por regex). `.catch` que engole: 54 (`=> {}`, comentário, `undefined`, `null`) mais 28 que devolvem `[]`/`false` sem log. `no-empty` (`:1235`) não pega bloco com comentário.
- **Prettier (507 fora; sem workflow) — PIOROU.** Pelo menos 635 de 3.851 arquivos fora do padrão (371 de produção), sem contar a ordem de classes do plugin. `grep -ri "prettier\|format:check" .github/workflows` = 0. Só `lint-staged` formata (`package.json:333-340`).
- **172 `eslint-disable` (104 de `exhaustive-deps`) — PERSISTE.** 170 em 125 arquivos (103); o baseline segue em 172 (23/11), meta 80 até 31/03/2027; 129 sem ` -- motivo`.
- **`console.log` (4) — PERSISTE.** 5 referências: 2 chamadas reais e condicionadas (`src/lib/notifications-metrics.ts:188`, `src/utils/performance-budget.ts:36`), 3 do próprio logger. `console.*`: 42 em 19 arquivos, nenhum fora de `.console-baseline.json` (22 arquivos, 39 ocorrências; gate em `deploy-gates.yml:343`).
- **TODO baseline 6 — PERSISTE.** Os 6 são a palavra "TODO" em português (ex.: `src/contexts/AuthContext.tsx:256`): 0 marcadores reais. `meta.target: 30` é maior que o atual.

#### Checklist
- Linter strict sem warnings ignorados: **em parte**. Formatter: **não atende**.
- Pre-commit hooks: **atende** — `.husky/pre-commit` (parse do config, lockfile, `lint-staged`), `commit-msg` (commitlint), `pre-push` (`lint:baseline`).
- Guia de estilo: **não atende** (`CONTRIBUTING.md` e `AGENTS.md` cobrem fluxo, não código).
- Code smells / SOLID: **não atende** (576 funções >15; 10 arquivos >1.000 linhas).
- Error handling consistente: **não atende**.
- Commits semânticos: **atende** — 96 dos 100 últimos commits da main (14–25/12) no padrão, 100 com `(#PR)`; 26 escopos fora do `scope-enum`, que é só aviso (`commitlint.config.js:36`).
- Template de PR: **atende** (`.github/PULL_REQUEST_TEMPLATE.md`).
- Sem `console.log`: **em parte**. Sem TODO não rastreado: **atende**.
- Sem segredos: **em parte**. Em 13.254 arquivos versionados não achei JWT `service_role`, `sb_secret`, token GitHub ou chave privada. Achei: JWT `role=anon` fixo em `src/integrations/supabase/client.ts:27`, repetido em `supabase/baseline/20261224231000_baseline_schema.sql:70633`, `docs/db/BACKUP_SCHEMA_ONLY_2026-12-15.sql:70633` e `supabase/migrations-snapshot/ALL_IN_ONE.sql:91310`; outro JWT `role=anon` em `docs/HANDOFF-2026-05-07.md:319`; texto no formato de AWS Access Key ID em `docs/redeploy/REDEPLOY-FASE2-EXECUTION-LOG.md:168` (exemplo de teste de push protection); `.env.production` versionado só com `VITE_ENABLE_NAV_METRICS`. A API do GitHub devolve o repositório como público (`"private": false`) — vale conferir na dim. 16.

#### Achados novos
- Dependabot gera `chore(deps)(deps): …`, fora do padrão (`prefix` com escopo + `include: "scope"`, `.github/dependabot.yml:18-19`).
- O pre-commit regrava snapshots de PDF com `vitest -u` e faz `git add` sozinho (`.husky/pre-commit:24-32`), então o snapshot aceita qualquer mudança de layout.
- `@typescript-eslint/parser ^8.59.3` e `eslint-plugin ^8.75.0` com faixas diferentes (`package.json:438-439`); o lock resolve ambos em 8.75.0.

#### Gaps para 10/10
Regras de promessa e de exaustividade ativas; `catch` mudo proibido; Prettier cobrado no CI; config sem redundância; `eslint-disable` com motivo; guia de estilo.

#### Ações
- **Prettier no CI, só arquivos alterados, depois de um commit de formatação em massa** — M · B · Config · `.github/workflows/deploy-gates.yml` (PR para o dono) · critério: `npm run format:check` = 0 e step bloqueante.
  ```yaml
  - name: Prettier (arquivos alterados)
    run: git diff --name-only --diff-filter=ACMR origin/${{ github.base_ref }}...HEAD -- 'src/**/*.ts' 'src/**/*.tsx' 'src/**/*.css' | xargs -r npx --no-install prettier --check
  ```
- **Regras de promessa por ratchet** — A · M · Config · `eslint.config.js`, `.eslint-baseline.json` (o gate já conta por arquivo) · critério: baseline gravado e nenhum novo.
  ```js
  '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: true }],
  '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
  '@typescript-eslint/switch-exhaustiveness-check': 'error',
  ```
- **Proibir `catch` mudo** — A · M · Config · substituir o `no-restricted-syntax` sem efeito de `eslint.config.js:1267` · critério: 288 no baseline, descendo.
  ```js
  'no-restricted-syntax': ['error', { selector: 'CatchClause > BlockStatement[body.length=0]',
    message: 'catch mudo: use logger.warn(...) ou justifique no eslint-disable' }],
  ```
- **Enxugar `eslint.config.js`** — B · B · Config · remover as 682 definições redundantes e as 7 sem efeito · critério: JSON de regras efetivas idêntico antes e depois.
- **`eslint-disable` com motivo** — M · B · Config · `scripts/check-eslint-disable-baseline.mjs` passa a contar diretivas sem ` -- ` (129 hoje) como segundo ratchet · regravar o baseline em 170 · critério: 129 → 0.
- **Tirar o `-u` automático do pre-commit** — M · B · Config · `.husky/pre-commit:24-32` · critério: mudança de layout falha até o snapshot ser revisto.
- **Prefixo do Dependabot** — B · B · Config · `prefix: "chore"` em `.github/dependabot.yml:18,88`.
- **Guia de estilo de uma página** — B · B · Documentação · `docs/STYLE_GUIDE.md` (camadas, nomes de arquivo, erros, query keys) e link no template de PR.

### 16. Segurança — 3,5/10 (28/11: 4) · peso ×3

**Veredito.** Avanço real (CSP sem terceiro, credenciais de fornecedor no Vault, contexto do `mcp-server`, listagem anônima do `art-files`). A nota cai porque o risco nº 1 de 28/11 segue sem rotação comprovada, o repositório continua público com o scan de histórico vermelho, e apareceu um vazamento que a linha de base não viu: qualquer usuário logado lê token Cloudflare, chaves de fornecedor e o segredo dos crons.

**Conferido ao vivo em 25/12.** GitHub: repositório público; CodeQL com 53 alertas abertos (26 high, 27 medium, 0 critical); secret scanning 0 abertos; Dependabot 0; GitHub Pages ativo a partir de uma `gh-pages` órfã. n8n: a `service_role` do Gifts segue escrita em 2 workflows inativos (18 ocorrências do mesmo token, validade até 2036); 93 webhooks em workflows ativos sem autenticação. Supabase: edges de teste e as 3 do Bitrix seguem publicadas. O conector GitHub usado pelos agentes tem escopos de administração (`admin:org`, `admin:enterprise`, `delete:packages`, `workflow`): vale reduzir.

#### Situação dos achados de 28/11

| # | Achado de 28/11 | Situação | Evidência (28/11 → hoje) |
|---|---|---|---|
| 1 | `service_role` de produção exposta (n8n + Drive); chaves legacy habilitadas | **PERSISTE**; n8n conferido ao vivo (ver "Conferido ao vivo"); Drive NÃO AUDITADO | `PENDENCIAS.md:1049` — rotação segue "pendência mais antiga", sem registro posterior; `contexto:stats.md` `secret_rotation_log` = 0 linhas; a anon JWT legacy emitida em 02/01/2026 (mesma emissão da chave vazada, expira 2036) continua canônica em `src/integrations/supabase/client.ts:27` e no dump de 24/12 `supabase/baseline/20261224231000_baseline_schema.sql:70633` → indício forte de que o JWT secret não foi rotacionado |
| 2 | Repo público, 7 segredos no histórico, gitleaks falhando, #2261 sem dono | **PERSISTE** | GitHub hoje: `visibility: public`. #2261 fechada 29/11, #4242 fechada 10/12, **#4928 aberta desde 11/12, sem responsável** (SLA da própria issue: 24 h/7 dias). Scan agendado de histórico: **11 falhas seguidas (14–24/12)** no passo "Run Gitleaks" + 3 cancelados (13 dias → 11 dias). Secret scanning do GitHub: 0 abertos, 1 resolvido |
| 3 | Cabeçalhos bons, mas CSP libera `cdn.gpteng.co` | **CORRIGIDO** | `vercel.json:134` sem `gpteng` (0 ocorrências em `src/`, `public/`, `index.html`); HSTS preload `:114`, `X-Frame-Options: DENY` `:122`, nosniff `:118`, Referrer `:126`, Permissions `:130`; `script-src` sem `unsafe-inline/eval` |
| 4 | CORS `*` via `String.fromCharCode(42)` em ~26 edges | **PERSISTE** | `_shared/cors.ts:20,241`; **28 edges** usam o CORS público (26 → 28), entre elas `mcp-server`, `sync-external-db`, `process-queue`, `expert-chat`, `migrate-helper` |
| 5 | Storage: 6 buckets com SVG; `personalization-images` INSERT em qualquer caminho; anon lista `art-files/quotes/` | **PARCIAL** | SVG: 6 → **6** (`contexto:storage.md`: art-files, component-media, mockup-art-files, personalization-images, quarantine, supplier-logos). INSERT livre persiste: 2 policies só com `bucket_id` (`contexto:policies.md:1184` e `:1199`) anulam a que exige prefixo (`:1213`); `avatars_auth_insert` idem (`:1227`). Listagem anon de `art-files`: **corrigida** (policies `:1222-1225` só `authenticated`). 11 buckets, 0 públicos |
| 6 | `receive-crm-callback` só com API key estática | **PARCIAL** | Ainda `x-api-key` estática, sem HMAC do corpo (`receive-crm-callback/index.ts:124-125`); ganhou comparação timing-safe (`:95`), rate limit 300/min, limite de 64 KB e janela de 7 dias por `occurred_at` (`:108`) — o campo vem do próprio corpo, não é anti-replay real. `product-webhook` (HMAC+nonce+timestamp) e `webhook-inbound` (HMAC) mantidos. Webhooks do n8n (ao vivo): 93 nós em 90 workflows ativos, todos sem autenticação |
| 7 | `npm audit` 0; Dependabot 0; edges de teste em produção | **MANTIDO / PARCIAL** | `npm audit`: 0 em 1.158 dependências (0 → 0); Dependabot: 0 alertas abertos. `test-cart-rls` e `test-contract-orchestrator` saíram do repo; restam `test-inventory-orchestrator`, `load-test`, `rls-integration-tests`, `audit-suite`, `full-op-diagnostics`, `migrate-helper` (410), `e2e-cleanup`. `deploy-edge-functions.yml` não exclui nenhuma. Em produção (lista ao vivo de 111 funções): essas seguem publicadas, e também `test-cart-concurrency`, `test-cart-limit`, `test-cart-rls` e `test-contract-orchestrator`, que já não têm código no repo |
| 8 | LGPD: sem registro de consentimento; anon grava telemetria | **PARCIAL** | Há `consent_logs` + `ConsentGate` (`src/components/layout/MainLayout.tsx:120`), mas fail-open (`src/hooks/legal/useConsentGate.ts:16`) e só **3 linhas para ~90 usuários** (`contexto:stats.md`). Anon segue gravando em `analytics_events`, `catalog_analytics`, `frontend_telemetry`, `product_views`, `search_analytics` sem consentimento (`contexto:policies.md`) |
| 9 | `mcp-server`: contexto da chave em variável global | **CORRIGIDO** | Contexto por requisição via `authInfo.extra.authCtx` (`mcp-server/index.ts:219-220,533`) + `request_scope_test.ts`; 0 chaves emitidas |
| 10 | `crm-db-bridge`: mutação sem validar `data`; delete por filtro sem limite | **PERSISTE** | `crm-db-bridge/index.ts:747` (`update(data as any)`) e `:769-772` |
| 11 | `sync-external-db` no `CRON_SECRET` compartilhado; ref fixo em `quote-sync-promo-champions` | **PERSISTE (agravado por N1)** | `CRON_SECRET` em **15 edges** (~10 → 15); URL de outro projeto fixa em `quote-sync-promo-champions/index.ts:25` |
| 12 | Saída do Bitrix24 | **PARCIAL** | Edges `bitrix-sync`, `sync-quote-bitrix`, `quote-sync` removidas do repositório, mas ainda publicadas em produção (ao vivo). Restam: 46 arquivos em `src/` (ex.: `Bitrix24Tab.tsx`), `BITRIX24_*` em `secrets-manager/index.ts:23-26`, `*.bitrix24.com(.br)` no `connect-src`, 7 nomes de coluna `*bitrix*` em 13 tabelas. Nenhum token Bitrix nem webhook n8n no repo (só exemplos) |
| 13 | GitHub Pages ativo, pedindo decisão | **PERSISTE** | Pages público a partir de `gh-pages` (legacy): 20 pastas `e2e-report/`, último commit 02/10/2026; **nenhum workflow da `main` publica mais** (0 referências a `gh-pages`) → site órfão |

#### Checklist da dimensão

- **OWASP Top 10** — não atende: A01 (N1, storage), A02 (credenciais em texto puro), A03 (N2), A05 (CORS `*`, Pages órfão, mapa público), A07 (rotação pendente).
- **Headers** — atende em parte: completos; sobram no CSP `https://vercel.live` (script/frame), `*.lovable.app`, `api.lovable.dev`, `*.bitrix24.*`, `https://*.supabase.co` (qualquer projeto), `img-src https:` e `style-src-attr 'unsafe-inline'`; sem COOP/CORP.
- **CORS restritivo** — atende em parte: allowlist boa (`cors.ts:22-53`), 28 edges em `*`.
- **Dependências sem CVE** — atende (npm 0, Dependabot 0). CodeQL: **53 abertos (26 high, 27 medium, 0 critical)**, 1 high em código de app (`anonymize-user/index.ts:134`); imports `npm:` das edges fora do Dependabot.
- **Rotação de segredos** — não atende: política em `docs/ci/SEGREDOS.md`, execução sem evidência (`secret_rotation_log` = 0). Única rotação comprovada: `mcp_kv_shared_secret_v2` em 28/11 (`contexto:vault.md`).
- **Criptografia** — atende em parte: TLS+HSTS; Vault com 21 segredos; `integration_credentials.secret_value` em **texto puro** (~20 linhas, com `service_role` de 3 outros projetos — `secrets-manager/index.ts:16-41`), legível via API por qualquer admin (`contexto:policies.md:405`).
- **LGPD** — atende em parte: `docs/LGPD.md` (28 linhas), `anonymize-user`, purge de `login_attempts` em 90 dias. Faltam encarregado/DPO nomeado (0 ocorrências), consentimento do visitante anônimo, inventário (clientes dos orçamentos, rastreio de leitores de revista com IP/fingerprint, `bot_detection_log` ~110,6 mil linhas com IP) e eliminação de dados de clientes.
- **Sanitização** — atende em parte: front com 1 `dangerouslySetInnerHTML`, sanitizado (`chart.tsx:78`), 0 `innerHTML/eval`; SSRF coberto (`ssrf-guard`/`external-fetch` em 19 edges, allowlists em `image-proxy`, `analyze-logo-colors`, `generate-mockup`); `mcp-query` desativada (410). Falha: N2.
- **Upload** — atende em parte: `secure-upload` valida MIME + magic bytes + 10 MB + VirusTotal fail-closed e quarentena; mas há **12 `.upload(` diretos no front** e o Storage aceita SVG e caminho livre.
- **API keys com escopo e expiração** — atende em parte: chaves MCP com hash SHA-256, escopo, expiração e step-up; `CRM_CALLBACK_API_KEY` e `CRON_SECRET` estáticos e compartilhados.
- **Webhooks assinados** — atende em parte (item 6); saída assinada com HMAC (`webhook-dispatcher/index.ts:172`), comparação não timing-safe em `:67`.
- **CSRF** — atende: sem cookie de sessão; `frame-ancestors 'none'`, `form-action 'self'`.
- **Rate limiting** — atende em parte: 21 edges com limitador, guarda de insert anônimo no banco, `bot_detection_log`; Turnstile fica inerte sem `TURNSTILE_SECRET_KEY` (`check-login/index.ts:35-38`) — estado em produção não verificável.
- **Pen test** — não atende: sem relatório; só CodeQL, fuzz semanal e gitleaks.
- **Segredos versionados (varredura de hoje)** — nenhum segredo privado vivo na árvore:
  - chave **pública** anon de produção (JWT): `src/integrations/supabase/client.ts:27`, `supabase/migrations/20260601140100_fix_cron_connections_auto_test_hardcode_url.sql:19`, `supabase/baseline/20261224231000_baseline_schema.sql:70633`, `supabase/migrations-snapshot/SCHEMA_LIVE.sql:70630`, `ALL_IN_ONE.sql:91310`, `docs/db/BACKUP_SCHEMA_ONLY_2026-12-15.sql:70633`;
  - chave **pública** anon de outro projeto: `docs/HANDOFF-2026-05-07.md:319`;
  - publishable pública: `.gitleaks.toml:21,23`, `docs/BUG_REPORT_20260526.md:22`;
  - **privado, já rotacionado**: segredo do `mcp_kv` (48 hex) em `supabase/migrations/20260616161531_create_mcp_kv_token_store.sql:17,31`, `20260616211558_mcp_kv_refresh_lock.sql:15` e `ALL_IN_ONE.sql:153626,153640,154936`;
  - ID com formato de chave AWS usado como isca de push protection (sem a chave secreta): `docs/redeploy/REDEPLOY-FASE2-EXECUTION-LOG.md:168`, `.gitleaks.toml:60`;
  - `.env*`, workflows, `e2e/` e `scripts/`: sem segredo. ações de terceiros fixadas por SHA (374 referências em workflows; as demais são ações locais), 0 `pull_request_target`.

#### Achados novos

- **N1 — CRÍTICO: 8 RPCs devolvem segredos do Vault a qualquer usuário logado.** `SECURITY DEFINER`, sem checagem de papel no corpo, `EXECUTE` para `authenticated` (`contexto:snapshot.json`, `execute_api_roles`, calculado por `has_function_privilege` — `scripts/supabase_snapshot/snapshot.py:460`):
  - `fn_get_cf_credentials`, `fn_get_cf_api_token`, `fn_get_cf_account_id` (token Cloudflare com escrita em Images/Stream);
  - `fn_get_asia_api_key`, `fn_get_asia_secret_key`, `fn_get_spot_access_key`, `fn_get_sm_session_cookie` (credenciais de fornecedores);
  - `get_edge_function_secret(_name)` — entrega `CRON_SECRET` e os segredos do dispatcher, que abrem as 15 edges de cron, inclusive `sync-external-db` (upsert de até 1.000 produtos).
  - Corpos em `contexto:functions/public/<nome>__*.sql`. Causa: a migration `20260703214322_grants_self_healing_weekly.sql:20` dava `GRANT ... TO anon, authenticated` em toda `fn_*`; o job foi corrigido (cron 289 em `contexto:cron.md:68`, hoje só `service_role`), mas os grants antigos ficaram. As migrations revogam `get_edge_function_secret` 6 vezes e produção mostra o grant de volta. Confirmado por catálogo e corpo; **não explorado** (auditoria só leitura). Se o cadastro estiver aberto, vale para qualquer pessoa.
- **N2 — ALTO: `send-transactional-email` é relay de phishing.** Qualquer autenticado escolhe destinatário e injeta HTML e link sem escape, saindo do domínio oficial (`index.ts:35,50,56`; contrato `data: z.record(z.unknown())` em `_shared/contracts/schemas/send-transactional-email.ts:30`). O comentário de `:48` diz que `approval_url` é validada — não é. Sem rate limit.
- **N3 — ALTO: a branch `contexto` publica o mapa de ataque de hora em hora num repo público:** `lints.md` (166 lints: 2 tabelas sem RLS, 25 views security definer, 7 RPCs anon), `functions.md` (papéis com EXECUTE + corpo das 1.558 funções — de onde saiu o N1), `policies.md` (1.254 linhas), `grants.md`, `cron.md`, nomes do Vault. Valores estão redigidos (0 JWT/chave no retrato), mas a redação é por regex (`snapshot.py:251-263`) e não cobre literal comparado com `<>`.
- **N4 — MÉDIO: gitleaks com isenções amplas.** 20 padrões de caminho (`docs/`, `tests/`, `e2e/`, `analise-*`, `rot/`…) e 20 commits isentos, **7 deles anotados "chave potencialmente ativa — [ROTACIONAR]"** (`.gitleaks.toml:108-128`).
- **N5 — MÉDIO: ratchet do CodeQL defasado:** `.codeql-alerts-baseline.json:3` aceita 38 high; hoje há 26 → 12 alertas novos passariam.
- **N6 — MÉDIO: 2 tabelas de backup sem RLS com SELECT/INSERT/UPDATE/DELETE para `authenticated`** (`contexto:lints.md:7-8`, `grants.md:109,112`); `_bkp_profiles_org_20261206` tem ~70 linhas de perfis.
- **N7 — BAIXO:** `rls-integration-tests` cria usuários reais em produção (`rls-integration-tests/index.ts:135-141`); policy órfã do bucket `signatures` (`policies.md:1202`); anon lista `supplier-logos` (`:1208`); o papel de leitura do snapshot recebe `pg_read_all_data` + `usage` no schema `vault` (`scripts/supabase_snapshot/README.md:105-107`).
- **N8 — fora do repo:** o token do conector GitHub usado nesta leitura tem escopos amplos (`admin:org`, `delete:packages`, `workflow`, `repo`); vale reduzir.

#### Justificativa da nota

Houve avanço real (CSP sem terceiro, segredo do MCP rotacionado e 21 segredos no Vault, contexto do `mcp-server`, listagem anon do `art-files`, edges Bitrix removidas, registro de consentimento). Mas o risco nº 1 segue sem rotação comprovada 27 dias depois, o repo continua público com o scan de histórico vermelho, e apareceu um vazamento que a linha de base não viu: qualquer vendedor lê token Cloudflare, chaves de fornecedor e `CRON_SECRET` — com o mapa disso publicado. Com N1, a rotação e o repo privado resolvidos, a nota vai para ~5,5.

#### Gaps para 10/10

- Nenhuma função que lê o Vault com EXECUTE para `anon`/`authenticated`.
- `service_role`/JWT secret rotacionados, chaves legacy desabilitadas, rotação periódica registrada.
- Repo (ou ao menos a branch `contexto`) privado; Pages desligado; scan de histórico verde sem isenção de chave ativa.
- Nenhuma credencial em texto puro em tabela.
- CORS sem `*` em edge sensível; todo webhook de entrada com HMAC + anti-replay.
- Storage sem SVG, com prefixo do dono; upload só pela edge.
- LGPD completa (encarregado, consentimento anônimo, inventário, eliminação de clientes).
- CodeQL sem high no app; pen test externo com relatório.

#### Ações corretivas

1. **Fechar as RPCs de segredo e rotacionar o que elas expõem** — Impacto A · Esforço B · Migration + Processo · nova migration; `scripts/check-security-definer-acl.mjs`
   ```sql
   DO $$ DECLARE s text; BEGIN
     FOREACH s IN ARRAY ARRAY['public.fn_get_cf_credentials()','public.fn_get_cf_api_token()',
       'public.fn_get_cf_account_id()','public.fn_get_asia_api_key()','public.fn_get_asia_secret_key()',
       'public.fn_get_spot_access_key()','public.fn_get_sm_session_cookie()',
       'public.get_edge_function_secret(text)'] LOOP
       EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', s);
       EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', s);
     END LOOP; END $$;
   ```
   No corpo de cada uma: `IF auth.role() IN ('anon','authenticated') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;`. Depois rotacionar `CRON_SECRET`, segredos do dispatcher/auto-test, `CF_API_TOKEN`, chaves Asia/SPOT e o cookie Só Marcas. Estender o gate de ACL para `authenticated`. **Aceite:** no retrato, `execute_api_roles` = `service_role` nas 8; consulta "funções que leem `vault.decrypted_secrets` com EXECUTE para anon/authenticated e sem guarda" = 0; rotações em `secret_rotation_log`.
2. **Rotacionar a `service_role` e desabilitar as chaves legacy** — A · M · Processo/Config · painel Supabase, n8n, secrets do GitHub (6 workflows), `client.ts:27` · agendar a janela de `PENDENCIAS.md:1049`, migrar para `sb_secret_`/`sb_publishable_`, apagar exports do Drive. **Aceite:** JWT legacy devolve 401; linha em `secret_rotation_log`; busca por JWT com o ref no export do n8n = 0.
3. **Tirar o mapa do público** — A · B · Config · GitHub · repo privado (ou mover `contexto` para repo privado) e desligar Pages/apagar `gh-pages`. **Aceite:** `visibility: private`, `has_pages: false`.
4. **Corrigir `send-transactional-email`** — A · B · Código · `send-transactional-email/index.ts`, contrato · escapar tudo que entra no HTML, validar `approval_url` contra a origem do app, restringir destinatário ao cliente do orçamento do chamador, rate limit.
   ```ts
   const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g,
     (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]!));
   ```
   **Aceite:** teste com `<script>`/`<a>` em `recipient_name` sai escapado; URL externa → 400.
5. **Credenciais de integração para o Vault** — A · M · Migration + Código · `integration_credentials`, `_shared/credentials.ts` · mover `secret_value`; até lá `REVOKE SELECT (secret_value) ... FROM authenticated`. **Aceite:** `select secret_value` como admin → 42501.
6. **Zerar o scan de histórico e apertar o gitleaks** — M · B · Config/Processo · `.gitleaks.toml` · triar #4928; tirar da allowlist os 7 commits "[ROTACIONAR]" só após rotação; trocar `docs/.*` por arquivos específicos. **Aceite:** 7 execuções agendadas verdes; #4928 fechada com evidência.
7. **Storage** — M · B · Migration · remover as 2 policies de INSERT livre (`policies.md:1184`, `:1199`) e a de `avatars` (`:1227`), tirar `image/svg+xml` dos 6 buckets, apagar a policy de `signatures`; levar os 12 uploads do front para `secure-upload`. **Aceite:** upload fora de `auth.uid()/` e upload de SVG → 403.
8. **CORS e webhooks** — M · M · Código · allowlist em `mcp-server`, `sync-external-db`, `process-queue`, `expert-chat`, `migrate-helper`; HMAC + timestamp + nonce em `receive-crm-callback` (padrão do `product-webhook`); timing-safe em `webhook-dispatcher/index.ts:67`; um segredo por cron. **Aceite:** origem não listada não recebe ACAO; callback sem assinatura → 401.
9. **Edges de teste fora de produção** — M · B · Config · `deploy-edge-functions.yml` · lista de exclusão (`test-*`, `load-test`, `rls-integration-tests`, `audit-suite`, `migrate-helper`, `mcp-query`) e `delete-orphan-edges`. **Aceite:** chamada a essas rotas → 404.
10. **CSP de produção enxuto** — B · B · Config · `vercel.json:134`, `public/_headers:24` · remover `vercel.live`, `*.lovable.app`, `api.lovable.dev`, `*.bitrix24.*`; fixar `connect-src` em `doufsxqlfjyuvxuezpln.supabase.co`. **Aceite:** `check:security-headers` falha se reaparecerem.
11. **LGPD** — M · M · Documentação/Processo/Código · `docs/LGPD.md`, `PrivacyPage.tsx` · nomear encarregado e canal, consentimento para telemetria anônima, inventário e retenção das tabelas com IP, fluxo de eliminação de clientes, `ConsentGate` fail-closed. **Aceite:** `consent_logs` ≥ nº de usuários ativos.
12. **CodeQL e pen test** — M · M · Config/Processo · baixar `.codeql-alerts-baseline.json` para 26 e zerar os high do app; contratar pen test externo anual com relatório em `docs/security/`. **Aceite:** baseline = contagem real; relatório com reteste.

### 17. Testes — 5,5/10 (28/11: 6) · peso ×2

**Veredito.** Muito teste escrito (2.308 arquivos Vitest, 582 specs E2E) e pouco teste executado: o portão de deploy roda 70 arquivos (3%), sem os cálculos de orçamento; 15 de 17 suítes SQL não têm executor; cobertura não é cobrada em lugar nenhum.

**Conferido ao vivo em 25/12.** Confirmado na API: `ci.yml`, `ci-security-drift.yml`, `e2e.yml`, `edge-integration-all.yml` e `contract-tests.yml` estão `disabled_manually`. São os únicos lugares onde rodariam a suíte Vitest completa, a cobertura, os testes de RLS por persona, a regressão E2E e os contratos. Ativos: `deploy-gates.yml`, `p0-suites.yml`, `edge-functions-deno-tests.yml`, `e2e-critical-flows.yml`, `e2e-cart.yml`, `e2e-freight.yml`, `e2e-quotes.yml`, `e2e-stock.yml` e `nightly-full.yml` (3 arquivos).

**Nota do consolidado.** A análise isolada sugeria 6. O consolidado fica em 5,5 por essa confirmação: teste que não roda não protege.

#### Achados de 28/11

| Achado | 28/11 | Hoje | Situação | Evidência |
|---|---|---|---|---|
| Arquivos de teste em `src` | 882 | **1.213** | melhorou | `git ls-files src \| grep -E '\.(test\|spec)\.(ts\|tsx)$'`; `tests/` tem mais 1.105. Vitest coleta **2.308** arquivos (`vitest.config.ts:64-162`), ~19.967 `it(`/`test(` |
| Specs E2E | 578 | **582** (1.723 `test(`) | igual | `e2e/**/*.spec.ts` |
| Testes de edge | 90 | **100** (65 `.test.ts` + 35 `_test.ts`) | melhorou | 36/112 funções com teste co-localizado; workflow novo `edge-functions-deno-tests.yml` (antes só 2 arquivos Deno rodavam); 28 "ao vivo" seguem sem runner (`:81-88`) |
| RLS/segurança | 39 | **46** (`tests/rls` 9 + `tests/security` 37) + 12 specs E2E | melhorou | — |
| Sem pgTAP | — | 0 `pgtap`/`pg_prove` em 94 workflows | PERSISTE | SQL próprio via psql/Docker PG17 |
| Carga sem k6 | — | scripts próprios, nenhum em workflow | PERSISTE | `scripts/massive-load-test.mjs`, `stress-burst.mjs`, `freight-quest-load-test.mjs` |
| Suíte completa não cabe no CI | >600 s | NÃO EXECUTADO; sem shard no Vitest | PERSISTE | `pool:'threads'`, `maxWorkers:2`, `retry:0` (`vitest.config.ts:166-169`); `ci.yml` roda `test:quality` com teto de 90 min (`:105,144`) e cobertura com 75 min (`:219`); `--shard` só em Playwright |
| Gate 2 roda 69 arquivos | 69 | **69 + 1 = 70 de 2.308 (3,0%)** | PERSISTE | `test:ci-core` (`package.json`) + `deploy-gates.yml:570`. Nenhum teste de cálculo de orçamento está no gate (`src/logic/quotes/calculations.test.ts`, `tests/unit/quote-calculations.test.ts`, `src/lib/__tests__/money.test.ts` só no `ci.yml`) |
| Thresholds 60/60/50/60 | `:201` | `vitest.config.ts:205-210` | PERSISTE no arquivo, **inócuo no CI** (N1) | — |
| `it.skip` / `describe.skip` / `it.todo` | 19 / 16 / 24 | **3 / 15 / 7** (+1 `it.fails`) | PARCIAL (melhorou) | `rg` em `src tests supabase/functions scripts`, sem `__deprecated__` |
| E2E `test.skip` incondicional / `test.fixme` | 16 / 12 | **11 / 11** (+6 `test.describe.skip`) | PARCIAL | `e2e/flows/p0/02..05-*.spec.ts` (checkout/idempotência/modo degradado declarados e pulados) |
| `tests/sql/quote-status-transitions` e `quote-discount-invariant` fora do CI | fora | **fora** | PERSISTE | ganharam script npm (`package.json:102-103`), nenhum workflow chama. De **17 suítes** em `tests/sql/*/`, **2** rodam (`device-trust`, `depara-categoria`: `deploy-gates.yml:616,620`); dos 9 `.sql` soltos, 4. **15 sem runner**, incl. `custom-kits-rls`, `promo-code`, `kit-quote`, `kit-fit-parity`, `esteira` (37 arquivos), `is-admin-supervisor` |
| `convert_quote_to_order` / `recalc_order_total` sem teste | 0 | estático + mock / **0** | PARCIAL | regex sobre o texto das migrations (`tests/p0/rls-data-integrity.test.ts:211-235`) e serviço com RPC mockada (`src/services/__tests__/quoteLifecycleService.test.ts:7-29`); nenhum executa a função. `recalc_order_total`: 0 ocorrências em testes |
| 973 erros de tipo em testes (baseline 855) | 973 | NÃO VERIFICÁVEL (tsc não roda aqui) | PERSISTE o gate ausente | `.tsc-tests-baseline.json` = 855; `check-tsc-tests-baseline` em 0 workflows/husky |
| Paridade front × banco | ausente | ausente | PERSISTE | só `tests/sql/kit-fit-parity` (sem runner); nada para `calculateQuoteTotals` × triggers |

#### Checklist
- **Cobertura >70% lógica crítica** — não atende: não medida hoje e nenhum threshold é cobrado no CI (N1, N2).
- **Unitários** — atende.
- **Integração API→DB** — em parte: Gate 2.5 com PG17 descartável (5 contratos, `deploy-gates.yml:603-620`) e `contract-tests.yml` com stack local; o resto mocka o client (304 arquivos).
- **E2E happy paths** — em parte: smoke bloqueante de 8 arquivos (`playwright.config.ts:181-191`, serial, 0 retries); regressão 4 shards × 2 projetos só em push na `main` (`e2e.yml:8-10`).
- **Contrato de APIs externas** — em parte: 24 testes em `tests/contracts` + 16 schemas Zod em `_shared/contracts/schemas`.
- **Carga/stress** — não atende.
- **RLS por papel** — em parte: `tests/rls/personas.test.ts` só com segredos e `continue-on-error: true` (`ci.yml:204-212`); `live-rls.test.ts` excluído (`vitest.config.ts:156`); Gate Q05 (anon) bloqueante.
- **Mocking** — em parte: 2.942 `vi.mock` em 932 arquivos, sem MSW; 256 arquivos de teste leem código-fonte como texto (asserção de estrutura, não de comportamento).
- **Fixtures/factories** — em parte: `tests/factory/index.ts`, `tests/fixtures` (13), `e2e/fixtures` (11), `e2e/helpers` (39); sem seed determinístico de E2E.
- **<5 min no CI** — não atende: tetos de 45/90/75 min; `docs/ci/METRICAS_SEMANAIS.md:69` registra p95 (30 d) do Deploy Gates em 556 min (inclui fila; dado do repo de 15/12, não reverificado).
- **Determinísticos** — em parte: política escrita (`docs/TEST_STABILITY_POLICY.md`), quarentena vazia (`e2e/quarantine.json`), `retries: 1` no CI (`playwright.config.ts:43`); mas **296** `test.skip(...)` em runtime dependentes de dado/ambiente, 297 `waitForTimeout` em 104 arquivos de `e2e/`, `Math.random` em 44 arquivos de teste; P0 Suites com 5 falhas seguidas e Deno Tests com 3 (`METRICAS_SEMANAIS.md:23-25`).

#### Achados novos
- **N1 — Threshold de cobertura zerado em todo o CI**: `--coverage.thresholds.*=0` em `ci.yml:249-252, 300-303, 511-514` e `edge-integration-all.yml:81-84`; `check:critical-coverage` é `continue-on-error` (`ci.yml:270-271`).
- **N2 — Gate noturno de cobertura mede 2 arquivos-fonte** (`theme-presets.ts`, `ProductSparkline.tsx`): `nightly-full.yml:73-83` + `test:ci-core:coverage`.
- **N3 — Testes contra produção**: E2E usa `secrets.VITE_SUPABASE_URL` (`deploy-gates.yml:667`; comentário em `e2e.yml:9`); `tests/edge-functions/live/` (119 arquivos) roda em push na `main` (`edge-integration-all.yml:108`).
- **N4 — `check-min-tests` com `min: '1'` por shard** (`e2e.yml:257`): com ~296 skips condicionais, shard quase vazio passa.
- **N5 — Matriz rota × teste**: 54/56 rotas "críticas" (96,4%) por casamento de string, sem gate e sem data (`artifacts/route-test-matrix.md:3,46`); cobre 56 das 172 rotas.
- **N6 — 13 arquivos Vitest excluídos por drift de UI + 12 em `tests/__deprecated__`** (`vitest.config.ts:109,137-150`).

#### Justificativa da nota
Volume cresceu (+38% em `src`), desligados caíram e os testes Deno passaram a rodar. Mas nenhuma das três ações de 28/11 foi concluída: o gate de deploy segue em 3% dos arquivos e sem os cálculos de orçamento, 15 de 17 suítes SQL não têm runner, a suíte não é shardeada e a cobertura não é cobrada em lugar nenhum.

#### Gaps para 10 e ações
- **Rodar as 17 suítes SQL** — Impacto A · Esforço B · Config · `deploy-gates.yml` (Gate 2.5), `package.json` · job em matriz `suite: [quote-transitions, quote-discount-invariant, custom-kits-rls, promo-code, kit-quote, anon-codigo-fornecedor, spot-catalog-sync]` com `run: npm run test:${{ matrix.suite }}:postgres`; criar scripts npm para as 8 sem script (`esteira/run.sh`, `is-admin-supervisor/run.sh`, `crm-deal-*/run.sh`, `kit-fit-parity`, `quote-comments`, `spot-customization-ingest`, `medallion-1-1`) · aceite: 17/17 em PR que toque `supabase/migrations/**`, job em `deploy-ready.needs`.
- **Teste comportamental de `convert_quote_to_order` + `recalc_order_total`** — A · M · Código · novo `tests/sql/quote-to-order/` · fixture com orçamento aprovado (2 itens + personalização); asserts: pedido e itens criados, total = soma, 2ª chamada recusada, status `converted`, rollback em erro · aceite: suíte no Gate 2.5.
- **Cálculo de orçamento no Gate 2** — A · B · Config · acrescentar a `test:ci-core`: `src/logic/quotes src/lib/__tests__/money.test.ts tests/unit/quote-calculations.test.ts src/hooks/quotes/__tests__`.
- **Cobertura cobrada por diretório crítico** — A · B · Config · `vitest.config.ts` + remover os `=0` do `ci.yml`:
  ```ts
  thresholds: { lines: 60, functions: 60, branches: 50, statements: 60,
    'src/logic/quotes/**': { lines: 90, branches: 85, functions: 90, statements: 90 },
    'src/lib/money*.ts': { lines: 95 }, 'src/services/quote*.ts': { lines: 70 } }
  ```
  aceite: PR que reduza a cobertura de `src/logic/quotes` falha.
- **Shardear o Vitest** — M · B · Config · `ci.yml` job `quality`: `matrix.shard: [1,2,3,4]`, `npx vitest run --shard=${{ matrix.shard }}/4 --reporter=blob`, job final `vitest run --merge-reports` · aceite: 2.308 arquivos em <15 min de parede.
- **Ligar `npm run typecheck:tests` no Gate 1** e voltar a ≤855 — A · B · Config.
- **E2E fora de produção** — A · A · Config/Processo · branch Supabase ou stack local com seed; trocar os 296 skips por fixtures; `check-min-tests` com mínimo real e teto de % pulado.
- **Paridade front × banco** (mesmo fixture em `calculateQuoteTotals` e nos triggers) — A · M · Código.
- **Carga agendada** (k6 ou os scripts atuais) contra ambiente não-produtivo, com p95 como limite — M · M.
- **Corrigir o gate noturno de cobertura** (N2) — M · B.

### 18. Tipagem / Type safety — 6/10 (28/11: 6) · peso ×2

**Veredito.** `strict` ligado, zero `any` em `src`, asserções em queda e status de orçamento tipado. Duas regressões medidas anulam o ganho: chamadas sem tipo subiram 36% (200 → 272) e o `types.ts` está muito mais defasado (26 tabelas reais e ~153 funções ausentes).

**Conferido ao vivo em 25/12.** `auto-regenerate-types.yml` está desativado; `regenerate-supabase-types.yml` está ativo, mas só roda por disparo manual.

#### Achados de 28/11

| Achado | 28/11 | Hoje | Situação | Evidência |
|---|---|---|---|---|
| Typecheck de produção | 0 erros | NÃO EXECUTADO | provável mantido | `.tsc-baseline.json` 0, `.tsc-ratchet-baseline` 0; `npm run typecheck` bloqueante (`deploy-gates.yml:227`) |
| Erros de tipo em testes / script fora de workflow | 973 × 855 | não medido; baseline 855; script em 0 workflows | PERSISTE | `package.json:250`; `grep -rn check-tsc-tests-baseline .github .husky` vazio |
| `strict`, `noImplicitAny`; sem `noUncheckedIndexedAccess` | 872 | **872** (arquivo de 30/10, meta 600 até 31/01/2027) | PERSISTE | `tsconfig.app.json:26,17`; gate 1.10 só barra regressão (`deploy-gates.yml:420-422`); `exactOptionalPropertyTypes` ausente |
| `untypedFrom`/`untypedRpc` | 200 | **272** (190 + 82) em 99 arquivos | **PIOROU (+36%)** | `rg '\buntyped(From\|Rpc)\s*(<[^(]*>)?\('` em produção, sem comentários nem o helper; `src/lib/supabase-untyped.ts:35`; 2º cliente sem tipo: `goldFrom` (`src/integrations/supabase/gold.ts:34`) |
| Resposta de edge com `as T` sem validação | 0 validadas | **2 de 64** `invokeEdge` | PARCIAL | opção `validate` + `zodValidator` criadas (`safeInvokeCall.ts:70-73,305-307`; `zodValidator.ts`); uso só em `freightQuoteService.ts:98` e `useIPValidation.ts:112`; `as T` segue em `:233,359,365`; RPC sem validação |
| `as unknown as` | 235 | **221** (baseline 224) | melhorou | script do repo |
| `as <Tipo>` | ~1.753 | **1.605** (baseline 1.633, meta 1.500) | melhorou | script do repo |
| `@ts-ignore` | 0 | 0; `@ts-expect-error` 1; `@ts-nocheck` 0 | mantido | — |
| `any` em produção | ~0 | `: any` 0 · `as any` 0 · `<any>` 3 | mantido | `gold.ts:34`, `supabase-untyped.ts:35`, `lazyWithRetry.ts:11`; `no-explicit-any: 'error'` (`eslint.config.js:102`) |
| Arquivos de produção com Zod | 21 | **27** | melhorou | `rg -l "from 'zod'"` |
| `quote_status` como `string` | string | união Zod de 10 valores | CORRIGIDO | `src/types/quote.ts:10-25`, igual ao CHECK `valid_quote_status` (contexto:`tables/public/quotes.md:112`) |
| `Profile.role` string / `AppRole` não derivado | manual | manual em `AuthContext.tsx:39,47` e `lib/roles.ts:9`; derivado só em `RolePermissionsPage.tsx:18` e `useRoleMigration.ts:16-18` | PARCIAL | valores batem hoje com o enum (contexto:`types-enums.md:7`) |
| `types.ts` defasado; drift só contra o commit anterior | faltavam 4 tabelas, 29 funções | **faltam 40 tabelas não-backup (14 são partições mensais; +39 `bkp_*`) e ~153 funções não-trigger; 37 tabelas do arquivo já não estão em `public` (19 foram para o schema `archive`, 18 não existem)** | **PIOROU** | types.ts: 420 tabelas, 198 views, 1.038 funções, 15 enums × retrato. Exemplos ausentes: `app_vitals`, `crm_seller_identity_links`, `product_edit_audit`, `stock_notes`, `saved_stock_views`, `system_error_logs`. `supabase gen types` só manual (`regenerate-supabase-types.yml:28,81`); Gate 1.2 compara com o commit-base (`deploy-gates.yml:246-250`); modos `--live`/`--generated` do script não são usados por nenhum workflow |

#### Checklist
- **strict** — atende no front; edges fora do `tsc` (`tsconfig.eslint.json` exclui `supabase/functions`), cobertas por `deno check` (`ci.yml:578-581`).
- **zero `any`** — atende em `src`; **não atende nas edges**: 113 `any` em código não-teste (`expert-chat` 44, `materials-api` 11), e o ESLint ignora `supabase/functions/**` (`eslint.config.js:49`).
- **tipos compartilhados front/back** — não atende: `src` não importa nada de `supabase/functions/_shared` (as 3 menções são comentários "mantenha sincronizado", ex. `src/lib/mcp/scopes.ts:4`); contrato de frete duplicado (`src/lib/freight/quoteContract.ts:66` × `_shared/freightQuoteContract.ts`); `createClient<Database>` em 3 de 118 nas edges.
- **enums/union** — em parte (acima).
- **generics** — atende (não auditado a fundo).
- **return types explícitos** — não atende: `explicit-module-boundary-types: 'off'` (`eslint.config.js:101`), sem `explicit-function-return-type`.
- **null safety** — em parte: `strictNullChecks` via `strict`; `no-non-null-assertion: 'off'` (`:113`); sem `noUncheckedIndexedAccess`.
- **validação runtime (Zod)** — não atende (2/64 edges, 0 RPC).
- **props completas** — atende por `strict` (não medido).
- **DB types gerados automaticamente** — não atende (manual e defasado).
- **zero `as` injustificado** — não atende (1.605 + 221).

#### Achados novos
- **N1 — 190 `untypedFrom` são gratuitos**: as 47 tabelas distintas chamadas já estão no `types.ts` (0 ausentes). O lint `scripts/lint-untyped-from.sh` exige exatamente isso, mas não há ratchet de contagem. Já em `untypedRpc`, 60 das 75 RPCs distintas não estão no `types.ts` e existem em produção (ex.: `fn_admin_ai_quota_summary`, `admin_health_check_gravacao`) — destravam com a regeneração.
- **N2 — ~47% do acesso direto a dados sem tipo de linha**: 272 chamadas sem tipo × 302 tipadas (`supabase.from(` 171 + `supabase.rpc(` 131).
- **N3 — Edges sem lint de tipo** (113 `any`).
- **N4 — Ratchet de indexed-access parado há 8 semanas** (872; meta 600 em 37 dias).
- **N5 — Consequência concreta da defasagem**: `supabase/functions/send-notification/index.ts:75-76` lê `notification_templates` no schema padrão, mas em produção a tabela só existe em `archive` (contexto:`tables/archive/notification_templates.md`; não há `tables/public/notification_templates.md`). Com `template_code`, a chamada deve falhar em runtime (não exercitado nesta sessão). No front, nenhuma das 37 tabelas obsoletas é consultada.

#### Justificativa da nota
Ganhos reais (asserções em queda, status de orçamento tipado, mecanismo de validação de resposta) anulados por duas regressões medidas: chamadas sem tipo +36% e `types.ts` bem mais defasado (4 → 26 tabelas reais ausentes, sem contar partições e backups; 29 → ~153 funções). Testes seguem fora do gate de tipos.

#### Gaps para 10 e ações
- **Regenerar `types.ts` e automatizar** — A · B · Config · `regenerate-supabase-types.yml` · acrescentar `schedule: - cron: '17 6 * * *'` e disparo ao fim de `db-apply-migration.yml`; job diário `node scripts/check-types-inventory-drift.mjs --generated <arquivo recém-gerado>` · aceite: 0 tabelas/funções vivas ausentes; drift vira alerta em ≤24 h.
- **Ratchet e migração de `untypedFrom`/`untypedRpc`** — A · M · Código · criar `.untyped-baseline.json` (272) + `scripts/check-untyped-baseline.mjs` no Gate 1.9; codemod `untypedFrom<T>('t')` → `supabase.from('t')` para as 47 tabelas já tipadas · aceite: `untypedFrom` = 0 antes da regeneração; `untypedRpc` = 0 depois.
- **`npm run typecheck:tests` no Gate 1** — A · B · Config.
- **Schema obrigatório nas bordas** — A · M · Código · ratchet `.edge-unvalidated-baseline.json` (62 → 0) começando por quotes, cart, crm; mover os schemas de resposta para um pacote único importado pelo front e pelas edges (o Vitest já resolve `_shared/contracts` — `vitest.config.ts:185-189`) · aceite: toda chamada `invokeEdge` nova sem `validate` falha no CI.
- **`AppRole` derivado** — M · B · Código · `src/lib/roles.ts:9` e `src/contexts/AuthContext.tsx:39`:
  ```ts
  import type { Database } from '@/integrations/supabase/types';
  export type AppRole = Database['public']['Enums']['app_role'];
  // Profile.role: AppRole | null
  ```
- **Lint de tipo nas edges** — M · M · Config · `deno lint` com `no-explicit-any` e baseline 113; `createClient<Database>` no helper compartilhado.
- **`noUncheckedIndexedAccess` no `tsconfig.app.json`** após zerar os 872 (3 arquivos por sprint, como previsto) — M · A.
- **`explicit-module-boundary-types: 'warn'` com ratchet em `src/services` e `src/lib`** — B · M.

### 19. Validação — 6,5/10 (28/11: 6) · peso ×2

**Veredito.** Transição de status validada no banco, CNPJ alfanumérico com teste e preço conferido no caminho oficial. Não chega a 7 porque limites de tamanho seguem fora do banco, não há schema compartilhado entre front e edge, e a validação do RPC é contornável por escrita direta na tabela.

#### Achados de 28/11

1. **CHECKs bons de dinheiro e status; nenhum de tamanho → PERSISTE.** Seguem status, desconto 0–100, markup 0–50, valores ≥ 0, quantidade > 0, preço ≥ 0. CHECKs de tamanho máximo: 0 em `quotes`, `quote_items`, `quote_item_personalizations`, `discount_approval_requests`. `notes ≤ 2000` existe só como `maxLength` (`QuoteBuilderNotesCard.tsx:74`).
2. **Edges: 60 de 112 com Zod; `sync-quote-bitrix` com `z.record(z.any())` → PARCIAL.** Import direto: 60 de 112 (igual); com os contratos de `_shared/contracts`, 76 de 112. Das 70 que leem o corpo, 69 validam; exceção `connections-hub-audit/index.ts:74` (`nv_edges3.py`). `sync-quote-bitrix` não existe mais. Frouxos que restam: `.catchall(z.any())` no callback do Champions (`receive-crm-callback/index.ts:81`) e `z.record(z.unknown|any)` em 6 edges (14 ocorrências). O ratchet (`.security/edge-zod-ratchet.json`, 7 edges, de 05/10) roda no CI mas está defasado: as 7 já usam Zod.
3. **Front: Zod em 21 arquivos; `zodResolver` em 4; builder à mão → PERSISTE.** Zod em 27 arquivos de produção; `zodResolver` nos mesmos 4; 21 arquivos com `<form>`. O builder usa `validateQuoteForm` (`safeParse` de 7 dos 11 campos, `src/lib/validations/quoteSchema.ts:73-104`); `quoteItemSchema` (`:48`) sem uso.
4. **Documentos BR duplicados; CNPJ alfanumérico rejeitado → CORRIGIDO (CNPJ), PARCIAL (duplicação).** `src/utils/masks.ts:13-80` aceita alfanumérico com DV; `cnpj-schema.ts` e `pixMask.ts:65-66` delegam; testes em `masks.test.ts:62-107` e `cnpj-api-contract.test.ts:47-49`; CHECK `^[0-9A-Z]{14}$` em `suppliers` e `issuer_companies`. Restam CPF duplicado (`pixMask.ts:42-58` × `masks.ts:109-125`) e `quotes.client_cnpj` sem CHECK.
5. **DOMPurify; 1 `dangerouslySetInnerHTML` → MANTIDO.** 1 (`src/components/ui/chart.tsx:78`); 0 `innerHTML =`; `react-markdown` sem `rehype-raw`.
6. **Mensagens PT-BR; triggers sem acento → PIOROU (pontual).** 21 mensagens sem acento em 9 funções de orçamento/desconto (heurística por palavras); 32 `RAISE` em inglês nos 4 RPCs de orçamento; e 4 linhas com caractere corrompido (U+FFFD) em produção — "Or�amento n�o encontrado" (`fn:update_quote_transactional:49,54,268,281`). O front repassa a mensagem do banco (`src/lib/security/sanitize-message.ts:85-102`).

Ações de 28/11: CNPJ alfanumérico feito; CHECKs de tamanho/formato não; builder com `zodResolver` não.

#### Checklist

- Front — **em parte** (27 arquivos Zod; 4 formulários com resolver; builder manual).
- Back — **em parte**: os RPCs validam forma do JSON, produto e variante ativos, URLs de arte (≤ 20, ≤ 2048), preço e gravação; as mesmas tabelas aceitam escrita direta sem nada disso (V1).
- Schema compartilhado — **não atende**: 0 import de schema entre `src/` e `supabase/functions/`; os 18 contratos de `_shared/contracts/schemas` existem só no lado edge.
- Mensagens claras — **em parte** (item 6); as novas de preço são boas.
- Upload — **em parte**: `secure-upload` faz allowlist, magic bytes, tamanho e exclui SVG (`index.ts:20-28,45-66,224-225`). Mas o bucket `personalization-images` aceita `image/svg+xml` e INSERT direto de qualquer autenticado (`ctx:storage.md`; `ctx:policies.md:1184,1199`), contornando o edge; `mockup-art-files` só tem assinatura conferida no front (`ArtFileUpload.tsx:108-113`).
- Formatos BR — **em parte**: CNPJ/CPF/CEP/telefone em `masks.ts` com teste; sem CHECK de formato em `quotes.client_email/client_cnpj`.
- Limites de tamanho — **não atende no banco** (71 `maxLength` no front).
- Sanitização — **atende**.
- Ranges — **em parte**: faltam CHECK em `quote_items.personalization_cost`, `discount_amount`, `discount_percentage`, `quotes.tax_amount`; `quote_items_color_required` está NOT VALID (`ctx:tables/public/quote_items.md:66`).
- Relação e transição — **em parte**: transição ✔; produto, variante e embalagem ✔; MOQ só em INSERT; o edge de envio não valida estado.
- Validadores com teste — **atende**: 17 arquivos de teste de CNPJ, `masks.test.ts`, `quoteSchema.minQuantity.test.ts`.

#### Achados novos

- **V1 (alto) — Validação do RPC contornável por escrita direta.** `authenticated` tem INSERT/UPDATE/DELETE em `quotes` e `quote_items` (`ctx:grants.md:773,779`) com RLS de dono; fora do RPC não rodam conferência de preço, forma do JSON nem checagem de produto ativo. O front ainda expõe um insert direto sem chamador (`src/services/quote-items-insert.ts:26-29`).
- **V2 (alto) — `personalization_cost` sem faixa nem conferência** (dim. 11, achado 1).
- **V3 (alto) — `quote-sync-promo-champions` não valida elegibilidade** (status, aprovação pendente, validade). O corpo é ignorado em favor do banco, o que é correto.
- **V4 (médio) — Texto corrompido em função de produção** (item 6); nada no CI detecta.
- **V5 (médio) — Upload direto ao bucket contorna os magic bytes** (checklist).
- **V6 (baixo) — `validateQuoteForm` ignora `notes`, `discountValue` e `validUntil`** que o schema declara (`quoteSchema.ts:85-93`); comentários corrompidos em `QuotePromoChampionsSync.ts:2-8`.

#### Justificativa da nota

Fecharam a transição de status no banco e o CNPJ alfanumérico com teste, e o preço passou a ser validado no caminho oficial; upload e sanitização seguem bons. Não chega a 7 porque limites de tamanho continuam fora do banco, não há schema compartilhado, o builder segue sem resolver, a validação do RPC é contornável por escrita direta e o envio ao Champions não valida estado.

#### Gaps para 10/10 e ações

Gaps: o que o RPC valida também valer na tabela; tamanho e formato no banco; schema único front × edge × RPC; mensagens em um padrão; upload por um caminho.

- **RPC como único caminho de escrita** — A · M · Migration · `quotes`, `quote_items`, `quote_item_personalizations` · `REVOKE INSERT, UPDATE, DELETE ... FROM authenticated`, mantendo UPDATE só das colunas que o front grava direto (`sort_order`, `issuer_company_id`, `is_latest_version`), ou levar as validações para triggers. Aceite: `POST /rest/v1/quote_items` como vendedor → 42501; E2E do builder verde.
- **Faixas e tamanhos no banco** — M · B · Migration ·
  ```sql
  ALTER TABLE public.quotes
    ADD CONSTRAINT chk_quotes_notes_len CHECK (notes IS NULL OR char_length(notes) <= 2000) NOT VALID,
    ADD CONSTRAINT chk_quotes_client_cnpj CHECK (client_cnpj IS NULL OR client_cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$') NOT VALID;
  ALTER TABLE public.quote_items
    ADD CONSTRAINT chk_qi_disc_pct CHECK (discount_percentage IS NULL OR discount_percentage BETWEEN 0 AND 100) NOT VALID;
  -- depois VALIDATE CONSTRAINT em cada uma e em quote_items_color_required
  ```
  Aceite: 0 constraint NOT VALID no domínio; `notes` de 2.001 caracteres recusado.
- **Elegibilidade no edge de envio** — A · B · Código · ver dim. 11.
- **Builder com schema único** — M · M · Código · `quoteSchema.ts`, `useQuoteBuilderState.ts` · `zodResolver(quoteFormSchema)` e `quoteItemSchema` no payload antes do RPC; schemas em pasta importável por Vite e Deno. Aceite: `validateQuoteForm` removido; teste cobre os 11 campos.
- **Mensagens do banco** — M · B · Migration+CI · regravar `update_quote_transactional` em UTF-8, acentuar as 21 mensagens, traduzir os 32 `RAISE`; gate que falha se o retrato tiver U+FFFD (`grep -c $'\xEF\xBF\xBD' functions/public/*.sql`). Aceite: 0 (hoje 2 funções).
- **Upload por um caminho** — M · B · Config+Migration · tirar `image/svg+xml` de `personalization-images` e as policies de INSERT direto (`ctx:policies.md:1184,1199,1213`); `mockup-art-files` via edge com magic bytes. Aceite: upload direto de SVG recusado.
- **Schemas frouxos** — B · B · Código · `receive-crm-callback/index.ts:81` (`.strict()`), `connections-hub-audit/index.ts:74` com schema; regenerar o ratchet.
- **CPF em um lugar** — B · B · Código · `pixMask.validateCpfDigits` delega a `masks.validateCpf`.

### 20. Operações (processos do time) — 4/10 (28/11: 4) · peso ×1

**Veredito.** As regras do `AGENTS.md` são claras e há postmortems. Mas ninguém além do autor revisa, os documentos de processo se contradizem e o repositório carrega ~1.644 arquivos de resgate, sinal de trabalho perdido e refeito.

**Conferido ao vivo em 25/12.** 97 PRs abertas em 25/12; #4928 (segredos no histórico) aberta desde 11/12 sem responsável; ruleset com 0 aprovações exigidas.

Justificativa: regras do `AGENTS.md` são claras, há backlog revalidado com evidência e postmortems; mas ninguém revisa, documentos de processo se contradizem e o repo carrega ~1.480 arquivos de "resgate" que mostram trabalho perdido e refeito.

#### Achados de 28/11
- **~34 PRs/dia, 0 aprovadas; CODEOWNERS = quem abre** — PERSISTE: 57/57 linhas → mesma conta; `AGENTS.md:71` manda mergear sem esperar ok; `.coderabbit.yaml` com `request_changes_workflow: false`, perfil "chill"; `CONTRIBUTING.md:278-288` assume bus factor 1. Volume ao vivo: 97 PRs abertas em 25/12.
- **8 PRs abertas** — PIOROU pelos registros: 183 PRs abertas e 256 branches locais em 09/12 (`docs/agentes/resgates/2026-12-09-…:9-13`); 61 branches e 42 PRs em 17/12. Hoje: 97 PRs abertas (ao vivo).
- **22 issues, 10 órfãs; #2261 sem dono** — PERSISTE. Ao vivo: #2261 fechada em 29/11; #4928 (mesmo tema) aberta desde 11/12 sem responsável; o repo registra 26 alertas de CI ativos em 15/12.
- **Pastas duplicadas; 2 postmortems** — PERSISTE a duplicação; postmortems: 5 (31/08, 17/09, 13/10, 02/12, 11/12) + 2 incidentes, espalhados em 5 locais com 2 templates.
- **Dependabot semanal; release-please pendente** — OK: `dependabot.yml` (npm + actions, segunda 06:00, 3 grupos); releases 1.25.0→1.29.1; 11 dias sem release.

#### Checklist
- Git flow documentado — em parte: `AGENTS.md` (128 linhas) × `CONTRIBUTING.md:153` (DDL por MCP/Dashboard), `:173` (edge publica no merge), `:284-288` (aprovação obrigatória) × `docs/BRANCH_PROTECTION.md:30` (1 aprovação).
- Code review (quem, SLA) — não atende ("sem SLA formal", `CONTRIBUTING.md:284`).
- Deploy documentado — em parte (defasado).
- Hotfix documentado — em parte: `HOTFIX_PATH.md` (31 linhas) cita conta `juca1` × time `promo-brindes-2027` do postmortem e um template com nome que não existe.
- Incidentes — em parte: severidades SEV1–3 e template; local do postmortem diverge (`incident-response.md:35` × `HOTFIX_PATH.md:20`).
- Backlog técnico visível — em parte: `docs/pendencias/_ordem.md` (reescrita 02/12: 63 P0 e 406 P1 revalidados, 232 P1 pendentes) e `docs/auditoria/2026-12-14/` (65 itens); `PENDENCIAS.md` da raiz (1.090 linhas) parado em 09/11; `STATUS.md:31` aponta label `tech-debt` ausente de `labels.yml` (28 labels, 2 esquemas de prioridade).
- Rotina de dependências — atende (sem pip/Deno).
- Rotina de segurança — em parte: 14 workflows de segurança/governança no repo (11 agendados), mas metade dos workflows consta desativada; `docs/SECURITY_ALERTS.md:9,11` ainda "⏳ Ativar"; triagem sem registro.
- Troubleshooting — em parte (`README.md:519`, `ONCALL.md`).
- Comunicação de mudanças — em parte: `CHANGELOG.md` (3.259 linhas) automático; nada para o usuário de negócio.

#### Achados novos
- **Custo de resgate**: `analise-prs` 666 arquivos, `recovery` 521, `analise-branches` 237, `docs/agentes/resgates` 38, `_resgate` 18. Registros: 23 PRs de agente fechadas sem merge (`docs/coordenacao/auditoria-prs-fechadas.md:3-5`); "uma feature de 864 linhas estava perdida e foi recuperada" (`2026-12-17-dossie…:13`); 199 branches com conteúdo fora da `main` em 09/12.
- **Protocolo multiagente abandonado**: `docs/coordenacao/reservas-ativas.md:13-17` sem reserva desde 19/10.
- **`STATUS.md:11-13` defasado** (migrations 3.147 × 3.439; workflows 89 × 94), embora diga que o CI reprova defasagem (check só em `ssot-supabase.yml:69`).
- **Sobras na raiz**: `.pr.md`, `.hermes.md`, `RELATORIO_CI*.md`, `CI_PROVA_P33.md`, `AUDITORIA_REDEPLOY… (1).md`, `audit-report.txt`.
- Positivo: commitlint + husky, template de PR com autorizações (111 linhas), 3 templates de issue.

#### Gaps e ações
- **Revisor independente nos caminhos de governança** — A · M · Config/Processo · conta de máquina para agentes + 1 aprovação humana (ou segundo agente com poder de bloquear) em `.github/**`, `supabase/migrations/**` · aceite: PR nesses caminhos não mergeia sem aprovação de outra identidade.
- **Uma fonte de regra** — A · B · Documentação · `CONTRIBUTING.md`, `docs/BRANCH_PROTECTION.md`, `docs/DEPLOYMENT.md`, `docs/agentes/banco-migrations.md:76-77` · reduzir a ponteiros para o `AGENTS.md`; check simples que reprova "apply_migration"/"auto-deploy" nesses arquivos · aceite: 0 instrução contrária ao `AGENTS.md`.
- **Limite de trabalho em aberto** — M · B · Processo · teto de PRs abertas por agente; PR de agente parada > 7 dias é fechada com resgate automático; usar ou remover `reservas-ativas.md` · aceite: ≤ 15 PRs abertas.
- **Backlog com dono e prazo** — M · B · Processo · migrar `docs/pendencias` para Issues/Project; arquivar `PENDENCIAS.md`; criar label `tech-debt`; ações de postmortem viram issue com dono.
- **Triagem semanal de segurança registrada** — M · B · Processo · `docs/seguranca/triagem-AAAA-SS.md`; atualizar `SECURITY_ALERTS.md`.
- **Arquivar resgates fora da `main`** — B · B · Documentação · mover as 5 pastas para branch `arquivo`; limpar a raiz.

## 3. Integrações externas (fora da média)

Como em 28/11, as integrações recebem nota própria e não entram na média ponderada. Notas: Bitrix24 5 (era 3), Promo Champions e eventos 5, pontes de dados 6,5 (era 6), n8n 3 (era 3).

**Conferido ao vivo em 25/12.** As três edges do Bitrix24 saíram do repositório, mas continuam publicadas em produção. O n8n foi lido inteiro (307 workflows), somente leitura: os achados de 28/11 persistem.

#### Bitrix24 — 5/10 (desligamento parcial)
- **Edges `bitrix-sync`, `sync-quote-bitrix`, `quote-sync` — PARCIAL:** saíram do repositório, mas as três seguem publicadas em produção (lista ao vivo de 25/12).
- **Front `QuoteBitrixSync.ts`, `handleSyncBitrix`, `useQuotes.ts:342` — CORRIGIDO**; no lugar, `QuoteCrmSync.ts` (RPC `fn_sync_quote_to_crm`) e `QuotePromoChampionsSync.ts`.
- **Ainda vivo:** aba Bitrix24 em `/admin/conexoes` (`src/pages/admin/AdminConexoesPage.tsx:9,324-336`); `BITRIX24_*` aceitos em `secrets-manager/index.ts:23-26`; ping em `_shared/connection-test-runner.ts:147-184,310-317`; CSP com `*.bitrix24.com` (`vercel.json:135`, `public/_headers:24`); `product-webhook/index.ts:483-521` resolve categoria por `categories.bitrix_id`. O documento de substituição põe isso nas PRs #5699 e #5703, fora da main lida.
- **Banco (retrato):** 0 tabelas `bitrix_*`; 23 colunas `bitrix*` em 11 tabelas e 4 views (inclui `v_products_public.bitrix_product_id`); 7 funções citam bitrix. Credencial em `integration_credentials`: NÃO VERIFICÁVEL.
- `QuoteCrmSync.ts:154-156,174` grava `synced_to_bitrix=true` para dizer "enviado ao CRM interno". Flags de desligamento: não há (código removido). `crm_deals` = 0 linhas.
- Checklist Bitrix (OAuth, rate limit, `UF_CRM_*`, loops): não se aplica ao que restou.

#### Promo Champions + eventos — 5/10
- **`quote-sync-promo-champions:16` ref fixo — PARCIAL:** URL vem de `PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL`, com fallback fixo (`index.ts:24-25,82-83`). Payload leva itens e gravações (`:133-146`); 422 se incompleto; 10 envios/h; idempotência por `updated_at`; timeout 15 s; só marca `sent` após 2xx. Auth por `x-api-key`, sem assinatura; sem fila nem retentativa.
- **`receive-crm-callback` reenvio ignorado — CORRIGIDO** (`index.ts:258-278`). Tem chave em tempo constante, 300/min, 64 KB, anti-replay, UNIQUE de idempotência. Resta: insere `result='applied'` antes de aplicar (`:244`); `invalid_transition:*` é gravado como `quote_not_found` (`:383`).
- **`crm-callback-reprocess:164` update direto — CORRIGIDO** (`:131` usa a RPC). Resta: lote em `received_at DESC` (`:110`).
- **`fn_apply_crm_callback` (retrato):** `sent→approved` e `draft→approved` aceitos; `approved→converted`; `expired` de qualquer estado menos `converted`; sem `FOR UPDATE`. Trava nova `trg_quotes_block_champions_owned_status` aplicada.
- **Trigger `fn_notify_champions_on_quote_status`:** HMAC-SHA256 com segredo do Vault. Marca `delivered` quando o pg_net só enfileirou; job 558 inativo — ninguém sabe se chegou (`itens-2026-12-14.csv:133`); sem retentativa; devolve ao Champions as mudanças vindas dele; `CHAMPIONS_RECEIVE_QUOTE_SYNC_URL` é de 10/07 (valor não exportado).
- **NOVO:** `notify-quote-client-response/index.ts:14` aponta para o projeto `rapjswienfhkobhlamxb`, que `quote-sync-promo-champions/index.ts:22-23` declara fora do DNS; sem timeout; erro vira 200; órfã (`contexto:codigo/INDEX.md:457`).
- **Barramento:** `eventos-inbox`, `eventos-despachante`, kit `promo-tarefas`/`vendor` NÃO EXISTEM na main (0 ocorrências). Existe outbox próprio: `webhook_outbox` (tentativas, backoff, `dead_letter`, `SKIP LOCKED`), job 635 a cada 2 min → `webhook-dispatcher` (HMAC, 3–5 tentativas, timeout 10 s, breaker), `webhook-inbound` (HMAC + idempotência), `product-webhook` (HMAC + nonce + janela). Ocioso em produção: `webhook_outbox`, `webhook_deliveries`, `inbound_webhook_events` = 0; o único `outbound_webhooks` foi desativado pela migration 20261224220000. O outbox marca `sent` no enfileiramento, não na resposta.

#### Pontes de dados — 6,5/10 (era 6)
- **`mcp-server` contexto global — CORRIGIDO** (`index.ts:216-221,531-534`); `mcp_api_keys` 0 linhas. `mcp-query` e `external-db-bridge` devolvem 410.
- **`crm-db-bridge` sem validar `data` — PERSISTE** (`index.ts:715,748,1005`); **delete por filtro sem limite nem auditoria — PERSISTE** (`query-policy.ts:528-533`). Mitigado: escrita exige `aal2` (`:1026`) e `VENDOR_WRITE_TABLES=[]` (`:228`). Allowlist, escopo por vendedor, breaker e kill switch mantidos.
- **`sync-external-db` com `CRON_SECRET` compartilhado — PERSISTE** (`index.ts:26-31`); mesmo segredo em 12 crons e 23 arquivos; 37 tabelas permitidas; nenhum cron a chama.
- **NOVO:** funções SQL chamam `cloudflare-deploy-mcp.adm01.workers.dev/mcp` sem cabeçalho de autenticação (`fn_xbz_dispatch_image_batch:25-43`); lado do worker NÃO VERIFICADO.

#### n8n — 3/10 (mantida; conferido ao vivo em 25/12)
- **Instância:** 307 workflows, 143 ativos; 23 citam o projeto do Gifts (13 ativos: ingestão de Asia, Spot, Só Marcas e XBZ). Os 13 ativos usam credencial cadastrada (`supabaseApi`), não chave no texto; o papel da chave guardada não é visível pela API.
- **Chave `service_role` do Gifts escrita no workflow — PERSISTE em 2 workflows inativos:** 18 ocorrências do mesmo token (validade até 2036) em `Sync-Produtos-Supabase→Bitrix24` (id `5wtMX4HiIxTrU8Ek`, 15 nós) e `Sync-imagens-b24` (id `zjzXYNA8czqGEHp4`, 3 nós). Se a chave ainda é aceita: NÃO VERIFICADO (não foi testada). Enquanto não houver rotação, quem lê o n8n lê a chave.
- **Tratamento de erro — PERSISTE:** 143 de 143 workflows ativos sem `errorWorkflow`.
- **Webhooks — PERSISTE:** 93 nós Webhook em 90 workflows ativos, todos sem autenticação (eram ~89), entre eles os de solicitar e cancelar pedido em fornecedor (Spot e XBZ).
- **Falhas:** o histórico guarda só ~48 h; nesse intervalo, 15 falhas (9 nos dois sincronizadores do XBZ).
- **Credenciais:** 78 cadastradas, de 25 tipos; os nós usam 39.
- **Fora do escopo do Gifts, mas grave:** `service_role` do Supabase self-hosted de outros sistemas em 86 pontos de 34 workflows (10 ativos) e 43 cabeçalhos ou tokens literais em 17 workflows ativos.
- O repositório segue sem versão dos workflows. `product-webhook` e `promogifts` não aparecem em nenhum workflow: o n8n só grava via `rest/v1`.

#### Fornecedores — crons de ingestão (retrato, 3 últimas execuções)
- XBZ (277, 616, 327, 266), Spot (641, 265, 598, 599, 643), Só Marcas (264, 219, 263, 594), Asia (541, 278, 224): todos `succeeded`; exceções: 1 "job startup timeout" em 213 e em 276. `supplier_products_raw` com autovacuum em 25/12; `supplier_freshness_alert_log` 0 linhas.
- Ressalva: "succeeded" de `fn_cron_safe_run` não prova dado novo; frescor por fornecedor NÃO VERIFICÁVEL sem SELECT.

#### Ações
- **Corrigir `notify-quote-client-response`** — A · B · Código · ler a URL do cofre, `AbortSignal.timeout(10000)`, logger estruturado; ou remover · aceite: 0 ocorrências do ref antigo em `supabase/functions`.
- **Confirmar entrega ao Champions** — A · M · Migration · reativar job 558 ou gravar `pending` e confirmar por `net._http_response`; pular o envio quando `current_setting('promo.quote_status_from_champions', true) = 'on'` · aceite: `webhook_dispatcher_log` com status HTTP real.
- **Callback sem "applied" otimista** — M · B · Código/Migration · inserir `result='error', error_message='pending'`; gravar o `detail` da RPC; `SELECT … FOR UPDATE` na função; reprocesso em `occurred_at ASC`.
- **Fechar o Bitrix** — M · B · Código · mergear #5699/#5703; depois remover colunas, `v_products_public.bitrix_product_id` e renomear `synced_to_bitrix`.
- **`crm-db-bridge`** — M · M · Código · validar chaves de `data` contra `COLUMN_SETS`; delete só por `id`; gravar em `admin_audit_log`.
- **Segredo próprio para `sync-external-db`** (ou remover a edge) — M · B · Config.
- **Assinar o corpo no envio ao Champions** e fila de reenvio via `webhook_outbox` — M · M · Código.
- **Leitura do n8n** para reauditar — A · B · Processo.

## 4. Scorecard consolidado

Pesos do roteiro: ×3 para Segurança, Autenticação, Autorização e Data integrity; ×2 para Banco de dados, Tipagem, Validação, Testes e Arquitetura; ×1 para as demais. Nota geral = soma de (nota × peso) ÷ 33.

| # | Dimensão | Peso | 28/11 | 25/12 | Δ | Pontos |
|---|---|---|---|---|---|---|
| 1 | Arquitetura | ×2 | 6 | **6** | = | 12 |
| 2 | Autenticação | ×3 | 4 | **4,5** | +0,5 | 13,5 |
| 3 | Autorização | ×3 | 4 | **3,5** | −0,5 | 10,5 |
| 4 | Banco de dados | ×2 | 6 | **6** | = | 12 |
| 5 | CI/CD | ×1 | 4 | **4** | = | 4 |
| 6 | Data integrity | ×3 | 5 | **6,5** | +1,5 | 19,5 |
| 7 | Documentação | ×1 | 5 | **4,5** | −0,5 | 4,5 |
| 8 | Infraestrutura / DevOps | ×1 | 4 | **4** | = | 4 |
| 9 | Logging / Monitoring | ×1 | 5 | **5** | = | 5 |
| 10 | Observabilidade | ×1 | 3 | **3** | = | 3 |
| 11 | Lógica de negócio | ×1 | 4 | **5** | +1 | 5 |
| 12 | Manutenibilidade | ×1 | 5 | **4,5** | −0,5 | 4,5 |
| 13 | Operacionalidade | ×1 | 4 | **4,5** | +0,5 | 4,5 |
| 14 | Performance | ×1 | 5 | **5** | = | 5 |
| 15 | Qualidade de código | ×1 | 6 | **5,5** | −0,5 | 5,5 |
| 16 | Segurança | ×3 | 4 | **3,5** | −0,5 | 10,5 |
| 17 | Testes | ×2 | 6 | **5,5** | −0,5 | 11 |
| 18 | Tipagem / Type safety | ×2 | 6 | **6** | = | 12 |
| 19 | Validação | ×2 | 6 | **6,5** | +0,5 | 13 |
| 20 | Operações (processos do time) | ×1 | 4 | **4** | = | 4 |
| | **Total ponderado** | **33** | 160 | **163** | | **163 ÷ 33 = 4,9** |

Leitura do quadro: 5 dimensões subiram (Data integrity +1,5; Lógica de negócio +1; Autenticação, Operacionalidade e Validação +0,5), 6 caíram meio ponto e 9 ficaram iguais. As duas quedas de peso triplo (Autorização e Segurança) vêm de achados que já existiam em 28/11 e não tinham sido vistos (seção 9).

## 5. Top 10 ações por ROI

Ordenadas por impacto sobre esforço, com o peso da dimensão como desempate. O detalhe de cada uma (SQL, arquivos, aceite) está na dimensão indicada.

| # | Ação | Dimensões | Impacto · Esforço | Tipo | Critério de aceite |
|---|---|---|---|---|---|
| 1 | Revogar o EXECUTE das 8 funções-cofre e rotacionar o que elas expõem (token Cloudflare, chaves Asia e Spot, cookie Só Marcas, segredos de cron e dispatcher) | 3, 16 | A · B | Migration + Processo | No retrato, as 8 só com `service_role`; rotações registradas em `secret_rotation_log` |
| 2 | Tirar o mapa do público: repositório privado (ou branch `contexto` em repositório privado) e GitHub Pages desligado | 16 | A · B | Config (decisão do dono) | `visibility: private`, `has_pages: false` |
| 3 | Corrigir `send-transactional-email`: escapar HTML, validar o link, restringir o destinatário, limitar a taxa | 16 | A · B | Código | Teste com `<script>` sai escapado; link externo devolve 400 |
| 4 | Remover de produção `seed_discount_test_users` e `cleanup_discount_test_data`, travar `profiles.email`, fechar os default privileges e varrer as 267 funções `SECURITY DEFINER` sem guarda | 3 | A · B/M | Migration + CI | Vendedor recebe 42501 ao mudar o próprio e-mail; funções vivas fora da allowlist = 0 |
| 5 | Rotacionar a `service_role` e o JWT secret, desligar as chaves legacy e limpar os 2 workflows do n8n | 16 | A · M | Processo/Config (decisão do dono) | JWT antigo devolve 401; busca pelo token no n8n = 0 |
| 6 | Backup de dados cifrado, fora do GitHub, com restore testado; PITR confirmado | 4, 8 | A · M | Config | 1 execução verde; nenhum artifact com dump; campos de PITR, RPO e RTO preenchidos |
| 7 | Custo só por coluna (regra do dono de 16/12) e `integration_credentials` no Vault | 3, 16 | A · M | Migration + Código | Vendedor em `products?select=cost_price` recebe 42501; `secret_value` ilegível via API |
| 8 | Preço e total à prova de escrita direta: trigger de preço em `quote_items`, `CHECK personalization_cost >= 0`, total do cabeçalho derivado, envio ao Promo Champions só de orçamento elegível | 6, 11, 19 | A · M | Migration + Código | `UPDATE quotes SET total=1` não muda o total; envio de `pending_approval` devolve 409 |
| 9 | MFA exigida no servidor para supervisor ou acima (PR #5561), proteção de login no Auth (captcha, limite, senha, hook) e desativar = banir | 2 | A · M | Migration + Config + Código | JWT `aal1` de admin recebe 42501 nas tabelas administrativas; login do desativado falha no Auth |
| 10 | Produção só com o portão verde, testes de volta ao CI (suíte em fatias, suítes SQL, cálculo de orçamento no Gate 2) e alerta que chega a alguém (consertar os 2 monitores, canal no celular) | 5, 9, 13, 17 | A · M | CI + Config + Migration | 0 deploy de produção de commit sem Gate Final verde em 7 dias; jobs 533 e 765 com sucesso; falha simulada chega em menos de 5 min |

## 6. Roadmap em 3 ondas

As notas projetadas são estimativa, não promessa: valem se os critérios de aceite forem cumpridos e reconferidos numa próxima rodada.

### Onda 1 — Quick wins (até 1 semana; baixo esforço, alto impacto)

1. Revogar as 8 funções-cofre e rotacionar os segredos expostos (dim. 3, 16).
2. Remover as funções de teste de produção e incluir `email` e `bitrix_id` na guarda de `profiles` (dim. 3).
3. Corrigir `send-transactional-email` (dim. 16).
4. Consertar `fn_check_dead_letters` (coluna `received_at`) e a lista de `get_edge_function_secret` (jobs 533 e 765) (dim. 6, 9).
5. Ligar RLS nas 2 tabelas `_bkp` e mover as 38 para o schema `archive` (dim. 3, 4).
6. `CHECK personalization_cost >= 0`, total do cabeçalho derivado e envio ao Promo Champions só de orçamento elegível (dim. 6, 11, 19).
7. Desativar usuário = banir no Auth (dim. 2).
8. Fechar o furo do filtro docs-only (E14) e tirar os segredos de produção dos workflows de PR (dim. 5).
9. Cálculo de orçamento no Gate 2 e as 17 suítes SQL no Gate 2.5 (dim. 17).
10. Regenerar o `types.ts` e agendar a regeneração (dim. 4, 18).
11. Regravar `update_quote_transactional` em UTF-8 e criar gate contra texto corrompido em `.sql` (dim. 6, 19).
12. Corrigir ou remover `notify-quote-client-response`, que aponta para um projeto fora do ar (integrações).
13. Apagar em produção as 8 edges sem código no repo (3 do Bitrix24, 4 de teste, `xbz-image-uploader`). É deleção: precisa do sim do dono.
14. Corrigir os 5 documentos de entrada (README, onboarding, deploy, paridade de ambientes, arquitetura do ecossistema) (dim. 7).
15. Decisões do dono que destravam a onda 2: repositório ou branch `contexto` privado, janela de rotação da `service_role`, confirmação do PITR.

Nota projetada ao fim da onda 1: **~5,5**.

### Onda 2 — Sprint 1 (médio esforço, alto impacto)

1. Rotação da `service_role` e do JWT secret, chaves legacy desligadas, n8n sem chave no texto (dim. 16).
2. Backup cifrado fora do GitHub, PITR confirmado e um exercício de restore cronometrado (dim. 4, 8).
3. Default privileges fechados, varredura das 267 funções e gate de ACL valendo também para `authenticated` (dim. 3).
4. Custo só por coluna e `integration_credentials` no Vault (dim. 3, 16).
5. MFA no servidor e proteção de login no Auth (dim. 2).
6. Produção promovida só com o portão verde; edge publicada no merge; smoke e rollback automático no caminho principal (dim. 5, 13).
7. Suíte Vitest completa em fatias, cobertura cobrada nos diretórios críticos e testes de RLS por papel bloqueantes (dim. 17, 3).
8. Canal único de alerta no celular, sonda externa de disponibilidade e error tracking provado no front e nas edges (dim. 9, 10).
9. Storage sem SVG, com prefixo do dono e upload só pela edge (dim. 16, 19).
10. RPC como único caminho de escrita do orçamento, matriz única de status com ator e markup por linha também no banco (dim. 11, 19).
11. Zerar o scan de histórico (issue #4928) e apertar as isenções do gitleaks (dim. 16).

Nota projetada ao fim da onda 2: **~6,6**.

### Onda 3 — Sprint 2 (estruturais)

1. Ambiente de staging (Supabase Branching funcionando ou projeto próprio) e E2E fora de produção (dim. 8, 17). Envolve custo: decisão do dono.
2. Regra de camada cobrada pelo ESLint, zero ciclos de import e ADRs de camadas e de comunicação (dim. 1).
3. Barrel de catálogo fora do shell, gate de JS inicial em gzip, Lighthouse bloqueante e Web Vitals com dado (dim. 14).
4. Ratchets que descem: tamanho de arquivo, complexidade, chamadas sem tipo, `catch` mudo e Prettier no CI (dim. 12, 15, 18).
5. LGPD completa (encarregado nomeado, consentimento do visitante, inventário, eliminação) e pen test externo com relatório (dim. 16).
6. Revisor independente nos caminhos de governança, teto de PRs abertas e um só registro de débito técnico (dim. 20).
7. Worker da Cloudflare como código e verificação agendada da configuração da Vercel (dim. 8).
8. OpenAPI das edges usadas por terceiros com teste de contrato; diagrama ER por domínio (dim. 7).
9. n8n: workflow de erro, autenticação nos webhooks e versão dos workflows no repositório (integrações).

Nota projetada ao fim da onda 3: **~7,8**.

### Backlog (sem prazo)

Arquivar as pastas de resgate fora da `main` e limpar a raiz; remover os 545 índices sem uso e os 19 duplicados; particionar `stock_daily_summary`; `seed.sql` separado e mapa dos 49 triggers de `products`; `noUncheckedIndexedAccess`; remover os restos do Bitrix24 (colunas, aba, CSP); unificar pastas duplicadas de documentação.

## 7. Nota final

**4,9 / 10.** O Promo Gifts V4 tem uma base de engenharia acima do porte da empresa (banco tipado em dinheiro e datas, RPCs transacionais com controle de versão, 2.308 arquivos de teste, retrato horário de produção, postmortems) e fechou 22 achados em 27 dias. A nota não sobe porque os três pilares de peso triplo seguem frágeis: qualquer usuário logado alcança segredos de infraestrutura, a chave mestra do banco não tem rotação comprovada num repositório público que publica o próprio mapa de permissões, e não existe backup de dados que funcione. Somam-se a isso um portão de deploy que produção não espera, testes que existem mas não rodam e a ausência de qualquer alerta que chegue a uma pessoa. As quinze ações da onda 1 são pequenas e levam a nota para perto de 5,5; o caminho até 7,8 depende de quatro decisões do dono listadas a seguir.

## 8. Decisões que só o dono pode tomar

1. **Visibilidade do repositório.** Tornar privado, ou mover só a branch `contexto` para um repositório privado, e desligar o GitHub Pages (apagar `gh-pages` é deleção).
2. **Rotação da chave mestra.** Escolher a janela para trocar `service_role` e JWT secret e desligar as chaves legacy. Exige atualizar o n8n e os segredos de 6 workflows; o app fica instável por alguns minutos se a troca não for coordenada.
3. **Rotação dos segredos expostos pelas funções-cofre.** Token Cloudflare, chaves Asia e Spot, cookie Só Marcas e segredos de cron: alguns só o dono gera nos painéis dos fornecedores.
4. **Backup e PITR.** Confirmar no painel do Supabase se o PITR está contratado e aceitar (ou não) o custo de um bucket privado para o dump cifrado.
5. **Staging.** Supabase Branching ou segundo projeto têm custo mensal; hoje há branches de preview ativas com migrations em falha.
6. **MFA obrigatória.** Vale para o dono e para todo supervisor, gerente e admin: cada um precisa cadastrar o aplicativo autenticador antes de a regra entrar.
7. **Quem pode ver custo.** A regra de 16/12 diz que o usuário comum não vê; falta dizer quais papéis veem, para a migration liberar por coluna.
8. **Edges e funções a apagar em produção.** As 8 edges sem código e as 2 funções de teste: deleção, mesmo sendo sobras.
9. **Pen test externo e encarregado de dados (LGPD).** Contratação e nomeação.
10. **Revisão independente.** Se PRs em `.github/**` e `supabase/migrations/**` passam a exigir aprovação de uma segunda identidade.

Toda correção de banco desta lista entra por PR de migration, que pelas regras do repositório espera o merge do dono.

## 9. Erratas da auditoria de 28/11

1. **As funções-cofre já existiam e não foram vistas.** Os grants vêm da migration `20260703214322_grants_self_healing_weekly.sql:20` (julho). A auditoria de 28/11 contou as funções `SECURITY DEFINER` executáveis por `anon` (9) e não olhou `authenticated`, onde está o risco (510 hoje, 8 delas devolvendo segredo). As notas 4 de Autorização e de Segurança de 28/11 estavam otimistas.
2. **"Suíte completa só não cabe no CI"** estava incompleto: `ci.yml`, onde ela rodaria, está desativado desde 14/11. A nota 6 de Testes em 28/11 não considerou isso.
3. **"RLS em 452 de 452 tabelas" e "0 tabelas sem PK"** eram verdade em 28/11. As 2 tabelas sem RLS e as 29 sem PK são backups criados em dezembro: regressão posterior, não erro de medição.
4. **Edges do Bitrix24.** 28/11 pedia a remoção; o código saiu do repositório, mas as três funções seguem publicadas. Remover do repo não despublica.
5. **Supabase Branching.** 28/11 tratou como inexistente. Existe no projeto, com a branch `main` em `MIGRATIONS_FAILED`.
6. **Métodos de contagem diferentes.** Arquivos sem importador (106 → 54), ciclos de import (11 → 9), `queryKey` inline e `console.*` em edges foram medidos com scripts próprios; onde o método de 28/11 não estava documentado, a comparação é aproximada e está marcada no texto.
7. **Índice de auditorias.** As auditorias de 02/10, 14/11 e 28/11 ficaram fora de `docs/reports/README.md`; o índice saltava de 8,1 (r3, 05/09) direto para o vazio. Corrigido nesta entrega.

## 10. Método e limites

**Como foi feito.** Leitura completa da auditoria de 28/11; 8 frentes de análise em paralelo sobre o clone e o retrato de produção, cada uma reconferindo os achados da sua dimensão com arquivo e linha; depois, conferência ao vivo, só leitura, do que o repositório não mostra (GitHub, Supabase, Vercel, n8n, sentry.io). O achado mais grave (funções-cofre) foi reconferido à parte, função por função, no corpo e no privilégio.

**Não executado.** `npm ci`, lint, `tsc`, Vitest, build, Lighthouse e Playwright não rodaram: instalar as dependências do projeto pedia autorização que não fazia parte do pedido. O que se afirma sobre lint, tipos, cobertura, tamanho do bundle em gzip e duração da suíte vem das baselines versionadas, da configuração do CI e de análise estática, e está marcado como não verificado onde importa. Nenhuma consulta com linhas de dados foi feita em produção: o conector disponível não executa SQL e o retrato traz estrutura e contagens, não linhas.

**NÃO AUDITÁVEL — acesso insuficiente**

| Item | Motivo |
|---|---|
| Configuração do Auth em produção (captcha, limites, senha mínima, hooks, expiração do JWT) | O retrato roda com a Management API desligada (`contexto:auth.md`) e o conector não expõe essa leitura |
| PITR, plano, pooler e restrições de rede do banco | Mesmo motivo; depende do painel do Supabase |
| Nomes das variáveis de ambiente de produção na Vercel (inclui o DSN de erros e a chave do Turnstile) | O conector devolveu os nomes truncados |
| Se o rastreio de erros recebe eventos | O destino é um GlitchTip próprio, sem conector nesta sessão |
| Se a `service_role` antiga e as chaves legacy ainda são aceitas | Testar seria usar uma credencial exposta; não foi feito |
| Linhas de dados: data da última linha de `price_history`, orçamentos com total divergente, CNPJs com máscara, frescor por fornecedor | Sem SQL ao vivo |
| Google Drive (exports com chave citados em 28/11) | Não auditado nesta sessão |
| Histórico do git (segredos antigos, idade dos arquivos) | Clone raso de 1 commit; a evidência usada é o próprio scan do repositório, que está vermelho |
| Worker da Cloudflare e lado receptor do Promo Champions | Fora do repositório e sem conector |
| Bundle em gzip, LCP, cobertura, contagem real de erros de tipo em testes | Dependem de build e execução local |

**Sobre esta publicação.** Por decisão do dono, o relatório completo fica neste repositório, que é público. Ele descreve furos ainda abertos; a ação 1 do Top 10 deve entrar antes de qualquer outra.
