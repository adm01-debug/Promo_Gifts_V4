# Edge Functions — Catálogo

> Documento gerado em 2026-12-27 pela auditoria da Faxina F1.
> Catálogo de **119 edge functions** ativas no Supabase deste repo.

## 📋 Visão geral por categoria

| Categoria         | Qtd | Descrição                                                                 |
| ----------------- | --- | ------------------------------------------------------------------------- |
| **public**        | 25  | Chamável sem autenticação (rotas públicas, webhooks, health, image-proxy) |
| **authenticated** | 52  | Exige JWT válido, qualquer role logada                                    |
| **supervisor**    | 5   | Exige role >= supervisor (admin/dev)                                      |
| **dev**           | 26  | Exige role dev (debugging, secrets, MCP keys)                             |
| **service**       | 7   | Server-to-server (cron / outras edges) — não invocada pelo front          |
| **scoped**        | 4   | Auth custom (HMAC, MCP scope, webhook signature)                          |

A categoria de cada função é a fonte de verdade em `_shared/edge-authz-manifest.ts` e o gate de CI `scripts/check-edge-authorization.mjs` falha se houver função sem entrada no manifest.

## 🚨 Funções potencialmente órfãs

Edges `authenticated` ou `supervisor` com **zero invocações no front** (`functions.invoke('nome')`). Candidatas a investigação — podem ser código morto, ou podem ser chamadas por mecanismos que esta busca não pega (outros edges, cron, webhooks externos).

| Função                            | Categoria     | Rationale                                                                                                                                                                                                                                   |
| --------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai-recommendations`              | authenticated | Recomendações de IA                                                                                                                                                                                                                         |
| `analyze-logo-colors`             | authenticated | Análise de cores de logo                                                                                                                                                                                                                    |
| `anonymize-user`                  | authenticated | LGPD — usuário anonimiza o PRÓPRIO perfil (JWT do dono via authorize + frase de confirmação)                                                                                                                                                |
| `app-vitals-ingest`               | authenticated | Coletor de Web Vitals — JWT Bearer obrigatório (verify_jwt: true); user_id vem do JWT                                                                                                                                                       |
| `bi-copilot`                      | authenticated | BI copilot                                                                                                                                                                                                                                  |
| `block-ip-temporarily`            | supervisor    | Bloqueio de IP — has_role inline                                                                                                                                                                                                            |
| `champions-cadencias`             | authenticated | Lista as cadencias de follow-up ativas do Promo Champions para o vendedor escolher no envio do orcamento; exige JWT valido via authenticateRequest e repassa a chave entre sistemas (QUOTE_SYNC_API_KEY) ao Champions — nada e gravado aqui |
| `cleanup-notifications`           | authenticated | Limpeza de notificacoes via cron — authorizeCron                                                                                                                                                                                            |
| `cleanup-novelties`               | authenticated | Limpeza de novidades via cron — authorizeCron                                                                                                                                                                                               |
| `collections-watcher`             | authenticated | Watcher de coleções do user                                                                                                                                                                                                                 |
| `comparison-ai-advisor`           | authenticated | Conselheiro IA na comparação                                                                                                                                                                                                                |
| `comparison-price-watcher`        | authenticated | Watcher de preços para comparação                                                                                                                                                                                                           |
| `connections-auto-test`           | authenticated | Teste automático de conexões do user                                                                                                                                                                                                        |
| `connections-health-check`        | authenticated | Health check das conexões do user                                                                                                                                                                                                           |
| `connections-hub-audit`           | authenticated | Auditoria de conexões do user                                                                                                                                                                                                               |
| `dp-colaboradores-bridge`         | authenticated | Lista reduzida de colaboradores do Departamento Pessoal (promo_colaboradores_publicos, sem CPF/salário/banco): exige Bearer e valida com auth.getUser() antes de usar a chave do DP                                                         |
| `expert-chat`                     | authenticated | Chat com expert — JWT user                                                                                                                                                                                                                  |
| `favorites-watcher`               | authenticated | Watcher de favoritos do user                                                                                                                                                                                                                |
| `force-global-logout`             | authenticated | Logout global do próprio user                                                                                                                                                                                                               |
| `freight-quote`                   | authenticated | Cotacao de frete do vendedor: JWT valido + rate limit 60/min; a x-service-key da Loggi fica so no servidor                                                                                                                                  |
| `generate-ad-image`               | authenticated | Geração de imagem de anúncio                                                                                                                                                                                                                |
| `generate-ad-prompt`              | authenticated | Geração de prompt para anúncio                                                                                                                                                                                                              |
| `generate-mockup`                 | authenticated | Geração de mockup (compositor canvas) — authenticateRequest (JWT obrigatório)                                                                                                                                                               |
| `generate-product-seo`            | authenticated | SEO de produto                                                                                                                                                                                                                              |
| `intelligence-substitute-applied` | authenticated | Telemetria de substituição — JWT obrigatório via helper compartilhado                                                                                                                                                                       |
| `kit-ai-builder`                  | authenticated | Builder de kit por IA                                                                                                                                                                                                                       |
| `kit-identity-suggest`            | authenticated | Sugestão de identidade do kit                                                                                                                                                                                                               |
| `magazine-import-local`           | authenticated | Import do próprio usuário com JWT e RLS                                                                                                                                                                                                     |
| `magic-up-score`                  | authenticated | Scoring criativo do user                                                                                                                                                                                                                    |
| `manage-users`                    | supervisor    | Gestão de usuários via has_role inline                                                                                                                                                                                                      |
| `market-intelligence-insights`    | authenticated | BI insights                                                                                                                                                                                                                                 |
| `mockup-assistant`                | authenticated | Assistente Matheus — JWT user, IA Flash sem geração de imagem                                                                                                                                                                               |
| `ownership-audit`                 | authenticated | Auditoria de propriedade — JWT + service-role                                                                                                                                                                                               |
| `ownership-repair`                | supervisor    | Reparo de órfãos — has_role(admin                                                                                                                                                                                                           | dev) dentro da RPC repair_ownership_orphans + JWT exigido no handler |
| `process-queue`                   | authenticated | Fila de jobs do user                                                                                                                                                                                                                        |
| `process-scheduled-reports`       | authenticated | Processamento dos relatórios agendados                                                                                                                                                                                                      |
| `quote-followup-reminders`        | authenticated | Lembretes de follow-up de cotações                                                                                                                                                                                                          |
| `quote-sync-promo-champions`      | authenticated | JWT e ownership do orçamento antes do sync                                                                                                                                                                                                  |
| `quotes-lifecycle`                | authenticated | Porta de servidor da conversão de orçamento em pedido (RPC service_role-only). Exige JWT válido (validado no Auth) e a RPC revalida dono/gestão em cada escrita. Rate-limit por IP                                                          |
| `run-workflow`                    | supervisor    | Executor de workflows multiagente de /admin/workflows — requireRole(auth, admin) inline via _shared/auth                                                                                                                                    |
| `secure-upload`                   | authenticated | Upload com scan VirusTotal anti-malware — exige JWT (uso de SERVICE_ROLE_KEY interno; auditoria em file_scan_logs com user_id obrigatório)                                                                                                  |
| `send-digest`                     | authenticated | Digest do próprio user                                                                                                                                                                                                                      |
| `send-notification`               | authenticated | Notificação do próprio user                                                                                                                                                                                                                 |
| `send-scheduled-reports`          | authenticated | Relatórios agendados do user                                                                                                                                                                                                                |
| `send-transactional-email`        | authenticated | Envio de e-mail trans (user logado)                                                                                                                                                                                                         |
| `step-up-verify`                  | authenticated | MFA step-up — quem está fazendo                                                                                                                                                                                                             |
| `trends-insights`                 | authenticated | Insights do BI                                                                                                                                                                                                                              |
| `validate-access`                 | authenticated | Validação de acesso pós-login                                                                                                                                                                                                               |
| `verify-2fa-token`                | authenticated | Verificação TOTP server-side — JWT Bearer obrigatório (verify_jwt: true)                                                                                                                                                                    |
| `voice-agent`                     | authenticated | Voice agent do user                                                                                                                                                                                                                         |
| `voice-transcribe`                | authenticated | Transcreve a fala do assistente no DeepSeek; limite por pessoa e sem gravar audio                                                                                                                                                           |
| `web-push`                        | authenticated | Avisos Web Push: cron com x-cron-secret em `dispatch`; demais ações com JWT e só sobre o que é do usuário                                                                                                                                   |
| `webhook-dispatcher`              | authenticated | Dispatcher de webhooks com autenticação                                                                                                                                                                                                     |
| `word-magic`                      | authenticated | Geração de copy via IA — authenticateRequest (JWT obrigatório)                                                                                                                                                                              |

_Total potencialmente órfãs: **54**_

## 🌐 Públicas (sem autenticação) (25)

| Função                        | Propósito                                                                                                                 | LOC |                     Callers (front) |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --: | ----------------------------------: |
| `categories-api`              | Catálogo de categorias público                                                                                            | 321 | — (não chamada do front por design) |
| `check-login`                 | Pre-login security check — IP/city/lockout, chamada antes de supabase.auth.signIn()                                       | 182 | — (não chamada do front por design) |
| `cnpj-lookup`                 | Lookup CNPJ via API pública                                                                                               | 185 | — (não chamada do front por design) |
| `commemorative-dates`         | Calendário público                                                                                                        | 145 | — (não chamada do front por design) |
| `detect-new-device`           | Detecção de novo dispositivo no login                                                                                     | 152 | — (não chamada do front por design) |
| `dropbox-list`                | Listagem Dropbox — token público                                                                                          | 131 | — (não chamada do front por design) |
| `elevenlabs-scribe-token`     | Token temporário para ElevenLabs scribe                                                                                   |  81 | — (não chamada do front por design) |
| `elevenlabs-tts`              | TTS público via ElevenLabs                                                                                                | 149 | — (não chamada do front por design) |
| `eventos-despachante`         | Despachante do barramento — chamado só pelo cron com x-cron-secret conferido na RPC eventos_cron_valido; verify_jwt false |  42 | — (não chamada do front por design) |
| `eventos-inbox`               | Receptor do barramento de eventos — assinatura HMAC, recusa POST sem assinatura válida                                    |  34 | — (não chamada do front por design) |
| `get-visitor-info`            | Geo/IP do visitante para anti-fraude                                                                                      |  66 | — (não chamada do front por design) |
| `health-check`                | Health endpoint para uptime monitors                                                                                      | 230 | — (não chamada do front por design) |
| `image-proxy`                 | Proxy de imagens (anti-hotlink CDN externos)                                                                              | 213 | — (não chamada do front por design) |
| `log-login-attempt`           | Telemetria de login (anti-bruteforce)                                                                                     | 314 | — (não chamada do front por design) |
| `magazine-public-react`       | Reação anônima limitada por public_token                                                                                  | 135 | — (não chamada do front por design) |
| `magazine-public-view`        | Leitura por public_token publicado                                                                                        | 154 | — (não chamada do front por design) |
| `magazine-reader-state-read`  | Estado anônimo pseudonimizado por token+fingerprint                                                                       | 103 | — (não chamada do front por design) |
| `magazine-reader-state-write` | Upsert anônimo pseudonimizado por token+fingerprint                                                                       | 104 | — (não chamada do front por design) |
| `materials-api`               | Catálogo de materiais público                                                                                             | 286 | — (não chamada do front por design) |
| `mcp-query`                   | DESCOMISSIONADA 2026-09-05 — tombstone que devolve 410 Gone para qualquer chamada (verify_jwt=false)                      |  22 | — (não chamada do front por design) |
| `product-webhook`             | Webhook de produto — HMAC inline                                                                                          | 814 | — (não chamada do front por design) |
| `rate-limit-check`            | Rate-limit consult anonymous                                                                                              |  90 | — (não chamada do front por design) |
| `semantic-search`             | Busca semântica — rate-limited, sem dados sensíveis                                                                       | 449 | — (não chamada do front por design) |
| `verify-email`                | Verificação de email no signup público                                                                                    |  90 | — (não chamada do front por design) |
| `webhook-inbound`             | Webhook inbound — assinatura HMAC                                                                                         | 535 | — (não chamada do front por design) |

## 🔐 Autenticadas (qualquer user logado) (52)

| Função                            | Propósito                                                                                                                                                                                                                                   |  LOC | Callers (front) |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---: | --------------: |
| `ai-recommendations`              | Recomendações de IA                                                                                                                                                                                                                         |  129 |        **0 ⚠️** |
| `analyze-logo-colors`             | Análise de cores de logo                                                                                                                                                                                                                    |  239 |        **0 ⚠️** |
| `anonymize-user`                  | LGPD — usuário anonimiza o PRÓPRIO perfil (JWT do dono via authorize + frase de confirmação)                                                                                                                                                |  454 |        **0 ⚠️** |
| `app-vitals-ingest`               | Coletor de Web Vitals — JWT Bearer obrigatório (verify_jwt: true); user_id vem do JWT                                                                                                                                                       |  105 |        **0 ⚠️** |
| `bi-copilot`                      | BI copilot                                                                                                                                                                                                                                  |  137 |        **0 ⚠️** |
| `champions-cadencias`             | Lista as cadencias de follow-up ativas do Promo Champions para o vendedor escolher no envio do orcamento; exige JWT valido via authenticateRequest e repassa a chave entre sistemas (QUOTE_SYNC_API_KEY) ao Champions — nada e gravado aqui |   82 |        **0 ⚠️** |
| `cleanup-notifications`           | Limpeza de notificacoes via cron — authorizeCron                                                                                                                                                                                            |   69 |        **0 ⚠️** |
| `cleanup-novelties`               | Limpeza de novidades via cron — authorizeCron                                                                                                                                                                                               |  257 |        **0 ⚠️** |
| `collections-watcher`             | Watcher de coleções do user                                                                                                                                                                                                                 |  172 |        **0 ⚠️** |
| `comparison-ai-advisor`           | Conselheiro IA na comparação                                                                                                                                                                                                                |  169 |        **0 ⚠️** |
| `comparison-price-watcher`        | Watcher de preços para comparação                                                                                                                                                                                                           |  198 |        **0 ⚠️** |
| `connections-auto-test`           | Teste automático de conexões do user                                                                                                                                                                                                        |  195 |        **0 ⚠️** |
| `connections-health-check`        | Health check das conexões do user                                                                                                                                                                                                           |  211 |        **0 ⚠️** |
| `connections-hub-audit`           | Auditoria de conexões do user                                                                                                                                                                                                               |  242 |        **0 ⚠️** |
| `dp-colaboradores-bridge`         | Lista reduzida de colaboradores do Departamento Pessoal (promo_colaboradores_publicos, sem CPF/salário/banco): exige Bearer e valida com auth.getUser() antes de usar a chave do DP                                                         |  120 |        **0 ⚠️** |
| `expert-chat`                     | Chat com expert — JWT user                                                                                                                                                                                                                  | 1506 |        **0 ⚠️** |
| `external-db-bridge`              | Bridge para DB externo do user                                                                                                                                                                                                              |   40 |               5 |
| `favorites-watcher`               | Watcher de favoritos do user                                                                                                                                                                                                                |  149 |        **0 ⚠️** |
| `force-global-logout`             | Logout global do próprio user                                                                                                                                                                                                               |  111 |        **0 ⚠️** |
| `freight-quote`                   | Cotacao de frete do vendedor: JWT valido + rate limit 60/min; a x-service-key da Loggi fica so no servidor                                                                                                                                  |  206 |        **0 ⚠️** |
| `generate-ad-image`               | Geração de imagem de anúncio                                                                                                                                                                                                                |  436 |        **0 ⚠️** |
| `generate-ad-prompt`              | Geração de prompt para anúncio                                                                                                                                                                                                              |  247 |        **0 ⚠️** |
| `generate-mockup`                 | Geração de mockup (compositor canvas) — authenticateRequest (JWT obrigatório)                                                                                                                                                               |  582 |        **0 ⚠️** |
| `generate-product-seo`            | SEO de produto                                                                                                                                                                                                                              |  198 |        **0 ⚠️** |
| `intelligence-substitute-applied` | Telemetria de substituição — JWT obrigatório via helper compartilhado                                                                                                                                                                       |  154 |        **0 ⚠️** |
| `kit-ai-builder`                  | Builder de kit por IA                                                                                                                                                                                                                       |  273 |        **0 ⚠️** |
| `kit-identity-suggest`            | Sugestão de identidade do kit                                                                                                                                                                                                               |  154 |        **0 ⚠️** |
| `magazine-import-local`           | Import do próprio usuário com JWT e RLS                                                                                                                                                                                                     |  148 |        **0 ⚠️** |
| `magic-up-score`                  | Scoring criativo do user                                                                                                                                                                                                                    |  244 |        **0 ⚠️** |
| `market-intelligence-insights`    | BI insights                                                                                                                                                                                                                                 |  464 |        **0 ⚠️** |
| `mockup-assistant`                | Assistente Matheus — JWT user, IA Flash sem geração de imagem                                                                                                                                                                               |  216 |        **0 ⚠️** |
| `ownership-audit`                 | Auditoria de propriedade — JWT + service-role                                                                                                                                                                                               |  129 |        **0 ⚠️** |
| `process-queue`                   | Fila de jobs do user                                                                                                                                                                                                                        |   84 |        **0 ⚠️** |
| `process-scheduled-reports`       | Processamento dos relatórios agendados                                                                                                                                                                                                      |  206 |        **0 ⚠️** |
| `quote-followup-reminders`        | Lembretes de follow-up de cotações                                                                                                                                                                                                          |  111 |        **0 ⚠️** |
| `quote-sync-promo-champions`      | JWT e ownership do orçamento antes do sync                                                                                                                                                                                                  |  596 |        **0 ⚠️** |
| `quotes-lifecycle`                | Porta de servidor da conversão de orçamento em pedido (RPC service_role-only). Exige JWT válido (validado no Auth) e a RPC revalida dono/gestão em cada escrita. Rate-limit por IP                                                          |  129 |        **0 ⚠️** |
| `secure-upload`                   | Upload com scan VirusTotal anti-malware — exige JWT (uso de SERVICE_ROLE_KEY interno; auditoria em file_scan_logs com user_id obrigatório)                                                                                                  |  413 |        **0 ⚠️** |
| `send-digest`                     | Digest do próprio user                                                                                                                                                                                                                      |  104 |        **0 ⚠️** |
| `send-notification`               | Notificação do próprio user                                                                                                                                                                                                                 |  149 |        **0 ⚠️** |
| `send-scheduled-reports`          | Relatórios agendados do user                                                                                                                                                                                                                |  205 |        **0 ⚠️** |
| `send-transactional-email`        | Envio de e-mail trans (user logado)                                                                                                                                                                                                         |  228 |        **0 ⚠️** |
| `step-up-verify`                  | MFA step-up — quem está fazendo                                                                                                                                                                                                             |  432 |        **0 ⚠️** |
| `trends-insights`                 | Insights do BI                                                                                                                                                                                                                              |  276 |        **0 ⚠️** |
| `validate-access`                 | Validação de acesso pós-login                                                                                                                                                                                                               |  334 |        **0 ⚠️** |
| `verify-2fa-token`                | Verificação TOTP server-side — JWT Bearer obrigatório (verify_jwt: true)                                                                                                                                                                    |  253 |        **0 ⚠️** |
| `visual-search`                   | Busca visual — JWT user                                                                                                                                                                                                                     |  599 |               1 |
| `voice-agent`                     | Voice agent do user                                                                                                                                                                                                                         |  123 |        **0 ⚠️** |
| `voice-transcribe`                | Transcreve a fala do assistente no DeepSeek; limite por pessoa e sem gravar audio                                                                                                                                                           |  112 |        **0 ⚠️** |
| `web-push`                        | Avisos Web Push: cron com x-cron-secret em `dispatch`; demais ações com JWT e só sobre o que é do usuário                                                                                                                                   |  284 |        **0 ⚠️** |
| `webhook-dispatcher`              | Dispatcher de webhooks com autenticação                                                                                                                                                                                                     |  481 |        **0 ⚠️** |
| `word-magic`                      | Geração de copy via IA — authenticateRequest (JWT obrigatório)                                                                                                                                                                              |  439 |        **0 ⚠️** |

## 👑 Supervisor / Admin (5)

| Função                   | Propósito                                                                                                |                                                                  LOC | Callers (front) |
| ------------------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------: | --------------: |
| `block-ip-temporarily`   | Bloqueio de IP — has_role inline                                                                         |                                                                   81 |        **0 ⚠️** |
| `crm-callback-reprocess` | Reprocessamento de dead-letter — JWT admin/dev inline                                                    |                                                                  174 |               2 |
| `manage-users`           | Gestão de usuários via has_role inline                                                                   |                                                                  545 |        **0 ⚠️** |
| `ownership-repair`       | Reparo de órfãos — has_role(admin                                                                        | dev) dentro da RPC repair_ownership_orphans + JWT exigido no handler |             100 | **0 ⚠️** |
| `run-workflow`           | Executor de workflows multiagente de /admin/workflows — requireRole(auth, admin) inline via _shared/auth |                                                                  315 |        **0 ⚠️** |

## 🛠 Dev-only (26)

| Função                        | Propósito                                                                                  | LOC | Callers (front) |
| ----------------------------- | ------------------------------------------------------------------------------------------ | --: | --------------: |
| `audit-suite`                 | Suite de auditoria — authorize(dev) + finally cleanup (E022/E023)                          | 157 |        **0 ⚠️** |
| `bulk-random-passwords`       | Bulk reset de senhas — authorize(dev), dry_run sem dump de emails (E028/E029)              | 239 |        **0 ⚠️** |
| `cart-concurrency`            | Diagnostico de concorrencia de carrinho — authorize(dev) + senha aleatoria (E024)          | 107 |        **0 ⚠️** |
| `cart-limit`                  | Diagnostico do limite de carrinho — authorize(dev) + senha aleatoria (E024)                |  91 |        **0 ⚠️** |
| `cart-rls`                    | Diagnostico de RLS de carrinho — authorize(dev) + senha aleatoria (E025)                   | 131 |        **0 ⚠️** |
| `connection-tester`           | is_dev() inline check                                                                      | 331 |        **0 ⚠️** |
| `contract-check`              | Verificacao de contrato das bridges internas; authorize(requireRole: dev)                  | 123 |        **0 ⚠️** |
| `cors-audit`                  | Auditoria CORS — dev only via shared-authorize                                             | 152 |        **0 ⚠️** |
| `e2e-cleanup`                 | Cleanup E2E — JWT + service-role + e2e-shared-secret                                       | 577 |        **0 ⚠️** |
| `ema-pipeline-health`         | Saúde técnica EMA — JWT dev e fontes service-role canônicas                                |  76 |        **0 ⚠️** |
| `external-db-inspect`         | is_dev() inline check                                                                      | 200 |        **0 ⚠️** |
| `full-op-diagnostics`         | Diagnóstico — has_role(dev) inline                                                         | 333 |        **0 ⚠️** |
| `github-credentials-test`     | is_dev() inline check                                                                      | 297 |        **0 ⚠️** |
| `load-test`                   | Load testing utility — sem auth no caller; uso dev/CI only                                 | 181 |        **0 ⚠️** |
| `mcp-keys-issue`              | MCP keys — has_role(dev) + step-up token                                                   | 412 |               2 |
| `mcp-keys-revoke`             | MCP keys — has_role(dev) inline                                                            | 224 |        **0 ⚠️** |
| `mcp-keys-rotate`             | MCP keys — has_role(dev) + step-up token                                                   | 347 |        **0 ⚠️** |
| `mcp-keys-update`             | MCP keys — has_role(dev) inline                                                            | 349 |               1 |
| `migrate-helper`              | Desativada com 410; JWT dev impede acesso ao handler legado                                |  31 |        **0 ⚠️** |
| `rls-audit`                   | Auditoria de RLS cria/apaga dados com service_role; authorize(dev) + validação server-side | 348 |        **0 ⚠️** |
| `rls-integration-tests`       | Testes RLS — dev/cron only                                                                 | 322 |        **0 ⚠️** |
| `rls-matrix-export`           | Export matriz — has_role inline                                                            | 257 |        **0 ⚠️** |
| `secrets-manager`             | is_dev() inline check                                                                      | 436 |               1 |
| `simulation-orchestrator`     | Orquestrador de simulacoes — JWT dev via authorize compartilhado                           | 182 |        **0 ⚠️** |
| `site-watch`                  | Vigia do site: cron com x-cron-secret em `run`; `status` exige dev via shared-authorize    | 162 |        **0 ⚠️** |
| `test-inventory-orchestrator` | Teste de inventario — authorize(dev), oráculo fechado (E027)                               |  72 |        **0 ⚠️** |

## ⚙️ Service / Cron (7)

| Função                      | Propósito                                                                                                    | LOC |                     Callers (front) |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | --: | ----------------------------------: |
| `asia-ingestion`            | Sync paginado catálogo ASIA — cron/service via x-cron-secret (ASIA_INGESTION_CRON_SECRET)                    | 115 | — (não chamada do front por design) |
| `backfill-image-dimensions` | Backfill dimensões product_images — cron via x-cron-secret (BACKFILL_DIM_CRON_SECRET)                        | 195 | — (não chamada do front por design) |
| `ci-vitality-monitor`       | Monitor de vitalidade da CI (anexo A linha 476) — cron via authorizeCron (x-cron-secret: CI_VITALITY_SECRET) | 214 | — (não chamada do front por design) |
| `crm-callback-alerts`       | Cron de alertas — Bearer service_role em comparação constante                                                | 189 | — (não chamada do front por design) |
| `generate-blurhashes`       | Gera blurhashes — cron via authorizeCron (service_role + x-cron-secret)                                      | 266 | — (não chamada do front por design) |
| `hash-product-images`       | Hash perceptual de imagens — cron via authorizeCron (service_role + x-cron-secret)                           | 157 | — (não chamada do front por design) |
| `sync-external-db`          | Sync DB externo — service_role_key server-to-server                                                          | 127 | — (não chamada do front por design) |

## 🎫 Scoped (auth custom) (4)

| Função                  | Propósito                                                        |  LOC |                     Callers (front) |
| ----------------------- | ---------------------------------------------------------------- | ---: | ----------------------------------: |
| `crm-db-bridge`         | JWT + RBAC custom interno                                        | 1087 |                                   1 |
| `mcp-server`            | Token MCP com escopos read/write/admin                           |  542 | — (não chamada do front por design) |
| `product-visual-search` | JWT de usuário (bypass de simulação removido em T38)             |  556 | — (não chamada do front por design) |
| `receive-crm-callback`  | Callback do CRM Promo Champions — x-api-key custom (timing-safe) |  444 | — (não chamada do front por design) |

## 📊 Top 10 maiores funções por LOC

| Função                       |  LOC | Categoria     |
| ---------------------------- | ---: | ------------- |
| `expert-chat`                | 1506 | authenticated |
| `crm-db-bridge`              | 1087 | scoped        |
| `product-webhook`            |  814 | public        |
| `visual-search`              |  599 | authenticated |
| `quote-sync-promo-champions` |  596 | authenticated |
| `generate-mockup`            |  582 | authenticated |
| `e2e-cleanup`                |  577 | dev           |
| `product-visual-search`      |  556 | scoped        |
| `manage-users`               |  545 | supervisor    |
| `mcp-server`                 |  542 | scoped        |

## 🔥 Top 10 funções mais invocadas (no front)

| Função                   | Callers | Categoria     |
| ------------------------ | ------: | ------------- |
| `external-db-bridge`     |       5 | authenticated |
| `crm-callback-reprocess` |       2 | supervisor    |
| `mcp-keys-issue`         |       2 | dev           |
| `crm-db-bridge`          |       1 | scoped        |
| `mcp-keys-update`        |       1 | dev           |
| `secrets-manager`        |       1 | dev           |
| `visual-search`          |       1 | authenticated |

## 🏗 Convenções

- **Estrutura**: `supabase/functions/<nome>/index.ts`
- **Fonte de verdade da autorização**: `_shared/edge-authz-manifest.ts` — toda edge nova precisa ser adicionada aqui no mesmo PR.
- **Gate de CI**: `scripts/check-edge-authorization.mjs` falha se houver função em `supabase/functions/<name>/index.ts` ausente do manifest.
- **Testes de bypass**: `tests/security/edge-authz-bypass.test.ts` valida que cada edge respeita sua categoria declarada.

## 🔍 Como investigar uma função

1. Ler `supabase/functions/<nome>/index.ts` (o handler)
2. Ler `_shared/edge-authz-manifest.ts` (categoria + rationale)
3. Buscar callers no front: `grep -r "functions.invoke('<nome>')" src/`
4. Verificar logs em produção: dashboard Supabase → Functions → `<nome>` → Logs

---

_Doc gerado automaticamente. Pra atualizar: `node scripts/gen-edges-readme.mjs > supabase/functions/README.md`._
