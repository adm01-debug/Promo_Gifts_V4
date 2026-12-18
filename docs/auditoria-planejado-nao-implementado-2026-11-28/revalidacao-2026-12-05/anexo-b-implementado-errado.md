# Anexo B — Implementado errado (revalidação 2026-12-05)

Itens que constam como feitos (no código, no catálogo ou em revalidação anterior) mas não têm efeito real. Há sobreposição entre seções: o mesmo defeito pode aparecer no domínio e numa varredura transversal.

## auth-rbac-seguranca (`dominios/auth-rbac-seguranca.md`)

### P1 — Nenhuma edge function publicada desde 2026-12-01 14:53Z: correções mergeadas em 03-04/12 não estão em produção

> **Status 2026-12-13:** resolvido. 18 edges desatualizadas foram deployadas em producao (sync-quote-bitrix v295, bitrix-sync v282, secure-upload v296, image-proxy v306, webhook-dispatcher v318, send-notification v320, generate-mockup v284, step-up-verify v290, process-queue v314, connections-hub-audit v287, manage-users v285, secrets-manager v300, send-transactional-email v290, generate-ad-prompt v294, kit-ai-builder v305, collections-watcher v315, cnpj-lookup v288, elevenlabs-tts v288), todas com `updated_at` entre 2026-12-13 01:13 e 01:15 UTC. Ver anexo C.

### P1 — step-up-verify em produção ainda manda o payload antigo

> **Status 2026-12-13:** resolvido. `step-up-verify` v290 deployada em 2026-12-13 01:14 UTC com o codigo atual da main. Ver anexo C.

### P1 — manage-users em produção não revoga sessão ao desativar

> **Status 2026-12-13:** resolvido. `manage-users` v285 deployada em 2026-12-13 01:14 UTC e a RPC `fn_revoke_sessions_on_deactivate` provada ao vivo em producao com `BEGIN ... ROLLBACK`: caller `admin`, alvo com 18 sessoes -> `{"revoked": true, "sessions_found": 18}` e 18 refresh tokens marcados `revoked`. Ver anexo C.

### P1 — Detecção de novo dispositivo ligada só ao callback de SSO, que nunca roda
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Policy de leitura por dono em mockup-assets sem efeito (bucket público)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — CredentialsChangedBanner assina tabela fora da publicação Realtime
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Migration 20261205013000 (revoga anon em fn_variant_stock_freshness) mergeada e não aplicada
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — is_coord_or_above é só um apelido de supervisor
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## banco-migrations-rls (`dominios/banco-migrations-rls.md`)

### P1 — Migrations mergeadas em main que não chegaram a produção
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Correção da tautologia de RLS do catálogo escrita mas sem efeito
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Assinaturas de Realtime em tabelas mantidas fora da publicação
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — README de 2026-12-04 afirma que 20260916201000 e 20261013180500 foram aplicadas e registradas, mas nenhuma está no ledger nem teve efeito
- Evidência: README.md da auditoria, seção 'Auditoria das branches claude/* (2026-12-04)', lista as duas como 'aplicadas via Management API e registradas'; SQL supabase_migrations.schema_migrations: version IN ('20260916201000','20261013180500') = 0; as 10 tabelas que 20261013180500 apaga seguem vivas (_bkp_kit_dims_20260619, backup_produto_ramo_atividade_20260625, _archive_supplier_price_tiers_20260626 etc.). O mesmo texto diz que as migrations foram aplicadas pela Management API, o que contraria a regra do AGENTS.md de aplicar DDL só pelo db-apply-migration.yml
- Impacto: O dono acha que as tabelas de backup do incidente de outubro já foram apagadas e que o ledger está limpo, mas não estão; as linhas #132 e #209 continuam abertas.

### P2 — Teste de RLS e concorrência do Kit Maker não roda em nenhum pipeline
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## banco-migrations-rls-parte-2 (`dominios/banco-migrations-rls-parte-2.md`)

### P2 — Isolamento por organização furado em 3 tabelas de catálogo (policy tautológica em produção; correção no repo não aplicada)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Linter de segurança do banco reativado mas vermelho em 100% das execuções
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P3 — Regressão de performance RLS: novas policies do delta com auth.uid() sem wrapper
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P3 — Regressão multiple_permissive_policies em price_history
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## bi-inteligencia-relatorios (`dominios/bi-inteligencia-relatorios.md`)

### P1 — get_app_health_summary lê public.app_vitals, que não existe em produção (linha 2)

> **Status 2026-12-13:** resolvido. `public.app_vitals` existe em producao (`to_regclass` != NULL) e `get_app_health_summary(60)` responde `jsonb` do tipo `object` com claims de admin, sem erro de relacao ausente. Ver anexo C.

### P1 — Página de cobertura de testes com seedData fixo (linha 3)
- Evidência: src/pages/tools/CoverageInsightsDashboardPage.tsx:15,43; rota src/routes/tools-routes.tsx:95; sem supabase/fetch no arquivo
- Impacto: Quem abre a URL lê 86%/69% de cobertura congelados em maio/2026 como se fossem atuais; decisão em cima de dado fictício.

### P1 — Painel /admin/consumo-ia conta 'manual_regenerate', edge grava 'regenerate' (linha 4)
- Evidência: supabase/functions/market-intelligence-insights/index.ts:431 vs src/pages/admin/ai-usage/MarketIntelInsightsUsagePanel.tsx:62
- Impacto: Regenerações manuais sempre 0 e taxa de cache sempre 100%: custo de IA subestimado no painel.

## catalogo-produtos-medallion (`dominios/catalogo-produtos-medallion.md`)

### P1 — Mutações de técnicas de gravação gravam numa tabela que a tela não lê (linha 6)
- Evidência: src/hooks/tecnicas/useTecnicaMutations.ts:22,41,59,78 table 'personalization_techniques' x src/hooks/tecnicas/useTecnicasList.ts:77,152,171 table 'tecnica_gravacao' (bridge -> tabela_preco_gravacao_oficial)
- Impacto: O admin recebe 'sucesso' ao criar, editar ou excluir uma técnica, mas a lista e a simulação de preço não mudam: a edição se perde em silêncio.

### P1 — Filtro de preço e de kit no admin de produtos filtra só a página aberta (linha 4)
- Evidência: src/components/admin/products/useProductsManager.ts:344-353 .filter() client-side sobre products já paginado
- Impacto: Resultado e contagem mentem: um produto dentro da faixa de preço fica de fora só por estar em outra página.

### P1 — Busca Avançada de Preço trunca em 3.000 sem avisar (linha 10)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Favoritar pelo card ignora as listas do servidor (linha 12)
> **Status 2026-12-13:** resolvido. O card do catalogo ja usava `onFavoriteAdd`; os caminhos restantes (favoritar selecionados em /filtros e novidades/reposicao, e o FAB de acoes rapidas dos cards leves) agora gravam em `favorite_items` na lista padrao via `useFavoriteBulkAdd` (`src/hooks/favorites/useFavoriteBulkAdd.ts`). Ver anexo C.
- Evidência: src/components/products/ProductCard.tsx:356,407 -> src/stores/useFavoritesStore.ts:41,64 só localStorage
- Impacto: O favorito não aparece em outro aparelho e some quando o navegador é limpo, contra o plano de listas remotas.

### P1 — Produto sem sale_price aparece com preço R$ 0,00 (linha 20)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## ci-workflows-gates (`dominios/ci-workflows-gates.md`)

### P0 — Porteiro de promoção da Vercel (PR #4441) derruba todo deploy de produção da main
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Gate novo check-secdef-search-path-safety ligado só a workflow desligado
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Migrations aplicadas em produção fora do db-apply-migration.yml
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## ci-workflows-gates-parte-2 (`dominios/ci-workflows-gates-parte-2.md`)

### P3 — PRs automáticas semanais (métricas #4262, ratchet #4264, inventário #4275) mergeadas com o check obrigatório vermelho
- Evidência: GraphQL statusCheckRollup do último commit: #4262 e #4264 com 'Gate 1 - Lint + TypeScript' FAILURE e 'Gate Final - Deploy Ready' FAILURE; #4275 com 'Gate Final - Deploy Ready' FAILURE e 'Vercel' FAILURE; as três mergeadas por adm01-debug em 2026-12-03 ~12:27Z (por override de admin). Vale para as linhas 326, 336 e 355: a entrega por PR existe, mas o gate não protegeu o merge. Gate 1 estava vermelho em toda a main por causa do lint dos bumps do dependabot, corrigido depois pela #4422/#4423.
- Impacto: O fluxo 'entrega por PR com CI' (linha 355) roda a CI, mas ela não barra nada: conteúdo automático entra na main com o check obrigatório vermelho. Até agora foram só docs, baselines e inventário, mas fica aberto o caminho para um baseline afrouxado passar sem gate.

### P3 — Guarda viva da política de Actions (actions-policy-guard) sem efeito real: o secret que ela exige não existe
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## clientes-crm-integracoes (`dominios/clientes-crm-integracoes.md`)

### P1 — Trava de transição de status de orçamento está na main mas não foi aplicada em produção (linha 6)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Contagem da confirmação destrutiva filtra coluna inexistente (linha 12)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — tests/p0/README.md afirma que crm-db-bridge foi descomissionada (justifica não escrever os testes da linha 8)
- Evidência: tests/p0/README.md:17,21,42-44 dizem que crm-db-bridge/external-db-bridge foram 'removidas do sistema'; porém supabase/functions/crm-db-bridge/ existe na main e AGENTS.md define o CRM externo como acessível só por essa edge; CompanySearchDropdown (f90629c4) e useCrmCompanies continuam dependendo dela.
- Impacto: Os 8 testes P0 de integrações externas (linha 8) e 4 it.skip de edge-functions-failing ficam desligados com base numa premissa falsa; regressão do CRM passa com CI verde.

### P2 — Banner de credenciais alteradas assina tabela fora da publicação realtime (linha 22)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## docs-governanca-processo (`dominios/docs-governanca-processo.md`)

### P1 — Ruleset da main exige revisão de code owner, mas sem efeito real (linha 1 / linha 55)
- Evidência: MCP github_get_branch_rules(main), ruleset 16764622: pull_request.required_approving_review_count=0, require_code_owner_review=true, required_reviewers=[]. .github/CODEOWNERS: 58 regras, todas '@adm01-debug' (grep -v '^#' | awk '{print $2}' | sort | uniq -c). git log 110dc341f..1664dbee: 97 commits de adm01-debug, 6 dependabot, 9 github-actions — nenhum outro autor humano.
- Impacto: A regra de revisão do code owner existe no papel, mas o único code owner é a própria conta que abre e mergeia as PRs, e o número de aprovações exigidas é zero. Na prática nenhum arquivo de governança passa por revisão humana independente.

### P2 — Manual de regras de desconto contradiz o que o app aplica (linha 30)
- Evidência: docs/contexto/regras/manual/regras.md:102-106 ainda diz 'até 15% sem aprovação / 15-30% gerente / >30% PO / bloquear sale_price < price*0.70'; o app (commit 1b32f408) aplica alçada configurável por vendedor via seller_discount_limits.approval_required_above/max_discount_percent.
- Impacto: Quem consultar o manual (pessoas ou agentes) vai seguir uma regra de desconto que o sistema não aplica. É regra de negócio documentada de forma errada.

## edge-functions (`dominios/edge-functions.md`)

### P1 — Correções de edge mergeadas em 03-04/12 sem deploy em produção (sem efeito real)

> **Status 2026-12-13:** resolvido pelo deploy das 18 edges desatualizadas. Ver anexo C.

### P2 — Bloqueio de destino do webhook-dispatcher usa a allowlist de CDNs de catálogo
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## estoque-fornecedores-frete (`dominios/estoque-fornecedores-frete.md`)

### P1 — Jobs de scraping XBZ/Só Marcas marcam sucesso enquanto toda chamada à Jina volta 402
- Evidência: cron.job_run_details: os jobs 269 (xbz-site-scrape) e 276 (sm-site-scrape) só têm status connecting/succeeded (318 execuções cada, a última em 05/12/2026), mas net._http_response tem 5 respostas 402 nos últimos 7 dias, a última em 05/12/2026 02:01, e max(site_scraped_at) segue em 30/07/2026 nos dois fornecedores. Já o job 265 (SPOT) passou a falhar visivelmente depois da 20261201060001.
- Impacto: Quem olha só o resultado do cron acha que o scraping está funcionando, sem alerta de saldo, e os itens 'failed' continuam crescendo (10.366 → 10.552 no XBZ). É a mesma falsa sensação de sucesso que já foi corrigida no job da SPOT.

## infra-deploy-observabilidade (`dominios/infra-deploy-observabilidade.md`)

### P0 — O porteiro de promoção da Vercel (#4441, vercel.json:22 ignoreCommand) derrubou todos os deploys de produção
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — O cron-failure-report.yml é inconclusivo em todo run e nunca alerta
- Evidência: Log do run 47464513362 (2026-12-05 01:56): '[cron-failure] inconclusive: resposta inesperada da consulta (esperado array de linhas)', exit 2; os passos de abrir e fechar issue ficaram skipped e o run aparece como success. No mesmo período, cron.job_run_details tem 24 falhas do job 265 spot-stock-fast-sync em 24h.
- Impacto: O monitor criado justamente por causa do job 265 falhando em silêncio não pega esse job. O estoque SPOT segue velho sem aviso, e o run verde dá falsa sensação de cobertura.

## kit-maker (`dominios/kit-maker.md`)

### P0 — Linha 4 — custo de personalização sem validação no servidor (status mantido parcial)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Linha 44 — leitura de artes de personalização sem restrição (policy tautológica)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Linhas 15/50/84 — transformer lê coluna products.allowed_variant_ids que não existe (status mantido parcial)
- Evidência: information_schema.columns products.allowed_variant_ids = 0 (SQL 2026-12-05); useKitBuilderTransformers.ts:162-163 lê product.allowed_variant_ids, que fica sempre undefined.
> **Status 2026-12-13:** `resolvido`. `useKitBuilderTransformers.ts` nao le mais `products.allowed_variant_ids`; a restricao vive em `product_kit_components.allowed_variant_ids` e e lida por `src/lib/kit-builder/allowed-variants.ts:31-48` (`select: component_product_id, allowed_variant_ids`), com testes em `src/lib/kit-builder/__tests__/allowed-variants.test.ts` e consumo em `SelectedItemsBadges.tsx:139-148`.
- Impacto: A restrição de variantes elegíveis nunca tem efeito; kit pode ser orçado sem cor/tamanho definidos.

### P2 — Linha 72 — migration 20260604000005_admin_rls_kit_write_policies.sql no repo sem efeito em produção
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## mockup-magicup-ia (`dominios/mockup-magicup-ia.md`)

### P1 — Assistente de IA do mockup (Matheus) montado em produção sem nenhuma chamada de IA (linhas 9 e 38)
- Evidência: MockupGenerator.tsx:556 renderiza AIMockupAssistant; AIMockupAssistant.tsx:94 freeTextEnabled=import.meta.env.DEV, :113 setTimeout, :120 ASSISTANT_UNAVAILABLE_MSG; grep invoke/fetch( -> 0; SQL ai_usage_logs ilike '%mockup%' = 0.
- Impacto: O vendedor vê um assistente de IA que nunca responde de verdade; a edge mockup-assistant existe e nunca foi chamada.
> **Status 2026-12-13:** `resolvido` pela PR #4788 (`db835ce8d0`). `src/components/ai/AIMockupAssistant.tsx` chama a edge `mockup-assistant` via `invokeEdge` (linhas 105-140), enviando as ultimas 10 mensagens em `history` e `context` (produto/tecnica/logo); `freeTextEnabled`, `setTimeout` e o fallback fixo nao existem mais. Medido em producao: a edge responde `401 UNAUTHORIZED_NO_AUTH_HEADER` sem token (esta publicada) e `ai_usage_logs` nao tem nenhuma linha `mockup-assistant` — ainda sem uso real, o que e adocao, nao fiaacao quebrada.

### P1 — Compartilhar criativo do Magic Up no WhatsApp não leva o criativo (linha 10)
- Evidência: src/hooks/intelligence/magicUpShare.ts:50-52 devolve https://wa.me/?text=<texto> sem imageUrl; chamado em useMagicUpGeneration.ts:482.
> **Status 2026-12-13:** `resolvido` para o caso em que o cliente recebe o criativo. `handleShare` (src/hooks/intelligence/useMagicUpGeneration.ts) agora usa a Web Share API com o arquivo da imagem (`navigator.canShare({ files })` -> `navigator.share({ files, text })`), nome derivado de produto+cenario por `magicUpShareFileName`; `wa.me/?text=` continua como fallback no desktop, onde antes era o unico caminho. Testes: `src/hooks/intelligence/__tests__/magicUpShare.test.ts` (4 casos).
- Impacto: O cliente recebe só um texto descritivo, sem a imagem que deveria aprovar.

### P1 — Tela /admin/workflows exposta sem persistir nem executar (linhas 17 e 65)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Gerenciador de prompts de IA grava em tabela que nenhuma edge lê (linha 62)
- Evidência: AdminPromptsIAPage.tsx:32 monta MockupPromptManager; grep mockup_prompt_configs em supabase/functions -> 0; SQL count mockup_prompt_configs = 0.
- Impacto: Admin acha que está ajustando os prompts da geração de mockup, mas a mudança não tem efeito nenhum.
> **Status 2026-12-13:** `resolvido`. `src/pages/admin/AdminWorkflowsPage.tsx:28` monta `WorkflowCanvas`, que delega toda a persistencia a `src/hooks/admin/useWorkflows.ts`: grava em `ai_workflows` (linhas 93, 116, 131, 160), lista execucoes em `ai_workflow_runs` (179) e executa pela edge `run-workflow` (254). Em producao as duas tabelas existem e estao com 0 linhas: nenhum workflow foi criado ainda — nao falta persistencia nem execucao.
> **Status 2026-12-13:** `resolvido como legado declarado`. A geração de mockup não usa IA desde a remoção da rota "nano-banana": `supabase/functions/generate-mockup/index.ts:22-26` documenta o compositor determinístico e o texto da técnica vem de `src/hooks/mockup/techniquePrompts.ts` (não do banco), então a tabela não tem consumidor por design. `MockupPromptManager.tsx` agora abre com aviso (`data-testid="mockup-prompts-legado-aviso"`) e título "(legado)"; `AdminPromptsIAPage.tsx:28` deixou de descrever o painel como gerador ativo de IA. Guard: `tests/admin/mockup-prompt-manager-legado.test.ts` (4 casos) falha se o aviso sumir ou se alguma edge passar a ler `mockup_prompt_configs` sem atualizar o aviso.

## notificacoes-comunicacao (`dominios/notificacoes-comunicacao.md`)

### P1 — Trigger de eventos de orçamento para webhook pendurado na tabela errada
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — process-queue marca como LIDA toda notificação não lida a cada 10 minutos (o 'dispatch' virou 'mark read')
> **Status 2026-12-14:** resolvido pela PR #4562 (`f19092a947`) — `supabase/functions/process-queue/index.ts:54` documenta o invariante ("Never sets is_read: 'read' belongs to the user in the bell") e o cron voltou ao ciclo claim/confirm: `is_read` só muda pelo sino do usuário, nunca pelo processamento em lote.
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Tela de segurança lê a tabela notifications, que está sempre vazia
- Evidência: src/components/security/useSecurityData.ts:114 .from('notifications'); SQL: notifications=0 e workspace_notifications=4234.
> **Status 2026-12-13:** `resolvido` pela PR #4984 (`1deb2facec`). `src/components/security/useSecurityData.ts:114-120` le `workspace_notifications` filtrando `type = security`; a tabela tem 2.099 linhas desse tipo em producao (SQL 2026-12-13).
- Impacto: O bloco de notificações do painel de segurança nunca exibe nenhum registro, então o admin acha que não há eventos.

### P2 — cleanup_webhook_logs apaga por uma coluna que não existe (inbound_webhook_events.received_at)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P3 — Migration 20260601152818 (índice de busca de workspace_notifications) está no repo mas não foi aplicada
- Evidência: A versão não está em supabase_migrations.schema_migrations e pg_indexes idx_workspace_notifications_search = 0 (SQL 2026-12-05).
- Impacto: O repo diz que existe um índice de busca que a produção não tem. Isso gera drift e busca lenta à medida que a tabela cresce.

## orcamentos-quotes (`dominios/orcamentos-quotes.md`)

### P0 — Alçada máxima de desconto cobrada só no navegador (P0 #1 / PR #4427)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Trava de transições 20261203190000 na main, mas não aplicada; teste do CI vigia o arquivo morto (linha 26)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Tela de técnicas salva numa tabela e lista outra (linha 37)
> **Status 2026-12-14:** resolvido pela PR #5149 (`f1460da623`) — `src/hooks/tecnicas/useTecnicaMutations.ts:26` grava em `tecnica_gravacao` (a tabela que a listagem e a precificação leem) via `toTecnicaPriceTablePatch`, e campo sem coluna de preço é recusado com `TECNICA_FIELD_NOT_PERSISTED_MESSAGE` em vez de 'salvo com sucesso'.
- Evidência: useTecnicasList.ts:77,152,171 (tecnica_gravacao) x useTecnicaMutations.ts:22,41,59,78 (personalization_techniques).
- Impacto: O admin vê 'salvo com sucesso' e a técnica e o preço cotado não mudam.

### P1 — Badge 'Visualizado' e funil leem quote_approval_tokens vazia (linha 50)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## outro (`dominios/outro.md`)

### P1 — Tela /admin/workflows (Workflows IA) parece pronta, mas não grava nem executa nada
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P3 — Realtime de comentários do kit e do aviso de credencial alterada assina tabelas fora da publicação
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## testes-qa-e2e (`dominios/testes-qa-e2e.md`)

### P0 — Specs E2E P0 01/03 ativados mas a pasta e2e/flows/p0 não roda em nenhum workflow ativo
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Suítes SQL contra Postgres real existem mas não rodam em nenhum workflow
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Testes P0 implementados em 01-04/12 não são executados por nenhum robô
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — Revalidação de 02/12 deu #20/#32 como resolvidos citando bateria SQL da revista que não roda
- Evidência: _p1-revalidado-2026-12-02.md (seção testes-qa-e2e) diz que scripts/test-magazine-hardening-v2.sh é 'rodada por .github/workflows/magazine-unit-tests.yml'; grep test:magazine .github/workflows → só magazine-unit-tests.yml, que está disabled_manually (wf.txt).
- Impacto: O documento de revalidação afirma cobertura que não existe; a bateria SQL da revista não é executada.

### P1 — Única malha E2E noturna ativa falha todas as noites por baseline ausente
- Evidência: gh run list nightly-full.yml: failure em 2026-11-29, 11-30, 12-01, 12-02, 12-03, 12-04; git ls-files e2e | grep -c product-card-badges-visual.spec.ts-snapshots = 0 (spec listado em nightly-full.yml:150).
- Impacto: Sinal permanentemente vermelho por ruído; regressão real em catálogo/kit/login passa despercebida.

### P2 — e2e-cart.yml e e2e-stock.yml reativados mas vermelhos em todos os runs
- Evidência: gh run list e2e-cart.yml: push main failure 12-03 (x2), 12-04; e2e-stock.yml: schedule failure 12-01, 12-02, 12-03, 12-04.
- Impacto: Workflows ligados sem efeito de proteção; falha diária vira ruído ignorado.

## testes-qa-e2e-parte-2 (`dominios/testes-qa-e2e-parte-2.md`)

### P2 — e2e-cart.yml religado sem corrigir os specs: vermelho em todo push na main
- Evidência: list_workflows: e2e-cart.yml state=active, updated 2026-11-29T06:52. As 3 últimas execuções (47424945008, 47218735345, 47103312153) terminaram em failure; job cart-handoff com failure no passo 'Run E2E Cart · cart-handoff'.
- Impacto: O carrinho parece ter teste automático, mas ele falha sempre e não é check obrigatório. Ninguém trata a falha, então o teste não protege a venda e só gera ruído.

### P2 — e2e-stock.yml e nightly-full.yml religados em 29/11 e vermelhos todos os dias
- Evidência: e2e-stock: 5/5 runs de 11-30 a 12-04 com failure (dashboard e rupture-horizon falham, future-stock cancelado). nightly-full: 5/5 com failure (run 47346612851: shard 2 '21 failed' em replenishment-grid-visual, shard 1 em product-card-badges-visual, e o job E2E Visual Focused · color-swatch falhou).
- Impacto: O vermelho diário vira normal e esconde regressões reais no painel de estoque, no horizonte de ruptura e nos cards do catálogo.

### P2 — e2e-quotes.yml reativado só com disparo manual
- Evidência: e2e-quotes.yml:12-14 só tem workflow_dispatch. Desde que foi religado houve um único run (46249550931, 2026-11-29), que falhou em 25 s.
- Impacto: Orçamento, o fluxo central de receita, continua sem E2E automático em PR, em push ou por agendamento, apesar do status 'active' na API.

### P3 — Migration 20260621212000 (fn_qa_orcamento_regression) no repo sem aplicação nem registro
- Evidência: O arquivo existe em supabase/migrations. Em produção: schema_migrations=0 e pg_proc=0. Ausente de MIGRATIONS_SYNC_LOG.md.
- Impacto: O repo e o banco divergem. Uma função de regressão de QA do orçamento que o repo dá como existente não existe em produção.

## ui-design-a11y-mobile (`dominios/ui-design-a11y-mobile.md`)

### P2 — Correção de área de toque de 44px no Kit Maker criou áreas de toque sobrepostas (linha 16)
- Evidência: src/components/ui/button.tsx:40 size=icon = 'h-11 w-11 min-h-[44px] min-w-[44px]' (igual em 110dc341f); src/lib/utils.ts:5 twMerge não remove min-h/min-w quando chega h-5 w-5, então os botões já tinham 44x44. O PR #4259 acrescentou 'relative ... before:absolute before:inset-[-12px]' em SelectedItemsBadges.tsx:142,155,166, com os 3 botões lado a lado em 'flex gap-0.5' (:138). O pseudo-elemento do botão seguinte cobre cerca de 10px da borda direita do anterior. Conclusão tirada da leitura do código; não foi testado no navegador.
> **Status 2026-12-13:** `resolvido` pelo resgate da PR #4908 (`6bb63418f6`): a expansao `before:inset-[-12px]` virou `before:inset-[-1px]`, limitada a metade do gap de 2px, com o motivo escrito no comentario em `src/components/kit-builder/SelectedItemsBadges.tsx:148-151`. Os botoes ja tinham 44x44 por `size="icon"` (`src/components/ui/button.tsx:40`).
- Impacto: No celular, quem toca na parte direita do '−' aumenta a quantidade, e quem toca na parte direita do '+' remove o item do kit sem querer. A auditoria original também estava errada: os botões já tinham 44px. O certo é retirar o pseudo-elemento (inset -12px) e manter só a <caption>.

## Reconferência dos 204 itens dados como resolvidos

### P0 — P0 #56 — alçada máxima de desconto (approval_required_above) dada como resolvida, mas só o front a respeita
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
> **Status 2026-12-17:** `resolvido`. O quadro abaixo ("1b32f408 ... a trava só no front") está desatualizado.
> Medido no corpo das funções em produção: `fn_quotes_validate_discount`,
> `request_discount_approval_transactional` e `assert_quote_discount_integrity` já chamam
> `public.quote_discount_approval_threshold(...)` e tratam `approval_required_above` separadamente de
> `max_discount_percent`. `fn_ensure_seller_discount_limit` não decide desconto (só cria o limite zero ao virar
> vendedor), então não ter a alçada é o comportamento correto.

### P0 — P0 #61 e #62 — validação de preço no servidor incompleta
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
> **Status 2026-12-17:** `resolvido`. Medido em produção (`doufsxqlfjyuvxuezpln`) com `pg_proc`:
> `fn_quote_assert_server_price(jsonb)` e `fn_kit_quote_assert_server_price(jsonb, jsonb)` existem, e ambos
> os fluxos as chamam — `create_quote_transactional`/`update_quote_transactional` para o orçamento normal e
> `create_kit_quote_transactional` para o de kit (`usa_kit_assert = t`). As funções têm `REVOKE ... FROM PUBLIC`
> e `FROM anon`, com `EXECUTE` só para `authenticated` e `service_role` (`20261130013904`, linhas 104-106).
- Impacto: o preço do item não vem do cliente; a RPC compara com `products.sale_price` do banco e recusa divergência.

### P0 — P0 #41 — webhooks-resilience dado como resolvido com 2 casos ainda it.todo
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
> **Status 2026-12-17:** `resolvido`. Medido em produção: existe fila de retry real (`public.webhook_outbox`
> com `attempts`, `max_attempts`, `next_attempt_at`, `error_message`, `sent_at`), processada por
> `fn_process_webhook_outbox_batch` com `FOR UPDATE SKIP LOCKED`, backoff `POWER(2, LEAST(attempts+1,5))`
> minutos e promoção a `dead_letter`. A premissa do `it.todo` ("não existe fila no repo") era falsa; o todo foi
> substituído por comentário com a evidência e a regra passou a ser provada em
> `tests/sql/webhook-outbox/` (6 cenários, `npm run test:webhook-outbox:postgres`).

## Efeito real dos commits mergeados de 28/11 a 05/12

### P1 — 5cb72cfd infra: porteiro de promoção da Vercel no Gate Final (P0 #38)
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P1 — 8c560e32 (sub-PR 'fix(auth): desativar usuario passa a encerrar as sessoes dele') — edge manage-users não publicada

> **Status 2026-12-13:** resolvido. `manage-users` v285 em producao desde 2026-12-13 01:14 UTC. Ver anexo C.

### P1 — 3d44b91f (sub-PR 'fix(auth): OTP de step-up volta a ser enviado') — step-up-verify e send-transactional-email não publicadas

> **Status 2026-12-13:** resolvido. `step-up-verify` v290 e `send-transactional-email` v290 em producao desde 2026-12-13 01:14 UTC. Ver anexo C.

### P1 — 2bebb8f6 fix(edge): resposta de erro não vaza a URL do webhook — bitrix-sync não publicada

> **Status 2026-12-13:** resolvido. `bitrix-sync` v282 em producao desde 2026-12-13 01:13 UTC. Ver anexo C.

### P1 — 1b32f408 fix(quotes): alçada máxima de desconto chega ao app e ao admin (P0 #56) — trava só no front
- Evidência: Só mudou o front (useQuoteBuilderState, discount-approval-guard.ts, SellerDiscountLimitsAdminPage). No banco, procurei approval_required_above no corpo de toda função que lê seller_discount_limits: assert_quote_discount_integrity, fn_ensure_seller_discount_limit, fn_quotes_validate_discount e request_discount_approval_transactional dão uses_ara=false e uses_max=true.
- Impacto: Uma chamada direta à RPC request_discount_approval_transactional ou ao PostgREST ainda grava orçamento com desconto acima da alçada máxima, e o gestor fica sem poder de aprovar. A regra de negócio do desconto não está garantida no servidor.

### P1 — 8c560e32 (sub-PR 'fix(rls): corrige SELECT auto-referente em 3 tabelas de catalogo') — migration 20261130011644 não aplicada
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — 3857da88 fix(db): matriz de transição de status de orçamento no banco (20261130015420) + migration duplicada 20261203190000 órfã
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — cb7a59f1 fix(pricing): utilitário único de arredondamento monetário com paridade ao Postgres
- Evidência: Só 2 arquivos de produção importam '@/lib/money' (grep). src/hooks/quotes/quoteHelpers.ts:19 mantém um round2 próprio (Math.round((v+EPSILON)*100)/100), usado por src/services/quoteService.ts:17, src/hooks/quotes/quoteMarkup.ts:16 e src/components/quotes/useQuoteSummaryState.ts:21. src/components/quotes/QuoteItemDetailSheet.tsx:126,130,226,271,274 arredonda com Math.round por conta própria.
- Impacto: Os cálculos do serviço de orçamento e do markup não passam pelo utilitário com paridade a round(numeric,2). Continua o risco de diferença de centavo entre o front e o banco, em especial com valores negativos e meio centavo.

### P3 — 1a3a5fb3 feat(edge-fn): retry com backoff + jitter nas chamadas externas — não publicado
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## Regras de negócio × código × banco

### P1 — Alçada de desconto divergente entre a regra escrita, o banco e o front
- Evidência: regras.md §5 diz 15% livre, 15–30% gerente e acima de 30% só o PO. No banco, seller_discount_limits tem 0%×72, 5%×4, 10%×6 e 100%×4, todos com approval_required_above=10. fn_quotes_validate_discount usa só max_discount_percent e faz RETURN NEW para is_supervisor_or_above. Nenhuma função do banco lê approval_required_above (SQL count=0); o bloqueio fica só no cliente (src/hooks/quotes/discount-approval-guard.ts, useSellerDiscountLimits.ts:59-62).
- Impacto: Supervisor dá qualquer desconto sem passar pelo PO, e a alçada máxima pode ser burlada chamando a API direto. É a pergunta #56 já feita ao dono, ainda sem resposta.

### P1 — Kit Maker: personalização da caixa sem preço calculado vira zero no total
- Evidência: src/pages/kit-builder/useKitBuilderQuote.ts:268-275 usa `(personRef.box.estimatedPrice ?? 0) * kitQuantity`. Os itens lançam erro (linhas 155-161). O servidor (fn_kit_quote_assert_server_price) soma coalesce(personalization_cost,0) sem recalcular.
> **Status 2026-12-14:** resolvido — `src/pages/kit-builder/useKitBuilderQuote.ts:231-249` lança 'Preço de personalização da caixa indisponível para criação do orçamento' quando `box.estimatedPrice` não é número finito ≥ 0 (mesmo padrão dos itens): o total nunca sai com a gravação da caixa grátis.
- Impacto: O orçamento sai com a gravação da caixa grátis, contra a regra KM2-117/119/146.

### P2 — Validade do orçamento: o builder usa 7 dias e a regra diz 30
- Evidência: src/hooks/quotes/useQuoteBuilderState.ts:88-89 e :937 usam validityDays='7' e addDays(7). O fallback em useQuoteBuilderState.helpers.ts:516 usa 30, e os templates também (useQuoteTemplates.ts:36). regras.md §6 diz 30 dias a partir do envio. A expiração (cron daily-expire-quotes, fn_expire_overdue_quotes) segue valid_until.
> **Status 2026-12-14:** resolvido pela PR #4537 (`a2e582d3cb`) — a validade padrão da proposta é fonte única em `src/lib/quotes/validity.ts:10` (`DEFAULT_QUOTE_VALIDITY_DAYS = 7`, RN-05) e todo ponto que precisa do número (orçamento novo, carregado sem data, modelo, kit, PDF) lê dali. Os '30 dias' de `docs/contexto/regras/manual/regras.md:125` são o prazo de expiração do orçamento **enviado sem resposta** (`fn_expire_overdue_quotes` segue `valid_until`), regra de produto distinta da validade da proposta — não é divergência de valor.
- Impacto: Orçamentos novos expiram em 7 dias, não em 30, e o prazo muda conforme a tela de origem.

### P2 — Ciclo de vida e cancelamento do orçamento documentados não batem com o banco e o código
- Evidência: regras.md §4 usa draft→submitted→reviewing→approved/rejected→order e cancelamento só em draft/submitted. O CHECK valid_quote_status tem draft,pending,pending_approval,sent,viewed,approved,converted,rejected,expired,cancelled. QUOTE_VALID_TRANSITIONS (src/lib/quote-status-config.ts:120-131) permite cancelar a partir de sent, viewed, rejected e expired.
- Impacto: A regra manual (fonte 'prioridade máxima') descreve estados que não existem, e quem se guiar por ela erra. Código e banco estão coerentes entre si; o documento é que está errado.

### P2 — Perfis documentados (buyer/seller) não existem; o vendedor vê só os próprios orçamentos
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — Regra preço×sale_price e trava de 70% inaplicáveis: products não tem coluna price
- Evidência: SQL: products tem cost_price, sale_price e suggested_price, sem price. Product.price é preenchido a partir de sale_price (src/hooks/products/useSimilarProducts.ts:53). regras.md §5 exige bloquear sale_price < price*0.70; não há trava no código nem no banco.
- Impacto: A regra de desconto máximo sobre o preço de tabela não pode ser cumprida no modelo atual.

### P3 — Preço exibido com centavos, contra 'sem casas decimais' da regra
- Evidência: src/lib/format.ts:5-10: BRL_FORMATTER com minimumFractionDigits 2. regras.md §5 diz 'sem casas decimais exibidas'.
- Impacto: Divergência só de documentação. Centavos fazem sentido em preço unitário de brinde; o manual precisa ser corrigido.

### P3 — bitrix-sync: ação get_sync_logs lê tabela inexistente

> **Status 2026-12-13:** confirmado e ampliado. `to_regclass` em producao devolve NULL para `sync_logs`, `bitrix_sync_logs`, `bitrix_clients` e `bitrix_deals`, entao a acao `get_sync_logs` (`supabase/functions/bitrix-sync/index.ts:253-261`) falha com 42P01 e as escritas da edge tambem nao tem destino. Nao e erro de nome: depende da decisao do dono sobre o CRM oficial.
- Evidência: supabase/functions/bitrix-sync/index.ts:256 faz .from('sync_logs'), e a tabela não existe no banco (pg_class null). Nada em src/ chama essa ação.
- Impacto: Código morto que devolveria erro 42P01 se fosse chamado.

### P3 — xbz-image-uploader depende de tabela inexistente

> **Status 2026-12-13:** `implementado_errado` -> **obsoleto, nao implementar**. A edge e esqueleto (`TODO` e resposta `not_implemented`, `supabase/functions/xbz-image-uploader/index.ts:12,59`), le `xbz_image_import_staging` que nao existe e nenhum cron aponta para ela. O pipeline real roda no banco: cron 327 `xbz-image-cycle` a cada 15min chama `fn_xbz_run_image_cycle(50, 0)`, sobre `xbz_gallery_staging` (`source_url`, `cloudflare_image_id`, `status`) e `complete_xbz_image_import`, todos presentes em producao.
- Evidência: supabase/functions/xbz-image-uploader/index.ts:43 faz .from('xbz_image_import_staging'); só existe xbz_gallery_staging. Não há cron.job ativo para essa edge.
- Impacto: Edge órfã e quebrada. Dá falso conforto de que existe pipeline de imagens XBZ.

## Docs novos catalogados depois de 28/11

### P0 — P0 #60 aparece como 'PR #4426 pronta, falta aplicar', mas a PR foi fechada sem merge e a migration não está no banco
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P0 — P0 #63 dado como resolvido pela PR #4428
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P0 — P0 #38 marcado como RESOLVIDO em _ordem.md
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P2 — README da auditoria (Auditoria das branches, 12-04) diz que 20261013180500 foi aplicada via Management API
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## Issues abertas, TODO/skip novos, crons e lints

### P0 — Linha P0 6 de auth-rbac-seguranca.md (service_role vazada) aponta para a issue #2261, mas a issue aberta hoje é a #4242
- Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

### P3 — Auditoria diz que o nightly-full está desligado (disabled_manually) nas linhas 286-296 de ci-workflows-gates-parte-2.md
- Evidência: GitHub API: nightly-full.yml state=active, updated_at 2026-11-29; execuções agendadas diárias de 11-29 a 12-04, todas com conclusion=failure
- Impacto: O pré-requisito 'nightly-full verde' para aposentar e2e-cart, e2e-focused, e2e-freight e os outros workflows não depende mais de religar o workflow. Agora depende de consertar os testes: falta o baseline de snapshots linux e o replenishment-grid mobile não renderiza.
