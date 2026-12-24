# Ordem de execução do backlog (fila priorizada)

> Reescrita em 2026-12-02 após revalidar os **63 itens P0** da auditoria de 2026-11-28 contra a
> `main` atual e o banco de produção ao vivo. **A auditoria de 28/11 está desatualizada**: ~25 dos
> 63 P0 já estavam resolvidos. Evidência item a item em [`_achados-2026-12-02.md`](_achados-2026-12-02.md).
> A fila anterior (2026-11-20) está em [`_ordem-2026-11-20.md`](_ordem-2026-11-20.md) — seus 10 itens
> foram reconferidos e o estado de cada um está no fim deste arquivo.
>
> **Os 406 P1 também já foram revalidados** (2026-12-02), mesmo método: 403 linhas P1 reais nos 18
> arquivos de domínio, todas conferidas contra a `main` e o banco vivo, **45 já resolvidas** e
> **232 confirmadas como pendentes** (155 fazíveis sem decisão de negócio, 37 de decisão técnica,
> 38 só do dono, 2 não verificáveis sem painel). Item a item, com evidência e correção proposta, em
> [`_p1-revalidado-2026-12-02.md`](_p1-revalidado-2026-12-02.md). Não refaça essa conferência.

## Em voo — PRs abertas desta sessão, por ordem de merge

A ordem importa: **#4388 destrava as outras**. Com o `Gate 0.5 - Dependency Audit` vermelho, o
`Gate Final - Deploy Ready` (único required check da `main`) reprova em todas.

| ordem | PR | o que é | depois do merge |
|---|---|---|---|
| 1 | #4388 | `minimatch` → `^11.0.8`, `npm audit` zerado | re-rodar os jobs falhos das demais |
| 2 | #4386 | senha E2E vazando em artefato público (P0 #11) | **rotacionar `E2E_*_PASSWORD` e apagar artefatos antigos** |
| 3 | #4383 | vazamento cross-tenant de leitura em 3 tabelas de catálogo | aplicar `version=20261130011644` por `db-apply-migration.yml`, depois baseline de policies |
| 4 | #4384 | preço do orçamento normal validado no servidor (P0 #61) | aplicar `version=20261130013904`; fechar a PR #4254 |
| 5 | #4387 | desconto somado em vez de subtraído no total do kit | aplicar `version=20261202033000` |
| 6 | #4391 | veredito das 3 migrations de set/out 2026 (P0 #28) | aplicar nesta ordem: `20260928213000`, `20260928212000`, `20261202040000` — anotando o instante UTC de cada apply (os rollbacks dependem dele) |
| 7 | #4389 | token do webhook vazando na resposta de erro (10 edges) | deploy por `deploy-edge-functions.yml` cobrindo as 10 funções |
| 8 | #4390 | rótulo contraditório de "personalização concluída" | — |
| 9 | #4385 | guarda da política de Actions + postmortem da CI parada | governança: fica aberta para o dono (regra 10) |
| 10 | #4392 | alerta de job de `pg_cron` falhando ou parado (P0 #44) | governança: fica aberta para o dono (regra 7) |

## Auditoria de migrations (2026-12-04) — nenhuma perda de trabalho de agente

Comparação **de conteúdo** entre o ledger vivo (`supabase_migrations.schema_migrations`, 3080 entradas)
e `supabase/migrations/` da `main` (3182 arquivos), mais leitura de diff das 40 branches `claude/*`:

- **Nenhuma migration de produção ausente da `main`** — não existe banco rodando código não versionado.
- **Verificação arquivo por arquivo das 40 branches `claude/*`** (teste: para cada arquivo alterado, o blob da branch difere do blob da `main`?). Resultado: **nenhuma branch carrega código de aplicação único**. As divergências restantes são:
  - `MIGRATIONS_SYNC_LOG.md` — recibos de quando a migration foi escrita; a `main` já tem os recibos finais. Sem conteúdo a resgatar.
  - `package.json` / `scripts/automation.config.json` (`chore-gestao-produtos`, `fix-deps-eslint`, `feat-guarda-search-path`, `infra-guard-actions-policy`, `feat-alerta-cron-falho`) — base em **v1.25.0** contra a v1.26.0 da `main` e **remoção** de `check:actions-policy`, `check:secdef-search-path` e dos blocos `legacy-actions-policy-guard`/`legacy-secdef-search-path-safety` do config. Regressão.
  - `.security/lint-0029-allowlist.json` (`fix-quote-price-server`, `fix-revoga-sessao`) — a branch **remove** entradas da allowlist que a `main` mantém com justificativa. Regressão.
  - `20261130011644` e `20261202143000` — a `main` está **mais avançada** (traz a trava executável que aborta a aplicação com 72/86 usuários sem vínculo, e o `INSERT` do bucket no lugar do `RAISE`).
  - `feat-quote-status-transitions-guard` (PR #4426) e `infra-p0-40-sem-fallback-prod` (PR #4437) — trabalho desta sessão, ainda aberto.
- As branches `claude/*` que ainda diferem da `main` **não têm código único**: ou já foram entregues
  (arquivo idêntico), ou estão em base antiga e **revertem gates de segurança**
  (`.github/actions-policy.json`, step SECURITY DEFINER search_path, pin do CodeQL, scripts
  `check:actions-policy`/`check:secdef-search-path`). Nada a resgatar.
- **Único trabalho parcial real:** `20261130013904` — filha `20261202134500` aplicada em produção sem
  ela, `update_quote_transactional` chama função inexistente e **editar orçamento falha em silêncio**
  (`SAVE EXCEPTION` engole o `42883`). Correção: aplicar por `db-apply-migration.yml`.
- `update_company_fields` não existe em produção, mas **não é chamada** por `src/**` nem por
  `supabase/functions/**` — sem impacto.
- `20261130011644` segue **deliberadamente** não aplicada: revogaria acesso a 72 de 86 usuários.
- `spot-stock-fast-sync`: 82 falhas em 7 dias por `estoque SPOT no bronze desatualizado
  (ultima escrita 2026-06-23, limite 6h) — feed SPOT (n8n) parado`. O guard funciona; a causa é o
  feed externo, não o código.


## Fila do que falta — código, por risco

1. **P0 #5 — buckets `avatars` e `mockup-assets` públicos.** Medido em 2026-12-02: `avatars` tem
   **0 objetos e 0 perfis** com `avatar_url`, `mockup-assets` tem 4 objetos — **não há backfill a
   fazer** e a exposição hoje é de dado nenhum; o risco é do dia em que alguém subir a primeira
   foto. `avatars`: fechar + guardar o *caminho* (não URL assinada, que expira) e assinar nos 5
   pontos de renderização; a policy não pode ser só do dono porque `useQuoteComments` mostra o
   avatar do autor para o outro lado. `mockup-assets`: é público **por função** (o cliente anônimo
   abre o link de aprovação) — fechar exige a edge assinar para o anônimo. Detalhe em
   `_achados-2026-12-02.md`.
2. **P0 #2 — MFA não é exigida pelo servidor.** 0 policies com `aal2`; `requireAal2` existe e só 2
   de 114 edges o usam. **Bloqueado pela decisão #10 do dono** (período de graça) — exigir `aal2`
   hoje tranca quem não tem MFA.
3. **P0 #40 — CI/E2E contra o banco de PRODUÇÃO.** 24 fallbacks em 16 workflows. **Em
   `pull_request` não é escrita**: `e2e-quotes.yml:271-273` usa `E2E_MOCK_AUTH=1` e a chave anônima,
   por decisão documentada. O risco real está em `push`/`dispatch`, com credenciais de usuário E2E
   reais contra produção — origem das 56 contas de teste em produção (P0 #7). **Depende de o dono
   criar o projeto de staging.**
4. **P0 #38 — RESOLVIDO em 04/12.** Porteiro implementado: `vercel.json` passou a ter
   `ignoreCommand` apontando para `scripts/check-vercel-promotion-gate.mjs`, que libera a promoção
   só quando o check run `Gate Final - Deploy Ready` está `success` no commit exato que a Vercel
   constrói. Preview (`branch != main`), commit sem run do `deploy-gates.yml` e execução sem SHA
   continuam construindo; falha de rede sai 75 e não libera. `GATE_VERCEL_FORCE=deploy|skip` é o
   escape operacional para rollback de emergência. Cobertura: `scripts/check-vercel-promotion-gate.unit.mjs`
   (7 casos). **Pendência do dono:** cadastrar `GITHUB_TOKEN` (somente leitura em Actions/Checks)
   nas variáveis do projeto na Vercel. Até lá o `ignoreCommand` sai 75 e a Vercel **não publica**
   — é o efeito desejado de "fechar antes de abrir": o deploy para em vez de passar sem gate.
   Publicação emergencial enquanto o token não existe: `GATE_VERCEL_FORCE=deploy`.
5. **P0 #44 (resto) — raspagem de site XBZ/Só Marcas falhando em massa** (10.361 + 1.289 linhas em
   `site_status='failed'`, `site_scraped_at` parado em 2026-07-30) e **badge de frescor de estoque**
   usando a idade do bronze, não `pv.last_sync_at` (que hoje mente: carimbo de 01/12 sobre números
   de 23/06).
6. **P0 #63 — 15 specs E2E P0 travados.** **Não há caminho curto:** pôr o `data-testid` no alerta
   global existente não satisfaz spec nenhuma, porque `GlobalOfflineAlert` é puramente
   `navigator.onLine` e não dispara em 503 de edge. 4 specs exigem a experiência de degradação de
   verdade; ~5 podem passar hoje via `[data-sonner-toast]` (que o app já usa) **se** rodadas antes
   de desmarcar o `skip`; 4 são casca vazia e pedem teste de integração. Detalhe em
   `_achados-2026-12-02.md`.
7. **P0 #47 — backup externo de dados inexistente** (`pg_dump` → bucket + restore de validação). **Implementado em 2026-12-10**, PR aberta para o dono aprovar (toca `.github/workflows/`, governança AGENTS.md regra 7): `.github/workflows/db-data-backup.yml`, semanal + dispatch, dump via os secrets `PG*` já existentes, restore de validação num Postgres efêmero no próprio job, artifact (nunca git — repo público), checksum SHA256. Detalhe em `docs/db/BACKUP_STATUS.md` item 5.
8. **P0 #3/#20 — proposta 5 do plano mockup**: arquivar 4 tabelas como `zz_arquivado_*`.
9. **P0 #41 (resto) — 3 `it.todo`** que exigem feature nova (retry com backoff, `retry_queue`,
   idempotência por `quote_id`).

## Esperando você (não é código)

1. **Alçada de desconto (P0 #56).** Hoje **10 vendedores que não são supervisores já descontam
   sozinhos** até o teto próprio (6 com 10%, 4 com 5%); os outros 72 estão em `0.00` e mandam todo
   desconto para aprovação. As regras escritas dizem 15% livre / 15–30% gerente / >30% PO. Qual
   vale? Detalhe e os três caminhos em `_achados-2026-12-02.md`.
2. **Kit Maker: múltiplo de venda, prazo e desconto por quantidade (P0 #52).** Regra do sistema ou
   acerto manual do vendedor?
3. **`20261013180500`** dropa 14 tabelas de backup. Reconferido em 2026-12-02: as 14 ainda existem,
   somam **18,6 MB / ~113 mil linhas**, com **0 FKs** e **0 views** dependentes. Apagar, ou marcar
   como legado? As outras duas migrations da mesma leva já têm veredito medido e **não devem ser
   aplicadas** — `20261022100011` derrubaria um índice com 3.501 varreduras. Tudo em
   [`_decisao-3-migrations-destrutivas-2026-12-02.md`](_decisao-3-migrations-destrutivas-2026-12-02.md).
4. **Quem pôs a política de Actions em `local_only`** em 2026-12-01 (audit log do GitHub). Se foi
   automação, vai repetir e a CI para de novo.
5. **Rotações pendentes** (P0 #6, #13, #14, #18, #22, #23, #24) e **visibilidade do repositório**
   (P0 #8, #16, #17) — o repo é público e o `secret_scanning_validity_checks` está desligado.
6. **PITR/backup do banco nunca confirmado** (P0 #35, #45): os 4 checkboxes de
   `docs/db/BACKUP_STATUS.md` seguem vazios.
7. **Ruleset da `main` sem porteiro real** (P0 #37, #39): `required_approving_review_count: 0` e
   `bypass_actors` com `RepositoryRole` em `pull_request`.

## A fila de 2026-11-20, reconferida

| item antigo | estado em 2026-12-02 |
|---|---|
| RP-030 links públicos mortos | fechado (já estava) |
| CD-058 LGPD `anonymize-user` | fechado no código; só falta a prova E2E (P0 #19, não verificável sem sandbox) |
| KMM-075 filtro "Publicados" do Kit Maker | segue aguardando a decisão D7 do dono |
| KM2-096/099 `maxWeight` + `weight_g=0` | segue aguardando a decisão D1 do dono |
| RP-021/042-044 dados simulados como reais | **não reconferido nesta sessão** — fora dos 63 P0 |
| KM2-135 preço servidor + pedido mínimo | **fechado**: `fn_kit_quote_assert_server_price` + mínimo dentro de `create_kit_quote_transactional` (P0 #54) |
| CD-042 painel EMA em `/estoque` | **não reconferido nesta sessão** — fora dos 63 P0 |
| RP-016 Bitrix | **não reconferido nesta sessão** — fora dos 63 P0 |
| MG-003 PDF revista servidor | **não reconferido nesta sessão** — fora dos 63 P0 |
| CD-043..053 órfãos | **não reconferido nesta sessão** — fora dos 63 P0 |
