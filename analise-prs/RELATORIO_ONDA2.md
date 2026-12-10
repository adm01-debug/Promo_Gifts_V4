# RELATORIO_ONDA2.md — Supersede das PRs NAO_PROCESSADO (onda1a #4424-4615 + onda1c #4750-4854)

**Sessão:** continuação da onda 2 (worktree `agent-a9b1791cf5d4b0c12`)
**Data:** 2026-12-10
**Main SHA no início da onda2:** `5b2796b47` (logo após os commits de triagem da onda1a/1c)
**Main SHA no fim desta continuação:** `6f706a1ba3e3810a32ae9052ccc86229303dd126` — **CI do GitHub Actions 100% verde** (20/20 checks `success`/`skipped`, nenhum `failure`/`cancelled`/`action_required`; o único item vermelho é o status externo "Vercel", já documentado abaixo como achado de infra fora de escopo, não um gate do GitHub Actions).
**Lista completa:** `analise-prs/progresso-onda2.json` (134 entradas, uma por PR candidata).

> **Correção pós-merge (este PR de atualização):** a versão anterior deste relatório (mergeada via #4878, SHA `4597abff0a1cfebd886eb567592fbb8de6a6b390`) listava a PR **#4606** como `NAO_PROCESSADO`. Nesta mesma onda, ainda antes de fechar a Tarefa 1, a #4606 foi de fato superada e mergeada via **#4879** (SHA `6f706a1ba3e3810a32ae9052ccc86229303dd126`). Este PR corrige essa entrada e os contadores abaixo.

## Contexto: o que a onda 2 já tinha feito antes desta continuação

3 PRs mergeadas por supersede (nunca editando a branch alheia original, regra Git 2 do AGENTS.md):

| PR original | PR supersede | SHA do merge | O que mudou |
|---|---|---|---|
| #4751 | **#4867** | `e80ec14c65a395457673bb3e1389c7093d092d12` | doc do achado 0029 em `.security/lint-0029-allowlist.json` (função `fn_category_print_template_category`) |
| #4548 | **#4868** | `b71e26199974af602f053d968f924fea97f6a9b1b` | remove recibo "pendente" duplicado de `20261205160000` em `supabase/MIGRATIONS_SYNC_LOG.md` |
| #4547 | **#4869** | `ac793da19ad449b120904907d1b87ed9c884ae9d` | adiciona `QuoteValidityBanner.test.tsx` (teste preservado da #4519) |
| #4606 | **#4879** | `6f706a1ba3e3810a32ae9052ccc86229303dd126` | fecha a pendência do placeholder "Cliente a definir" (rebase limpo, sem fix necessário) |

Dossiês em `analise-prs/dossies/pr-4751.md`, `pr-4548.md`, `pr-4547.md`. (#4606 não tem dossiê dedicado: rebase trivial, sem achado a documentar, registrado direto no `progresso-onda2.json`.)

2 PRs já classificadas **AGUARDANDO_HUMANO** antes desta continuação (reconfirmadas ao vivo agora, sem mudança):

- **#4871** (supersede de **#4487**) — bloqueada pelo **Gate 1.9** (`check-file-size-baseline.mjs`): `SidebarReorganized.tsx` e `route-matrix.ts` passaram do baseline por conta de outros merges em `main`. Diff mínimo não permite encolher os arquivos; ampliar o baseline sem revalidar as outras ~40 entradas viola a regra do skill. **Achado novo nesta onda:** existe também a PR **#4750**, de outra sessão, igualmente superando a #4487 — duas PRs competindo pelo mesmo escopo (ver dossiê `pr-4487.md`).
- **#4559** — zera 171 "falsos positivos" do scan de histórico do gitleaks; regra 3 do AGENTS.md proíbe ampliar allowlist sem revalidar cada achado individualmente; decisão de segurança cabe ao dono. **Achado novo:** existe supersede dela também (**#4785**, de outra sessão), mesma restrição se aplica.

## Achado principal desta continuação: trabalho duplicado por outra sessão

Ao reconfirmar ao vivo (GraphQL, em lotes) as 129 PRs ainda `NAO_PROCESSADO`, descobri que **outra sessão** (não relacionada a esta onda, histórico sem qualquer menção nos dossiês/progresso anteriores) já criou, em **2026-12-09 por volta das 19:00**, um lote de PRs com o padrão de branch `claude/fix-pr<N>-261209-1900`, cada uma tentando o mesmo trabalho que esta onda foi instruída a fazer: supersede de uma PR numerada antiga.

- **24 delas** (ex.: #4755→#4512, #4760→#4519, #4781→#4551 — lista completa no JSON) superam PRs da **onda1a** (dentro do meu escopo).
- Mais **37** das próprias PRs numeradas **#4750-4854** (minha lista onda1c) **são elas mesmas** esse tipo de supersede, majoritariamente também contra a onda1a (incluindo casos como #4750→#4487 e #4785→#4559, já citados acima).
- **16** das PRs #4750-4854 superam números da **onda1b (#4616-4749)** — explicitamente fora do escopo desta sessão ("não toque nesse range"); apenas catalogadas, nenhuma ação tomada.
- **29** das PRs #4750-4854 não puderam ser associadas por título/branch a nenhuma das 134 candidatas (podem ser trabalho independente dessa outra sessão, ex. #4792 "fix(vercel)", #4801 que na verdade é `fix-pr4590` — supersede de um Dependabot fora das 134).

**Verificação ao vivo (GraphQL, amostra de ~50 PRs deste lote):** 100% delas mostram `statusCheckRollup=FAILURE` e/ou `mergeable=UNKNOWN`/`CONFLICTING`, com runs datados de **2026-12-07 a 2026-12-09** — ou seja, **desatualizados frente ao `main` atual**, que está 100% verde nesta onda. Investiguei a causa de uma delas (#4606→check `Gate 2.5 - PostgreSQL Transactional Integrity`, run de 07/12): falhava por drift temporário do contrato canônico do Supabase (`create_quote_transactional`/`update_quote_transactional`) — **não** é causa do diff da PR, é um check "herdado" contra o banco **vivo** no momento daquele run; confirmei que o mesmo check está `success` no `main` atual. Ou seja, boa parte (talvez toda) dessa vermelhidão é só **staleness** (branch não atualizada + run antigo), não bug de código.

**Decisão desta sessão:** pela regra Git 2 do AGENTS.md ("PR aberta nos mesmos arquivos → pare e avise") e pelo risco óbvio de triplicar trabalho duplicado, **não criei uma terceira camada de supersede** para nenhuma das 24+37 PRs cobertas por esse lote. Não editei, não fechei, não comentei nenhuma delas (regra Git 1). Registrei cada uma com veredito `SUPERSEDE_EXISTENTE_INATIVO` (para as 24 originais da onda1a) ou mantive `NAO_PROCESSADO` (para as próprias #4750-4854 que são esse supersede) no `progresso-onda2.json`, com a recomendação explícita de que a **onda 3 deve corrigir/rebasear essas PRs já existentes em vez de criar outras**.

## Resultado final (134 candidatas)

| Veredito | Qtde |
|---|---|
| MERGEADA | 4 |
| AGUARDANDO_HUMANO | 3 |
| SUPERSEDE_EXISTENTE_INATIVO (onda1a com supersede já aberto por outra sessão, vermelho/desatualizado) | 24 |
| FORA_DE_ESCOPO (supersede de PR da onda1b, não tocado) | 16 |
| NAO_PROCESSADO | 87 |
| **Total** | **134** |

### MERGEADA (3) — ver tabela acima

### AGUARDANDO_HUMANO (3)

- **#4487** — motivo: Gate 1.9 (baseline) + conflito de escopo com #4750 (outra sessão).
- **#4559** — motivo: gitleaks-história, 171 achados, decisão de segurança do dono.
- **#4785** (supersede de #4559 por outra sessão) — mesmo motivo do #4559.

### SUPERSEDE_EXISTENTE_INATIVO (24) — onda1a com supersede já em andamento por outra sessão

`#4512(→#4755) #4519(→#4760) #4527(→#4762) #4528(→#4761) #4530(→#4765) #4539(→#4766) #4550(→#4773) #4551(→#4781) #4561(→#4784) #4577(→#4793) #4578(→#4791) #4579(→#4795) #4580(→#4794) #4586(→#4796) #4587(→#4797) #4593(→#4807) #4602(→#4809) #4604(→#4811) #4605(→#4813) #4607(→#4812) #4608(→#4815) #4611(→#4814) #4614(→#4816) #4615(→#4818)`

Nenhuma mergeável no estado atual (checks desatualizados em `FAILURE`, `mergeable` não `clean`). Ação recomendada para a onda 3: reatualizar/corrigir a PR supersede já existente (não criar uma nova).

### FORA_DE_ESCOPO (16) — supersede de PR da onda1b, não tocado

`#4804(→#4680) #4805(→#4639) #4819(→#4616) #4820(→#4617) #4821(→#4618) #4822(→#4620) #4823(→#4627) #4831(→#4643) #4832(→#4641) #4833(→#4652) #4834(→#4647) #4835(→#4653) #4837(→#4655) #4838(→#4657) #4839(→#4668) #4840(→#4677)`

### NÃO PROCESSADO (87)

- **21 originais da onda1a sem nenhum supersede existente** (candidatas "virgens" para a onda 3): `#4474 #4488 #4492 #4493 #4496 #4520 #4549 #4554 #4564 #4566 #4574 #4575 #4581 #4583 #4585 #4588 #4589 #4598 #4600 #4601 #4612`. (#4606 foi removida desta lista: mergeada via #4879, ver tabela de MERGEADA acima.)
- **37 das próprias PRs #4750-4854 que já são o supersede de uma onda1a** (mesma observação do achado principal — corrigir essas, não recriar): lista completa com o número original de cada uma em `progresso-onda2.json` (campo `nota`).
- **29 das PRs #4750-4854 sem alvo identificado** por título/branch (podem ser trabalho autônomo de outra sessão ou supersede de PR fora das 134, ex. Dependabot): `#4752 #4754 #4756 #4757 #4764 #4768 #4772 #4778 #4782 #4788 #4790 #4792 #4799 #4800 #4801 #4808 #4810 #4817 #4824 #4825 #4826 #4827 #4830 #4841 #4843 #4845 #4849 #4850 #4854`.

Nenhuma delas foi mergeada, editada ou fechada nesta onda. Lista completa com evidência (branch/PR supersede identificada, estado de check ao vivo) em `analise-prs/progresso-onda2.json`.

## Achado de infraestrutura (fora de escopo, apenas relatado)

Já identificado em rodada anterior, segue sem correção (não é tarefa desta sessão, só o dono resolve no painel Vercel): `scripts/check-vercel-promotion-gate.mjs` falha fail-safe (exit 75) por faltar a env var `GITHUB_TOKEN` no projeto Vercel `prj_9UfugNYCuboH2R0XB04Jv8PpjDpZ`, tornando o status "Vercel" do HEAD de `main` sempre `failure`. Confirmado que isso **não** é um dos 29 checks do GitHub Actions no SHA atual (`ac793da19`, 100% verde) — é um status externo separado, não bloqueia os merges desta onda.

## Garantias desta onda (regras invioláveis do AGENTS.md)

1. Nenhum commit, push ou merge direto em `main`.
2. Nenhuma branch alheia foi editada, rebaseada, force-pushed, fechada ou comentada — as PRs `claude/fix-pr<N>-261209-1900` de outra sessão foram apenas lidas (GraphQL/REST), nunca tocadas.
3. Nenhum teste pulado, baseline ampliado, `eslint-disable`/`@ts-ignore` adicionado, nem check "afrouxado" para passar.
4. Evidência citada em cada veredito (SHA, PR, check, log) — nada marcado "testado" sem prova.
5. `main` no SHA final (`6f706a1ba3e3810a32ae9052ccc86229303dd126`) com os 20 checks do GitHub Actions listados, nenhum `failure` (o único vermelho é o status externo "Vercel", achado de infra documentado acima, não um gate deste repo).

## Próximos passos

1. **Onda 3 — corrigir as 24 PRs supersede já existentes (não criar novas)**: `#4755 #4756... ` *(lista completa em `progresso-onda2.json`, veredito `SUPERSEDE_EXISTENTE_INATIVO`)* — rebase em `main` atual + ajuste pontual do que o novo CI apontar, depois squash-merge.
2. **Onda 3 — processar as 21 originais da onda1a ainda virgens** (`#4474 #4488 #4492 #4493 #4496 #4520 #4549 #4554 #4564 #4566 #4574 #4575 #4581 #4583 #4585 #4588 #4589 #4598 #4600 #4601 #4612`) pelo fluxo completo de supersede (branch nova a partir da branch dela, rebase, PR nova, CI verde, squash-merge).
3. **Dono — decidir #4487 (conflito #4871 vs #4750) e #4559/#4785 (gitleaks-história)**, os 3 itens `AGUARDANDO_HUMANO` desta onda; nenhum deles deve ser mergeado sem essa decisão.
