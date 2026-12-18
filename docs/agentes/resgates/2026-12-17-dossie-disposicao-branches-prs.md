# Dossiê de disposição — 61 branches e 42 PRs abertas

Gerado em 2026-12-17 por auditoria byte a byte. `main` em `11506a83d`.

Regra aplicada (ordem do dono): **só se apaga branch ou PR cujo conteúdo esteja provado
na `main`, ou provado obsoleto**. Prova = diff/hash de arquivo, consulta ao banco de
produção ou leitura do código vivo que substituiu. Nada foi apagado por esta auditoria.

## 1. Resultado em uma linha

Nenhuma das 61 branches está idêntica à `main`: **todas têm ao menos 1 commit à frente**.
Portanto nenhuma pode ser apagada por critério de commit — só por conteúdo. Abaixo, a prova
de cada uma. **Uma feature de 864 linhas estava perdida e foi recuperada** (seção 5).

## 2. Infraestrutura — nunca apagar

| Branch | Função |
|---|---|
| `main` | produção |
| `contexto` | contexto gerado a cada 10 min (`docs/contexto/00-INDEX.md`) |
| `gh-pages` | publicação de páginas |
| `computador_local` | espelho da máquina do dono |

## 3. Branches de bot — manutenção auto-renovável, não é trabalho perdido

| Branch | PR | Situação |
|---|---|---|
| `bot/schema-snapshot` | 5472 | snapshot semanal 2026-W51, 11 arquivos, 35 commits atrás. Se apagar, o bot refaz. |
| `chore/ratchet-lower-20261215-0551` | 5450 | ratchet de baselines de bundle, 1 arquivo, 37 atrás. Idem. |
| `dependabot/.../upload-sarif-4.39.6` | 5436 | bump 4.39.5 → 4.39.6, 1 linha. Válida; mergear ou deixar o dependabot renovar. |
| `release-please--branches--main--components--gifts-store` | 5432 | release 1.30.0, 4 arquivos. |
| `release-please--...--release-notes` | **sem PR** | auxiliar do release-please, 217 commits atrás. Única branch sem PR; é interna do bot. |

## 4. Os 19 recibos E15 — consolidados, apagar só depois do merge

Branches `e15-receipt-*` e PRs #5478, #5479, #5482, #5483, #5488, #5490, #5492, #5493,
#5497, #5500, #5501, #5504, #5505, #5507, #5509, #5513, #5515, #5516, #5531.

Cada uma acrescenta **uma linha** ao `supabase/MIGRATIONS_SYNC_LOG.md`. Entre si elas
conflitam (mesma região do arquivo), por isso nenhuma mergeava sozinha.

Prova de que as 19 versões já estão aplicadas em produção: as 19 constam de
`supabase_migrations.schema_migrations` no banco `doufsxqlfjyuvxuezpln` (19/19 conferidas).

A PR **#5539** consolida as 19 linhas de uma vez e troca as 2 linhas que diziam `pendente`
(`20261225120000`, `20261225200000`) pelo recibo real — com **hash idêntico** ao da linha
antiga, sem perda. **Depois que a #5539 mergear**, as 19 PRs e as 19 branches podem ser
fechadas como incorporadas. Antes disso, não.

## 5. Trabalho que estava perdido e foi recuperado

### 5.1 Foto da área de gravação — 864 linhas fora da `main`

As PRs **#5523** e **#5530** foram mergeadas com `base` apontando para a própria branch
`claude/feat-foto-area-gravacao-spot-261216-1810`, **não para `main`**. Depois a #5521
(branch → `main`) foi fechada como "Superseded pela #5523". Só a parte de banco entrou na
`main` (#5522, migration `20261226070000`). As 864 linhas de front-end nunca chegaram lá.

Evidência: `pulls/5523 → .base.ref = claude/feat-foto-area-gravacao-spot-261216-1810`;
`git log origin/main --grep='foto da área de gravação' -i` → vazio;
`git diff --stat origin/main..origin/<branch>` → 16 arquivos, +864.

Recuperado na PR **#5537**. Conteúdo trazido por `git merge --squash` da branch original
("Automatic merge went well", 0 conflito). 16 arquivos, +864/−63.

Dados que a feature consome, conferidos em produção: **11.947** fotos de área ativas
(`cloudflare_image_id like 'spot-pa-%'`) em **821** produtos; **3.804** posições com
`area_image`. Não é feature vazia.

`claude/feat-foto-area-gravacao-spot-261216-1810` **só pode ser apagada depois do merge da
#5537**.

### 5.2 Teste LIVE que destravava o gate de cobertura

`npm run check:edge-live-coverage` **falha na `main`**: 1 edge function sem teste LIVE
(`ci-vitality-monitor`). O arquivo existia na branch da #5467 (fechada sem merge).
Recuperado na PR **#5540**; o shim gerado por `scripts/gen-edge-live-tests.mjs` é
**byte-idêntico** ao da #5467. Depois: 115/115.

### 5.3 Prefetch apontando para a tela errada

`src/lib/routePrefetch.ts` mandava `/admin/conexoes` pré-carregar
`AdminConexoesStatusPage`. Corrigido na PR **#5542**, com teste que tranca o mapeamento.

## 6. As 14 branches órfãs (PR fechada sem merge) — disposição provada

| Branch | PR | Prova | Pode apagar? |
|---|---|---|---|
| `claude/fix-spot-janela-harvest-261215-1400` | 5453 | conteúdo está na **#5518** (aberta) | só após merge da #5518 |
| `claude/fix-rotinas-que-falham-261215-1539` | 5465 | conteúdo está na **#5518** | só após merge da #5518 |
| `claude/fix-password-reset-policy-aberta-261215-1800` | 5459 | conteúdo está na **#5518** | só após merge da #5518 |
| `copilot/fix-products-slug-replay-261215-1900` | 5447 | conteúdo está na **#5518** | só após merge da #5518 |
| `claude/fix-policies-baseline-drift-261221-1200` | 5461 | levada para a #5459 → **#5518** | só após merge da #5518 |
| `copilot/feat-receptor-barramento-261215-1414` | 5458 | **24 de 25 arquivos byte-idênticos** aos da #5519; só `MIGRATIONS_SYNC_LOG.md` difere e `comm -23` mostrou 0 linhas exclusivas do copilot | só após merge da #5519 ou #5520 |
| `claude/feat-migrations-bootstrap-idempotente-261214-2000` | 5445 | os 45 arquivos são **subconjunto exato** dos 70 da #5520 | só após merge da #5520 |
| `claude/feat-foto-area-gravacao-spot-261216-1810` | 5521 | fechada por engano; recuperada na **#5537** (seção 5.1) | só após merge da #5537 |
| `claude/fix-gate-1-261215-1945` | 5467 | quase tudo já na `main`; sobrava `tests/edge-functions/live/ci-vitality-monitor.test.ts`, recuperado na **#5540** | só após merge da #5540 |
| `claude/fix-baseline-policies-main-261215-2200` | 5469 | já na `main` byte a byte (hash `b2a1f231bb`, 1142 policies) | **sim** |
| `claude/fix-ledger-allowlist-revista-150000-261215-1700` | 5455 | `20261223150000` presente na allowlist em `origin/main:scripts/migration-ledger-remote-only-allowlist.json` | **sim** |
| `claude/fix-ledger-parity-150000-261215-2100` | 5468 | idem | **sim** |
| `claude/fix-semver-alerta-261215-2105` | 5474 | substituída pela #5475, já mergeada | **sim** |
| `claude/fix-grant-stock-authenticated-261215-2310` | 5477 | **NÃO INCORPORAR.** Decisão do dono de 16/12: custo e credencial de fornecedor não vão para `authenticated`. Cópia preservada em `arquivo/20261216/pr-5477` | manter a cópia; branch pode ir |

## 7. PRs abertas de trabalho — todas analisadas, nenhuma descartável

| PR | O que entrega | Estado |
|---|---|---|
| 5518 | 3 rotinas agendadas que falham 100% + leitura SPOT que estoura por timeout | **P0 vivo** |
| 5519 | receptor do barramento de eventos (25 arquivos) | ok — é subconjunto da #5520 |
| 5520 | superset da #5519 + bootstrap idempotente + recibos (70 arquivos) | ok |
| 5524 | `docker logout` no Gate 2.5 | ok |
| 5525 | `rankOf` local sombreava o SSOT → **recursão infinita** em `authorize()` | **P0 vivo** |
| 5526 | liga `VolumeIndicator` ao preview do kit | ok |
| 5528 | liga 10 suítes SQL ao gate de deploy | ok |
| 5529 | fotos de área em 500 px + 81 que faltavam | ok |
| 5532 | item de menu Badges de Inteligência (rota existia sem link) | ok |
| 5533 | link para a tela de status de conexões (rota existia sem link) | ok |
| 5534 | relatório da varredura de órfãos em `src` | ok |
| 5535 | tela do orçamento usa os módulos extraídos | ok |
| 5536 | medida da gravação volta a acompanhar o digitado ao trocar de técnica | **bug de preço** |
| 5537 | recupera a foto da área de gravação (seção 5.1) | **recuperação** |
| 5538 | 6 pais passam a usar as extrações idênticas | ok |
| 5539 | consolida os 19 recibos E15 | ok |
| 5540 | teste LIVE da `ci-vitality-monitor` (seção 5.2) | **destrava gate** |
| 5541 | apaga 49 módulos órfãos sem consumidor | ok — auditado, seção 8 |
| 5542 | prefetch da tela de Conexões (seção 5.3) | ok |

### 7.1 Sobreposição entre PRs de agentes diferentes

- **#5537 × #5538** tocam o mesmo arquivo `src/pages/products/ProductDetail.tsx`, mas em
  regiões diferentes: a #5538 mexe nas linhas 72 e 157-209, a #5537 na 424. **Sem
  sobreposição de hunk** — as duas aplicam limpo em qualquer ordem.
- **#5538 × #5541**: a #5538 liga `src/lib/rbac/route-matrix.types.ts` (com ponto); a #5541
  apaga `src/lib/rbac/route-matrix-types.ts` (com hífen). São **arquivos diferentes**, ambos
  presentes na árvore. Sem conflito.

## 8. Auditoria da limpeza de órfãos (#5541) — 49 módulos

Conferido um a um antes de qualquer merge, porque apagar é irreversível:

- **Nenhuma colisão** com as PRs #5537 e #5542: os imports de `ProductDetail.tsx`
  (`@/components/common/EmptyState`, `ScrollToTopButton`, `@/components/layout/SkeletonLoaders`)
  **não estão** na lista de remoção.
- **Barris removidos têm 0 importadores**: `@/components/products`, `@/types`,
  `@/components/ui`, `@/hooks/simulator`, `@/components/layout` → 0 imports cada.
  `@/hooks/common` tem 34 imports mas o arquivo é **modificado**, não removido, e `useOrgData`
  (único export retirado) não é importado por ninguém.
- **`novelty-core.ts` (361 linhas) é duplicata verificada.** O cabeçalho diz "importado apenas
  por useNovelties.ts", mas `useNovelties.ts` passou a importar de `useNovelties.helpers.ts`.
  As 10 funções e constantes (`applyNoveltyPredicate`, `enrichNovelties`, `toNovelty`,
  `sortNovelties`, `NOVELTY_SELECT`…) estão **todas** nos helpers, e o FIX P0 da auditoria de
  Novidades de 2026-06-18 — "a fonte da verdade é a PIPELINE do banco (`is_new`/
  `novelty_detected_at`/`novelty_expires_at`), não `created_at + 30d`, que ocultava ~16% das
  novidades reais" — está preservado em `useNovelties.helpers.ts:15-19`. Apagar não perde o fix.
- **`design-policy.ts`** aparece só como string numa lista `SKIP_FILES` de
  `SidebarMobileRegression.test.ts`, que varre o disco dinamicamente. Remover **não quebra** o teste.
- **`useProductPackagingSummary.ts`** é consumido só pelo próprio teste; o comentário em
  `PackagingModal.summary.test.tsx:6` registra que "o modal passou a montar
  `IncludedPackagingsSection`" — obsolescência documentada.
- **`route-matrix-types.ts`** e **`route-matrix.public.ts`**: nenhum importador vivo;
  `grep -rn RBAC_PUBLIC_ROUTES` acha só a própria declaração, e a matriz viva
  (`route-matrix.ts:59`) já traz `/aprovar/:token`.

Conclusão: a #5541 é segura.

## 8.1 As 54 PRs fechadas SEM merge — todas prestadas

Examinei as 300 PRs fechadas mais recentes: **54 foram fechadas sem merge**.

- **14 ainda têm branch viva** no remoto — são exatamente as da seção 6. A lista
  bate com a do coordenador, sem sobra nem falta.
- **40 tiveram a branch apagada.** O conteúdo delas continua alcançável por
  `refs/pull/<n>/head`, então conferi: **nenhuma das 40 adicionou arquivo que não
  exista hoje na `main`** (varri os `status=added` de cada uma contra
  `contents/<arquivo>?ref=main`). Nenhum arquivo novo se perdeu.
- Dessas 40, **16 eram `feat:`** — o risco real de feature perdida. Cada uma tem
  disposição escrita na própria PR, nomeando a sucessora: #5419→#5433,
  #5399/#5412→#5421/#5419, #5396→#5395 (commit `71b56104b8`), #5216→#5241
  (cherry-pick `a2e0931195`), #5042 e #5072 com "prova de absorção" arquivo a
  arquivo, e o lote #5233/#5237/#5228/#5240/#5231/#5238/#5247/#5250/#5252
  fechado porque o diff contra a `main` atual tinha ~800 **deleções** — mergeá-lo
  reverteria código já em produção; o conteúdo foi refeito limpo.
- **Não aceitei o comentário como prova.** Conferi a #5216 por conta própria
  ("duas telas estavam inacessíveis"): `QuotesListPage.tsx:172` tem o
  `navigate('/orcamentos/kanban')`, `quote-routes.tsx:27` registra a rota,
  `route-matrix.ts:914` e `routePrefetch.ts:20` a conhecem, e
  `orphan-mounts.test.ts:268-283` tranca o botão e a volta para Lista e
  Dashboard. A feature está viva na `main`. O comentário era verdadeiro.

Desvio registrado, não corrigido: a #5396 anota que o `SELECT` de `has_video`
ficou condicional à sessão porque `anon` não tem grant nessa coluna de
`v_products_public` — mesmo padrão da regra de informação restrita.

## 8.2 Mocks, TODO e stub — varredura

O dono pediu atenção a "dados mock relacionados a funcionalidades". Resultado:

- **Zero** marcadores `TODO`/`FIXME`/`HACK`/`XXX` reais em `src/` fora de teste
  (o baseline `.todo-baseline.json` de 09/11 registrava 6; hoje são 0).
- **Zero** nas edge functions do repo. O único casamento textual é a palavra
  portuguesa "TODO request" em prosa de comentário (`log-login-attempt`).
- `supabase/functions/mcp-query` tem 21 linhas porque é **lápide intencional**:
  descomissionada em 05/09/2026 por ser `verify_jwt=false` + SQL arbitrário +
  CORS `*`, devolve `410 Gone` e está declarada assim em
  `_shared/edge-authz-manifest.ts:173`.
- `src/data/mockData.ts` é intencional e marcado "Não apagar (regra do dono)"
  nas linhas 16-19.

Ou seja: não há funcionalidade meio-feita escondida atrás de mock ou TODO.

## 8.3 Deploy de produção — conferido

`AGENTS.md` diz "merge em `main` = produção (deploy Vercel)", e o status do
commit mostra `Vercel — Canceled by Ignored Build Step`, o que parece deploy
cancelado. **Não é.** O `vercel.json` usa `ignoreCommand:
scripts/check-vercel-promotion-gate.mjs`, que só promove quando o
`Gate Final - Deploy Ready` daquele commit exato terminou em `success` — de
propósito, porque o required check barra o merge, não o deploy de um commit que
já chegou na `main` (revert, push de bot, merge direto).

O deploy de produção do HEAD da `main` (`11506a83d`, merge da #5527) **existe e
está `success`**: deployment `8619194193`, de 2026-12-17T01:43:41Z. Produção está
com o código da `main`.

A API da Vercel (`api.vercel.com`) responde `403 invalidToken` nesta sessão, então
a conferência foi feita pela API de deployments do GitHub, que é a mesma fonte
que a integração nativa alimenta.

## 8.4 Tela de Colaboradores: quebrada em três pontos (achado novo)

Conferi as **178 RPCs** que o código chama (133 do front, 51 das edge functions)
contra o `pg_proc` do banco canônico: **176 existem**. A única ausente é
`promo_colaboradores_publicos` — e ela é de propósito de outro projeto. Puxando o
fio, a funcionalidade está quebrada em três pontos, todos verificados:

1. **A função nunca foi criada no banco do DP.** O próprio
   `supabase/MIGRATIONS_SYNC_LOG.md:3250` registra a versão `20261206140000`
   (`20261206140000_dp_promo_colaboradores_publicos.sql`, que existe no repo) como
   **"pendente — aplicar no banco do Departamento Pessoal (`frjbfeamybqsejlvmqbl`)"**.
   Consultando o banco do DP pelo MCP: 482 funções em `public` e **nenhuma com
   prefixo `promo%`** (só `colaboradores_leitura` e `colaboradores_publicar_evento`).
   Ressalva honesta: não consegui provar que o MCP do DP aponta exatamente para
   `frjbfeamybqsejlvmqbl` — mas o log do repo e a consulta dizem a mesma coisa.
2. **O script de aplicação citado no log não existe.**
   `scripts/apply-dp-promo-colaboradores.mjs` **não está no repo**. O
   `db-apply-migration.yml` não serve: ele aplica no banco do Gifts, e o próprio log
   diz que esse arquivo "é o registro versionado, não um DDL do Gifts". Dispará-lo
   criaria a função no banco errado.
3. **A edge function `dp-colaboradores-bridge` nunca foi deployada** (seção 9,
   item 1). Sem ela, `invokeEdge` falha antes de chegar ao DP.

Impacto no usuário, confirmado no código: `/admin/colaboradores` está roteada
(`admin-routes.tsx:101`), está na matriz RBAC (`route-matrix.ts:249`) e **está
linkada no menu admin** (`adminGroup.ts:74`) — ou seja, o usuário clica. O hook
lança erro com `retry: false` e a página trata o estado de erro, então não quebra
a aplicação; mostra erro e nunca recebe dado. Além disso `UserTable.tsx:150` usa o
mesmo hook com `= []` como padrão: a tela de usuários mostra cargo e departamento
vazios **em silêncio**, sem erro visível.

É trabalho parcial de outro agente com tela, hook, edge function e migration
escritos e nenhuma das três pontas ligada. Para terminar faltam três decisões do
dono: aplicar a função no banco do DP (projeto de outra equipe, fora do
`db-apply-migration.yml`), deployar a edge function, e confirmar os segredos
`EXTERNAL_DP_URL` / `EXTERNAL_DP_SERVICE_ROLE_KEY`.

## 9. O que esta auditoria encontrou e ainda NÃO está resolvido

1. **9 edge functions estão no repo e nunca foram deployadas** — features mergeadas e inertes
   em produção: `freight-quote`, `run-workflow`, `dp-colaboradores-bridge`,
   `notify-quote-client-response`, `app-vitals-ingest`, `cart-concurrency`, `cart-limit`,
   `cart-rls`, `ci-vitality-monitor`. Prova: as 111 funções ACTIVE do projeto não incluem
   nenhuma das 9, e `get_edge_function("freight-quote")` responde
   `NotFoundException: Function not found`.

   Cruzei as **65** chamadas de edge function do front (`invokeEdge` e `functions.invoke`,
   varredura multilinha — a de uma linha só perdia as que têm genérico ou quebra de linha)
   contra as 111 em produção. **Quatro** dessas 9 têm chamador vivo e portanto são
   funcionalidade quebrada agora:

   | Edge function | Chamador | Efeito no usuário |
   |---|---|---|
   | `freight-quote` | `freightQuoteService.ts:92` | cotação de frete com transportadora não responde |
   | `run-workflow` | `useWorkflows.ts:259` | workflows de `/admin` persistem mas não executam |
   | `dp-colaboradores-bridge` | `useDpColaboradores.ts:28` | `/admin/colaboradores` sem dado (seção 8.4) |
   | `app-vitals-ingest` | `vitalsIngest.ts:77` | telemetria de web vitals se perde |

   As outras cinco não têm chamador no front: `cart-concurrency`, `cart-limit` e `cart-rls`
   só aparecem em teste, `ci-vitality-monitor` só no cron 765, e
   `notify-quote-client-response` em nenhum lugar do front.

   Deploy só por `deploy-edge-functions.yml`, uma por vez — e esse workflow **tem** job
   `approve` com `environment: production` (linha 197), ao contrário do
   `db-apply-migration.yml`, cujo gate foi removido em 14/11/2026 por decisão do dono para
   que agentes apliquem migration sem clique humano. Ou seja: migration o agente aplica;
   deploy de edge function depende de aprovação do dono.
2. **`xbz-image-uploader` está em produção sem código no repo** (v17, ACTIVE): é um stub
   `not_implemented` que aponta para `xbz_image_import_staging`, **tabela que não existe**, e
   nenhum cron o chama. Superado por `fn_xbz_run_image_cycle` (cron 327). Obsoleto.
3. **16 policies em tabela viva ainda reavaliam `auth.uid()` por linha** — resto do
   ADV-PERF-001. Tabelas: `order_items` (4), `user_roles` (4), `user_ip_allowlist` (2),
   `admin_audit_log`, `ai_workflows`, `consent_logs`, `crm_callback_events`, `quote_history`,
   `user_favorites`. De 1119 policies em `public`, 656 usam a função e 16 ainda a usam crua.
4. **`cron.job` 765 (`ci-vitality-monitor`) falhou 76 de 76 execuções** desde 2026-12-13:
   `ERROR: Nome de secret nao autorizado: CI_VITALITY_SECRET`. O segredo existe no vault; falta
   a allowlist de `get_edge_function_secret`, que vem na #5518.
5. **`linter` vermelho no HEAD da `main`** — pré-existente, não investigado por esta auditoria.
6. **Fila do GitHub Actions com 53 runs e 1 runner.** Nenhuma PR consegue fechar o
   `Gate Final - Deploy Ready`, o único check obrigatório do ruleset da `main`. Não é falha de
   código nem aprovação de environment (`/pending_deployments` → `[]`): é falta de runner.

## 10. Divergência de configuração registrada

`.github/required-checks.json` lista 3 checks obrigatórios (Gate Final, CodeQL, Gitleaks), mas
o ruleset vivo da `main` exige **só** `Gate Final - Deploy Ready`, com
`strict_required_status_checks_policy: false`. Registrado, não alterado — mexer em
`.github/**` é governança (Git 10).
