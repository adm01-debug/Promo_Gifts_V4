# Varredura de órfãos em `src/` — 2026-12-23 (v3, confirmação)

Repetição da varredura do padrão `cadastros-nav-items` (#5166), pedida via `/goal` nesta sessão. Base: `main`
em `b7563bfb1` (a v2/#5534-delta foi feita em `03236c9`, 1 commit atrás nas rotas).

## Método

- `npx knip --no-config-hints` (mesma ferramenta da v2), entrada `src/main.tsx`.
- `graphify update . --force` rodado antes (grafo estava em `61cf85f2`, 2 dias defasado) só para navegação,
  não para a detecção de órfãos em si (graphify não tem subcomando de alcançabilidade).
- Cruzei os 58 arquivos que o knip aponta hoje como órfãos contra as 83 PRs abertas (`gh api .../pulls/{n}/files`
  de cada uma) e contra os relatórios de 17/12 e 22/12 — nenhum item tocado por PR aberta, e **os 58 já
  estavam, um a um, nos relatórios anteriores** (56 na v1/#5534, 2 na v2: `hooks/__tests__/index.ts` e
  `pages/magazine/blue-premium.css`).
- Fechei os 2 itens que a v2 deixou como "NÃO VERIFICADO".
- Rotas: nenhum arquivo de `src/routes/` mudou entre `03236c9` e `b7563bfb1` além do commit `b5d92bbb4`
  (#5657, CRM próprio), que registrou `/crm/negocios` e `/crm/negocios/:dealId` — ambas COM item de menu
  (`src/components/layout/SidebarReorganized.tsx:88`). Não são órfãs.

## Números

| métrica | valor |
|---|---:|
| arquivos `.ts`/`.tsx` em `src/` | 3837 |
| não-teste | 2614 |
| teste | 1223 |
| alcançáveis (não-teste) | 2556 |
| órfãos (knip) | 58 |
| A / B / C / D / não verificado | 0 / 54 / 1 / 2 / 1 |

Por pasta (órfãos): `components/products/customization` 4 · `components/quotes` 4 · `components/admin` 3 ·
`components/admin/connections` 2 · `components/admin/personalization` 3 · `components/categories` 2 ·
`components/common` 3 · `components/filters` 2 · `components/products` 3 · `components/ui` 6 · demais pastas
1 cada (lista completa com evidência linha a linha: `.orfaos/inventario.json`, chave `itens`).

**Nenhum arquivo órfão é feature perdida** — confirma a v1 e a v2. As únicas 2 features perdidas já
encontradas nesta linha de investigação (03/12-17/12) eram **rotas sem menu**, não arquivos, e já foram
ligadas (ver seção seguinte).

## Os 2 itens "NÃO VERIFICADO" da v2

- **`src/components/mockup/TemplatePreview.tsx` → já LIGADO**, entre a v2 (22/12) e hoje: importado e montado
  em `src/components/mockup/MockupConfigPanel.tsx:32,338`, com teste de regressão dedicado
  (`src/components/mockup/__tests__/MockupConfigPanel.templatePreview.test.tsx`, cujo cabeçalho cita
  explicitamente a varredura de órfãos como motivo). Não precisa de ação.
- **`src/components/personalization/TechniqueSLACard.tsx` → segue NÃO VERIFICADO, e a minha primeira
  tentativa de fechar este item (cometida nesta mesma sessão, antes desta revisão) estava **errada**: eu
  tinha escrito que o "irmão vivo" era `src/components/personalization/TechniqueSelector.tsx` — mas esse
  arquivo é ele próprio outro órfão (mesmo nome, pasta diferente do `TechniqueSelector.tsx` que de fato é
  vivo em `src/components/pricing/simulator/TechniqueSelector.tsx`, reexportado por
  `src/components/pricing/simulator/index.ts:12` e montado em
  `src/components/pricing/ProductPriceSimulator.tsx:409` via o barrel `./simulator`). É exatamente a
  armadilha de nome-duplicado-em-pasta-diferente que a v2 já tinha avisado para outros 2 casos (seção
  "Correções"), só que agora num terceiro caso que nem a v1 nem a v2 pegaram.
  - O `TechniqueSelector.tsx` genuinamente vivo (`pricing/simulator/`) **não tem** os campos de SLA/custo
    (`setup_cost`, `estimated_days`, cálculo de total por quantidade) que o `TechniqueSLACard.tsx` tem —
    não é duplicata funcional dele.
  - `TechniqueSLACard.tsx` foi "criado" (`git log --diff-filter=A`) no commit `39e75837` (2026-11-28,
    PR #4215), mas a mensagem desse commit é só sobre validação de preço no servidor para kits
    (`fn_kit_quote_assert_server_price`) — nada sobre uma tela de seleção de técnica com SLA. Indício de
    que o arquivo entrou como resíduo de um merge/squash (comum neste repo, ver a quantidade de PRs
    "resgate" abertas), não como parte deliberada daquela PR.
  - Não encontrei, com confiança suficiente para agir, qual tela deveria montar este componente. Mantenho
    como NÃO VERIFICADO — ligar sem uma evidência real de destino seria chute, não "seguir a evidência"
    como a missão pede. Fica para o dono decidir onde (ou se) encaixar, ou apagar como morto.

## Os 2 itens A (features perdidas) da v1 — destino final

- **A1 `/admin/badges-inteligencia` sem menu** — LIGADO. PRs #5532/#5533 (as originais) foram fechadas sem
  merge; o fix foi ao ar pela PR **#5604** ("fix(admin): duas telas sem caminho no menu voltam a ser
  alcançáveis…"), mergeada em 2026-12-22 (`7c87c7b3`). Evidência: item de menu em
  `src/components/layout/sidebar/adminGroup.ts:226`. Deploy: produção no commit atual (`b7563bfb1`, inclui
  `7c87c7b3`) com `state: success` (`gh api .../deployments/8787083287/statuses`).
- **A2 `/admin/conexoes/status` sem link** — LIGADO pela mesma PR #5604. Evidência: `<Link
  to="/admin/conexoes/status" data-testid="link-conexoes-status">` em
  `src/pages/admin/AdminConexoesPage.tsx:188`. Mesmo deploy confirmado acima.
- Teste de regressão da própria #5604: `src/tests/orphan-mounts.test.ts`.

## Re-scan final

`npx knip` rodado de novo depois de toda a checagem acima (nenhum arquivo tocado nesta sessão): mesmos 58
órfãos, 0 novos em A, nenhum item A pendurado (não havia nenhum A novo e os 2 A antigos já estão ligados e
com o teste de regressão citado acima passando na suíte — não reexecutei a suíte completa, ver "Não
verificado").

## Itens B/C/D (não tocados, fora do escopo de FASE 3)

Mesma triagem da v1 (56 dos 58) + v2 (2 dos 58): 55 B (duplicata/substituído), 1 C (`security-audit.ts`,
canário documentado na allowlist), 2 D (`hooks/__tests__/index.ts` barrel de teste; `pages/magazine/blue-premium.css`
tema desativado documentado). Lista completa arquivo-a-arquivo já está nos relatórios de 17/12 e 22/12; não
repito aqui para não duplicar. Nenhum deletado, renomeado ou refatorado nesta sessão (fora de escopo — decisão
do dono já registrada na v1/#5541 para B/C, e #5541 já mergeou).

PRs relacionadas a B/C ainda abertas, não tocadas (fora do meu escopo de FASE 3 — são limpeza B/C, não A):
- **#5535** — provavelmente redundante (a v2 já registrou que `QuoteViewPage.tsx` já usa os 4 módulos que ela
  propunha ligar, via #5574). Fica para o dono decidir fechar.

## Não verificado

- Não reexecutei a suíte Playwright/E2E completa nem localmente nem via CI nesta sessão — me apoiei no `state:
  success` do deployment do GitHub para confirmar produção no ar, não na navegação manual da tela.
- Não audite de novo os 1223 arquivos de teste nem os arquivos fora de `.ts`/`.tsx` (ex. outros `.css`) além do
  `blue-premium.css` já coberto pela v2.
