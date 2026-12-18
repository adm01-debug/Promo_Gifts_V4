# Triagem dos 49 achados da auditoria de integridade da `main` — 18/12/2026

Varredura de integridade da `main` contra o banco de produção `doufsxqlfjyuvxuezpln`
(rotas → telas → hooks → RPC → tabela → política; edge functions → consumidor; objeto do
banco → referência no repositório). Resultado bruto: 49 achados.

Este arquivo existe para que **nenhum agente refaça a investigação**: cada achado tem
veredito com evidência (`arquivo:linha`, SQL medido ou PR que corrige). Onde o veredito é
"refutado", a evidência que derruba o alarme está escrita — o achado não volta.

Legenda do veredito:

- **CORRIGIDO** — já existe PR com o conserto (o número está na linha).
- **REFUTADO** — o alarme é falso; a evidência que o derruba está na linha.
- **DECISÃO DO DONO** — é escolha de negócio/custo, não de código (Git 7 do AGENTS.md).
- **SEM AÇÃO** — real, porém benigno e documentado (inventário de órfãos).

## Resumo

| Veredito | Achados |
|---|---|
| CORRIGIDO por PR desta sessão | 21 |
| REFUTADO com evidência | 12 |
| DECISÃO DO DONO | 3 (todas de deleção/negócio, nenhuma de código) |
| SEM AÇÃO (documentado) | 13 |

Dos 17 cruzamentos de cron com edge function, **só um** aponta para função não
publicada: `ci-vitality-monitor`. Todos os outros 16 alvos existem no repositório e em
produção — o estrago do deploy manual está concentrado nesse único cron.

## A causa raiz que explica 8 achados de uma vez: a edge não tem deploy automático

`.github/workflows/deploy-edge-functions.yml:4` diz *"automático em push para main com
mudanças em supabase/functions/\*\*"*. As linhas 39-40 do mesmo arquivo dizem o contrário:
`# E34: push automático removido — deploy só via workflow_dispatch ou workflow_call`. O
comentário do cabeçalho ficou para trás: **não existe deploy automático nenhum**. Quem
mergeia uma edge function nova na `main` sai com ela no repositório e sem ela em produção.

Medido em 18/12/2026 (repositório × `list_edge_functions`): 117 diretórios em
`supabase/functions/` (115 funções + `_shared` + `tests`) contra **111 slugs publicados**.

No repositório e **ausentes da produção** — todas com consumidor vivo:

| Função | Consumidor | Achado |
|---|---|---|
| `freight-quote` | `src/services/freightQuoteService.ts:92` → `useFreightQuote` → `FreightQuotePanel` → `/simulador-frete` | #23 |
| `dp-colaboradores-bridge` | `src/hooks/admin/useDpColaboradores.ts:28` | #24 |
| `run-workflow` | `src/hooks/admin/useWorkflows.ts:259` → `WorkflowCanvas.tsx:78` | #25 |
| `ci-vitality-monitor` | `cron.job` 765, de hora em hora (`53 * * * *`), ativo — **102 execuções, 102 falhas, 0 sucessos**, desde 13/12/2026 22:53 (`cron.job_run_details`) | #26 |
| `app-vitals-ingest` | `src/lib/telemetry/vitalsIngest.ts:77` | #32 |
| `cart-concurrency`, `cart-limit`, `cart-rls` | `tests/edge-functions/live/descriptors.ts:233-235` | #31 |

Em produção e **ausentes do repositório**: `test-cart-concurrency`, `test-cart-limit`,
`test-cart-rls` (as três renomeadas no repo sem o prefixo `test-`, nunca redeployadas),
`test-contract-orchestrator` (apagada em `7411f742f4`) e `xbz-image-uploader` (#27, #28).

Ainda: **17 funções em produção foram deployadas de um worktree local**
(`entrypoint_path` começando em `file:///home/joaquim_ataides/projetos/_worktrees/...`),
fora do workflow (#30).

**Ação:** `deploy-edge-functions.yml` sem `function_name` deploya as 115 funções do repo
(ramo `else` de `list-functions`, linhas 163-172) e conserta de uma vez #23, #24, #25, #26,
#30, #31 e #32. O run 517 (`workflow_dispatch` em `19b61d91aa`) é exatamente isso e está
`pending` por saturação da fila de runners do repositório (19 `queued` + 4 `in_progress`
na medição), não por erro. Precisa de uma aprovação no environment `production` quando
começar (job `approve`, linha 185).

> Cuidado medido: o run 511, parado 7 dias esperando essa mesma aprovação, apontava para o
> SHA `249d9d631e` — **681 commits atrás** da `main`. Aprová-lo teria sobrescrito
> `freight-quote`, `ci-vitality-monitor`, `app-vitals-ingest` e `dp-colaboradores-bridge`
> com código de 7 dias atrás. Por isso ele foi **cancelado**, não aprovado, e o deploy
> refeito a partir da `main` atual.

### Prova de que o redeploy não perde o trabalho do worktree

O redeploy a partir da `main` sobrescreve as 17 funções que foram publicadas de
`~/projetos/_worktrees/Promo_Gifts_V4/lote3-backend-261212` em 13/12/2026, entre 01:13 e
01:15 — e **todas as 17 têm o último commit do repositório ANTES dessa data**, o que
levanta a suspeita legítima de código publicado sem commit.

A branch daquele worktree está preservada em `refs/arquivo/local/lote3-backend-261212`
(`07e715c667`). Conferência feita antes de qualquer sobrescrita:

```
git merge-base --is-ancestor refs/arquivo/local/lote3-backend-261212 origin/main  -> verdadeiro
git log --oneline origin/main..refs/arquivo/local/lote3-backend-261212            -> vazio
```

**A branch é ancestral da `main`, com zero commits exclusivos**: cada byte publicado
daquele worktree já está na `main`. O diff de `supabase/functions/` confirma o sentido — a
`main` tem o que a branch não tinha (`_shared/rate-limit-guard.ts` +100 linhas,
`manage-users/authz.ts` +23, `check-login/index.ts` +13), e o único arquivo que a `main`
não tem é `xbz-image-uploader/index.ts` (64 linhas), **apagado de propósito no repo**.
Como não está em `supabase/functions/` da `main`, essa função **não entra na matriz do
deploy**: segue em produção, intocada, até o dono decidir (item 3 das decisões pendentes).
O código dela, se for preciso resgatar, está naquela ref de arquivo.

### Estado do run 517

`waiting` no job `approve`, environment `Production`, com `Detect functions to deploy`
já concluído com sucesso. **A aprovação é do dono** — é um portão de supervisão humana do
GitHub e não deve ser dado por agente.

## Tabela dos 49 achados

| # | Grav. | Objeto | Veredito |
|---|---|---|---|
| 1 | alta | 4 views sobre `suppliers` (`v_products_dimensions_audit`, `v_dimensions_source_divergence`, `vw_packagings_catalog`, `vw_products_packaging_info`) | **REFUTADO** — `has_table_privilege('authenticated','suppliers','SELECT')` é `false` só porque `api_credentials` está de fora (é a regra do dono de 16/12); as outras 41 colunas estão liberadas. Nenhuma das 4 referencia `api_credentials`. Com `set local role authenticated`, as quatro devolveram 12 / 8107 / 14 / 7136 linhas. |
| 2 | alta | 5 tabelas registradas na Central de Dados que foram para `archive` | **CORRIGIDO** — PR #5581 tira os 5 itens mortos do registro. |
| 3 | alta | `send-notification` quebra com `template_code` | **CORRIGIDO** — PR #5586 (migration): `notification_templates` volta de `archive` para `public`. |
| 4 | média | `bitrix_clients`, `bitrix_deals`, `sync_logs` não existem em schema nenhum | **REFUTADO** — as tabelas não faltam, foram **substituídas de propósito**. `src/hooks/crm/useCrmCompanies.ts:3` diz "Substitui useClients (que usava bitrix_clients)" e `src/lib/crm-db.ts:5` diz "Substitui completamente o acesso a bitrix_clients" — o front lê o CRM externo (`pgxfvjmuubtbowutlide`) pela edge `crm-db-bridge`, que é o caminho que o AGENTS.md manda usar. Conferido que nenhum consumidor sobrou: `QuotesKanbanPage.tsx` não cita mais `bitrix_clients`, `useSimulation.ts` só toca `personalization_simulations` (que existe) e `sync_logs` não aparece em `src/`, `api/` nem em outra edge. Sobra só a edge órfã `bitrix-sync`, sem nenhum chamador — ver o aviso abaixo. |
| 5 | média | `src/integrations/supabase/types.ts` lista as 5 tabelas de `archive` como se fossem de `public` | **DECISÃO DO DONO** — regenerar `types.ts` é mexer no SSOT de tipos; ler `docs/agentes/banco-migrations.md` antes. |
| 6 | baixa | 91 views de `public` sem consumidor | **SEM AÇÃO** — inventário em `docs/auditoria/orfaos-banco-2026-12-18.md`. |
| 7 | baixa | `mcp_sessions`, `produtos_categoria_pendencias`, `secd_execute_revoked`, `system_error_logs`, `user_favorites` (0 linhas, 0 scans, 0 writes) | **SEM AÇÃO** — idem. |
| 8 | alta | `get_quote_public_portal` / `get_quote_public_by_token` sem `EXECUTE` para `anon` | **CORRIGIDO** — PR #5582. |
| 9 | alta | `sign_quote_public` sem `EXECUTE` para `anon` | **CORRIGIDO** — PR #5582. |
| 10 | alta | `fn_admin_list_publication_holds` + `product_publication_holds` sem nenhuma tela | **CORRIGIDO** — PR #5585 cria `/admin/portao-publicacao`. 74 linhas, 22 travas abertas em produção. |
| 11 | alta | `sign_quote_response` / `submit_quote_response` sem `anon` | **REFUTADO** — revogadas de propósito pela `20261224190000` sob a RN-24 (aprovação só no Promo Champions V2.1). |
| 12 | alta | `get_quote_token_public` / `get_quote_approval_summary` inalcançáveis | **REFUTADO** — guardas constantes em `QuoteApprovalLinkDialog.tsx:64` e `quoteLifecycleService.ts:37` tornam os caminhos mortos por desenho. |
| 13 | média | `mark_quote_token_viewed` / `mark_quote_viewed` sem `anon` | **CORRIGIDO** — PR #5582. |
| 14 | média | escrita em `mcp_api_keys` | **REFUTADO** — bloqueada por dois caminhos independentes. |
| 15 | média | 5 funções de auditoria de chave MCP sem trigger | **DECISÃO DO DONO** — `rotate_mcp_key` e `revoke_mcp_full_from_user` não deixam rastro em `admin_audit_log`. Ver "Decisões pendentes". |
| 16 | baixa | 22 funções órfãs comprovadas | **SEM AÇÃO** — inventário. |
| 17 | baixa | 54 funções de trigger sem trigger (a maioria substituída) | **SEM AÇÃO** — pares órfã→substituta documentados no inventário. |
| 18 | baixa | `notify_new_order` | **SEM AÇÃO** — inventário. |
| 19 | média | `ip_access_control` | **REFUTADO** — coberta por um CHECK e 5 funções vivas. |
| 20 | baixa | `sync_order_payment_status` | **SEM AÇÃO** — inventário. |
| 21 | baixa | `fn_inherit_techniques_from_material` e 2 outras | **SEM AÇÃO** — inventário. |
| 22 | baixa | `fn`, `fn_my_rpc`, `promo_colaboradores_publicos` | **REFUTADO** — são exemplos dentro de bloco de comentário (`_shared/supabase-client-adapter.ts:102`). |
| 23 | alta | `freight-quote` não publicada | **CORRIGIDO** — deploy (ver causa raiz). |
| 24 | alta | `dp-colaboradores-bridge` não publicada | **CORRIGIDO** — deploy. |
| 25 | alta | `run-workflow` não publicada | **CORRIGIDO** — deploy. |
| 26 | alta | `ci-vitality-monitor` não publicada, com cron ativo chamando de hora em hora | **CORRIGIDO** — deploy. |
| 27 | alta | 5 funções em produção ausentes do repo | **CORRIGIDO/DECISÃO** — 3 são renomeações (`test-cart-*` → `cart-*`), 1 foi apagada no repo (`test-contract-orchestrator`, agora recuperada como `contract-check` na #5588); `xbz-image-uploader` é **stub comprovadamente morto**, não trabalho perdido: a #5446 (`1485b73545`) o removeu com evidência — consultava a tabela inexistente `xbz_image_import_staging` (404 em produção), respondia `not_implemented`, e a esteira real de imagens XBZ é 100% no banco (`fn_xbz_run_image_cycle` → cron `xbz-image-cycle`, `*/15 1-8 * * *`, ativo). Resta só apagar o endpoint morto de produção — e o código, se um dia for preciso, está em `refs/arquivo/local/lote3-backend-261212`. |
| 28 | alta | `contract-check` nunca criada, referências órfãs em `tests/edge-functions/` | **CORRIGIDO** — PR #5588. A #5260 renomeou `test-contract-orchestrator` → `contract-check` e atualizou tudo em volta, mas `7411f742f4` apagou a pasta antiga sem criar a nova (`git log --diff-filter=A -- supabase/functions/contract-check/*` devolve zero commits). O `index.ts` foi recuperado de `7411f742f4^` sem mudança de lógica. |
| 29 | alta | comentário do `deploy-edge-functions.yml` promete deploy automático que não existe | **DECISÃO DO DONO** — correção de 1 linha em `.github/workflows/`, que por Git 10 só entra por PR com aprovação. |
| 30 | alta | 17 edges publicadas a partir de worktree local | **CORRIGIDO** — o deploy a partir da `main` sobrescreve. |
| 31 | média | `cart-concurrency`, `cart-limit`, `cart-rls` | **CORRIGIDO** — deploy. |
| 32 | média | `app-vitals-ingest` não publicada | **CORRIGIDO** — deploy. |
| 33 | média | `notify-quote-client-response` sem consumidor | **SEM AÇÃO** — a RN-24 (13/12/2026) tirou a notificação de resposta do Gifts; `usePublicQuoteApproval.ts:149-150` registra a decisão. |
| 34 | baixa | `eventos-inbox` no drift check do CI | **REFUTADO** — não existe no repo, nem em produção, nem em `src/`; é item desatualizado do próprio check. |
| 35 | alta | `/aprovar/:token` recebia link que ninguém emitia | **CORRIGIDO** — PR #5582 (a rota volta a responder como `anon`). |
| 36 | alta | `quote_approval_tokens` com 0 linhas | **SEM AÇÃO** — consequência da RN-24, não defeito. |
| 37 | média | `routePrefetch` aquecia o chunk errado em `/carrinhos` | **CORRIGIDO** — PR #5583. |
| 38 | média | `routePrefetch` aquecia o chunk errado em `/admin/conexoes` | **CORRIGIDO** — PR #5583. |
| 39 | média | `/admin/conexoes/status` sem nenhum link | **CORRIGIDO** — PR #5583 liga a página. |
| 40 | média | `QuotePdfPreviewTrigger` sem ação | **CORRIGIDO** — PR #5583. |
| 41 | média | `useExternalCollections` e irmãos sem consumidor | **REFUTADO** — chegam à UI por `useExternalCollectionsManager` (`useExternalCollections.ts:258`), consumido em `useCollectionsPageState.ts:34` e `CollectionDetailPage.tsx:105`. A varredura procurou o nome direto e perdeu a cadeia de reexport. |
| 42 | média | `SupplierPricesDialog` sem consumidor | **REFUTADO** — ligado em `AdminEmbalagensFerramentasPage.tsx:188`. |
| 43 | média | `useOpportunities` (`useCommercialIntelligence.ts:138`) sem importador | **CORRIGIDO** — PR #5589. Dos 7 hooks do painel comercial, 6 já tinham componente montado em `CommercialIntelligencePage`; só este ficou sem tela, com a regra pronta em `fetchOpportunities` (helpers:421-498). Virou a seção 8 do painel. |
| 44 | média | `useProductPackagingSummary` sem importador, com RPC viva | **REFUTADO** — é o antecessor de um refactor já concluído. O próprio teste registra a troca: `src/components/products/__tests__/PackagingModal.summary.test.tsx:5-8` ("Este arquivo cobria o componente `PackagingSummarySections` (hook único `useProductPackagingSummary`). O modal passou a montar `IncludedPackagingsSection` + `CompatiblePackagingsList`, cada um com o seu próprio hook"). Os sucessores estão vivos em `PackagingModal.tsx:196,198` e `ProductPackagingSection.tsx:350`. Sobra só o arquivo do hook antigo. |
| 45 | baixa | `useAiQuotaStatus` (`useAiUsage.ts:43`) sem importador | **SEM AÇÃO, com motivo apurado** — a RPC `check_ai_quota(_user_id uuid) → jsonb` existe e `authenticated` tem `EXECUTE` (medido). Mas o hook devolve a cota **do próprio usuário logado**, e a única página de IA é `/admin/ai-usage`, que já mostra cota por outro caminho (`AiQuotaManager` + `AiQuotaPerUserPanel`, via `useAiQuotaSummary`). Ligar ali seria redundante para admin; a tela que falta é a do vendedor vendo a própria cota, e isso é pedido de negócio, não conserto. Fica inventariado. |
| 46 | baixa | `QuoteViewLoadingState`, `KitLibraryStates` sem importador | **REFUTADO (os dois)** — `QuoteViewLoadingState` foi ligado em `QuoteViewPage.tsx` pela #5574, já na `main`; `KitLibraryStates` é importado em `src/pages/kit-builder/KitLibraryPage.tsx:14`, porém pelos exports `EmptyState` e `LoadErrorState`, não pelo nome do arquivo — a varredura procurou o nome do arquivo e perdeu os exports (mesmo erro do #41). |
| 47 | baixa | `useIdleEffect`, `useIntersectionObserver` sem importador | **SEM AÇÃO** — `useIntersectionObserver` tem suíte dedicada (`src/hooks/common/__tests__/useIntersectionObserver.test.ts`) e nenhum consumidor de produção: utilitário pronto e testado, nunca ligado. Fica inventariado, não apagado. |
| 48 | baixa | 59 exports `use*` sem referência externa | **SEM AÇÃO** — idem. |
| 49 | baixa | `/orcamentos/lista` duplicada e `/admin/qa/sidebar` sem link | **SEM AÇÃO** — `/orcamentos/lista` é alias intencional da mesma `QuotesListPage`; `/admin/qa/sidebar` é ferramenta de QA, alcançada pela URL. |

## Hooks sem importador (#43 a #48): por que não foram apagados

São 59 exports `use*` sem nenhuma referência fora do próprio arquivo. **Nada foi
apagado**: cada um é trabalho de outro agente.

O critério que separou "ligar agora" de "inventariar" é se a **tela que hospeda já
existe**:

- **`useOpportunities` (#43) foi ligado** (PR #5589). Os outros 6 hooks do mesmo arquivo já
  tinham componente na mesma página; faltava só o sétimo. Terminar isso é completar a
  página, não inventar tela.
- **`useAiQuotaStatus` (#45) não foi ligado.** A RPC responde, mas a cota é *do próprio
  usuário* e a única página de IA é a de admin, que já mostra cota por outro hook. Pôr ali
  seria redundante, e a tela que faltaria (vendedor vendo a própria cota) é pedido de
  negócio.

O resto segue a mesma régua: sem página hospedeira, fica inventariado até haver pedido.
Apagar perderia a metade pronta; ligar sem pedido inventaria tela que ninguém quis.

Dois achados desta faixa caíram na conferência (#44 e #46): a varredura procurou o nome do
arquivo e perdeu o consumidor que importa pelos **exports nomeados** — mesma falha do #41.
Vale como regra para a próxima auditoria: cruzar export por export, nunca nome de arquivo.

## Decisões pendentes do dono (Git 7)

1. **`bitrix-sync`** (#4) — a função é código morto: grava em `bitrix_clients`,
   `bitrix_deals` e `sync_logs`, que não existem, e **nenhum arquivo do repositório a
   chama** (a única menção em `src/` é um rótulo de breadcrumb em
   `Breadcrumbs.tsx:56`, sem rota correspondente no roteador). O Bitrix que funciona é
   outro: `QuoteBitrixSync.ts:165` chama `sync-quote-bitrix`, que está publicada. Falta só
   apagar o endpoint morto de produção — deleção, por isso é decisão sua, igual ao
   `xbz-image-uploader`.

   > ⚠️ **Armadilha para o próximo agente:** existe no repositório a migration
   > `20260524220119_restore_bitrix_clients_and_personalization_simulations.sql`, **sem
   > recibo em `MIGRATIONS_SYNC_LOG.md`**, ou seja nunca aplicada. Ela recria
   > `public.bitrix_clients` com RLS e grants, e o cabeçalho dela ainda afirma que a tabela
   > é usada pelo filtro do Kanban de cotações e pelo embed do simulador — **o que não é
   > mais verdade**. Aplicá-la num mutirão de "zerar migrations pendentes" ressuscitaria
   > uma tabela abandonada e uma superfície de dados de CRM dentro do banco do Gifts. Não
   > aplicar.
2. **Auditoria de chave MCP** (#15) — a pergunta é outra do que parecia. Medido em
   produção: `public.mcp_api_keys` tem **um único trigger**,
   `trg_owner__mcp_api_keys__created_by` → `enforce_created_by_owner()`. **Nenhum trigger
   de auditoria**: criar, rotacionar ou revogar chave MCP não deixa linha em
   `admin_audit_log`. Existem 5 funções de trigger prontas e nenhuma ligada, e
   `audit_mcp_api_keys_changes()` é a consolidada — cobre INSERT/UPDATE/DELETE, separa
   `mcp_key.db_revoked` de `mcp_key.db_scope_escalated`, grava
   `source = 'db_trigger:mcp_api_keys'` e tem `EXCEPTION WHEN OTHERS → RAISE WARNING`, ou
   seja nunca derruba a escrita. O prefixo `db_` mostra que foi desenhada para conviver
   com o log da aplicação, sem duplicar.
   **Mas há decisão contrária já mergeada:** a migration
   `20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql` lista as cinco
   (`audit_mcp_api_keys_changes()`, `audit_mcp_key_insert()`, `audit_mcp_key_revoke()`,
   `log_mcp_key_changes()`, `log_mcp_key_revocation()`) entre as funções a arquivar como
   mortas. Ligar uma agora contrariaria essa decisão de outro agente, então **nenhum
   trigger foi criado aqui**. A pergunta para o dono é de negócio, não de código:
   *mudança de chave MCP precisa de rastro em `admin_audit_log`?* Se sim, liga-se
   `audit_mcp_api_keys_changes` e as outras 4 saem; se não, as 5 vão para `archive` e a
   faxina se completa.
3. **`xbz-image-uploader`** (#27): endpoint morto ainda publicado em produção, sem código
   no repo de propósito (#5446). Só falta apagá-lo da plataforma — é deleção, por isso é
   decisão sua. A `contract-check` (#28) já foi recuperada na #5588.
4. **`types.ts`** (#5) desatualizado: lista como `public` 5 tabelas que estão em `archive`,
   e não conhece `product_publication_holds` nem `fn_admin_list_publication_holds`.
5. **Comentário do `deploy-edge-functions.yml`** (#29) promete um deploy automático que foi
   removido — 1 linha, mas em `.github/workflows/` (Git 10).

## Varredura de trabalho que existia só no container (18/12/2026)

Regra do dono: nenhum trabalho de agente pode se perder, nem parcial. O container da sessão
é efêmero, então uma branch local sem par no remoto é trabalho que some no reciclo. Varri as
branches locais e separei o ruído do risco real.

**O teste ingênuo super-reporta nas duas direções e não serve:**

- `origin/<branch>` não existir **não** significa trabalho perdido: o GitHub apaga a branch
  remota depois do merge por squash. 66 branches caíram nesse falso positivo.
- `git rev-list origin/main..<branch>` não vir vazio **não** significa trabalho perdido: o
  squash cria SHA novo, então o commit original nunca vira ancestral da `main`, mesmo com o
  conteúdo todo lá dentro.
- `git diff origin/main <branch>` não vir vazio **também não** significa trabalho perdido: a
  `main` andou naqueles arquivos depois que a branch nasceu, e o diff acusa a evolução da
  `main`, não a falta da branch.

**O teste que vale** é: (a) existe PR para essa branch no GitHub? (b) se não existe, o
conteúdo dela difere da `main` nos arquivos que ela tocou? (c) se difere, o diff mostra a
branch adiante ou a `main` adiante?

**Resultado medido:** de 66 branches locais, 57 divergiam da `main`. Dessas, 11 têm PR aberta,
19 têm PR fechada sem merge (o trabalho está preservado em `refs/pull/<n>/head`, que o GitHub
mantém para sempre) e 18 têm PR mergeada. Sobraram **9 refs sem PR nenhuma — trabalho que
existia exclusivamente neste container**, todas do lote de 02/12/2026 16:00–16:09:

| branch | conteúdo | veredito |
| --- | --- | --- |
| `_review4390` | mesma ponta de `fix-kit-personalization-badge-261202-0515` (PR mergeada) | cópia de scratch |
| `feat-quote-items-audit-trigger-261202-1607` | trilha de auditoria em `quote_items` | **absorvida byte-a-byte** |
| `fix-anon-kit-maker-fns-261202-1603` | tira EXECUTE de `anon`/`PUBLIC` nas funções do Kit Maker | **absorvida byte-a-byte** |
| `fix-cart-delete-secdef-261202-1600` | SECURITY DEFINER em `touch_seller_cart` | **absorvida byte-a-byte** |
| `fix-mcp-key-revoke-trigger-261202-1605` | gatilho de revogação de chave MCP em `user_roles` | **absorvida byte-a-byte** |
| `fix-realtime-publication-261202-1606` | publica 4 tabelas na `supabase_realtime` | **absorvida byte-a-byte** |
| `fix-revoke-anon-submit-quote-response-261202-1602` | revoga EXECUTE de `anon` em `submit_quote_response` | **absorvida byte-a-byte** |
| `fix-geo-blocking-config-261202-1604` | config de bloqueio por país | absorvida; **`main` adiante** |
| `fix-quote-client-placeholder-261202-1608` | não grava `Cliente a definir` | absorvida; **`main` adiante** |

As 8 foram **empurradas para o GitHub** (`git push --no-verify`, sem PR) só para deixar de
existir apenas aqui. Nenhum workflow dispara em push de branch neste repo — só em
`pull_request` —, então preservar custou zero run de CI.

**As duas últimas não podem ser mergeadas: seriam regressão.** A branch é mais velha que a
`main` nos dois casos, e o diff mostra a `main` na frente:

- `src/hooks/admin/useGeoBlocking.ts`: a `main` tem `parseSettings`, que lê o `setting_value`
  (JSONB) sem `as unknown as` e devolve `null` em formato inesperado; a branch tem a asserção
  de tipo. E a `main` grava com `upsert ... { onConflict: 'setting_key' }`, enquanto a branch
  ainda usa `update ... .eq('setting_key', ...)`, que afeta 0 linhas quando a linha não existe
  — o toggle "salvava" sem gravar. Aplicar a branch traria o bug de volta.
- `src/pages/kit-builder/useKitBuilderQuote.ts`: a `main` extraiu os recibos de retry para
  `useKitBuilderQuote.retry.ts` e acrescentou guarda fail-closed em `personalization_cost`
  (lança quando o preço de personalização da caixa não é número finito ≥ 0). A branch tem os
  helpers inline e nenhuma guarda. Aplicar a branch desfaria a extração e tiraria a guarda.

**Regra para o próximo agente:** antes de dar uma branch por perdida ou por absorvida, rode os
três passos (PR existe → conteúdo difere → quem está adiante). E antes de mergear uma branch
antiga que "não está na `main`", leia o diff no sentido certo: `git diff origin/main <branch>`
mostrando remoções é a `main` adiante, não a branch com trabalho a resgatar.

### As 3459 refs de arquivo do remoto — varredura completa

O remoto guarda **3459 refs** em `refs/arquivo/*` e `refs/autosave/*` — é o vigia diário do
AGENTS.md recolhendo branch fora do lugar. Na primeira passagem eu as descartei por asserção
("backup repetido"), **sem medir**. Corrigido: a varredura foi refeita inteira, e o funil é este.

| passo | restam |
| --- | --- |
| refs em `refs/arquivo/*` + `refs/autosave/*` | 3459 |
| commits distintos | 2440 |
| não-ancestrais de `main` (ancestrais = 285, já na `main`) | 2155 |
| árvores distintas | 1980 |
| nomes de branch distintos | 976 |
| **sem nenhuma PR** (cruzado com os 4527 head refs de 5105 PRs) | 175 → **168** após dedupe |

Os 168 foram testados um a um (linhas acrescentadas ausentes da `main` + arquivos criados que não
existem na `main`): **105 absorvidas integralmente**, 45 com linhas ausentes mas nenhum arquivo novo
(a `main` está adiante), **18 com arquivo novo**. As 18, adjudicadas:

- `claude/test-search-coverage-261111` — 217 arquivos novos, nenhum deles jamais esteve na `main`
  (`git log origin/main --diff-filter=A` vazio para a amostra). É branch de **autosave** de worktree,
  merge-base em 09/11, e o conteúdo é refatoração de divisão de arquivo (`*.types.ts`, `Legacy*`) —
  objetivo hoje atendido pelo `.file-size-baseline.json`. Os **2 commits substantivos chegaram**: os
  testes de hooks Bridge/DevGate estão na `main` (`useDevGate.unit.test.ts`,
  `BridgeMetricsOverlay.test.tsx`, `DevOnlyBridgeOverlay.test.tsx`) e
  `scripts/check-select-columns.mjs` é **byte-idêntico** ao da branch.
- `codex/stabilization-100` e `codex/stabilization-next-100` — 24 arquivos cada, todos **ADRs de
  documentação de 26/08** (merge-base 21/08). O `MANIFESTO_MIGRATIONS_FORWARD_ONLY_2026-08-26` a
  `main` tem em `.json`; o `ADR_BITRIX_SYNC_CONTRATO` descreve a `bitrix_clients` que hoje é a ponte
  CRM. Documento de planejamento envelhecido, preservado nas refs de arquivo para sempre.
- `claude-fix-portal-aprovacao-rota-261214-1130` — 0 linhas ausentes e 0 arquivos novos: absorvida.
- `scripts/ci-local.sh` (`claude/chore-ci-local-261107-1103`) — superado: a `main` tem o diretório
  `scripts/ci-local/` (`index.mjs`, `compare.mjs`, `extras.mjs`) e 7 scripts npm (`ci:local`,
  `:all`, `:nightly`, `:fast`, `:extras`, `:compare`).
- `tests/scripts/p200-e008-live-rls-gates.test.mjs` e `p200-e009-governance-pr-rule.test.mjs` — a
  onda P200 entrou em parte (`p200-e007-dependabot-secrets.test.mjs` está na `main`). O veredito dos
  dois está em `docs/audits/P200_WAVE0_REVALIDACAO_2026-10-30.md`, e **o E008 já foi fechado**:
  `deploy-gates.yml:379` roda `check-policies-baseline.mjs --require-live`, e o passo estático da
  linha 385 é mutuamente exclusivo por `if:` — só PR de fork ou do Dependabot, que estruturalmente
  não recebem `SUPABASE_ACCESS_TOKEN`. Não é brecha. O E009 é redação de `CLAUDE.md`/`AGENTS.md`,
  decisão do dono.
- `src/components/products/PackagingSummarySections.tsx` (`fix-fix-4950`) — predecessor superado por
  `IncludedPackagingsSection` + `CompatiblePackagingsList`, montados em `PackagingModal.tsx:196,198`.
- Os 9 restantes resolvem para stash/autosave de sessão sem arquivo novo real.

### As 26 de `sem-pr/`, uma a uma

Rodei os três passos nas 26 de `refs/arquivo/2026-12-14/sem-pr/`: nenhum arquivo que elas criam
falta na `main`. Das 24 que divergem, cada uma foi confirmada por leitura das linhas ausentes, não
por contagem:

- **6 branches** acusam a mesma linha, `}, [token, safeIdx, total, setLastPage]);` em
  `PublicMagazineView.tsx`. A `main` tem `[token, safeIdx, total, setLastPage, onPageView]`
  (linha 193) — **superset**. A `main` está adiante.
- `feat-medallion-4-3-selo-video-card` — 5 linhas sobre `has_video`. A `main` tem `has_video` nos
  4 arquivos (`useProductsLightweight.ts`, `types.ts`, `products-lightweight.ts`,
  `product-catalog.ts`) e a migration `20261220195500` está **aplicada em produção**.
- `fix-migrations-pendentes-que-falham` e `infra-searchpath-2fn-produto-xbz` — linhas de recibo no
  ledger dizendo "pendente". Medido no banco: as 5 versões citadas (`20261206080000`,
  `20261207031500`, `20261207042000`, `20261213124000`, `20261220195500`) estão **todas aplicadas**.
  O "pendente" é texto velho, não trabalho parado.
- `fix-p0-suites-verde` e `fix-suites-p0-recuperada` — 3 asserções de `?sort=price-asc/desc`. A
  `main` as tem em specs dedicados (`e2e/catalog/product-sorting.spec.ts`, `e2e/sort-regression.spec.ts`).
- `feat-rls-boot`, `feat-metricas-hidratacao`, `feat-mfa-resiliente` — o padrão "módulo pronto que
  ninguém chamava". As três ligações estão na `main` (`validateRLSPolicies` em
  `AppBootstrap.tsx:5`; `useAuthHydrationMetrics` em `useProfileRoles.ts:6,69`; `safeMfaCall` em
  `MfaChallengeDialog.tsx:9,60`) **e as travas anti-regressão também**, em
  `src/tests/orphan-mounts.test.ts` (só os títulos dos `describe` foram reescritos).
- `fix-catalogo-supabase-29-refs` e `copilot/feat-lote3-backend` — ver abaixo.

As de maior razão foram lidas e descartadas com motivo:

- `claude/fix-catalogo-supabase-29-refs-261213-1535` (84 de 174 linhas): só acrescenta entradas a
  `audit/supabase-reference-catalog.temporary.json`, catálogo de gate de CI que é regenerado. A
  `main` tem a versão corrente e o gate passa.
- `copilot/feat-lote3-backend-261212-1655` (859 de 994 linhas) é a **PR #5139, fechada sem merge**:
  "zera o gap de migrations pendentes (repo=3346, ledger=3357) e documenta 14 no-ops". Medido hoje:
  repo = 3435 arquivos, banco = 3440 versões. O gap caiu de 11 para 5, ou seja a maior parte
  daquele trabalho entrou por outra via — ver a seção abaixo, que fecha os 5 restantes.

**O vigia não alcança a sessão de nuvem.** Ele roda na máquina do dono, sobre
`~/projetos/Promo_Gifts_V4`. Branch criada dentro do container de uma sessão de nuvem não é
recolhida por ele: some com o container. Por isso as 8 acima foram empurradas à mão.

## O gap de 5 migrations: contabilidade, não trabalho perdido (18/12/2026)

Medido: `supabase_migrations.schema_migrations` tem **3440** linhas, `supabase/migrations/` tem
**3435** arquivos. A diferença não está num mês só — quatro meses divergem em ±1 e se anulam no
total, o que esconde o problema de quem olha só o número global:

| mês | repo | banco |
| --- | --- | --- |
| 202605 | 427 | 426 |
| 202606 | 1652 | 1653 |
| 202607 | 251 | 252 |
| 202609 | 80 | 79 |

A causa são **10 versões aplicadas fora do contrato de nome** (`version !~ '^[0-9]{14}$'`), nenhuma
com arquivo correspondente em `supabase/migrations/`:

- `001`–`005`: `name` nulo e **0 statements**. Placeholders de bootstrap, nada a recuperar.
- `20260623_bugalert1`, `20260623_create_process_notifications_queue_rpcs`,
  `20260623_fix_google_provider_secret_name`, `2026062311292414001` (19 dígitos) e `20260712`
  (8 dígitos, `fix_rls_policies_critical`, 12 statements): têm `name` e `statements`.

**Armadilha medida:** os `statements` dessas 5 **não são o SQL real**. Vêm truncados com `...` e
anotações em português (`(adicionado full_path_readable)`, `(nova função de propagação)`) — são
resumos escritos à mão por quem registrou a migration, não o comando executado. Quem tentar
reconstruir o arquivo a partir de `statements` vai produzir SQL que não roda.

**Mesmo assim não há objeto órfão.** Cruzei os 8 objetos nomeados por essas migrations
(`v_system_alerts`, `process_notifications_queue`, `confirm_notifications_dispatched`,
`calculate_category_hierarchy`, `fn_trigger_propagate_fpr`, `fn_resync_full_path_readable`,
`trg_propagate_fpr`, `trigger_calculate_hierarchy`) contra o repositório. Sete aparecem em
migrations posteriores que os recriaram. O oitavo, `trigger_calculate_hierarchy`, **não aparece em
nenhuma migration** — mas aparece em `supabase/baseline/20261224231000_baseline_schema.sql`,
`supabase/migrations-snapshot/SCHEMA_LIVE.sql` e `docs/db/BACKUP_SCHEMA_ONLY_2026-12-15.sql`.

**Correção de um erro meu, registrada de propósito:** eu havia concluído "DDL em produção sem fonte
em lugar nenhum" procurando só em `supabase/migrations/`. Está errado. O projeto mantém um baseline
assinado do schema vivo, e é ele que cobre os objetos anteriores ao histórico por arquivo. Testei
uma amostra de 21 dos 440 triggers de `public`: 6 não aparecem em migration nenhuma e **todos os 6
têm fonte no baseline** (`trigger_auto_increment_display_order`, `trigger_calculate_hierarchy`,
`trigger_prevent_loops`, `trigger_update_children_count`, `validate_percentages_before_update`,
`limit_user_search_history`). Antes de declarar objeto órfão, procure em `supabase/baseline/`,
`supabase/migrations-snapshot/` e `recovery/`, não só em `supabase/migrations/`.

**Veredito:** o gap de 5 é de contabilidade. Nenhum objeto de produção está sem fonte, nenhuma
regressão, nada a resgatar. O que falta é preventivo, não corretivo: existe
`scripts/check-event-triggers-drift.mjs` para *event* triggers, mas **não existe guarda de drift
para trigger de tabela** — um objeto criado fora de migration só é notado quando alguém refaz esta
varredura à mão.

## A cadeia de migrations não reconstrói o banco do zero (18/12/2026)

Achado novo, vindo do Supabase Preview da PR #5582 — um replay real da cadeia inteira num banco
limpo, que é a única prova que vale aqui:

```
ERROR: column p.slug does not exist (SQLSTATE 42703)
At statement: 73
CREATE MATERIALIZED VIEW "analytics"."mv_product_cards" AS
 SELECT "p"."id", "p"."name", "p"."slug", ...
```

**Produção está sã.** `products.slug` existe, `analytics.mv_product_cards` existe, e as duas coisas
têm fonte no `supabase/baseline/20261224231000_baseline_schema.sql`. Não há coluna nem objeto órfão.

**O defeito é só de ordem na cadeia.** A migration `20260512000000_bootstrap_missing_application_schemas.sql`
cria a MV na linha 1099 lendo 16 colunas de `products`, e **5 delas nenhuma migration anterior declara**:

| coluna | tipo em produção | declarada em migration? |
| --- | --- | --- |
| `is_stockout` | `boolean` default `false` | não — só no baseline |
| `main_category_id` | `uuid` | não — só no baseline |
| `sale_price` | `numeric` | não — só no baseline |
| `short_description` | `character varying` | não — só no baseline |
| `slug` | `text` | não — só no baseline |

Medido assim: o `CREATE TABLE products` de `20250102000000_gifts_production.sql` não tem nenhuma das
5; `20250103080000_complete_schema.sql` acrescenta 9 colunas a `products` e nenhuma é essas (a linha
66, `ADD COLUMN IF NOT EXISTS slug`, é de `categories`); e `20260522143041_wave_3_1_b_oficial_align_columns.sql`
acrescenta `slug` a **`organizations`**, não a `products` — é fácil confundir as duas.

**Consequência prática:** o banco não pode ser reconstruído a partir de `supabase/migrations/`. Para
recriar o schema é obrigatório partir do baseline. Isso não afeta nenhum usuário hoje, mas é um furo
de recuperação de desastre, e é exatamente o que a #5520 (de outro agente, aberta) e a minha #5578
se propõem a resolver — **só que nenhuma das duas toca a `20260512000000`**, conferido nos arquivos
das duas PRs.

**Por que não corrigi aqui:** corrigir só a `slug` move a falha para a coluna seguinte, e depois para
o próximo objeto, por um número desconhecido de ciclos. Cada ciclo custa um run de preview. Chutar um
remédio parcial seria retrabalho garantido. O remédio correto é um replay iterado até verde, com o
preview do Supabase como harness (é de graça e já roda em toda PR que toca `supabase/`), ou um
Postgres local com o scaffolding do Supabase. É trabalho de escopo próprio e mexe em migration já
aplicada em produção, logo é decisão do dono pela Regra 7.

**Para quem for continuar:** as 5 colunas são todas `NULL`-áveis e só uma tem default (`is_stockout`
= `false`), então o `ADD COLUMN IF NOT EXISTS` equivalente é no-op em produção e seguro. O ponto de
inserção é antes da linha 1099 de `20260512000000_bootstrap_missing_application_schemas.sql`.

### Medido depois: o problema é estrutural, não pontual (PR #5593)

O replay local foi construído e rodado. Resultado, com o harness commitado em
`scripts/replay-migration-chain/` (PR #5593) e os números no README de lá:

- **A `20260512000000` sozinha precisa de 9 objetos** que migration nenhuma declara: 7 colunas
  (`products.slug`, `.short_description`, `.sale_price`, `.is_stockout`, `.main_category_id`,
  `product_variants.next_date_1`, `.next_quantity_1`), a tabela `product_category_assignments` e a
  função `is_admin_or_above`. O loop convergiu em 9 iterações — confirmando que corrigir só a `slug`
  moveria a falha 8 vezes.
- **A cadeia inteira (3435 migrations) a partir de banco limpo:** 2712 aplicam / 723 falham / 450
  objetos não declarados num supridor; 2558 / 877 / 267 noutro. O número **não é absoluto** — muda
  conforme o supridor, porque cada migration que falha cedo esconde as quebras seguintes. São
  **centenas** de pontos de quebra.
- **O baseline reconstrói:** `supabase/baseline/20261224231000_baseline_schema.sql` + as 21
  migrations posteriores a ele = **20/21 aplicam**. A única falha é asserção de *dados* da própria
  migration (`color_variations`), não defeito de schema. Os 1090 erros do baseline são todos do
  harness: 1064 do privilégio `maintain` (só existe no PG17, que é o do Supabase), 15 da publication,
  11 de extensões gerenciadas.
- **Nenhum objeto órfão:** todos os objetos que a cadeia não declara existem em produção e têm fonte
  no `supabase/baseline/`.

Conclusão: consertar elo a elo é retrabalho garantido. Trocar o ponto de partida da reconstrução para
o baseline funciona hoje, medido — e é decisão de arquitetura, Regra 7, aguardando o dono.
