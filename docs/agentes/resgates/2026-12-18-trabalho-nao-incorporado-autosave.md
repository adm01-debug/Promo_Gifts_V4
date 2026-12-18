# Trabalho de agente nao incorporado — 18/12/2026

Varredura do espelho `refs/autosave/**` (667 refs) contra a `main` em
`3f416bd129`. Objetivo: nenhum trabalho de agente e descartado sem
julgamento explicito.

## Metodo

1. `git fetch origin '+refs/autosave/branches/*:refs/remotes/as/*'` (214 branches).
2. Para cada ref: `git rev-list --count --cherry-pick --right-only main...ref`.
   `--cherry-pick` descarta commit equivalente de patch, entao o numero e o
   trabalho que **nao** esta na main nem como squash.
3. Cruzamento com as 2.000 PRs (abertas e fechadas) do repositorio.
4. Para os arquivos ausentes da main: busca de **cada simbolo exportado**
   em indice de 139.854 identificadores da main.

## Resultado

| medida | valor |
|---|---|
| branches no espelho `autosave` | 214 |
| com trabalho nao incorporado a main | **135** |
| dessas, **sem nenhuma PR** (aberta ou fechada) | **98** |
| arquivos tocados pelos 19 lotes `salvo-local/orfaos-*` | 439 |
| arquivos desses lotes que **nao existem** na main | **6** |

## Os 6 arquivos ausentes, um a um

| arquivo | veredicto | evidencia |
|---|---|---|
| `src/lib/personalization/repositories/technique.repository.ts` | **rejeitado por seguranca** | chama `https://api.promobrindes.com.br/gravacao` **do navegador** com `VITE_GRAVACAO_API_KEY`, que nao existe na main. Todo acesso externo passa por `external-db-bridge`. Ressuscitar coloca chave de API no bundle. Julgado em `docs/agentes/resgates/2026-11-18-correcao-do-inventario.md:215` |
| `src/components/auth/SupabaseConnectionDebug.tsx` | **superado** | a main tem `src/pages/admin/AdminConexoesStatusPage.tsx`, que faz o mesmo diagnostico (env, chave vazia, conexao por integracao) dentro de tela admin com rota e permissao |
| `supabase/functions/crm-db-bridge/ownership.ts` | **superado** | `query-policy.ts` reimplementou as regras de ownership e **cita o arquivo antigo pelo nome** em `:341`. A main nao tem nenhum `owner_id` (o bug original) e usa `user_id`/`vendedor_id` |
| `supabase/baseline/20261015140000_ledger_versions.json` | **obsoleto** | registro de versao de um baseline de 15/10; baseline e regenerado, nao versionado por copia |
| `e2e/routes/public/colecao-publica.spec.ts` | **trabalho real, nunca ligado** | veja abaixo |
| `e2e/routes/public/comparar-publica.spec.ts` | **trabalho real, nunca ligado** | veja abaixo |

## A funcionalidade que o roadmap declara entregue e nao existe

`.lovable/memory/features/collections-roadmap.md` afirma **"Onda P3 — Ativacao
Comercial ✅"**, com estes itens. Medicao item a item na main:

| item declarado | estado real |
|---|---|
| colunas `share_token`, `share_expires_at`, `is_public`, `client_id` em `collections` | **existe** (39 migrations citam `share_token`) |
| tabela `collection_item_reactions` + RLS publica | **existe** |
| `CollectionPresentationLauncher` | **existe** |
| hook de compartilhamento | **parcial**: `useCollections.ts` le e grava `shareToken`/`isPublic` (`:41-43`, `:371-373`), mas **nenhuma tela grava esses campos** — nao ha UI de "Compartilhar publicamente" |
| **`PublicCollectionPage` em `/colecao-publica/:token`** | **nao existe** — a pagina nao esta na arvore e a rota nao esta em `src/routes/public-routes.tsx` |
| **edge `collections-public-react`** | **nao existe** — sem pasta em `supabase/functions/` |

Sem a pagina e a edge, `share_token` nunca e gerado pela UI e um link
compartilhado cai em pagina nao encontrada. **A Onda P3 esta pela metade e
marcada como concluida.**

O mesmo vale para a spec irma: `e2e/routes/public/colecao-publica.spec.ts` e
`comparar-publica.spec.ts` apontam para `collections-public-react` e
`comparisons-public-react`, edges que **nao existem**. As specs ficaram no
espelho de backup e nunca foram ligadas a CI nenhuma.

## Rotas publicas declaradas e nao implementadas

`src/routes/public-routes.tsx` implementa 3 rotas por token:
`/revista-publica/:token`, `/aprovar/:token` e `/aprovacao/:token`.

Fora disso, tres especificacoes de rota publica existem **so em documento**:

| rota | onde esta declarada | existe pagina? | existe edge? |
|---|---|---|---|
| `/approve/:token` | `e2e/routes/public/approve.spec.ts` | nao (a viva e `/aprovacao/:token`) | nao (a viva e outra) |
| `/kit/:token` | `e2e/routes/public/kit-publico.spec.ts` | **nao** | **nao** (`kit-public`) |
| `/dossie/:token` | `e2e/routes/public/dossie.spec.ts` | **nao** | **nao** (`bi-share-dossier`) |

`src/lib/rbac/route-matrix.public.ts` lista `/kit/:token` e `/dossie/:token`
como rotas publicas, mas **nenhum arquivo importa essa matriz** — ela e orfa
desde a #5010 (registrado em `2026-12-17-varredura-orfaos-src.md:226`). A
matriz viva, `route-matrix.ts`, tem so `/aprovar/:token` e `/aprovacao/:token`.

Nenhum workflow roda `e2e/routes/public/**`, por isso as specs nunca acusaram
a ausencia.

## Conclusao

Nenhum trabalho **vivo** se perdeu: dos 6 arquivos ausentes, 4 estao superados
ou sao inaceitaveis por seguranca. Os outros 2 (e as 3 rotas) apontam para
**funcionalidade planejada e nunca implementada** — Colecao publica,
Comparador publico, Kit publico e Dossie publico. Sao features de ativacao
comercial, nao defeitos; cada uma precisa de pagina, rota, edge function e
entrada na UI.
