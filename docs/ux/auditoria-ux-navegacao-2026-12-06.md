# Auditoria de UX e navegação — Promo Gifts V4

**Data:** 06/12/2026 · **Base:** commit `fbbbab5` · **Escopo:** 120 rotas de produção (`inventario/estado/rotas.json`, gerado em 30/11/2026)

## Como esta lista foi feita

12 auditorias independentes leram o código do app, uma por dimensão de experiência. Cada achado passou por um segundo agente, cujo trabalho era **derrubar** o achado lendo os mesmos arquivos. Um terceiro passe aplicou as correções: número errado virou número certo, sintoma mal descrito virou o sintoma real, tese destruída foi descartada.

| | |
|---|---|
| Achados levantados | 149 |
| Derrubados na verificação (não fazer) | 7 |
| **Melhorias válidas nesta lista** | **142** |
| P1 — impacto alto, esforço baixo | 30 |
| P2 — impacto alto, esforço maior | 62 |
| P3 — impacto médio | 21 |
| P4 — impacto baixo | 29 |

Todo achado cita **arquivo:linha** do código real. Onde não houve segunda conferência, a evidência está marcada `NÃO VERIFICADO`.

**Prioridade:** `P1` impacto alto e esforço baixo — fazer primeiro · `P2` impacto alto, esforço maior (ou médio impacto e barato) · `P3` impacto médio · `P4` acabamento.

---

## Os 20 primeiros, por retorno sobre esforço

| # | Prio | Melhoria | Onde | Impacto | Esforço |
|---|---|---|---|---|---|
| 1 | P1 | O "voltar" usa um sinal que o próprio repositório já documentou como errado — e joga o usuário fora do app | voltar | alto | baixo |
| 2 | P1 | "Teletransporte" é o nome do botão Voltar — ninguém adivinha isso, e o ícone já significa outras duas coisas no menu | voltar | alto | baixo |
| 3 | P1 | 117 das 139 rotas aparecem com rótulo cru na trilha ("Aprovacoes-desconto", "Reposicao", "Comissoes") | historico | alto | baixo |
| 4 | P1 | O esqueleto de carregamento certo de cada tela nunca aparece na navegacao dentro do app | feedback | alto | baixo |
| 5 | P1 | O titulo das telas aparece em 52 estilos diferentes | consistencia | alto | baixo |
| 6 | P1 | A mesma acao "voltar" tem dois nomes, dois icones e duas implementacoes | consistencia | alto | baixo |
| 7 | P1 | 2 dos 3 atalhos de teclado do topo da página não levam a lugar nenhum | acessibilidade | alto | baixo |
| 8 | P1 | Botão "Voltar ao topo" fica em cima do último item da barra inferior | mobile | alto | baixo |
| 9 | P1 | Resumo do carrinho no celular fica atrás da barra de navegação | mobile | alto | baixo |
| 10 | P1 | A trilha de navegação corta no celular sem nenhum sinal, e a página atual sai da tela | mobile | alto | baixo |
| 11 | P1 | O aviso de "alteracoes nao salvas" do orcamento esta instalado mas nunca aparece | fluxos | alto | baixo |
| 12 | P1 | Kit builder: o backup e silencioso e vence em 5 minutos — depois disso o kit se perde sem ninguem saber | fluxos | alto | baixo |
| 13 | P1 | Ctrl/Cmd+K abre DOIS buscadores sobrepostos ao mesmo tempo | modais | alto | baixo |
| 14 | P1 | Ctrl/Cmd+K abre duas janelas de busca ao mesmo tempo | busca | alto | baixo |
| 15 | P1 | O "Buscar no catálogo" da tela de busca sem resultado perde o termo digitado | busca | alto | baixo |
| 16 | P1 | As etiquetas removíveis de filtro só existem na home; em /produtos e /filtros o usuário não vê o que está filtrando | busca | alto | baixo |
| 17 | P1 | Sessao expirada: ao relogar o usuario cai na Home, nao onde estava | erros | alto | baixo |
| 18 | P1 | Qualquer erro de tela derruba o app inteiro e a unica saida recarrega a mesma rota quebrada | erros | alto | baixo |
| 19 | P1 | Bloqueio das 21 rotas administrativas nao diz o que fazer e sai com recarregamento total | erros | alto | baixo |
| 20 | P1 | Voltar da tela de acesso tecnico pode nao fazer nada ou devolver para outra tela bloqueada | erros | alto | baixo |

---

## Plano de execução em 7 ondas

Cada onda é **uma PR**, com um tema que o usuário percebe. A ordem é de retorno decrescente: a onda 0 cabe numa tarde e já tira três defeitos visíveis; a onda 1 é a que o pedido original descreve.

### Onda 0 — uma tarde, três defeitos visíveis (3 arquivos, ~6 linhas)
`BUSC-1`/`MODA-1` Ctrl+K abrindo duas buscas sobrepostas · `BUSC-2` o botão "Buscar no catálogo" da tela sem resultado perde o termo digitado · `MOBI-1` o "voltar ao topo" em cima da barra inferior no celular.
**Por que primeiro:** são erros que qualquer pessoa vê em 30 segundos de uso e o conserto é de uma linha cada.

### Onda 1 — o Voltar passa a fazer o que diz (o pedido original)
`VOLT-1` trocar a conta `window.history.length` pelo resolvedor de destino que **já existe e está testado** no fluxo de verificação em duas etapas · `VOLT-2` + `CONS-2` o botão deixa de se chamar "Teletransporte" e passa a se chamar **Voltar**, com seta no lugar do raio · `METR-2` o clique passa a ser registrado.
**Efeito no negócio:** quem abre um orçamento por link de e-mail ou WhatsApp para de ser expulso do sistema ao clicar em voltar. Hoje ele volta para o webmail e precisa refazer o caminho.

### Onda 2 — o voltar aparece onde o olho procura
`VOLT-3` o cabeçalho de página padrão ganha o voltar como opção · ligar nas telas de detalhe que hoje não têm nada no caminho normal (ficha do cliente, detalhe de produto, coleção) · `HIST-1` fim do rótulo cru: uma única árvore de nomes de tela, derivada do menu lateral que já existe.
**Efeito:** a trilha para de mostrar "Aprovacoes-desconto" e "Reposicao" e passa a mostrar o nome que o vendedor usa.

### Onda 3 — celular utilizável
`MOBI-1` voltar ao topo · `MOBI-2` resumo do carrinho · `MOBI-4` fim das páginas · `MOBI-9` barra de ações do produto no iPhone (faixa de segurança) · `MOBI-3` a trilha que corta sem avisar · `MOBI-12` pastilha de voltar com 28px, abaixo do alvo mínimo de toque.
**Efeito:** no celular, o botão de ação mais importante de cada tela deixa de ficar atrás da barra do app.

### Onda 4 — nada se perde
`FLUX-1` o aviso de "alterações não salvas" do orçamento **já está instalado e nunca aparece**: ligar · `FLUX-2` o backup do kit vence em 5 minutos sem avisar · `CONT-1` rascunho de orçamento tem uma gaveta só para todos os usuários: aba B apaga o trabalho da aba A · `CONT-2`/`CONT-3`/`CONT-4` favoritos, produtos vistos e carrinho entre abas.
**Efeito:** trabalho de 20 minutos em orçamento ou kit para de evaporar por fechar aba, trocar de usuário ou abrir duas abas.

### Onda 5 — sem beco sem saída
`ERRO-1` sessão expirada volta para onde o usuário estava, não para a Home · `ERRO-2` erro de tela deixa de derrubar o app inteiro e passa a ter saída que não recarrega a rota quebrada · `ERRO-3` o bloqueio das rotas administrativas diz o que fazer · `ERRO-4` o voltar da tela de acesso técnico para de poder devolver para outra tela bloqueada.
**Efeito:** fim da situação em que a única saída é fechar a aba.

### Onda 6 — medir para decidir a próxima rodada
`METR-1` a medição de navegação existe mas está morta (69 eventos em 6 meses) · `METR-3` beco sem saída não gera evento · `METR-4` o painel de navegação **já está pronto no banco e ninguém chama** · `METR-5` 137 mil eventos gravados que nenhum painel consegue ler (falta política de leitura) · `METR-7` roteiro de validação sem ferramenta paga.
**Efeito:** a próxima lista de melhorias sai de dado real de uso, não de opinião. Esta onda tem um item de banco (política de leitura) que, pela regra do repositório, nasce como migration em PR e só vai a produção pelo workflow — a PR fica aberta para sua decisão.

> As ondas 2, 3, 4, 5 e 6 ficam **independentes entre si** e podem ser feitas fora de ordem ou em paralelo por sessões diferentes. Só a onda 1 é pré-requisito da onda 2 (não vale espalhar o voltar antes de ele estar correto).

### O que NÃO entra em nenhuma onda

O apêndice no fim deste documento lista 7 achados derrubados na verificação. Três deles são o padrão mais caro de errar: **a funcionalidade já existe e está certa** — o pré-carregamento ao passar o mouse no menu, o título dinâmico da aba do navegador e a rede de segurança do rascunho de orçamento em modo edição. Antes de aprovar qualquer item desta lista, vale a mesma pergunta: já existe pronto no código?

---

## Índice das 12 dimensões

1. [Navegação e controle de fluxo — o botão Voltar](#1-navegação-e-controle-de-fluxo--o-botão-voltar) — 11 melhorias
2. [Histórico, trilha de navegação e estado no endereço](#2-histórico-trilha-de-navegação-e-estado-no-endereço) — 11 melhorias
3. [Feedback visual, transições e carregamento](#3-feedback-visual-transições-e-carregamento) — 8 melhorias
4. [Consistência e padrões de interface](#4-consistência-e-padrões-de-interface) — 12 melhorias
5. [Acessibilidade e inclusão (WCAG 2.2)](#5-acessibilidade-e-inclusão-wcag-22) — 9 melhorias
6. [Celular, tablet e gestos](#6-celular-tablet-e-gestos) — 15 melhorias
7. [Fluxos de várias etapas, rascunho e ações irreversíveis](#7-fluxos-de-várias-etapas-rascunho-e-ações-irreversíveis) — 11 melhorias
8. [Janelas (modais), gavetas e a tecla Voltar](#8-janelas-modais-gavetas-e-a-tecla-voltar) — 10 melhorias
9. [Busca, filtros e volta ao resultado](#9-busca-filtros-e-volta-ao-resultado) — 15 melhorias
10. [Erros, bloqueios, loops e becos sem saída](#10-erros-bloqueios-loops-e-becos-sem-saída) — 12 melhorias
11. [Métricas, instrumentação e validação](#11-métricas-instrumentação-e-validação) — 17 melhorias
12. [Continuidade de contexto, várias abas e sessão](#12-continuidade-de-contexto-várias-abas-e-sessão) — 11 melhorias

---

## 1. Navegação e controle de fluxo — o botão Voltar

> **Estado atual.** O app tem 120 rotas de produção e, na prática, UM botão de voltar: o "Teletransporte" global do MainLayout (src/components/layout/MainLayout.tsx:169) — 76 das 120 rotas de produção (69 de 102 arquivos de tela) não têm nenhum voltar próprio, e o componente oficial BackButton é usado em só 4 arquivos. Os dois botões decidem o destino com `window.history.length > 2` (BackButton.tsx:58-64, PersistentBreadcrumbs.tsx:63-70), conta que inclui sites externos e por isso expulsa do app quem entrou por link de e-mail/WhatsApp. O agravante é que a solução correta já existe neste repositório, no fluxo de MFA: MfaChallengeDialog.tsx:113-115 documenta que "`window.history.length` é intencionalmente ignorado (conta origens externas)" e usa rota lembrada → history.state.idx → fallback, com SSOT pronto em src/lib/security/lastInternalRoute.ts. Não falta arquitetura: falta ligar a que já existe aos dois botões que o usuário usa todo dia.

### VOLT-1 · O "voltar" usa um sinal que o próprio repositório já documentou como errado — e joga o usuário fora do app

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Os dois únicos botões de voltar do app decidem o destino com `window.history.length > 2`. Esse número conta todas as páginas visitadas na aba, inclusive sites de fora (Gmail, WhatsApp Web, Google). Quando o usuário abre um link de orçamento vindo do e-mail, o app acha que "tem histórico" e o voltar devolve o usuário ao webmail — ele sai do sistema. O agravante é que o próprio repositório já concluiu que essa conta é errada e escreveu isso em código, na tela de verificação em duas etapas: existe no projeto uma versão correta do mesmo botão, e os dois botões que o usuário usa todo dia ficaram com a versão errada.

**Evidência.** src/components/common/BackButton.tsx:58-64 `if (window.history.length > 2) { navigate(-1); } else { navigate(targetPath); }` | src/components/common/PersistentBreadcrumbs.tsx:63-70 mesma conta, fallback `navigate('/')` | CONTRADIÇÃO no mesmo repo: src/components/security/MfaChallengeDialog.tsx:113-115 "`window.history.length` é intencionalmente ignorado (conta origens externas)" | src/components/security/MfaChallengeDialog.tsx:119-150 implementação correta de 3 níveis: rota lembrada (:136) → `rrIdxSnapshot > 0` / history.state.idx (:145) → fallback '/' (:149)

**Como implementar.** Não escrever nada novo: extrair a lógica que já existe. 1) Criar `src/lib/navigation/resolveBackTarget.ts` movendo o bloco de decisão de MfaChallengeDialog.tsx:119-150 (prioridade: rota interna lembrada → `history.state.idx > 0` → fallback por rota pai). 2) Reaproveitar o SSOT já pronto `src/lib/security/lastInternalRoute.ts` (rememberLastInternalRoute/getLastInternalRoute/isSafeReturnPath), já alimentado em toda navegação por `src/components/security/LastInternalRouteTracker.tsx:17-21` e hoje consumido só pelo fluxo de MFA. 3) Trocar as linhas de heurística (BackButton.tsx:58-64 e PersistentBreadcrumbs.tsx:63-70) por chamadas a esse helper. 4) Atualizar os 2 casos que travam o comportamento antigo em src/components/common/PersistentBreadcrumbs.teleport.test.tsx:55-96. Nenhuma reescrita de componente, nenhuma dependência nova.

**Benefício.** O voltar passa a devolver o usuário para onde ele estava dentro do sistema, inclusive quando ele entrou por link de e-mail, WhatsApp, nova aba ou depois de fazer login. Hoje, nesses casos, o vendedor é expulso do app e precisa refazer o caminho.

**Referência.** NN/g — "Back" é a função mais usada do navegador; quebrá-la é um dos 10 erros clássicos de web app. WCAG 2.2 / 3.2.3 Navegação consistente.


### VOLT-2 · "Teletransporte" é o nome do botão Voltar — ninguém adivinha isso, e o ícone já significa outras duas coisas no menu

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O único botão de voltar presente em quase todo o app se chama "Teletransporte" e usa um ícone de raio. Três problemas somados: "Teletransporte" não é palavra que o usuário associe a voltar (ele precisa passar o mouse e ler um texto de ajuda de duas linhas para descobrir o que o botão faz, e no celular não há como passar o mouse); o mesmo ícone de raio já é usado no menu lateral para "Novidades" e para "Raio X", então o raio tem três significados diferentes; e o app fala duas línguas ao mesmo tempo — quem está no Kit Maker vê "Voltar para meus-kits" e, logo acima na mesma tela, "Teletransporte". O texto de ajuda ainda promete "mantém seu progresso anterior", promessa que a heurística quebrada do primeiro achado não cumpre.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:151 `<span className="inline">Teletransporte</span>`, :146 aria-label "Teletransporte — Voltar", :150 ícone `<Zap>`, :163-166 tooltip de 2 linhas ("...ele mantém seu progresso anterior") | mesmo ícone com outros significados: src/components/layout/SidebarReorganized.tsx:120 (Zap = 'Novidades') e :190 (Zap = 'Raio X') | convivência na mesma tela: src/components/layout/MainLayout.tsx:169 (Teletransporte global) + src/components/kit-builder/KitBuilderHeader.tsx:200 (BackButton "Voltar para…")

**Como implementar.** Mudança de 3 linhas, sem tocar em lógica: em PersistentBreadcrumbs.tsx trocar o texto do span (:151) para "Voltar", o aria-label (:146) para "Voltar para a página anterior" e o ícone `Zap` por `ArrowLeft` (:150, o mesmo que o BackButton já usa em BackButton.tsx:83). Encurtar o tooltip (:163-166) para uma linha. O teste src/components/common/PersistentBreadcrumbs.teleport.test.tsx afirma o aria-label antigo e precisa ser atualizado no mesmo PR; manter o `data-testid="back-teleport-button"` para não quebrar os E2E.

**Benefício.** Zero custo de aprendizado: o usuário reconhece seta-e-"Voltar" sem precisar ler explicação, e no celular também. O app passa a ter um nome único para a ação de voltar, e o raio volta a significar uma coisa só.

**Referência.** NN/g — "Jakob's Law": use o rótulo convencional (seta + Voltar); Material Design — ícone de navegação "Up" é a seta, reservada a essa função.


### VOLT-3 · 76 das 120 rotas de produção não têm nenhum voltar próprio — sobra só o botão global

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Na varredura sobre o inventário oficial de rotas, 76 das 120 rotas de produção (69 de 102 arquivos de tela únicos) não contêm nenhum sinal de voltar: nem BackButton, nem seta, nem a palavra "Voltar". O componente oficial `BackButton` é usado em apenas 4 lugares no app inteiro. Isso inclui telas de detalhe onde voltar é o gesto mais natural: a ficha do cliente (/clientes/:id) não tem nada, e em produto e coleção o "Voltar" só aparece em estados de exceção — nunca no caminho normal. A causa estrutural é que o cabeçalho de página padrão foi desenhado sem voltar: só trilha, título e ações.

**Evidência.** inventario/estado/rotas.json (gerado_em 2026-11-30T12:48:04.554Z) → 120 rotas de produção; varredura dos campos `.rotas[].tela` por BackButton|navigate(-1)|ArrowLeft|"Voltar": 76 rotas / 69 arquivos sem nenhum sinal | src/components/layout/PageHeader.tsx:22-36 — renderiza só `<Breadcrumbs>` (:25), `<h1>` (:30) e `actions` (:34) | src/pages/clients/ClientDetailPage.tsx — zero ocorrências de "Voltar"/ArrowLeft/navigate(-1) | src/pages/products/ProductDetail.tsx:293 — "Voltar para Vitrine" só dentro do EmptyState de erro (:282-297) | src/pages/collections/CollectionDetailPage.tsx — só em coleção inexistente (:317) ou coleção vazia (:695), nunca no caminho normal | BackButton em 4 arquivos: KitBuilderHeader.tsx:200, RolePermissionsPage.tsx:276, RolesPage.tsx:140, PermissionsPage.tsx:185

**Como implementar.** Não sair colocando botão em 69 arquivos. Duas mudanças pequenas resolvem a maior parte: 1) adicionar ao `PageHeader` uma prop opcional `backTo`/`showBack` que renderiza o `BackButton` à esquerda do título (src/components/layout/PageHeader.tsx:22-36) — toda tela que já usa PageHeader ganha voltar só ligando a prop; 2) ligar explicitamente nas telas de detalhe/edição que hoje ficam sem nada no caminho normal: /clientes/:id, /produto/:id, /colecoes/:id, /magazine/:id/print. Fazer em PR separada da correção da heurística, para não misturar.

**Benefício.** O vendedor deixa de depender de um único botão global para sair de qualquer tela. Em ficha de cliente e detalhe de produto — as telas mais abertas no dia a dia — o caminho de volta fica visível onde o olho procura: ao lado do título.

**Referência.** Material Design — "Up" (voltar hierárquico) pertence à app bar da tela, não a um controle global. Apple HIG — Navigation Bars.


### VOLT-4 · Entrar no mesmo produto por caminhos diferentes não muda o voltar — o app não sabe de onde o usuário veio

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** A tela de produto é aberta de dezenas de lugares diferentes do sistema (catálogo, reposição, comparador, busca inteligente, painéis de inteligência, alertas de estoque). Nenhum desses pontos informa à tela de produto de onde o usuário veio: são 62 chamadas de navegação para o produto e nenhuma passa a origem. Como a tela de produto não tem voltar próprio, sobra o botão global, cujo plano B manda o usuário para a Home. Caso concreto: o vendedor está montando um orçamento, abre um produto para conferir uma medida, clica em voltar e cai na tela inicial — perde o fio do trabalho.

**Evidência.** 62 chamadas `navigate(`/produto/${...}`)` em src/, nenhuma com `state` de origem (grep do 2º argumento não retorna nada) — ex.: src/components/catalog/CatalogContent.tsx:110, src/components/replenishments/ReplenishmentProductGrid.tsx:112, src/components/search/SmartSearchInput.tsx:125, src/components/search/AdvancedSearch.tsx:135, src/components/compare/CompareTableView.tsx:168 e :458, src/components/bi/BIProductCard.tsx:104, src/components/inventory/StockAlertsIndicator.tsx:425 e :490 | fallback real em /produto/:id: src/components/common/PersistentBreadcrumbs.tsx:68 `navigate('/')` (a Home), porque a tela só tem o Teletransporte global | src/routes/product-routes.tsx:25 — /produto é só um redirect, não é tela | padrão correto já usado no repo: src/components/simulator/wizard/StepComparison.tsx:72 `navigate('/orcamentos/novo', { state: { fromSimulator: true, ... } })`

**Como implementar.** Não mexer nos 62 pontos de chamada. Resolver com a memória de rota que já existe: ao adotar `resolveBackTarget` (achado 1), o `lastInternalRoute` alimentado por LastInternalRouteTracker.tsx:17-21 já guarda a última rota interna segura — justamente a tela de onde o usuário clicou no produto. Única ampliação necessária: hoje `isSafeReturnPath` (src/lib/security/lastInternalRoute.ts:33-36) descarta `/admin/*`, o que é correto para MFA mas cega o voltar nas telas administrativas; passar a lista de prefixos como parâmetro, mantendo o comportamento atual como padrão para o MFA (sem alterar o chamador existente). Só depois, e só se o dono quiser o caso "voltar ao orçamento" explícito, passar `state: { from }` nos 2 pontos do fluxo de orçamento.

**Benefício.** Voltar devolve o usuário à lista, busca ou orçamento de onde ele saiu — não à tela inicial. É a diferença entre conferir uma medida e retomar o orçamento, ou ter que achar o orçamento de novo.

**Referência.** Material Design — "Up" deve respeitar o caminho de entrada quando a tela tem múltiplas origens (deep-link vs. navegação interna).


### VOLT-5 · No celular o botão ocupa espaço fixo e empurra a trilha para fora da tela

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A barra do topo põe, na mesma linha, o botão de voltar e a trilha de migalhas, com rolagem horizontal escondida. O botão global mantém o texto completo "Teletransporte" em qualquer largura — não encolhe no celular. O que sobra da trilha rola para a direita sem barra de rolagem visível, então em tela pequena a migalha da página atual pode ficar fora da área visível e nada indica que há conteúdo escondido. Correção ao diagnóstico anterior: o `BackButton` já encolhe corretamente para só "Voltar" no celular; o problema é no botão global, que não faz isso.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:151 `<span className="inline">Teletransporte</span>` — texto fixo, sem variante sm:/md: | PersistentBreadcrumbs.tsx:147 `group flex h-7 flex-shrink-0 ... px-3` — largura não reduz | PersistentBreadcrumbs.tsx:137 `scrollbar-hide flex max-w-full items-center gap-3 overflow-x-auto` — rolagem sem indicador | src/components/layout/MainLayout.tsx:167 contêiner `px-3 py-1 sm:px-4 lg:px-6` | CONTRASTE: src/components/common/BackButton.tsx:85-86 faz certo (`hidden ... sm:inline` / `sm:hidden`) | NÃO VERIFICADO: a fração exata da largura ocupada em telas pequenas (não há render/teste visual no repo).

**Como implementar.** Aplicar no botão global o padrão que o BackButton já usa: em PersistentBreadcrumbs.tsx:151 trocar `className="inline"` por duas spans — `hidden sm:inline` com o texto e `sm:hidden` vazio (só o ícone; o aria-label já cobre o leitor de tela). Opcional de 1 linha no mesmo PR: máscara de fade à direita no contêiner da trilha (PersistentBreadcrumbs.tsx:137) para sinalizar que há mais conteúdo.

**Benefício.** No celular sobra espaço para o usuário ler em que página está, e o botão de voltar continua reconhecível pelo ícone. Hoje ele perde a referência de onde está justamente no dispositivo que mais usa em visita a cliente.

**Referência.** Apple HIG — Navigation Bars: em larguras compactas o título da tela tem prioridade sobre rótulos de controles. WCAG 2.2 / 1.4.10 Reflow.


### VOLT-6 · Duas telas gravam cada filtro no histórico: o voltar parece não fazer nada

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Em duas telas de análise, escolher um cliente grava uma entrada nova no histórico do navegador em vez de atualizar o endereço no lugar. Cada seleção empilha um passo. Quando o usuário clica em voltar esperando sair da tela, ele apenas desfaz a seleção e continua na mesma tela, agora vazia — parece que o botão está quebrado, e ele precisa clicar várias vezes para sair. O restante do app faz certo, com comentário explicando o porquê.

**Evidência.** src/pages/bi/BusinessIntelligencePage.tsx:61-67 — `setSearchParams({ clientId: id })` (:63) e `setSearchParams({})` (:65) sem `{ replace: true }`, ou seja empilha | src/pages/clients/ClientComparatorPage.tsx:22-28 — mesmo padrão dentro de um useEffect com dependência [clientIds, setSearchParams], empilhando a cada mudança da lista | PADRÃO CORRETO no mesmo repo: src/pages/filters/useFiltersPageState.ts:268-275 e :411-420 usam `{ replace: true }`, com comentário explicativo em :265-267

**Como implementar.** Acrescentar `{ replace: true }` como segundo argumento nas 4 chamadas: BusinessIntelligencePage.tsx:63 e :65, ClientComparatorPage.tsx:24 e :26. Diff de 4 linhas, mesmo padrão já usado em useFiltersPageState.ts:268-275.

**Benefício.** Um clique em voltar sai da tela, como o usuário espera, em vez de desfazer silenciosamente a seleção e dar a impressão de que o botão não funciona.


### VOLT-7 · O botão de voltar oficial não tem nenhum teste — e os testes existentes travam o comportamento errado

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O `BackButton` é o componente oficial de voltar e não tem um único teste. O botão global tem testes, mas eles afirmam exatamente o comportamento defeituoso: um caso simula `history.length = 5` e exige que o app chame o voltar do navegador. Hoje, corrigir a navegação faz a suíte ficar vermelha — o teste protege o bug em vez do usuário. Para o dono isso é custo escondido: qualquer correção nessa área parece "quebrar testes" e tende a ser revertida ou postergada.

**Evidência.** `find src -iname "*ackButton*"` devolve apenas src/components/common/BackButton.tsx — nenhum arquivo de teste (os únicos mocks neutralizam o componente: src/pages/admin/__tests__/RolePermissionsPage.invalidate.test.tsx:38 e .save.test.tsx:85, `BackButton: () => null`) | src/components/common/PersistentBreadcrumbs.teleport.test.tsx:55 `it('should call navigate(-1) and track analytics when history is long enough')`, com `Object.defineProperty(window, 'history', { value: { length: 5 }, ... })` em :58-61 e `expect(mockNavigate).toHaveBeenCalledWith(-1)` em :75 | :77-96 trava o fallback com `length: 2` → `navigate('/')`

**Como implementar.** No mesmo PR da correção do achado 1: reescrever os 2 casos de PersistentBreadcrumbs.teleport.test.tsx:55-96 para afirmar o comportamento certo (rota lembrada tem prioridade; `history.state.idx === 0` cai no destino pai, não em `navigate(-1)`), e criar src/components/common/BackButton.test.tsx cobrindo 3 cenários: link direto (idx 0) vai para a rota pai; navegação interna volta uma página; rota sem nome no dicionário mostra "Voltar" sem slug nem id. Reaproveitar os mocks já montados no arquivo de teste existente.

**Benefício.** A correção da navegação para de "quebrar testes" e passa a ser protegida por eles. Na prática: o voltar não volta a regredir na próxima alteração de outro agente ou do Lovable.


### VOLT-8 · O rótulo do voltar mostra pedaço de URL — e, onde o botão for adicionado, mostraria código de banco

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** O texto do botão de voltar vem de uma lista escrita à mão com 16 endereços; as outras 105 rotas de produção caem num plano B que pega o último pedaço do endereço e mostra na tela. Hoje isso é visível em um lugar: no Kit Maker o botão diz "Voltar para meus-kits" — com hífen, em minúscula, como um endereço de internet. Os outros 3 usos do botão apontam para /admin e mostram o nome certo. O risco, porém, é a cada nova tela que ganhar o botão: em detalhe de produto o rótulo sairia "Voltar para produto" e na edição de orçamento o plano B montaria o rótulo com o identificador interno do registro ("Voltar para 7f3a2b10-…").

**Evidência.** src/components/common/BackButton.tsx:8-26 — dicionário com 16 chaves | BackButton.tsx:56 `routeLabels[targetPath] || targetPath.split('/').pop() || 'Início'` (plano B que expõe o slug) | caso real em produção: src/components/kit-builder/KitBuilderHeader.tsx:200 `<BackButton fallbackPath="/meus-kits" />` → '/meus-kits' não está no dicionário → "Voltar para meus-kits" | os outros 3 usos têm `fallbackPath="/admin"` (RolesPage.tsx:140, PermissionsPage.tsx:185, RolePermissionsPage.tsx:276) → rótulo correto | BackButton.tsx:38-51 getParentPath em '/orcamentos/<id>/editar' devolve '/orcamentos/<id>' → rótulo = o próprio id (comportamento latente: o componente não é renderizado nessa tela hoje) | contagem sobre inventario/estado/rotas.json: 105 das 120 rotas de produção sem entrada em routeLabels

**Como implementar.** Parar de manter uma terceira lista à mão. O app já tem pares endereço→nome bonito dentro do menu lateral (`navGroups` em src/components/layout/SidebarReorganized.tsx:66, com `label` e `href`), mas essa lista não é exportada. Mudança mínima: mover `navGroups` para `src/lib/navigation/nav-map.ts` (arquivo novo, só o move), exportar um `getRouteLabel(path)` derivado dela e usar em BackButton.tsx:56 e PersistentBreadcrumbs.tsx. No plano B, trocar o slug cru por "Voltar" sem complemento (nunca mostrar id nem hífen). Isso também elimina a duplicação do achado seguinte.

**Benefício.** O botão passa a falar a língua do negócio ("Voltar para Meus Kits") em vez de mostrar endereço de internet, e fecha a porta para um código interno aparecer num botão quando o voltar for espalhado pelas telas. O nome só precisa ser escrito em um lugar.

**Referência.** NN/g — "Speak the users' language" (heurística 2 de Nielsen); Material Design Writing: rótulos de navegação usam o nome do destino, não a rota.


### VOLT-9 · A mesma lista de nomes existe em dois arquivos e já divergiu

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** O dicionário de nomes de rota foi copiado nos dois componentes de navegação e as cópias já não são iguais: a trilha global conhece dois endereços que o botão de voltar não conhece. São duas fontes de verdade para o mesmo nome, já divergentes. Toda rota nova precisa ser cadastrada em dois lugares, e quem esquecer de um deles produz silenciosamente um rótulo feio quando aquele botão aparecer na tela.

**Evidência.** src/components/common/BackButton.tsx:8-26 — 16 chaves | src/components/common/PersistentBreadcrumbs.tsx:27-47 — 18 chaves, as mesmas 16 mais '/produto': 'Detalhe do Produto' (:30) e '/admin/temas': 'Skins' (:46) | nenhum dos dois importa o outro nem uma fonte comum (cada um declara seu `const routeLabels` local)

**Como implementar.** Resolvido pelo mesmo `src/lib/navigation/nav-map.ts` do achado anterior: os dois componentes passam a importar `getRouteLabel` e os dois blocos de dicionário são deletados (BackButton.tsx:8-26 e PersistentBreadcrumbs.tsx:27-47). Diff de ~40 linhas removidas, nada reescrito.

**Benefício.** Nome de tela escrito uma vez só. Para o dono: nenhuma rota nova nasce com rótulo errado por esquecimento, e renomear uma área do sistema é uma edição, não duas.


### VOLT-10 · No comparador de produtos, o voltar não tem plano B: em link direto o clique não faz nada

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** No comparador de produtos o voltar chama o histórico do navegador sem nenhum destino alternativo. Quando o usuário chega por link direto (e-mail, WhatsApp, atalho salvo, nova aba), não existe página anterior na aba: o clique simplesmente não produz efeito. O usuário clica, nada acontece, clica de novo — o caso clássico de "o sistema travou". O mesmo padrão aparece numa tela interna de testes, de impacto menor.

**Evidência.** src/pages/products/ComparePage.tsx:208 `<Button variant="ghost" size="icon" aria-label="Voltar" onClick={() => navigate(-1)}>` — sem fallback, no cabeçalho do caminho normal; /comparar é rota de produção (inventario/estado/rotas.json) e portanto alcançável por link direto | src/pages/PromoFlixPlayground.tsx:14 mesmo padrão (rota dev, impacto menor) | NOTA: em src/pages/admin/DiscountRequestDetailPage.tsx o voltar sem destino (:157) só existe no estado "pedido não encontrado" (:151-152); o fluxo normal já usa destino explícito em :178 `navigate('/admin/usuarios?tab=discounts')`

**Como implementar.** Substituir o `onClick={() => navigate(-1)}` pelo componente `BackButton` com destino explícito — `<BackButton fallbackPath="/produtos" />` em ComparePage.tsx:208 (e o equivalente em PromoFlixPlayground.tsx:14, se valer o esforço). Depois da correção do achado 1, elas herdam automaticamente a resolução correta de destino. Diff de 2 linhas por arquivo.

**Benefício.** Elimina o clique morto no comparador: quem abre uma comparação por link consegue sair da tela em vez de achar que o sistema congelou.


### VOLT-11 · O texto de ajuda do botão promete algo que o código não entrega

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** O texto de ajuda do botão global afirma, em negrito, que ele "mantém seu progresso anterior" e que é "diferente do Início". Mas quando a conta de histórico não bate, o mesmo botão manda o usuário para a página inicial — exatamente o que o texto diz que ele não faz, descartando o progresso. Promessa escrita na interface que o código não cumpre corrói a confiança: o usuário deixa de usar o botão.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:163-166 "Retorna para a <strong>página anterior</strong> que você visitou. Diferente do Início, ele mantém seu progresso anterior." | contradição no mesmo arquivo: :68 `navigate('/')` dentro do `else` de :66 leva para o Início, descartando o contexto | :64 a própria telemetria registra esse caso como destino '/'

**Como implementar.** Dois passos pequenos: (1) corrigir o comportamento via achado 1, de forma que o plano B passe a ser a rota pai da tela atual em vez de '/'; (2) encurtar o tooltip em PersistentBreadcrumbs.tsx:163-166 para uma linha factual ("Volta para a tela anterior"), removendo a promessa de "mantém seu progresso". O tooltip longo deixa de ser necessário quando o botão se chamar "Voltar".

**Benefício.** O que a interface promete passa a ser o que ela faz. Menos suporte do tipo "o voltar me jogou para o início e perdi o que eu estava fazendo".

**Referência.** NN/g — heurística 1 (visibilidade do estado do sistema) e 2 (correspondência entre sistema e mundo real).


---

## 2. Histórico, trilha de navegação e estado no endereço

> **Estado atual.** A trilha é a única navegação sempre visível (src/components/layout/MainLayout.tsx:169) e não cumpre o papel: o dicionário de nomes tem só 18 entradas (PersistentBreadcrumbs.tsx:27-47) e todo o resto do sistema aparece com rótulo cru gerado do próprio endereço ("Aprovacoes-desconto", "Reposicao"), enquanto a sidebar já tem os nomes certos (SidebarReorganized.tsx:66+); o nome do produto, orçamento ou cliente nunca aparece — o código descarta o id ou mostra "#0f8c1d2e..." (PersistentBreadcrumbs.tsx:97-102). Há ainda uma segunda trilha completa e morta, com nomes divergentes (PageHeader.tsx + navigation/Breadcrumbs.tsx), e 3 prefixos de endereço sem rota (/ferramentas, /mockups, /admin/cadastros/produto) que viram link quebrado em 5 telas. Na volta para listas o usuário perde o trabalho: o catálogo guarda filtros só em memória (useCatalogState.ts:113), a lista de clientes guarda a busca em useState (ClientsPage.tsx:32) e a lista de orçamentos reseta a rolagem e volta para 25 linhas (QuotesConfigurableList.tsx:130-131, :104).

### HIST-1 · 117 das 139 rotas aparecem com rótulo cru na trilha ("Aprovacoes-desconto", "Reposicao", "Comissoes")

`P1` · impacto **alto** · esforço **baixo** · ⚠️ sem segunda conferência

**O que acontece hoje.** O dicionário de nomes da trilha tem só 18 entradas. Para todo o resto o código pega o pedaço do endereço, coloca maiúscula na primeira letra e mostra assim — sem acento e com hífen. O usuário lê "Aprovacoes-desconto", "Limites-desconto", "Reposicao", "Inteligencia-comercial", "Usuarios". Parece erro de sistema justamente no elemento que deveria dizer com segurança onde a pessoa está.

**Evidência.** NAO VERIFICADO: src/components/common/PersistentBreadcrumbs.tsx:27-47 (dicionário `routeLabels`, 18 chaves) e :108 (`routeLabels[currentPath] || part.charAt(0).toUpperCase() + part.slice(1)`). Cruzando esse dicionário com inventario/estado/rotas.json: 117 segmentos de rota não têm rótulo próprio. A sidebar já tem o nome certo e acentuado de cada rota: src/components/layout/SidebarReorganized.tsx:66 em diante (`navGroups`, ex.: :128 `label: 'Reposição', href: '/reposicao'`).

**Como implementar.** Extrair o array `navGroups` de src/components/layout/SidebarReorganized.tsx:66 para um módulo próprio (ex.: src/lib/navigation/nav-tree.ts), exportando também um mapa derivado `href -> label`. Em PersistentBreadcrumbs.tsx:108, consultar esse mapa antes do `routeLabels` local, mantendo `routeLabels` só para caminhos fora da sidebar (/produto, /comparar). A sidebar passa a importar o array do novo arquivo, sem mudança visual.

**Benefício.** Todo endereço do sistema ganha nome em português correto na trilha, e ninguém precisa manter uma segunda lista à mão: o nome que está no menu é o nome que aparece na trilha.

**Referência.** Material Design / NN/g: rótulos de navegação devem usar a mesma linguagem do menu principal (consistência de nomenclatura)


### HIST-2 · A trilha nunca mostra o nome do produto, orçamento ou cliente

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Em toda tela de detalhe o usuário vê um código ou um rótulo genérico, nunca o nome do que está aberto. Em /clientes/<id> a trilha fica "Início > Clientes > #0f8c1d2e..."; em /produto/<id> e /orcamentos/<id> o código é descartado e a trilha termina em "Detalhe do Produto" ou "Orçamentos". Com duas abas abertas ou voltando de uma reunião, o vendedor não sabe qual cliente ou orçamento está na tela.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:97-102 — `if (isUuid || isNumericId) { ... if (prevPart === 'produto' || prevPart === 'produtos' || prevPart === 'orcamentos') { return; } items.push({ label: `#${part.slice(0,8)}...` }); }`. Não existe fonte de nome: `customItems` só é declarado (:53) e lido (:78), e o único render é src/components/layout/MainLayout.tsx:169 `<PersistentBreadcrumbs showBackButton />`, sem customItems. As telas de detalhe já calculam o nome certo: src/pages/products/ProductDetail.tsx:328, src/pages/clients/ClientDetailPage.tsx:44, src/pages/quotes/QuoteViewPage.tsx:206.

**Como implementar.** Criar um contexto mínimo (ex.: src/contexts/BreadcrumbTitleContext.tsx) com provider em src/components/layout/MainLayout.tsx (acima da linha 169) e um hook `useBreadcrumbResourceTitle(titulo)`. Cada página de detalhe chama o hook com o texto que já exibe (1 linha por página: ProductDetail, ClientDetailPage, QuoteViewPage, QuoteBuilderPage, CollectionDetailPage, MagazineEditorPage). Em PersistentBreadcrumbs.tsx:97-102, trocar o `return`/`#abc...` pelo título do contexto quando existir, mantendo o comportamento atual quando não houver. Ler só o cache do react-query não resolve: o orçamento vive em useState local (src/pages/quotes/quote-view/useQuoteViewData.ts:54).

**Benefício.** O usuário passa a ler "Início > Clientes > Metalúrgica Souza" e "Início > Orçamentos > ORC-2026-0481": sabe onde está, confere se abriu o registro certo e para de usar o título da aba do navegador como muleta.

**Referência.** NN/g — "Breadcrumbs: 11 Design Guidelines": o último nível deve ser o título da página atual, não um identificador técnico


### HIST-3 · O catálogo (tela inicial) perde todos os filtros ao voltar de um produto

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** No catálogo os filtros (categoria, cor, material, faixa de preço, tags, datas) existem só na memória da tela. Quando o usuário abre um produto e volta, tudo retorna ao padrão — só a busca por texto e a ordenação sobrevivem, porque essas duas ficam no endereço. Quem monta orçamento comparando 5 ou 6 produtos refaz o filtro a cada produto aberto.

**Evidência.** src/hooks/products/useCatalogState.ts:113 — `const [filters, setFilters] = useState<FilterState>(defaultFilters);` (nem endereço nem storage; o localStorage do arquivo é só :119 modo de exibição e :128 colunas). No endereço ficam apenas busca e ordem: :100 (`searchParams.get('search')`), :137 e :420 (`searchParams.get('sort')`). A tela /filtros, o outro acesso ao catálogo, faz o certo: src/pages/filters/useFiltersPageState.ts:35 (`useSearchParams`).

**Como implementar.** Migrar `filters` para o hook padrão do repo, src/hooks/common/useListUrlState.ts (já usado em 4 telas), começando pelos filtros de maior uso (categorias, faixa de preço, cor) e deixando os demais em estado local numa primeira entrega. Alternativa de diff ainda menor: serializar `filters` no endereço com `replace: true` dentro do efeito que já existe em useCatalogState.ts:415-454, onde o sort já é normalizado na URL.

**Benefício.** Quem filtra o catálogo e abre produtos volta para a mesma seleção, não para o catálogo inteiro — e passa a poder mandar o link do catálogo filtrado para um colega ou para o cliente.

**Referência.** NN/g: filtros de catálogo devem ser endereçáveis (deep-link) e sobreviver à navegação de ida e volta


### HIST-4 · Voltar para uma lista longa joga o usuário no topo e nas primeiras 25 linhas

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Ninguém guarda onde o usuário estava na lista, então a posição não volta. Na lista de orçamentos é certeza: o código zera a rolagem e volta ao bloco de 25 linhas sempre que os dados são recarregados. Quem estava no orçamento nº 80 e abriu um deles volta no topo da primeira página e tem que rolar e carregar tudo de novo.

**Evidência.** src/components/quotes/QuotesConfigurableList.tsx:104 (`const PAGE_SIZE = 25`), :123 (`useState(PAGE_SIZE)`), :130-131 (efeito com dependência `[quotes]` que faz `setVisibleCount(PAGE_SIZE)` e `scrollRef.current.scrollTop = 0`) e :412 (`overflow-y-auto`, rolagem em container interno). src/components/common/RouteScrollReset.tsx:46 (`if (navType === NavigationType.Pop) return;` — respeita o voltar, mas não restaura nada) e busca por `scrollRestoration` em src/ não retorna nada. Catálogo: src/hooks/products/useCatalogState.ts:250 (`useState(ITEMS_PER_PAGE)`). NAO VERIFICADO em navegador: o efeito na rolagem da janela (fora do container de orçamentos) é dedução a partir do código, não medição.

**Como implementar.** Criar src/hooks/common/useScrollRestore.ts (salva a posição em sessionStorage no unmount e no scroll com debounce; restaura num useEffect quando os dados terminam de carregar) e usá-lo em 2 lugares de alto tráfego: o container de src/components/quotes/QuotesConfigurableList.tsx:412 (passando o `scrollRef`) e a janela no catálogo. Guardar junto o `visibleCount`/`displayCount` na mesma chave para a lista voltar com a mesma quantidade de linhas. Não mexer em RouteScrollReset.tsx.

**Benefício.** Voltar de um orçamento ou de um produto devolve a lista na linha onde o usuário parou, sem rolar nem recarregar — é a diferença entre revisar 80 orçamentos e desistir no 20º.

**Referência.** NN/g / Material Design: "restore scroll position on back" é expectativa básica em listas paginadas por rolagem


### HIST-5 · Na tela de edição de orçamento, "Orçamentos" aparece na trilha mas não é clicável

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Em /orcamentos/<id>/editar a trilha mostra "Início > Orçamentos > Editar", mas "Orçamentos" é texto morto: não leva a lugar nenhum. O usuário no meio da edição não tem caminho de volta para a lista pela trilha — precisa achar o menu. É defeito de lógica: a regra que decide "este é o último item" se confunde quando o pedaço seguinte do endereço é escondido.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:110-118 — para `['orcamentos', <id>, 'editar']`, `nextIsSkippedId` é verdadeiro no índice 0 e :117 faz `const isLastVisible = index >= pathParts.length - 1 || nextIsSkippedId;`, marcando `orcamentos` como último mesmo havendo `editar` depois; :118 empurra o item sem `href`. Rota existe: src/routes/quote-routes.tsx:30 (/orcamentos/:id/editar, QuoteBuilderPage).

**Como implementar.** Em src/components/common/PersistentBreadcrumbs.tsx:117, trocar a condição por uma que olhe se existe segmento visível depois do id escondido (ex.: `const isLastVisible = index >= pathParts.length - 1 || (nextIsSkippedId && index + 2 >= pathParts.length);`). Uma linha, coberta pelos testes já existentes em src/components/common/PersistentBreadcrumbs.test.tsx.

**Benefício.** Quem está editando um orçamento volta para a lista em um clique, pela trilha, como em qualquer outra tela.

**Referência.** NN/g: todos os níveis da trilha, exceto o atual, devem ser links


### HIST-6 · Três prefixos de endereço viram link quebrado na trilha (erro 404) em 5 telas

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A trilha monta link para todo pedaço do endereço sem checar se aquele endereço é uma tela de verdade. Em /ferramentas/bi, /ferramentas/bi/comparar e /ferramentas/cobertura ela oferece "Ferramentas"; em /mockups/historico oferece "Mockups"; e no cadastro NOVO de produto do admin oferece "Produto". Nenhum desses três endereços existe — o clique cai em página não encontrada. Abrindo um produto já existente o link não aparece, porque ali o id é escondido.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:116-118 monta `href: currentPath` baseado apenas em `canNavigateTo`, e src/lib/navigation/restricted-routes.ts:56-63 só confere papel do usuário (dev/admin), nunca se a rota existe. No roteador: src/routes/tools-routes.tsx:85 (/mockups/historico), :88 (/ferramentas/bi), :89 (/ferramentas/bi/comparar), :95 (/ferramentas/cobertura), sem nenhum `path="/ferramentas"` nem `path="/mockups"`; catch-all `path="*"` → NotFound em src/routes/client-routes.tsx:62. O caso do admin só ocorre em /admin/cadastros/produto/novo (src/components/admin/products/useProductsManager.ts:369; src/pages/admin/AdminProductFormPage.tsx:631), onde `novo` não é id e `produto` ganha href para /admin/cadastros/produto, que não é rota.

**Como implementar.** Duas opções de diff mínimo, ambas em src/lib/navigation/nav-tree.ts (o módulo proposto no achado dos rótulos): (1) listar esses prefixos como "só rótulo, sem link" e, em PersistentBreadcrumbs.tsx:118, omitir o `href` quando o caminho estiver na lista; ou (2) apontar o link para a tela irmã existente (/ferramentas -> /ferramentas/bi, /mockups -> /mockups/historico). A (1) é menor e não inventa destino.

**Benefício.** Nenhum clique na trilha cai mais em página não encontrada — o usuário deixa de perder o contexto por um link que o próprio sistema ofereceu.

**Referência.** WCAG 2.2 2.4.4 (finalidade do link no contexto) e NN/g: nunca linkar níveis de trilha sem página correspondente


### HIST-7 · Existem dois sistemas de trilha no código; um deles está morto e com nomes divergentes

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Há duas implementações completas de breadcrumb. A que o usuário vê é a global do layout. A outra (PageHeader + Breadcrumbs) não é usada por nenhuma tela: é código morto com um segundo dicionário que já discorda do primeiro — nele /bi significa "Estoque", o que hoje é errado. Risco prático: qualquer tela nova que use PageHeader passa a mostrar duas trilhas empilhadas, com nomes diferentes para a mesma coisa.

**Evidência.** Nenhum arquivo importa PageHeader: `grep -rn "layout/PageHeader" src/` não retorna nada e `<PageHeader` só casa `<PageHeaderSkeleton />` em src/components/layout/SkeletonLoaders.tsx (152, 173, 197, 221, 249, 282). src/components/navigation/Breadcrumbs.tsx é importado unicamente por src/components/layout/PageHeader.tsx:2. Duas trilhas empilhadas são reais: PageHeader.tsx:20 (`showBreadcrumbs = true`) e :25 (renderiza `<Breadcrumbs />` por padrão), enquanto a global vem de src/components/layout/MainLayout.tsx:169. Dicionário divergente: src/components/navigation/Breadcrumbs.tsx:45 (`bi: 'Estoque'`) contra src/components/common/PersistentBreadcrumbs.tsx:27-47 (sem entrada para /ferramentas/bi).

**Como implementar.** Antes de apagar, aproveitar os ~46 rótulos úteis de src/components/navigation/Breadcrumbs.tsx:31-64 que faltam no dicionário ativo (ou descartá-los se o achado do nav-tree for feito). Depois remover src/components/layout/PageHeader.tsx (58 linhas) e src/components/navigation/Breadcrumbs.tsx (161 linhas) — nenhum teste os importa. Declarar PersistentBreadcrumbs como a única trilha.

**Benefício.** Uma só trilha no sistema: todo ajuste de nome ou comportamento feito uma vez vale para todas as telas, e desaparece o risco de uma tela nova nascer com duas trilhas contraditórias.

**Referência.** NN/g: uma única trilha por página; nomenclatura em fonte única


### HIST-8 · Na lista de clientes a busca é perdida a cada ida e volta

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A busca da lista de clientes vive só na memória da tela. O vendedor digita o nome do cliente, abre a ficha, volta — e encontra a lista inteira de novo, sem o texto digitado. Como nada vai para o endereço, também não existe link compartilhável para uma busca de clientes.

**Evidência.** src/pages/clients/ClientsPage.tsx:32 — `const [search, setSearch] = useState('');`; o arquivo (245 linhas) não importa `useSearchParams` nem `useListUrlState`. A filtragem é toda em memória sobre o resultado completo: :49-58 (`clients.filter(...)`) com `useCrmCompanies({ is_customer: true })` em :40.

**Como implementar.** Trocar o `useState` de src/pages/clients/ClientsPage.tsx:32 por `useListUrlState({ keys: { q: '' }, searchKey: 'q', debounceMs: 250 })` — o hook já existe em src/hooks/common/useListUrlState.ts e é usado assim em src/pages/quotes/useQuotesListPage.ts:42, já com debounce de digitação. Poucas linhas em um único arquivo.

**Benefício.** Buscar um cliente, abrir a ficha e voltar devolve a mesma busca; e o link da busca pode ser mandado para um colega.

**Referência.** NN/g: termos de busca e filtros pertencem ao endereço (deep-link + estado preservado no voltar)


### HIST-9 · Voltar para a lista pela trilha ou pelo menu apaga os filtros, mesmo quando eles estão no endereço

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Nos carrinhos os filtros ficam no endereço (bom: dá para compartilhar o link). Mas quando o usuário abre um carrinho e clica em "Carrinhos" na trilha, o sistema o manda para o endereço limpo: status, prazo, ordenação e busca somem. O mesmo vale ao voltar pelo menu, que aponta para a lista sem filtro. Só o botão de voltar do navegador devolve o que estava — e o usuário não tem como saber qual caminho preserva o trabalho.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:93-95 (o `currentPath` é montado só com os pedaços do caminho) e :118 (`items.push(isLastVisible || !navigable ? { label } : { label, href: currentPath })`) — nunca entra `location.search`. Caso real: src/pages/products/CartsListPage.tsx:124 (`CARTS_URL_KEYS = { status, deadline, sort, q }`) e :207 (`useListUrlState`), com as rotas /carrinhos e /carrinhos/:cartId em inventario/estado/rotas.json. Em /orcamentos/<id> o item "Orçamentos" nem é link (mesmo defeito do achado da tela de edição). O padrão de guardar caminho+query já existe no repo: src/components/security/LastInternalRouteTracker.tsx:17 (`${location.pathname}${location.search}${location.hash}`).

**Como implementar.** Guardar, por caminho de lista, a última query usada (sessionStorage, no estilo de src/lib/security/lastInternalRoute.ts). Pode ser gravado dentro de src/hooks/common/useListUrlState.ts (um useEffect que salva `location.search` sob a chave do pathname) e lido em PersistentBreadcrumbs.tsx:118 ao montar o `href`. Diff pequeno: 1 efeito no hook + 1 linha na montagem do href.

**Benefício.** Clicar em "Carrinhos" na trilha devolve a lista como o usuário a deixou (mesmo filtro, mesma ordem, mesma busca), em vez de obrigá-lo a refiltrar a cada ida e volta.

**Referência.** NN/g — "Preserve user state on back navigation" / WCAG 2.2 3.2.3 (navegação consistente)


### HIST-10 · Cada lista guarda (ou esquece) o estado do usuário de um jeito diferente

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Convivem três comportamentos para a mesma ação de voltar: listas que guardam tudo no endereço (orçamentos, carrinhos, comparar, estoque); favoritos, que é misto (ordem, modo de exibição e colunas voltam pelo navegador, mas só o filtro de drops está no endereço); e listas que esquecem tudo (clientes, filtros do catálogo). Para o usuário isso aparece como sistema instável: a mesma ação, em telas parecidas, às vezes preserva o trabalho e às vezes não.

**Evidência.** No endereço (`useListUrlState`): src/pages/quotes/useQuotesListPage.ts:42, src/pages/products/CartsListPage.tsx:207, src/pages/products/ComparePage.tsx:63, src/components/inventory/StockDashboard.tsx:132. Misto em favoritos: src/pages/products/FavoritesPage.tsx:155-157 (`loadViewMode()`, `loadGridColumns()`, `loadSort()` do storage) e :161-166 (lê `?filter=drops` da URL). Esquecendo tudo: src/pages/clients/ClientsPage.tsx:32 e src/hooks/products/useCatalogState.ts:113.

**Como implementar.** Fixar uma regra por tipo de informação e aplicá-la nas telas desalinhadas: o que define o CONTEÚDO visto (busca, filtro, ordenação, página) vai para o endereço via src/hooks/common/useListUrlState.ts; o que é PREFERÊNCIA pessoal (modo grade/lista, nº de colunas) continua no navegador. Em favoritos, mover só `sort` para o endereço e deixar `viewMode`/`gridColumns` onde estão. Registrar a regra no topo de src/hooks/common/useListUrlState.ts (que já se declara SSOT na linha 2) para novas telas nascerem certas.

**Benefício.** O usuário aprende uma vez como o sistema se comporta: filtro e busca sempre voltam e sempre podem ser compartilhados por link; preferência de visual sempre fica salva. Fim da loteria entre telas.

**Referência.** NN/g heurística 4 (consistência e padrões) / WCAG 2.2 3.2.3 (navegação consistente)


### HIST-11 · No celular, a trilha rola na horizontal sem nenhum sinal de que há mais conteúdo

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A trilha rola na horizontal com a barra de rolagem escondida, sem truncar no meio e sem indicar que há mais conteúdo à direita, e começa sempre pelo início. Em caminhos de 3 níveis visíveis a qualquer usuário (ex.: /ferramentas/bi/comparar, /magazine/<id>/print) o item mais importante — onde a pessoa está agora — tende a ficar fora da área visível no celular.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:136-139 — `'scrollbar-hide flex max-w-full items-center gap-3 overflow-x-auto text-sm'`: sem truncar, sem degradê de borda e sem `scrollIntoView` em todo o arquivo (grep vazio). Container estreito no mobile: src/components/layout/MainLayout.tsx:167 (`px-3 py-1 sm:px-4 lg:px-6`). São 12 rotas com 3+ níveis em inventario/estado/rotas.json, mas /admin/seguranca/* só aparece para dev (src/lib/navigation/restricted-routes.ts:18-21, remoção dos segmentos em :104-106) e /orcamentos/:id/editar rende só 3 itens porque o id é descartado. NAO VERIFICADO em navegador: o corte visual real no celular não foi medido (sem screenshot).

**Como implementar.** Duas mudanças pequenas em src/components/common/PersistentBreadcrumbs.tsx: (1) um `useEffect` que, ao mudar a rota, faz `scrollLeft = scrollWidth` no `<nav>` (precisa de ref interno, já que o `ref` externo é encaminhado), garantindo que o item atual apareça; (2) em telas pequenas, colapsar os níveis do meio em "…" quando houver mais de 3 itens, mantendo primeiro, penúltimo e atual — a peça de UI já existe (`BreadcrumbEllipsis` em src/components/ui/breadcrumb).

**Benefício.** No celular o usuário vê sempre em que página está e um "…" clicável no lugar dos níveis intermediários, em vez de uma faixa que parece cortada por engano.

**Referência.** Material Design 3 (breadcrumb/overflow: colapsar níveis intermediários no mobile) e WCAG 2.2 1.4.10 (reflow sem rolagem horizontal)


---

## 3. Feedback visual, transições e carregamento

> **Estado atual.** A infraestrutura de espera existe e e boa no papel — barra de progresso nprogress (src/routes/AppRoutes.tsx), mapa de esqueletos por rota, pre-carregamento por hover em todo o menu, monitor de tempo de esqueleto — mas a peca central esta desligada: em toda navegacao dentro do app o ponto de espera de src/components/layout/MainLayout.tsx:183 usa `<div className="p-6" />` e vence o mapa de esqueletos de src/routes/AppRoutes.tsx:87-89, deixando a area de conteudo branca. Junto com isso, a barra do topo nunca marca o fim real da espera e fica correndo na tela ja pronta, 43 das 139 rotas caem num esqueleto generico, nada e anunciado para leitor de tela na troca de rota e a preferencia de "reduzir movimento" do sistema nao chega as animacoes em JavaScript (104 arquivos usam framer-motion sem MotionConfig). Dos 9 achados levantados, 1 foi refutado pelo codigo (o pre-carregamento por hover ja cobre todo o menu, via src/lib/routePrefetch.ts) e 3 tiveram numeros ou sintoma corrigidos. As 8 correcoes restantes sao quase todas de 1 a 3 linhas, concentradas em MainLayout, SkeletonLoaders e MotionProvider.

### FEED-1 · O esqueleto de carregamento certo de cada tela nunca aparece na navegacao dentro do app

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O app tem um mapa completo de esqueletos por rota (catalogo, produto, orcamentos, clientes, admin, dashboard, ferramentas), mas ele esta pendurado no lugar errado da arvore: so vale para quem abre a URL direto ou da F5. Em toda navegacao feita dentro do app (clicar na sidebar, abrir um orcamento, ir para o admin) existe um segundo ponto de espera, mais interno, cujo conteudo de espera e uma caixa vazia — e e ele que manda. Na pratica header e menu ficam na tela e a area de conteudo fica BRANCA enquanto o pedaco de codigo da pagina baixa. Ha ainda um teste automatizado que fica verde achando que isso funciona, porque testa a funcao do esqueleto e nao a tela.

**Evidência.** src/components/layout/MainLayout.tsx:183 — `<Suspense fallback={<div className="p-6" />}>` envolvendo `<PageTransition>` + `{children || <Outlet />}` (linhas 195-197); e a fronteira de Suspense mais proxima das paginas, logo e ela que assume. O mapa de esqueletos esta um nivel acima, em src/routes/AppRoutes.tsx:87-89 (`fallback={<div onAnimationStart={...}>{getFallback(pathname)}</div>}`). Nenhuma rota tem Suspense proprio: src/routes/product-routes.tsx:22-43 e src/routes/quote-routes.tsx:20-45 montam os elementos lazy direto. O teste so cobre a funcao: src/tests/skeleton-coverage.test.ts:40 (`getFallback(path)` com assertivas apenas de `isValidElement`).

**Como implementar.** 1 linha em src/components/layout/MainLayout.tsx:183: trocar `fallback={<div className="p-6" />}` por `fallback={getFallback(location.pathname)}` e importar `getFallback` de '@/components/layout/SkeletonLoaders' (a variavel `location` ja existe na linha 57). AppRoutes continua igual e passa a cobrir so o primeiro carregamento.

**Benefício.** A area de conteudo deixa de ficar branca em toda navegacao do dia a dia e passa a mostrar o contorno da tela que esta chegando. O usuario ve na hora que o clique foi registrado e ja reconhece para onde esta indo, em vez de olhar um retangulo vazio e achar que travou.

**Referência.** NN/g — Response Times: ate 1s e preciso dar indicador visual de que o sistema esta respondendo; esqueleto que espelha o layout final reduz a percepcao de espera versus tela vazia.


### FEED-2 · A barra de progresso do topo nunca marca o fim da espera e fica correndo na tela ja pronta

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A barra fina do topo comeca no clique, e completada cedo demais — por um componente que esta acima do ponto de espera interno, ou seja assim que o roteador decide a rota e nao quando a pagina carrega — e no mesmo instante e reiniciada pelo componente de cima. O efeito visivel nao e "barra completa e desaparece": e uma barra que fica correndo durante a espera e continua correndo depois de a tela aparecer, porque nada sinaliza o fim real; ela so para na navegacao seguinte. O usuario perde a referencia de quando o sistema terminou de trabalhar.

**Evidência.** src/routes/AppRoutes.tsx:96-102 — `RouteSuspenseDone` chama `NProgress.done()` num efeito com dependencia `[pathname]`, renderizado dentro do Suspense externo (linha 90) mas ACIMA do ponto de espera de src/components/layout/MainLayout.tsx:183, onde a pagina realmente fica pendurada. No mesmo commit o efeito do componente pai roda depois e chama `NProgress.start()` em src/routes/AppRoutes.tsx:74; o unico `done()` restante e a limpeza da navegacao seguinte (src/routes/AppRoutes.tsx:81). CSS da barra existe em src/index.css:4-19 (`#nprogress`). NAO VERIFICADO: src/lib/lazyWithRetry.ts:19-33 com 3 tentativas e pausas de 1s/2s, que alongaria a espera real acima de 3 segundos.

**Como implementar.** Mover o sinal de conclusao para dentro do ponto de espera interno: criar `function RouteReady(){ useEffect(()=>{ NProgress.done(); },[]); return null; }` e renderiza-lo em src/components/layout/MainLayout.tsx ao lado de `{children || <Outlet />}` (dentro de `<PageTransition>`, linha 196). Em src/routes/AppRoutes.tsx remover o `NProgress.done()` do efeito de `RouteSuspenseDone` (linha 100), mantendo o `NProgress.start()` da linha 74.

**Benefício.** A barra passa a representar a espera de verdade: corre enquanto a tela carrega e para quando a tela aparece. O usuario volta a ter um sinal confiavel de "terminou", em vez de uma barra que continua animando sobre uma pagina ja pronta.

**Referência.** NN/g — Progress Indicators: um indicador que nao acompanha o processo real destroi a confianca no indicador; Material Design orienta que o progresso siga o processo, nao a intencao.


### FEED-3 · Quem liga "reduzir movimento" no sistema continua vendo a maioria das animacoes em JavaScript

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O CSS global desliga transicoes e animacoes feitas em CSS quando a pessoa pede menos movimento no sistema operacional. Mas a maior parte do movimento do app nao e CSS: e a biblioteca framer-motion, usada em 104 arquivos, que anima por JavaScript quadro a quadro e por isso ignora essa regra. O provedor central da biblioteca nao tem a configuracao que respeita a preferencia; alguns componentes isolados ja a respeitam por conta propria, mas a regra geral nao existe. Para quem tem enxaqueca vestibular, labirintite ou sensibilidade a movimento, o app continua deslizando e escalando elementos com a preferencia de acessibilidade ligada.

**Evidência.** src/components/providers/MotionProvider.tsx:19-23 — so `<LazyMotion features={loadMotionFeatures}>`, nenhum `MotionConfig`; `grep -rn "MotionConfig" src/` retorna zero ocorrencias, com 104 arquivos importando `from 'framer-motion'`. Exemplos de movimento com deslocamento: src/components/effects/PageTransition.tsx:107-113 (`itemVariants` com `y: 20`) e :160 (`FadeInView` com `initial={{opacity:0,y:20}}`). A regra global que so cobre CSS esta em src/index.css:62-71 (`transition-duration: 0.01ms !important`). Contraponto: src/hooks/ui/useReducedMotion.ts ja e usado em src/components/effects/MiniConfetti.tsx:36 e src/components/mockup/MockupClientSelector.tsx:74.

**Como implementar.** Em src/components/providers/MotionProvider.tsx, envolver o conteudo do `LazyMotion` com `<MotionConfig reducedMotion="user">` (importado de 'framer-motion'). Uma importacao e duas linhas; a biblioteca passa a anular transform/layout em todos os arquivos que a usam, mantendo os fades. Nao mexer nos componentes individuais.

**Benefício.** O app passa a obedecer a preferencia que a pessoa ja configurou no celular ou no computador, sem precisar de um botao novo dentro do sistema. Remove um motivo concreto de desconforto fisico (nausea, tontura) e fecha um item de acessibilidade que costuma aparecer em auditoria de cliente corporativo.

**Referência.** WCAG 2.2 — 2.3.3 Animation from Interactions (AAA) e a pratica de honrar prefers-reduced-motion; documentacao do framer-motion: `MotionConfig reducedMotion="user"`.


### FEED-4 · Nada e anunciado para leitor de tela quando a tela esta carregando ou troca

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Os esqueletos de carregamento sao blocos cinzas decorativos: nao tem marcacao que diga "estou carregando". O app ja tem mecanismos prontos de anuncio por voz, mas nenhum e usado na troca de rota. Para quem usa leitor de tela, clicar num item do menu produz silencio total durante toda a espera; depois o foco vai para o conteudo principal sem dizer que pagina e. A pessoa nao sabe se o clique foi registrado.

**Evidência.** src/components/ui/skeleton.tsx (arquivo inteiro, 21 linhas) — so um `div` com classes, sem `role`, `aria-busy` nem texto escondido; src/components/layout/SkeletonLoaders.tsx:22-32 (`makeSkeleton`) embala tudo num `div` sem papel acessivel (zero ocorrencias de `aria`/`role=` no arquivo); src/routes/AppRoutes.tsx:88 — div de espera sem `role="status"`. Infraestrutura pronta e ociosa: src/components/a11y/AccessibilityProvider.tsx:153-157 (regioes `role="status" aria-live="polite"` e `role="alert"`), src/components/a11y/AriaLive.tsx:17-20 (`announceStatus`), e ainda `RouteAnnouncer` (src/components/a11y/AriaLive.tsx:135-143) e `LoadingStateAnnouncer` (:147-169), exportados em src/components/a11y/index.ts:12-13 e sem nenhum uso no app. Em src/components/layout/MainLayout.tsx:94-103 ha apenas o foco programatico no conteudo principal, sem anuncio.

**Como implementar.** Duas mudancas pequenas: (1) em src/components/layout/SkeletonLoaders.tsx:22-32, acrescentar `role="status"`, `aria-busy="true"` e um `<span className="sr-only">Carregando {displayName}...</span>` no div raiz do `makeSkeleton` — cobre de uma vez todos os esqueletos de rota; (2) em src/components/layout/MainLayout.tsx:94-103, no efeito que ja roda na troca de rota, chamar `announceStatus` de src/components/a11y/AriaLive.tsx com o titulo da pagina (ou simplesmente montar o `RouteAnnouncer` que ja existe e nao e usado).

**Benefício.** Usuario de leitor de tela passa a ouvir "carregando" e depois o nome da tela, em vez de silencio. E o minimo para que a navegacao do app seja usavel sem visao, e e exigencia recorrente em compra corporativa e licitacao.

**Referência.** WCAG 2.2 — 4.1.3 Status Messages (AA) e 2.4.2 Page Titled; pratica padrao de SPA: anunciar mudanca de rota em regiao aria-live.


### FEED-5 · "Duplicar orcamento" fica sem nenhum sinal durante a operacao

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Duplicar um orcamento faz duas idas ao banco em sequencia (buscar o original com todos os itens e criar a copia). O menu fecha no clique e, ate a copia terminar, nao ha spinner, item desabilitado nem mensagem — a tela fica exatamente como estava. Em orcamento com muitos itens isso e alguns segundos de silencio, com risco real de o vendedor clicar duas vezes e criar duas copias. O aviso de sucesso e o "desfazer" existem e sao bem feitos, mas so aparecem no final.

**Evidência.** src/pages/quotes/QuoteViewPage.tsx:347-371 — o `onClick` do item "Duplicar" faz `const newQuote = await duplicateQuote(quote.id ?? '')` sem nenhuma propriedade `disabled` nem estado de ocupado; o aviso so vem depois, via `showUndoToast` (:356-366) e `navigate` (:367). A funcao e de duas etapas: src/hooks/quotes/useQuotes.ts:262-264 (`fetchQuote` do original) seguida da criacao da copia; o hook ja expoe um `isLoading` composto em src/hooks/quotes/useQuotes.ts:400 (incluindo `createMutation.isPending`), valor que a tela nao consome nesse botao.

**Como implementar.** Em src/pages/quotes/QuoteViewPage.tsx, criar `const [duplicating, setDuplicating] = useState(false)`, envolver a chamada de :349 com `setDuplicating(true)` / `setDuplicating(false)` em `finally`, e no `DropdownMenuItem` de :347 adicionar `disabled={duplicating}` e trocar o icone `Copy` por `Loader2 className="animate-spin"` quando `duplicating`. Alternativa de 1 linha: `toast.loading('Duplicando orcamento...')` antes do await, fechado no fim.

**Benefício.** O vendedor ve na hora que a duplicacao comecou e nao consegue clicar duas vezes, o que elimina a criacao de orcamentos duplicados — erro que depois alguem precisa limpar manualmente no CRM.

**Referência.** NN/g — Visibility of System Status (heuristica 1): toda acao acima de ~1s precisa de retorno imediato; Material Design orienta desabilitar o controle durante a operacao.


### FEED-6 · 43 das 139 rotas caem num esqueleto generico; telas de venda importantes entram nessa lista

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** O mapa de esqueletos cobre catalogo, produto, orcamentos, clientes, admin, dashboard e ferramentas. Tudo que nao casa com essas regras recebe um esqueleto generico de dois retangulos, sem relacao com a tela real — o usuario ve um desenho que nao e o da pagina e, quando o conteudo chega, tudo salta de lugar. Entre as rotas afetadas estao telas pesadas e voltadas ao cliente: a revista (lista, modelos, editor, impressao), a revista publica por link, tendencias de BI, simulador de frete, match de produtos, Dropbox e simulacao. Hoje esse generico so chega a aparecer em carregamento direto da URL/F5 e nas rotas publicas fora do MainLayout; na navegacao dentro do app a area fica branca (primeiro achado).

**Evidência.** src/components/layout/SkeletonLoaders.tsx:324-367 (`getFallback`) — a ultima linha, :367, e `return <GenericSkeleton />`, definido em :245-257 como `PageHeaderSkeleton` + dois `Skeleton className="h-40 w-full rounded-xl"`. Cruzando essas regras com inventario/estado/rotas.json (139 rotas, gerado_em 2026-11-30T12:48:04.554Z), 43 rotas caem no generico; descontando harness de dev e redirects, as de producao sao: /magazine, /magazine/templates, /magazine/:id, /magazine/:id/print, /magazine/print, /revista-publica/:token, /tendencias, /simulador-frete, /match, /dropbox, /simulacao, /external-db-test, /termos, /privacidade, /promoflix-playground.

**Como implementar.** Acrescentar duas regras em `getFallback` (src/components/layout/SkeletonLoaders.tsx, antes do `return <GenericSkeleton />` da linha 367): uma para `pathname.startsWith('/magazine') || pathname.startsWith('/revista-publica')` e outra para `/tendencias`, apontando para esqueletos que ja existem (`ToolsSkeleton` serve para tendencias; para revista, uma grade reaproveitando `ProductGridSkeleton` de src/components/loading/ModernSkeletons.tsx). Nao criar componente novo se um existente espelhar o layout.

**Benefício.** As telas de revista — o material que o vendedor manda para o cliente — param de carregar com um desenho que nao e o delas e de saltar quando o conteudo chega. Reduz a sensacao de app improvisado justamente nas telas que o cliente final ve.

**Referência.** NN/g — Skeleton Screens: o esqueleto so ajuda quando espelha a estrutura real; esqueleto errado gera deslocamento de layout (CLS) e desorientacao.


### FEED-7 · Quem usa spinner, quem usa esqueleto e quem usa texto varia de tela para tela

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Nao existe um padrao unico de "estou carregando" dentro das telas. Em 42 paginas o sinal e um spinner girando; em 53, esqueletos; e ha telas que so escrevem uma frase. O mesmo app parece tres produtos diferentes dependendo de onde o usuario esta, e o spinner solto no meio da tela e o pior dos tres: nao da pista do que vai aparecer e o conteudo salta quando chega.

**Evidência.** Contagem em src/pages (reproduzida): 42 arquivos .tsx com `animate-spin`, 53 com `Skeleton`, de 273 .tsx. Exemplos: src/pages/products/ProductMatchPage.tsx:166-168 — `<Loader2 className="mx-auto mb-4 h-12 w-12 animate-spin opacity-40" />` como unico estado de carregamento da area de resultados (acompanhado do texto "Carregando catalogo..." na :169, com um segundo spinner na :209) e o arquivo nao importa `Skeleton` em lugar nenhum; src/pages/magazine/MagazineListPage.tsx:454-456 — `<div role="status">Carregando revistas...</div>` em vez da grade de cartoes que vai aparecer.

**Como implementar.** Nao refatorar as 42 telas. Corrigir os dois casos de maior trafego com componentes que ja existem: em src/pages/magazine/MagazineListPage.tsx:454-456 trocar o texto por uma grade de 6 `Skeleton` com a medida do cartao da lista; em src/pages/products/ProductMatchPage.tsx:166-168 trocar o spinner pelo `ProductGridSkeleton` de src/components/loading/ModernSkeletons.tsx. Depois registrar na documentacao de componentes a regra "lista carrega com esqueleto, botao carrega com spinner".

**Benefício.** As duas telas param de dar um salto visual quando os dados chegam e passam a parecer parte do mesmo produto. A regra escrita evita que cada tela nova reinvente o proprio jeito de esperar.

**Referência.** Material Design — Progress indicators: indicador determinado/esqueleto para conteudo de pagina, spinner reservado para acoes pontuais e curtas.


### FEED-8 · A transicao entre telas nao tem saida, so entrada

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A transicao de pagina faz metade do trabalho: apaga o conteudo e manda aparecer de novo no mesmo ciclo, sem esperar nada. Nao existe desaparecimento suave do conteudo antigo — ele e cortado seco quando o no do DOM e trocado. Hipotese (nao observavel so pelo codigo): o conteudo novo pode ficar invisivel por um quadro antes de surgir, o que apareceria como um piscar. Somado a area branca do primeiro achado, a sequencia vista pelo usuario e: tela antiga corta, branco, tela nova surge em 300ms.

**Evidência.** src/components/effects/PageTransition.tsx:54-55 (`setMountedKey(location.pathname)` + `setOpacity(0)`) seguido de :60-62 (`requestAnimationFrame(() => setOpacity(1))`) no mesmo efeito, sem espera entre os dois; a opacidade inicial e 1 (`useState(1)`, :41) e o `key={mountedKey}` (:76) troca o no do DOM na mudanca de rota. O comentario HISTORICO do proprio arquivo (:24-29) registra que a versao anterior com AnimatePresence quebrava em navegacao e foi trocada por essa versao simplificada. A boa noticia: o `transition: 'opacity 300ms ease-out'` em estilo inline (:80) E neutralizado pela regra global `transition-duration: 0.01ms !important` de src/index.css:62-71, porque `!important` de folha de estilo do autor vence estilo inline — essa transicao respeita "reduzir movimento".

**Como implementar.** Menor mudanca que resolve: parar de fazer o fade com dois estados no mesmo ciclo. Em src/components/effects/PageTransition.tsx, remover o par `setOpacity(0)` (:55) + `requestAnimationFrame` (:60-62) e deixar o fade-in por conta de uma animacao CSS de entrada no div com `key` (ex.: classe `animate-in fade-in` do tailwindcss-animate, ja usado no projeto). Fazer isso depois de corrigir o achado do esqueleto, porque com esqueleto na tela o corte fica muito menos visivel.

**Benefício.** A troca de tela fica uma coisa so: o conteudo novo entra suave, sem quadro invisivel no meio. Mudanca pequena num arquivo que ja teve problema antes, entao vale rodar as telas de produto, novidades e reposicao para confirmar que o scroll continua bom.

**Referência.** Material Design — Motion: transicao de tela precisa de entrada E saida coordenadas; um quadro de conteudo invisivel e percebido como falha de renderizacao.


---

## 4. Consistência e padrões de interface

> **Estado atual.** Nao existe padrao de cabecalho de pagina: o componente oficial (src/components/layout/PageHeader.tsx:14) nao e importado por nenhuma tela, e o proprio manual do projeto (docs/PAGE_STRUCTURE_STANDARD.md:21-22, 46-49) manda cada tela montar o titulo a mao — e num formato diferente do componente. Medido no codigo: 52 combinacoes distintas de classe nos 107 titulos de src/pages (28 sem a fonte institucional), o botao global de voltar chamado "Teletransporte" com icone de raio (src/components/common/PersistentBreadcrumbs.tsx:146-151) convivendo com um "Voltar para X" de seta, e o dicionario de nomes de tela duplicado em dois arquivos (18 e 16 chaves) cobrindo 18 dos 139 enderecos de inventario/estado/rotas.json. A boa noticia e que a adocao incremental de padrao ja funcionou aqui: 80 das 103 paginas de rota usam o container canonico e 97 usam PageSEO.

### CONS-1 · O titulo das telas aparece em 52 estilos diferentes

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Cada tela escreve o proprio titulo, entao o nome da pagina aparece em 52 combinacoes distintas de tamanho, peso e fonte. Em algumas telas o titulo e grande, em outras medio, e em outras quase do tamanho de um subtitulo. Mais de um quarto dos titulos nao usa a fonte institucional do sistema. Ao trocar de tela o titulo "pula" de tamanho, e o produto parece montado por equipes diferentes.

**Evidência.** Contagem sobre a tag de abertura do <h1> em src/pages (273 arquivos .tsx): 107 titulos, 52 valores distintos de className, 79 com font-display e 28 sem. Mais frequentes: 13x "font-display text-3xl font-bold tracking-tight", 7x "flex items-center gap-2 font-display text-2xl font-bold text-foreground", 7x "font-display text-2xl font-bold text-foreground". Divergencias lidas: src/pages/admin/AdminFreteSettingsPage.tsx:107 (font-display text-3xl font-bold tracking-tight), src/pages/admin/DevChallengeExamplesPage.tsx:293 (text-3xl, SEM font-display), src/pages/admin/RolesPage.tsx:142 (font-display text-lg font-semibold), src/pages/admin/ObservabilityDashboard.tsx:51 (text-2xl font-bold, sem font-display), src/pages/PromoFlixPlayground.tsx:17 (text-3xl, sem font-display). Cinco dos 107 titulos sao sr-only (invisiveis por opcao de acessibilidade).

**Como implementar.** Eleger UMA classe de titulo (sugestao: a do manual, `font-display text-xl sm:text-2xl lg:text-3xl font-bold`, docs/PAGE_STRUCTURE_STANDARD.md:49) e expor como utilitaria unica em src/index.css (ex.: `.page-title`). Substituir so nas telas ja tocadas por outro motivo: 1 linha por arquivo, sem refactor.

**Benefício.** O titulo de qualquer tela passa a ter o mesmo peso visual, e o usuario encontra o nome da pagina sempre no mesmo lugar e tamanho. O produto deixa de parecer remendado.

**Referência.** Apple HIG — Typography: escala tipografica unica por hierarquia; Material Design 3 — Type scale


### CONS-2 · A mesma acao "voltar" tem dois nomes, dois icones e duas implementacoes

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O botao de voltar global se chama "Teletransporte" e usa o icone de um raio — nome inventado que nao diz nada para quem usa, e icone que no mercado significa "acao rapida", nao "voltar". O proprio tooltip precisa de um paragrafo explicando que ele volta para a pagina anterior. Em outras telas existe um botao diferente, "Voltar para X", com a seta para a esquerda. Os dois fazem a mesma coisa; o usuario aprende um e nao reconhece o outro.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:146 `aria-label="Teletransporte — Voltar"`, :148 `data-testid="back-teleport-button"`, :150 `<Zap className="h-3.5 w-3.5 text-sky-400 group-hover:animate-pulse" />`, :151 `<span className="inline">Teletransporte</span>`, import do Zap em :3; tooltip explicativo em :157-165. src/components/common/BackButton.tsx:3 importa ArrowLeft, :84 renderiza, :85 `Voltar para {parentLabel}`, :86 variante mobile "Voltar". Logica identica: PersistentBreadcrumbs.tsx:63-71 `window.history.length > 2 ? navigate(-1) : navigate('/')` e BackButton.tsx:58-64 `window.history.length > 2 ? navigate(-1) : navigate(targetPath)` — divergem so no destino de fallback (:69 sempre '/' contra :55 e :62, caminho-pai calculado).

**Como implementar.** Mudanca de 2 linhas, sem tocar na logica: em src/components/common/PersistentBreadcrumbs.tsx trocar o import `Zap` por `ArrowLeft` (:3), o icone (:150) e o texto/aria-label (:146 e :151) para "Voltar". Manter o data-testid="back-teleport-button" para nao quebrar src/components/common/PersistentBreadcrumbs.teleport.test.tsx.

**Benefício.** O botao de voltar passa a ser reconhecido de imediato em qualquer tela, inclusive por quem nunca viu o sistema. Elimina a necessidade de explicar o que e "Teletransporte".

**Referência.** NN/g — Jakob's Law: o usuario espera que o sistema funcione como os outros que ja conhece; Material Design — icone de navegacao para tras e a seta


### CONS-3 · O componente de cabecalho padrao existe mas ninguem usa — e o manual manda fazer na mao

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** O projeto tem um componente oficial de cabecalho de pagina pronto, e nenhuma tela o usa: zero importacoes. Em paralelo, o manual escrito do projeto manda cada pagina montar o titulo a mao, num formato diferente do componente. Resultado: tres formatos de titulo concorrentes e um componente padrao abandonado. E a causa raiz de quase toda a inconsistencia visual desta auditoria — nao existe um lugar unico onde ajustar o cabecalho de todas as telas.

**Evidência.** src/components/layout/PageHeader.tsx:14 exporta `PageHeader` e :48 `PageHeaderCompact`; busca por "PageHeader" em src/ e e2e/ retorna so o proprio arquivo (:5, :14, :21, :41, :48) e o componente diferente `PageHeaderSkeleton` em src/components/loading/ModernSkeletons.tsx:488 — zero importadores. Tres formatos de titulo em disputa: PageHeader.tsx:30 `font-display text-2xl font-bold tracking-tight`, PageHeaderCompact (PageHeader.tsx:51) `font-display text-lg font-semibold` em um <h2>, e o template do manual (docs/PAGE_STRUCTURE_STANDARD.md:46-49) `font-display text-xl sm:text-2xl lg:text-3xl font-bold`. docs/PAGE_STRUCTURE_STANDARD.md:21-22 exige "Exatamente um <h1> com data-testid=page-title-<slug> e classe font-display" e o template canonico (linhas 32-60) escreve <header> + <h1> a mao. Agravante: PageHeader.tsx:2 depende de src/components/navigation/Breadcrumbs.tsx, que e codigo morto — adota-lo como esta ressuscita codigo morto.

**Como implementar.** Decidir UM dos caminhos e registrar no manual, nao manter os dois. Caminho de menor diff: (1) reescrever src/components/layout/PageHeader.tsx para emitir o container e o <h1 data-testid> exatamente como docs/PAGE_STRUCTURE_STANDARD.md:46-49 descreve, sem a dependencia de src/components/navigation/Breadcrumbs.tsx (:2) e sem a variante divergente PageHeaderCompact (:48); (2) atualizar o template do manual para usar <PageHeader>; (3) adotar nas telas novas e nas que ja forem tocadas por outro motivo — sem refactor em massa.

**Benefício.** Passa a existir um lugar unico para mudar o cabecalho de todas as telas. Hoje, mudar o tamanho do titulo do sistema exige abrir dezenas de arquivos; depois, um so.

**Referência.** Material Design 3 — Top app bar: um padrao unico de cabecalho por tipo de tela; Design Systems (Nathan Curtis) — "um componente, uma fonte da verdade"


### CONS-4 · Contrato minimo de "cabecalho de pagina" e como adotar sem refactor global

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Hoje nao existe contrato: o manual descreve um formato, o componente padrao implementa outro, e as telas implementam 52. Qualquer decisao de produto sobre o topo das telas (padronizar o tamanho do titulo, organizar as acoes) custa uma edicao por tela. Falta o acordo escrito de quatro pecas e uma rota de adocao que nao exija parar o desenvolvimento.

**Evidência.** Evidencia acumulada desta auditoria: src/components/layout/PageHeader.tsx:14 (componente sem nenhum importador); docs/PAGE_STRUCTURE_STANDARD.md:21-22 e 46-49 (manual manda montar a mao, em formato diferente do componente); 52 combinacoes distintas de classe nos 107 <h1> de src/pages; src/components/layout/MainLayout.tsx:169 `<PersistentBreadcrumbs showBackButton />` (trilha e voltar ja sao globais). A adocao incremental de padrao JA funcionou neste repositorio: das 103 paginas de rota de src/routes/lazy-pages.ts, 80 usam o container canonico `max-w-[1920px]` e 97 usam PageSEO. Parte dos cabecalhos ja esta concentrada em componentes compartilhados (src/components/catalog/CatalogHeader.tsx:79, src/components/inventory/StockDashboard.tsx:440, src/components/clients/ClientDetailHeader.tsx:45, src/pages/products/product-detail/ProductDetailHero.tsx:242), logo o custo de padronizar e menor do que a contagem por arquivo sugere.

**Como implementar.** Contrato de 4 pecas: (1) TRILHA e (2) VOLTAR — ja globais em src/components/layout/MainLayout.tsx:169; a pagina NAO os declara, nunca (isso elimina por definicao o conflito entre BackButton e Teletransporte). (3) TITULO — exatamente um <h1>, classe unica do sistema e data-testid page-title-<slug>. (4) ACOES — no mesmo bloco do titulo, alinhadas a direita. Espacamento e do container (space-y-4), nao do cabecalho. Adocao em 4 passos independentes: escrever o contrato em docs/PAGE_STRUCTURE_STANDARD.md e criar `.page-title` em src/index.css; reescrever src/components/layout/PageHeader.tsx para emitir o contrato e apagar src/components/navigation/Breadcrumbs.tsx (codigo morto); regra de "toque" (tela nova nasce com <PageHeader>; tela aberta por outro motivo e convertida no mesmo PR, 1 a 3 linhas); ligar um guarda automatico que falhe quando uma pagina nao tiver exatamente um <h1> com o data-testid, no estilo dos guardas que o projeto ja usa.

**Benefício.** O topo de toda tela passa a ser uma decisao unica e barata: mudar o cabecalho do produto inteiro vira uma edicao em um arquivo, e telas novas saem corretas por padrao sem depender de alguem lembrar da regra.

**Referência.** Design Systems (Nathan Curtis) — adocao incremental por "regra do toque"; Material Design 3 — Top app bar como contrato de layout


### CONS-5 · Dois sistemas de trilha de navegacao, e o dicionario de nomes de telas esta duplicado em dois arquivos

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Existem duas implementacoes de trilha ("voce esta em: Inicio > Produtos"): a global, que aparece nas telas internas, e uma segunda, usada so pelo componente de cabecalho abandonado — ou seja, codigo morto. Pior: o dicionario que traduz endereco em nome legivel ("/colecoes" para "Colecoes") esta copiado em dois arquivos, com conteudo quase igual. Quem corrigir um nome em um lugar nao corrige no outro, e a trilha e o botao voltar podem mostrar nomes diferentes para a mesma tela.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:27-47 define `routeLabels` com 18 chaves (linhas 28-46); src/components/common/BackButton.tsx:8-26 define outro `routeLabels` com 16 chaves (linhas 9-25). Diferenca: '/produto' (PersistentBreadcrumbs.tsx:30) e '/admin/temas' (:46), ausentes no BackButton. src/components/navigation/Breadcrumbs.tsx e importado APENAS por src/components/layout/PageHeader.tsx:2, e o PageHeader nao tem importador nenhum em src/ ou e2e/ — a segunda trilha e codigo morto.

**Como implementar.** Duas acoes independentes e pequenas: (1) extrair o dicionario para um arquivo unico (ex.: src/lib/navigation/route-labels.ts) e importar nos dois componentes — hoje a duplicacao e literal, entao e mover o objeto uma vez e trocar duas declaracoes por imports; (2) apagar src/components/navigation/Breadcrumbs.tsx junto com a decisao sobre o PageHeader, ja que nada mais o usa.

**Benefício.** Corrigir ou acrescentar o nome de uma tela passa a ser feito em um lugar so, e acaba o risco de a trilha e o botao voltar discordarem sobre o nome da mesma tela.

**Referência.** DRY / fonte unica da verdade — Design Systems (Nathan Curtis); NN/g — Breadcrumbs: nomes devem corresponder exatamente ao titulo da pagina


### CONS-6 · So 18 dos 139 enderecos tem nome legivel na trilha — nos outros aparece o pedaco do endereco

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** O dicionario que da nome as telas na trilha cobre 18 enderecos, enquanto o inventario de rotas registra 139. Nas demais, a trilha mostra o proprio pedaco do endereco com a primeira letra em maiuscula — o usuario le "Inicio / Admin / Seguranca-chaves", sem acento e sem nome de negocio, em vez de "Administracao / Chaves de Seguranca". Como a trilha fica no layout principal, o defeito aparece em todas as telas internas do app (as de login e as de teste visual ficam fora).

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:27-47 define `routeLabels` com 18 chaves ('/', '/produtos', '/produto', '/filtros', '/novidades', '/colecoes', '/orcamentos', '/simulador', '/simulador-precos', '/mockup-generator', '/magic-up', '/favoritos', '/comparar', '/configuracoes', '/admin', '/seguranca', '/estoque', '/admin/temas'). O fallback esta em :108: `const label = routeLabels[currentPath] || part.charAt(0).toUpperCase() + part.slice(1);`. A trilha e renderizada em src/components/layout/MainLayout.tsx:169, e MainLayout so e montado pelo ProtectedAppLayout (src/routes/AppRoutes.tsx:61-66, aplicado em :176); as publicRoutes (:127) e as telas __visual (:133-172) ficam fora. inventario/estado/rotas.json tem 139 rotas (gerado_em 2026-11-30T12:48:04.554Z).

**Como implementar.** Depois de centralizar o dicionario (achado anterior), popular as entradas a partir de inventario/estado/rotas.json, que ja tem o nome da tela. E arquivo de dados, nao logica: gerar as entradas de uma vez e revisar os nomes com o dono. Nenhum componente muda.

**Benefício.** A trilha passa a dizer onde a pessoa esta em palavras de negocio, em todas as telas internas. E o indicador de localizacao mais barato de arrumar e um dos mais visiveis, porque aparece no app inteiro.

**Referência.** NN/g — Breadcrumbs: cada nivel deve usar o nome da pagina, nunca o segmento de URL; WCAG 2.2 — 2.4.8 Location (AAA)


### CONS-7 · Um punhado de botoes de voltar usa a seta fina, fora do padrao da seta cheia

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A seta cheia ja e o padrao de fato para "voltar de tela": 19 dos 25 botoes de voltar usam ela. Seis casos fogem disso e usam a seta fina de "item anterior". Em parte deles isso e aceitavel (voltar de passo dentro de um formulario ou de um tour), mas ha ao menos um caso de navegacao de tela de verdade com o desenho errado, e o olho registra como "dois botoes diferentes".

**Evidência.** Linhas com ArrowLeft junto de "Voltar": 19 em src/pages + src/components, entre elas src/pages/admin/AdminExternalDbPage.tsx:402 "Voltar para lista", src/pages/admin/AdminSegurancaChavesPage.tsx:43 "Voltar a Seguranca", src/pages/admin/DiscountRequestDetailPage.tsx:160 "Voltar", src/pages/admin/AdminConexoesStatusPage.tsx:143 "Voltar para Conexoes". Com ChevronLeft: 6 linhas, entre elas src/pages/products/SellerCartsPage.tsx:606 "Voltar aos carrinhos" (navegacao de tela — o desvio realmente comparavel) e src/components/admin/products/sections/ProductEngravingSection.tsx:208, :291, :433, :547. src/components/bi/BITourGuide.tsx:228 e ProductEngravingSection.tsx:208 sao "passo anterior", nao navegacao de tela, e ChevronLeft e convencao aceita ali. Totais brutos: 121 linhas com ArrowLeft e 85 com ChevronLeft em src/pages + src/components, misturando carrossel, paginacao e wizard.

**Como implementar.** Regra escrita de uma linha no manual: seta cheia (ArrowLeft) = voltar de tela; seta fina (ChevronLeft) = avancar/retroceder dentro de lista, carrossel ou passo de assistente. Corrigir por oportunidade, comecando por src/pages/products/SellerCartsPage.tsx:606, que e navegacao de tela.

**Benefício.** O usuario aprende um unico desenho para "voltar de tela" e para de hesitar em cada tela nova.

**Referência.** Material Design 3 — Icons: um icone por significado; NN/g — Consistency and Standards (heuristica 4)


### CONS-8 · "Voltar" e escrito de quatro maneiras gramaticais diferentes

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Os botoes de voltar completam a frase de forma inconsistente: "Voltar para X", "Voltar ao X", "Voltar a X" (com crase) e "Voltar a X" (sem crase). Em algumas telas o botao diz so "Voltar" e em outras nomeia o destino. Nao e grave, mas e o tipo de detalhe que faz o produto soar amador em demonstracao para cliente e dificulta padronizacao e traducao futuras.

**Evidência.** Contagem em src/pages + src/components: "Voltar para" 22 ocorrencias, "Voltar ao" 15, "Voltar a" (com crase) 3 e "Voltar a " (sem crase) 4 — quatro formas. Exemplos no mesmo modulo admin: src/pages/admin/AdminExternalDbPage.tsx:402 "Voltar para lista"; src/pages/admin/AdminSegurancaChavesPage.tsx:43 "Voltar a Seguranca" (sem crase); src/components/admin/products/sections/ProductEngravingSection.tsx:547 "Voltar a lista" (com crase); src/pages/admin/DiscountRequestDetailPage.tsx:160 so "Voltar".

**Como implementar.** Fixar no manual um padrao unico — sugestao: "Voltar para <Destino>" sempre (preposicao neutra, funciona com qualquer genero), e "Voltar" sozinho so quando o destino e obvio. Aplicar por oportunidade; e troca de texto, risco zero.

**Benefício.** Os botoes passam a soar como escritos pela mesma pessoa. Melhora a percepcao de acabamento em demonstracao comercial.

**Referência.** Material Design 3 — Writing guidelines: consistencia de voz e construcao de frase nos rotulos de acao


### CONS-9 · O mesmo botao de salvar aparece com maiusculas e minusculas trocadas — ate dentro de um mesmo dialogo

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A acao de salvar e escrita de dois jeitos. O caso mais claro esta dentro de uma unica caixa de dialogo: o titulo pergunta "Salvar rascunho do orcamento?" e o botao logo abaixo diz "Salvar Rascunho". O mesmo acontece entre telas. O verbo em si e consistente (nunca aparece "Gravar"); so a capitalizacao nao e.

**Evidência.** src/components/quotes/QuoteBuilderSummaryDialogs.tsx:99 "Salvar rascunho do orcamento?" contra :123 `aria-label="Salvar Rascunho"` e :130 "Salvar Rascunho" — mesmo dialogo, duas grafias. Entre telas: src/components/kit-builder/kit-summary/KitActionsBar.tsx:50 "Salvar rascunho" contra src/pages/tools/SimuladorWizard.tsx:336 "Salvar Rascunho". Contagens brutas em src/pages + src/components: "Salvar Rascunho" 22 / "Salvar rascunho" 8, "Salvar alteracoes" 3 / "Salvar Alteracoes" 2, "Salvar" 178 no total, "Gravar" 0 — mas as 8 de "Salvar rascunho" incluem comentario de codigo (src/pages/magazine/MagazineEditorPage.tsx:464 e :505) e teste (src/components/quotes/__tests__/QuoteBuilderSummaryColumn.saveDraft.test.tsx:62, :96, :147), entao um levantamento para correcao precisa excluir comentarios e testes.

**Como implementar.** Fixar no manual: primeira palavra maiuscula, resto minusculo ("Salvar rascunho"), que e o padrao do portugues. Comecar por src/components/quotes/QuoteBuilderSummaryDialogs.tsx:123 e :130 (o dialogo que se contradiz) e corrigir o resto nos arquivos ja tocados por outra tarefa, ignorando comentarios e testes.

**Benefício.** Acabamento mais profissional, sem custo de desenvolvimento relevante.

**Referência.** Material Design 3 — Writing: sentence case nos rotulos de botao


### CONS-10 · Duas fontes de verdade para o anel de foco do teclado, com transparencia diferente

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Os botoes nao estao sem indicador de foco: existe uma regra global no CSS que da anel a todo elemento focavel. O problema e haver duas fontes de verdade para o mesmo desenho — a classe do sistema de design e a regra global (que ainda esta duplicada no proprio arquivo de CSS). A cor principal aparece solida em um caso e a 45% de transparencia no outro, entao quem navega por teclado ve o destaque mudar de intensidade conforme o botao.

**Evidência.** src/components/ui/button.tsx:8 define `focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2` dentro do cva. src/index.css:716-721 define a regra UNIVERSAL `:focus-visible` com `box-shadow: 0 0 0 2px hsl(var(--background)), 0 0 0 4px hsl(var(--primary) / 0.45)`, e src/index.css:723-729 repete a mesma declaracao para `button:focus-visible, [role='button']:focus-visible` — redundante com a anterior. Diferenca visual real entre os dois desenhos: so a opacidade da cor principal (solida no shadcn, 45% na global); os dois sao vao + banda. Contagem propria em src/components + src/pages (parser que le a tag de abertura completa): 710 `<button>` crus, 621 sem classe de foco propria, logo recebendo o estilo global. Exemplos confirmados como <button> real: src/components/catalog/CatalogHeader.tsx:169, src/components/catalog/BulkVariantWizard.tsx:174 e :191, src/components/presentation/PresentationMode.tsx:171.

**Como implementar.** Alinhar a opacidade e apagar a regra duplicada: em src/index.css deletar o bloco 723-729 e deixar so a regra universal 716-721, ajustando a cor principal para o mesmo valor usado em src/components/ui/button.tsx:8. Um bloco de CSS; nao e preciso tocar nos 621 botoes.

**Benefício.** O destaque de teclado fica igual em todo o sistema, ajudando quem navega sem mouse. E item que aparece em auditoria de acessibilidade.

**Referência.** WCAG 2.2 — 2.4.11 Focus Not Obscured e 2.4.13 Focus Appearance (AAA); Material Design 3 — Focus indicators


### CONS-11 · O componente de cabecalho padrao discorda de si mesmo no espaco abaixo do titulo

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Nao existe um criterio unico para o respiro entre o titulo e o conteudo: o proprio componente padrao usa duas medidas diferentes nas suas duas variantes, e o manual resolve o espaco por um terceiro criterio (espacamento no container, sem margem no cabecalho). Nas telas, o quadro e menos caotico do que parece — os cabecalhos de administracao concordam na mesma medida. O risco e que, sem criterio escrito, cada tela nova escolha de novo e o conteudo passe a "subir e descer" entre telas.

**Evidência.** src/components/layout/PageHeader.tsx:23 usa `mb-6 space-y-4` e a variante compacta, :50, usa `mb-4` — dois criterios no mesmo arquivo. O template do manual (docs/PAGE_STRUCTURE_STANDARD.md:46) nao usa `mb-*`: resolve com `space-y-4` no container. Em src/pages, so 15 arquivos aplicam `mb-*` ao proprio <header>, com 4 medidas entre eles, e os tres cabecalhos de admin concordam em `mb-6` (src/pages/admin/RolesPage.tsx:139, src/pages/admin/PermissionsPage.tsx:184, src/pages/admin/RolePermissionsPage.tsx:275); `mb-8`/`mb-12` aparecem em templates de impressao da revista, que nao sao telas de navegacao (src/pages/magazine/components/templates/catalog/ListTemplate.tsx:17, src/pages/magazine/components/templates/corporate/CorporateExecutiveTemplate.tsx:16). 35 paginas usam <header> semantico.

**Como implementar.** Definir no manual que o espacamento e responsabilidade do container (`space-y-4`, como em docs/PAGE_STRUCTURE_STANDARD.md:46) e que o cabecalho nao carrega `mb-*`. Enquanto a adocao nao acontece, alinhar os dois valores dentro de src/components/layout/PageHeader.tsx (:23 e :50) para o mesmo criterio.

**Benefício.** O conteudo passa a comecar sempre na mesma altura, em qualquer tela, e telas novas nao reabrem a discussao de espacamento.

**Referência.** Material Design 3 — Spacing: escala de 4pt aplicada por token, nao por decisao local


### CONS-12 · Duas telas de administracao usam paleta de cores fixa e quebram no modo escuro

`P4` · impacto **baixo** · esforço **medio**

**O que acontece hoje.** O manual do projeto proibe cores fixas e exige as cores do tema. Duas telas de administracao ignoram isso e usam cinzas, brancos e vermelhos fixos. Cor fixa nao acompanha o tema: no modo escuro o texto e as caixas de aviso ficam com contraste errado. Uma dessas telas tambem nao usa a fonte institucional no titulo.

**Evidência.** src/pages/admin/ObservabilityDashboard.tsx tem 35 ocorrencias de cor fixa: :52 `<p className="text-sm text-gray-500">`, :77 `<p className="text-sm text-gray-500">Carregando...</p>`, :61 `bg-white ... hover:bg-gray-50` no botao, e border-red-200/bg-red-50/text-red-600 nas mensagens de erro; o titulo em :51 e `text-2xl font-bold`, sem `font-display`. src/pages/admin/AdminInfraOpsPage.tsx tem 15 ocorrencias de `text-gray-*`. Total em src/pages: 38 ocorrencias de `text-gray-*`. A regra violada esta em docs/PAGE_STRUCTURE_STANDARD.md:29-30: "Tokens semanticos (bg-background, text-foreground, border-border, var(--primary)) — nunca cores hardcoded"; o padrao do resto do sistema para texto secundario e `text-muted-foreground`.

**Como implementar.** Converter a paleta das duas telas inteiras, nao linhas isoladas: em src/pages/admin/ObservabilityDashboard.tsx trocar `text-gray-*` por `text-muted-foreground`, `bg-white`/`hover:bg-gray-50` do botao (:61) pelos tokens de superficie e as caixas de erro pelos tokens destructive, e acrescentar `font-display` ao titulo (:51); repetir em src/pages/admin/AdminInfraOpsPage.tsx.

**Benefício.** As duas telas passam a funcionar corretamente no modo escuro e deixam de ser a excecao visual do painel administrativo.

**Referência.** WCAG 2.2 — 1.4.3 Contrast (AA); Design tokens (W3C Design Tokens Community Group) — cor sempre por token semantico


---

## 5. Acessibilidade e inclusão (WCAG 2.2)

> **Estado atual.** O app está mais bem servido de acessibilidade do que parecia: o atalho "pular para o conteúdo" funciona (MainLayout.tsx:121), o foco vai para o conteúdo principal a cada troca de tela (MainLayout.tsx:94-104), as regiões de anúncio por voz estão ativas (App.tsx:89), o título da aba muda por rota via react-helmet-async (PageSEO.tsx:69-71) e 366 de 374 botões de ícone têm rótulo. O que sobra são pontas soltas: 2 dos 3 atalhos de teclado apontam para destinos que não existem, o conteúdo principal carrega uma referência quebrada, o menu lateral se anuncia duas vezes e 8 botões de ícone não dizem o que fazem. A rede de proteção é parcial: os testes de componente com axe (~45 arquivos) bloqueiam o deploy no Gate 2, mas a checagem de página inteira (Lighthouse) não bloqueia (deploy-gates.yml:706) e visita só 2 das 120 rotas, e contraste de cor não é medido em nenhum ponto. Os 4 primeiros achados se resolvem com cerca de 10 linhas em 3 arquivos.

### ACES-1 · 2 dos 3 atalhos de teclado do topo da página não levam a lugar nenhum

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O atalho invisível que aparece ao apertar Tab ("Pular para o conteúdo principal") funciona. Mas junto dele existem outros dois — "Ir para a navegação" e "Ir para a busca" — cujos destinos não existem em nenhum lugar do app. Quem navega por teclado aperta Tab, vê o atalho, aciona e nada acontece: o foco não sai do lugar. É pior do que não ter o atalho, porque a pessoa acredita que pulou e continua perdida.

**Evidência.** src/components/common/SkipToContent.tsx:14-17 define os 3 links (#main-content, #main-navigation, #search); o componente está montado em src/components/layout/MainLayout.tsx:121. id="main-content" existe em src/components/layout/MainLayout.tsx:177. Já id="main-navigation" e id="search" têm ZERO ocorrências em index.html e src/ (o único resultado de 'main-navigation' é a própria linha 15 do SkipToContent; id="search" só aparece como id="search-suggestions" em SearchWithSuggestions.tsx:175, que é um autocomplete, não destino de âncora). Existe ainda um segundo componente homônimo nunca usado em src/components/a11y/AccessibilityProvider.tsx:164 (exportado como A11ySkipToContent em src/components/a11y/index.ts:5), que não altera o achado.

**Como implementar.** Dois arquivos, 3 linhas: (1) em src/components/layout/SidebarReorganized.tsx:619 acrescentar id="main-navigation" ao <aside> que já existe; (2) em src/components/common/SkipToContent.tsx:16 remover o item { href: '#search' } do array defaultLinks — a busca é um diálogo aberto por botão (src/components/layout/Header.tsx:257, aria-label="Abrir busca global"), não uma região fixa da página, então não dá para apontar um atalho para ela sem inventar estrutura nova.

**Benefício.** Os atalhos passam a cumprir o que prometem: em uma tecla a pessoa chega ao menu lateral em vez de atravessar o cabeçalho item por item. E elimina um atalho morto que hoje engana quem usa teclado ou leitor de tela.

**Referência.** WCAG 2.2 — 2.4.1 Bypass Blocks (A) e 4.1.2 Name, Role, Value; axe-core regra "skip-link" (destino precisa existir)


### ACES-2 · O anúncio de troca de página por voz está escrito no código e nunca foi ligado

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Existe um componente feito para anunciar "Navegou para X" a cada troca de tela, mas ele nunca foi colocado em nenhuma parte do app — é código pronto e parado. A troca de tela não passa em silêncio, porque o foco já é movido para o conteúdo principal e o leitor de tela anuncia essa região. O que falta é o nome da página: o foco cai sempre no mesmo bloco chamado "Conteúdo principal", então a pessoa sabe que algo mudou, mas não sabe para onde foi.

**Evidência.** src/components/a11y/AriaLive.tsx:136-144 define RouteAnnouncer({title}) chamando announce(`Navegou para ${title}`); as duas únicas referências em src/ são essa definição e a reexportação em src/components/a11y/index.ts:12 — nenhum uso. A infraestrutura está ativa: src/App.tsx:89 monta <AriaLiveProvider> e src/components/a11y/AriaLive.tsx:104-114 renderiza as regiões role="status"/aria-live="polite" e role="alert"/aria-live="assertive". Contraponto que reduz o achado: src/components/layout/MainLayout.tsx:94-104 já chama mainRef.current?.focus({ preventScroll: true }) a cada mudança de location.pathname.

**Como implementar.** Uma linha em src/components/layout/MainLayout.tsx, ao lado do <PersistentBreadcrumbs> da linha 169: <RouteAnnouncer title={rotuloDaRota} />. O rótulo da tela já existe pronto no dicionário routeLabels de src/components/common/PersistentBreadcrumbs.tsx:27 (usado pela trilha de navegação) — basta aproveitar o último item da trilha. Não cria componente nem dependência nova.

**Benefício.** A troca de tela passa a ser falada com o nome da página, e não só como "conteúdo principal". Aproveita trabalho já pago, em vez de escrever algo novo.

**Referência.** WCAG 2.2 — 4.1.3 Status Messages (AA); padrão de SPA recomendado pelo WAI (route announcer)


### ACES-3 · O menu lateral é anunciado duas vezes como "navegação" (uma delas sem nome)

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A barra lateral declara-se região de navegação com o nome "Menu principal". Dentro dela, o bloco com a lista de links se declara navegação outra vez — e sem nome. Para quem usa leitor de tela e pede a lista de regiões da página, aparecem duas navegações aninhadas, uma delas anônima, além da trilha de breadcrumbs que é uma terceira. A pessoa não sabe qual escolher e precisa entrar em cada uma para descobrir.

**Evidência.** src/components/layout/SidebarReorganized.tsx:619 abre o <aside>, com role="navigation" na linha 622 e aria-label="Menu principal" na 623. Dentro dela, src/components/layout/SidebarReorganized.tsx:689-695 — <nav> apenas com className, sem aria-label nem aria-labelledby. Para comparação, a trilha está corretamente nomeada: src/components/common/PersistentBreadcrumbs.tsx:132-135 (<nav> com aria-label="Breadcrumb" na linha 135).

**Como implementar.** Um arquivo, duas edições pequenas: em src/components/layout/SidebarReorganized.tsx remover role="navigation" (linha 622) e aria-label="Menu principal" (linha 623) do <aside> e passar esses dois atributos — mais o id="main-navigation" do primeiro achado — para o <nav> da linha 689. O <aside> continua sendo a moldura visual; o <nav> passa a ser a única região de navegação do menu, com nome.

**Benefício.** A lista de regiões da página fica limpa e com nomes distintos (Menu principal, Breadcrumb, Conteúdo principal). De quebra, resolve o destino do atalho "Ir para a navegação".

**Referência.** WCAG 2.2 — 1.3.1 Info and Relationships (A); W3C ARIA Authoring Practices: landmarks repetidos precisam de rótulo único


### ACES-4 · 8 botões só com ícone não dizem o que fazem (de 374 verificados)

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A maior parte do app está bem resolvida: de 374 botões de ícone, 366 têm rótulo. Os 8 que faltam são anunciados pelo leitor de tela apenas como "botão". Cinco deles estão em telas de uso real — limpar a seleção de cliente nos favoritos, apagar item do histórico do BI, voltar das preferências de notificação, abrir configurações do drawer e enviar mensagem no copilot do BI; os outros 3 estão em páginas internas de teste. Importante: envolver o botão em um Tooltip não resolve, porque a dica só aparece no mouse e não vira nome do botão para o leitor de tela.

**Evidência.** Varredura das tags <Button>/<button> com size="icon" em src/**/*.tsx (fora de testes), conferindo aria-label, aria-labelledby, title e texto sr-only: 374 ocorrências (número da varredura, não reconferido). Sem rótulo nenhum, lidos linha a linha: src/components/favorites/FavoritesClientPicker.tsx:81-88; src/components/bi/ClientSelector.tsx:127-137; src/components/notifications/NotificationDrawer.tsx:467-474 e :505-511 (este só com Tooltip); src/components/bi/BIAiCopilot.tsx:252-254; src/pages/PromoFlixPlayground.tsx:14-16; src/pages/admin/StorageTestPage.tsx:325-332 e :333-340. Um caso da lista original caiu por ser falso positivo: src/pages/tools/VisualSearchPage.tsx:539-545 tem texto 'ON'/'OFF' na linha 545, o que já dá nome ao botão. Contraexemplo correto no mesmo arquivo do drawer: src/components/notifications/NotificationDrawer.tsx:490-498 com aria-label="Exportar CSV".

**Como implementar.** Acrescentar aria-label em cada um dos 8 botões, reusando o texto do Tooltip quando houver. 8 linhas, 7 arquivos. Priorizar os 5 de fluxo real (FavoritesClientPicker, ClientSelector, NotificationDrawer x2, BIAiCopilot); PromoFlixPlayground e StorageTestPage são páginas internas.

**Benefício.** Fecha a última lacuna de rótulos nos botões de ícone, com esforço mínimo porque mais de 97% já está pronto. Quem usa leitor de tela deixa de apertar botão às cegas em ações que apagam dados.

**Referência.** WCAG 2.2 — 4.1.2 Name, Role, Value (A); axe-core regra "button-name"


### ACES-5 · Botões de 20px ou menos em telas de venda reprovam o tamanho mínimo de alvo (6 casos verificados)

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** A regra atual de acessibilidade (WCAG 2.2, nível AA) exige 24x24 pixels para qualquer alvo clicável. Há botões bem abaixo disso em telas de uso diário, incluindo um que apaga item do histórico de clientes no BI, e dois casos extremos de 6px e 8px (as bolinhas de navegação de slide e de página). Quem tem tremor, usa o celular com uma mão ou tem pouca precisão motora erra o clique. A varredura automática desta análise apontou cerca de 40 botões pequenos, mas esse número não é confiável: ela lê só a classe de altura e ignora área de toque estendida por CSS, já tendo produzido 3 falsos positivos.

**Evidência.** Casos pequenos confirmados por leitura: src/components/bi/ClientSelector.tsx:105-108 ("Limpar", h-5 = 20px) e :127-137 (h-5 w-5, removeFromHistory — apaga do histórico); src/components/kit-builder/KitBuilderHeader.tsx:264-268 (h-5); src/components/kit-builder/KitCollaborationPanel.tsx:153-156 (h-5 w-5); src/components/presentation/PresentationMode.tsx:363-367 (h-1.5 = 6px); src/pages/magazine/templates-gallery/TemplatePreviewDialog.tsx:499-506 (h-2 = 8px). Já mitigados e contados errado pela varredura: src/components/kit-builder/SelectedItemsBadges.tsx:139-142, :152-155 e :161-166 — h-5 w-5 com before:absolute before:inset-[-12px], alvo efetivo de ~44px (inclui o remover-item-do-kit, data-testid="remove-kit-item"). O total de ~40 vem da varredura e precisa ser recontado com a regra "altura da classe OU inset de before/after".

**Como implementar.** Não é refactor: é trocar a classe de altura/largura caso a caso. Padrão mínimo: h-5 w-5 vira h-6 w-6 (24px) mantendo o ícone no tamanho atual (h-3.5 w-3.5) — a área cresce, o desenho não. Começar por bi/ClientSelector.tsx:105 e :127 e pelos dois de kit-builder, que são fluxo de venda. Para os casos de 6px e 8px, usar área invisível maior (before:absolute before:-inset-2), como já é feito em SelectedItemsBadges.tsx. Antes de publicar qualquer total, rodar a recontagem considerando o inset de pseudo-elemento.

**Benefício.** Menos cliques errados no celular, em especial no botão que apaga histórico. O padrão de área de toque estendida já existe no próprio repo, então é repetir uma solução conhecida.

**Referência.** WCAG 2.2 — 2.5.8 Target Size (Minimum), AA: 24x24 CSS px


### ACES-6 · O conteúdo principal aponta para um título que não existe

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** O bloco de conteúdo principal declara que seu nome vem de um elemento chamado "main-heading", que não existe em lugar nenhum do app. O nome da região não se perde — ele continua vindo do rótulo fixo "Conteúdo principal" que está no mesmo bloco. O efeito real é um atributo inválido que qualquer verificador automático de acessibilidade acusa como erro, ou seja, um ponto de falha garantido em auditoria.

**Evidência.** src/components/layout/MainLayout.tsx:175-182 — o <main> abre em 175 com id="main-content" (177), role="main" (179), aria-label="Conteúdo principal" (180) e aria-labelledby="main-heading" (181) ao mesmo tempo. Busca por 'main-heading' em src/ retorna exatamente 1 resultado: a própria linha 181.

**Como implementar.** Apagar a linha 181 (aria-labelledby="main-heading") de src/components/layout/MainLayout.tsx. Remover é seguro justamente porque o aria-label da linha 180 já dá o nome da região. Diff de 1 linha.

**Benefício.** Tira um erro que qualquer auditoria automática aponta, sem risco de mudar comportamento. Limpa o alvo do atalho "Pular para o conteúdo".

**Referência.** WCAG 2.2 — 4.1.2 Name, Role, Value (A); axe-core regra "aria-valid-attr-value"


### ACES-7 · Botões de voltar ficam abaixo do tamanho recomendado para o dedo

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Os dois botões mais usados para se locomover — o "Teletransporte" da barra de trilha e o botão de voltar das telas de permissões — têm 28px e 32px de altura. Isso cumpre o mínimo obrigatório (24px), mas fica bem abaixo dos 44px que Apple e Google recomendam para alvo de dedo. No celular, um botão de 28px exige precisão e é o tipo de alvo em que a pessoa erra e acaba clicando no item da trilha ao lado.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:144-148 — o botão com data-testid="back-teleport-button" (linha 148) tem h-7 (28px) na className da linha 147; montado globalmente em src/components/layout/MainLayout.tsx:169 (<PersistentBreadcrumbs showBackButton />). src/components/common/BackButton.tsx:79 — className com 'group -ml-2 h-8 gap-1.5 px-2' (32px), usado em 4 telas: src/components/kit-builder/KitBuilderHeader.tsx:200, src/pages/admin/RolePermissionsPage.tsx:276, src/pages/admin/RolesPage.tsx:140, src/pages/admin/PermissionsPage.tsx:185. O tema já existe no repo, mas só para um componente: e2e/ui/calendar-tap-targets.spec.ts.

**Como implementar.** Uma linha: em src/components/common/PersistentBreadcrumbs.tsx:147, trocar h-7 por h-9 md:h-7 (36px no celular, 28px no desktop, onde há mouse). Mantém o desenho compacto na tela grande, onde a barra de trilha é apertada. Mesmo tratamento em src/components/common/BackButton.tsx:79 (h-8 vira h-10 md:h-8), opcional.

**Benefício.** Menos erro de clique no botão de voltar, que é o mais usado do app, sem engordar a barra no desktop.

**Referência.** Apple HIG: alvo mínimo 44x44pt; Material Design: 48x48dp; WCAG 2.2 2.5.5 Target Size (Enhanced), AAA: 44x44 px


### ACES-8 · A checagem de acessibilidade de página inteira não bloqueia deploy e cobre 2 das 120 rotas

`P4` · impacto **baixo** · esforço **medio**

**O que acontece hoje.** A rede de proteção é parcial, não inexistente: os testes de componente com axe (cerca de 45 arquivos) rodam no gate de testes unitários, que é obrigatório e reprova o deploy. O que não bloqueia é a checagem da página inteira (Lighthouse): se a nota de acessibilidade cair de 90 para 40, o deploy acontece igual e ninguém é avisado. Pior, essa checagem só visita 2 endereços — login e home — de 120 rotas de produção. Falhas de layout global, que é onde estão os achados deste relatório, ficam exatamente nesse ponto cego.

**Evidência.** .github/workflows/deploy-gates.yml:700-706 — job "Gate 4 - Lighthouse CI" com continue-on-error: true e comentário de gate opcional; a linha 991 confirma que ele ficou fora do needs do Gate Final. Em contrapartida, deploy-gates.yml:523-528 (Gate 2 - Unit Tests, vitest) é bloqueante e está no needs do Gate Final (:987) — é nele que roda a suíte de axe de componente. .lighthouserc.json: collect.url lista apenas ["http://127.0.0.1:4173/auth", "http://127.0.0.1:4173/"] e a asserção categories:accessibility exige minScore 0.90, anulada pelo continue-on-error. Ferramentas presentes em package.json:416, 428, 439, 445. Contagem real de arquivos a11y/axe no repo: 47 caminhos (~45 testes).

**Como implementar.** Duas mudanças pequenas no CI, por PR (.github/** é governança): (1) em .lighthouserc.json acrescentar à collect.url as 3 rotas de maior uso (catálogo de produto, orçamento, kit builder) além das 2 atuais; (2) em vez de remover o continue-on-error do job inteiro na deploy-gates.yml:706 (que puxaria performance e SEO junto), criar um passo/gate pequeno só com `npx lhci assert` na categoria accessibility, esse sim bloqueante. Não mexer nos outros gates.

**Benefício.** Impede que o app perca acessibilidade de página silenciosamente a cada deploy e amplia a checagem das 2 telas atuais para as telas onde o dinheiro acontece.

**Referência.** WCAG-EM (metodologia de avaliação W3C): a amostra precisa cobrir telas representativas, não só a home


### ACES-9 · Contraste de cor não é medido em nenhum ponto do processo

`P4` · impacto **baixo** · esforço **medio**

**O que acontece hoje.** Contraste é o item de acessibilidade que mais afeta usuário comum (luz do sol no celular, monitor ruim, visão cansada) e é o único desligado nas duas checagens automáticas do repo: nos testes de componente a regra foi desativada de propósito, e no Lighthouse ela só emite aviso. Hoje a base escura do tema está confortável, então não há falha comprovada. O risco é de regressão: trocar um token de cor ou um fundo pode deixar texto ilegível e nada acusa.

**Evidência.** tests/a11y/axe-helper.ts:19 — "color-contrast": { enabled: false } dentro de configureAxe, com o comentário em :11-12 explicando que jsdom não aplica o CSS do Tailwind. .lighthouserc.json — "color-contrast": ["warn", { "minScore": 0.9 }] nos dois blocos de assertMatrix, e o job que roda isso é o mesmo com continue-on-error (.github/workflows/deploy-gates.yml:706). Estado atual confortável: src/index.css:200 define --background com luminosidade 3% e src/index.css:239 define --muted-foreground com 78% — contraste folgado, sem falha demonstrada hoje.

**Como implementar.** Como o axe em jsdom não mede contraste, a medição real precisa rodar no navegador: aproveitar o Playwright que já existe e criar um único spec em e2e/ injetando @axe-core/playwright (já instalado, package.json:416) com a regra color-contrast LIGADA, visitando 4-5 rotas. 1 arquivo novo de ~25 linhas, nenhum código de produção tocado. Não alterar tokens de cor agora — não há evidência de falha.

**Benefício.** Transforma "está bom hoje" em "continua bom amanhã": qualquer mudança de cor que deixe texto ilegível aparece antes do deploy, em vez de chegar como reclamação de cliente.

**Referência.** WCAG 2.2 — 1.4.3 Contrast (Minimum), AA: 4.5:1 para texto normal, 3:1 para texto grande


---

## 6. Celular, tablet e gestos

> **Estado atual.** O app tem peças mobile de verdade — barra inferior com 5 itens e ação rápida (src/components/mobile/SmartMobileNav.tsx:26-33), menu lateral em sobreposição abaixo de 1023px (src/components/layout/SidebarReorganized.tsx:495), gaveta de resumo do carrinho e barra de ações do produto — mas elas não conversam entre si: quatro limites de tela diferentes para "celular" e vários elementos fixos no rodapé em camadas conflitantes. Há duas sobreposições reais: o botão "voltar ao topo" cobre o item "Carrinhos" da barra, e o resumo do carrinho fica inteiro atrás da navegação. No celular não existe "Voltar" na zona do polegar (só a pastilha "Teletransporte" de 28px no topo, explicada apenas em dica de mouse), e o fluxo que gera receita é o mais afetado: a tabela de itens do orçamento exige ~524px de largura dentro de um contêiner que proíbe rolagem horizontal (src/components/quotes/QuoteItemsTable.tsx:428-436, :499).

### MOBI-1 · Botão "Voltar ao topo" fica em cima do último item da barra inferior

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O botão redondo de voltar ao topo aparece a 24px do rodapé, à direita, numa camada acima da barra de navegação. Como a barra ocupa cerca de 64px de altura e o último item dela ("Carrinhos") termina a ~14px da borda direita, o botão redondo de 44px pousa exatamente em cima dele. Quem tenta tocar em "Carrinhos" aciona "voltar ao topo".

**Evidência.** src/components/common/ScrollToTopButton.tsx:78 'fixed right-6 z-[60] rounded-full p-3', :88-91 (bottom padrão '1.5rem' quando não recebe bottomOffset), :101 (ícone h-5 w-5 → botão de 44px), :24 (aparece após 150px de rolagem); src/components/layout/GlobalOverlay.tsx:53 monta o botão sem bottomOffset, no mesmo overlay da barra (:50); src/components/mobile/SmartMobileNav.tsx:161 (z-50), :164 (paddingBottom env(safe-area-inset-bottom, 0.5rem)), :166 ('flex h-14'), :204 (item 'min-w-[56px]'). Geometria: botão de 24 a 68px do rodapé; barra até ~64px; z-[60] > z-50.

**Como implementar.** Em src/components/layout/GlobalOverlay.tsx:53 passar bottomOffset ao ScrollToTopButton, ex. "calc(5rem + env(safe-area-inset-bottom))" no mobile (o componente já aceita string, ScrollToTopButton.tsx:88-91). Nenhuma mudança no componente é necessária.

**Benefício.** O item "Carrinhos" da barra volta a ser clicável e o botão de voltar ao topo deixa de roubar toques no canto mais usado da tela.

**Referência.** Apple HIG — Layout: controles flutuantes não devem se sobrepor a barras de navegação


### MOBI-2 · Resumo do carrinho no celular fica atrás da barra de navegação

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Na tela de carrinhos o resumo (quantidade de SKUs, subtotal e o botão "Gerar Orçamento") é uma gaveta fixa no rodapé em camada 40, enquanto a navegação inferior está no mesmo rodapé em camada 50. A navegação cobre o resumo, então o passo final do carrinho fica escondido no celular. As duas peças ainda usam limites diferentes: o resumo some acima de 768px e a navegação só acima de 1024px.

**Evidência.** src/components/cart/cart-utils/CartMobileSheet.tsx:28 'fixed bottom-0 left-0 right-0 z-40 md:hidden', :41-46 (SKUs/subtotal), :84-87 (botão 'Gerar Orçamento'); src/components/mobile/SmartMobileNav.tsx:161 'fixed bottom-0 ... z-50 ... lg:hidden'; uso em src/pages/products/SellerCartsPage.tsx:1132 (exportado como MobileSummarySheet em src/components/cart/CartUtilComponents.tsx:120). Na faixa de tablet a ação não se perde: CartSidebar (SellerCartsPage.tsx:1060, grid em :624) ainda renderiza no fluxo; perde-se o atalho fixo.

**Como implementar.** Em src/components/cart/cart-utils/CartMobileSheet.tsx:28 empilhar acima da navegação: trocar 'bottom-0 z-40 md:hidden' por 'bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 lg:hidden' e fixar o paddingBottom da linha 31 em 16px (a faixa de segurança já é tratada pela barra de baixo).

**Benefício.** O subtotal e o botão de gerar orçamento voltam a aparecer no celular, destravando o fechamento do carrinho sem rolagem nem tentativa e erro.


### MOBI-3 · A trilha de navegação corta no celular sem nenhum sinal, e a página atual sai da tela

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** A trilha (Início > Produtos > ...) é uma faixa com rolagem horizontal e barra de rolagem escondida, sem pista visual de que há mais conteúdo à direita e sem rolar sozinha para o fim. Em caminhos profundos no celular o usuário vê só o começo da trilha e a página em que ele está fica fora da tela.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:137 'scrollbar-hide flex max-w-full items-center gap-3 overflow-x-auto text-sm'; grep por 'sm:|md:|lg:|scrollIntoView|scrollLeft' no arquivo (242 linhas) = 0 ocorrências.

**Como implementar.** Duas mudanças pequenas em src/components/common/PersistentBreadcrumbs.tsx: (1) useEffect que faz ref.current.scrollLeft = ref.current.scrollWidth ao montar e a cada troca de rota; (2) máscara de desvanecimento à direita na nav da linha 137. Não mexer na construção dos itens.

**Benefício.** No celular o usuário passa a ver onde está e percebe que pode arrastar a trilha para ver o caminho completo.

**Referência.** NN/g — Breadcrumbs: o item atual precisa estar sempre visível; conteúdo rolável precisa de affordance


### MOBI-4 · Fim da página atrás da barra inferior em duas situações: páginas sem folga e toda a faixa de 768 a 1023px

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** A barra fixa de navegação ocupa 56px mais a faixa de segurança do iPhone e só desaparece a partir de 1024px. Duas situações deixam o fim da tela coberto: páginas que não reservam folga nenhuma embaixo (produto e início) e, nas 65 páginas que reservam, a folga cai para 24px já a partir de 768px — ou seja, entre 768 e 1023px o botão de salvar, o total ou o último item da lista ficam atrás da barra inclusive nas páginas "certas". Existe uma classe pronta no projeto para isso que nunca foi usada.

**Evidência.** src/components/mobile/SmartMobileNav.tsx:161 'fixed bottom-0 ... z-50 ... lg:hidden' + :166 'flex h-14'; src/index.css:1962 '.has-bottom-nav { @apply pb-20 lg:pb-0; }' (grep em src/ e e2e/ não acha outro uso); src/components/layout/MainLayout.tsx:178 main com 'p-2 pb-6' (24px); sem folga em src/pages/products/ProductDetail.tsx (grep 'pb-' = 0) e src/pages/Index.tsx:96 ('pb-4'); padrão 'pb-24 ... md:pb-6' em 65 arquivos de src/pages (ex.: src/pages/products/SellerCartsPage.tsx:599), exceção em src/pages/quotes/QuoteBuilderPage.tsx:221.

**Como implementar.** Aplicar a classe existente 'has-bottom-nav' no <main> de src/components/layout/MainLayout.tsx:178 (resolve ProductDetail e Index de uma vez) e trocar 'md:pb-6' por 'lg:pb-6' nos 65 arquivos de src/pages que usam o padrão, para a folga durar até 1023px, igual ao 'lg:hidden' da barra.

**Benefício.** O fim de cada tela volta a ficar visível e clicável no celular e no tablet em retrato, sem rolagem extra nem chute de onde está o botão.

**Referência.** Material Design 3 — Bottom app bar: o conteúdo precisa de padding igual à altura da barra


### MOBI-5 · Tabela de itens do orçamento corta colunas no celular, sem rolagem e sem versão em cartões

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** A tabela de itens do orçamento usa largura fixa por coluna — produto (mínimo 180px) mais quantidade, unitário, total e ações — somando cerca de 524px, e o contêiner do corpo proíbe rolagem horizontal. Num celular de 390px as colunas de valor e as ações ficam esmagadas ou cortadas, sem como alcançá-las. O projeto já tem o padrão certo em outra tabela, mas não no orçamento, que é o fluxo que gera receita.

**Evidência.** src/components/quotes/QuoteItemsTable.tsx:428-436 (colgroup 'clamp(180px, 26%, 280px)', '3.5rem', '5.5rem', '6.5rem', '6rem'), :457 'w-full table-fixed border-separate border-spacing-0', :499 'overflow-x-hidden' no contêiner rolável do corpo e :519 (segunda tabela); grep no arquivo por 'md:hidden|hidden md:|Card|cards|mobile' = 0; padrão correto em src/components/inventory/VariantStockTable.tsx:552 e :555 ('hidden md:table-cell') e :690 ('overflow-x-auto ... [-webkit-overflow-scrolling:touch]').

**Como implementar.** Em src/components/quotes/QuoteItemsTable.tsx:499 trocar 'overflow-x-hidden' por 'overflow-x-auto lg:overflow-x-hidden' e aplicar o mesmo no contêiner do cabeçalho (:450), sincronizando o scrollLeft dos dois (já existe ref de scroll no arquivo). Mais completo: marcar a coluna 'Unitário' com 'hidden md:table-cell', seguindo VariantStockTable.

**Benefício.** No celular o vendedor consegue conferir quantidade, preço e total de cada item do orçamento — hoje parte dessa informação é inalcançável.

**Referência.** NN/g — tabelas em telas estreitas: rolagem horizontal explícita ou colapso em cartões


### MOBI-6 · O que o "Teletransporte" faz só é explicado em dica de mouse, que não existe no toque

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O botão de voltar se chama "Teletransporte", nome que ninguém reconhece como "voltar", e a explicação está numa dica que só abre ao passar o mouse. No celular não há mouse: o usuário vê um raio e uma palavra inventada, sem saber que aquilo volta para a página anterior. A palavra "Voltar" existe no app, mas só dentro do rótulo acessível.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:143-152 (TooltipTrigger + button, :146 aria-label 'Teletransporte — Voltar', :150 ícone Zap, :151 rótulo visível 'Teletransporte') e :154-170 (TooltipContent com 'Retorna para a página anterior que você visitou', dependente de hover).

**Como implementar.** Em src/components/common/PersistentBreadcrumbs.tsx:151 trocar o texto visível de 'Teletransporte' por 'Voltar' (mantendo o ícone), ou mostrar 'Voltar' até sm e 'Teletransporte' acima. Uma linha; a dica de mouse pode ficar como está.

**Benefício.** No celular o usuário entende de primeira que aquele botão volta, sem depender de uma dica que nunca aparece no toque.

**Referência.** NN/g — use a palavra do usuário, não o nome interno da feature


### MOBI-7 · A barra inferior some a cada 10px de rolagem e reinstala o monitor de rolagem a cada evento

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A barra de navegação se esconde quando o usuário rola 10px para baixo — ou seja, quase ao primeiro toque de rolagem no catálogo — e ao esconder também fecha o botão de ação rápida (novo orçamento, favoritos, mockup, simulador, coleções). Além disso o monitoramento de rolagem é registrado e removido a cada mudança de posição, gerando trabalho extra em toda rolagem, justamente onde celular simples engasga.

**Evidência.** src/components/mobile/SmartMobileNav.tsx:51-69 (useEffect com dependência [lastScrollY] em :69 e addEventListener/removeEventListener de 'scroll' em :67-68, com setLastScrollY chamado a cada evento em :65), :57 (limiar 'currentScrollY > lastScrollY + 10'), :59 (setFabOpen(false)), :35-41 (ações rápidas).

**Como implementar.** Em src/components/mobile/SmartMobileNav.tsx:46-69 guardar a última posição num useRef em vez de useState e deixar a dependência do useEffect como [] (listener registrado uma única vez); no mesmo trecho subir o limiar de 10 para ~40px.

**Benefício.** Rolagem mais fluida em celular simples e a navegação principal para de piscar a cada toque, mantendo as ações rápidas ao alcance.


### MOBI-8 · Em celular o orçamento perde cerca de um terço da tela para barras fixas

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Na tela de orçamento se empilham três camadas fixas no topo — cabeçalho (56px), faixa da trilha (~40px) e o cabeçalho da própria tela, fixado logo abaixo das duas — mais a barra de navegação de 56px no rodapé. São da ordem de 200px de moldura, sobrando pouco espaço para o que importa: os itens e os valores. A proporção de "um terço" é estimativa de aparelho, não medida do código.

**Evidência.** src/components/layout/MainLayout.tsx:148-152 (espaçador com height 'var(--header-h, 56px)' em :151) e :154-164 (faixa da trilha 'sticky z-30' com top 'var(--header-h, 56px)'); src/pages/quotes/QuoteBuilderPage.tsx:226-228 (terceira camada 'sticky isolate z-40' com top 'calc(var(--header-h, 56px) + var(--breadcrumb-h, 40px))'); src/components/mobile/SmartMobileNav.tsx:166 'h-14'.

**Como implementar.** No celular, deixar de fixar a terceira camada: em src/pages/quotes/QuoteBuilderPage.tsx:226 trocar 'sticky' por 'relative lg:sticky' (uma classe). Opcionalmente esconder a faixa da trilha no celular nessa rota, já que o cabeçalho da tela diz onde o usuário está.

**Benefício.** Mais área de tela volta a mostrar itens e valores do orçamento em vez de barras repetidas, reduzindo rolagem no fluxo de venda.


### MOBI-9 · No iPhone, barra de ações do produto e navegação inferior se sobrepõem e a faixa de segurança é aplicada duas vezes

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A barra de ações do produto (favoritar, compartilhar, Carrinho) usa um recuo fixo de 64px do rodapé, que só casa com a navegação em aparelho sem faixa de segurança. No iPhone a navegação ocupa ~90px e invade os ~26px de fundo e borda da barra de ações, criando emenda e fundo duplicados. Os botões em si continuam acima da navegação: o que se perde é o acabamento, não o clique. A barra de ações ainda aplica a faixa de segurança de novo, criando folga morta.

**Evidência.** src/components/mobile/MobileProductActions.tsx:69 'fixed bottom-16 left-0 right-0 z-40 ... md:hidden', :70 (paddingBottom 'env(safe-area-inset-bottom)'), :76-120 (botões h-10); src/components/mobile/SmartMobileNav.tsx:161 (z-50), :164 (paddingBottom env(safe-area-inset-bottom, 0.5rem)), :166 ('h-14'); uso em src/pages/products/ProductDetail.tsx:471.

**Como implementar.** Em src/components/mobile/MobileProductActions.tsx remover o paddingBottom da linha 70 (a barra não está no rodapé) e trocar 'bottom-16' na linha 69 por um recuo calculado da altura real da navegação: 'bottom-[calc(3.5rem+env(safe-area-inset-bottom))]'. Duas linhas, um arquivo.

**Benefício.** A tela de produto, que concentra o tráfego de catálogo, deixa de mostrar duas barras emendadas e ganha o espaço de folga que hoje é desperdiçado.

**Referência.** Apple HIG — Safe areas: compensar a área segura uma única vez por elemento fixo


### MOBI-10 · Não existe "Voltar" na zona do polegar nem gesto de arrastar para voltar

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** No celular o atalho de voltar mais visível é a pastilha "Teletransporte", no alto da tela, fora do alcance do polegar; os itens da trilha e o botão de voltar de 4 telas internas resolvem casos pontuais, mas a barra inferior tem cinco itens (Início, Produtos, ação rápida, Orçamentos, Carrinhos) e nenhum é "Voltar". Também não há gesto de arrastar da borda. Risco a declarar: um gesto global brigaria com muita coisa aqui — galeria do produto arrasta no eixo X, a revista pública vira página no mesmo gesto, há carrosséis embla, 117 contêineres com rolagem horizontal e handlers de toque em assinatura, notificações, cartão de cliente e menu lateral.

**Evidência.** src/components/mobile/SmartMobileNav.tsx:26-33 (os 5 itens, sem Voltar); src/components/common/PersistentBreadcrumbs.tsx:142-152 (pastilha no topo, montada em src/components/layout/MainLayout.tsx:169 dentro da barra sticky :154-164) e :172+ (itens da trilha como links para níveis acima); BackButton em src/components/kits/KitBuilderHeader.tsx:200, src/pages/admin/RolePermissionsPage.tsx:276, RolesPage.tsx:140, PermissionsPage.tsx:185; gestos concorrentes: src/components/products/ProductGallery.tsx:246 'drag="x"', src/pages/magazine/PublicMagazineView.tsx:306-319 (swipe de página, limiar 60px), src/components/ui/carousel.tsx (embla); 'grep -rn overflow-x-auto src/components src/pages | wc -l' = 117.

**Como implementar.** Menor mudança, sem gesto global: incluir um item "Voltar" com seta na barra inferior de src/components/mobile/SmartMobileNav.tsx (substituindo o item de menor uso ou passando a 6 itens), reaproveitando o handleBack que já existe em src/components/common/PersistentBreadcrumbs.tsx:63-71. Se um dia quiserem o gesto, restringir a origem do toque aos primeiros 24px da borda esquerda e desligá-lo em galeria, revista e carrosséis.

**Benefício.** Voltar deixa de exigir esticar o dedo até o topo da tela, no gesto mais repetido em catálogo: entra no produto, volta, entra no outro.

**Referência.** Apple HIG / Material Design — ações frequentes na zona inferior alcançável pelo polegar


### MOBI-11 · Orçamento não leva o vendedor ao campo que falta, e nada trata o teclado virtual

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Não existe tratamento da área visível quando o teclado do celular abre, e no orçamento isso dói em dois pontos: o resumo com o botão de ação é fixado no rodapé do contêiner rolável e o teclado o cobre; e quando a validação falha nada rola nem foca o campo com erro. O vendedor toca em salvar, parece que nada aconteceu, e o campo problemático pode estar fora da tela.

**Evidência.** grep 'visualViewport' em src/ = 0 ocorrências; src/components/quotes/QuoteBuilderSummaryColumn.tsx:403 'sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-10' (contêiner rolável, comentário em :400); grep 'scrollIntoView' e '.focus()' em src/pages/quotes/QuoteBuilderPage.tsx = 0; padrão correto em src/components/admin/freight-settings/FreightSettingsForm.tsx:168-173 (useEffect com scrollIntoView + focus no primeiro campo com aria-invalid).

**Como implementar.** Menor mudança de maior efeito: no handler de submit de src/pages/quotes/QuoteBuilderPage.tsx, ao falhar a validação, rolar e focar o primeiro campo inválido copiando src/components/admin/freight-settings/FreightSettingsForm.tsx:168-173. O ajuste ao teclado em si pode esperar.

**Benefício.** Quando o orçamento não salva, o vendedor é levado direto ao campo que falta em vez de procurar na tela inteira com o teclado aberto.

**Referência.** WCAG 2.2 — 3.3.1 Error Identification; NN/g — erro de formulário precisa levar o foco ao campo


### MOBI-12 · Pastilha de voltar com 28px de altura, abaixo do alvo mínimo de toque

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A pastilha de voltar no topo tem 28px de altura e nenhum mínimo de toque definido, abaixo dos 44px da Apple e 48dp do Material. O padrão correto já existe no projeto — a barra inferior usa 44px de mínimo e os botões de ícone do cabeçalho já garantem 44x44 — só essa pastilha ficou fora.

**Evidência.** src/components/common/PersistentBreadcrumbs.tsx:147 '<button> h-7 ... px-3' (28px, sem min-h); padrão do projeto em src/components/mobile/SmartMobileNav.tsx:204 'min-h-[44px] min-w-[56px]'; os botões de menu e busca do cabeçalho NÃO têm o problema: src/components/layout/Header.tsx:202 e :258 usam Button size="icon", cuja variante inclui 'min-h-[44px] min-w-[44px]' (src/components/ui/button.tsx:40) que sobrevive ao merge de classes (button.tsx:59 + src/lib/utils.ts:5).

**Como implementar.** Em src/components/common/PersistentBreadcrumbs.tsx:147 trocar 'h-7' por 'h-9 sm:h-7', ou manter h-7 e adicionar área de toque invisível com 'before:absolute before:-inset-2'.

**Benefício.** Menos toques errados no atalho de voltar, hoje o alvo mais estreito da navegação no celular.

**Referência.** WCAG 2.2 — 2.5.8 Target Size (Minimum); Apple HIG 44pt; Material 48dp


### MOBI-13 · Quatro limites de tela diferentes para "celular" deixam o tablet sem os atalhos de rodapé

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** O projeto decide "é celular?" de quatro formas: um hook a 768px, o menu lateral a 1023px, a barra inferior até 1024px e as barras de produto/carrinho a 768px. Entre 768 e 1023px (iPad em retrato, celular em paisagem) o usuário recebe barra inferior e menu em sobreposição, mas perde os atalhos fixos do rodapé: resumo do carrinho e barra de ações do produto desaparecem. A ação principal continua acessível no fluxo da página, só sai da zona do polegar e exige rolar até ela.

**Evidência.** src/hooks/ui/use-mobile.tsx:3 'MOBILE_BREAKPOINT = 768' (consumido só por src/components/ui/sidebar.tsx:63); src/components/layout/SidebarReorganized.tsx:495 useMediaQuery('(max-width: 1023px)'); src/components/mobile/SmartMobileNav.tsx:161 'lg:hidden'; src/components/cart/cart-utils/CartMobileSheet.tsx:28 e src/components/mobile/MobileProductActions.tsx:69 'md:hidden'. A ação não se perde: src/components/products/ProductStickyHeader.tsx:76 ('hidden ... md:block') traz Carrinho e Orçamento em :122-142, e CartSidebar aparece em src/pages/products/SellerCartsPage.tsx:1060.

**Como implementar.** Padronizar em 'lg' (1024px) os dois componentes que hoje usam 'md:hidden': src/components/cart/cart-utils/CartMobileSheet.tsx:28 e src/components/mobile/MobileProductActions.tsx:69 — mesma fronteira da barra inferior e do menu lateral. São duas classes. O hook use-mobile.tsx pode ficar como está.

**Benefício.** Tablet e celular em paisagem passam a ter o mesmo conjunto de atalhos do celular, sem faixa de tamanho com comportamento híbrido.


### MOBI-14 · Rótulos da barra inferior em 9px, o controle mais usado no celular

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Os textos dos itens da barra de navegação usam 9px no celular (10px a partir de 640px), abaixo do tamanho mínimo confortável de leitura, no controle de navegação mais usado no telefone. O texto tem largura máxima de 56px com corte por reticências, mas o corte efetivo de "Orçamentos" e "Carrinhos" não foi verificado em render — só a configuração está no código. O tamanho de 9px é convenção do projeto em textos secundários, não uma exceção desta barra.

**Evidência.** src/components/mobile/SmartMobileNav.tsx:224 'max-w-[56px] truncate text-[9px] font-medium leading-tight sm:text-[10px]' e :26-33 (itens 'Orçamentos', 'Carrinhos'). Contexto: text-[9px] aparece 243 vezes em src/ e text-[8px] 30 vezes (ex. src/components/layout/Header.tsx:215), logo não é o menor texto do app. NAO VERIFICADO: o truncamento real dos rótulos em render.

**Como implementar.** Em src/components/mobile/SmartMobileNav.tsx:224 subir para 'text-[11px]' e, se faltar largura, encurtar os rótulos de :26-33 ('Orçamentos' → 'Orçam.', 'Carrinhos' → 'Carrinho') ou reduzir de 5 para 4 itens.

**Benefício.** O usuário lê para onde cada ícone leva em vez de adivinhar pelo desenho, principalmente quem usa o app sob sol ou sem óculos.

**Referência.** Apple HIG — tamanho mínimo de texto legível ~11pt


### MOBI-15 · O teste dedicado à navegação mobile não valida nada e nenhum teste checa sobreposição no rodapé

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A suíte de ponta a ponta inteira já roda nos perfis de celular (Pixel 5 e iPhone 12), então não falta cobertura de aparelho: falta asserção. O teste chamado "menu de navegação é acessível em mobile" termina checando se um valor é do tipo booleano — isso é verdade sempre, mesmo se a navegação não aparecer — e o teste de rotas críticas só verifica ausência de rolagem horizontal. Nenhuma das sobreposições de rodapé descritas acima seria pega pelo CI.

**Evidência.** e2e/flows/29-mobile-critical-routes.spec.ts:10-16 (5 rotas), :28-35 (só checa scrollWidth), :49 ('const navVisible = await navElement.isVisible().catch(() => false)') e :51 ('expect(typeof navVisible).toBe("boolean")'); playwright.config.ts:155-173 (projetos mobile-chrome e mobile-safari sem testMatch nem grep) e package.json:156 ('test:e2e' sem --project) — os 361 arquivos *.spec.ts de e2e/ rodam nos dois viewports de celular.

**Como implementar.** Duas mudanças pequenas em e2e/flows/29-mobile-critical-routes.spec.ts: (1) trocar a linha 51 por expect(navVisible).toBe(true); (2) acrescentar checagem de não-oclusão no rodapé nas rotas de produto e carrinho (elementFromPoint no centro do botão principal, ou comparar boundingBox com o da nav em [role=navigation]).

**Benefício.** As quebras de rodapé no celular passam a ser pegas pelo CI antes de chegar ao cliente, em vez de depender de alguém abrir no telefone.


---

## 7. Fluxos de várias etapas, rascunho e ações irreversíveis

> **Estado atual.** Os cinco fluxos longos (kit, orcamento, mockup, revista, magic-up) tem indicador de progresso, mas nenhum protege a saida por navegacao interna: nao existe uma unica guarda de rota em src/ (0 ocorrencias de useBlocker/usePrompt) e o dialogo de alteracoes nao salvas do orcamento e codigo morto, porque guardNavigation (useUnsavedChangesGuard.ts:37) nao tem chamador de producao e showDialog nunca fica true (QuoteBuilderPage.tsx:148 e 804-809). Mesmo o aviso do navegador ao fechar a aba so existe em tres fluxos (kit, orcamento, revista); mockup e magic-up nao reagem nem a isso. Nenhum fluxo reabre no passo onde o usuario parou — orcamento comeca fixo em 'client' (useQuoteBuilderState.helpers.ts:142), kit em 'box' mesmo apos restaurar o backup (useKitBuilder.ts:68-70) e revista em 'identity' (MagazineEditorPage.tsx:102); como os steppers sao clicaveis, o custo e um clique extra, nao a travessia inteira. O magic-up e o caso extremo: nenhuma persistencia (useMagicUpState.ts, 839 linhas, zero localStorage) e nenhum aviso de saida; ha ainda cinco mecanismos de rascunho com prazos de 5 minutos a 7 dias e um botao destrutivo sem confirmacao em MockupResultCard.tsx:364-373.

### FLUX-1 · O aviso de "alteracoes nao salvas" do orcamento esta instalado mas nunca aparece

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O orcamento e o fluxo de maior valor comercial do produto e parece protegido contra perda de trabalho: a tela monta o dialogo de alteracoes nao salvas e o hook que o controla. So que a funcao que abre esse dialogo nunca e chamada em nenhum lugar do sistema, entao o aviso nao aparece em situacao alguma. Na pratica o vendedor perde o orcamento meio montado sem ver nenhuma pergunta, e quem olha o codigo acredita que a protecao existe.

**Evidência.** src/pages/quotes/QuoteBuilderPage.tsx:148 -> `const { showDialog, confirmLeave, cancelLeave, message } = useUnsavedChangesGuard({ hasUnsavedChanges })`: `guardNavigation` nao e desestruturado. src/hooks/common/useUnsavedChangesGuard.ts:37-46 e o unico lugar que faz `setShowDialog(true)`, dentro de `guardNavigation` (definido em 37, retornado em 62). grep -rn "guardNavigation" src/ fora de testes retorna so o proprio hook (37, 62) e um mock em src/pages/__tests__/QuoteBuilderDeliveryTooltip.test.tsx:95 — nenhum chamador de producao. Logo o <UnsavedChangesDialog open={showDialog}> em QuoteBuilderPage.tsx:804-809 e inalcancavel.

**Como implementar.** Desestruturar tambem `guardNavigation` em QuoteBuilderPage.tsx:148 e liga-lo aos pontos de saida da propria pagina (BackButton/breadcrumb) — ou registra-lo no contexto do achado de guarda global. Diff de poucas linhas: o dialogo, o hook e o teste (src/hooks/common/__tests__/useUnsavedChangesGuard.test.ts) ja existem.

**Benefício.** A protecao que ja foi paga passa a funcionar de verdade na tela de orcamento. O vendedor deixa de perder uma cotacao meio montada por um clique errado.


### FLUX-2 · Kit builder: o backup e silencioso e vence em 5 minutos — depois disso o kit se perde sem ninguem saber

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Quando o usuario fecha a aba com o kit meio montado, o sistema grava um backup local, mas nao mostra o aviso do navegador "voce tem alteracoes nao salvas" — diferente da revista e do orcamento. E o backup e descartado se ele voltar mais de 5 minutos depois. Ou seja: sai sem ser avisado, volta do almoco e o kit simplesmente nao esta la, sem nenhuma mensagem explicando que existia um backup e que ele expirou.

**Evidência.** src/hooks/kit-builder/useKitAutoSave.ts:375-420: o handler de beforeunload grava `localStorage.setItem` mas nunca chama `event.preventDefault()`/`event.returnValue` (o handler nem recebe o evento) — compare com src/pages/magazine/useMagazineEditor.ts:141-147 e src/hooks/common/useUnsavedChangesGuard.ts:26-30, que fazem os dois. src/pages/kit-builder/KitBuilderPage.tsx:84-86: `const ageMs = Date.now() - backup.savedAt; if (ageMs > 300_000) return;` (5 minutos), sem nenhuma mensagem no caminho do descarte; o unico toast dessa area (linhas 103-113) e para versao mais nova no servidor, caminho diferente.

**Como implementar.** Duas alteracoes pequenas no mesmo par de arquivos: (1) em useKitAutoSave.ts:378, antes do setItem, ligar o aviso nativo quando houver alteracao pendente (3 linhas, copiando useMagazineEditor.ts:142-145); (2) em KitBuilderPage.tsx:84-86, subir o prazo para o do simulador (2 h, src/hooks/simulator/useWizardPersistence.ts:9) e, no caminho de backup expirado, mostrar um toast "Havia um kit nao salvo de <data>; ele expirou". Nao tocar na logica de revisao/conflito das linhas 92-110.

**Benefício.** O kit meio montado para de evaporar. E quando realmente nao puder ser recuperado, o usuario sabe o que aconteceu em vez de desconfiar do sistema.

**Referência.** NN/g — "Visibility of system status" (heuristica 1): o sistema diz o que fez com o trabalho do usuario.


### FLUX-3 · Nenhuma tela avisa quando o usuario sai pelo menu, breadcrumb ou botao Voltar

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Nao existe nenhuma guarda de navegacao interna no sistema: se o vendedor clica em um link do menu, no breadcrumb, no Voltar ou no botao global "Teletransporte", a pagina troca na hora, sem uma unica pergunta, com o kit ou o orcamento meio montado. E o aviso do navegador ao fechar/recarregar a aba so existe em tres dos cinco fluxos longos — kit, orcamento e revista; mockup e magic-up nao reagem nem a isso.

**Evidência.** grep -rn "useBlocker|usePrompt" src/ -> 0 resultados. O app monta `<BrowserRouter useTransitions={false}>` em src/App.tsx:97 com react-router-dom ^7.18.7 (package.json:405); como nao e data router (createBrowserRouter), o useBlocker do router nao esta disponivel e a guarda tem de vir do app. Unico mecanismo existente: src/hooks/common/useUnsavedChangesGuard.ts:23-33 (so beforeunload). grep beforeunload em src/: kit src/hooks/kit-builder/useKitAutoSave.ts:419, orcamento useUnsavedChangesGuard.ts:32, revista src/pages/magazine/useMagazineEditor.ts:146 — nenhum em mockup ou magic-up.

**Como implementar.** Criar um contexto minusculo (src/contexts/UnsavedWorkContext.tsx, ~40 linhas) com `registerUnsavedWork(flag, mensagem)` e `confirmLeave(): Promise<boolean>`. Os fluxos chamam o register em uma linha cada, reaproveitando o hasUnsavedChanges de QuoteBuilderPage.tsx:117 e o hasUnsavedChangesRef de useKitAutoSave.ts. Os pontos de saida consultam o contexto antes de navegar: src/components/common/BackButton.tsx (handleBack), src/components/common/PersistentBreadcrumbs.tsx (data-testid=back-teleport-button) e os links da sidebar em src/components/layout/MainLayout.tsx. Reutilizar o <UnsavedChangesDialog> de src/components/common/UnsavedChangesDialog.tsx. Nao trocar o BrowserRouter por data router: e reescrita grande para ganho igual.

**Benefício.** O vendedor para de perder orcamento ou kit meio montado por um clique errado no menu. Passa a valer dentro do sistema o mesmo comportamento que ele ja conhece do navegador.

**Referência.** NN/g — "Error Prevention" (heuristica 5 de Nielsen): confirmar acoes destrutivas em vez de so permitir desfazer depois.


### FLUX-4 · Magic-up nao salva nada: sair da tela apaga produto, logo e briefing

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** O magic-up e um fluxo de 4 etapas (Produto, Logo, Cenario, Gerar) que exige upload de logo e escrita de briefing, mas nao grava nada em lugar nenhum: sem rascunho local, sem rascunho no banco, sem aviso de saida. Uma troca de aba acidental, um clique no menu ou um refresh e todo o trabalho desaparece — sem aviso antes nem recuperacao depois. E o unico dos cinco fluxos longos totalmente desprotegido.

**Evidência.** src/hooks/intelligence/useMagicUpState.ts (839 linhas): 0 ocorrencias de localStorage/sessionStorage/persist/beforeunload; o unico acesso ao banco e a tabela magic_up_brand_kits nas linhas 583-590 (biblioteca de logos do cliente, nao o trabalho em andamento). O passo e apenas derivado em useMagicUpState.ts:759 (`const step = !selectedProduct ? 1 : !logoPreview ? 2 : !effectivePrompt ? 3 : 4`). src/pages/tools/MagicUp.tsx tambem sem persistencia, e o grep global de beforeunload em src/ nao lista nenhum arquivo de magic-up.

**Como implementar.** Reaproveitar o padrao mais simples que ja existe no repo: src/hooks/simulator/useWizardPersistence.ts (48 linhas, chave unica + TTL + save/load/clear). Criar src/hooks/intelligence/useMagicUpPersistence.ts com a mesma forma, salvando clientId, productId, brief, prompt e a referencia da logo (URL do storage, nunca base64 — ver a protecao de cota em src/hooks/mockup/mockupSelectionSnapshot.ts:38), e chama-lo em uma linha dentro de useMagicUpState. Nao mexer na geracao nem no resto do estado.

**Benefício.** O criativo deixa de refazer o briefing e o upload da logo cada vez que e interrompido. E o tipo de perda que faz a equipe abandonar a ferramenta.


### FLUX-5 · Kit builder restaura o conteudo do backup mas volta para a primeira etapa

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Quando o kit e recuperado do backup, a caixa, os itens e a personalizacao voltam, mas o wizard reabre na etapa 1 (Caixa, ou Itens no fluxo items-first). O usuario ve o kit cheio e o wizard pedindo "escolha a caixa" — parece que a recuperacao falhou, quando na verdade so o lugar nao foi restaurado.

**Evidência.** src/hooks/kit-builder/useKitBuilder.ts:68-70 -> `useState<KitBuilderStep>(initialFlow === 'items-first' ? 'items' : 'box')`. A cadeia de restauracao nao toca no passo: src/pages/kit-builder/KitBuilderPage.tsx:109/124/126 chamam `actions.restoreFromBackup(...)`, que em src/hooks/kit-builder/useKitBuilderPageState.ts:459-477 so chama `restoreKitSnapshot({...})` + `setKitQuantity`; `restoreKitSnapshot` em useKitBuilder.ts:557-573 ajusta `setFlow` (569) mas nunca `setCurrentStep` (o unico fora da navegacao esta em 587, no fluxo de composicao por IA). O `completedSteps` existe (useKitBuilder.ts:166-172) e `canGoToStep` (src/hooks/kit-builder/wizard-navigation.ts:16-25) ja permite ir direto — o passo correto e alcancavel, so nao e selecionado.

**Como implementar.** Apos `restoreFromBackup` em KitBuilderPage.tsx (~linha 109), chamar o `goToStep` ja exposto com o primeiro passo nao concluido, derivado de `completedSteps` + `getWizardSteps(flow)` (wizard-navigation.ts:6-10). Funcao de ~5 linhas; sem novo estado e sem mudar o calculo de completedSteps.

**Benefício.** A recuperacao do kit passa a parecer recuperacao: o usuario volta onde parou em vez de desconfiar que perdeu o trabalho.


### FLUX-6 · "Criar novo mockup" apaga toda a configuracao sem perguntar — o botao vizinho pergunta

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Na tela de resultado, o botao "Criar novo mockup" dispara a limpeza total na hora: produto, tecnica, cliente, areas de personalizacao, logos, anotacoes e o rascunho salvo no banco vao embora sem confirmacao. O botao equivalente do painel de configuracao ("Limpar tudo") faz a mesma coisa e tem dialogo de confirmacao. Dois botoes destrutivos iguais com comportamentos diferentes — o usuario nao consegue aprender a regra.

**Evidência.** src/components/mockup/MockupResultCard.tsx:364-373 -> `{onReset && (<Button size="sm" variant="ghost" onClick={onReset}>Criar novo mockup</Button>)}`, sem confirmacao; recebe `onReset={mg.resetForm}` em src/pages/mockups/MockupGenerator.tsx:516. `resetForm` em src/hooks/mockup/useMockupGenerator.ts:652-673 zera 14 setters, chama `savedProject.resetProjectIdentity()`, `positionHistory.clear()` e `await clearDraft()`. Contraste: src/components/mockup/MockupConfigPanel.tsx:413-423 passa o mesmo `onReset` por um ConfirmDialog ("Todas as selecoes (produto, tecnica, cliente, areas e arte) serao removidas.", onConfirm na 421, testId mockup-config-panel-reset-confirm na 422).

**Como implementar.** Envolver o botao de MockupResultCard.tsx:364-373 no mesmo ConfirmDialog ja usado em MockupConfigPanel.tsx:413-423 (copiar o bloco, trocar o titulo para "Criar um novo mockup?"). Diff de ~10 linhas em um arquivo, sem tocar no hook.

**Benefício.** Acabam os casos de "cliquei sem ver e perdi a montagem", e os dois botoes passam a se comportar igual — o que e o que o usuario espera.

**Referência.** Material Design — Dialogs: confirmacao para acoes destrutivas que nao tem desfazer.


### FLUX-7 · Mockup e simulador restauram rascunho em silencio; o orcamento pergunta

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O simulador reabre com o produto, a quantidade, as personalizacoes e o passo de ate 2 horas antes ja preenchidos, e o mockup reabre com o rascunho carregado — nos dois casos sem nenhuma mensagem dizendo que aquilo e trabalho antigo e sem um caminho obvio de "comecar do zero". O vendedor pode simular ou cotar sobre dado de outro cliente pensando que a tela estava limpa. O orcamento faz certo: pergunta antes de restaurar.

**Evidência.** src/hooks/simulator/useSimulatorWizard.ts:38-42 -> `const savedSession = useRef(loadSession())` alimenta o initializer do reducer sem aviso; os toasts do arquivo estao nas linhas 80, 127, 149, 155, 167, 181, 185, 189 — nenhum sobre restauracao. Chave e TTL de 2 h em src/hooks/simulator/useWizardPersistence.ts:8-9, e o passo tambem e salvo (useWizardPersistence.ts:16), entao a tela volta no mesmo passo em silencio. No mockup, src/hooks/mockup/useMockupDraft.ts nao tem toast nenhum: so `setError` (274, 410) e `logger.error` (349), exposto como `draftError` em src/pages/mockups/MockupGenerator.tsx:287 — ou seja, so o caminho de erro aparece. O contraste e src/components/quotes/QuoteDraftRecovery.tsx:1-28, que decidiu explicitamente "nunca restaura sozinho" e oferece Restaurar / Agora nao / Descartar.

**Como implementar.** Nao precisa do dialogo completo do orcamento. Em cada um dos dois fluxos, mostrar um aviso leve quando a restauracao ocorrer, no padrao que o repo ja usa (src/utils/undoToast.ts, `showUndoToast`): "Retomamos seu rascunho de <data>" + acao "Comecar do zero" apontando para o clear existente (clearSession em useWizardPersistence.ts:46 e clearDraft no mockup). Uma chamada em useSimulatorWizard.ts (~linha 42) e uma em useMockupGenerator.ts, no ponto onde o draft termina de carregar.

**Benefício.** Elimina o risco de cotar ou simular com dado antigo de outro cliente, e da um caminho de uma acao para limpar a tela.

**Referência.** NN/g — "Visibility of system status": o sistema diz quando trouxe algo de volta.


### FLUX-8 · Cinco mecanismos diferentes de rascunho, com prazos de validade de 5 minutos a 7 dias

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Cada fluxo longo inventou o proprio rascunho, com chave, formato e prazo de validade proprios: 5 minutos no kit, 2 horas no simulador, 7 dias no orcamento, sem prazo no mockup, nenhum no magic-up. Para o dono isso aparece como um sistema que "as vezes lembra, as vezes nao" — e cada correcao precisa ser feita cinco vezes.

**Evidência.** Cinco implementacoes independentes: kit — src/hooks/kit-builder/useKitAutoSave.ts:29 (`LS_BACKUP_KEY_PREFIX = 'kit-builder-unload-backup'`) + 375-420, descarte em 5 min em src/pages/kit-builder/KitBuilderPage.tsx:84-86; orcamento — src/hooks/quotes/useAutoSaveQuote.ts:61 (`const STALE_DRAFT_DAYS = 7`) + src/components/quotes/QuoteAutoSave.tsx:44 (`MAX_VERSIONS = 5`); mockup — src/hooks/mockup/useMockupDraft.ts:10 (chave 'mockup_draft_v1') + tabela mockup_drafts (231, 245), sem prazo; simulador — src/hooks/simulator/useWizardPersistence.ts:8-9 ('simulator_wizard_session', TTL 2 h); revista — classe propria em src/pages/magazine/editorPersistence.ts:8 (grava pelo servidor). E nenhum em magic-up.

**Como implementar.** Nao unificar tudo de uma vez (seria reescrita). Menor diff: eleger src/hooks/simulator/useWizardPersistence.ts como forma canonica (chave + TTL + save/load/clear em 48 linhas), promove-la para src/hooks/common/useFlowDraft.ts parametrizada por chave e TTL, e usa-la nos dois casos que hoje nao tem nada ou quase nada (magic-up e o prazo do kit, achados acima). Kit, orcamento, mockup e revista ficam como estao — cada um tem regra de conflito propria que nao vale desfazer.

**Benefício.** Comportamento previsivel ("o sistema guarda meu rascunho por X tempo, sempre") e um so lugar para mudar esse prazo quando o dono quiser.


### FLUX-9 · O orcamento sempre reabre no passo 1 (Cliente), mesmo editando um orcamento completo

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** O passo atual do orcamento mora num estado que comeca fixo em 'client' e nao e salvo em lugar nenhum. Quem abre um orcamento existente para mudar o frete cai na etapa "Cliente" com tudo ja preenchido e precisa de um clique extra no stepper para voltar ao ponto onde queria trabalhar. O mesmo acontece quando o rascunho local e restaurado: volta o conteudo, nao volta o lugar.

**Evidência.** src/hooks/quotes/useQuoteBuilderState.helpers.ts:142 -> `const [currentStep, setCurrentStep] = useState<QuoteBuilderStep>('client')`; nenhum `setCurrentStep` no caminho de carregamento (o unico uso em src/hooks/quotes/useQuoteBuilderState.ts e a linha 944, que volta para 'client' no reset). O rascunho salvo em src/hooks/quotes/useAutoSaveQuote.ts:176-181 guarda apenas `{ version, data, savedAt }` — o passo nao entra no pacote. O stepper e clicavel (src/pages/quotes/QuoteBuilderPage.tsx:287 `onStepClick={s.goToStep}`) e `goToStep` (useQuoteBuilderState.helpers.ts:303-316) salta direto quando as validacoes anteriores passam, entao o custo e 1 clique, nao a travessia dos passos.

**Como implementar.** Em useQuoteBuilderState.helpers.ts:142, inicializar o passo pelo primeiro passo pendente usando o `completedSteps` que ja e calculado logo abaixo (145-158) — tecnica que o mockup ja usa em src/components/mockup/mockupWizardStep.ts:10-18. Nada de persistir mais um campo: o passo passa a ser derivado do que esta preenchido.

**Benefício.** Editar um orcamento existente deixa de custar um clique de aquecimento a cada abertura. A tela abre onde falta trabalho.

**Referência.** Material Design — Steppers: "use a non-linear stepper when the user can complete steps in any order".


### FLUX-10 · O editor de revista sempre reabre na etapa "Identidade"

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A revista e um wizard de 5 etapas e o conteudo e salvo de verdade, mas o passo atual nao e salvo: o editor reabre em "Identidade" (excecao: quando a URL traz ?applyTemplate, que joga para "Design") e exige um clique no stepper para voltar ao ponto onde o usuario parou. Quem estava montando o layout da pagina 12 e volta no dia seguinte comeca na tela de nome/logo.

**Evidência.** src/pages/magazine/MagazineEditorPage.tsx:102 -> `const [step, setStep] = useState<StepId>('identity')`, sem leitura de nada salvo; `setStep` so aparece em 151 (efeito do parametro de URL applyTemplate) e 230 (goToStep). O stepper e clicavel: MagazineEditorPage.tsx:625-645 usa `<button onClick={() => goToStep(s.id)} aria-current=...>` e `goToStep` (220-233) so bloqueia quando `validateStep` acusa pendencia. A persistencia do conteudo existe (classe EditorPersistence, src/pages/magazine/editorPersistence.ts:8) e o aviso de saida em src/pages/magazine/useMagazineEditor.ts:141-147 — so o passo ficou de fora.

**Como implementar.** Em MagazineEditorPage.tsx:102, inicializar o passo pelo primeiro que ainda tem bloqueio, usando o `validateStep(step, magazine).blocks` que a propria pagina ja usa na linha 223 (percorrer a constante STEPS e parar no primeiro com blocks). Alternativa igualmente pequena: guardar o passo na URL (?etapa=layout) com useSearchParams, o que ainda da link direto para a etapa.

**Benefício.** Revista grande deixa de cobrar um clique de pedagio a cada sessao de trabalho, e a etapa passa a poder ser compartilhada por link.


### FLUX-11 · A barra de etapas do magic-up e so enfeite: nao da para clicar e voltar

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** O magic-up mostra as 4 etapas (Produto, Logo, Cenario, Gerar) com marca de concluido, mas os blocos nao sao clicaveis — sao <div>. Para corrigir a logo depois de escrever o briefing o usuario precisa rolar a pagina e achar o painel certo. Os outros quatro fluxos do produto permitem clicar na etapa, e leitores de tela nao anunciam a etapa atual.

**Evidência.** src/pages/tools/MagicUp.tsx:87-124 — `function MagicUpProgress({ step }: { step: number })` renderiza `<div>` por etapa, sem onClick e sem prop de callback. Compare: src/components/mockup/MockupWizard.tsx:40 (`onStepClick?: (step: number) => void`), src/components/kit-builder/WizardSteps.tsx:13 (`onStepClick?`), src/components/quotes/QuoteBuilderStepper.tsx:31 (`onStepClick?`) e src/pages/magazine/MagazineEditorPage.tsx:625-645 (botao com onClick e aria-current).

**Como implementar.** Trocar os <div> de MagicUp.tsx:95-120 por `<button type="button">` com `aria-current={active ? 'step' : undefined}`, recebendo um onStepClick que rola ate o painel correspondente (os paineis ja existem: MagicUpConfigPanel, MagicUpLogoCard, MagicUpCampaignPanel, MagicUpResultPanel). Como o passo do magic-up e derivado (useMagicUpState.ts:759), nao ha estado novo a criar: o clique e so rolagem com foco.

**Benefício.** Corrigir a logo ou o cenario deixa de exigir caca ao painel, e leitores de tela passam a anunciar a etapa atual.

**Referência.** WCAG 2.2 — 4.1.2 Name, Role, Value (elemento interativo precisa ser um controle de verdade); Material Design — Steppers.


---

## 8. Janelas (modais), gavetas e a tecla Voltar

> **Estado atual.** O sistema tem 217 janelas (159 Dialog + 35 AlertDialog + 23 Sheet + 1 Drawer) espalhadas por 184 arquivos de src/components e src/pages, e nenhuma delas registra "estou aberta" no endereco da pagina: dos 184 arquivos, apenas 4 mencionam searchParams e nenhum controla o estado aberto, e nao existe nenhum listener de popstate de modal (o unico popstate do projeto e src/components/errors/EnhancedErrorBoundary.tsx:135). Na pratica, com um modal aberto o botao Voltar do navegador e o gesto de voltar do Android nao fecham o modal: saem da tela e levam embora o que o usuario estava fazendo. A base tecnica, por outro lado, e boa (Radix atualizado em package.json:351/356/360 ja entrega foco preso, Esc e trava de rolagem); os defeitos reais se concentram em pelo menos 7 overlays feitos a mao, num conflito de atalho que abre duas buscas ao mesmo tempo (useGlobalShortcuts.ts:82 + EnhancedSpotlight.tsx:132) e num caso de janela dentro de janela no fluxo de venda (ProductQuickView.tsx:410).

### MODA-1 · Ctrl/Cmd+K abre DOIS buscadores sobrepostos ao mesmo tempo

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Existem duas buscas globais ativas na mesma tela, cada uma escutando o atalho Ctrl/Cmd+K de forma independente. Quem aperta o atalho abre as duas: a busca oficial e um buscador antigo que fica por cima dela e esconde a primeira. O usuario digita numa e o resultado aparece na outra.

**Evidência.** Dois listeners independentes, sem coordenacao: src/hooks/ui/useGlobalShortcuts.ts:82-85 ('k' com modificador -> setOpenSearch), registrado em document (useGlobalShortcuts.ts:114), e src/components/common/EnhancedSpotlight.tsx:133-135 (ctrl/meta+k -> setIsOpen), registrado em window (EnhancedSpotlight.tsx:173) - o preventDefault de um nao impede o outro. Os dois montam na mesma tela: src/components/layout/MainLayout.tsx:74 (useGlobalShortcuts) e MainLayout.tsx:118 (<GlobalOverlay/>), que renderiza <EnhancedSpotlight/> em src/components/layout/GlobalOverlay.tsx:38. Camadas: EnhancedSpotlight.tsx:207 (z-[100]) e :217 (z-[101]) contra o z-50 do dialogo oficial (src/components/ui/dialog.tsx:23/139, herdado pelo CommandDialog em src/components/ui/command.tsx:32) - o Spotlight fica por cima.

**Como implementar.** Menor mudanca: remover o <EnhancedSpotlight /> de src/components/layout/GlobalOverlay.tsx:38 (1 linha), deixando so a busca oficial (GlobalSearchPalette, montada em src/components/layout/Header.tsx:234). Se o dono quiser manter o Spotlight, a alternativa e apagar o bloco de atalho de EnhancedSpotlight.tsx:132-137 e abri-lo por outro gatilho.

**Benefício.** O atalho de busca volta a abrir uma unica busca. Acaba o "digito e nao aparece nada" no atalho mais usado por quem trabalha com teclado.

**Referência.** WCAG 2.2 - 2.1.1/2.4.3 (ordem de foco previsivel); um atalho = uma acao.


### MODA-2 · Botao Voltar do celular/navegador joga o usuario fora da tela em vez de fechar o modal

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Os 217 modais do sistema guardam "aberto/fechado" so na memoria da tela; nada disso vai para o endereco (URL). Com um modal aberto, apertar Voltar ou fazer o gesto de voltar no Android nao fecha o modal: leva o usuario para a tela anterior inteira, perdendo o que estava fazendo. E o reflexo mais natural de quem usa celular, e hoje ele e punido por isso.

**Evidência.** Varredura nos 184 arquivos (fora de teste) com <DialogContent|SheetContent|AlertDialogContent|DrawerContent>, 217 ocorrencias: nenhum usa searchParams para controlar o estado aberto. Os 4 arquivos que mencionam searchParams usam para outra coisa: src/components/products/gallery/VideoShareWhatsAppDialog.tsx:123 (limpa parametro da URL), src/pages/magazine/MagazineEditorPage.tsx:139 (le applyTemplate), src/pages/products/FavoritesPage.tsx:163 (le filter=drops), src/pages/products/FiltersPage.tsx:347 (le search). Nenhum listener de 'popstate' de modal em todo o src; o unico e src/components/errors/EnhancedErrorBoundary.tsx:135.

**Como implementar.** O mecanismo ja existe e esta quase pronto: src/hooks/common/useUrlState.ts:28 exporta useUrlBoolean, mas grava com { replace: true } (linha 44), que nao cria entrada no historico - por isso o Voltar continuaria sem fechar. Mudanca minima: aceitar uma opcao { push: true } nesse hook (cerca de 6 linhas) e trocar o useState por useUrlBoolean/useUrlState nos modais de tela cheia primeiro: src/components/products/ProductQuickView.tsx:392, src/components/products/gallery/GalleryFullscreen.tsx:74 (aberto por src/components/products/ProductGallery.tsx:376), src/pages/magazine/templates-gallery/TemplatePreviewDialog.tsx:154, src/components/mockup/MockupLightbox.tsx:40.

**Benefício.** Voltar passa a fechar o modal, como o usuario espera. Ninguem mais perde o carrinho, o orcamento em andamento ou a posicao na lista por apertar Voltar.

**Referência.** Material Design - Navigation: o botao/gesto Voltar do Android deve desfazer a ultima acao visual (fechar sheet/dialog) antes de sair da tela. NN/g: "Back button" e a segunda funcao mais usada da web.


### MODA-3 · A ficha rapida do produto e um modal de 745 linhas que duplica uma rota real, e o botao Compartilhar manda o link errado

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** O Quick View do produto mostra foto, cores, preco e botao de carrinho: e a tela de decisao do vendedor. Por ser modal sem endereco proprio, nao da para recarregar nem voltar sem perder o que estava aberto. Pior: o botao Compartilhar copia o endereco da listagem, nao o do produto, entao quem recebe o link cai na lista e nao na ficha; e a saida para a pagina real do produto nunca aparece. Ja existe a rota /produto/:id com o mesmo conteudo, ou seja, o sistema mantem duas versoes da mesma coisa.

**Evidência.** src/components/products/ProductQuickView.tsx:392 (<Dialog open={open}>) e :393-739 (<DialogContent>), arquivo de 745 linhas controlado so por prop. Rota equivalente existe: inventario/estado/rotas.json:3483 ('/produto/:id'). O botao Compartilhar em ProductQuickView.tsx:697 copia window.location.href (link da listagem, nao do produto). O botao 'Ver produto completo' em :722 so renderiza se a prop onNavigateToProduct for passada, e nenhum dos 3 consumidores reais de QuickViewThumb passa (src/components/products/NoveltyCards.tsx:167, VariantStockTable.tsx:185, ReplenishmentCards.tsx:245) - botao morto.

**Como implementar.** Menor mudanca: dar endereco ao modal sem mexer no conteudo. Em src/pages/products/FiltersPage.tsx, onde o Quick View e controlado, trocar o estado local por um parametro na URL (?qv=<id>, com push) usando o useUrlState existente, e fazer o Compartilhar de ProductQuickView.tsx:697 montar o link de /produto/:id em vez de window.location.href. Nao mexer no ProductDetail.

**Benefício.** O vendedor copia o link do produto que esta vendo e manda pro cliente, e o cliente abre exatamente aquela ficha. Voltar fecha o modal e recarregar a pagina mantem o produto aberto.

**Referência.** NN/g - "Modal dialogs that hold primary content should be addressable"; padrao de "route modal" (Instagram/Airbnb: foto em modal com URL propria).


### MODA-4 · Overlay de busca global nao e um modal de verdade: foco escapa, fundo rola e leitor de tela nao anuncia

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O buscador que cobre a tela nao se declara como janela modal. Quem usa teclado continua tabulando para os botoes atras dele, quem usa leitor de tela nao e avisado de que abriu uma janela, e a pagina de tras continua rolando.

**Evidência.** src/components/common/EnhancedSpotlight.tsx:207 (fixed inset-0 z-[100]) e :217 (z-[101]) sao <motion.div> sem semantica: grep por role="dialog"|aria-modal|FocusTrap no arquivo retorna 0 ocorrencias, e o unico atributo ARIA e aria-label="Buscar" na linha 374. Tambem nao ha trava de rolagem no arquivo. Para comparacao, o overlay de voz faz certo: src/components/search/VoiceSearchOverlay.tsx:220 (role="dialog"), :221 (aria-modal="true") e :245 (<FocusTrap active autoFocus returnFocus>).

**Como implementar.** Se o componente for mantido (ver o achado do atalho duplicado): envolver o conteudo da linha 217 com o <FocusTrap active autoFocus returnFocus> que ja existe em src/components/ui/FocusTrap.tsx e adicionar role="dialog" aria-modal="true" no container - o mesmo padrao de VoiceSearchOverlay.tsx:220-245. Se o componente for removido, este achado morre junto.

**Benefício.** A janela passa a se comportar como janela: foco preso dentro, fundo parado, leitor de tela anuncia. Reduz risco em auditoria de acessibilidade.

**Referência.** WCAG 2.2 - 2.4.3 Focus Order, 4.1.2 Name/Role/Value; ARIA APG "Dialog (Modal)" pattern.


### MODA-5 · Menu de acoes do celular (botao flutuante) nao fecha com Voltar, nao fecha com Esc e deixa o fundo rolar

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** No celular o botao flutuante abre um painel que cobre a tela. Ele tem botao X e o proprio botao flutuante alterna, mas faltam as saidas que o usuario tenta por reflexo: Esc nao fecha, Voltar nao fecha (sai da tela) e a pagina atras continua rolando por baixo do painel.

**Evidência.** src/components/mobile/SmartMobileNav.tsx:46 (estado local fabOpen), :96 (backdrop fixed inset-0 z-40), :106 (painel z-50) e :113-116 (botao X "Fechar menu", saida que existe). Busca por Escape/FocusTrap/body.style no arquivo nao retorna nada: sem tecla Esc, sem foco preso, sem trava de rolagem. Montado globalmente em src/components/layout/GlobalOverlay.tsx:50.

**Como implementar.** Menor mudanca: trocar o <div> backdrop/painel por <Sheet side="bottom"> de src/components/ui/sheet.tsx (ja no projeto), que entrega Esc, foco preso e trava de rolagem de graca. Alternativa ainda menor: manter o div e adicionar um useEffect com keydown Escape -> setFabOpen(false), alem de fechar na troca de rota (o location ja esta disponivel em SmartMobileNav.tsx:44).

**Benefício.** O menu mais usado no celular passa a fechar do jeito que o usuario tenta fechar, sem a pagina de tras deslizando junto.

**Referência.** Material Design - Bottom sheets: dismiss por back gesture, scrim tap e Esc.


### MODA-6 · Modo apresentacao cobre a tela inteira sem se declarar janela e mexe na rolagem do site na mao

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O modo apresentacao, usado na frente do cliente, cobre tudo e trava a rolagem alterando o estilo do site diretamente. Nao se declara como janela, entao nao prende o foco do teclado e o leitor de tela nao anuncia a troca de contexto.

**Evidência.** src/components/presentation/PresentationMode.tsx:157 (fixed inset-0 z-[9999]) e :145/:147 (document.body.style.overflow = 'hidden' / ''), com Esc tratado em :81. O arquivo tem 0 ocorrencias de role="dialog", aria-modal e focus(). NAO VERIFICADO: que essa trava manual entre em conflito com a trava do Radix - nao existe ponto no src em que o modo apresentacao e um Dialog fiquem abertos juntos.

**Como implementar.** Menor mudanca: adicionar role="dialog" aria-modal="true" no container da linha 157 e envolver o conteudo com o <FocusTrap> de src/components/ui/FocusTrap.tsx - que ja faz a trava de rolagem (FocusTrap.tsx:272-276), permitindo apagar as linhas 145/147 e eliminar a trava duplicada.

**Benefício.** Apresentacao ao cliente navegavel por teclado e sem risco de o site ficar com a rolagem travada depois de fechar.

**Referência.** ARIA APG - Dialog (Modal); WCAG 2.2 2.1.2 No Keyboard Trap.


### MODA-7 · Nenhum dos 159 dialogos troca de formato no celular; o componente de gaveta existe e e usado uma unica vez

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** No celular, uma caixa centrada com formulario fica apertada e longe do polegar; o padrao mobile e subir de baixo (gaveta). Setenta e quatro dos dialogos ajustam largura e altura por CSS, mas nenhum vira gaveta, porque nenhuma tela pergunta o tamanho do aparelho. O projeto tem o componente de gaveta pronto e usa em um lugar so.

**Evidência.** Contagem em src/components + src/pages: 159 <DialogContent>, 23 <SheetContent>, 35 <AlertDialogContent>, 1 <DrawerContent>. A unica gaveta e src/components/kit-builder/KitMobileSummaryBar.tsx:114. Dos 137 arquivos que contem <DialogContent>, 0 importam useIsMobile ou useMediaQuery. 74 das 159 ocorrencias trazem classe responsiva (sm:max-w / max-h), por exemplo src/components/cart/CartSelectorDialog.tsx:38 ('sm:max-w-[420px]') e src/components/products/ProductQuickView.tsx:394 ('max-h-[90vh] w-full max-w-4xl') - ajuste de tamanho, nunca troca de formato.

**Como implementar.** Nao trocar os 159. Escolher os 5 do fluxo de venda que mais doem no celular e, neles, usar Drawer quando for mobile e Dialog quando for desktop: ProductQuickView.tsx:392, src/components/quotes/QuoteBuilderProductSearch.tsx:67, src/components/products/VariantPickerDialog.tsx, src/components/cart/CartSelectorDialog.tsx:38 e src/components/mockup/MockupLightbox.tsx:40. O vaul (gaveta) ja esta no package.json:411 e o wrapper em src/components/ui/drawer.tsx.

**Benefício.** No celular os formularios mais usados passam a subir de baixo, com area de toque maior e fechamento por arrastar: menos erro de digitacao e menos desistencia no meio do pedido.

**Referência.** Apple HIG - Sheets; Material Design - Bottom sheets em telas compactas.


### MODA-8 · Segundo buscador em tela cheia e codigo morto (480 linhas) e confunde quem mexe no sistema

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Existe um componente de busca em tela cheia completo que nao e usado em nenhuma tela, so no proprio teste. Ele duplica a busca oficial, com camadas e comportamento diferentes. Quem for ajustar a busca corre o risco de arrumar o arquivo errado e jurar que corrigiu.

**Evidência.** src/components/search/GlobalSearch.tsx tem 480 linhas e overlay proprio feito a mao (:273-275 backdrop 'fixed inset-0 z-50 bg-black/60' e :279 container 'fixed left-1/2 top-[10%] z-50'). Buscando todas as formas de import no src, a unica e o teste: src/components/search/__tests__/GlobalSearch.test.tsx:13. A busca que roda de verdade e src/components/search/GlobalSearchPalette.tsx:91 (CommandDialog, aberto em :197), importada em src/components/layout/Header.tsx:45 e montada em Header.tsx:234.

**Como implementar.** Apagar src/components/search/GlobalSearch.tsx e seu teste, em PR separada e sozinha (nada mais importa os dois). Se o dono quiser guardar, no minimo um comentario no topo marcando como nao usado.

**Benefício.** Menos chance de correcao aplicada no arquivo errado e menos codigo para carregar e manter.


### MODA-9 · Base tecnica esta boa: a biblioteca de janelas ja entrega foco preso, Esc e trava de rolagem

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Nao e um problema, e o contraponto que define o tamanho do trabalho. As janelas feitas com a biblioteca padrao (Radix) ja estao corretas em foco, teclado e rolagem. O que falta e (a) endereco na URL/Voltar e (b) trazer para o mesmo padrao pelo menos 7 overlays feitos a mao - o dobro do que se imaginava. Nao ha necessidade de reescrever os 217 modais.

**Evidência.** package.json:356 @radix-ui/react-dialog ^1.1.23, :351 @radix-ui/react-alert-dialog ^1.2.1, :360 @radix-ui/react-popover ^1.3.1, :411 vaul ^1.1.2 - versoes atuais; src/components/ui/dialog.tsx:126 registra no proprio codigo que o Radix cuida de foco, Esc e trava de rolagem. Ja usam FocusTrap: src/components/search/VoiceSearchOverlay.tsx:245, src/components/kit-builder/KitOnboardingTour.tsx:92, src/components/layout/SidebarReorganized.tsx:640. Overlays a mao fora do padrao, pelo menos 7: EnhancedSpotlight.tsx:207, PresentationMode.tsx:157, SmartMobileNav.tsx:96, MockupClientSelector.tsx:311, src/components/layout/PanelComponents.tsx:42, src/components/quotes/company-contact/CompanySearchDropdown.tsx:284 e src/components/onboarding/OnboardingTour.tsx:138 (este montado em GlobalOverlay.tsx:42) - os tres ultimos sem role, aria-modal ou FocusTrap.

**Como implementar.** Nenhuma mudanca de codigo. Serve para dimensionar: o esforco desta dimensao e 1 hook (useUrlBoolean com push), cerca de 5 modais convertidos a URL e 7 overlays alinhados ao padrao do FocusTrap.

**Benefício.** Evita contratar ou aprovar uma reescrita de modais que nao e necessaria, e deixa a fila de arrumacao com tamanho real.


### MODA-10 · Modal abrindo modal: escolher carrinho dentro da ficha do produto empilha duas janelas para uma unica decisao

`P4` · impacto **baixo** · esforço **medio**

**O que acontece hoje.** Quando o vendedor clica em adicionar ao carrinho na ficha rapida, abre outra janela dentro da janela que ja estava aberta. Sao duas janelas empilhadas para uma decisao simples - escolher o carrinho - que caberia como um passo dentro da propria ficha. Empilhar janelas deixa o vendedor sem saber onde esta e qual fechamento desfaz o que.

**Evidência.** src/components/products/ProductQuickView.tsx:410 renderiza <CartSelectorDialog> dentro do <DialogContent> que vai de :393 a :739; src/components/cart/CartSelectorDialog.tsx:37-38 e um Dialog completo. NAO VERIFICADO: que um clique fora feche as duas janelas - cada Dialog monta portal e overlay proprios (src/components/ui/dialog.tsx:129 e :20-26) e o comentario em dialog.tsx:126 diz que o Radix cuida de foco, Esc e rolagem, entao a janela interna deve absorver o clique sozinha.

**Como implementar.** Transformar a escolha de carrinho em um passo dentro da propria ficha (um seletor no rodape do DialogContent de ProductQuickView.tsx, reusando a lista de carrinhos do CartSelectorDialog) em vez de abrir um segundo Dialog. Se o dono preferir o caminho mais curto, mover <CartSelectorDialog> para fora do </DialogContent> (depois da linha 739, como irmao), padrao que o projeto ja usa em src/components/quotes/PdfGenerationDialog.tsx:608.

**Benefício.** Escolher o carrinho deixa de ser uma segunda janela: o vendedor termina a adicao sem trocar de contexto e sem duvida sobre o que o X fecha.

**Referência.** ARIA APG - Dialog: dialogos irmaos em vez de aninhados quando nao ha hierarquia real.


---

## 9. Busca, filtros e volta ao resultado

> **Estado atual.** A infraestrutura de busca e filtro é boa isoladamente (paleta global com Ctrl+K e dicas de teclado, histórico unificado em useSearchHistory.ts, hook maduro de filtros-na-URL em useListUrlState.ts com 226 linhas e re-sincronização no botão voltar), mas ela não está ligada nas duas telas que mais importam: o catálogo da home não grava filtro nem termo de busca no endereço da página (useCatalogState.ts:66 usa `useSearchParams` sem a função de escrita; o único write é a ordenação, em :193) e a quantidade de blocos já carregados vive só em memória (:250, resetada em :458-460). O cenário crítico — filtrar, carregar mais, abrir um produto e voltar — falha em três camadas ao mesmo tempo: filtros e busca perdidos, contagem de páginas zerada e rolagem não restaurada, porque a grade rola dentro de um quadro interno (VirtualizedProductGrid.tsx:290) que o navegador não restaura. Somam-se dois defeitos pontuais de baixo custo: Ctrl+K abre duas janelas (useGlobalShortcuts.ts:82 e EnhancedSpotlight.tsx:132-137, ambos montados em MainLayout) e a ação de recuperação da busca vazia envia o termo em `?q=`, parâmetro que nenhuma tela do app lê (EmptySearchState.tsx:59 vs useCatalogState.ts:100).

### BUSC-1 · Ctrl/Cmd+K abre duas janelas de busca ao mesmo tempo

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Dois componentes diferentes escutam o mesmo atalho e os dois estão sempre montados. Uma única tecla abre a paleta de busca global e o "Spotlight" de navegação juntos, uma sobre a outra. O usuário vê duas caixas e não sabe em qual digitar.

**Evidência.** src/hooks/ui/useGlobalShortcuts.ts:82-87 `if (e.key === 'k' || e.key === 'K') { e.preventDefault(); const nextState = !searchOpen; setOpenSearch(nextState); ... }`, registrado em `document.addEventListener('keydown', ...)` (:114) e montado em src/components/layout/MainLayout.tsx:74. E src/components/common/EnhancedSpotlight.tsx:132-137 `if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setIsOpen((prev) => !prev); ... }` com `window.addEventListener('keydown', ...)` em :170-173, montado via src/components/layout/GlobalOverlay.tsx. As duas interfaces existem de fato: `<GlobalSearchPalette />` em src/components/layout/Header.tsx:234 e o modal próprio do Spotlight em EnhancedSpotlight.tsx:198-212 (`z-[101]`). O `preventDefault` de um não impede o listener do outro (document → window), então os dois abrem.

**Como implementar.** Remover o bloco de Ctrl/Cmd+K de `EnhancedSpotlight.tsx:132-137` e deixar o atalho só em `useGlobalShortcuts.ts` (hook centralizador, como indica o comentário em src/components/search/useGlobalSearch.ts:292). Se o Spotlight precisar de atalho próprio, dar outro (ex.: Ctrl+Shift+P). Diff de ~8 linhas removidas.

**Benefício.** Uma tecla, uma janela de busca. Acaba a sobreposição que faz o usuário perder o que digitou e desconfiar do atalho.

**Referência.** Apple HIG / Material — um atalho global mapeia para exatamente uma ação


### BUSC-2 · O "Buscar no catálogo" da tela de busca sem resultado perde o termo digitado

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Quando a busca global não acha nada, o app oferece "Buscar no catálogo" — a ação de recuperação mais importante. Mas ela envia o termo num parâmetro que nenhuma tela do app lê. O usuário cai no catálogo cheio, sem o termo aplicado, e tem de digitar tudo outra vez.

**Evidência.** src/components/search/EmptySearchState.tsx:59 `onClick: () => onAction(`/?q=${encoded}`)`; esse `onAction` é `handleEmptyAction` em src/components/search/GlobalSearchPalette.tsx:123, que chama `s.handleSelect(href)`. O catálogo da home lê outro nome: src/hooks/products/useCatalogState.ts:100 `const searchQueryFromUrl = searchParams.get('search') || '';`. Busca por `get('q')` em todo o src/ (fora de testes): zero ocorrências — nenhuma tela lê o parâmetro `q`.

**Como implementar.** Trocar `q` por `search` em src/components/search/EmptySearchState.tsx:59 (verificar as outras ações do mesmo array, logo abaixo, que seguem o mesmo molde). Correção de 1 caractere por ocorrência.

**Benefício.** A principal saída da busca vazia passa a funcionar: o termo chega aplicado no catálogo, em vez de jogar o usuário na lista inteira.

**Referência.** NN/g — "No results" pages devem oferecer recuperação que preserve a consulta do usuário


### BUSC-3 · As etiquetas removíveis de filtro só existem na home; em /produtos e /filtros o usuário não vê o que está filtrando

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Existe um componente que mostra cada filtro ativo como etiqueta com "×" para remover um por um. Ele está ligado só na home. Nas telas /produtos e /filtros (a mesma tela do Super Filtro) o usuário só tem um número — "Limpar (7)" — e não sabe quais sete filtros estão ligados, nem consegue desligar apenas um sem abrir o painel inteiro.

**Evidência.** src/components/catalog/CatalogActiveFilters.tsx:19-30 (`rmBadge` com `×` e `onClick={onRemove}`), :33 exportação; importado em um único lugar de produção: src/pages/Index.tsx:10, usado em :136 — rota `/` (src/routes/client-routes.tsx:22). As rotas `/produtos` e `/filtros` (src/routes/product-routes.tsx:24 e :34) renderizam `FiltersPage`, onde a busca por 'ActiveFilters', 'rmBadge', '×' e 'removeFilter' retorna zero; o único feedback é src/pages/products/FiltersPage.tsx:410 `Limpar ({state.activeFiltersCount})`.

**Como implementar.** Importar `CatalogActiveFilters` em src/pages/products/FiltersPage.tsx e renderizá-lo logo acima da grade, passando `state.filters`, `state.handleFilterChange` e `state.activeFiltersCount` — as três props que o componente já espera e que o estado da página já expõe. ~5 linhas.

**Benefício.** O usuário vê em texto o que está filtrando e remove um critério com um clique, sem reabrir o painel — menos abandono na tela que mais filtra.

**Referência.** NN/g — "Applied filters must be visible and individually removable" (padrão de e-commerce)


### BUSC-4 · Filtrar no catálogo da home e voltar apaga tudo: filtros não vão para o endereço da página

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** A home (`/`) é o catálogo principal. Lá o usuário escolhe cor, categoria, fornecedor, faixa de preço — e nada disso entra no endereço (URL) da página. Só a ordenação entra; o termo digitado é apenas lido da URL quando o usuário chega por link, nunca gravado. Resultado: ao abrir um produto e voltar, a lista reaparece sem filtros e sem a busca; e o link não pode ser copiado para um colega ou cliente com a seleção montada.

**Evidência.** src/hooks/products/useCatalogState.ts:66 `const [searchParams] = useSearchParams();` (sem a função de escrita) e :113 `const [filters, setFilters] = useState<FilterState>(defaultFilters);`. A URL é só lida: :100 `searchParams.get('search')` e :137 `searchParams.get('sort')`. `handleSearch` (:760-768) só chama setSearchQuery/addToHistory, não escreve na URL. O único write do arquivo é a ordenação: :193 `navigate(newPath, { replace: true })`. Zero `setSearchParams` no arquivo; src/pages/Index.tsx não usa searchParams.

**Como implementar.** Já existe o padrão pronto no repo: src/hooks/common/useListUrlState.ts (226 linhas, com re-sincronização no botão voltar). Em `useCatalogState.ts`, inicializar `filters` a partir de `searchParams` (mesma leitura que src/pages/filters/useFiltersPageState.ts:100-140 já faz) e adicionar um efeito que grava os filtros ativos na URL — pode copiar o bloco de useFiltersPageState.ts:230-275. Diff concentrado em 1 arquivo.

**Benefício.** Voltar devolve a lista exatamente como estava, com busca e filtros, e o vendedor pode mandar por WhatsApp o link de uma seleção já pronta.

**Referência.** NN/g — "Maintain Context in Navigation": o estado de uma lista deve ser endereçável (deep-link) para sobreviver a ida-e-volta e a compartilhamento


### BUSC-5 · Voltar à lista joga o usuário de novo no começo: a "página 3" não é guardada

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** O catálogo carrega produtos em blocos (rolar para baixo traz mais). Quantos blocos já foram abertos vive só na memória da tela. Abrir um produto e voltar reinicia a contagem: quem já havia rolado até o terceiro bloco volta para o primeiro e precisa rolar tudo de novo. Em catálogo com milhares de itens isso é desistência pura.

**Evidência.** src/hooks/products/useCatalogState.ts:250 `const [displayCount, setDisplayCount] = useState(ITEMS_PER_PAGE);`; :458-460 `useEffect(() => { setDisplayCount(ITEMS_PER_PAGE); }, [filters, sortBy, debouncedSearch]);` (reset a cada mudança de filtro/ordem/busca); :635-655 `loadMore` só faz `setDisplayCount((prev) => prev + ITEMS_PER_PAGE)`. Nenhuma ocorrência de sessionStorage nem de setSearchParams no arquivo, e nenhuma restauração de paginação/rolagem em src/.

**Como implementar.** Menor mudança: gravar `displayCount` no `sessionStorage` com chave que inclua a assinatura dos filtros e reidratá-lo no `useState` inicial da linha 250 — mesmo padrão que o repo já usa para ordenação em src/pages/filters/useFiltersPageState.ts:135 (`sessionStorage.getItem('catalog:sortBy')`). Alternativa: expor `?carregados=N` na URL junto do achado de filtros-na-URL.

**Benefício.** Quem rolou muito volta para onde parou, em vez de recomeçar a navegação e desistir no meio.

**Referência.** NN/g — "Search-results pages: preserve pagination state on back"


### BUSC-6 · A posição da rolagem nunca volta porque a grade rola dentro de uma caixa, não na página

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** A grade de produtos rola dentro de um quadro interno com altura fixa, não na página inteira. O navegador só sabe devolver a rolagem da página; rolagem de quadro interno ele ignora. Por isso, mesmo que os filtros voltassem, o usuário sempre reapareceria no topo da lista.

**Evidência.** src/components/products/VirtualizedProductGrid.tsx:290 `className="scrollbar-products h-full overflow-y-auto ..."` no div com `ref={parentRef}` (:288) e `style={{ contain: 'strict' }}` — a linha :232 é o mesmo className no container do skeleton. src/pages/products/FiltersPage.tsx:661 `h-[calc(100vh-280px)] min-h-[500px] overflow-y-auto`. src/components/common/RouteScrollReset.tsx trata apenas `window.scrollTo` e sai no voltar (`if (navType === NavigationType.Pop) return;`) — nada lê ou grava o scrollTop do container. A grade serve as duas telas (src/components/catalog/CatalogContent.tsx:198 e src/pages/products/FiltersPage.tsx:610).

**Como implementar.** Em `VirtualizedProductGrid.tsx`, salvar `parentRef.current.scrollTop` (com debounce) no `sessionStorage` usando chave que inclua rota + filtros, e restaurá-lo quando `useNavigationType() === 'POP'`. O arquivo já tem listener de scroll no container (linhas 190-195) — aproveitar esse handler. O efeito das linhas 210-222 (`scrollResetKey`) deve ser pulado nesse caso de volta.

**Benefício.** O produto que o usuário acabou de ver reaparece na tela, na mesma altura — a sensação é de continuar, não de recomeçar.

**Referência.** WCAG 2.2 / NN/g — restauração de posição de rolagem em listas longas; containers com overflow precisam de restauração manual


### BUSC-7 · O catálogo baixa todas as páginas de produto automaticamente ao abrir

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Na tela /produtos, assim que uma página de produtos termina de chegar, o app já pede a próxima — em laço, até acabar o catálogo. É isso que a barra "Carregando X de Y produtos" mostra: o usuário espera o catálogo inteiro (milhares de itens) mesmo quando ia filtrar nos primeiros segundos. Também é o motivo de a filtragem por categoria/cor acontecer no navegador em vez do banco.

**Evidência.** src/pages/filters/useFiltersPageState.ts:190-192 `useEffect(() => { if (hasNextPage && !isFetchingNextPage) fetchNextPage(); }, [hasNextPage, isFetchingNextPage, fetchNextPage]);`; contador em src/pages/products/FiltersPage.tsx:179-181 `Carregando {state.loadedCount.toLocaleString('pt-BR')} de {(state.totalEstimate ?? 0)...} produtos ({state.loadingProgress}%)`. A filtragem client-side consta em useFiltersPageState.ts:185-187 ('filtrada 100% client-side via categoryFilteredProductIds').

**Como implementar.** Não é refactor: condicionar esse efeito a existir filtro client-side ativo (cor/categoria/material), o único caso que exige o conjunto completo. Sem filtro ativo, deixar o carregamento acontecer por rolagem, como já faz a home (`loadMore` por IntersectionObserver em src/hooks/products/useCatalogState.ts:666-680). Mudança de condição em 1 efeito; medir antes/depois com o próprio contador de FiltersPage.tsx:179.

**Benefício.** A lista fica utilizável em segundos em vez de minutos, e cai o consumo de dados de quem abre o catálogo no celular.

**Referência.** Web Vitals / NN/g — tempo até a primeira interação útil em listas longas; carregar sob demanda, não antecipadamente


### BUSC-8 · As duas telas de lista mais usadas ficaram fora do padrão de filtros-na-URL que já existe no projeto

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** O projeto já tem um mecanismo maduro para manter filtros, ordem e busca no endereço da página, incluindo tratamento do botão voltar. Ele foi adotado em telas secundárias; o catálogo e o Super Filtro — o coração do produto — ficaram de fora, cada um com sua própria solução parcial. Isso é a causa comum dos defeitos de filtro perdido e link que não compartilha seleção.

**Evidência.** src/hooks/common/useListUrlState.ts (226 linhas; cabeçalho na linha 15: "Consumidores: /orcamentos (useQuotesListPage) e /carrinhos (CartsListPage)"). Consumidores reais fora de testes: src/components/inventory/StockDashboard.tsx:132, src/pages/quotes/useQuotesListPage.ts:42, src/pages/products/CartsListPage.tsx:207, src/pages/products/ComparePage.tsx:63. Zero importações do hook em src/hooks/products/useCatalogState.ts e em src/pages/filters/useFiltersPageState.ts.

**Como implementar.** Não reescrever nada: adotar `useListUrlState` incrementalmente, começando pelas chaves simples (busca, ordenação, modo de visualização) em `useCatalogState.ts`, mantendo os filtros de lista (cores, categorias) na serialização que useFiltersPageState.ts:230-275 já implementa. Duas PRs separadas (uma por tela) para não misturar escopo.

**Benefício.** Um só comportamento de lista em todo o app: filtra, compartilha, volta — sempre igual, e cada correção futura vale para todas as telas.

**Referência.** Consistência interna (Nielsen, heurística 4) — um padrão já construído deve valer para as telas principais


### BUSC-9 · A tela do produto perde o contexto da lista: o único caminho de volta leva ao catálogo zerado

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Ao clicar num produto, o app navega sem registrar de qual lista e de quais filtros o usuário partiu. Na tela do produto não há "Voltar aos resultados": o único link de volta é o genérico "Início" do caminho de navegação, que abre o catálogo sem nenhum filtro. Quem veio de uma seleção filtrada perde o contexto e recomeça.

**Evidência.** src/components/products/ProductCard.tsx:612, :641 e :646 — `navigate(`/produto/${product.id}...`)` sem a opção `state`. src/pages/products/ProductDetail.tsx não tem `navigate(-1)` nem usa src/components/common/BackButton.tsx, e src/components/products/ProductStickyHeader.tsx não tem nenhuma seta/rótulo de voltar. O único link de retorno é o breadcrumb global: src/components/common/PersistentBreadcrumbs.tsx:85-87 ('Início' → '/'); existe ainda um 'Voltar para Vitrine' restrito ao estado de erro em ProductDetail.tsx:293.

**Como implementar.** Duas linhas por chamada: em `ProductCard.tsx` passar `{ state: { from: location.pathname + location.search } }` no `navigate`. Em `ProductDetail.tsx`, renderizar o componente que já existe — src/components/common/BackButton.tsx — com `targetPath` vindo desse `state` (e o catálogo como padrão), rótulo "Voltar aos resultados". Não cria componente novo.

**Benefício.** Um caminho de volta visível que devolve a mesma lista filtrada, inclusive para quem abriu o link do produto direto.

**Referência.** Material Design — "Up" action: toda tela de detalhe oferece retorno explícito ao seu contexto de origem


### BUSC-10 · Buscas feitas dentro do Super Filtro nunca entram no histórico que a própria tela mostra

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A tela /produtos tem um botão de "Histórico" de buscas. Ele lê o histórico guardado, mas a tela nunca grava nada: o que o usuário digita ali não é registrado. Só as buscas feitas na home aparecem nessa lista. Para o usuário, o histórico parece quebrado — "acabei de buscar e não está aqui".

**Evidência.** src/pages/products/FiltersPage.tsx:105 `const { history: rawSearchHistory, clearHistory } = useSearchHistory('general');` (:106 mapeia os labels); zero chamadas de `addToHistory`/`addItem` nesse arquivo e em src/pages/filters/useFiltersPageState.ts. O write existe só na home: src/hooks/products/useCatalogState.ts:764 `if (query) addToHistory(query);`, com a função vinda do hook de busca em :325 e src/hooks/common/useSearch.ts:42 usando o mesmo namespace 'general'. A busca da tela (SmartSearchInput, FiltersPage.tsx:245) só chama `state.handleFilterChange` (:270).

**Como implementar.** Em `FiltersPage.tsx:105`, pegar também a função de adicionar do `useSearchHistory('general')` e chamá-la no mesmo ponto onde a busca é confirmada/debounced (o termo já está em `state.filters.search`). 3-4 linhas, mesmo armazenamento, nenhuma migração.

**Benefício.** O histórico passa a refletir de verdade o que o usuário buscou, em qualquer tela — repetir uma busca recente volta a ser um clique.

**Referência.** NN/g — "Recent searches" só gera confiança se registrar todas as buscas do usuário


### BUSC-11 · Atalho "/" para focar a busca existe só na home; no Super Filtro não funciona

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Na home, apertar "/" leva o cursor direto para o campo de busca (padrão de GitHub, Notion, Figma). Nas telas /produtos e /filtros, nada acontece — o usuário precisa achar e clicar no campo. Mesma tarefa, comportamento diferente por tela.

**Evidência.** src/components/catalog/CatalogHeader.tsx:44 `if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {` dentro do `useEffect` em :42, que foca `searchRef.current?.querySelector('input')` (:50); `CatalogHeader` é importado em src/pages/Index.tsx:8 e usado em :98. Em src/pages/products/FiltersPage.tsx a busca por `'/'` retorna zero linhas e não há import de CatalogHeader (a tela usa `SmartSearchInput`, :44 e :245). Terceira implementação isolada em src/components/novelties/NoveltyProductGrid.tsx:134.

**Como implementar.** Extrair o efeito de 12 linhas de `CatalogHeader.tsx:41-55` para um hook pequeno (ex. `useSlashFocus(ref)`) em src/hooks/ui/ e chamá-lo nas três telas; ou — menor ainda — adicionar o atalho ao `useGlobalShortcuts.ts`, que já é global e já ignora digitação em inputs (linha 55).

**Benefício.** O mesmo atalho funciona em qualquer lista, e quem usa teclado todo dia não precisa reaprender por tela.

**Referência.** GitHub/Notion/Figma — "/" como atalho padrão de foco na busca; Nielsen heurística 4 (consistência)


### BUSC-12 · Busca avançada com foto e voz está construída e não é exibida em nenhuma tela

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Existe um componente completo de busca avançada (busca por imagem, busca por voz, sugestões, histórico) terminado no código, mas ele não é renderizado em lugar nenhum do app — só em testes. É recurso já pago em desenvolvimento que não chega ao usuário, e código que os próximos agentes vão manter sem necessidade.

**Evidência.** src/components/search/AdvancedSearch.tsx importa `VisualSearchButton` (:8), `useSpeechRecognition` (:13) e `const LazyVoiceOverlay = lazy(() => import('./VoiceSearchOverlayConnected'));` (:15). Busca por `AdvancedSearch` em todo o src/, fora do próprio arquivo: só src/components/search/index.ts:4 (reexport), src/components/search/__tests__/AdvancedSearch.test.tsx (:71, :73, :78, :85) e uma menção em comentário em src/lib/filters/voiceFilterPatch.ts:8. Nenhuma tela ou rota renderiza o componente.

**Como implementar.** Decisão do dono, duas opções de diff mínimo: (a) ligar — renderizar `AdvancedSearch` dentro da tela /produtos ou como aba da paleta global, validando antes se `VisualSearchButton` tem back-end ativo; (b) desligar — remover o export de `index.ts:4` e marcar o arquivo como não usado, para ninguém mais investir manutenção nele.

**Benefício.** Ou o cliente passa a usar a busca por foto/voz, ou o time para de manter uma tela que ninguém vê.

**Referência.** Governança de produto — recurso construído e não exposto é custo sem retorno


### BUSC-13 · Mudar filtro em /produtos sobrescreve o histórico: o botão voltar pula o catálogo inteiro

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Na tela do Super Filtro, cada ajuste de filtro substitui a entrada de histórico em vez de criar uma nova. Então o botão voltar nunca desfaz um filtro — ele sai direto para a tela anterior ao catálogo. Quem ajustou cinco filtros não tem como recuar um passo.

**Evidência.** src/pages/filters/useFiltersPageState.ts:268-275 — `setSearchParams((prev) => { ... return params; }, { replace: true });` dentro do efeito que serializa os filtros (termina em :276 `}, [filters, setSearchParams]);`); e :412-421 o mesmo padrão para `viewMode`, também com `{ replace: true }` em :419.

**Como implementar.** Decisão de produto antes do código: trocar `replace: true` por push só nos filtros escolhidos deliberadamente (categoria, cor, fornecedor), mantendo `replace` para digitação contínua (termo de busca, faixa de preço em slider). Alterar apenas a chamada da linha 274.

**Benefício.** O botão voltar desfaz o último filtro, como o usuário espera — sem jogá-lo fora da tela.

**Referência.** NN/g / Material — "Back" deve desfazer o último passo significativo do usuário, não a navegação inteira


### BUSC-14 · Cada tela de lista inventa o nome dos parâmetros no endereço: links não se entendem entre telas

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** A mesma informação tem nomes diferentes dependendo da tela: ordenação é `sort` na home e `sortBy` em /produtos; busca é `search` nas duas telas de produto, mas `q` em /orçamentos e no link de recuperação da busca global. Isso impede reaproveitar link, atalho ou integração, e é exatamente a razão do termo perdido no "Buscar no catálogo" da busca vazia.

**Evidência.** src/hooks/products/useCatalogState.ts:100 lê `search` e :137 lê `sort`; src/pages/filters/useFiltersPageState.ts:230 `params.set('search', filters.search)` e :263 `if (filters.sortBy && filters.sortBy !== 'newest') params.set('sortBy', filters.sortBy);`; src/pages/quotes/useQuotesListPage.ts:24 `const URL_KEYS = { status: 'all', sort: 'newest', q: '' } as const;`; src/components/search/EmptySearchState.tsx:59 usa `q`.

**Como implementar.** Definir um vocabulário único (sugestão: `search` para busca e `sort` para ordenação, já presentes no catálogo) e aceitar o nome antigo como alias de leitura — o repo já faz isso em useFiltersPageState.ts:106 (`get('minSupplierSales90d') ?? get('minSupplierSales30d')`). Nenhum link antigo quebra.

**Benefício.** Um endereço de lista significa a mesma coisa em qualquer tela; links e integrações param de perder informação no caminho.

**Referência.** Boa prática de URL design — vocabulário único de query params por produto, com alias de compatibilidade


### BUSC-15 · O ranking de templates em /admin/kit-templates/metricas mostra a tabela sem nenhuma linha quando não há dados

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** Nessa tela administrativa, quando a consulta volta vazia o esqueleto de carregamento sai e sobram só os cabeçalhos da tabela, sem linha nenhuma e sem texto. O usuário não sabe se não há dados ainda, se deu erro, ou se a tela travou — e não recebe nenhuma ação de saída.

**Evidência.** src/pages/admin/KitTemplatesMetricsPage.tsx:179 `{(templates ?? []).map((t) => (` — há skeleton de carregamento em :161-165, mas nenhum ramo para lista vazia, enquanto o card vizinho da mesma página tem (:231 `(heatmap ?? []).length === 0 ?` → 'Sem dados ainda.'). O componente reutilizável existe: src/components/common/EmptyState.tsx. Outras duas telas antes suspeitas já estão resolvidas: src/components/admin/discontinued/DiscontinuedTable.tsx:93-100 ('Nenhum produto neste filtro.') e src/pages/trends/TrendsCharts.tsx:160.

**Como implementar.** Envolver o `.map` de KitTemplatesMetricsPage.tsx:179 num ternário: lista vazia e não carregando → `<EmptyState />` com título, explicação e um próximo passo, seguindo o texto que o card de :231 já usa. ~6 linhas, componente já pronto.

**Benefício.** O usuário entende por que a tela está vazia e tem o que clicar, em vez de achar que o sistema falhou e abrir chamado.

**Referência.** NN/g — "Empty states" devem explicar a causa e oferecer o próximo passo; Material Design "Empty states"


---

## 10. Erros, bloqueios, loops e becos sem saída

> **Estado atual.** A camada de autenticacao e redirect e a parte mais bem cuidada do app (destino pos-login validado em 3 fontes, quebra de loop no MFA com historico interno rastreado), mas as telas de SAIDA de erro sao fracas. Um bug de uma linha custa contexto todo dia: a expulsao por sessao expirada manda /login?next=..., e a tela de login so le ?redirect= (session-recovery.ts:112 vs Auth.tsx:85). Qualquer erro de render apaga header e menu e so oferece recarregar a mesma rota quebrada (ProtectedRoute.tsx:79-96 + AppRoutes.tsx:175-176), o bloqueio de 21 rotas administrativas e um texto curto com recarregamento total (AdminRoute.tsx:61-69) e tres botoes Voltar usam o voltar do navegador sem verificar se existe historico interno (DevAccessDeniedPage.tsx:388-392, NotFound.tsx:85, DiscountRequestDetailPage.tsx:157) - padrao que o proprio repo ja resolve corretamente em MfaChallengeDialog.tsx:136-151. Os 12 achados foram verificados contra o codigo e todos confirmados.

### ERRO-1 · Sessao expirada: ao relogar o usuario cai na Home, nao onde estava

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Quando a sessao morre, o app faz logout, avisa que a sessao expirou e manda o usuario para /login carregando a rota em que ele estava. Mas manda com o nome de parametro errado: envia `next` e a tela de login so le `redirect`. O destino e descartado e, depois de digitar a senha, o usuario aterriza na Home e tem que achar de novo o orcamento, cliente ou relatorio em que estava. Como o redirect e um recarregamento completo da pagina, o caminho tambem nao fica salvo em nenhum outro lugar: o parametro ignorado era o unico portador.

**Evidência.** src/lib/auth/session-recovery.ts:112 `window.location.replace(`/login?next=${next}`)` contra src/pages/auth/Auth.tsx:85 `queryRedirect: searchParams.get('redirect')` (nenhum ponto do src le `get('next')`); src/routes/public-routes.tsx:51 confirma /login = Auth; o unico save alternativo do destino esta em src/components/layout/ProtectedRoute.tsx:43, que nao roda nesse caminho.

**Como implementar.** Mudanca de uma linha: em src/lib/auth/session-recovery.ts:112 trocar `/login?next=` por `/login?redirect=`, nome que Auth.tsx e resolveRedirectTarget ja entendem e ja validam contra rotas de auth (src/lib/auth/resolve-redirect-target.ts:62). Alternativa equivalente: aceitar os dois nomes em Auth.tsx:85 (`searchParams.get('redirect') ?? searchParams.get('next')`).

**Benefício.** Quem e desconectado no meio do trabalho volta exatamente para a tela onde estava depois do login, em vez de recomecar a navegacao. Elimina um atrito diario que hoje custa alguns cliques e a busca do registro perdido.

**Referência.** NN/g - Recognition rather than recall: preservar o contexto do usuario apos interrupcoes de autenticacao


### ERRO-2 · Qualquer erro de tela derruba o app inteiro e a unica saida recarrega a mesma rota quebrada

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** A protecao contra erros envolve header, menu lateral e conteudo juntos. Quando qualquer pagina da erro, tudo desaparece e sobra uma caixa de falha com um unico botao, Recarregar Modulo, que recarrega a MESMA rota. Se o erro vier de um dado daquele registro, que e o caso comum, recarregar reproduz o erro: o usuario fica preso no ciclo recarregar-erro-recarregar, sem menu, sem link para a Home, sem busca. A unica saida e editar a URL na barra do navegador - algo que o usuario de negocio nao faz. Apertar o voltar do navegador recupera, porque a protecao escuta a mudanca de historico, mas isso nao esta escrito em lugar nenhum na tela.

**Evidência.** src/routes/AppRoutes.tsx:175-176 `<Route element={<ProtectedRoute />}><Route element={<ProtectedAppLayout />}>` (o layout e filho do guard); src/components/layout/ProtectedRoute.tsx:79-96 com acao unica em :86-92 (`label: 'Recarregar Modulo'`, `window.location.replace(url)`) e nenhuma segunda acao; src/components/errors/EnhancedErrorBoundary.tsx:133-134 e :146-151 (so reage a `popstate`).

**Como implementar.** Menor mudanca: em src/components/layout/ProtectedRoute.tsx:85-93 adicionar `secondaryAction={{ label: 'Ir para o inicio', onClick: () => (window.location.href = '/') }}` - o EmptyState ja aceita `secondaryAction` (src/components/common/EmptyState.tsx:42). Mudanca media, opcional depois: mover o EnhancedErrorBoundary para dentro de MainLayout, em volta do `<Outlet />`, para que o erro de uma pagina nao apague o menu lateral.

**Benefício.** O usuario sempre tem um caminho de volta ao sistema depois de um erro, em vez de ficar numa tela morta repetindo o recarregamento e abrindo chamado.

**Referência.** Nielsen heuristica 9 - mensagens de erro devem oferecer uma acao de recuperacao construtiva


### ERRO-3 · Bloqueio das 21 rotas administrativas nao diz o que fazer e sai com recarregamento total

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Quem nao tem perfil de gestor e abre uma tela /admin ve apenas Area Administrativa - Acesso restrito a gestores e administradores e um botao Voltar ao inicio. Nao diz qual permissao falta, nem a quem pedir, nem oferece a rota em que ele estava. E o botao nao navega: forca um recarregamento completo do app, o que custa segundos e descarta tudo que estava carregado. E um tratamento muito pior do que o da area tecnica, que no mesmo repo ja tem pedido de acesso, link copiavel, e-mail de suporte e identificador do incidente.

**Evidência.** src/components/layout/AdminRoute.tsx:61-69, textos em :66-68 (`description="Acesso restrito a gestores e administradores."`, `action={{ label: 'Voltar ao inicio', onClick: () => (window.location.href = '/') }}`); compare com src/components/access/DevAccessDeniedPage.tsx:320-421; inventario/estado/rotas.json: 21 rotas com guardas ['ProtectedRoute','AdminRoute'].

**Como implementar.** Em src/components/layout/AdminRoute.tsx:61-69: (1) trocar `window.location.href = '/'` por `navigate('/')` (useNavigate ja disponivel via react-router-dom) para nao recarregar o app; (2) acrescentar na description a quem pedir liberacao e um `secondaryAction` com mailto de suporte, reaproveitando `DEV_ACCESS_CONTACT_EMAIL` de src/lib/access/request-dev-access.ts. Sem criar componente novo.

**Benefício.** Quem e bloqueado entende o motivo, sabe a quem pedir acesso e volta ao trabalho sem esperar o app recarregar. Reduz chamado de suporte do tipo nao consigo abrir essa tela.

**Referência.** WCAG 2.2 3.3.1 (Error Identification) / NN/g - erro deve dizer causa e proximo passo


### ERRO-4 · Voltar da tela de acesso tecnico pode nao fazer nada ou devolver para outra tela bloqueada

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Nas 32 rotas tecnicas, o usuario sem perfil dev ve a tela de bloqueio no proprio endereco bloqueado, sem redirect. O botao Voltar chama simplesmente o voltar do navegador. Dois problemas reais: quem chegou por link de WhatsApp, e-mail, favorito ou aba nova nao tem pagina anterior dentro do app, e o clique nao faz nada visivel - a tela parece travada; e se a pagina anterior tambem for tecnica, comum ao navegar entre /admin/telemetria, /admin/conexoes e /admin/status, o voltar cai em outra tela de bloqueio, e depois outra. O repo ja tem a solucao pronta e usada no dialogo de MFA: checa se existe historico interno antes de voltar e, se nao existir, vai para uma rota segura.

**Evidência.** src/components/layout/DevRoute.tsx:172-181 (renderiza DevAccessDeniedPage no path bloqueado) + src/components/access/DevAccessDeniedPage.tsx:386-392 `if (isAgente) navigate('/produtos'); else navigate(-1);` contra o padrao correto em src/components/security/MfaChallengeDialog.tsx:136-151 (`remembered && isSafeReturnPath` -> `rrIdxSnapshot > 0` -> fallback '/'); inventario/estado/rotas.json lista 32 rotas DevRoute, incluindo /admin/telemetria, /admin/conexoes e /admin/status.

**Como implementar.** Em src/components/access/DevAccessDeniedPage.tsx:386-392, substituir `navigate(-1)` por `navigate(resolveSafeReturnPath(user.id, blockedPath), { replace: true })`, importando de '@/lib/security/lastInternalRoute' (ja existe e ja e usado por DevRoute.tsx:10 e :147). Zero componente novo, cerca de 3 linhas.

**Benefício.** O botao Voltar sempre leva a uma tela que o usuario pode usar, inclusive quando ele abriu o link direto do e-mail. Acaba o vaivem entre telas bloqueadas.

**Referência.** NN/g - User control and freedom: toda saida de emergencia precisa ter destino valido


### ERRO-5 · A tela de erro promete recuperacao automatica que nao vai acontecer

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O texto da tela de falha diz que o sistema tentara se recuperar automaticamente. Isso so e verdade para um tipo especifico de falha, quando o navegador nao consegue baixar um pedaco do app depois de um deploy. Para erro de dado ou bug de tela, que e a maioria, nada e tentado: o usuario espera, nada acontece, e ele perde tempo antes de pedir ajuda ou recarregar.

**Evidência.** src/components/layout/ProtectedRoute.tsx:84 ("O sistema tentara se recuperar automaticamente.") contra src/components/errors/EnhancedErrorBoundary.tsx:209 `if (this.isChunkError(error) && this.state.retryCount < MAX_AUTO_RETRIES)`, com MAX_AUTO_RETRIES definido em :58 - a recuperacao automatica esta condicionada a erro de chunk.

**Como implementar.** Trocar o texto em src/components/layout/ProtectedRoute.tsx:84 por algo verificavel e acionavel, por exemplo: nao conseguimos carregar esta secao, tente recarregar; se o erro continuar, volte ao inicio e avise o suporte com o codigo do incidente. Nenhuma mudanca de logica.

**Benefício.** O usuario age na hora, recarregando ou saindo, em vez de esperar por uma recuperacao que nao existe. A tela passa a dizer a verdade.

**Referência.** NN/g - Visibility of system status: nao prometer comportamento que o sistema nao executa


### ERRO-6 · Na tela 404 o usuario logado perde o menu e o botao Voltar pode nao fazer nada

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A rota de pagina nao encontrada fica fora do layout autenticado de proposito, para funcionar sem sessao. O efeito colateral e que um usuario logado que clica num link velho perde header, menu lateral e busca: sobra uma tela isolada. Pior, o botao Voltar usa o voltar do navegador sem nenhuma verificacao - e o 404 chega quase sempre por link antigo de e-mail ou WhatsApp e por favorito, justamente o caso em que nao ha pagina anterior dentro do app: o clique nao faz nada ou joga o usuario para fora do sistema.

**Evidência.** src/routes/AppRoutes.tsx:185 `{notFoundRoute}` esta fora do bloco `<Route element={<ProtectedRoute />}>` das linhas 175-182; src/routes/client-routes.tsx:62; src/pages/NotFound.tsx:85 `onClick={() => window.history.back()}`.

**Como implementar.** Em src/pages/NotFound.tsx:81-89, condicionar o botao: usar `useNavigate()` e so mostrar ou ativar Voltar quando houver historico interno - `(window.history.state as {idx?:number})?.idx > 0`, mesmo teste ja usado em src/components/security/MfaChallengeDialog.tsx:145; caso contrario, esconder o botao e deixar so Ir para o inicio mais as sugestoes contextuais.

**Benefício.** Nenhum botao da tela de erro fica morto: o usuario que veio de um link velho sempre tem como entrar no sistema.

**Referência.** NN/g - Design guidelines for 404 pages: sempre oferecer rota de recuperacao valida


### ERRO-7 · A 404 sugere o Painel Admin para qualquer um, inclusive para quem sera bloqueado

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** A tela 404 monta sugestoes a partir do texto da URL. Se o endereco errado contiver admin, ela oferece Painel Admin para QUALQUER usuario, sem olhar o perfil. O vendedor que clicou num link administrativo quebrado recebe um convite e, ao aceitar, bate na tela de acesso negado: dois erros seguidos por uma sugestao que o app ja sabia ser invalida, porque o repo tem a funcao que decide se um caminho e navegavel para o perfil atual.

**Evidência.** src/pages/NotFound.tsx:26-38, bloco admin em :34-36 `if (path.includes('admin')) return [{ to: '/admin/usuarios', label: 'Painel Admin', icon: Home }]` - sem checagem de papel; a funcao `canNavigateTo` existe em src/lib/navigation/restricted-routes.ts (NAO VERIFICADO: as linhas 56-62 desse arquivo e a linha 116 de src/components/common/PersistentBreadcrumbs.tsx, citada como consumidor, nao foram reconferidas); inventario/estado/rotas.json confirma /admin/usuarios sob AdminRoute.

**Como implementar.** Em src/pages/NotFound.tsx, filtrar a lista `suggestions` com `canNavigateTo(s.to, { isDev, isAdmin })` usando os papeis do useAuth. Cuidado de escopo: a pagina tambem e renderizada sem sessao, por ficar fora do ProtectedRoute, entao tratar ausencia de usuario como sem permissao e simplesmente nao mostrar a sugestao admin.

**Benefício.** O usuario so recebe atalhos que ele consegue abrir, evitando a sequencia erro, sugestao, bloqueio.

**Referência.** NN/g - Error prevention: nao oferecer caminho que o sistema ja sabe que vai falhar


### ERRO-8 · Tela de aprovacao de desconto bloqueada nao oferece nenhuma acao

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Na tela de detalhe de aprovacao de desconto, quem nao tem o papel de gestor comercial recebe literalmente uma linha de texto cinza, Acesso restrito ao gestor comercial, e mais nada: nenhum botao, nenhum link, nenhuma indicacao de a quem pedir. E o bloqueio mais pobre do app. E no caso vizinho, solicitacao inexistente ou ja resolvida, o unico botao e o voltar do navegador, que nao funciona para quem abriu o link direto da notificacao ou do e-mail de aprovacao - que e exatamente como essa tela e acessada.

**Evidência.** src/pages/admin/DiscountRequestDetailPage.tsx:140-147 (bloco `!isAdmin` contem apenas um `<p>` em :146) e :148-168 (bloco `!data` com `onClick={() => navigate(-1)}` na linha 157).

**Como implementar.** No bloco `!isAdmin` (:140-147), usar o EmptyState existente (`variant="security"`, src/components/common/EmptyState.tsx) com titulo, a quem pedir e `action` navegando para '/admin/aprovacoes-desconto'. No bloco `!data` (:148-168), trocar o `navigate(-1)` de :157 por `navigate('/admin/aprovacoes-desconto')`, destino sempre valido para esse perfil.

**Benefício.** O gestor que abre um link de aprovacao antigo ou sem permissao entende a situacao e volta para a lista em um clique, em vez de encarar uma tela em branco.

**Referência.** WCAG 2.2 3.3.1 - identificar o erro e indicar como corrigir


### ERRO-9 · Link com codigo invalido joga o usuario na lista sem explicar nada

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Links de orcamento ou de produto com codigo malformado - link truncado no WhatsApp, copia incompleta, undefined numa URL antiga - redirecionam calados para a lista. O usuario clicou em orcamento do cliente X e apareceu na listagem geral, sem nenhuma mensagem: ele acha que o orcamento foi apagado ou que o sistema esta com defeito, e abre chamado. O app ja tem o padrao certo para isso: rotas descontinuadas mostram um aviso antes de redirecionar.

**Evidência.** src/routes/guards/ValidQuoteIdRoute.tsx:13-14 `if (!isValid) return <Navigate to="/orcamentos" replace />;` e src/routes/guards/ValidProductIdRoute.tsx:13-14 (mesmo padrao, para /produtos); contraste com src/components/layout/DeprecatedRoute.tsx:18-26, que dispara `toast.info` em :19-22 antes do `<Navigate>` de :26.

**Como implementar.** Nos dois guards, antes do `<Navigate>`, disparar um toast igual ao de DeprecatedRoute: `useEffect(() => { toast.info('Link invalido', { description: 'O endereco do orcamento esta incompleto. Mostrando a lista.' }) }, [])`. Cerca de 5 linhas por arquivo, nenhum componente novo.

**Benefício.** Quem clicou num link quebrado entende em um segundo por que caiu na lista, em vez de achar que o registro desapareceu e abrir chamado.

**Referência.** NN/g - Visibility of system status: toda mudanca de destino feita pelo sistema precisa ser explicada


### ERRO-10 · Existe uma tela 401 completa e pronta que nenhum caminho do app usa

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Ha uma pagina /unauthorized caprichada: explica que a sessao pode ter expirado, tem Tentar login novamente preservando o destino, Voltar para a Home e identificador de seguranca. Nenhum guard leva o usuario ate ela - o unico caminho e digitar a URL. Enquanto isso, quem e bloqueado de verdade recebe as caixas pobres de AdminRoute e ProtectedRoute: investimento feito e nao aproveitado. Um dos botoes dela tambem usa o voltar do navegador, que em chegada direta nao tem destino.

**Evidência.** src/routes/public-routes.tsx:55 `<Route path="/unauthorized" element={<Unauthorized />} />`; src/components/access/UnauthorizedPage.tsx:20-93 (acoes completas; `navigate(-1)` em :87); grep por '/unauthorized' no src fora de testes retorna apenas essa rota, a lista de prefixos bloqueados em src/lib/auth/post-login-redirect.ts:30 e um esqueleto em src/components/layout/SkeletonLoaders.tsx:348 - nenhum navigate ou Navigate para la.

**Como implementar.** Decidir uma das duas: (a) usar a tela - nos pontos de bloqueio por sessao ausente ou expirada apontar para /unauthorized com `state.from`, ou copiar seus 3 CTAs para os EmptyState de AdminRoute.tsx:61-69 e ProtectedRoute.tsx:59-72; (b) remover a rota e o arquivo. Em qualquer caso, trocar o `navigate(-1)` de UnauthorizedPage.tsx:87 por `resolveSafeReturnPath` (src/lib/security/lastInternalRoute.ts).

**Benefício.** O usuario bloqueado passa a receber a tela boa que ja foi paga, com caminho de volta ao login e ao trabalho; ou o app deixa de carregar codigo morto.

**Referência.** NN/g - Consistency and standards: um unico tratamento para bloqueio de acesso em todo o app


### ERRO-11 · Aviso de alteracoes nao salvas existe em uma unica tela e nao cobre perda por sessao expirada

`P3` · impacto **medio** · esforço **alto**

**O que acontece hoje.** So o construtor de orcamento usa a protecao de alteracoes nao salvas, e ela cobre apenas fechar ou recarregar a aba - nao cobre navegacao dentro do app nem, principalmente, o caso em que o proprio sistema expulsa o usuario por sessao expirada, quando o app troca de pagina sozinho e o que estava digitado vai embora. Os dois fluxos mais pesados tem rede de seguranca propria, porque o rascunho do orcamento e o backup do montador de kits gravam no navegador, mas os demais formularios longos do admin nao tem nem o aviso nem o backup: digitou, perdeu.

**Evidência.** src/hooks/common/useUnsavedChangesGuard.ts:23-34 (o unico efeito global e `beforeunload`) e :36-46 (`guardNavigation` existe mas nao e consumido: o unico uso de producao, src/pages/quotes/QuoteBuilderPage.tsx:148, desestrutura apenas `{ showDialog, confirmLeave, cancelLeave, message }`, logo o dialogo de navegacao interna nunca abre). Redes de seguranca existentes: src/components/quotes/QuoteAutoSave.tsx:170 (`localStorage.setItem(storageKey, ...)`) e src/hooks/kit-builder/useKitAutoSave.ts:375-421 (backup em beforeunload, setItem em :405). Expulsao que apaga o estado: src/contexts/AuthContext.tsx:185-187 (`setUser(newSession?.user ?? null)` no onAuthStateChange) + src/components/layout/ProtectedRoute.tsx:41-48 (`<Navigate to="/auth" state={{ from: location }} replace />` em :48).

**Como implementar.** O guard generico nao resolve redirect programatico, entao nao mexer nele. O alvo pratico e escolher os 2 ou 3 formularios longos de maior valor (por exemplo cadastro e edicao de produto no admin) e aplicar neles o padrao de src/hooks/kit-builder/useKitAutoSave.ts:375-421: snapshot em localStorage e restauracao ao montar. Opcionalmente, consumir `guardNavigation` (useUnsavedChangesGuard.ts:36-46) em QuoteBuilderPage.tsx:148 para cobrir navegacao interna.

**Benefício.** Trabalho digitado nao e perdido quando a sessao cai ou o usuario troca de tela sem salvar. Evita retrabalho em formularios longos e a desconfianca de que o sistema come dados.

**Referência.** NN/g - Autosave and recovery: sistemas devem proteger trabalho do usuario contra interrupcoes fora do controle dele


### ERRO-12 · Tentar novamente da tela de acesso tecnico perde o contexto que o codigo promete preservar

`P4` · impacto **baixo** · esforço **baixo**

**O que acontece hoje.** A tela de bloqueio tecnico tem um Tentar novamente pensado para quando o acesso acabou de ser liberado. O guard envia junto o contexto original da navegacao, como filtros e item selecionado, e o codigo documenta isso duas vezes. Mas a propriedade e recebida com outro nome e nunca usada, e o botao navega sem contexto nenhum: quem tentar de novo pode cair na tela certa com a lista vazia ou sem o registro que estava olhando.

**Evidência.** src/components/layout/DevRoute.tsx:179 `blockedState={blockedTarget.state}`; src/components/access/DevAccessDeniedPage.tsx:76-77 (a interface declara `blockedState?: unknown`) mas :117-119 desestrutura `_blockedState`, e :374 faz `navigate(blockedFullPath, { replace: true })` sem `state`; o comentario de promessa esta em :110.

**Como implementar.** Em src/components/access/DevAccessDeniedPage.tsx: renomear o parametro desestruturado para `blockedState` (:117-119) e passa-lo na navegacao de :374: `navigate(blockedFullPath, { replace: true, state: blockedState })`. Remover o `& { _blockedState?: unknown }` redundante da assinatura.

**Benefício.** Quem acabou de receber acesso retoma a tela com os mesmos filtros e o mesmo registro que tentou abrir, sem refazer o caminho.

**Referência.** NN/g - Recognition rather than recall: retomar a tarefa no ponto em que ela foi interrompida


---

## 11. Métricas, instrumentação e validação

> **Estado atual.** A navegação deste app está, na prática, sem medição: a tabela `navigation_analytics` acumulou 69 eventos entre 02/06/2026 e 03/12/2026 no banco de produção doufsxqlfjyuvxuezpln, porque só 2 botões do layout gravam algo (src/hooks/useNavigationAnalytics.ts:22) — o BackButton das 4 telas internas, o 404 e a tela de acesso negado não gravam nada. O que já está pronto não é usado nem legível: a função de agregação `fn_get_navigation_patterns` está viva em produção com zero chamadas no código, e a tabela `frontend_telemetry` tem 137.117 eventos sem nenhuma política de leitura, então qualquer painel que a consulte devolve vazio em silêncio. O painel existente fica atrás de barreira de desenvolvedor, onde o dono não entra. E a proteção é parcial: o teste unitário do teletransporte roda num job não bloqueante do CI, mas fica fora do test:ci-core — a única suíte dentro do check obrigatório que libera produção — e nenhum dos 3 testes de ponta a ponta de navegação entra em smoke ou critical.

### METR-1 · A medição de navegação existe, mas está morta: 69 eventos em 6 meses

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O app tem um registro de cliques de navegação ligado em produção, mas ele só captura 2 botões do layout. Resultado real no banco oficial: 69 linhas entre 02/06/2026 e 03/12/2026 — cerca de 11 eventos por mês. Com esse volume não se responde nenhuma pergunta de negócio (qual tela trava o usuário, onde ele desiste). Hoje a navegação é decidida por opinião, não por dado.

**Evidência.** Banco oficial doufsxqlfjyuvxuezpln: `select count(*), min(created_at), max(created_at) from public.navigation_analytics` → 69 linhas, 2026-06-02 09:24 a 2026-12-03 15:33. Para comparar, `frontend_telemetry` tem 137.117 linhas no mesmo período. Único ponto de escrita: src/hooks/useNavigationAnalytics.ts:27, com assinatura restrita a 2 botões em :22 (`buttonName: 'Início' | 'Teletransporte'`); grep em src/ e supabase/ não acha outro insert.

**Como implementar.** Não criar hook novo. Ampliar src/hooks/useNavigationAnalytics.ts: trocar a assinatura fechada da linha 22 por um union exportado (ex.: `NavAction = 'home' | 'teleport' | 'back_button' | 'breadcrumb' | 'dead_end'`) e exportar `trackNavigation(action, ctx)`. Nenhuma mudança de banco: a coluna `event_data` é jsonb livre e a política de INSERT só exige `user_id = auth.uid()`.

**Benefício.** Em duas semanas o dono passa a ter volume real de eventos para ver em quais telas o usuário precisa voltar, em vez de adivinhar.

**Referência.** Google HEART / Goals-Signals-Metrics: cada meta de produto precisa de um sinal instrumentado antes de virar métrica.


### METR-2 · O botão "Voltar para X" não registra nada — 4 telas são cegas

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O app tem dois botões de voltar. O "Teletransporte" (global) registra o clique; o "Voltar para X", usado no Kit Builder e em 3 telas de administração de papéis/permissões, não registra nada. Não há como saber se alguém usa esse botão nem se ele leva ao lugar certo. Se fosse removido amanhã, nenhum dado mostraria falta.

**Evidência.** src/components/common/BackButton.tsx:58-63 — `handleBack` faz só `navigate(-1)` (:60) ou `navigate(targetPath)` (:62), sem analytics; os imports (:1-6) são apenas react, react-router-dom, lucide-react, Button, Tooltip e cn. Usos: src/components/kit-builder/KitBuilderHeader.tsx:200, src/pages/admin/RolePermissionsPage.tsx:276, src/pages/admin/RolesPage.tsx:140, src/pages/admin/PermissionsPage.tsx:185. Em contraste, src/components/common/PersistentBreadcrumbs.tsx:63-66 chama `trackNavigationClick('Teletransporte', destination)`. O hook que registra só aceita 'Início' e 'Teletransporte' (src/hooks/useNavigationAnalytics.ts:22).

**Como implementar.** Em src/components/common/BackButton.tsx: importar o hook e, dentro de `handleBack` (:58-63), chamar `trackNavigation('back_button', { fallback: targetPath, usedHistory: window.history.length > 2 })`. Diff de ~4 linhas. Depende do union ampliado do achado anterior.

**Benefício.** Mostra se o botão de voltar das telas internas é usado ou ignorado — e portanto se vale manter dois sistemas de voltar.


### METR-3 · Beco sem saída não gera evento: 404 e "Acesso Restrito" são invisíveis

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Quando o usuário cai numa página que não existe (404) ou numa tela de acesso negado, o app não registra nada em produção — o 404 só escreve no console em ambiente de desenvolvimento. O KPI mais importante de navegação (quantas sessões terminam num beco sem saída, e vindo de qual link) é impossível de calcular hoje.

**Evidência.** src/pages/NotFound.tsx:18-23 — `useEffect` com `if (import.meta.env.DEV) logger.warn(...)` na linha 20, ou seja nada em produção; o comentário em :8-14 afirma que "o erro 404 já é capturado pelo EnhancedErrorBoundary", o que é falso: NotFound é renderizado como element de rota e 404 de rota não lança exceção. src/components/access/UnauthorizedPage.tsx (108 linhas) não tem nenhum useEffect, logger ou telemetria (grep por useEffect|logger|track|analytics|captureMessage casa só 3 linhas de classe CSS/título: :52, :55, :97).

**Como implementar.** Um `useEffect` de 3 linhas em cada página chamando o hook ampliado: em src/pages/NotFound.tsx:18-23 trocar o bloco DEV por `trackNavigation('dead_end', { kind: '404', attempted: location.pathname, referrer: document.referrer })`; em src/components/access/UnauthorizedPage.tsx acrescentar o mesmo com `kind: 'unauthorized'`. Atenção: o hook atual sai sem gravar quando não há usuário logado (useNavigationAnalytics.ts:23 `if (!user?.id) return`) — para 404 anônimo, usar o caminho `frontend_telemetry` (src/services/telemetryService.ts), que aceita `user_id` nulo.

**Benefício.** Responde em uma consulta quais links internos estão quebrados e quais telas negam acesso a quem deveria ter — hoje isso só aparece quando um vendedor reclama.

**Referência.** NN/g — error recovery: páginas de erro precisam ser medidas, não só estilizadas.


### METR-4 · O painel de navegação já está pronto no banco e ninguém chama

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Existe uma função pronta no banco de produção (`fn_get_navigation_patterns`) que já agrega o que o dono precisaria ver: telas de origem mais comuns, botões mais clicados e saídas de página de produto. Ela é executável pelo app, respeita permissão de gestor/admin e tem zero chamadas no código. O trabalho de back-end foi feito e o dono nunca viu o resultado.

**Evidência.** Definição em supabase/baseline/20261205023000_baseline_schema.sql:27515-27590 (`fn_get_navigation_patterns(p_user_id uuid, p_days integer)`, plpgsql SECURITY DEFINER, checagem `AND NOT is_manager_or_admin()` em :27525, retorno jsonb com top_sources/top_buttons/product_navigation; grant em baseline:118179). Confirmado vivo em produção: `has_function_privilege('authenticated', 'public.fn_get_navigation_patterns(uuid,integer)', 'EXECUTE')` = true. Busca em src/ e supabase/functions/ retorna só src/integrations/supabase/types.ts:60595 (tipo gerado) — nenhum consumidor.

**Como implementar.** Criar um card de leitura em src/components/admin/telemetry/ (ao lado de QuoteBuilderHandoffCard.tsx, que já segue esse padrão) chamando `supabase.rpc('fn_get_navigation_patterns', { p_days: 30 })`, e montá-lo em src/pages/admin/AdminTelemetriaPage.tsx. Sem migration, sem DDL.

**Benefício.** Um painel de navegação funcionando no mesmo dia, sem mexer em banco — só ligando o que já existe.


### METR-5 · 137 mil eventos de telemetria gravados que nenhum painel consegue ler

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** A tabela principal de telemetria do front (`frontend_telemetry`) tem 137.117 eventos em produção e nenhuma regra de leitura. Com a proteção de linha ligada e nenhuma regra de SELECT, qualquer consulta feita pelo app devolve zero linhas — inclusive para administrador. Já existe um card no admin que tenta ler essa tabela e sempre mostra vazio. Se a navegação for instrumentada nessa tabela sem corrigir isso, o dado entra e nunca sai.

**Evidência.** Produção: `select policyname, cmd from pg_policies where tablename='frontend_telemetry'` → apenas `frontend_telemetry_insert_anon` (INSERT) e `frontend_telemetry_insert_authenticated` (INSERT); nenhuma de SELECT. RLS ligada em supabase/baseline/20261205023000_baseline_schema.sql:111501; `GRANT SELECT,INSERT,MAINTAIN ... TO authenticated` em baseline:124491 — é isso que torna a falha silenciosa (lista vazia, não erro). Consumidor afetado: src/components/admin/telemetry/QuoteBuilderHandoffCard.tsx:70 (`.from('frontend_telemetry')`), cuja mensagem em :130 culpa a permissão do admin. A política de leitura existiu e foi removida: supabase/migrations/20260715164347_b0eabb91-413b-40e9-83c6-9c1c5cce2ded.sql:15 derruba "Only authenticated can view telemetry" supondo, no comentário em :16, que duas políticas de admin permaneceriam — elas não estão no baseline.

**Como implementar.** Uma migration nova em supabase/migrations/ com política de SELECT restrita a gestor/admin, no formato já usado no projeto: `CREATE POLICY frontend_telemetry_select_admin ON public.frontend_telemetry FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));`. Aplicar só pelo workflow db-apply-migration.yml. Mexe em banco de produção: a PR fica aberta para o dono aprovar (regra Git 7).

**Benefício.** Destrava todos os painéis de telemetria de uma vez, incluindo o de orçamento que hoje mostra vazio, e torna viável usar essa tabela para as métricas de navegação.


### METR-6 · O caminho da tela é gravado com código interno cru — não dá para agrupar por tela

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O evento grava o endereço literal da página, com o código interno do produto. Assim, 500 visitas a 500 produtos aparecem como 500 telas distintas, em vez de uma tela "Página de produto". Qualquer ranking de "onde o usuário volta mais" fica diluído e inútil justamente nas telas que mais importam (produto e orçamento).

**Evidência.** Dados reais em produção: `select event_data->>'source_path', count(*) from public.navigation_analytics group by 1` devolve `/produto/1d6aca97-1b78-4b92-840e-1e2a518be9ce` (4), `/produto/1f5e8164-a5b3-4f54-af45-dd49d96f36ab` (2), `/orcamentos/c566e4ce-4319-4ba1-a14e-edcae1ab381b/editar` (2) e mais 4 UUIDs de produto distintos. Causa: src/hooks/useNavigationAnalytics.ts:32 grava `location.pathname` sem normalizar. A função do banco tenta contornar com `source_path LIKE '/produto/%'` (baseline:27565), que não cobre `/orcamentos/<uuid>`.

**Como implementar.** Normalizar no hook antes de gravar, mantendo o caminho cru num segundo campo. A regra de detecção de código já existe em src/components/common/BackButton.tsx:43-49 (regex de UUID e de número) e em src/components/common/PersistentBreadcrumbs.tsx (UUID_RE / NUMERIC_ID_RE): extrair para src/lib/navigation/ como `normalizeRoutePath()` e usar nos três lugares. Grava `route_template: '/produto/:id'` + `source_path` original.

**Benefício.** O ranking de telas problemáticas passa a fazer sentido: "página de produto" aparece como uma linha com o total real, em vez de centenas de linhas com 1 clique cada.


### METR-7 · Roteiro de validação sem ferramenta paga: funil por SQL + 6 tarefas de corredor

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Não existe hoje método definido para validar mudanças de navegação — nem por dado nem por observação. O risco é instrumentar, ver um número subir e concluir a coisa errada. Com as tabelas que já existem e 5 pessoas internas, dá para validar sem comprar nada.

**Evidência.** Infraestrutura verificada: navigation_analytics (69 linhas hoje; política `users_insert_own_nav_analytics` aceita qualquer `event_data` jsonb) e frontend_telemetry (137.117 linhas, com `session_id` próprio gerado em src/services/telemetryService.ts:79 e gravado em :156 — é o campo que permite montar funil por sessão). Leitura administrativa pendente: ver o achado da política de SELECT ausente em frontend_telemetry. Nenhum roteiro de teste com usuário para navegação existe no repo (grep por teste de corredor/hallway/usabilidade em docs/ e qa/ casa só 2 planos de Kit Maker).

**Como implementar.** Parte A — funil por evento próprio: depois de instrumentar, uma consulta agrupando por `session_id` sobre frontend_telemetry que marque, por sessão, se houve (a) entrada na tela, (b) clique em voltar, (c) beco sem saída, (d) conclusão da tarefa; medir 2 semanas ANTES de qualquer mudança de interface, para ter linha de base. Parte B — 6 tarefas de corredor, 5 pessoas internas, 20 min cada, sem ajuda, registrando concluiu sim/não, tempo e quantas vezes usou voltar: (1) do catálogo, abrir um produto e voltar à lista no mesmo ponto de rolagem; (2) criar orçamento do zero até a revisão e voltar uma etapa para corrigir a quantidade; (3) montar um kit no Kit Builder e sair sem perder o que foi montado; (4) abrir um orçamento existente para editar e voltar à lista; (5) entrar por link direto de produto (link colado no WhatsApp) e chegar ao catálogo; (6) tentar abrir uma tela de administração sem permissão e voltar a trabalhar. Decisão: tarefa em que 2 ou mais das 5 pessoas não concluem, ou usam voltar 3+ vezes, entra na fila de correção antes de qualquer mudança estética.

**Benefício.** Dá ao dono um método repetível e de custo zero para saber se a navegação melhorou de verdade, em vez de confiar em sensação ou num número isolado.

**Referência.** NN/g — 5 usuários por rodada captam a maioria dos problemas; linha de base antes da mudança (pre/post) para evitar conclusão falsa.


### METR-8 · As etapas do orçamento não existem fora da memória do navegador — funil por etapa é impossível

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** O criador de orçamento tem 5 etapas (cliente, condições, itens, personalização, revisão), mas a etapa atual vive só na memória da tela: não aparece no endereço da página nem gera evento. Não há como saber em qual etapa o vendedor abandona o orçamento. E `/orcamentos/novo` já é hoje a tela nº 1 de onde as pessoas clicam em voltar — justamente onde falta visibilidade.

**Evidência.** Etapas em src/components/quotes/QuoteBuilderStepper.tsx:9 (`type QuoteBuilderStep = 'client' | 'conditions' | 'items' | 'personalization' | 'review'`); o arquivo tem 139 linhas e grep por analytics|track devolve zero. Estado só em memória: src/hooks/quotes/useQuoteBuilderState.helpers.ts:142 `const [currentStep, setCurrentStep] = useState<QuoteBuilderStep>('client')`. No banco, `/orcamentos/novo` é a origem nº 1: 9 dos 69 eventos em 'Teletransporte' e 3 em 'Início'.

**Como implementar.** Menor mudança: em src/hooks/quotes/useQuoteBuilderState.helpers.ts, no `setCurrentStep` (linha 142), emitir um evento no padrão que o projeto já usa para orçamento — src/lib/telemetry/quoteHandoffTelemetry.ts:57 já grava em `frontend_telemetry` com `event_type: 'interaction'`. Gravar `name: 'quote_step_entered'` e `metadata: { step, from_step, items_count }`. Não precisa mexer na rota nem no estado. (Colocar a etapa no endereço resolveria também o voltar do navegador, mas é mudança maior.)

**Benefício.** Mostra em números onde o orçamento morre (ex.: 40% param em personalização), que é a decisão de produto de maior valor do app.

**Referência.** NN/g — análise de abandono por etapa em formulários longos.


### METR-9 · Conjunto mínimo de 6 indicadores de navegação, com o arquivo de cada um

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** Hoje não há nenhum indicador de navegação definido — existem eventos soltos de 2 botões e métricas de velocidade num sistema separado. Sem um conjunto fechado e pequeno, cada nova instrumentação vira dado que ninguém olha. Proposta: 6 indicadores, todos calculáveis com as duas tabelas que já existem, reusando hook e serviço atuais.

**Evidência.** Base de reuso verificada: src/hooks/useNavigationAnalytics.ts:27 (grava em navigation_analytics, event_data jsonb livre), src/services/telemetryService.ts:28 e :92 (amostragem por tipo de evento) e :121 (insert em lote em frontend_telemetry), src/lib/telemetry/navigationMetrics.ts:7-14 (métricas por rota já calculadas), supabase/baseline/20261205023000_baseline_schema.sql:27515 (função de agregação pronta). Ressalva: os indicadores que dependem de LER frontend_telemetry ficam bloqueados enquanto não existir política de SELECT nessa tabela (ver achado da RLS).

**Como implementar.** (1) Uso do voltar por tela = cliques em voltar / visitas da tela: instrumentar src/components/common/BackButton.tsx:58-63 e src/components/common/PersistentBreadcrumbs.tsx:63-66 (já existe), agrupado pelo caminho normalizado. (2) Taxa de beco sem saída: src/pages/NotFound.tsx:18-23 e src/components/access/UnauthorizedPage.tsx. (3) Abandono por etapa do orçamento: src/hooks/quotes/useQuoteBuilderState.helpers.ts:142. (4) Tempo até primeira interação por tela: já coletado como `tti_approx`; espelhar em frontend_telemetry no ponto de src/lib/telemetry/navigationMetrics.ts que chama captureMessage. (5) Clique raivoso por tela: novo ouvinte global ligado em src/main.tsx:19. (6) Tela de entrada por link direto: contar sessões cujo primeiro evento é tela interna profunda, reusando src/components/security/LastInternalRouteTracker.tsx:15-21. Painel único: cards em src/pages/admin/AdminTelemetriaPage.tsx seguindo src/components/admin/telemetry/QuoteBuilderHandoffCard.tsx. Pré-requisito: a política de SELECT em frontend_telemetry.

**Benefício.** Seis números numa página, no mesmo painel, cada um ligado a uma decisão concreta: consertar link, simplificar etapa, acelerar tela ou mudar botão.

**Referência.** Google HEART — o conjunto proposto cobre Task success e Engagement, os dois que importam numa ferramenta interna de vendas.


### METR-10 · Painel de navegação fica numa área só para desenvolvedor — o dono não entra

`P2` · impacto **alto** · esforço **medio**

**O que acontece hoje.** O único painel de telemetria do app está atrás de uma barreira que exige papel de desenvolvedor, não de administrador. Mesmo depois de instrumentar tudo, o dono do negócio não consegue abrir a tela que mostra os números — continua dependendo de um agente ou de uma consulta SQL para cada pergunta.

**Evidência.** src/routes/admin-routes.tsx:126-136 — comentário "DEV-ONLY — páginas técnicas com risco elevado" em :126, `<Route element={<DevRoute />}>` em :127 e `<Route path="/admin/telemetria" element={<AdminTelemetriaPage />} />` em :136. A barreira por papel: src/components/layout/DevRoute.tsx:54 lê `isDev` do useAuth e :172 faz `if (!isDev)` (bloqueio). Além disso, o painel atual lê outra tabela (desempenho de consultas), não os eventos de navegação: src/pages/admin/telemetry/useTelemetryData.ts:74 e :92 usam `.from('query_telemetry')`.

**Como implementar.** Não mover a página inteira (tem conteúdo técnico de risco). Criar rota nova e enxuta, ex. `/admin/navegacao`, dentro do bloco de administração comum (acima da linha 126 em src/routes/admin-routes.tsx), com apenas os 6 cartões do conjunto de indicadores e linguagem de negócio. Reaproveita layout e componentes de src/components/admin/telemetry/.

**Benefício.** O dono abre uma tela e lê os números sozinho, sem pedir consulta a ninguém.


### METR-11 · Quebra de navegação não derruba o check obrigatório que libera produção

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Existem testes de navegação escritos (teletransporte, 404, voltar do navegador). O teste unitário do teletransporte até roda na suíte ampla do CI, mas num job que não é obrigatório; ele fica fora da única suíte executada dentro do check que de fato libera produção. E nenhum dos 3 testes de ponta a ponta de navegação entra nas listas de smoke ou critical. Na prática: se o botão de voltar parar de funcionar, o portão que libera o deploy passa verde.

**Evidência.** O teste unitário RODA: src/components/common/PersistentBreadcrumbs.teleport.test.tsx (4 casos, incl. 'should call navigate(-1) and track analytics' em :55) entra pelo glob de vitest.config.ts:66 e não está no exclude; .github/workflows/ci.yml:107 executa `npm run test:quality` (package.json:104, suíte inteira), além de ci.yml:208 e :260. Mas o único required check em main é 'Gate Final - Deploy Ready' (.github/required-checks.json), que roda `test:ci-core` (deploy-gates.yml:544) — e package.json:105 é lista fixa de ~60 arquivos sem esse teste. E2E: deploy-gates.yml:687 roda `test:e2e:smoke` (package.json:179 → scripts/run-smoke-filtered.mjs:53 → --project=chromium-smoke; playwright.config.ts:188-189 testMatch /smoke\.spec\.ts/ + grep /@smoke/), e e2e/smoke.spec.ts cobre só autenticação (:20, :49, :65). ci.yml:292 roda `test:e2e:critical` = catalog + kit-builder + login + mockup-generate (package.json:227). e2e/navigation.spec.ts, e2e/teleport-comprehensive.spec.ts e e2e/flows/02-navigation.spec.ts existem e ficam fora de todas as listas.

**Como implementar.** Duas linhas, por ordem de custo: (1) acrescentar src/components/common/PersistentBreadcrumbs.teleport.test.tsx à lista de package.json:105 (`test:ci-core`), para que o teste que já existe passe a bloquear o deploy; (2) marcar com `@smoke` um único teste de navegação em e2e/smoke.spec.ts: entra em /produtos, entra em /favoritos, clica em `back-teleport-button`, confere que voltou para /produtos.

**Benefício.** O botão de voltar deixa de poder quebrar sem travar o deploy: o portão fica vermelho antes de a falha chegar ao vendedor.


### METR-12 · O teste de teletransporte do fluxo 02 procura um botão que não existe

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O catálogo de seletores dos testes aponta para um identificador de botão que não existe no app. O teste "teletransporte retorna à rota anterior exata" e o de tooltip estão olhando para o vazio — nunca validaram o botão real. É pior que não ter teste: dá impressão de cobertura que não existe.

**Evidência.** e2e/fixtures/selectors.ts:398 define `teleport: TID("app-teleport-btn")` e :399 `teleportTooltip: TID("app-teleport-tooltip")`. O botão real usa `data-testid="back-teleport-button"` (src/components/common/PersistentBreadcrumbs.tsx:148). Busca por `app-teleport-btn` e `app-teleport-tooltip` em src/ retorna ZERO. Consumidores do seletor errado: e2e/flows/02-navigation.spec.ts:55 e :68 (locator teleport) e :71 (locator teleportTooltip).

**Como implementar.** Corrigir e2e/fixtures/selectors.ts:398 para `TID("back-teleport-button")`. O tooltip (:399) precisa de decisão: ou adicionar `data-testid="app-teleport-tooltip"` ao TooltipContent em src/components/common/PersistentBreadcrumbs.tsx, ou o teste passa a usar texto/aria-label. Diff de 1 a 2 linhas.

**Benefício.** O teste de navegação volta a testar o botão de verdade, em vez de falhar por um nome errado.


### METR-13 · O teste "exaustivo" do teletransporte valida o formato errado do evento

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O arquivo que promete "dezenas de testes" de matriz do teletransporte intercepta o envio do evento e confere campos no lugar errado do pacote: eles ficam um nível abaixo, dentro de um sub-objeto. Os 12 testes da matriz conferem valores sempre indefinidos — não podem passar, e por isso esse arquivo está fora do CI.

**Evidência.** e2e/teleport-comprehensive.spec.ts:56-58 verifica `body.button_name`, `body.source_path` e `body.destination_path` na raiz do POST. Mas src/hooks/useNavigationAnalytics.ts:27-35 envia `{ user_id, event_type: 'navigation_click', event_data: { button_name, source_path, destination_path } }` — os três campos estão dentro de `event_data`. A matriz é de 12 testes (gerada em :20-31, 4 rotas com `if (start.path === end.path) continue`), e o cabeçalho em :8 promete "dezenas de testes". A matriz usa o testid certo ('back-teleport-button', :38): o erro é só no formato do pacote.

**Como implementar.** Em e2e/teleport-comprehensive.spec.ts:56-58, trocar `body.X` por `body.event_data.X` (3 linhas). Depois de corrigir, mover 1 caso dessa matriz (não os 12) para o teste de smoke do achado sobre o CI — a matriz completa é lenta demais para portão de deploy.

**Benefício.** Transforma um arquivo de teste decorativo em verificação real do evento de navegação, de graça.


### METR-14 · As métricas de velocidade de navegação vão só para o Sentry, com 10% de amostra, fora do alcance do dono

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Existe uma instrumentação boa de velocidade por rota (tempo até a tela ficar interativa, troca de rota, estabilidade visual), mas ela vai apenas para o Sentry, com 10% de amostragem, e não entra em nenhuma tabela do Supabase. O dono não consegue cruzar "tela lenta" com "tela onde o usuário volta/desiste": os dois números moram em sistemas diferentes e um exige login numa ferramenta externa.

**Evidência.** src/lib/telemetry/navigationMetrics.ts:16 ("Envio: Sentry.captureMessage('nav.metric', ...)") e :17 ("Sample rate: 10% (configurável via VITE_NAV_METRICS_SAMPLE_RATE)"); métricas coletadas em :7-14 (ttfb, dom_interactive, dom_complete, cls, lcp, inp_approx, tti_approx, route_change). O único import de saída é `captureMessage` de '@/lib/sentry' (:29) e grep por supabase|telemetryService|frontend_telemetry no arquivo retorna ZERO. Ligado em src/main.tsx:19 (initNavigationMetrics()) e alimentado por src/components/common/RouteScrollReset.tsx:37 (notifyRouteChange(pathname)).

**Como implementar.** Não trocar o Sentry. Acrescentar um segundo destino em navigationMetrics.ts, no ponto onde chama `captureMessage` (:16): enviar o mesmo evento para `telemetryService.log({ event_type: 'performance', name: 'nav.' + metric, durationMs: value, metadata: { route_template, device } })` — src/services/telemetryService.ts já faz lote (:121) e amostragem (:28, :92) e nunca quebra a UI. Fica tudo em `frontend_telemetry`, consultável por SQL junto com os eventos de navegação.

**Benefício.** Permite a pergunta que muda decisão: "as telas de onde o usuário mais volta são as mais lentas?" — hoje é impossível responder.

**Referência.** Core Web Vitals (LCP/INP/CLS) como base de métrica por rota.


### METR-15 · Dois caminhos de analytics incompatíveis — navegação usa o que os testes não conseguem ler

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** O projeto tem um padrão de analytics estabelecido em 4 módulos (registro estruturado + evento de janela + um buffer que o Playwright lê). A navegação é a única que não segue: grava direto no banco. Resultado: teste de ponta a ponta de navegação tem que interceptar requisição HTTP (frágil, e é onde o outro teste erra), enquanto os demais fluxos simplesmente leem o buffer. E nenhum evento de navegação aparece no registro estruturado quando alguém investiga um incidente.

**Evidência.** Padrão oficial em src/lib/analytics/cartAnalytics.ts:10-16 ("Emissão em três camadas: structuredLogger, window.dispatchEvent('lovable:analytics'), window.__e2eAnalytics__"), repetido em src/lib/analytics/mfaNavigationAnalytics.ts:9-12 e src/lib/analytics/zeroResultAnalytics.ts:7-10. Leitor de testes pronto: e2e/helpers/analytics.ts:6 (`readAnalyticsEvents`) e :12 (`waitForEventSequence`). A navegação não usa nada disso: src/hooks/useNavigationAnalytics.ts:27 é insert direto via untypedFrom('navigation_analytics'). src/lib/analytics/ tem exatamente 4 módulos (cartAnalytics, intelligenceAnalytics, mfaNavigationAnalytics, zeroResultAnalytics), e mfaNavigationAnalytics.ts:2-3 trata justamente do Voltar do MFA e do loop-break dos guards — a casa já sabe fazer isso para navegação.

**Como implementar.** Criar src/lib/analytics/navigationAnalytics.ts copiando a estrutura de mfaNavigationAnalytics.ts (caso mais próximo) e fazer src/hooks/useNavigationAnalytics.ts delegar a esse módulo em vez de montar o payload sozinho, mantendo o insert no banco como uma das camadas. Nada é removido.

**Benefício.** Testes de navegação ficam simples e estáveis (leem um buffer em vez de espiar rede), e os eventos passam a aparecer no registro usado para investigar problemas em produção.


### METR-16 · Não existe detecção de clique raivoso nem de clique morto

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** O app não tem detector de clique repetido no mesmo lugar sem resposta (clique raivoso) nem de clique em algo não clicável (clique morto). Esses dois sinais são o jeito mais barato de descobrir onde a interface confunde o usuário, sem entrevista nem ferramenta paga. Com 139 rotas, achar o ponto de atrito só por relato é inviável.

**Evidência.** `grep -rnE "rage[_-]?click|rageClick|dead[_-]?click|deadClick"` em src/ retorna ZERO linhas. Inventário conferido: src/lib/analytics/ tem 4 módulos (cartAnalytics, intelligenceAnalytics, mfaNavigationAnalytics, zeroResultAnalytics) e src/lib/telemetry/ tem 15 arquivos .ts — nenhum deles trata de clique sem resposta.

**Como implementar.** Um arquivo novo pequeno em src/lib/telemetry/ com ouvinte global de clique: 3 cliques na mesma área (~30px) em menos de 1 segundo emitem 1 evento. Ligar em src/main.tsx ao lado de `initNavigationMetrics()` (:19) e enviar pelo `telemetryService` existente, que faz lote e amostragem. No máximo 1 evento por tela por sessão, para não inflar a tabela.

**Benefício.** Aponta sozinho, por número, as telas onde o usuário clica sem conseguir nada — hoje isso só chega por reclamação.

**Referência.** NN/g / prática corrente de rage-click e dead-click como sinais de atrito.


### METR-17 · A limpeza de telemetria nunca rodou e os dados de navegação não têm agregação

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Dois problemas de durabilidade do dado. Primeiro: existe uma função que apaga telemetria com mais de 15 dias, mas ela foi escrita como função de gatilho e nenhum gatilho está ligado a ela — nunca executou; há registros de maio de 2026 na tabela e ela cresce sem controle (137.117 linhas). Segundo: a tabela de navegação só pode ser lida pelo próprio usuário que gerou o evento e não existe nenhuma agregação diária — então comparar "mês passado contra este mês" depende de os dados brutos sobreviverem, o que a limpeza de 15 dias impediria se fosse ligada.

**Evidência.** supabase/baseline/20261205023000_baseline_schema.sql:8003 declara `cleanup_old_telemetry() RETURNS trigger`, com o DELETE em :8008 (`created_at < now() - interval '15 days'`) e o comentário "Trigger function" em :8017. No banco, a consulta em pg_trigger ligada a pg_proc pelo nome cleanup_old_telemetry devolve 0 triggers — nunca foi ligada a gatilho nem a cron. Efeito confirmado: `min(created_at)` em frontend_telemetry = 2026-05-21 20:35, 137.117 linhas. Leitura restrita da navegação: `users_read_own_nav_analytics` é a única política SELECT em navigation_analytics, com `auth.uid() = user_id` (baseline:114648). E não há nenhuma view, materialized view ou tabela de agregação de navegação (0 views, 0 matviews; a única tabela é a própria navigation_analytics).

**Como implementar.** Duas coisas, nessa ordem: (1) decidir e documentar a retenção antes de aumentar o volume de eventos — com a instrumentação ampliada dos achados acima a tabela cresce rápido; (2) se for manter 15 dias, ligar um agendamento e criar uma tabela de resumo diário (uma linha por dia + tela + ação) para a fn_get_navigation_patterns, que hoje lê sempre dados brutos. É DDL em produção: nasce como migration em supabase/migrations/ e a PR fica aberta para o dono (regra Git 7).

**Benefício.** Evita o cenário em que o dono instrumenta tudo, espera um mês e descobre que o dado foi apagado ou que a tabela virou problema de custo.


---

## 12. Continuidade de contexto, várias abas e sessão

> **Estado atual.** O app tem peças isoladas de continuidade (backup de kit em useKitAutoSave.ts:393, rascunho de orçamento em useAutoSaveQuote.ts:100, sync de comparação em useComparisonSync.ts:160), mas nenhuma foi pensada para DUAS ABAS: não existe nenhum BroadcastChannel no projeto (grep vazio) e as chaves de rascunho são slots únicos globais, então a segunda aba sobrescreve a primeira em silêncio. O pior caso verificado é o rascunho de orçamento: a chave é `quote_builder_autosave` sem usuário nem aba (useAutoSaveQuote.ts:100), o Simulador de Frete grava na MESMA chave (FreightSimulatorPage.tsx:34) e o logout não a limpa (AuthContext.tsx:464) — numa estação compartilhada o próximo vendedor recebe o rascunho do anterior. Carrinhos de vendedor não têm tempo real nem recarga ao voltar para a aba (query-config.ts:327 `refetchOnWindowFocus: false` global), então duas abas mostram listas diferentes do mesmo carrinho. De 12 achados, 11 ficaram de pé: o único descartado foi o de 'editar orçamento sem rede de segurança', porque QuoteAutoSave + QuoteDraftRecovery já cobrem o modo edição.

### CONT-1 · Rascunho de orçamento tem uma única gaveta para todo mundo: aba B apaga o trabalho da aba A (e do vendedor anterior)

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** O rascunho automático do orçamento novo é gravado sempre na mesma chave de navegador, sem separar por vendedor nem por aba. Com duas abas em 'Novo Orçamento', as duas gravam no mesmo lugar: a última digitação vence, e quem recarregar a primeira aba recebe o cliente e os itens da segunda, sem aviso. O Simulador de Frete grava na mesma chave, então 'Levar para orçamento' numa aba também atropela o rascunho da outra. E como o logout não apaga esse rascunho, num computador compartilhado o próximo vendedor recebe restaurado o cliente, os produtos e os preços negociados do anterior.

**Evidência.** src/hooks/quotes/useAutoSaveQuote.ts:100 `key = 'quote_builder_autosave'` (default fixo, sem user.id); restauração em :119 `localStorage.getItem(key)`; gravação em :187 e :193. O chamador não passa chave própria: src/hooks/quotes/useQuoteBuilderState.ts:272-274; o `validate` em :296 só checa a forma do rascunho, não o dono. O Simulador de Frete usa a mesma chave: src/pages/freight/FreightSimulatorPage.tsx:34 `const QUOTE_BUILDER_AUTOSAVE_KEY = 'quote_builder_autosave'`. O logout limpa só `catalog:sortBy`: src/contexts/AuthContext.tsx:464. O padrão correto já existe no projeto: src/contexts/SellerCartContext.tsx:202/:228 usam `seller:active-cart-id:${user.id}` com o comentário em :197-199 explicando que é para um vendedor não herdar o carrinho de outro numa estação compartilhada.

**Como implementar.** Em src/hooks/quotes/useQuoteBuilderState.ts:272, passar `key: user?.id ? `quote_builder_autosave:${user.id}` : 'quote_builder_autosave'` ao useAutoSaveQuote (o hook já aceita `key`, linha 100 — nenhuma mudança no hook). Alinhar a mesma chave em src/pages/freight/FreightSimulatorPage.tsx:34. Para duas abas do mesmo vendedor, gravar junto ao payload um id de aba (crypto.randomUUID em sessionStorage) e, na restauração (useAutoSaveQuote.ts:119-135), se o id for de outra aba, não aplicar em silêncio: usar o toast de recuperação que já existe (draftRestoredAt em useQuoteBuilderState.ts:134) com botão 'Restaurar'. Três arquivos, diff pequeno.

**Benefício.** Acaba o risco de enviar um orçamento com o cliente ou os preços errados por mistura de abas. E o rascunho de um vendedor deixa de aparecer na tela do outro no mesmo computador.

**Referência.** NN/g — "Recognition rather than recall" e preservação do trabalho do usuário; OWASP ASVS 8.3 (dado sensível não deve persistir no cliente após o logout)


### CONT-2 · Favoritos e produtos vistos não conversam entre abas: a aba antiga apaga o que a nova salvou

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Favoritar um produto em uma aba não aparece na outra, e pior: ao favoritar algo na aba antiga o app regrava a lista inteira em cima, apagando os favoritos adicionados na outra aba. O mesmo vale para 'vistos recentemente' e para a cor/variante escolhida em cada produto. O vendedor monta 12 favoritos ao longo da manhã em duas abas e termina com 5, sem nenhuma mensagem.

**Evidência.** Nenhum BroadcastChannel no projeto (grep -rn 'BroadcastChannel' src/ vazio). src/stores/useFavoritesStore.ts:4 chave 'product-favorites'; :62-68 `saveToStorage` grava o array completo; addFavorite :78-84, removeFavorite :86-93 e toggleFavorite :95-105 partem sempre do estado em memória da própria aba; nenhum `addEventListener('storage')` no arquivo. Mesmo padrão em src/stores/useRecentlyViewedStore.ts:4 e :42-48, e em src/stores/useProductSelectionStore.ts:21 + :81 (zustand persist, que também não sincroniza entre abas). O listener já é usado em outros pontos do projeto — src/pages/magazine/useMagazineProductFavorites.ts:44 e src/hooks/common/useSearchHistory.ts:49 — só não nesses três stores.

**Como implementar.** A receita pronta está em src/hooks/comparison/useComparisonSync.ts:137-162 (ouve o evento `storage`, compara e aplica via setState, sem eco). Copiar esse bloco para um hook enxuto (ex.: src/hooks/products/useFavoritesSync.ts) trocando a chave por 'product-favorites' e o setState pelo de useFavoritesStore, e montá-lo uma vez em src/App.tsx:112, ao lado de LastInternalRouteTracker. Repetir para 'recently-viewed-products' se quiser.

**Benefício.** A lista de favoritos para de encolher sozinha e o vendedor pode trabalhar com catálogo e produto em abas separadas sem perder a seleção.

**Referência.** NN/g — Consistency and standards; padrão de cross-tab sync via StorageEvent (MDN)


### CONT-3 · Carrinho aberto em duas abas mostra listas diferentes do MESMO carrinho e nunca se atualiza

`P1` · impacto **alto** · esforço **baixo**

**O que acontece hoje.** Os carrinhos de vendedor não recebem atualização em tempo real do banco e o app foi configurado para nunca recarregar dados quando o vendedor volta para uma aba. Na aba A ele adiciona 6 produtos no carrinho da Acme; a aba B, aberta antes, continua mostrando 2 produtos para sempre. Se gerar o orçamento a partir da aba B, manda a lista errada para o cliente. Orçamentos e kits têm tempo real; carrinhos, não.

**Evidência.** src/lib/query-config.ts:327 `refetchOnWindowFocus: false` dentro de `queries` (aberto em :315) do defaultQueryOptions, usado em :337 `defaultOptions: defaultQueryOptions`; o observer em :343-356 só sobrescreve staleTime/gcTime por prefixo de chave, nunca refetchOnWindowFocus — o false vale para todas as consultas. src/hooks/products/useSellerCarts.ts:75-94 é um useQuery com `staleTime: 30 * 1000` (:93) e zero inscrição realtime (grep de postgres_changes no arquivo vazio), ao contrário de src/hooks/quotes/useQuotes.ts:76 e src/hooks/kit-builder/useCustomKitsRealtime.ts:26.

**Como implementar.** Menor mudança: em src/hooks/products/useSellerCarts.ts:75-94, adicionar `refetchOnWindowFocus: true` nas opções dessa consulta (sobrepõe o default global sem mexer nas outras consultas). Se o dono quiser atualização instantânea sem trocar de aba, o passo seguinte é copiar o canal realtime de src/hooks/kit-builder/useCustomKitsRealtime.ts:26 para as tabelas de carrinho — mas só o refetch ao focar já fecha o cenário de erro.

**Benefício.** Ao voltar para a aba, o carrinho está certo. Acaba o risco de enviar orçamento com itens faltando.

**Referência.** TanStack Query — refetchOnWindowFocus como padrão recomendado para dados compartilhados


### CONT-4 · Carrinho ativo pula de cliente quando há duas abas

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O app guarda qual é o carrinho ativo do vendedor, mas lê esse valor só uma vez ao entrar e grava a cada troca, sem ouvir as outras abas. Com a aba A no carrinho da Acme e a aba B no da Beta, recarregar a aba A abre o carrinho da Beta. Nada é perdido (os dados estão no servidor), mas o vendedor adiciona produto no carrinho do cliente errado.

**Evidência.** src/contexts/SellerCartContext.tsx:197-207 — o useEffect de hidratação tem deps `[user?.id]` e faz `getItem` em :202, ou seja, lê uma única vez por usuário; :224-232 grava a cada mudança de activeCartId (setItem em :228); :208-217 (resolvedActiveCartId) usa o valor persistido sempre que o carrinho existe na lista. `grep -n addEventListener src/contexts/SellerCartContext.tsx` não retorna nada: não há listener de 'storage'.

**Como implementar.** Em src/contexts/SellerCartContext.tsx, logo após o efeito de hidratação da linha 197, adicionar um listener de `storage` que, quando `e.key === `seller:active-cart-id:${user.id}``, chame `setActiveCartId(e.newValue)`. Cerca de 10 linhas, no mesmo formato do listener já existente em src/hooks/comparison/useComparisonSync.ts:160.

**Benefício.** As duas abas passam a concordar sobre qual cliente está sendo atendido, evitando produto lançado no carrinho errado.

**Referência.** NN/g — Consistency and standards; padrão de cross-tab sync via StorageEvent (MDN)


### CONT-5 · Sair em uma aba derruba as outras sem nenhuma explicação na tela

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** Quando o vendedor clica em Sair numa aba, as outras detectam a perda de sessão e trocam a tela inteira pela de login, sem mensagem. Para quem estava com um orçamento meio montado, parece que o sistema quebrou ou o expulsou do nada. O endereço de volta é preservado, então o que falta de fato é a explicação, não o retorno.

**Evidência.** src/contexts/AuthContext.tsx:215-219 — o ramo sem sessão do onAuthStateChange (handler em :185) executa só `clearProfileRoles()` e `clearMFA()`, sem toast nem motivo (o único toast é o de boas-vindas em SIGNED_IN, :191-193). src/components/layout/ProtectedRoute.tsx:48 redireciona na hora com `<Navigate to="/auth" state={{ from: location }} replace />`, e :43 chama `savePostLoginRedirect(...)`. A mensagem adequada já existe para o caso análogo de expiração: src/lib/auth/session-recovery.ts:107 `toast.error('Sua sessão expirou. Faça login novamente.', { duration: 6000 })`.

**Como implementar.** No ramo else de src/contexts/AuthContext.tsx:215, quando `event === 'SIGNED_OUT'` e já existia usuário antes, disparar um toast reutilizando o texto de src/lib/auth/session-recovery.ts:107 (ex.: 'Sessão encerrada em outra aba. Faça login novamente.'). O destino de retorno já é preservado por savePostLoginRedirect (ProtectedRoute.tsx:43).

**Benefício.** O vendedor entende por que foi para a tela de login em vez de achar que o sistema falhou, e volta direto para onde estava.

**Referência.** NN/g — Visibility of system status; WCAG 2.2 3.3.1 (identificação de erro)


### CONT-6 · A sincronização entre abas que existe só funciona dentro da tela de Comparar

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O app tem um mecanismo correto de sincronizar a lista de comparação entre abas, mas ele só é ligado quando o vendedor está exatamente na tela /comparar. Em qualquer outra tela (catálogo, ficha do produto, carrinhos) a barra de comparação continua mostrando um número desatualizado e, ao marcar um produto, sobrescreve o que a outra aba marcou.

**Evidência.** src/hooks/comparison/useComparisonSync.ts:137-162 implementa o listener (`window.addEventListener('storage', onStorage)` em :160). O único ponto de montagem é src/pages/products/ComparePage.tsx:58 `useComparisonSync();` — o grep do nome em src/ só retorna o próprio hook, o re-export em src/hooks/comparison/index.ts:5 e o uso em ComparePage.tsx:46/:58. A barra existe fora do Comparar: src/components/layout/GlobalOverlay.tsx:47 `<FloatingCompareBar />`, src/pages/Index.tsx:181 e src/pages/products/ProductDetail.tsx:470.

**Como implementar.** Mover a chamada de src/pages/products/ComparePage.tsx:58 para um componente invisível montado uma vez em src/App.tsx:112, junto de LastInternalRouteTracker (ou dentro de src/components/layout/MainLayout.tsx). Uma linha a menos na página, uma a mais no App — nada do hook muda.

**Benefício.** O contador de comparação passa a estar certo em todas as telas e em todas as abas, usando código que já existe e já funciona.

**Referência.** NN/g — Consistency and standards; padrão de cross-tab sync via StorageEvent (MDN)


### CONT-7 · Com várias abas abertas, as telas mais importantes ficam com o mesmo nome

`P2` · impacto **medio** · esforço **baixo**

**O que acontece hoje.** O título da aba está bem resolvido na maioria das telas, mas justamente onde o vendedor abre várias abas ao mesmo tempo o título é fixo: três carrinhos de três clientes aparecem todos como 'Carrinhos', dois kits em edição aparecem os dois como 'Kit Maker', e dois orçamentos em edição ficam ambos como 'Editar Orçamento'. Na barra de abas do navegador é impossível saber qual é qual.

**Evidência.** src/pages/products/SellerCartsPage.tsx:325-330 `title="Carrinhos"` fixo, sendo que a rota da tela é /carrinhos/:cartId (src/routes/product-routes.tsx:39) — e :328 ainda declara `path="/carrinhos"`, que não é a rota real. src/pages/kit-builder/KitBuilderPage.tsx:241-246 `title="Kit Maker"` fixo. src/pages/quotes/QuoteBuilderPage.tsx:166-172 `title={s.quoteId ? 'Editar Orçamento' : 'Novo Orçamento'}`, sem o número. O padrão certo já existe: src/pages/quotes/QuoteViewPage.tsx:171 (`Orçamento ${quote.quote_number}`), src/pages/magazine/MagazineEditorPage.tsx:332 (`${magazine.title} — Magazine`) e src/pages/clients/ClientDetailPage.tsx:44.

**Como implementar.** Três edições de uma linha, no formato que o projeto já usa: src/pages/products/SellerCartsPage.tsx:326 → `title={activeCart ? `Carrinho ${activeCart.company_name}` : 'Carrinhos'}`; src/pages/kit-builder/KitBuilderPage.tsx:242 → usar `kitState.name`; src/pages/quotes/QuoteBuilderPage.tsx:167 → incluir o número do orçamento quando houver (o estado já tem `s.quoteId`). Corrigir de passagem o `path` de SellerCartsPage.tsx:328.

**Benefício.** Com várias abas abertas o vendedor acha a certa de primeira, em vez de clicar em três para descobrir qual é o cliente.

**Referência.** NN/g — "Page titles are the most important element for findability"; WCAG 2.2 2.4.2 Page Titled


### CONT-8 · Backup de kit não salvo: um slot único por vendedor, descarte após 5 minutos e 10 segundos para decidir em parte dos casos

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Quando o vendedor fecha a aba com edições pendentes no Kit Maker, o app guarda um backup — mas num único espaço por vendedor, sem o id do kit. Com duas abas montando dois kits diferentes, só o backup da última aba fechada sobrevive; o outro kit é perdido sem ninguém dizer nada. Ao reabrir, se for o mesmo kit o app restaura sozinho, mas qualquer backup com mais de 5 minutos é simplesmente descartado sem oferecer nada. E quando o backup é de OUTRO kit, ou quando o servidor tem versão mais nova, a única chance de recuperar é clicar num aviso que desaparece em 10 segundos.

**Evidência.** src/hooks/kit-builder/useKitAutoSave.ts:29 (prefixo) e :393 `const key = `${LS_BACKUP_KEY_PREFIX}-${user.id}`` (sem kitId); consumeUnloadBackup lê e apaga: :440 `getItem(key)` + :442 `removeItem(key)`. src/pages/kit-builder/KitBuilderPage.tsx:85-86 `if (ageMs > 300_000) return;` (descarta backup com mais de 5 min); :118-131 restaura automaticamente quando é o mesmo kit (toast.info 'Alterações restauradas', 5_000); :139-156 e :102-116 — toast com `duration: 10_000` e `persistUnloadBackup(backup)` só dentro do onClick, para os casos 'backup de outro kit' e 'servidor tem versão mais nova'.

**Como implementar.** Três mudanças pequenas: (1) em src/hooks/kit-builder/useKitAutoSave.ts:393/:440/:466, incluir o kit na chave (`${LS_BACKUP_KEY_PREFIX}-${user.id}-${autoSavedKitIdRef.current ?? 'novo'}`) e, no consumo, varrer as chaves com esse prefixo em vez de ler uma só; (2) em src/pages/kit-builder/KitBuilderPage.tsx:139-156 e :102-116, usar o callback de fechamento do toast (onAutoClose/onDismiss do sonner) para chamar `actions.persistUnloadBackup(backup)`, devolvendo o backup ao armazenamento quando o aviso expira; (3) elevar ou remover o corte de 5 minutos em KitBuilderPage.tsx:85-86, ou pelo menos avisar antes de descartar.

**Benefício.** Nenhum kit meio montado se perde por ter duas abas abertas, por o vendedor ter demorado mais de 5 minutos para voltar ou por não ter clicado num aviso de 10 segundos.

**Referência.** NN/g — Error Prevention e "User control and freedom"; WCAG 2.2 2.2.1 (prazos ajustáveis para ações do usuário)


### CONT-9 · A porta de entrada do app não oferece retomar o orçamento ou o kit que estava em edição

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Ao entrar, o vendedor cai na tela inicial sem nenhuma oferta de voltar ao trabalho em andamento, mesmo tendo deixado um kit meio montado e um orçamento meio preenchido. Os dados existem no navegador e são lidos quando ele entra manualmente no Kit Maker ou em /orcamentos/novo — mas a home não mostra nada, e o backup de kit ainda é descartado se tiver mais de 5 minutos. Existe um rastreador de 'última rota', só que serve exclusivamente ao botão Voltar do desafio de dois fatores, vale apenas enquanto a aba está aberta e nunca aparece na tela.

**Evidência.** src/lib/security/lastInternalRoute.ts:14 `KEY_PREFIX = 'mfa-last-internal-route:'` em sessionStorage (safeSession em :22-28); consumidores só em src/components/security/MfaChallengeDialog.tsx:118, src/components/layout/AdminRoute.tsx:109 e src/components/layout/DevRoute.tsx:152; src/components/security/LastInternalRouteTracker.tsx:23 `return null` (sem UI). src/pages/Index.tsx não tem nenhuma oferta de retomada (grep por 'Continuar|rascunho|retomar' vazio). O consumo existe só dentro das telas de trabalho: src/hooks/quotes/useQuoteBuilderState.ts:274/:300 e src/pages/kit-builder/KitBuilderPage.tsx:118-131, com corte de 5 min em :85-86. 'Vistos recentemente' (src/components/products/RecentlyViewedBar.tsx:29) cobre produtos, não trabalho em andamento.

**Como implementar.** Um cartão 'Continue de onde parou' em src/pages/Index.tsx, lendo o que já está salvo: o rascunho de orçamento (chave do useAutoSaveQuote, depois da correção por usuário) e o backup de kit (`${LS_BACKUP_KEY_PREFIX}-${user.id}`, exposto por `consumeUnloadBackup` em src/hooks/kit-builder/useKitAutoSave.ts:456 — usar uma leitura que não apague). Dois links: 'Retomar orçamento' → /orcamentos/novo e 'Retomar kit' → /montar-kit?kit=<id>. Nenhuma estrutura nova de dados.

**Benefício.** O vendedor volta ao trabalho em um clique, em vez de lembrar onde parou e navegar de novo pelo menu.

**Referência.** NN/g — Recognition rather than recall; padrão 'Continue where you left off' (Google Docs, Figma)


### CONT-10 · Filtro de catálogo não vira link: não dá para salvar nem mandar para um colega

`P3` · impacto **medio** · esforço **medio**

**O que acontece hoje.** Quando o vendedor filtra o catálogo por categoria, faixa de preço ou fornecedor, o endereço no navegador não muda. Ele não consegue salvar aquela visão nos favoritos do navegador nem mandar para um colega, e um F5 ou um 'abrir em nova aba' devolve o catálogo inteiro sem filtro. Só a busca por texto e a ordenação estão no endereço; os filtros, não.

**Evidência.** src/hooks/products/useCatalogState.ts:113 `const [filters, setFilters] = useState<FilterState>(defaultFilters);` (categoria, faixa de preço e fornecedor só em memória); a URL é lida para busca em :100 `searchParams.get('search')` e para ordenação em :137/:149/:420, com a gravação da ordenação no effect que fecha em :454. O hook já usa `useSearchParams` (:66), e o catálogo consome esse hook em src/pages/Index.tsx:18. Nenhum useListUrlState no catálogo (grep -rln useListUrlState lista StockDashboard, useQuotesListPage, CartsListPage e ComparePage).

**Como implementar.** Em src/hooks/products/useCatalogState.ts, inicializar `filters` a partir de searchParams e, dentro do `setFilters`, espelhar os filtros ativos no endereço com `setSearchParams(..., { replace: true })` — só os campos preenchidos, para não poluir a URL. Começar por categoria e faixa de preço em vez de serializar o FilterState inteiro, mantendo o diff pequeno e reusando o padrão de ordenação que já existe em :420-454.

**Benefício.** O vendedor passa a mandar 'veja essa seleção' por link, e recarregar a página não apaga mais o filtro.

**Referência.** NN/g — Shareable/bookmarkable state; padrão de usabilidade de URL como estado


### CONT-11 · Dois estados de trabalho sem endereço: o passo do assistente do Kit Maker e a lista do Comparar

`P4` · impacto **baixo** · esforço **medio**

**O que acontece hoje.** O kit em si tem endereço e é re-hidratado no F5, mas o PASSO do assistente (ocasião, caixa, itens, personalização) fica só na memória da aba: não existe link para 'abra este kit no passo de personalização'. E a lista do Comparar mora no navegador local, então mandar /comparar para um colega abre a comparação DELE, não a sua.

**Evidência.** O passo é useState puro: src/hooks/kit-builder/useKitBuilder.ts:68 (currentStep). O resto do Kit Maker já está na URL: src/hooks/kit-builder/useKitBuilderPageState.ts:40 `useSearchParams`, :42-46 leem `kit`, `product`, `origin`, `flow`, :48 inicializa currentKitId com `kitIdParam` e :57 `isHydrating = Boolean(kitIdParam)`; o próprio código navega para `/montar-kit?kit=${backup.kitId}` em src/pages/kit-builder/KitBuilderPage.tsx:147. A lista do Comparar vem do navegador local: src/stores/useComparisonStore.ts:3 chave 'product-comparison' e :52-60 leitura do localStorage — embora os toggles da tela já vão para a URL via useListUrlState (src/pages/products/ComparePage.tsx:55-62).

**Como implementar.** (1) Kit Maker — espelhar o passo no endereço (`?kit=<id>&passo=<step>`), lendo no início de src/hooks/kit-builder/useKitBuilderPageState.ts (que já recebe `kitIdParam`) e escrevendo com replace na troca de passo em src/hooks/kit-builder/wizard-navigation.ts, com currentStep vindo de src/hooks/kit-builder/useKitBuilder.ts:68. (2) Comparar — aceitar `?ids=a,b,c` em src/pages/products/ComparePage.tsx e usá-lo para popular o store quando presente, mantendo a leitura do localStorage (useComparisonStore.ts:52-60) como padrão quando não vier nada no endereço.

**Benefício.** O vendedor recarrega a página sem voltar ao início do assistente de kit e consegue mandar uma comparação de produtos por link para o cliente.

**Referência.** NN/g — "Make every state addressable"; Material Design — deep linking


---

## Apêndice — achados derrubados na verificação

Levantados pela primeira passagem e refutados ao conferir o código. Ficam registrados para ninguém reabrir e gastar tempo com problema que não existe.

**O pré-carregamento cobre só 4 pontos de partida e não existe ao passar o mouse no menu** _(feedback)_

O código já resolve a parte principal. Existe um segundo mecanismo, que o achado não viu: src/lib/routePrefetch.ts tem um mapa de 36 rotas (`routeImportMap`, linhas 8-40, incluindo /orcamentos, /orcamentos/novo, /orcamentos/kanban, /orcamentos/dashboard, /clientes, /mockup-generator, /montar-kit, /meus-kits, /magic-up, /tendencias, /inteligencia-comercial, /estoque e cinco rotas /admin/*) e expõe `getPrefetchHandlers` (linha 71). Ele está aplicado em TODO item da navegação principal: src/components/layout/sidebar/SidebarNavGroup.tsx:176 (`const prefetch = getPrefetchHandlers(item.href)`) com `onMouseEnter={prefetch.onMouseEnter}` e `onTouchStart={prefetch.onTouchStart}` nas linhas 190-191 do `NavLink`, e também na navegação mobile em src/components/mobile/SmartMobileNav.tsx:198. O Header ainda tem prefetch por hover direto em src/components/layout/Header.tsx:290-292 (/favoritos) e :318-320 (/comparar). Além disso, o bloco de ociosidade do RoutePrefetcher cobre /orcamentos (src/routes/RoutePrefetcher.tsx:101-105: QuoteBuilderPage e ClientsPage) e empurra QuoteBuilderPage em qualquer rota fora de /orcamentos (:111-113). Ou seja: a frase "quem está em orçamentos, admin, mockup, kit builder ou BI e clica em qualquer item do menu começa o download do zero" é falsa — basta passar o mouse no item do menu.

**A página de produto — a mais importante do negócio — não tem título de página** _(consistencia)_

A manchete é falsa: a página de detalhe do produto TEM título. src/pages/products/product-detail/ProductDetailHero.tsx:242-250 renderiza `<h1 data-testid="page-title-detalhe-produto" data-product-name={product.name} className="font-display text-lg font-bold leading-tight tracking-tight sm:text-xl lg:text-2xl xl:text-3xl 2xl:text-4xl ...">` com `<span data-testid="product-name">{displayName}</span>` dentro, e ProductDetail.tsx:353 renderiza esse componente (import em ProductDetail.tsx:61). O auditor buscou "<h1" só em src/components/product/ e src/components/products/ e não olhou a pasta src/pages/products/product-detail/, que é onde o hero vive. O mesmo erro de método derruba mais 3 itens da lista de 11: src/pages/Index.tsx delega para src/components/catalog/CatalogHeader.tsx:79 (`data-testid="page-title-produtos"`); src/pages/admin/StockDashboardPage.tsx:88 delega para src/components/inventory/StockDashboard.tsx:440 (`data-testid="page-title-estoque"`); src/pages/kit-builder/KitBuilderPage.tsx:256 renderiza src/components/kit-builder/KitMakerLanding.tsx:235 (`<h1>Kit Maker</h1>`). Ou seja, "11 telas sem título" mede ausência de <h1> no arquivo da página, não ausência de título na tela — e o caso apresentado como mais grave é justamente um falso positivo.

**O título da aba do navegador é o mesmo nas 120 rotas de produção** _(acessibilidade)_

O app JÁ troca o título por rota, via react-helmet-async. Li src/components/seo/PageSEO.tsx:69-71 — dentro de <Helmet> há <title>{fullTitle}</title>, com fullTitle montado em PageSEO.tsx:39 por buildTitle() (PageSEO.tsx:30-35). O HelmetProvider está montado em src/main.tsx:53. O componente <PageSEO title=...> é usado em 97 arquivos não-teste de src/, com títulos distintos: src/pages/admin/RolesPage.tsx:134 (title="Roles"), src/pages/quotes/QuoteBuilderPage.tsx:167 (title={s.quoteId ? 'Editar Orçamento' : 'Novo Orçamento'}), src/pages/Index.tsx:87 (title dinâmico com a busca). O agente anterior grepou apenas document.title e não viu o Helmet — a conclusão ("título nunca muda", "troca de rota passa em silêncio", "histórico todo com o mesmo nome") é falsa.

**31 telas têm lista suspensa dentro de janela na mesma camada — risco de o menu aparecer atrás da janela** _(modais)_

Duas falhas. (1) Contagem errada: 39 arquivos com <DialogContent> também contêm <PopoverContent>/<SelectContent>/<DropdownMenuContent>, não 31. (2) O mais importante: o código já resolve. Os três componentes renderizam dentro de Portal do Radix — src/components/ui/popover.tsx:18 (<PopoverPrimitive.Portal>), src/components/ui/select.tsx:74 (<SelectPrimitive.Portal>), src/components/ui/dropdown-menu.tsx:63 (<DropdownMenuPrimitive.Portal>). Sendo portais montados DEPOIS do portal do diálogo (src/components/ui/dialog.tsx:129), ficam adiante na ordem de pintura mesmo com z-50 igual. Os z-index citados existem (popover.tsx:31, dropdown-menu.tsx:48, select.tsx:78, dialog.tsx:139) mas não produzem o defeito. Não há nenhum caso concreto, teste ou relato no repo de menu escondido atrás de diálogo; 'quando a ordem de desenho muda' é hipótese, não evidência.

**Janela de segurança (2º fator) bloqueia todas as saídas e o escape dela é "voltar", que pode não ter destino** _(modais)_

O código já resolve exatamente o risco apontado, e o próprio achado cita a solução sem perceber que ela está implementada AQUI. Em src/components/security/MfaChallengeDialog.tsx a saída tem três níveis, não um: :136 (`if (remembered && isSafeReturnPath(remembered) && remembered !== currentPath)`) → :142 navigate(remembered, {replace:true}) usando getLastInternalRoute (:118); só então, :145 `if (rrIdxSnapshot > 0)` → :147 navigate(-1); e :149-150 `else` → navigate('/', {replace:true}). rrIdxSnapshot vem de window.history.state.idx (:120), que é 0 justamente no caso de aba nova / deep link — ou seja, o cenário 'não existe página anterior' cai no fallback para '/' e o usuário NÃO fica preso. As linhas 165-166 (onPointerDownOutside/onEscapeKeyDown com preventDefault) conferem e são intencionais.

**Lista de clientes do mockup usa um fundo escurecido que não bloqueia nada** _(modais)_

As linhas conferem (src/components/mockup/MockupClientSelector.tsx:258 container 'relative z-40', :260 campo 'relative isolate z-50', :311 backdrop 'fixed inset-0 z-30', :325 lista 'absolute z-50', Esc em :163), mas a leitura está invertida e o código já faz o certo. O backdrop z-30 é FILHO do container 'relative z-40' — que cria contexto de empilhamento próprio. Portanto, contra o resto da página o backdrop inteiro vale z-40, acima de todo conteúdo sem z-index; dentro do container, campo e lista ficam acima do backdrop DE PROPÓSITO, e o comentário na linha 259 diz isso textualmente ('z-50 + isolate para ficar acima do backdrop-blur'). É o comportamento correto de um campo de busca com lista (combobox), não de um modal: o campo tem de continuar clicável. O escurecimento intercepta o clique do conteúdo da página e o onClick em :312 fecha a lista.

**Editar um orçamento já existente não tem rede de segurança: fechar a aba apaga as alterações** _(contexto)_

O código JÁ resolve isso, por outro caminho que o achado não olhou. O gate citado (src/hooks/quotes/useQuoteBuilderState.ts:272-274) existe e está correto, mas em modo edição a rede de segurança é outra: src/pages/quotes/QuoteBuilderPage.tsx:173-204 monta `<QuoteAutoSave quoteId={s.quoteId} data={{...}} />`, e QuoteAutoSave NÃO tem guarda de modo de edição — grava `quote_draft_<quoteId>` a cada alteração (chave em src/components/quotes/QuoteAutoSave.tsx:69 `chaveDoRascunho(quoteId)`). A recuperação também existe e está montada: src/pages/quotes/QuoteBuilderPage.tsx:206 `<QuoteDraftRecovery s={s} />`, cujo efeito em src/components/quotes/QuoteDraftRecovery.tsx:82-96 roda exatamente quando `isEditMode && quoteId`, inspeciona `quoteDraftKey(quoteId)` e oferece o rascunho num AlertDialog com Restaurar/Agora não/Descartar (:100-121). A limpeza de órfãos em QuoteAutoSave.tsx:71-95 só roda no unmount do React — fechar a aba ou travar o navegador não dispara unmount, então o rascunho sobrevive justamente nos cenários do achado. Prazo de retenção: 7 dias (cleanOldQuoteDrafts, src/hooks/quotes/useAutoSaveQuote.ts:68-88).

