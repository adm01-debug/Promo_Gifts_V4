## 14. REVALIDAÇÃO EM 14/12/2026 — o que deste documento já não vale

Este documento é um registro **datado** (16/08/2026) e foi preservado como histórico. Nada abaixo
o reescreve: a tabela diz, item por item, o que já foi resolvido depois e com que prova. Quem lê o
§11 hoje não deve tratar nenhuma das linhas como pendência aberta.

| Item do §11                                       | Estado em 14/12/2026 | Prova medida                                                                                                         |
| ------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1 · destravar o `npm ci`                          | resolvido            | job `quality` roda `npm ci` em toda PR e fica verde                                                                  |
| 2 · dashboard com dados reais                     | resolvido            | `src/pages/DashboardPage.tsx:110-124` monta os pontos de `productivity_logs`, não de constante                        |
| 3 · nomes fictícios nos fallbacks                 | resolvido, com guarda | `src/pages/__tests__/Dashboard.test.tsx:259-266` falha se "Carlos Silva", "Ana Costa", "Pedro Santos", "Maria Oliveira" ou "João Lima" aparecerem |
| 4 · RLS em `achievements`/`departments`/`gamification_leaderboard` | resolvido | banco: `achievements` RLS on, 1 policy; `departments` RLS on, 4 policies; `gamification_leaderboard` não existe mais |
| 5 · 2 Edge Functions ausentes                     | resolvido            | as 59 pastas de `supabase/functions` do repositório são 59 funções ACTIVE em produção, nomes batem nos dois sentidos   |
| 6 · `mobile-build.yml` e dois deploys concorrentes | resolvido           | o workflow não existe mais; `deploy.yml` apenas **audita** o deployment da Vercel (`deploy.yml:3-14`) e `preview.yml` é de PR |
| 7 · README/VERSION desalinhados                   | resolvido            | PR #619 trocou as estatísticas inventadas pelas medidas no HEAD                                                      |
| 8 · código morto e páginas sem rota               | resolvido            | nenhuma página de topo em `src/pages/*.tsx` está fora de `AppRoutes.tsx`; `useProductivityComparison` é usado pelo dashboard |
| 10 · reconciliar migrations com o banco           | resolvido            | 173 arquivos em `supabase/migrations` = 173 linhas em `supabase_migrations.schema_migrations`, 0 faltando e 0 extra   |
| 12 · piloto ou produção                           | **decisão de negócio** | segue com o dono; nada no repositório resolve                                                   |
| 13 · roadmap 2026                                 | **decisão de produto** | segue com o dono                                                                              |

Sobre o §13.4: os gates de lint, tipo e formato deixaram de ser "tudo ou nada" e viraram
**ratchets** (`scripts/ci/lint-ratchet.mjs`, `typecheck-ratchet.mjs`, `format-ratchet.mjs`). O
passivo antigo continua registrado no baseline e não bloqueia merge; o que bloqueia é **aumentar**
o passivo. `tsc --noEmit` era no-op (references sem `--build`) e foi trocado por `tsc -b --force`,
que checa de verdade.

O que continua valendo deste documento, porque não foi medido de novo e não há motivo para supor
que mudou: a §10 (escopos não cobertos) e a ressalva do §8.4.1 item 6 sobre a consulta enviada sem
`read_only`.
