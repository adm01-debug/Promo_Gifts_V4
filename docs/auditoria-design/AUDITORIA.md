# Auditoria de design do Promo Gifts

Base: commit `c88dde3`, o mesmo que está em produção em 23/12/2026. As 135 telas foram fotografadas e medidas por script em 375, 1366 e 1920 px, com dados comuns; 48 delas também com nome de 80 letras e valor de 9 dígitos, 116 vazias e 12 com um item só. A leitura visual cobriu 375 e 1366 px em todas e 1920 px em 111; nas outras 24, 1920 px foi só medido (seção 9). Os achados passaram por uma segunda leitura independente que tentou derrubá-los: 9 foram recusados (6 por repetirem outro) e, juntando os repetidos, 307 ficaram. As 150 etapas estão em [PLANO-150.md](PLANO-150.md), os valores de destino em [PADRAO-ALVO.md](PADRAO-ALVO.md).

Nesta página, `E000` é a etapa do plano que resolve o ponto; "backlog" é achado confirmado fora das 150.

**Seções:** 1 Resumo · 2 O que importa · 3 Inventário e linha de base · 4 Espaços vazios e quebras · 5 Percurso das tarefas · 6 Achados por tela · 7 Cobertura · 8 Fora de escopo · 9 Não verificado

## 1. Resumo para o dono

O sistema tem uma base boa e coerente. O que incomoda vem de poucas causas repetidas em muitas telas: textos coloridos que perdem a cor, títulos e linhas altos demais, barras que não cabem no notebook e botões presos no lugar errado do celular. Por isso as primeiras etapas do plano consertam a causa, e não tela por tela.

### 1.1 Notas por dimensão

| Dimensão | Nota | O número que sustenta |
|---|---|---|
| Proporção e densidade | **3** | no notebook (1366×768), só 1 das 39 tabelas mostra 8 linhas ou mais sem rolar; 11 não mostram nenhuma; a altura típica da linha é 71 px (o alvo é 48) |
| Espaço vazio e quebra | **3** | 121 de 135 telas têm algum texto ou botão cortado no notebook; em 14, algo passa da lateral |
| Celular | **3** | em 125 de 135 telas algo passa da lateral e fica cortado; carrinho e orçamento escondem o total atrás do menu |
| Cor e contraste | **4** | 87,6% das cores seguem o conjunto do sistema, mas 127 de 135 telas têm texto difícil de ler contra o fundo |
| Carregando, vazio e erro | **4** | só 27 de 480 listas vazias e 32 de 128 avisos de erro usam o modelo do sistema |
| Navegação | **4** | em 106 de 122 telas o caminho no topo mostra pedaço do endereço ("Montar-kit"); em 29, "Seção atual" diz "Início" na tela errada |
| Tipografia | **5** | há 47 tamanhos de letra no código (28,4% dos usos fora dos tamanhos combinados); 23,3% dos textos na tela têm menos de 12 px |
| Componentes | **5** | 76% dos botões e 53% das tabelas usam a peça padrão do sistema; o cartão de indicador foi feito de 48 jeitos |
| Acessibilidade | **5** | 80% dos botões só com ícone têm nome para leitor de tela; 47% dos rótulos estão ligados ao campo |
| Ícones | **6** | todos do mesmo conjunto, mas só 52,5% nos três tamanhos combinados (16, 20 e 24 px) |
| Movimento | **6** | 84% das animações têm duração adequada; botões e cartões pulam ao passar o mouse |
| Textos e formatos | **6** | 94% dos números e datas no formato brasileiro; 73% dos botões e 55% dos títulos com maiúscula só na primeira palavra; só 45% dos avisos de erro dizem o que fazer |

**Média: 4,5.**

### 1.2 Os 10 piores problemas

1. **O painel de orçamentos cai ao abrir com dados.** Mostra "Falha no Módulo" no lugar dos números (E013).
2. **No celular, o total e os botões do carrinho e do orçamento ficam atrás do menu inferior** (E044).
3. **No celular e no tablet não dá para sair do sistema.** O menu do usuário fica fora da tela em 375, 768 e 1024 px (E041).
4. **Botões azuis sem texto.** O texto sai azul sobre azul; visto em produção na página 404 (E009).
5. **Erro, sucesso e alerta aparecem na mesma cor do texto comum.** Uma regra geral apaga a cor em cerca de 950 textos, contados no código (E010).
6. **A busca do topo quebra em três linhas no notebook** e cobre o caminho da página, em todas as telas internas (E011).
7. **O cliente vê o orçamento vencendo um dia antes** na página de aprovação (E006).
8. **Barras que não cabem.** No Super Filtro somem Selecionar e Layout no notebook, e o próprio Filtros no celular (E003); em Orçamentos, Status e número do orçamento ficam cortados (E042).
9. **Quase nada útil na primeira tela.** Clientes mostra 5 registros, Estoque nenhum, Usuários nenhum (E072, E091, E077, E094).
10. **Excluir sem perguntar.** Permissões, papéis e follow-ups são apagados no primeiro clique (E125, E128).

### 1.3 O que o usuário vai perceber

- **Vendedor no notebook:** mais registros por tela, botões que cabem, preço e nome inteiros.
- **Vendedor no celular:** total, WhatsApp e PDF visíveis, um só botão "+", saída do sistema acessível.
- **Gestão:** painel de orçamentos funcionando, números alinhados à direita, confirmação antes de apagar.
- **Cliente final:** nome completo dos itens, data de validade certa e botão para tentar novamente quando o link falha.
- **Todos:** textos legíveis, cor com significado fixo e o mesmo tamanho de título em todas as telas.

## 2. O que importa neste sistema (Fase 0)

### 2.1 Para que serve e quem usa

O Promo Gifts é a mesa de trabalho do vendedor de brindes: achar o produto certo num catálogo de cerca de 9,9 mil itens, montar carrinho ou kit, mostrar ao cliente com o logo aplicado e transformar isso em orçamento. A gestão usa o mesmo sistema para aprovar desconto, cuidar do cadastro e acompanhar resultado. O cliente final só vê páginas públicas (revista, aprovação).

| Perfil | Papel no código | O que vê | Onde usa | Ritmo |
|---|---|---|---|---|
| Vendedor | `vendedor`, `agente` | Orçamentos, Catálogo e Ferramentas (`src/components/layout/SidebarReorganized.tsx:59`, `:102`, `:168`) | notebook de escritório (1366×768); celular na visita | o dia todo |
| Gestão | `supervisor`, `coordenador`, `manager`, `admin` | tudo do vendedor + Inteligência e Administração (`src/components/layout/sidebar/adminGroup.ts`) | monitor grande e notebook | várias vezes ao dia |
| Técnico | `dev` | tudo + telas de diagnóstico (`DevRoute`) | monitor grande | eventual |
| Cliente final | sem login | `/revista-publica/:token`, `/r/:token`, `/aprovar/:token`, `/aprovacao/:token` | celular | uma vez por link |

Papéis em `src/contexts/AuthContext.tsx:39`. A frequência **real** de uso por tela está em "Não verificado": a consulta à telemetria de produção foi negada pela permissão da sessão. O peso abaixo vem de quatro sinais do código: posição no menu, atalho de teclado, tamanho da lógica e volume de registros já publicado em `docs/contexto/supabase/stats.md` (branch `contexto`).

Sinais usados: 7 telas têm atalho (`SidebarReorganized.tsx`: Novo orçamento Alt+N, Orçamentos Alt+O, Carrinhos Alt+R, Produtos Alt+P, Super Filtro Alt+F, Mockup Alt+M, Simulador Alt+S). As maiores telas em linhas de código são Match (1.273), detalhe do carrinho (1.209), lista de carrinhos (1.060), Favoritos (893), editor da revista (873), Super Filtro (845) e montagem de orçamento (789).

### 2.2 Tarefas mais frequentes

**Vendedor**

| # | Tarefa | Passo a passo |
|---|---|---|
| V1 | Achar um produto e ver preço e estoque | Produtos `/` → busca ou Super Filtro `/filtros` → `/produto/:id` → conferir preço, estoque por cor, prazo |
| V2 | Montar um orçamento novo | `/orcamentos/novo` → cliente e contato → condições → itens e gravação → revisar total → salvar |
| V3 | Acompanhar orçamentos abertos | `/orcamentos` → filtrar por status → abrir `/orcamentos/:id` → enviar, editar ou duplicar |
| V4 | Fazer retorno (follow-up) | `/orcamentos/follow-ups` → ver atrasados → abrir orçamento → registrar contato |
| V5 | Juntar itens em carrinho e virar orçamento | card do produto → adicionar ao carrinho → `/carrinhos` → `/carrinhos/:id` → gerar orçamento |
| V6 | Mostrar o produto com o logo do cliente | `/mockup-generator` → produto → logo → posição → gerar → baixar ou mandar |
| V7 | Montar um kit | `/montar-kit` → caixa → itens → gravação → total → `/meus-kits` |
| V8 | Simular preço por quantidade | `/simulador` ou `/simulador-precos` → produto → tiragem → comparar |

**Gestão**

| # | Tarefa | Passo a passo |
|---|---|---|
| G1 | Aprovar ou recusar desconto | `/admin/aprovacoes-desconto` → abrir pedido → ver margem e motivo → decidir |
| G2 | Corrigir cadastro de produto | `/admin/cadastros` → buscar → `/admin/cadastros/produto/:id` → editar → salvar |
| G3 | Ver o resultado do mês | `/orcamentos/dashboard` → `/ferramentas/bi` → `/inteligencia-comercial` |
| G4 | Cuidar de usuários e permissões | `/admin/usuarios` → buscar pessoa → mudar papel → `/admin/permissoes` |
| G5 | Vigiar estoque e ruptura | `/estoque` → filtrar crítico → `/admin/plano-compra-ruptura` |
| G6 | Tratar alertas | `/admin/alertas` → abrir alerta → ir à tela de origem |

**Cliente final:** C1 abrir a revista e pedir itens (`/r/:token`) · C2 aprovar orçamento ou arte (`/aprovar/:token`, `/aprovacao/:token`).

**Técnico:** T1 ver se o sistema está de pé (`/admin/status`, `/admin/observabilidade`) · T2 investigar falha de integração (`/admin/conexoes`, `/admin/telemetria`).

A informação procurada primeiro e a ação principal de **cada** tela estão na tabela da seção 6.

### 2.3 Referências de proporção

| Produto | O que foi medido | Lição para cá |
|---|---|---|
| Shopify Admin | corpo 13 px, título de card 14 px, título grande 20 px ([tokens oficiais 9.4.2](https://www.npmjs.com/package/@shopify/polaris-tokens)) | título de 30 px em tela de lista está 50% acima do maior título de trabalho de lá |
| IBM Carbon | linha de tabela padrão 40 px, até 48 em lista comum; texto 14 px ([estilo](https://carbondesignsystem.com/components/data-table/style/), [uso](https://carbondesignsystem.com/components/data-table/usage/)) | nossas linhas têm 31 a 130 px, com 71 no meio da lista |
| HubSpot CRM | tirou margem e altura de linha para caber mais; antes viam-se 1 a 3 atividades em notebook ([artigo](https://product.hubspot.com/blog/rethinking-hubspots-record-design-with-usability-in-mind)) | mesmo sintoma: aqui a maioria das telas mostra poucos registros sem rolar (11 das 39 tabelas, nenhum) |

### 2.4 Reconhecimento técnico

- React 19, TypeScript, Vite 8, Tailwind 3 com shadcn/Radix, ícones `lucide-react` (única biblioteca), gráficos Recharts.
- Tokens em quatro lugares: `tailwind.config.ts`, `src/index.css` (2.670 linhas), `src/styles/*.css` e `src/lib/theme-presets.ts`. **Vale o último**: ele escreve as variáveis no navegador por cima do CSS.
- Só existe tema escuro (`src/contexts/ThemeContext.tsx` força `dark`); as paletas ficam em `/admin/temas`.
- Fontes pelo Google Fonts em `index.html:166-168`, com `display=optional`: em conexão lenta a primeira visita fica com a fonte do sistema.
- 135 rotas renderizáveis; 58 arquivos em `src/components/ui/`.

## 3. Inventário e linha de base

### 3.1 Quanto já segue o padrão

Medido no código, sem testes. "Dentro" é o que já usa o valor ou o componente do padrão-alvo.

| Dimensão | Dentro ÷ total | % | O que conta como dentro |
|---|---|---|---|
| tamanho de texto (47 tamanhos) | 7247 ÷ 10116 | 71.6 | text-xs, sm, base, lg e 2xl |
| cor | 19541 ÷ 22310 | 87.6 | token semântico contra paleta crua (2.048) e branco/preto (721) |
| espaço (padding, margem, gap) | 18289 ÷ 22739 | 80.4 | 0, 1, 2, 3, 4, 6, 8, 12, 16 |
| ícone | 2817 ÷ 5362 | 52.5 | 16, 20 e 24 px |
| sombra (118 variantes) | 580 ÷ 1018 | 57.0 | sm, md, lg, none |
| raio (35 variantes) | 3091 ÷ 3824 | 80.8 | sm, md, lg, full, none |
| z-index (17 variantes) | 267 ÷ 308 | 86.7 | 0 a 50 |
| duracao (8 variantes) | 450 ÷ 536 | 84.0 | 150 a 300 |
| ease (3 variantes) | 69 ÷ 73 | 94.5 | out, in-out |
| transition (18 variantes) | 754 ÷ 1391 | 54.2 | colors, opacity, transform, shadow, none |
| peso (7 variantes) | 4192 ÷ 4255 | 98.5 | 400 a 700 |
| backdrop (11 variantes) | 165 ÷ 227 | 72.7 | sm, md |
| animate (29 variantes) | 889 ÷ 983 | 90.4 | spin, pulse, in, out, fade-in |
| opacity (18 variantes) | 462 ÷ 858 | 53.8 | 0, 50, 100 |
| Button | 2075 ÷ 2747 | 75.5 | componente em vez de <button> |
| Input | 653 ÷ 706 | 92.5 | componente em vez de <input> |
| SelectTrigger | 238 ÷ 259 | 91.9 | componente em vez de <select> |
| Textarea | 83 ÷ 89 | 93.3 | componente em vez de <textarea> |
| Table | 104 ÷ 195 | 53.3 | componente em vez de <table> |
| Label | 683 ÷ 820 | 83.3 | componente em vez de <label> |
| Título de cartão sem troca de tamanho | 109 ÷ 513 | 21.2 | CardTitle sem text-* |
| Espaço de cartão sem troca | 696 ÷ 1358 | 51.3 | CardHeader e CardContent sem p-* |
| Altura de campo sem troca | 537 ÷ 891 | 60.3 | Input e SelectTrigger sem h-* |
| Botão de ícone sem troca | 144 ÷ 388 | 37.1 | size="icon" sem h-* |
| Progress sem troca | 2 ÷ 25 | 8.0 | sem h-* |
| Foco só no teclado | 474 ÷ 573 | 82.7 | focus-visible:ring contra focus:ring |
| Botão carregando com aria-busy | 10 ÷ 253 | 4.0 | aria-busy no Button |
| Input com aria-invalid | 19 ÷ 653 | 2.9 | informa erro (nem todo campo valida) |
| Estado vazio oficial | 27 ÷ 480 | 5.6 | EmptyState contra frase solta |
| Caixa de erro oficial | 32 ÷ 128 | 25.0 | Alert destructive contra caixa à mão |
| Título de página na combinação mais comum | 40 ÷ 137 | 29.2 | font-display text-2xl font-bold |
| Classe CSS própria em uso | 92 ÷ 324 | 28.4 | aparece em .ts/.tsx |
| Variável CSS em uso | 157 ÷ 183 | 85.8 | tem var() ou referência |

### 3.2 Navegação e acessibilidade

| Dimensão | Dentro ÷ total | % | Comando |
|---|---|---|---|
| "Seção atual" diferente de "Início" (não garante o nome certo: ~60 telas admin mostram só "Administração") | 93 ÷ 122 | 76% | script da auditoria |
| Breadcrumb sem nível cru | 16 ÷ 122 | 13% | script da auditoria |
| Breadcrumb sem link para 404 | 115 ÷ 122 | 94% | script da auditoria |
| Exatamente 1 item de menu ativo | 88 ÷ 122 | 72% | script da auditoria |
| Título de aba próprio (telas internas + aprovação pública; exceções conferidas à mão) | 118 ÷ 123 | 96% | script da auditoria |
| Tabs de src/pages com aba no endereço | 4 ÷ 27 | 15% | script da auditoria |
| Ordem de títulos sem salto | 49 ÷ 132 | 37% | script da auditoria |
| Botão só de ícone com nome acessível | 535 ÷ 672 | 80% | script da auditoria |
| Telas sem controle sem nome | 110 ÷ 135 | 81% | script da auditoria |
| Telas sem campo sem rótulo | 99 ÷ 135 | 73% | script da auditoria |
| <Label> ligado a um campo (htmlFor ou id) | 323 ÷ 681 | 47% | `node scripts/check-orphan-labels.mjs --list (repo, só leitura)` |
| Imagem com atributo alt no código | 278 ÷ 278 | 100% | script da auditoria |
| outline removido com substituto na própria classe | 179 ÷ 186 | 96% | script da auditoria |
| Clique em elemento não nativo com papel e teclado, sem contar stopPropagation | 27 ÷ 114 | 24% | script da auditoria |
| Diálogo destrutivo que cita o item | 44 ÷ 69 | 64% | script da auditoria |
| Links de pular que funcionam | 1 ÷ 3 | 33% | `grep dos ids em src` |
| Telas com 0 alvo menor que 44px em 375 | 99 ÷ 135 | 73% | script da auditoria |
| Telas sem falha de contraste fora do cabeçalho e do menu | 43 ÷ 132 | 33% | script da auditoria |
| Animação CSS com prefers-reduced-motion | regra global única | 100% | `grep prefers-reduced-motion src/index.css` |
| framer-motion respeitando a preferência | 0 MotionConfig em 100 arquivos | 0% | `grep -rn MotionConfig src` |

### 3.3 Textos e formatos

| Dimensão | Dentro | Total | % | Comando |
|---|---|---|---|---|
| Botões com maiúscula só na primeira palavra | 608 | 832 | 73% | script da auditoria (rótulos de 2 a 7 palavras) |
| Títulos (h1–h4, cartão, janela) | 529 | 965 | 55% | idem |
| Rótulos de campo | 225 | 374 | 60% | idem |
| Colunas de tabela | 101 | 120 | 84% | idem |
| "E-mail" com hífen | 65 | 93 | 70% | idem |
| "Tentar novamente" (contra "tentar de novo") | 240 | 310 | 77% | script da auditoria |
| Avisos de erro com orientação ou ação | 363 | 798 | 45% | script da auditoria |
| `toLocale*` com pt-BR | 499 | 533 | 94% | script da auditoria |
| Colunas numéricas à direita e com `tabular-nums` | 38 | 144 | 26% | script da auditoria |
| Colunas numéricas só à direita | 115 | 144 | 80% | idem |
| Telefone / CNPJ / CEP com máscara | 6 / 3 / 2 | 9 / 4 / 3 | 67 / 75 / 67% | script da auditoria |
| Tamanho por classe do Tailwind, sem valor solto | 7.285 | 9.834 | 74% | `grep -ohE 'text-\[[0-9.]+(px\|rem)\]'` contra `text-(xs…9xl)` |
| Sombra por classe, sem valor solto | 918 | 1.019 | 90% | `grep -ohE 'shadow-\[[^]]+\]'` (101) |
| Camada (z) sem valor solto | 269 | 289 | 93% | `grep -ohE 'z-\[[0-9]+\]'` (20) |
| Campo do sistema contra campo cru | 942 | 1.020 | 92% | `grep -ohE '<(input\|select\|textarea)\b'` (78) |
| Campos com fonte ≥ 16px em 375 | todos | todos | 100% | script da auditoria: nenhum campo abaixo de 16 px |
| Telas em que a página não rola para o lado em 375 (em 125, o que sobra fica cortado) | todas | todas | 100% | script da auditoria: largura da página = 375 px |

### 3.4 O mesmo elemento feito de vários jeitos

| Família | Oficial (usos) | Cópias | Achado |
|---|---|---|---|
| Cartão de indicador | KpiCard 25 em 5 arquivos · StatCard (ui) 4 em 1 · StockStatCard 6 em 2 · DataCard 0 | 48 implementações: Kpi 19, StatCard 7, KpiCard 6, Stat 4, Metric 4, StatTile 2, MiniStatCard 2, MetricCard 2, DataCard 1, KPICard 1 | E073, backlog |
| Etiqueta de status | Badge 1.248 · ui/StatusBadge 0 | 8 StatusBadge locais, 2 StatusPill, StatusChip, StockStatusChip, ConnectionStatusBadge (5), ProductStatusBadge (13); EntityBadge 2 (via MaterialBadge e RamoAtividadeBadge) | E076 |
| Estado vazio | EmptyState 27 em 17 arquivos · InlineEmptyState 0 | 3 EmptyState locais homônimos + 11 com nome próprio; 453 frases soltas em 342 arquivos | E119 |
| Carregamento | Skeleton 934 · LoadingState 0 | 353 Loader2 + 80 RefreshCw/RotateCw + 19 círculos à mão; 82 textos "Carregando…" | E118, backlog |
| Erro | Alert destructive 32 | 96 caixas à mão em 89 arquivos; ErrorState, LoadErrorState e StatsErrorState locais | E120 |
| Tabela | Table 104 | 91 <table> em 64 arquivos (inclui PDF) | backlog |
| Confirmação | ui/ConfirmDialog 54 | common/ConfirmDialog é só adaptador (ok); 15 arquivos copiam o rodapé de 26px; 6 confirm() por função própria a conferir | backlog |
| Janela à mão | Dialog 177, Sheet 24 | role="dialog" próprio em KitOnboardingTour e VoiceSearchOverlay; fixed inset-0 em 23 arquivos (inclui fundos e tour) | notas |
| Paginação | Pagination 1 tela | 36 botões Anterior/Próxima em 20 arquivos (parte é passo de assistente) | backlog |
| Cabeçalho de página | PageHeader 0 e PageHeaderCompact 0 | 137 <h1> com 28 combinações | E063 |
| Seletor de cliente | nenhum | CartCompanyPicker (3 importações), CartCompanyPickerDialog (5), CompanySearchDropdown (1), ClientSelector (2), FavoritesClientPicker (4), MagazineClientPicker (1), MockupClientSelector (1); ClientPicker (2) embute o de favoritos | backlog |
| Seletor de produto | nenhum | MockupProductSelector, ProductSearchCombobox, ProductSearchPicker (2), QuoteBuilderProductSearch (3), e dois ProductSelector quase iguais em admin/personalization e admin/personalization-manager | proposta |

### 3.5 Os 30 maiores textos fora da revista

Os modelos de revista e o PDF são folha impressa e ficam de fora.

| px | Onde | Classe |
|---|---|---|
| 72 | `src/components/presentation/PresentationMode.tsx:282` | `md:text-7xl` |
| 72 | `src/pages/NotFound.tsx:60` | `text-7xl` |
| 60 | `src/components/collections/ExternalCollectionCard.tsx:100` | `text-6xl` |
| 60 | `src/components/compare/ComparisonPresentationLauncher.tsx:192` | `sm:text-6xl` |
| 48 | `src/components/compare/ComparisonPresentationLauncher.tsx:189` | `sm:text-5xl` |
| 48 | `src/pages/admin/AdminDesignTokensPage.tsx:317` | `text-5xl` |
| 48 | `src/pages/auth/AuthBranding.tsx:456` | `xl:text-5xl` |
| 48 | `src/pages/auth/PrivacyPage.tsx:30` | `sm:text-5xl` |
| 48 | `src/pages/auth/TermsPage.tsx:30` | `sm:text-5xl` |
| 36 | `src/components/admin/security/AutoDefenseTab.tsx:76` | `text-4xl` |
| 36 | `src/components/bi/ClientHealthHero.tsx:181` | `text-4xl` |
| 36 | `src/components/compare/ComparisonPresentationLauncher.tsx:229` | `sm:text-4xl` |
| 36 | `src/components/kit-builder/KitHeroPricingCard.tsx:72` | `text-4xl` |
| 36 | `src/components/kit-builder/KitMakerLanding.tsx:235` | `sm:text-4xl` |
| 36 | `src/components/presentation/PresentationMode.tsx:324` | `md:text-4xl` |
| 36 | `src/components/simulator/wizard/ConfirmedSummary.tsx:183` | `text-4xl` |
| 36 | `src/pages/admin/AdminDesignTokensPage.tsx:170` | `text-4xl` |
| 36 | `src/pages/auth/AuthBranding.tsx:450` | `text-4xl` |
| 36 | `src/pages/products/product-detail/ProductDetailHero.tsx:242` | `2xl:text-4xl` |
| 30 | `src/components/admin/categoria-revisar/DeparaCoberturaPanel.tsx:114` | `text-3xl` |
| 30 | `src/components/admin/connections/DataSourceDebugTab.tsx:354` | `text-3xl` |
| 30 | `src/components/admin/connections/DataSourceDebugTab.tsx:374` | `text-3xl` |
| 30 | `src/components/admin/connections/KeysValidationTab.tsx:320` | `text-3xl` |
| 30 | `src/components/admin/connections/KeysValidationTab.tsx:351` | `text-3xl` |
| 30 | `src/components/admin/connections/KeysValidationTab.tsx:375` | `text-3xl` |
| 30 | `src/components/admin/connections/KeysValidationTab.tsx:392` | `text-3xl` |
| 30 | `src/components/admin/ops/SpotHealthCard.tsx:66` | `text-3xl` |
| 30 | `src/components/admin/telemetry/OptimizationMetricsCards.tsx:55` | `text-3xl` |
| 30 | `src/components/admin/telemetry/OptimizationMetricsCards.tsx:87` | `text-3xl` |
| 30 | `src/components/bi/BIBriefingMode.tsx:228` | `text-3xl` |

### 3.5.1 Medidas na tela

Script da auditoria sobre 135 telas; 33.778 textos visíveis em 1366 px.

| O que | 1366 | 375 | 1920 |
|---|---|---|---|
| Telas com texto abaixo do contraste mínimo | 127 | 127 | 127 |
| Telas com texto ou botão cortado | 121 | 78 | 120 |
| Telas com algo passando da lateral (cortado, sem rolagem) | 14 | 125 | 8 |
| Textos menores que 12 px | 7.858 (23,3%) | 7.144 | 7.496 |

Tamanhos mais comuns em 1366: 14 px (34,2%), 12 (34,1%), 10 (13,6%), 9 (4,5%), 11 (4,2%), 16 (1,7%). Botões: 44 px (3.637), 36 (1.316), 33 (1.226), 24 (918), 32 (352). Campos: 44 px (138), 36 (45), 32 (31).

### 3.5.2 Fontes, linhas, larguras e estilos soltos

| O que | Como está |
|---|---|
| Fontes carregadas | Outfit 400 a 800 e Plus Jakarta Sans 300 a 700 (`index.html:166-168`), com `display=optional` |
| Pesos pedidos na tela | 450 (18.586), 650 (6.272), 800 (4.678), 550 (3.911), 700 (214), 900 (59): os quatro primeiros vêm do CSS global e 450, 550 e 650 não são carregados |
| Peso carregado quase sem uso | 300: 2 usos de `font-light` |
| Altura de linha | 16 valores; tight 186, relaxed 135, none 79, snug 58 |
| Espaço entre letras | 16 valores; wide 205, wider 182, tight 146, widest 56 |
| Pontos de quebra usados | sm 1.445, lg 588, md 572, xl 221, 2xl 10, ultra-wide 5, xs 3 |
| Largura máxima | 94 valores; `max-w-[1920px]` 118, md 115, 2xl 50, sm 49 |
| Largura de modal | md 40, 2xl 31, lg 17, 5xl 8, 4xl 7, 3xl 6, xl 4 |
| `style=` no código / `!important` no CSS | 881 / 201 |
| Contraste por par de cores | tabela B1 do [PADRAO-ALVO.md](PADRAO-ALVO.md) |

Textos de 30 px ou mais em tela de trabalho: 99 usos em 68 arquivos (sem revista, PDF, login, 404, termos e apresentação). Os que mais concentram: `AdminNovidadesPipelinePage.tsx` 5, `AdminSeoCatalogoPage.tsx` 5, `KeysValidationTab.tsx`, `KitMakerLanding.tsx`, `QAPage.tsx`, `AdminAlertasPage.tsx` e `FollowUpsPage.tsx` 4 cada.

### 3.6 Títulos e tabelas

#### Rota → título de página (px, 1366) e proporção título ÷ corpo

Medido na tela. Sem número = nenhum título visível no momento da captura: a tela não tem `h1`, abriu em erro ou ainda carregava. Nesses casos a coluna "Título" da seção 6 traz o tamanho lido no código. Foi o que houve em `/orcamentos/dashboard`, `/crm/negocios/:dealId`, `/carrinhos/:cartId`, `/clientes/:id`, `/admin/aprovacoes-desconto`, `/admin/auditoria-propriedade`, `/admin/audit-suite`, `/admin/storage-test`, `/admin/cloudflare-images`, `/revista-publica/:token` e `/colecoes/promo/:token`. Em `/aprovar/:token` e `/aprovacao/:token` a medida (18 px) vale para a página que abriu na captura. Em `/magazine/:id/print`, os 220 px são o texto da capa da revista, não o título da tela.

| Rota | Título | Título ÷ corpo | Maior texto da 1ª tela | 1º conteúdo (y) |
|---|---|---|---|---|
| `/orcamentos/follow-ups` | 30 | 2,1 | 30 px | 165 |
| `/orcamentos/dashboard` | — | — | — | — |
| `/` | 30 | 2,5 | 30 px | 128 |
| `/crm/negocios` | 30 | 2,1 | 30 px | 173 |
| `/orcamentos/novo` | 20 | 1,4 | 24 px | 155 |
| `/orcamentos/:id` | 16 | 1,3 | — | 169 |
| `/carrinhos` | 30 | 2,5 | 30 px | 175 |
| `/novidades` | 24 | 1,7 | 24 px | 145 |
| `/filtros` | 30 | 2,5 | 30 px | 133 |
| `/calendario-comemorativo` | 30 | 2,5 | 30 px | 133 |
| `/comparar` | 24 | 1,7 | 24 px | 245 |
| `/colecoes/:id` | 30 | 2,1 | 30 px | 133 |
| `/estoque` | 30 | 2,5 | 30 px | 150 |
| `/mockups/historico` | 24 | 1,7 | 30 px | 165 |
| `/match` | 20 | 1,7 | — | 133 |
| `/meus-kits` | 30 | 2,5 | 30 px | 173 |
| `/simulador` | 18 | 1,3 | — | 137 |
| `/simulador-precos` | 30 | 2,1 | 36 px | 133 |
| `/magazine` | 30 | 2,1 | 220 px | 137 |
| `/magazine/:id` | 28 | 2,3 | 220 px | 129 |
| `/dashboard` | 24 | 1,7 | 24 px | 170 |
| `/clientes` | 24 | 1,7 | 24 px | 169 |
| `/inteligencia-comercial` | 20 | 1,4 | — | 133 |
| `/ferramentas/bi/comparar` | 18 | 1,3 | — | 133 |
| `/dropbox` | 24 | 1,7 | 24 px | 279 |
| `/tendencias` | 30 | 2,1 | 30 px | 144 |
| `/login` | 28 | — | não medido: a captura caiu no catálogo; título lido em produção | — |
| `/forgot-password-confirmation` | 24 | 1,7 | 24 px | 0 |
| `/unauthorized` | 24 | 1,7 | 24 px | 216 |
| `/privacidade` | 48 | 3,0 | 48 px | 0 |
| `/r/:token` | 18 | 1,3 | — | 370 |
| `/aprovacao/:token` | 18 | 1,3 | — | 132 |
| `/rota-inexistente` | 72 | 5,1 | 72 px | 254 |
| `/admin/usuarios/promover` | 30 | 2,1 | 30 px | 133 |
| `/admin/limites-desconto` | 30 | 2,5 | 30 px | 133 |
| `/admin/auditoria-propriedade` | — | — | — | 319 |
| `/admin/colaboradores` | 24 | 1,7 | 24 px | 133 |
| `/admin/tags-automaticas` | 24 | 1,7 | 24 px | 197 |
| `/admin/faqs` | 24 | 1,7 | 24 px | 177 |
| `/admin/cadastros/produto/:id` | — | — | — | 161 |
| `/admin/permissoes` | 18 | 1,3 | 36 px | 111 |
| `/admin/role-permissoes` | 18 | 1,3 | 24 px | 101 |
| `/admin/kit-templates` | 30 | 2,1 | 36 px | 173 |
| `/admin/uso-do-catalogo` | 24 | 1,7 | 24 px | 177 |
| `/admin/embalagens` | 24 | 1,7 | 24 px | 177 |
| `/admin/aprovacoes-desconto` | — | — | — | 319 |
| `/admin/alertas` | 30 | 2,1 | 30 px | 165 |
| `/admin/seo-catalogo` | 30 | 2,1 | 30 px | 133 |
| `/admin/novidades-pipeline` | 30 | 2,1 | 30 px | 133 |
| `/admin/promessas-fornecedor` | 24 | 1,7 | 24 px | 177 |
| `/admin/fila-imagens-asia` | 24 | 1,7 | 24 px | 177 |
| `/admin/dados-backend` | 24 | 1,7 | 24 px | 141 |
| `/admin/seguranca/exemplos-challenge` | 30 | 2,1 | 30 px | 133 |
| `/admin/seguranca-acesso` | 24 | 1,7 | 24 px | 133 |
| `/admin/prompts-ia` | 30 | 2,5 | 30 px | 133 |
| `/admin/diagnosticos` | 24 | 1,7 | 24 px | 141 |
| `/admin/badges-inteligencia` | 24 | 1,7 | 24 px | 141 |
| `/admin/v4-callbacks` | 30 | 2,1 | 30 px | 172 |
| `/admin/client-performance` | 24 | 1,7 | 24 px | 141 |
| `/admin/workflows` | 30 | 2,1 | 30 px | 133 |
| `/admin/sessoes` | 24 | 1,7 | 24 px | 133 |
| `/admin/consumo-ia` | 24 | 2,0 | 24 px | 133 |
| `/admin/conexoes/status` | 24 | 2,0 | 24 px | 170 |
| `/admin/rbac-rotas` | 24 | 2,0 | 24 px | 133 |
| `/admin/qa` | 30 | 2,1 | 48 px | 149 |
| `/admin/audit-suite` | — | — | 24 px | 172 |
| `/admin/infra-ops` | 24 | 1,7 | 24 px | 141 |
| `/admin/saude-banco` | 24 | 1,7 | 24 px | 133 |
| `/orcamentos/templates` | 30 | 2,1 | 30 px | 133 |
| `/orcamentos/kanban` | 24 | 2,0 | 24 px | 139 |
| `/orcamentos` | 30 | 2,3 | 30 px | 144 |
| `/pedidos/:id` | 18 | 1,3 | — | 133 |
| `/crm/negocios/:id` | — | — | — | — |
| `/orcamentos/:id/editar` | 20 | 1,7 | 24 px | 155 |
| `/carrinhos/:id` | — | — | — | 185 |
| `/produto/:id` | 30 | 2,5 | 36 px | 139 |
| `/reposicao` | 24 | 1,7 | 24 px | 145 |
| `/favoritos` | 30 | 2,5 | 30 px | 133 |
| `/colecoes/promo/:token` | — | — | — | — |
| `/colecoes` | — | — | 60 px | 135 |
| `/mockup-generator` | — | — | 24 px | 218 |
| `/magic-up` | 30 | 2,5 | 30 px | 158 |
| `/montar-kit` | 36 | 2,6 | 36 px | 169 |
| `/raio-x` | 24 | 1,7 | 30 px | 133 |
| `/simulador-frete` | 30 | 2,1 | 30 px | 133 |
| `/busca-preco` | 24 | 1,7 | 24 px | 133 |
| `/magazine/templates` | 30 | 2,1 | 220 px | 137 |
| `/magazine/:id/print` | 220 | 15,7 | 220 px | 80 |
| `/admin/temas` | 20 | 1,4 | — | 149 |
| `/clientes/:id` | — | — | — | 374 |
| `/ferramentas/bi` | 20 | 1,4 | — | 133 |
| `/ferramentas/cobertura` | 24 | 1,7 | 24 px | 141 |
| `/simulacao` | 30 | 2,1 | 30 px | 149 |
| `/external-db-test` | 24 | 1,7 | 24 px | 133 |
| `/reset-password` | 24 | 1,7 | 24 px | 0 |
| `/auth/callback` | — | — | não medido: a captura caiu no catálogo | — |
| `/termos` | 48 | 3,0 | 48 px | 0 |
| `/revista-publica/:token` | — | — | — | 656 |
| `/aprovar/:token` | 18 | 1,5 | — | 116 |
| `/magazine/print` | — | — | — | 356 |
| `/admin/usuarios` | 30 | 2,1 | 30 px | 133 |
| `/admin/vinculos-vendedor-crm` | 24 | 1,7 | 24 px | 133 |
| `/admin/rls-denials` | 30 | 2,5 | 30 px | 133 |
| `/admin/cadastros` | 30 | 2,1 | 30 px | 133 |
| `/admin/produtos-sem-foto` | 24 | 2,0 | 24 px | 177 |
| `/admin/grupos-similares` | 24 | 1,7 | 24 px | 177 |
| `/admin/descontinuados` | 30 | 2,5 | 30 px | 133 |
| `/admin/frete` | 30 | 2,1 | 30 px | 133 |
| `/admin/roles` | 18 | 1,3 | 24 px | 111 |
| `/admin/video-variantes` | 24 | 1,7 | 24 px | 165 |
| `/admin/kit-templates/metricas` | 24 | 1,7 | 24 px | 133 |
| `/admin/embalagens/ferramentas` | 24 | 1,7 | 24 px | 178 |
| `/admin/datas-comemorativas` | 24 | 1,7 | 24 px | 141 |
| `/admin/aprovacoes-desconto/:id` | — | — | — | 319 |
| `/admin/experiencia-usuario` | 24 | 1,7 | 24 px | 177 |
| `/admin/plano-compra-ruptura` | 30 | 2,1 | 30 px | 133 |
| `/admin/saude-fiscal` | 24 | 1,7 | 24 px | 177 |
| `/admin/curva-abc` | 30 | 2,1 | 30 px | 133 |
| `/admin/categoria-a-revisar` | 24 | 1,7 | 24 px | 177 |
| `/admin/seguranca` | 30 | 2,1 | 30 px | 45 |
| `/admin/seguranca/chaves` | 30 | 2,5 | 30 px | 133 |
| `/admin/seguranca/migracao-papeis` | 30 | 2,1 | 30 px | 133 |
| `/admin/validade-precos` | 24 | 2,0 | 24 px | 133 |
| `/admin/telemetria` | 24 | 2,0 | 30 px | 133 |
| `/admin/ema-health` | 30 | 2,5 | 30 px | 169 |
| `/admin/design-tokens` | 36 | 2,6 | 48 px | 133 |
| `/admin/rate-limit` | 24 | 1,7 | 24 px | 133 |
| `/admin/login-attempts` | 24 | 1,7 | 24 px | 133 |
| `/admin/external-db` | 24 | 1,7 | 24 px | 165 |
| `/admin/conexoes` | 24 | 2,0 | 24 px | 143 |
| `/admin/status` | 30 | 2,1 | 30 px | 133 |
| `/admin/storage-test` | — | — | — | 213 |
| `/admin/qa/sidebar` | 24 | 1,7 | 36 px | 141 |
| `/admin/observabilidade` | 24 | 2,0 | 30 px | 141 |
| `/admin/cloudflare-images` | — | — | — | 213 |

#### Tabelas em 1366×768: altura perdida e linhas visíveis

| Tela | 1ª linha começa em (y) | Altura da linha | Linhas sem rolar | Cabeçalho fixo |
|---|---|---|---|---|
| `/estoque` | 911 | 98 | 0 | sim |
| `/admin/role-permissoes` | 1106 | 56 | 0 | não |
| `/admin/uso-do-catalogo` | 1126 | 54 | 0 | não |
| `/admin/promessas-fornecedor` | 766 | 70 | 0 | não |
| `/admin/v4-callbacks` | 1030 | 64 | 0 | sim |
| `/admin/client-performance` | 960 | 52 | 0 | não |
| `/admin/usuarios` | 726 | 78 | 0 | não |
| `/admin/rls-denials` | 887 | 71 | 0 | não |
| `/admin/descontinuados` | 1068 | 56 | 0 | não |
| `/admin/conexoes` | 3625 | 78 | 0 | não |
| `/admin/observabilidade` | 2587 | 38 | 0 | não |
| `/orcamentos/:id` | 684 | 46 | 1 | não |
| `/mockups/historico` | 564 | 130 | 1 | não |
| `/admin/colaboradores` | 414 | 101 | 1 | não |
| `/admin/embalagens` | 634 | 72 | 1 | não |
| `/admin/consumo-ia` | 691 | 37 | 1 | não |
| `/ferramentas/cobertura` | 573 | 85 | 1 | não |
| `/admin/vinculos-vendedor-crm` | 602 | 85 | 1 | não |
| `/admin/cadastros` | 636 | 82 | 1 | não |
| `/admin/video-variantes` | 590 | 126 | 1 | não |
| `/admin/saude-fiscal` | 631 | 74 | 1 | não |
| `/admin/rbac-rotas` | 597 | 71 | 2 | não |
| `/admin/produtos-sem-foto` | 486 | 106 | 2 | não |
| `/admin/telemetria` | 626 | 40 | 3 | sim |
| `/admin/login-attempts` | 560 | 56 | 3 | não |
| `/admin/sessoes` | 434 | 74 | 4 | não |
| `/admin/grupos-similares` | 468 | 70 | 4 | não |
| `/admin/curva-abc` | 404 | 76 | 4 | não |
| `/admin/validade-precos` | 398 | 82 | 4 | não |
| `/admin/rate-limit` | 498 | 56 | 4 | não |
| `/carrinhos` | 372 | 78 | 5 | não |
| `/admin/tags-automaticas` | 378 | 74 | 5 | não |
| `/admin/faqs` | 378 | 70 | 5 | não |
| `/admin/permissoes` | 376 | 78 | 5 | não |
| `/admin/roles` | 328 | 78 | 5 | não |
| `/admin/kit-templates/metricas` | 420 | 56 | 6 | não |
| `/pedidos/:id` | 397 | 48 | 7 | não |
| `/admin/embalagens/ferramentas` | 363 | 54 | 7 | não |
| `/admin/audit-suite` | 507 | 31 | 8 | não |

## 4. Espaços vazios e quebras

O que foi visto em cada tela e largura. Problemas que se repetem em todas (busca do topo, faixa vazia, menu, botão flutuante) estão nas etapas globais.

#### Orçamentos, CRM e carrinhos

| Tela | Vazios (1366 · 1920) | Quebra em 375 | Quebra em 1366 | Quebra em 1920 | Conteúdo extremo |
|---|---|---|---|---|---|
| `/orcamentos` | com 1 item, moldura da tabela esticada com ~230px vazios; faixa de topo (E060) · — | controles espremidos em 78px; busca mostra 'Bu'; primeira linha em y≈510 | Status cortado; Expiração, Nº e menu ⋮ fora da tela | Nº Orçamento cortado em 'ORC-2026-0…'; ordenação 'Mais…' | nome de 80 letras deixa só Empresa e Contato visíveis a 1366 |
| `/orcamentos/dashboard` | com dados, tela toda de erro; sem dados, caixas altas só com 'Nenhum dado disponível' · com dados, tela toda de erro | com dados, tela toda de erro, sem menu | com dados, tela toda de erro, sem menu | com dados, tela toda de erro, sem menu | não verificado (sem print extremo) |
| `/orcamentos/kanban` | colunas vazias de 280px cada; metade de baixo vazia com 1 item · — | 3 fileiras de botões; primeiro cartão em y≈500 | cabeçalho em 2 linhas; 4ª etapa cortada | 6ª etapa cortada | nome longo encolhe o ícone de empresa para ~5px |
| `/orcamentos/follow-ups` | 3 cartões de 95px que repetem as abas; com 0 pendências, metade da tela vazia · conteúdo para em 1.400px e começa 100px mais à direita que nas outras telas | 'Atualizar' vaza do botão; 3ª aba cortada; primeiro item em y≈660 | — | — | descrição longa ocupa 4 linhas e a linha chega a ~190px: cabem 2 por tela |
| `/orcamentos/templates` | cartão de 210px para nome, descrição e total · — | cartões saem até x=514; busca com ~54px | — | — | nome cortado em ~13 letras quando há selo Padrão |
| `/orcamentos/novo` | nenhum relevante · ~440px vazios abaixo do Resumo | etapas sobrepostas; caixa de contato em 2 linhas | 'Buscar empresa p' cortado; rótulos em 2 linhas; seletores desalinhados | bloco Prazo de produção repetido | igual ao vazio (nada carregado em orçamento novo) |
| `/orcamentos/a00433da-0000-4000-8000-000000000001/editar` | — · espaço vazio na coluna esquerda após os blocos | etapas somem; botão flutuante cobre 'Salvar Rascunho' e seletores | 0 itens visíveis no Resumo; Total cortado | só 1,7 item visível; Total cortado; Prazo de produção repetido | 24 itens: nenhum visível a 1366 |
| `/orcamentos/a00433da-0000-4000-8000-000000000001` | linha do tempo e validade empurram o título para y≈273 · coluna Personalização larga e vazia | títulos da tabela sobrepostos; barra WhatsApp/PDF atrás do menu inferior | total fora da primeira tela | etapa atual ~10px acima das outras | lista de itens longa empurra o total para muito abaixo |
| `/pedidos/a00b050e-0000-4000-8000-000000000001` | — · ~280px vazios de cada lado (max-w-5xl) | Unitário e Subtotal cortados | botão flutuante perto/sobre o Total | nenhum além do espaço vazio | total só depois de todos os itens; quantidades sem separador de milhar |
| `/crm/negocios` | cartões de indicador quase vazios · não verificado com dados | não verificado com dados; no estado visto, nada além da trilha quebrada | nenhum no estado visto | nenhum no estado visto | não verificado (o dado fictício só mostrou carregando/erro) |
| `/crm/negocios/a0033708-0000-4000-8000-000000000001` | não verificado com dados · não verificado com dados | não verificado com dados | não verificado com dados | não verificado com dados | não verificado (só carregando/erro no dado fictício) |
| `/carrinhos` | título sozinho numa linha · — | controles empilhados; '+' sozinho; primeira linha em y≈650 | coluna Atualizado cortada | — | valor alto tira da tela Atualizado e o menu ⋮ |
| `/carrinhos/a001f683-0000-4000-8000-000000000001` | item de 324px com metade vazia · subtotal a mais de 1.000px da quantidade | botão Gerar Orçamento atrás do menu; '×' sobre a data | abas em dobro; 1 item por tela | abas em dobro; 2 itens por tela | nome longo põe 'Prazo p/ envio' sob o status; quantidade de 6 dígitos cortada |

#### Catálogo

| Tela | Vazios (1366 · 1920) | Quebra em 375 | Quebra em 1366 | Quebra em 1920 | Conteúdo extremo |
|---|---|---|---|---|---|
| `/` | ~135px à direita da busca; card único de destaque deixa 3/4 da fileira vazia · ~690px mortos à direita da busca e dos relógios | relógio de histórico não abre nada; "+" cobre card | "+" cobre o botão Layout quando o catálogo encosta na dobra (com 1 item) | — | selo de estoque passa da borda (x=1393); destaques suportam preço longo |
| `/filtros` | abaixo do resultado vazio (~180px) · ~100px dentro do card entre cores e vendas | Filtros e Ordenar fora da tela; cards de 78px | barra até x=1569; cards de 96px | — | preço e nome cortados em todos os cards |
| `/produto/a00ae78b-0000-4000-8000-000000000001` | — · ~300px mortos no cartão de especificações | aba Semelhantes não aparece; preço e nome fora da 1ª tela; barras fixas ~125px | medidas cortadas; botões abaixo da dobra | medidas ainda cortadas; nome de 36px maior que o preço | nome em 3 linhas empurra preço; preço longo cabe |
| `/novidades` | buraco de ~230px onde deveriam estar os produtos · — | 5º cartão sozinho; painéis antes da lista | 0 produtos visíveis sem rolar | cards com alturas diferentes (837 e 853px); seletor mostra "Todos…" | mesmo buraco com 240 itens |
| `/reposicao` | faixa reservada para "Saídas 90d" sem gráfico · mesma faixa vazia no card | painel "+ Recentes" antes da lista; 5º cartão sozinho | preço "R$ …" em 8/8 cards; 3ª linha do nome vaza | — | nome cortado em 2 linhas; preço some |
| `/calendario-comemorativo` | — · ~1200px mortos no cartão "Hora de montar a oferta" | cartões até x=504 (x=819 com dado extremo) | nomes das datas com 3–5 letras | nomes ainda cortados | nome some por completo |
| `/favoritos` | coluna de listas vazia abaixo da Lixeira (lista vazia) · — | preço passa do cartão; menu da lista invisível | produtos em y=609; "0 / itens" em 2 linhas | coração cobre selos | preço do cartão até x=1398; etiqueta do cliente sobrepõe "0 itens" em 375 |
| `/comparar` | ~300px no estado vazio sem sugestões (tela vazia) · ~360px abaixo das sugestões | "+" cobre nome do 2º card | não verificado com produtos (só o estado vazio foi capturado) | botão do último card desalinhado (672 e 688) | nome cortado em 2 linhas, ok |
| `/colecoes` | — · — | página de 42.567px; "+" cobre "Mais opções"; caixa de seleção invisível | só o topo da 1ª fileira | 1 fileira por tela (card ~515px) | nome em 2 linhas ok; página de 73.535px em 375 |
| `/colecoes/a00bb573-0000-4000-8000-000000000001` | — · ~1260px à direita quando há 1 item | título em 106px e 6 linhas; Apresentar cortado | — | — | descrição sem limite: cabeçalho de 380px (1366) e > 600px (375) |
| `/colecoes/promo/item-0` | não verificado · não verificado | não verificado | não verificado | não verificado | não verificado |
| `/estoque` | cartão "Sem dados de inventário" de 110px; vão de ~40px sob as abas · ~430px vazios à direita da tabela | tabela em y=1573; 3 botões sem nome | tabela em y=911, 0 linhas; busca de 80px | tabela em y=911, 1–2 linhas de 98px | textos dos cartões cortados; tabela até x=1672 |
| `/busca-preco` | ~65–90px na seção Cores; metade direita vazia antes de buscar · ~550px abaixo do resultado | resultado só depois de ~1000px | Buscar em y≈1100, fora da dobra | Buscar ainda fora da dobra | ok, valores longos cabem no resultado visto |

#### Ferramentas de venda

| Tela | Vazios (1366 · 1920) | Quebra em 375 | Quebra em 1366 | Quebra em 1920 | Conteúdo extremo |
|---|---|---|---|---|---|
| `/mockup-generator` | — · formulário e prévia largos, sem coluna morta | barra de cliente/desfazer/Meus mockups cortada à direita | linha das etapas desalinhada dos círculos; robô flutuante sobre a prévia | linha das etapas desalinhada (285 contra 193px) | sem alteração: nomes longos não entram nesta etapa |
| `/mockups/historico` | 2/3 da faixa do cartão Total; metade do cartão de busca · ~1050px à direita do cartão Total | 5 de 8 colunas só com rolagem lateral; FAB sobre Cliente | 1 linha visível; FAB rente à lixeira | 6 linhas visíveis | linha chega a ~200px porque nome, técnica e posição quebram em 8 linhas |
| `/magic-up` | coluna direita vazia abaixo do resultado (344 contra ~4.080px) · idem, mais larga | cabeçalho esmagado (ícone ~22px), etapas só com números | rótulos em inglês; FAB na borda do resultado | nenhum corte | igual ao normal; a lista só aparece ao buscar |
| `/match` | ~200px na coluna de filtros reservada + painel direito · ~1200×800px à direita | resultado abre abaixo da dobra sem aviso | placeholder e nomes cortados | nenhum corte | todos os nomes cortados em 1 linha; preço 10px ao lado do código |
| `/montar-kit` | — · — | tour com botão fechar de 52px e contorno grosso | tour cobre a página; botão principal em y≈742; FAB por cima do fundo escurecido | — | igual ao normal |
| `/meus-kits` | 2/3 da faixa do kit em destaque · idem | 4 indicadores empilhados (~430px); FAB sobre "Prontos" | ações do cartão saem da tela (até 1392px); FAB sobre grade/lista | nenhum corte | grupo de ações vai a 1463px com valor grande |
| `/raio-x` | painel tracejado de ~670×560 com pouco conteúdo · painel tracejado mais alto que a tela | caixas de categoria infladas a 44px; ação principal abaixo dos filtros | 2 áreas de envio; FAB na borda do painel | nenhum corte | nomes de categoria cortados com contagem |
| `/simulador` | área de resultados de 520px vazia até buscar · etapas em 312–1864 e conteúdo em 512–1664 | bloco Quantidade cortado (440px); etapas "Produ/Espec/Compa" | "Escolha o Produto" repetido | larguras desalinhadas entre etapas e conteúdo | selos "9876543un" e títulos de rascunho cortados |
| `/simulador-frete` | abaixo de Itens (y 475 a 768) · abaixo de Itens (y 475 a 1000) | FAB sobre CEP de destino | cotação em 5 colunas de 42px, ilegível | idem: 5 colunas de 42px | igual ao normal |
| `/simulador-precos` | — · ~460px abaixo do cartão | nomes das etapas ocultos | FAB encosta no campo | etapas esticadas em ~1500px | igual ao normal |
| `/magazine` | ~870px na segunda linha da barra de filtros · — | filtros em 7 linhas; 5º indicador órfão | selo sobre a capa; FAB sobre data e botão da 4ª revista | selo sobre a capa; FAB sobre cartão | "1.185.185…" e "Visualizações tot…" cortados; título em 1 linha com dica |
| `/magazine/templates` | linha só com Voltar; linha só com ordenação · — | filtros em 5 linhas | "Usar template" cortado em todos os cartões; FAB sobre cartão | "Ordem recomendada" cortado no seletor | não verificado (sem captura) |
| `/magazine/a007e140-0000-4000-8000-000000000001` | ~600px à direita do título · coluna do meio muito mais alta que as laterais | etapas cortadas sem indicar rolagem; botões em 5 linhas | topo em 3–4 linhas; número da etapa ativa branco no branco (E010); ícone de ~7px | nenhum corte | título em 2 linhas com o ícone sozinho em cima |
| `/magazine/a007e140-0000-4000-8000-000000000001/print` | — · faixas cinza ao lado da folha | botão invisível | botão atrás do cabeçalho; FAB sobre a capa | botão atrás do cabeçalho | não verificado (sem captura) |
| `/admin/temas` | — · 1 vaga na última fileira | descrições cortadas | descrição do 10º tema cortada; FAB sobre o controle deslizante | FAB na borda do controle | não verificado (sem captura) |
| `/dropbox` | ~280px abaixo do cartão · ~590px abaixo do cartão | — | — | — | não verificado (sem captura) |
| `/simulacao` | — · ~380px abaixo dos cartões | botões e abas sobrepostos | 2 cartões brancos com texto invisível | idem | não verificado (sem captura) |
| `/external-db-test` | — · nenhum relevante | selo e título quebram em 2 linhas; ícones encolhem | selo "Conectado (10 registros)" em 2 linhas | — | não verificado (sem captura) |

#### Clientes, BI, acesso e páginas públicas

| Tela | Vazios (1366 · 1920) | Quebra em 375 | Quebra em 1366 | Quebra em 1920 | Conteúdo extremo |
|---|---|---|---|---|---|
| `/dashboard` | coluna vazia (~240px) ao lado das ações rápidas; ~70px antes do título (E060) · coluna vazia maior (~390px) ao lado das ações rápidas | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); "Catálogo" sozinho na 2ª linha | rótulos das ações cortados; conteúdo a 1px da borda (E049) | conteúdo a 1px da borda | não verificado |
| `/clientes` | meio da linha vazio entre nome e selo; ~70px antes do título (E060) · ~1.100px vazios no meio de cada linha | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); CNPJ cortado em "12.", nome e texto de exemplo da busca cortados (E099) | 5 clientes inteiros por tela (E091) | igual a 1366, mais esticado | nome de 80 letras cortado com reticências, sem dica |
| `/clientes/a00bff50-0000-4000-8000-000000000001` | meio da linha de produto vazio · ~1.000px vazios entre produto e valor | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); nome cortado em 18 letras; produto reduzido a "Kit …" e valor sobre a quantidade no caso extremo | nome longo cortado em 1 linha (backlog) | — | em 375: valor de 9 dígitos encosta em "9876543 un" |
| `/inteligencia-comercial` | — · — | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); faixa de períodos cortada em "150…" sem indicar que rola | 178 textos de 9–10px; valores a 14px (E083) | valores continuam a 14px em cartões de ~290px | nomes cortados com reticências; valores cabem |
| `/ferramentas/bi` | sem cliente: metade de baixo vazia; com cliente: buracos nas grades de 5 produtos · sem cliente: metade de baixo vazia | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); texto do botão principal passa da borda; caminho em 2 linhas (backlog); 11.852px de altura | texto do botão principal passa da borda (E022); coluna DEZ do mapa de calor encosta na borda; 6.895px | não verificado com cliente escolhido | a captura extrema só mostra a tela sem cliente |
| `/ferramentas/bi/comparar` | caixa vazia de 320px pedindo cliente · metade de baixo vazia | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); caminho em 2 linhas | — | — | não verificado com clientes escolhidos |
| `/ferramentas/cobertura` | tabela só começa em y=573 · barra de ~1.530px de largura | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); títulos da tabela grudados ("MóduloRota"); 0 linhas visíveis (começa em y=743) | poucas linhas visíveis | — | não verificado |
| `/tendencias` | — · — | cabeçalho com sino cortado e menu do usuário fora da tela (E041); dois botões "+" (E028); período "Últimos …"; tour cortado pela barra inferior (backlog) | período "Últimos …" (E023); "+" sobre o tour | período "Últimos …"; "+" sobre o tour | nomes longos com reticências; valores cabem |
| `/login` | metade esquerda é propaganda; o cartão de entrada tem 355px · laterais vazias em volta do cartão de 355px | formulário só em y=1144 (E005); ícones sobre "+20.000", "Fornecedores", "Filtros" | página passa 39px da tela (807 em 768); "OU" antes das opções (backlog) | — | não se aplica |
| `/reset-password` | — · cartão central com o resto vazio (esperado em tela de acesso) | — | vão de ~40px entre os dois campos por espaço reservado sempre presente (linhas 244-246) | — | não se aplica |
| `/forgot-password-confirmation` | — · cartão central com o resto vazio (esperado) | — | 836px de altura: o segundo botão sai da tela de 768 | — | não se aplica |
| `/auth/callback` | cartão central com o resto vazio (esperado) · não verificado | — | — | não verificado | não se aplica |
| `/unauthorized` | cartão central com o resto vazio (esperado) · cartão central com o resto vazio (esperado) | — | selo "Não Autenticado · 401" a 10px | — | não se aplica |
| `/termos` | — · laterais vazias (coluna de leitura, esperado) | — | estrelas atrás das letras; linhas de ~105 letras | idem 1366 | não se aplica |
| `/privacidade` | — · laterais vazias (coluna de leitura, esperado) | — | estrelas atrás das letras | idem 1366 | não se aplica |
| `/revista-publica/item-0` | — · não verificado com a revista aberta | 8 botões em 4 linhas antes da capa (backlog) | só 39% da página visível; "Próxima" no fim de 1.805px (backlog) | não verificado com a revista aberta | a captura extrema mostra só o carregamento |
| `/r/item-0` | mensagem central com o resto vazio · idem | — | — | — | não verificado |
| `/aprovar/item-0` | — · ~600px vazios em cada lado (coluna de leitura) | nomes dos itens cortados (E021); número do orçamento quebra em 2 linhas | cartões desalinhados em 24px; validade um dia a menos (E006) | link inválido: mensagem no topo e ~85% vazio | não verificado (render próprio com nome de 74 letras: cortado) |
| `/aprovacao/item-0` | — · ~600px vazios em cada lado (coluna de leitura) | nome do item em 8 linhas (E035) | total só depois de toda a lista | link inválido: mensagem no topo e ~85% vazio | não verificado (render próprio com nome de 74 letras: 8 linhas em 375) |
| `/magazine/print` | — · não verificado com a revista aberta | botão fixo cobre 70% da largura da capa | — | não verificado com a revista aberta | não verificado |
| `/rota-inexistente` | conteúdo central com o resto vazio (esperado) · conteúdo central com o resto vazio (esperado) | — | texto do botão azul sobre azul (E009) | idem 1366 | não se aplica |

#### Administração A

| Tela | Vazios (1366 · 1920) | Quebra em 375 | Quebra em 1366 | Quebra em 1920 | Conteúdo extremo |
|---|---|---|---|---|---|
| `/admin/usuarios` | — · — | aviso e 5 cartões empilhados empurram a lista; botão flutuante sobre cartão | 0 linhas visíveis (1ª linha em y=726) | cabeçalhos Role e Cargo (DP) trocados | contador 240 vaza do círculo de 20px; e-mail longo empurra Criado em e Ações para fora da área visível |
| `/admin/usuarios/promover` | metade direita vazia sem agentes · cerca de 560px livres abaixo dos cartões | — | coluna "O que muda" estreita quebra frases em 4 linhas | — | não verificado |
| `/admin/vinculos-vendedor-crm` | cerca de 80px abaixo da tabela vazia · cerca de 495px abaixo da tabela vazia | — | botão "+" flutuante cobre a última coluna (x 1286–1342); ícone de alerta sozinho em uma linha | — | não verificado |
| `/admin/limites-desconto` | coluna direita vazia ao longo de 7.400px · igual a 1366: 1/3 da largura vazio | Voltar vaza da borda e ícone é esmagado | — | — | não verificado |
| `/admin/rls-denials` | — · — | descrição com 1 palavra por linha e botão Segurança cortado | 0 eventos visíveis (1º em y=887) | — | não verificado |
| `/admin/auditoria-propriedade` | — · não verificado | não verificado | título em 3 linhas porque 5 botões não quebram; ícone encolhido (visto no print vazio) | não verificado | não verificado |
| `/admin/cadastros` | — · — | só 2 abas e meia cabem | abas saem 551px da tela; 1 linha visível; botão "+" flutuante cobre a última coluna (x 1286–1342) | abas encostam na borda direita (x=1917) | preço quebra em 2 linhas e "R$ 123456789" sem separador |
| `/admin/colaboradores` | cerca de 250px abaixo da tabela vazia · cerca de 565px abaixo da tabela vazia | — | — | — | não verificado |
| `/admin/produtos-sem-foto` | — · — | página de 10.506px sem paginação | botões empilhados, linha de 106px, 2 linhas visíveis; SKU quebra; botão "+" flutuante cobre a última coluna (x 1286–1342) | — | não verificado |
| `/admin/tags-automaticas` | — · — | "Nova regra" sai da tela; selo em 5 linhas | texto diz "botão ao lado", mas os botões caem para baixo | — | não verificado |
| `/admin/grupos-similares` | — · — | tabela rola para o lado | 4 linhas visíveis; botão "+" flutuante cobre a última coluna (x 1286–1342) | — | não verificado |
| `/admin/faqs` | — · — | página de 5.689px sem paginação | lupa desalinhada 4px; botão "+" flutuante cobre a última coluna (x 1286–1342) | — | não verificado |
| `/admin/descontinuados` | — · — | botão flutuante sobre conteúdo | botão flutuante cobre o botão de busca; tabela de medidas só em y=1068 | — | não verificado |
| `/admin/cadastros/produto/a00ae78b-0000-4000-8000-000000000001` | — · — | nome em 10 linhas; abas Editar/Histórico fora da tela | nome do produto em 14px cinza; textos de 10px | igual a 1366 | não verificado |
| `/admin/frete` | laterais de cerca de 200px (conteúdo de 715px) · laterais de cerca de 475px | aba "Cadastro incompleto" cortada | Salvar abaixo da dobra (página de 1.139px) | — | não verificado |
| `/admin/permissoes` | laterais de cerca de 100px · laterais de cerca de 385px | Nova Permissão sai do cartão; código quebrado no selo | 5 linhas visíveis; código quebra no selo | código ainda quebra em 2 linhas | não verificado |
| `/admin/roles` | laterais de cerca de 100px · laterais de cerca de 385px | botão disputa linha com o título | 5 linhas visíveis | — | não verificado |
| `/admin/role-permissoes` | — · laterais de cerca de 255px | "Desmarcar Todas" cortado; título atrás da barra | tabela de comparação repete a lista em y=1106; botão "+" flutuante cobre a última coluna (x 1286–1342) | — | não verificado |
| `/admin/video-variantes` | — · — | Novo Vínculo sai da borda | códigos de 36 letras em 2 linhas; 1 linha visível | 6 linhas visíveis | não verificado |
| `/admin/kit-templates` | — · — | "Novo template" vaza do botão | 24 nomes cortados; 6 kits visíveis | nomes ainda cortados | não verificado |
| `/admin/kit-templates/metricas` | — · — | tabela rola para o lado | 6 linhas visíveis; nome recuado 16px do cabeçalho | — | não verificado |
| `/admin/embalagens` | — · — | página de 10.465px sem paginação | 1 linha visível (início em y=634); botão "+" flutuante cobre a última coluna (x 1286–1342) | título do cartão 8px fora do alinhamento da tabela | não verificado |
| `/admin/embalagens/ferramentas` | — · — | "Calcular compatibilidades" sai do cartão | botão "+" flutuante cobre a última coluna (x 1286–1342) | — | não verificado |
| `/admin/uso-do-catalogo` | cartões vazios com 1 linha · igual a 1366 | — | título do cartão 8px fora do alinhamento | — | não verificado |
| `/admin/datas-comemorativas` | — · laterais de cerca de 250px (limite de 1.200px) | nome em 6 linhas; lixeira fora da tela (até x=403) | botão "+" flutuante cobre a última coluna (x 1286–1342) | — | não verificado |
| `/admin/aprovacoes-desconto` | cerca de 200px (print vazio) · não verificado | não verificado | nenhum no print vazio | não verificado | print abriu a tela de erro; não avaliado |
| `/admin/aprovacoes-desconto/a00cf6c5-0000-4000-8000-000000000001` | quase toda a área em "não encontrada" · não verificado | não verificado | "Solicitação não encontrada" sem título nem explicação | não verificado | não verificado |
| `/admin/alertas` | cerca de 385px · cerca de 700px | Atualizar vaza da borda | — | — | com dados extremos a lista veio vazia; não avaliado |
| `/admin/experiencia-usuario` | cerca de 490px · cerca de 820px | área em branco | área em branco abaixo de y=277 | área em branco abaixo de y=257 | não verificado |
| `/admin/seo-catalogo` | cerca de 270px · cerca de 580px | — | — | — | não verificado |
| `/admin/plano-compra-ruptura` | cerca de 265px · cerca de 580px | — | — | — | não verificado |
| `/admin/novidades-pipeline` | — · cerca de 305px | — | texto do campo cortado "código do forne"; campo de 44px ao lado de botões de 36px | texto do campo ainda cortado | não verificado |
| `/admin/saude-fiscal` | — · — | tabela rola para o lado | 1 linha visível; "À venda" em 2 linhas; texto do campo cortado; botão "+" flutuante cobre a última coluna (x 1286–1342) | texto do campo ainda cortado | não verificado |
| `/admin/promessas-fornecedor` | — · — | tabela rola para o lado | tabela até x=1419; 0 linhas visíveis; texto do campo cortado | texto do campo ainda cortado; botão flutuante sobre Cadastro | não verificado |
| `/admin/curva-abc` | — · — | tabela rola para o lado | 4 linhas visíveis (76px cada); "5.00%" com ponto; botão "+" flutuante cobre a última coluna (x 1286–1342) | 8 linhas visíveis | não verificado |

#### Administração B

| Tela | Vazios (1366 · 1920) | Quebra em 375 | Quebra em 1366 | Quebra em 1920 | Conteúdo extremo |
|---|---|---|---|---|---|
| `/admin/fila-imagens-asia` | com resposta vazia o conteúdo termina em y=217 de 768 · idem, título em uma faixa centralizada de 1280px | — | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/categoria-a-revisar` | — · nenhum pelas medidas (print 1920 não aberto) | — | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/dados-backend` | painel direito é uma caixa de 85px com ~470px vazios abaixo · painel direito vazio de ~910px de largura | ícone do título encolhe para ~8px | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/seguranca` | cartões MFA e Alertas com ~240px de altura para ~80px de conteúdo · mesmos cartões esticados | abas em 3 linhas | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/seguranca-acesso` | cartão "Saúde do Hardening" com ~3 linhas vazias · nenhum pelas medidas (print 1920 não aberto) | título cai para ~118px e "Atualizar" sai da tela | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/seguranca/chaves` | — · — | abas saem da tela e "Voltar a Segurança" cobre o subtítulo | barra de abas vai até x=1617 (251px fora) | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/seguranca/exemplos-challenge` | — · nenhum pelas medidas (print 1920 não aberto) | abas passam da borda | código cortado na horizontal dentro do cartão, com rolagem própria | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/seguranca/migracao-papeis` | — · nenhum pelas medidas (print 1920 não aberto) | "Voltar a Segurança" cobre o título | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/prompts-ia` | — · nenhum pelas medidas (print 1920 não aberto) | "Prompt por Técnica" passa da borda | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/validade-precos` | cartão "Padrão Global" com mais de 290px vazios · mesmo cartão esticado por toda a altura da tabela | cartões passam da borda (conteúdo até x=498) | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/badges-inteligencia` | — · conteúdo de 720px no centro de 1656px | nome técnico mv_product_intelligence... passa do cartão | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/telemetria` | — · nenhum pelas medidas (print 1920 não aberto) | CSV, PDF, Limpar e Atualizar saem da tela | 5 botões encostam no subtítulo, que quebra em 2 linhas | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/diagnosticos` | — · nenhum pelas medidas (print 1920 não aberto) | ícone do título encolhe | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/ema-health` | no vazio, conteúdo termina em y=475 · nenhum pelas medidas (print 1920 não aberto) | "Atualizar" passa do botão; mensagem de erro se divide em 3 colunas e sai do cartão (l.107-110) | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/v4-callbacks` | — · nenhum pelas medidas (print 1920 não aberto) | "Exportar CSV" cortado | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/design-tokens` | — · nenhum pelas medidas (print 1920 não aberto) | — | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/client-performance` | — · nenhum pelas medidas (print 1920 não aberto) | — | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/rate-limit` | — · nenhum pelas medidas (print 1920 não aberto) | "Atualizar" encosta na borda do botão | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/workflows` | — · nenhum pelas medidas (print 1920 não aberto) | — | nome e descrição cortados em ~236px com ~390px livres | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/login-attempts` | — · — | — | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/sessoes` | — · — | — | data quebra em 2 linhas; botão flutuante "+" cobre "Revogar" | botão flutuante "+" cobre "Revogar" na 7ª linha | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/external-db` | — · nenhum pelas medidas (print 1920 não aberto) | "Comparar agora" e "Atualizar" saem da tela; nomes de tabela passam do cartão | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/consumo-ia` | — · nenhum pelas medidas (print 1920 não aberto) | custo "$42750.0000" passa do cartão | rótulos da pizza cortados dos dois lados | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/conexoes` | — · — | pontos da linha do tempo inflados cobrem datas; 160 alvos menores que 24px | cabeçalho vai até x=1492; último cartão de incidente cortado | aviso cobre indicadores e o botão "+" | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/conexoes/status` | — · nenhum pelas medidas (print 1920 não aberto) | "Atualizar" passa do botão | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/status` | — · coluna de 768px no centro de 1656px | — | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/rbac-rotas` | — · nenhum pelas medidas (print 1920 não aberto) | — | tabela vai até x=1813 e filtros mostram "Todos os…" iguais | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/storage-test` | não verificado · não verificado | não verificado | não verificado | não verificado | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/qa` | — · nenhum pelas medidas (print 1920 não aberto) | — | — | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/qa/sidebar` | — · nenhum pelas medidas (print 1920 não aberto) | — | "COLLAPSE" cortado; amostra clara ilegível no tema escuro (contraste 1,03:1) | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/audit-suite` | — · coluna de 896px no centro de 1656px | texto do botão passa da borda e o ícone vira uma barra | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/observabilidade` | — · nenhum pelas medidas (print 1920 não aberto) | — | nome dos interruptores invisível (1,05:1) | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/infra-ops` | — · nenhum pelas medidas (print 1920 não aberto) | "Atualizar" passa do botão | seletor "30 dias" ilegível | nenhum pelas medidas (print 1920 não aberto) | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/cloudflare-images` | — · não verificado | não verificado (a tela falhou com os dados simulados) | nenhum no estado vazio | não verificado | não verificado (captura de texto extremo não foi gerada para esta tela) |
| `/admin/saude-banco` | conteúdo termina em y=185: ~580px em branco · ~890px em branco | — | — | — | não verificado (captura de texto extremo não foi gerada para esta tela) |

## 5. Percurso das tarefas

### 5.1 Passo a passo

#### Orçamentos, CRM e carrinhos

Perguntas: 1 sabe o que fazer? · 2 enxerga onde clicar? · 3 entende o controle? · 4 vê que deu certo?

##### T1. Achar o orçamento de um cliente e abrir
1. Abrir /orcamentos e buscar. 1366: 1 sim · 2 sim · 3 sim · 4 sim (contador). 375: 2 NÃO, a busca tem espaço para 2 letras (E029).
2. Reconhecer a linha certa. 1 sim · 2 NÃO, Status cortado e Nº fora da tela (E042, E043) · 3 sim · 4 —.
3. Clicar na linha. 1 sim · 2 sim (cursor e fundo ao passar) · 3 sim · 4 sim, abre o detalhe.

##### T2. Criar um orçamento novo
1. Achar o botão. 1 sim · 2 NÃO, círculo '+' sem texto entre outros círculos iguais (E085) · 3 NÃO sem passar o mouse · 4 sim.
2. Escolher empresa e contato. 1 NÃO, a tela já abre em vermelho (E095) · 2 sim · 3 NÃO, 'Buscar empresa p' cortado (E086) · 4 sim.
3. Preencher condições. 1 sim · 2 sim · 3 NÃO, 'Prazo | Entrega' e dois blocos iguais de Prazo de produção (backlog, E030) · 4 sim (vermelho some).
4. Adicionar produtos. 1 NÃO, o texto manda para uma 'coluna ao lado' que não existe (backlog) · 2 sim ('+ Produto') · 3 sim · 4 sim.
5. Criar. 1 sim · 2 NÃO enquanto desligado, o motivo está atrás do triângulo (E095) · 3 sim · 4 não verificado.

##### T3. Editar itens e desconto de um orçamento
1. Chegar em Editar pelo detalhe. 1 sim · 2 NÃO, está em '…' (backlog) · 3 sim · 4 sim.
2. Mudar um item. 1 sim · 2 NÃO, 0 itens visíveis a 1366 (E014) · 3 NÃO, ícones de 8px · 4 NÃO, o Total está cortado na dobra (E014).
3. Dar desconto. 1 sim · 2 sim · 3 NÃO, dois avisos 'Aparente' com valores opostos (ver fora de escopo) · 4 parcial.
4. Se o orçamento não carregar: 1 NÃO, aparece um formulário vazio (E110).

##### T4. Conferir e enviar o orçamento ao cliente
1. Ver o valor. 1 sim · 2 NÃO, total fora da 1ª tela (E096).
2. Enviar ou gerar PDF. 1366: 2 parcial, só 'Preview' (backlog) · 3 NÃO, em inglês. 375: 2 NÃO, WhatsApp e PDF atrás do menu (E044); tabela de itens ilegível (E047).

##### T5. Transformar um carrinho em orçamento
1. Achar o carrinho. 1 sim · 2 sim · 3 sim · 4 sim. Menu ⋮ some com valor alto (E048).
2. Conferir itens e total. 1 sim · 2 NÃO, abas em dobro, 1 item por tela e nenhum total no computador (E015, E097, E078).
3. Gerar orçamento. 1366: 2 NÃO, dentro de '…' (E078). 375: 2 NÃO, atrás do menu inferior (E044).

##### T6. Dar baixa nos follow-ups do dia
1. Ver os atrasados. 1 sim · 2 sim (375: NÃO, começam em y≈660, E100) · 3 sim · 4 —.
2. Concluir. 1 sim · 2 sim · 3 sim · 4 sim, há aviso de sucesso.
3. Excluir. 1 sim · 2 sim · 3 NÃO, parece reversível e não é (E128) · 4 sim, só o aviso.

##### T7. Mover um orçamento no funil
1. Achar o cartão. 1 sim · 2 parcial, 3,4 de 7 etapas (backlog).
2. Arrastar para a etapa. 1 sim · 2 NÃO, etapas à direita não aparecem · 3 sim · 4 NÃO quando a etapa está vazia (E123; lido no código, não testado).

##### T8. Ver o desempenho dos orçamentos
1. Abrir o Dashboard. com dados: 1 NÃO · 2 NÃO · 3 NÃO · 4 NÃO, a tela cai em 'Falha no Módulo' (E013). Sem dados: 1 a 4 sim, mas os blocos de ícone pesam mais que os números (backlog).

#### Catálogo

Perguntas: (1) sabe o que fazer? (2) enxerga onde clicar? (3) entende o controle? (4) vê que deu certo?

**1. Achar um produto pelo nome** (`/`)
- Passos: abrir o catálogo, digitar na busca, abrir o card.
- 1 sim. 2 sim, a busca está no topo. 3 parcial: dois relógios iguais ao lado da busca. 4 parcial: o resultado começa em y≈640 de 768, atrás dos destaques (backlog).

**2. Filtrar por cor, preço e estoque** (`/filtros`)
- Passos: abrir seções do painel, marcar, ler o resultado, selecionar vários.
- 1 sim. 2 não: "Selecionar" e "Layout" fora da tela em 1366; no celular o próprio "Filtros" some (E003). 3 parcial: "Reset" em inglês (backlog). 4 não: cards de 96px não deixam ler nome e preço (E040, E033).

**3. Conferir preço, medidas e estoque e pôr no orçamento** (`/produto/:id`)
- Passos: ler nome e preço, escolher cor, ver medidas, clicar em Orçamento.
- 1 sim. 2 não: os botões ficam abaixo da dobra em 1366 (E090). 3 parcial: Carrinho e Orçamento têm o mesmo peso. 4 parcial: medidas cortadas (E034); o retorno após adicionar não foi verificado.

**4. Ver quanto há em estoque de uma cor** (`/estoque`)
- Passos: abrir, buscar, ler a linha.
- 1 não: a tela abre com "Risco por Nível (EMA)" (E077, backlog). 2 não: busca com ~80px (E020). 3 não no celular: três botões sem nome. 4 não: 0 linhas visíveis e números à esquerda (E087, E143).

**5. Achar produto que caiba no orçamento do cliente** (`/busca-preco`)
- Passos: quantidade, faixa de preço, Buscar, abrir o produto.
- 1 sim. 2 não: Buscar em y≈1100 (E081). 3 não: só uma alça na faixa (E066) e chave que contradiz a técnica (E116). 4 não: o resultado não abre (E079) e falha parece "nenhum produto" (E106).

**6. Ver o que chegou e o que voltou** (`/novidades`, `/reposicao`)
- Passos: abrir, ler cards, abrir ou selecionar.
- 1 sim. 2 não em Novidades: a grade abre vazia em 1366 (E002). 3 sim. 4 não em Reposição: preço "R$ …" (E004, E032). No celular a lista vem depois dos painéis (E140).

**7. Montar oferta para uma data** (`/calendario-comemorativo`)
- Passos: achar a data, clicar, ver os produtos.
- 1 sim, o subtítulo explica. 2 não: o nome da data está cortado (E019). 3 sim. 4 parcial: o painel abre acima dos meses, sem levar a tela até ele.

**8. Reusar uma lista ou coleção para um cliente** (`/favoritos`, `/colecoes`, `/colecoes/:id`)
- Passos: abrir a lista, conferir itens, apresentar ou gerar orçamento.
- 1 não enquanto carrega: diz que não há favoritos (E105). 2 parcial: produtos em y=609 (backlog) e menu da lista invisível (E124). 3 sim. 4 sim ao remover um favorito, que oferece desfazer. No celular "Apresentar" sai cortado (E018).

#### Ferramentas de venda

Perguntas: 1 sabe o que fazer · 2 vê onde clicar · 3 entende o controle · 4 vê que deu certo. A resposta 4 foi avaliada pelo código, porque os prints são de telas paradas.

##### 1. Gerar um mockup para um cliente (/mockup-generator)
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Escolher a empresa | não | sim | sim | sim | A dica do celular e o painel direito pedem produto; o passo 1 é empresa (backlog) |
| Escolher produto e técnica | sim | sim | sim | sim | — |
| Enviar o logo e posicionar | sim | não (375) | sim | sim | Desfazer/refazer e cliente cortados à direita no celular (E036) |
| Gerar | sim | sim | sim | sim | — |

##### 2. Reencontrar e baixar um mockup (/mockups/historico)
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Achar o item | sim | não | sim | não | 1 linha visível a 1366 (E092); falha aparece como "nenhum mockup" (E107) |
| Baixar | sim | não (375) | não | sim | Ações fora da tela no celular (backlog); ícone chamado "Download" que só abre a imagem em outra aba |
| Excluir | sim | sim | não | sim | O diálogo não diz qual mockup será apagado (backlog) |

##### 3. Montar e reabrir um kit (/montar-kit, /meus-kits)
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Começar | não | não | sim | sim | Tour cobre a tela e ensina a começar pela caixa; a tela recomenda os itens (backlog) |
| Achar o kit salvo | sim | não | não | sim | Primeiro kit em y≈684 (E093); bolinhas de cor sem legenda visível |
| Continuar ou excluir | sim | não | sim | sim | Lixeira fora da tela nos rascunhos da última coluna (E025) |

##### 4. Cotar o frete de um pedido (/simulador-frete)
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Adicionar produtos | sim | sim | sim | sim | — |
| Informar CEP | não | sim | não | não | CEP de destino pedido duas vezes; o primeiro não preenche o segundo |
| Cotar | não | não | não | não | "Disponível em breve" acima do formulário (backlog); campos de 42px ilegíveis (E007) |

##### 5. Simular a personalização e virar orçamento (/simulador)
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Definir quantidade | sim | não (375) | sim | não (375) | Campo de quantidade fora da tela (E026) |
| Buscar o produto | sim | sim | sim | não (375) | Resultados em 3 colunas fixas (backlog, só código) |
| Avançar etapas | sim | sim | não (375) | sim | "Produ / Espec / Compa" (backlog) |

##### 6. Montar uma revista e gerar o PDF (/magazine → editor → impressão)
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Escolher o modelo | sim | não | sim | sim | "Usar template" cortado (E024) |
| Editar | sim | sim | sim | sim | Prévia começa a 68% da altura (backlog), mas o salvamento é bem sinalizado |
| Gerar o PDF | não | não | não | não | Botão atrás do cabeçalho (E008) |

##### 7. Encontrar produto por foto ou por semelhança (/raio-x, /match)
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Enviar a foto | sim | não | não | sim | Duas áreas para a mesma foto e o termo "Scanner" (E089) |
| Escolher o produto de partida | sim | sim | sim | não (375) | Resultado abre abaixo da dobra (backlog) |
| Ajustar o resultado | sim | sim | não | sim | "Score mínimo", "matches" e "pts" sem explicação |

#### Clientes, BI, acesso e páginas públicas

Perguntas: 1 sabe o que fazer? · 2 enxerga onde clicar? · 3 entende o controle? · 4 vê que deu certo?

**1. Entrar no sistema (/login)**
1. Abrir a página — 1 sim no computador; **não no celular**: o formulário começa em y=1144, abaixo da propaganda (E005).
2. Escolher Google ou senha — 2 sim · 3 **não**: "OU" aparece antes das duas opções (backlog).
3. Entrar — 3 sim · 4 sim no computador; **não no celular** se o Google falhar: o aviso fica em y≈1498.

**2. Achar um cliente e ver o que compra (/clientes → /clientes/:id)**
1. Chegar à lista — 2 **não**: Clientes não está no menu lateral (proposta).
2. Buscar — 1 sim · 4 **não**: o contador segue "200 clientes cadastrados" (E101).
3. Reconhecer o cliente — 2 **não**: 5 por tela, nome e CNPJ cortados no celular (E091, E099).
4. Ler a ficha — 1 sim · 4 **não**: caminho "#a00bff50...", nome cortado (E126, backlog).
5. Voltar para o próximo — 4 **não**: a busca se perde (E131).

**3. Preparar oferta com o BI (/ferramentas/bi)**
1. Escolher o cliente — 1 sim · 2 sim.
2. Ler a situação — 1 **não**: o tour escurece e rola a tela (backlog); 3 **não**: "Health Score", "GAP", "Share-of-wallet" (backlog).
3. Encontrar o que oferecer — 2 **não**: quatro títulos de 48px disputam a atenção em 6.895px (E057).
4. Criar o orçamento — 2 **parcial**: o texto do botão passa da borda (E022) · 4 não verificado (diálogo não aberto).

**4. Ver o que está em alta (/tendencias, /inteligencia-comercial)**
1. Conferir o período — 3 **não**: "Últimos …" (E023).
2. Ler os números — 2 **não** em Inteligência: valores a 14px (E083).
3. Fechar o tour — 2 **não**: "+" e barra inferior por cima (backlog).
4. Trocar filtro — 4 sim: os dados recarregam; a URL guarda período e aba só em Tendências.

**5. Começar o dia pelo painel (/dashboard)**
1. Ver pendências — 1 sim · 2 sim, embora coladas na borda (E049).
2. Abrir pendentes — 4 **não**: cai na lista completa (E082).
3. Conferir minhas propostas — 4 **não** durante a carga: diz "Nenhuma proposta" (E104).
4. Conta nova — 1 **não**: riscos vazios no lugar dos blocos (backlog).

**6. Cliente confere e responde o orçamento (/aprovar, /aprovacao)**
1. Abrir o link — 1 sim; em falha, **não**: mensagem no topo, sem botão (E112).
2. Conferir itens — 2 **não** no celular: nome cortado ou em 8 linhas (E021, E035).
3. Conferir validade — 4 **não**: um dia a menos em /aprovar (E006).
4. Responder — 2 **não** em /aprovar: a instrução é um texto cinza, sem botão (proposta).

**7. Cliente folheia a revista (/revista-publica)**
1. Ver a capa — 1 **não** em 1366: só 39% da página aparece (backlog); no celular, 4 linhas de botões antes (backlog).
2. Virar a página — 2 **não**: "Próxima" no fim da rolagem; setas do teclado e toque funcionam no código.
3. Baixar ou compartilhar — 2 sim · 3 **parcial**: oito botões do mesmo peso.

**8. Recuperar a senha (/reset-password)**
1. Entender a tela — 1 sim · 3 **parcial**: "nova chave de acesso".
2. Digitar e confirmar — 2 sim · 4 sim.
3. Link vencido — 1 **não**: "Solicitar novo link" só volta ao login (ResetPassword.tsx:153-158).

#### Administração A

Perguntas da Fase 2: 1) sei onde estou? 2) acho o que procuro? 3) sei o que clicar? 4) sei se deu certo?

##### 1. Editar um usuário ou mudar o nível de acesso — /admin/usuarios
1. Abrir a tela. Onde estou: sim (h1 30px), embora o caminho diga "Usuarios".
2. Achar a pessoa. Não: 0 linhas visíveis em 1366; aviso de 90px, 5 cartões de 112px, abas e segundo título vêm antes (E094).
3. Ler o nível atual. Não: o selo do nível está sob "Cargo (DP)" (E017).
4. Clicar em "Alterar Role". Em parte: termo em inglês (backlog).
5. Deu certo: não avaliado no print; a exclusão pede confirmação com o nome.

##### 2. Editar um produto — /admin/cadastros → /admin/cadastros/produto/:id
1. Abrir Cadastros. Onde estou: sim.
2. Achar o produto: busca visível, mas só 1 linha cabe em 1366.
3. Clicar em editar. Não: coluna Ações parece vazia (E124). Clicar na linha funciona, sem nenhum sinal disso.
4. Na edição, onde estou? Não: nome em 14px cinza, sem título visível (backlog).
5. Salvar: botão visível no topo. Deu certo: aviso "Produto atualizado com sucesso" (código).

##### 3. Corrigir a qualidade do cadastro — /admin/cadastros, aba Qualidade
1. Achar a aba. Não em 1366: ela começa fora da tela (E016).
2. Abrir a aba. Não: o endereço muda, mas a tela volta para Produtos (E001).
3. A tarefa para aqui.

##### 4. Definir o limite de desconto de um vendedor — /admin/limites-desconto
1. Onde estou: sim.
2. Achar o vendedor. Em parte: não há busca e a página tem 7.527px.
3. Saber qual campo mudar. Não: três campos com "%", "% máx." e "R$ aprov." (E080).
4. Salvar: botão por vendedor, desligado até haver mudança. Bom.

##### 5. Decidir um pedido de desconto — /admin/aprovacoes-desconto → detalhe
1. Onde estou: sim no print vazio (h1 20px, menor que nas outras telas).
2. Achar o pedido: filtros claros, com rótulo visível.
3. Aprovar ou recusar: dois botões de peso diferente, bom; recusa em um clique, sem pedir motivo (ver propostas).
4. Voltar para a fila. Não: "Fila de aprovações" leva a Usuários (backlog).
5. Deu certo: aviso "Decisão registrada" (código); o status final aparece como "approved" (backlog).

##### 6. Colocar foto nos produtos sem foto — /admin/produtos-sem-foto
1. Onde estou e por quê: sim; o texto explica bem.
2. Achar o produto: só 2 linhas visíveis em 1366 (backlog).
3. Clicar em "Adicionar foto": claro, mas o botão flutuante cobre a coluna (E046).
4. Voltar para a lista: o filtro de fornecedor se perde (backlog).

##### 7. Corrigir produto que não fatura — /admin/saude-fiscal → cadastro
1. Onde estou: sim.
2. Achar o produto: 1 linha visível em 1366, depois de cartões e parágrafo.
3. Entender o status. Em parte: "À venda" em vermelho parece erro.
4. Abrir cadastro: claro. Ao voltar, a busca se perdeu.

##### 8. Criar ou limpar permissões — /admin/permissoes e /admin/roles
1. Onde estou: em parte; o maior texto é a categoria, com 36px (backlog).
2. Achar a permissão: 5 linhas visíveis e nenhuma busca.
3. Excluir: um clique apaga sem perguntar (E125).
4. Deu certo: só um aviso passageiro; não há desfazer.

#### Administração B

Perguntas: 1 sabe o que fazer? · 2 enxerga onde clicar? · 3 entende o controle? · 4 vê que deu certo?

##### 1. Ver se alguma integração caiu — /admin/conexoes
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Entender o alerta do topo | sim | sim | não | não | "Adiar 1h" com contraste 1,38:1; os dois botões brancos (E068) |
| Filtrar por gravidade | sim | não | sim | não | o filtro ligado é uma pílula branca sem texto (E010) |
| Testar as conexões | não | não | sim | sim | o título só aparece em y≈568 e o aviso cobre parte dos botões; os últimos saem da tela (backlog) |

##### 2. Bloquear ou liberar um IP — /admin/seguranca-acesso
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Achar a aba | não | não | não | sim | 12 abas em 2 linhas, nomes mistos ("Allow/Block IPs"), a certa é a última |
| Adicionar o IP | sim | sim | sim | sim | — |
| Remover o IP | sim | sim | não | não | só uma lixeira, sem confirmação; aviso "Removido" não cita o IP (backlog) |

##### 3. Investigar tentativas de login — /admin/login-attempts
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Ver se há ataque | sim | sim | não | sim | 100% de falha com escudo de "aprovado" (backlog) |
| Achar a pessoa | sim | sim | sim | sim | a lista mostra só 3 linhas por vez (backlog) |
| Ler o motivo | sim | não | sim | não | motivo cortado em 200px, sem dica ao passar o mouse |

##### 4. Desconectar uma pessoa — /admin/sessoes
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Achar a sessão | sim | sim | sim | sim | — |
| Clicar em Revogar | sim | não | sim | sim | o botão flutuante "+" cobre um dos "Revogar"; texto azul apagado sobre fundo escuro |
| Confirmar | sim | sim | sim | sim | bom exemplo: o diálogo cita o e-mail |

##### 5. Criar ou revisar chave de acesso — /admin/seguranca/chaves
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Criar chave | sim | sim | sim | sim | — |
| Abrir "Auditoria CORS" | não | não | sim | sim | aba 251px fora da tela, sem sinal de que existe (backlog) |

##### 6. Ajustar a validade de um preço — /admin/validade-precos
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Mudar o prazo padrão | sim | sim | sim | não verificado | — |
| Achar um produto na lista | não | não | não | sim | só o código de 36 caracteres (backlog) |
| Voltar ao padrão | sim | sim | não | não verificado | "Restaurar" com ícone de lixeira, sem confirmação (backlog) |

##### 7. Ver quem gastou com IA — /admin/consumo-ia
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Escolher o período | sim | sim | sim | sim | — |
| Ver a função mais cara | sim | não | não | sim | nomes cortados na pizza (backlog) |
| Ver a pessoa | sim | não | não | sim | código no lugar do nome (backlog) |

##### 8. Trocar papéis em lote — /admin/seguranca/migracao-papeis
| Passo | 1 | 2 | 3 | 4 | Causa visual do "não" |
|---|---|---|---|---|---|
| Escolher a operação | sim | sim | não | sim | descrição em linguagem de banco ("DELETE user_roles…") |
| Simular | não | sim | não | não | o botão chama "Dry-run" e o retorno é um código de lote |
| Executar | sim | sim | sim | não | aplica sem confirmar; retorno "Batch 1a2b3c4d…" (E111) |

### 5.2 As 10 heurísticas de Nielsen

#### Orçamentos, CRM e carrinhos

1. Estado do sistema: falha. Contador diz '0 negócio(s)' enquanto carrega (src/pages/crm/CrmDealsPage.tsx:207); seção atual 'Início' em carrinhos (E126).
2. Linguagem do usuário: falha. 'Preview', 'Reset', 'Criado (Não Sincronizado)' (src/components/quotes/QuotesStatusChips.tsx:83), 'pp vs mediana'.
3. Controle e liberdade: mista. Desfazer existe na exclusão de orçamento e item; não existe no follow-up (E128).
4. Consistência: falha. 3 cabeçalhos de tabela (E072) e pares Templates/Modelos, Kanban/Funil (backlog).
5. Prevenção de erro: falha. Falha ao carregar abre formulário editável vazio (E110).
6. Reconhecer em vez de lembrar: falha. Círculos sem texto (E085) e menus invisíveis (E124).
7. Eficiência: mista. Atalhos e filtros na URL em /orcamentos; faltam em 3 telas (backlog); poucas linhas por tela (E084).
8. Design minimalista: falha. Abas em dobro (E015), bloco em dobro (E030), números em dobro (E100).
9. Recuperação de erro: falha. Erro e 'crie seu primeiro' juntos (E108); erro visto como vazio (E113); sem tentar novamente (backlog).
10. Ajuda: mista. Há dicas nos campos, mas uma aponta para coluna inexistente (src/components/quotes/QuoteBuilderSummaryItems.tsx:94).

#### Catálogo

1. Estado do sistema — falha: Favoritos mostra vazio durante o carregamento (`src/pages/products/FavoritesPage.tsx:149` não lê isLoading).
2. Linguagem do usuário — falha: "Teletransporte" para voltar (`src/components/common/PersistentBreadcrumbs.tsx:151`) e "EMA" (`src/components/inventory/StockHeroRiskBanner.tsx:180`).
3. Controle e liberdade — misto: favorito removido tem desfazer (`src/hooks/favorites/useFavoriteLists.ts:352`); "Limpar" do comparador não (`src/pages/products/ComparePage.tsx:295`).
4. Consistência — falha: título de 24px em 5 telas e 30px em 7; `/colecoes` sem título principal.
5. Prevenção de erro — falha: excluir coleção não diz qual (`src/pages/collections/CollectionsPage.tsx:488`).
6. Reconhecer em vez de lembrar — falha: menu e caixa de seleção só aparecem com o mouse (`src/components/favorites/FavoriteListsSidebar.tsx:126`).
7. Eficiência — falha: Ctrl+W conflita com fechar a aba (`src/pages/admin/StockDashboardPage.tsx:75`); filtros se perdem ao voltar.
8. Estética mínima — falha: até 8 selos antes da foto do produto; título repetido em Novidades e Reposição.
9. Recuperar de erro — misto: catálogo, filtros, estoque e reposição têm repetir; busca por preço nem avisa (`src/pages/advanced-price-search/useAdvancedPriceSearch.ts:73`).
10. Ajuda — misto: o estoque tem dicas por controle; coleções manda marcar uma caixa que está invisível (`src/pages/collections/CollectionsPage.tsx:302`).

#### Ferramentas de venda

1. Visibilidade do estado: boa no editor de revista (MagazineEditorPage.tsx:410-449); ruim no Match, que diz "nenhum produto" enquanto carrega (ProductSearchPanel.tsx:97).
2. Linguagem do usuário: "Objective/Channel" (MagicUpCampaignPanel.tsx:96), "Score mínimo" (MatchFiltersPanel.tsx:103), "Shazam" (VisualSearchPage.tsx:444).
3. Controle e liberdade: excluir revista tem Desfazer (MagazineListPage.tsx:309-311); excluir rascunho do simulador não tem nem confirmação (SimuladorWizard.tsx:232).
4. Consistência: títulos de 18 a 36px no grupo; "Magazine", "revista" e "Magazines" para a mesma coisa (MagazineListPage.tsx:375, EditorHero.tsx:60).
5. Prevenção de erro: diálogos sem o nome do item (MockupHistoryPage.tsx:349, KitLibraryPage.tsx:750).
6. Reconhecer em vez de lembrar: trilha mostra "#a007e140..." e "Seção atual: Início" (PersistentBreadcrumbs.tsx:102, useCurrentSection.ts:45).
7. Eficiência: filtros e página se perdem ao recarregar (PriceSimulatorPage.tsx:31, MockupHistoryPage.tsx:59).
8. Estética e foco: 1 linha útil no histórico a 1366 (MockupHistoryPage.tsx:175-197); slogan de 30px no Raio X (VisualSearchPage.tsx:856).
9. Ajuda para sair do erro: kits e revistas têm "Tentar novamente"; o Raio X cita variáveis de ambiente (VisualSearchPage.tsx:343).
10. Ajuda e documentação: o tour contradiz a tela (KitOnboardingTour.tsx:15); "Ver tutoriais" e "Como funciona?" abrem o mesmo guia (KitMakerLanding.tsx:248,261).

#### Clientes, BI, acesso e páginas públicas

1. Estado do sistema — falha: "Nenhuma proposta encontrada" durante a carga (src/components/dashboard/MyRecentQuotesWidget.tsx:116).
2. Linguagem do mundo real — falha: "Business Analytic", "Health Score", "Gold" (src/pages/bi/BusinessIntelligencePage.tsx:116; src/components/intelligence/GoldSyncBadge.tsx:76).
3. Controle e liberdade — falha: tour abre sozinho aos 800ms (src/components/bi/BITourGuide.tsx:73); voltar perde a busca (src/components/clients/ClientDetailHeader.tsx:24).
4. Consistência — falha: título de 18, 20, 24 e 30px em cinco telas de análise (src/pages/bi/TrendsPage.tsx:456; src/pages/clients/ClientComparatorPage.tsx:66).
5. Prevenção de erro — parcial: excluir relatório cita o nome (src/components/reports/ScheduledReportsManager.tsx:258); importar arquivo inválido em Cobertura não avisa (src/pages/tools/CoverageInsightsDashboardPage.tsx:105).
6. Reconhecer em vez de lembrar — falha: caminho com "#a00bff50..." (src/components/common/PersistentBreadcrumbs.tsx:102).
7. Eficiência — parcial: período e aba na URL em Tendências (src/pages/bi/TrendsPage.tsx:88-89), mas filtros só na memória em Inteligência (src/pages/bi/CommercialIntelligencePage.tsx:32) e em Clientes (src/pages/clients/ClientsPage.tsx:32).
8. Estética e minimalismo — falha: selo "Cliente" em toda linha (src/components/clients/ClientCard.tsx:70); 8 botões iguais na revista (src/pages/magazine/PublicMagazineView.tsx:424).
9. Recuperar de erros — falha: falha de conexão vira "Cliente não encontrado." (src/pages/clients/ClientDetailPage.tsx:30).
10. Ajuda — parcial: há tours e botão "?", mas o "?" do BI só tem dica ao passar o mouse (src/pages/bi/BusinessIntelligencePage.tsx:125-133).

#### Administração A

1. Visibilidade do estado: falha. Experiência do usuário fica em branco sem dados (AdminExperienciaUsuarioPage.tsx:125).
2. Linguagem do usuário: falha. "Role", "Share", "discount_approval_request" e nomes de migration na tela (RolesPage.tsx:142, AdminUsoCatalogoPage.tsx:191, AdminAlertasPage.tsx:178).
3. Controle e liberdade: falha. Filtros se perdem ao voltar em 15 telas; volta errada no detalhe do desconto (DiscountRequestDetailPage.tsx:178).
4. Consistência: falha. 4 tamanhos e 3 desenhos de título em 33 telas (AdminUsuariosPage.tsx:143, PermissionsPage.tsx:187).
5. Prevenção de erro: falha. 5 lixeiras apagam no primeiro clique (PermissionsPage.tsx:314, RolesPage.tsx:237).
6. Reconhecer em vez de lembrar: falha. Campos de limite sem rótulo visível (SellerDiscountLimitRow.tsx:138) e códigos de 36 letras (AdminVideoVariantsPage.tsx:245).
7. Eficiência: parcial. Descontinuados tem ação em massa; em 8 das 17 listas medidas em 1366 cabem 0 ou 1 linha.
8. Estética e minimalismo: falha. Promessas põe 175px de explicação antes da tabela (AdminPromessasFornecedorPage.tsx:156-186).
9. Recuperar de erro: falha. 10 telas sem "Tentar novamente" na mensagem e 9 sem estado de erro (AdminCurvaAbcPage.tsx:118).
10. Ajuda: boa. Descrições sob o título explicam para que serve a tela na maioria das páginas; em Uso do catálogo e Promessas passam do ponto.

#### Administração B

1. Visibilidade do estado: falha — em erro, 3 telas mostram "nenhum registro" (RateLimitDashboardPage.tsx:65 e 162; AdminCloudflareImagesPage.tsx:390; AdminLoginAttemptsPage.tsx:32).
2. Linguagem do usuário: falha — filtros com nome de coluna (AdminV4CallbacksPage.tsx:214, 229, 245).
3. Controle e liberdade: falha — a aba aberta se perde ao recarregar em 6 telas (AdminSegurancaAcessoPage.tsx:311).
4. Consistência: falha — 5 larguras de página e 3 tamanhos de título (SystemStatusPage.tsx:292 e 295; AdminDesignTokensPage.tsx:170).
5. Prevenção de erro: falha — papéis em lote e exclusões sem confirmação (RoleMigrationPanel.tsx:393; useTelemetryData.ts:93). Bom exemplo: AdminSessionsPage.tsx:202.
6. Reconhecer em vez de lembrar: falha — produto e pessoa por código (PriceFreshnessSettings.tsx:186; AiTables.tsx:72).
7. Eficiência: parcial — Dados do Backend guarda a tabela no endereço (AdminDadosBackendPage.tsx:2), mas as listas de acesso mostram 3 a 4 linhas (AdminLoginAttemptsPage.tsx:63).
8. Estética e mínimo: falha — 30 botões azuis iguais (BackendDiagnosticCard.tsx:63).
9. Recuperar de erro: parcial — Fila Asia tem "Tentar de novo" (AdminFilaImagensAsiaPage.tsx:84); Saúde do Banco não (AdminSaudeBancoPage.tsx:95).
10. Ajuda: parcial — "Como interpretar" explica os alertas (AdminSegurancaAcessoPage.tsx:320), mas usa "brute-force" e "scraping".

## 6. Achados por tela

#### Orçamentos, CRM e carrinhos

| Tela | Procura primeiro | Ação principal | O que salta | Título | Estados | Navegação | Etapas |
|---|---|---|---|---|---|---|---|
| `/orcamentos` | o orçamento de um cliente, seu valor e status | Novo orçamento (círculo '+' sem texto) | a faixa azul do cabeçalho da tabela e o '+' piscando | 30 | carregando: há; vazio: há; erro: faixa sem tentar novamente e, junto, a mensagem de lista vazia | filtros na URL (ok); linha não abre pelo teclado | E029, E042, E043, E072, E084, E085, E108, E143 |
| `/orcamentos/dashboard` | quanto foi aprovado no período | Mês / Trimestre / Ano (período) | com dados, 'Falha no Módulo'; sem dados, os blocos coloridos de ícone de 48px | 24 | carregando: não verificado; vazio: há, por gráfico; erro: só 'Voltar para orçamentos', sem tentar novamente; queda total com dados | período e cliente só em useState, fora da URL; ao cair some o menu | E013, E141 |
| `/orcamentos/kanban` | em que etapa está cada orçamento | Novo Orçamento, jogado na 2ª linha | as cores dos cabeçalhos de coluna | 24 | carregando: há; erro com tentar novamente: há; vazio por coluna: há; retorno do arrasto não verificado | cliente fora da URL; visão atual é botão desligado; só o ícone de olho abre o orçamento | E123 |
| `/orcamentos/follow-ups` | quem precisa de contato hoje | Concluir (repetido em toda linha) | os 3 números de 30px | 30 | carregando: 2 blocos; vazio: há, com texto; erro: sem botão de tentar novamente; excluir sem confirmação | aba fora da URL | E100, E128 |
| `/orcamentos/templates` | o modelo certo para começar um orçamento | Novo Template | botão azul Novo Template | 30 | carregando: 3 barras que não lembram a grade; vazio: há; erro: sem ação; exclusão não cita o modelo | menu '…' só aparece com o mouse; aba fora da URL | E039, E124 |
| `/orcamentos/novo` | o campo da empresa e o botão + Produto | Criar (desligado) | as bordas vermelhas | 20 | vazio: há, mas aponta para coluna que não existe; erros aparecem antes de digitar; aviso de saída sem salvar: há | rótulos sem ligação com os campos; etapas clicáveis | E030, E038, E086, E095, E122, E141 |
| `/orcamentos/a00433da-0000-4000-8000-000000000001/editar` | os itens e o total do orçamento | Salvar (abaixo da dobra) | o bloco vermelho/verde de desconto e margem | 20 | carregando: há; erro/não encontrado: não há, abre formulário vazio editável; aviso de saída: há | rótulos sem ligação com os campos | E014, E030, E038, E086, E095, E110, E141 |
| `/orcamentos/a00433da-0000-4000-8000-000000000001` | valor total, status e como enviar | nenhuma primária; só 'Preview' e '…' | a linha do tempo e a faixa azul da tabela | 16 | carregando, não encontrado e erro: há; no não encontrado surge também um toast de erro genérico | trilha para em 'Orçamentos', sem número | E044, E047, E072, E096, E126, E129, E134 |
| `/pedidos/a00b050e-0000-4000-8000-000000000001` | total e situação da entrega | nenhuma (só 'Ver orçamento de origem') | os cartões de dados | 18 | carregando, vazio e erro com tentar novamente: há | trilha mostra '#a00b050e…'; seção atual diz 'Início' | E046, E072, E126, E132 |
| `/crm/negocios` | negócios em aberto e seus valores | Ver orçamentos (só navega) | os quadrados claros dos indicadores | 30 | carregando, erro com tentar novamente, vazio e filtro vazio: há; contador diz '0 negócio(s)' enquanto carrega | busca e etapa na URL (ok); trilha 'Crm > Negocios'; seção 'Início' | só etapas globais |
| `/crm/negocios/a0033708-0000-4000-8000-000000000001` | etapa, valor e itens do negócio | não verificado | não verificado | 24 | carregando, erro e não encontrado: há; vazio mostra '+ Voltar para Negócios' | trilha 'Crm > Negocios > #a0033708…' | só etapas globais |
| `/carrinhos` | o carrinho do cliente e seu valor | Novo carrinho (círculo '+' sem texto) | o círculo '+' piscando | 30 | carregando e vazio: há; erro: não há, aparece como 'Nenhum carrinho aberto' | linha abre pelo teclado (ok); seção atual diz 'Início' | E048, E072, E085, E113 |
| `/carrinhos/a001f683-0000-4000-8000-000000000001` | itens, total e gerar orçamento | Gerar Orçamento, escondido no menu '…' | as duas fileiras de abas iguais | 18 | carregando: esqueleto de 2 colunas para tela de 1; vazio: volta à lista com toast; erro: não há | não tem h1; menu e alça do item só com o mouse; trilha com '#' | E015, E044, E078, E097, E113, E124 |

#### Catálogo

| Tela | Procura primeiro | Ação principal | O que salta | Título | Estados | Navegação | Etapas |
|---|---|---|---|---|---|---|---|
| `/` | um produto por nome, código ou categoria | buscar ou abrir um produto | os 4 cards grandes de Destaques | 30 | carregando ok (esqueleto de destaques 176px contra ~338px reais, com salto); vazio ok, mas oferece "+ Limpar todos os filtros" sem filtro ativo; erro com repetir ok | sem caminho na página inicial; menu marca Produtos | E033 |
| `/filtros` | os filtros e o resultado | filtrar e abrir ou selecionar produtos | selos e "+" sobre fotos de 96px | 30 | carregando ok; vazio ok com limpar; erro ok | filtro com nome claro no caminho; chips ativos ocultos no celular | E003, E033, E040 |
| `/produto/a00ae78b-0000-4000-8000-000000000001` | foto, preço, estoque e cores | adicionar ao orçamento | os selos coloridos e o nome | 30 | carregando com esqueleto; não encontrado e erro ok, com ícone "+" impróprio | a cor escolhida vai para o endereço (?cor=); abas não verificadas; caminho diz só "Detalhe do Produto" | E034, E088, E090, E136 |
| `/novidades` | os produtos novos | abrir ou selecionar um produto novo | os cartões de números | 24 | carregando ok; vazio ok; erro sem botão de repetir (NoveltyProductGrid.tsx:360) | filtros não vão para o endereço; título repetido na barra | E002, E032, E140 |
| `/reposicao` | o que voltou ao estoque e o preço | abrir ou selecionar um produto | os cartões de números | 24 | carregando, vazio e erro com repetir ok (o erro mostra a mensagem técnica) | caminho "Reposicao" e seção "Início" | E004, E032, E126, E140 |
| `/calendario-comemorativo` | a próxima data e seus produtos | clicar numa data | ícone de 56px e título de 30px | 30 | carregando ok; vazio "Nenhuma data neste filtro" repetido 12 vezes; erro sem repetir e com mensagem técnica | ?data= no endereço; categoria e página não; painel da data abre acima dos meses sem rolar até ele | E019, E126 |
| `/favoritos` | os produtos salvos ou a lista do cliente | gerar orçamento da lista | os 4 cartões de números | 30 | carregando AUSENTE; erro AUSENTE; vazio ok; remoção com desfazer ok | lista, busca e lixeira não vão para o endereço | E105, E124, E130 |
| `/comparar` | as diferenças entre os produtos | comparar e criar orçamento | ícone e título centralizados do estado vazio | 24 | vazio ok com sugestões; carregando ausente quando há 2+ itens e os produtos ainda não chegaram; erro não verificado | aba (galeria/tabela) não vai para o endereço; modos vão | só etapas globais |
| `/colecoes` | a coleção do cliente | abrir ou criar coleção | os 4 cartões de números | — | erro com recarregar ok; vazio ok; carregando das coleções pessoais ausente (mostra vazio) | ?aba=promo ok; sem título principal (h1) | só etapas globais |
| `/colecoes/a00bb573-0000-4000-8000-000000000001` | os produtos da coleção | criar orçamento ou apresentar | título de 30px | 30 | carregando só para coleção de catálogo; "não encontrada" também aparece enquanto a pessoal carrega; erro ausente | caminho mostra "#a00bb573..."; aba interna não vai para o endereço | E018, E126 |
| `/colecoes/promo/item-0` | os produtos da coleção | abrir um produto | esqueleto (1366 e 375) e estado de erro (1920) | 24 | carregando, erro com repetir, não encontrada e vazio existem no código; o botão do erro traz ícone "+" | caminho "Promo > …" com nível que não é página; página da lista não vai para o endereço | só etapas globais |
| `/estoque` | a quantidade de um produto por cor | buscar o produto no estoque | os blocos coloridos de risco (EMA) | 30 | carregando e erro com repetir ok; vazio ok | aba no endereço (?tab=) ok; atalho Ctrl+W conflita com o navegador | E020, E077, E087, E121, E139, E143 |
| `/busca-preco` | campo de preço e quantidade | Buscar | o cartão de filtros | 24 | carregando e vazio ok; erro AUSENTE (vira "Nenhum produto encontrado") | filtros não vão para o endereço; resultado sem link; caminho "Busca-preco" e seção "Início" | E066, E079, E081, E106, E116, E126, E143 |

#### Ferramentas de venda

| Tela | Procura primeiro | Ação principal | O que salta | Título | Estados | Navegação | Etapas |
|---|---|---|---|---|---|---|---|
| `/mockup-generator` | campo da empresa | gerar o mockup (último passo) | título "Configuração" 24px e o azul da aba ativa | — | carregando: esqueleto/spinner; vazio: painel com 4 passos (título pede produto, passo 1 é empresa); erro: aviso com Dispensar | aba Gerar/Histórico não vai para o endereço; 3 caminhos para o mesmo histórico | E036, E136 |
| `/mockups/historico` | a miniatura e o produto do mockup | baixar o mockup | o número total, 30px centralizado | 24 | carregando: sim; vazio: frase sem ação; erro: ausente (cai no vazio) | página e busca não vão para o endereço; paginação sem nome acessível | E046, E092, E107, E126 |
| `/magic-up` | escolher produto e logo | Gerar Imagem Publicitária (fim de 4.481px) | o cabeçalho com degradê e ícone pulsando | 30 | carregando: gerando com texto; vazio: "Sua imagem aparecerá aqui"; erro: não verificado na tela | etapas rolam a página; nada no endereço | E063, E137 |
| `/match` | achar o produto de partida | escolher um produto na lista | o ícone de raio grande do painel vazio | 20 | carregando: lista mostra "Nenhum produto encontrado"; vazio: frase; erro: ausente | produto escolhido não vai para o endereço | E109, E126 |
| `/montar-kit` | por onde começar o kit | Começar pelos itens | a janela do tour na primeira visita | 36 | carregando: esqueleto; vazio: ícone de caixas; erro: aviso com Tentar novamente | "Ver tutoriais" e "Como funciona?" abrem o mesmo guia (KitMakerLanding.tsx:248,261) | E044, E063, E126, E141, E143 |
| `/meus-kits` | o último kit em que mexeu | abrir ou continuar um kit | 4 azuis cheios ao mesmo tempo (novo kit, Todos, Meus Kits, grade) | 30 | carregando: esqueleto; vazio: com 2 ações; erro: com Tentar novamente — favoritos não têm carregando | aba, filtros e busca fora do endereço | E025, E046, E063, E093, E126 |
| `/raio-x` | onde enviar a foto | Iniciar Scanner | o slogan de 30px e o ícone de 80px | 24 | carregando: animação sobre a foto; vazio: painel; erro: com ação, mas texto técnico | histórico só neste navegador; botão de voz mostra microfone riscado em repouso | E046, E089, E126 |
| `/simulador` | buscar o produto | buscar e escolher o produto | os círculos das etapas e a pílula 100 | 18 | carregando: esqueleto; vazio: com sugestões; erro: não verificado na busca | etapa não vai para o endereço; rascunho excluído sem confirmar | E026, E044, E136, E143 |
| `/simulador-frete` | adicionar os produtos | Adicionar produto | o botão azul Adicionar produto | 30 | carregando: no plano de volumes; vazio: frase; erro: mensagem no plano, sem tentar novamente | CEP de destino pedido 2 vezes; nada no endereço | E007, E063, E115, E126 |
| `/simulador-precos` | o campo de busca do produto | buscar o produto | "1. Selecione o Produto" com 36px (E057, ProductPriceSimulator.tsx:335) | 30 | carregando/erro: avisos na criação do orçamento; busca não verificada | aba fora do endereço; trilha diz "Preços por Tiragem" e o título "Simulador de Preços" | E046, E063 |
| `/magazine` | a revista do cliente | Nova revista | o bloco azul repetido das capas | 30 | carregando: só texto; vazio: com ação; erro: com Tentar novamente; busca sem resultado: frase sem limpar | filtros fora do endereço; exclusão cita o nome e tem Desfazer (bom exemplo) | E046, E063, E139 |
| `/magazine/templates` | a aparência de cada modelo | Usar template | as fotos dos modelos | 30 | carregando: esqueleto por cartão; vazio: frase; erro: por miniatura | filtros fora do endereço | E024, E046, E063 |
| `/magazine/a007e140-0000-4000-8000-000000000001` | a prévia da página | Publicar | o botão Publicar e a etapa ativa | 28 | carregando/erro/não encontrada: presentes; salvamento sempre visível (bom) | trilha dupla, a de fora com #a007e140... | E010 |
| `/magazine/a007e140-0000-4000-8000-000000000001/print` | o botão de gerar PDF | Salvar como PDF (escondido) | a capa | — | carregando: com texto; erro: pede recarregar, sem botão; não encontrada: sem voltar | trilha "Print"; sem botão de voltar ao editor | E008, E046 |
| `/admin/temas` | a aparência atual | escolher um tema (salva sozinho) | as faixas de cor | 20 | carregando: não se aplica; erro ao salvar: aviso; restaurar: com confirmação | a aba do navegador diz Temas e a tela diz Skins (AdminTemasPage.tsx:110,131); "Original" não diz que restaura (ThemeResetDialog.tsx:20) | só etapas globais |
| `/dropbox` | os arquivos | Verificar novamente (desconectado) | o aviso de não conectado | 24 | carregando: esqueleto; vazio, erro e desconectado: presentes, porém "Admin › Conexões" não é link (DropboxBrowserPage.tsx:63) | pasta atual fora do endereço; linha de arquivo com cursor de clique que não faz nada e sem teclado (DropboxBrowserPage.tsx:158-162) | só etapas globais |
| `/simulacao` | o resultado dos testes | Plano de Carga | os dois blocos brancos | 30 | carregando: botões; erro: não verificado | aba fora do endereço; só desenvolvedor | só etapas globais |
| `/external-db-test` | se a conexão está de pé | Recarregar | os selos verdes | 24 | carregando: sim; vazio e erro: mesma frase "Nenhum dado encontrado ou erro na conexão" (ExternalDatabaseTest.tsx:216) | aba fora do endereço | só etapas globais |

#### Clientes, BI, acesso e páginas públicas

| Tela | Procura primeiro | Ação principal | O que salta | Título | Estados | Navegação | Etapas |
|---|---|---|---|---|---|---|---|
| `/dashboard` | o que preciso fazer hoje: orçamentos pendentes | abrir orçamentos pendentes / novo orçamento | as três ações rápidas coladas na borda do cartão | 24 | carregando: propostas e clientes mostram "Nenhuma…" (E104); vazio: 4 blocos somem e deixam só a moldura (backlog); erro: blocos somem ou viram zero | não aparece no menu lateral; "Seção atual: Início"; "Pendentes" abre lista sem filtro (E082) | E049, E082, E104, E126, E141 |
| `/clientes` | um cliente pelo nome ou CNPJ | buscar e abrir o cliente | o selo "Cliente" repetido em todas as linhas | 24 | carregando: esqueleto com 3 cartões que não existem; vazio: há mensagem; erro: há "tentar novamente", mas com texto técnico (E102) | fora do menu lateral; busca não vai para a URL e se perde ao voltar (E131) | E041, E091, E099, E101, E102, E131 |
| `/clientes/a00bff50-0000-4000-8000-000000000001` | quem é o cliente e o que ele compra | não há ação de venda na ficha (ver propostas) | avatar e nome cortado | 24 | carregando: há esqueleto; vazio: há mensagem; erro: aparece como "Cliente não encontrado." (E102) | caminho mostra "#a00bff50..." e "Seção atual: Início" (E126); Voltar perde a busca (E131) | E102, E126 |
| `/inteligencia-comercial` | faturamento e o que mais vende no período | filtrar por período, categoria ou fornecedor | a faixa de filtros, mais forte que os números | 20 | carregando: esqueletos; vazio: texto fala em "banco Gold"; erro: indicadores somem (IntelligenceKPICards.tsx:50) | filtros não vão para a URL (CommercialIntelligencePage.tsx:32); caminho "Inteligencia-comercial" (E126) | E063, E083, E126 |
| `/ferramentas/bi` | a situação do cliente e o que oferecer | "Criar orçamento com sugestões" | títulos de seção de 48px e o tour escurecendo a tela | 20 | carregando: há esqueleto por bloco; vazio: convite para escolher cliente; erro na busca de clientes: sem mensagem (ClientSelector.tsx:90-96) | cliente vai para a URL (bom); fora do menu lateral; caminho "Bi" | E022, E041, E057, E063, E126 |
| `/ferramentas/bi/comparar` | os clientes lado a lado | adicionar o segundo cliente | o quadrado roxo ao lado do título | 18 | vazio: há convite, mas fala em "pelo menos um" quando comparar pede dois (linha 103) | clientes na URL (bom); botão Voltar ao lado do título, fora do padrão | E063 |
| `/ferramentas/cobertura` | módulos abaixo do limite | importar o arquivo e ajustar o limite | a barra branca do controle de limite | 24 | vazio: sem estado próprio; arquivo inválido não dá aviso (linhas 105-109) | no menu de administração; termo "artefato de CI" | E063 |
| `/tendencias` | o que está sendo mais procurado | mudar o período | título de 30px e, junto, "Insights da IA" de 24px | 30 | carregando: esqueletos; vazio: há mensagem; erro: há mensagem nos insights, sem botão de tentar | período e aba na URL (bom); caminho "Tendencias" sem acento | E023, E063, E126 |
| `/login` | os campos de e-mail e senha | entrar | título de 28px (375) / 48px (1366) da propaganda | 28 | carregando: "Iniciando Sistemas..."; erro: há aviso, mas em 375 fica abaixo da 1ª tela | Google, esqueci a senha e solicitar acesso presentes; textos legais a 9–10px | E005 |
| `/reset-password` | o campo de nova senha | redefinir senha | o cartão central | 24 | carregando: círculo sem texto (122-133); link inválido: há tela, mas "Solicitar novo link" só leva ao login; sucesso: há | volta ao login | só etapas globais |
| `/forgot-password-confirmation` | o que acontece agora | voltar ao login | o foguete de 80px | 24 | tela estática | "Abrir Gmail" supõe que todos usam Gmail; "Voltar para o Início" leva ao login | só etapas globais |
| `/auth/callback` | saber que está entrando | nenhuma (passa sozinha) | o círculo de carregamento | — | carregando: há, com texto técnico; falha: aviso curto e volta ao login, onde em 375 o erro fica abaixo da 1ª tela (y=1498) | sem botão de voltar no estado de falha (377-391) | só etapas globais |
| `/unauthorized` | por que não posso entrar e o que fazer | fazer login / voltar | o ícone de 64px | 24 | tela estática | três botões empilhados do mesmo peso; "Voltar para a Home" | só etapas globais |
| `/termos` | ler as regras | voltar | título de 48px e as estrelas atrás do texto | 48 | tela estática | "Voltar para o Login" mesmo para quem já entrou | só etapas globais |
| `/privacidade` | como meus dados são usados | voltar | título de 48px e as estrelas atrás do texto | 48 | tela estática | "Voltar para o Login" mesmo para quem já entrou | só etapas globais |
| `/revista-publica/item-0` | a capa e virar a página | próxima página | a fileira de 8 botões iguais | 20 | carregando: bloco quase branco sobre preto; erro: diz "o link expirou" mesmo em falha de conexão (E112) | setas, sumário e toque; atalhos de teclado mostrados também no celular | E112 |
| `/r/item-0` | a revista que recebeu | próxima página | a mensagem "Revista indisponível" | 18 | carregando: esqueleto; indisponível: mensagem clara; erro: mensagem clara, mas sem botão de tentar (94-110) | usa a mesma tela da revista pública (linha 113) | só etapas globais |
| `/aprovar/item-0` | quanto custa, o que inclui e até quando vale | responder ao vendedor (só em texto, sem botão) | o total em 30px | — | carregando: esqueleto; link inválido: mensagem no topo; erro de conexão: sem tentar novamente (E112) | sem marca, sem contato do vendedor e sem título h1 | E006, E021, E112 |
| `/aprovacao/item-0` | quanto custa e até quando vale | responder à proposta | a lista de itens; o total fica no fim, a 16px | 20 | carregando: há; link inválido: mensagem no topo; erro: pede para "recarregar a página" sem botão (E112) | sem marca nem contato do vendedor | E035, E112 |
| `/magazine/print` | baixar o PDF | "Salvar como PDF" | o botão fixo no canto | — | carregando: "Preparando revista para impressão…"; erro: mensagem sem botão de tentar (82-94) | sem botão de voltar | só etapas globais |
| `/rota-inexistente` | voltar para onde estava | voltar ao início | o "404" de 72px | 72 | mostra o endereço técnico digitado (66-70) | só leva ao início; não oferece orçamentos nem busca | E009 |

#### Administração A

| Tela | Procura primeiro | Ação principal | O que salta | Título | Estados | Navegação | Etapas |
|---|---|---|---|---|---|---|---|
| `/admin/usuarios` | a pessoa que vai editar | Novo Usuário | aviso verde "RBAC do dev validado" e números coloridos | 30 | carregando: só giro; vazio: texto; erro: falta | aba no endereço; busca não | E017, E094, E117 |
| `/admin/usuarios/promover` | o agente a promover | Promover | tabela "O que muda" | 30 | carregando: giro; vazio: ok; erro: falta | busca não fica no endereço | E117 |
| `/admin/vinculos-vendedor-crm` | vendedor sem vínculo | Vincular vendedor | três ícones de 32px nos cartões | 24 | carregando: texto; vazio: bom; erro: cita nome de migration | filtro não fica no endereço; botão Atualizar usa ícone de lupa | só etapas globais |
| `/admin/limites-desconto` | o limite de um vendedor | Salvar (um por vendedor) | quadro de regras de 165px | 30 | carregando: ok; vazio: ok; erro: falta e painel lateral fica carregando para sempre | sem busca por vendedor; Voltar vai para Usuários | E080, E117 |
| `/admin/rls-denials` | quem foi bloqueado e onde | Filtrar | ícone vermelho e KPIs | 30 | carregando: ok; vazio: "Nenhuma negação" também em caso de erro | filtros não ficam no endereço | E117 |
| `/admin/auditoria-propriedade` | se há registro sem dono | Rodar agora | mensagem verde de sucesso | 24 | carregando: texto; vazio e erro: mostram sucesso falso | linhas da tabela clicáveis só com mouse | só etapas globais |
| `/admin/cadastros` | o produto a editar | Novo Produto | barra de abas cortada na borda | 30 | carregando: Skeleton; vazio: ok; erro: não verificado | 5 de 13 abas não abrem; subaba de Caixas fora do endereço | E001, E016, E124, E138 |
| `/admin/colaboradores` | uma pessoa ou cargo | Buscar | cartões de número | 24 | carregando: texto; vazio: culpa filtro não usado; erro: sem botão na mensagem | filtros não ficam no endereço | só etapas globais |
| `/admin/produtos-sem-foto` | o produto sem foto mais antigo | Adicionar foto | KPIs em maiúsculas | 24 | carregando, erro e repetir: bons; vazio: culpa filtro | filtro não fica no endereço | só etapas globais |
| `/admin/tags-automaticas` | a regra a mudar | Nova regra | selos vermelhos "motor não avalia" | 24 | carregando, vazio, erro: existem | coluna Ações vazia quando a regra não é editável, sem explicar | só etapas globais |
| `/admin/grupos-similares` | o grupo do produto | Produtos (abrir grupo) | KPIs | 24 | carregando, erro: bons; vazio: culpa filtro | filtro não fica no endereço; campo de busca sem lupa | só etapas globais |
| `/admin/faqs` | a pergunta a corrigir | Nova FAQ | interruptores azuis | 24 | carregando, erro: bons; vazio: culpa filtro | filtro não fica no endereço | só etapas globais |
| `/admin/descontinuados` | produto sem estoque | Pedir desativação | painel Removidos da SPOT | 30 | carregando, vazio, erro: existem; erro sem repetir | status, fornecedor e página fora do endereço | só etapas globais |
| `/admin/cadastros/produto/a00ae78b-0000-4000-8000-000000000001` | nome e preço do produto | Salvar | etapas azuis numeradas | — | carregando: giro com texto; vazio: volta para Cadastros com aviso | aba Histórico não fica no endereço | só etapas globais |
| `/admin/frete` | o parâmetro a mudar | Salvar | título e ícone de 56px | 30 | carregando, vazio, erro com repetir: bons | aba fora do endereço | só etapas globais |
| `/admin/permissoes` | o código da permissão | Nova Permissão | nome da categoria em 36px | 18 | carregando: giro; vazio e erro: área em branco | exclui sem confirmar; barra "Voltar" só existe em 3 telas | E117, E125 |
| `/admin/roles` | o papel a editar | Nova Role | título do cartão, maior que o da página | 18 | carregando: giro; vazio e erro: tabela só com cabeçalho | exclui sem confirmar | E117, E125 |
| `/admin/role-permissoes` | a permissão de um papel | Salvar alterações (só aparece após mudar) | cartões Supervisor e Agente | 18 | carregando: giro; vazio: barra 100% cheia com 0/0 | categoria fora do endereço; caixas da comparação sem nome acessível | só etapas globais |
| `/admin/video-variantes` | o vídeo de um produto | Novo Vínculo | códigos longos em fonte de máquina | 24 | carregando: texto; vazio: ok; erro: falta | exclui sem confirmar; pede ID digitado à mão | E117, E125 |
| `/admin/kit-templates` | o kit a editar | Novo template | nomes em 36px cortados | 30 | carregando: giro; vazio: igual com ou sem busca; erro: falta | busca sem lupa e fora do endereço; exclusão pergunta, mas não diz o nome | E098, E117 |
| `/admin/kit-templates/metricas` | kit mais usado | nenhuma (consulta) | selos azuis de clonagens | 24 | carregando: ok; vazio: ranking só com cabeçalho; erro: falta | — | E117 |
| `/admin/embalagens` | produto sem caixa | Vincular caixa | cartões de número | 24 | carregando, vazio, erro com repetir: bons | busca fora do endereço; Ferramentas solto sob o texto | só etapas globais |
| `/admin/embalagens/ferramentas` | preço por fornecedor | Preços por fornecedor | link azul no meio do texto | 24 | carregando, vazio, erro com repetir: bons | voltar é um link dentro do parágrafo | só etapas globais |
| `/admin/uso-do-catalogo` | como a equipe ordena | trocar período | parágrafo de contexto | 24 | carregando: ok; vazio: ok; erro: sem repetir | período fora do endereço | só etapas globais |
| `/admin/datas-comemorativas` | a data e suas cores | Adicionar cor | lixeiras vermelhas em fila | 24 | carregando, vazio, erro com repetir: bons | data e aba fora do endereço; remove cor sem confirmar | E125 |
| `/admin/aprovacoes-desconto` | pedido pendente mais antigo | Aprovar | no print com dados: tela de erro; no vazio: 7 filtros | 20 | carregando: ok; vazio: bom; erro: "+ Recarregar" | seta de voltar aponta para Limites, que não é a origem; filtros fora do endereço | E138, E141 |
| `/admin/aprovacoes-desconto/a00cf6c5-0000-4000-8000-000000000001` | percentual pedido e limite | Aprovar | não verificado com dados | — | carregando: ok; não encontrada: texto solto; erro: mesmo texto | "Fila de aprovações" leva a Usuários | só etapas globais |
| `/admin/alertas` | alerta crítico | Resolver | zero em vermelho | 30 | carregando: ok; vazio: bom; erro: cita migration | — | só etapas globais |
| `/admin/experiencia-usuario` | erros e lentidão | trocar período | nada: só título e 3 botões | 24 | carregando, erro: existem; sem dado: falta | período fora do endereço | só etapas globais |
| `/admin/seo-catalogo` | produto com nota ruim | Recalcular | "--" em 30px | 30 | carregando, vazio: ok; erro: cita migration | filtro e página fora do endereço; Recalcular gira em todas as linhas ao mesmo tempo | E141 |
| `/admin/plano-compra-ruptura` | quanto comprar e de quem | Ver itens | dois cartões vazios | 30 | carregando, vazio: ok; erro: cita migration | nível aberto fora do endereço; não informa a data do cálculo | E141 |
| `/admin/novidades-pipeline` | novidade a destacar | Destacar | quatro números de 30px | 30 | carregando, vazio: ok; erro: sem repetir e junto com "nenhuma novidade" | filtros e página fora do endereço | só etapas globais |
| `/admin/saude-fiscal` | produto que não fatura | Abrir cadastro | selos vermelhos "À venda" | 24 | carregando, vazio: ok; erro: sem repetir | busca fora do endereço | só etapas globais |
| `/admin/promessas-fornecedor` | o que está atrasado | Cadastro | textos longos antes da tabela | 24 | carregando, vazio: ok; erro: sem repetir | busca fora do endereço | E141 |
| `/admin/curva-abc` | produtos classe A | trocar métrica | valores das classes | 30 | carregando, vazio: ok; erro: sem repetir | métrica fora do endereço | E141 |

#### Administração B

| Tela | Procura primeiro | Ação principal | O que salta | Título | Estados | Navegação | Etapas |
|---|---|---|---|---|---|---|---|
| `/admin/fila-imagens-asia` | quantos produtos estão presos sem foto | Reprocessar item | o título, porque não há mais nada | 24 | carregando, erro com "Tentar de novo" e tabela vazia existem; falta estado sem dados; aviso de sucesso fica no fim da página e não cita o item (l.193-197) | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/categoria-a-revisar` | produtos sem subcategoria | Salvar a subcategoria | cartão de cobertura | 24 | carregando, erro com nova tentativa e vazio existem | caminho do topo mostra o endereço sem acento/hífen (E127); filtro não vai para o endereço | só etapas globais |
| `/admin/dados-backend` | a tabela que quer consultar | escolher tabela | a lista de 151 tabelas | 24 | vazio da busca existe; painel sem escolha usa texto simples | a tabela escolhida vai para o endereço (bom exemplo); caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/seguranca` | se a conta está protegida | ativar a verificação em duas etapas | "60%" em 30px, do mesmo tamanho do título | 30 | selo "Bom" para 60% com MFA inativo é enganoso; carregando/erro não verificados | abas fora do endereço (backlog); caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/seguranca-acesso` | se há ataque ou acesso estranho agora | bloquear um IP | botão vermelho "Forçar logout global" | 24 | erro só em aviso passageiro; aba "Tokens suspeitos" vazia; apagar IP sem confirmação | 12 abas em 2 linhas, fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/seguranca/chaves` | chaves ativas e quem criou | Nova chave | "Chaves MCP" repetido duas vezes | 30 | vazio com texto existe | 9 abas fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/seguranca/exemplos-challenge` | exemplo de uso do desafio de segurança | Executar exemplo | blocos de código cortados | 30 | não se aplica (demonstração) | abas fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/seguranca/migracao-papeis` | as pessoas e o papel de destino | Dry-run e depois Executar lote | título repetido em 30 e 24px | 30 | carregando existe; falta confirmação antes de executar; retorno traz código do lote | caminho do topo mostra o endereço sem acento/hífen (E127) | E111 |
| `/admin/prompts-ia` | o texto usado na geração | nenhuma útil: os prompts não são mais usados | aviso amarelo de que a tela não tem efeito | 30 | carregando existe | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/validade-precos` | prazo padrão de validade | mudar a janela padrão | tabela de códigos de produto | 24 | carregando e vazio existem; "Restaurar" apaga sem confirmar | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/badges-inteligencia` | ligar ou desligar os selos | Salvar | ícones duplicados (ícone e emoji) | 24 | Salvar fica desativado até mudar algo (bom) | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/telemetria` | se o sistema está lento ou com erro | Atualizar | botão azul "Retomar instrumentação" | 24 | carregando, vazio e erro por bloco existem; "Limpar +7d" apaga sem confirmar | filtros fora do endereço; caminho correto | só etapas globais |
| `/admin/diagnosticos` | o relatório certo entre 30 | Consultar | 30 botões azuis iguais | 24 | carregando, erro e "tudo em ordem" existem; falta "Tentar novamente" no texto do erro (o botão do cartão vira Atualizar) | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/ema-health` | se o cálculo de ruptura rodou | Atualizar | título de 30px | 30 | carregando, erro e vazio existem; erro sem "Tentar novamente" ao lado | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/v4-callbacks` | orçamentos que não voltaram do CRM | Reprocessar em lote | filtros com nomes de coluna do banco | 30 | carregando, erro e vazio existem | filtros fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/design-tokens` | uma cor ou tamanho do sistema | nenhuma (consulta) | "Outfit Display" em 48px | 36 | não se aplica | caminho do topo mostra o endereço sem acento/hífen (E127) | E149 |
| `/admin/client-performance` | se as telas estão rápidas | Atualizar | "Limpar Logs" em vermelho | 24 | vazio existe nos 3 blocos | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/rate-limit` | acessos bloqueados | Atualizar | "Logs de Requisições" do tamanho do título | 24 | carregando e vazio existem; em erro diz "Nenhuma tentativa registrada" (E117) | caminho do topo mostra o endereço sem acento/hífen (E127) | E117 |
| `/admin/workflows` | o fluxo que quer editar | Salvar ou Executar | título de 30px | 30 | carregando, erro, vazio e confirmação de exclusão existem, e a confirmação cita o nome (l.431, bom exemplo) | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/login-attempts` | quem está errando a senha | filtrar por e-mail | 4 cartões grandes | 24 | carregando e vazio existem; em erro a tabela fica em branco (E117) | filtros e página fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | E117 |
| `/admin/sessoes` | quem está conectado | Revogar | 2 cartões de ~490px com um número cada | 24 | carregando, erro, vazio e confirmação que cita o e-mail (bom) | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/external-db` | se a estrutura do banco externo mudou | Comparar agora | botão azul "Comparar agora" | 24 | vazio "Nenhuma tabela encontrada" existe; erro só em aviso passageiro (l.79) | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/consumo-ia` | quanto a IA custou e quem gastou | trocar o período | gráfico de pizza com nomes cortados | 24 | carregando existe; no vazio os 2 gráficos ficam em branco, sem texto | período fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/conexoes` | qual integração está com problema | Testar conexões | aviso crítico cobrindo o cabeçalho | 24 | carregando e estável existem | 2 grupos de abas fora do endereço; título só em y≈568; caminho do topo mostra o endereço sem acento/hífen (E127) | E010, E068 |
| `/admin/conexoes/status` | se a sincronização deu certo | Atualizar | selo "falha" | 24 | carregando e erro existem | "Voltar para Conexões" presente (bom); caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/status` | se está tudo funcionando | Verificar | título centralizado de 30px | 30 | carregando no botão; vazio existe | caminho correto | só etapas globais |
| `/admin/rbac-rotas` | quem pode abrir cada tela | filtrar e exportar | 5 cartões de contagem | 24 | vazio da busca existe; dados são fixos do código | filtros fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/storage-test` | não verificado | não verificado (tela falhou com os dados simulados) | não verificado | 30 | por código: excluir arquivo sem confirmação (l.337) e texto branco fixo (l.190), ilegível no tema claro | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/qa` | componentes de teste | simular largura | "Heading 1" em 48px | 30 | não se aplica | "Qa" no caminho; dois títulos principais (l.71 e l.109) | só etapas globais |
| `/admin/qa/sidebar` | variações do menu lateral | — | "Checklist de validação" em 36px, maior que o título | 24 | não se aplica | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/audit-suite` | se os dados do catálogo estão certos | Iniciar Simulações | cartão azul do topo | 24 | "Nenhum relatório gerado ainda." com opacidade 30% (contraste 2,58:1, l.135-137) | tela sem título principal (h1); caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |
| `/admin/observabilidade` | se algum recurso foi desligado | Atualizar | retângulos brancos no tema escuro | 24 | carregando é só texto; erro e vazio em fundo claro ilegível no tema escuro (l.131) | caminho correto | E045 |
| `/admin/infra-ops` | se o banco está crescendo demais | mudar a janela de dias | caixa branca sem texto (seletor) | 24 | carregando, erro e vazio explicam bem a causa, em linguagem técnica; erro sem "Tentar novamente" | caminho do topo mostra o endereço sem acento/hífen (E127) | E045 |
| `/admin/cloudflare-images` | imagens com falha de cópia | filtrar por status | 6 cartões de contagem | 24 | carregando e vazio existem; em erro diz "Nenhuma imagem encontrada" (E117) | filtros e página fora do endereço; caminho do topo mostra o endereço sem acento/hífen (E127) | E117 |
| `/admin/saude-banco` | se alguma checagem reprovou | Atualizar | o vazio abaixo do título | 24 | carregando e erro existem; erro sem "Tentar novamente"; falta estado sem dados (backlog); "apuração de —" | caminho do topo mostra o endereço sem acento/hífen (E127) | só etapas globais |

## 7. Cobertura

### 7.1 Telas: 135 de 135

Capturas: a1 1366 px · a2 375 px · a3 1920 px · b1 e b2 conteúdo extremo · c1 vazia · d1 um item · prod endereço real em produção · render próprio imagem gerada à parte para um estado que não abre sozinho.

| Tela | Endereço | Arquivo | Capturas vistas | Auditada | Resultado |
|---|---|---|---|---|---|
| orcamentos | `/orcamentos` | `src/pages/quotes/QuotesListPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Lista central do vendedor: as colunas não cabem e o celular fica quase sem uso. |
| orc-dashboard | `/orcamentos/dashboard` | `src/pages/quotes/QuotesDashboardPage.tsx` | a1, a2, a3, c1 | sim | Só abre quando não há orçamento nenhum; com dados, cai. |
| orc-kanban | `/orcamentos/kanban` | `src/pages/quotes/QuotesKanbanPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Funil que mostra 3,4 de 7 etapas e não aceita soltar em etapa vazia. |
| orc-followups | `/orcamentos/follow-ups` | `src/pages/quotes/FollowUpsPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Exclui lembrete em um clique e gasta o topo repetindo números. |
| orc-templates | `/orcamentos/templates` | `src/pages/quotes/QuoteTemplatesPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Funciona no computador; no celular os cartões estouram e as ações somem. |
| orc-novo | `/orcamentos/novo` | `src/pages/quotes/QuoteBuilderPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Começa todo em vermelho e com campos estreitos demais. |
| orc-editar | `/orcamentos/a00433da-0000-4000-8000-000000000001/editar` | `src/pages/quotes/QuoteBuilderPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Editar esconde justamente os produtos e o total. |
| orc-ver | `/orcamentos/a00433da-0000-4000-8000-000000000001` | `src/pages/quotes/QuoteViewPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | O cliente certo aparece, mas o preço e o Editar não. |
| pedido-ver | `/pedidos/a00b050e-0000-4000-8000-000000000001` | `src/pages/orders/OrderViewPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Tela mais limpa do grupo; peca na largura e no celular. |
| crm-negocios | `/crm/negocios` | `src/pages/crm/CrmDealsPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Estados bem cobertos; a lista com dados não foi vista. |
| crm-negocio | `/crm/negocios/a0033708-0000-4000-8000-000000000001` | `src/pages/crm/CrmDealDetailPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Só os estados de carregar, erro e vazio foram vistos (título em px lido no código). |
| carrinhos | `/carrinhos` | `src/pages/products/CartsListPage.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Lista boa na estrutura, com só 5 linhas e erro disfarçado de vazio. |
| carrinho-ver | `/carrinhos/a001f683-0000-4000-8000-000000000001` | `src/pages/products/SellerCartsPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Não mostra o total nem a ação de fechar no computador. |
| home | `/` | `src/pages/Index.tsx` | a1, a2, a3, b1, b2, c1, d1 | sim | Os destaques ocupam a dobra e o catálogo só começa em y≈640 de 768. |
| filtros | `/filtros` | `src/pages/products/FiltersPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | A tela de filtrar perde os próprios controles por falta de largura. |
| produto-ver | `/produto/a00ae78b-0000-4000-8000-000000000001` | `src/pages/products/ProductDetail.tsx` | a1, a2, a3, b1, b2, c1 | sim | Preço e botão de orçamento ficam atrás de selos, foto e um título maior que o preço. |
| novidades | `/novidades` | `src/pages/products/NoveltiesPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Em 1366 abre sem nenhum produto na grade até a pessoa rolar. |
| reposicao | `/reposicao` | `src/pages/products/ReplenishmentsPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | O preço, dado que fecha a venda, não aparece em 1366. |
| calendario | `/calendario-comemorativo` | `src/pages/CommemorativeCalendarPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | O nome da data é a primeira coisa a ser cortada. |
| favoritos | `/favoritos` | `src/pages/products/FavoritesPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Enquanto carrega diz que não há favoritos, e os produtos ficam no pé da tela. |
| comparar | `/comparar` | `src/pages/products/ComparePage.tsx` | a1, a2, a3, b1, b2, c1 | sim | O estado vazio funciona; com produtos, o código não mostra o nome em cada card. |
| colecoes | `/colecoes` | `src/pages/collections/CollectionsHubPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Capas muito altas e números antes da lista atrasam achar a coleção. |
| colecao-ver | `/colecoes/a00bb573-0000-4000-8000-000000000001` | `src/pages/collections/CollectionDetailPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | No celular o cabeçalho ocupa quase toda a tela e corta botões. |
| colecao-b2b | `/colecoes/promo/item-0` | `src/pages/collections/B2bCollectionDetailPage.tsx` | a1, a2, a3 | sim | O conteúdo real não foi capturado; só carregamento e erro foram vistos. |
| estoque | `/estoque` | `src/pages/admin/StockDashboardPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Quem consulta estoque encontra dois painéis técnicos antes da busca e da tabela. |
| busca-preco | `/busca-preco` | `src/pages/tools/AdvancedPriceSearchPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | A pessoa não acha o botão Buscar e não consegue abrir o que encontrou. |
| mockup | `/mockup-generator` | `src/pages/mockups/MockupGenerator.tsx` | a1, a2, a3, b1, b2, c1 | sim | Fluxo completo, mas o topo ocupa ~350px e as mensagens iniciais se contradizem. |
| mockup-hist | `/mockups/historico` | `src/pages/mockups/MockupHistoryPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Histórico que mostra 1 item na primeira tela e esconde erro como lista vazia. |
| magic-up | `/magic-up` | `src/pages/tools/MagicUp.tsx` | a1, a2, a3, b1, b2, c1 | sim | Tela longa com inglês e códigos crus; a ação principal fica no fim da coluna. |
| match | `/match` | `src/pages/products/ProductMatchPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Boa ideia com lista estreita, coluna morta e mensagem errada durante a carga. |
| montar-kit | `/montar-kit` | `src/pages/kit-builder/KitBuilderPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Entrada clara, mas o tour ensina o caminho contrário ao recomendado. |
| meus-kits | `/meus-kits` | `src/pages/kit-builder/KitLibraryPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Estados bem feitos; o primeiro kit só aparece no fim da tela e a lixeira escapa do cartão. |
| raio-x | `/raio-x` | `src/pages/tools/VisualSearchPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Duas entradas para a mesma foto e linguagem de propaganda numa ferramenta de trabalho. |
| simulador | `/simulador` | `src/pages/tools/SimuladorWizard.tsx` | a1, a2, a3, b1, b2, c1 | sim | Bom passo a passo no computador; quebrado no celular. |
| sim-frete | `/simulador-frete` | `src/pages/freight/FreightSimulatorPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | A cotação, parte mais útil, está ilegível em toda tela de computador. |
| sim-precos | `/simulador-precos` | `src/pages/tools/PriceSimulatorPage.tsx` | a1, a2, a3, b1, c1 | sim | Três títulos empilhados, o do passo maior que o da página. |
| magazine | `/magazine` | `src/pages/magazine/MagazineListPage.tsx` | a1, a2, a3, b1, c1 | sim | Lista bem resolvida em estados, mas todas as capas parecem iguais. |
| magazine-templates | `/magazine/templates` | `src/pages/magazine/templates-gallery/MagazineTemplatesGalleryPage.tsx` | a1, a2, a3 | sim | Galeria bonita com o botão principal cortado a 1366. |
| magazine-editor | `/magazine/a007e140-0000-4000-8000-000000000001` | `src/pages/magazine/MagazineEditorPage.tsx` | a1, a2, a3, b1, c1 | sim | Editor completo e com bom retorno de salvamento; o topo ocupa metade da tela. |
| magazine-print | `/magazine/a007e140-0000-4000-8000-000000000001/print` | `src/pages/magazine/MagazinePrintPage.tsx` | a1, a2, a3 | sim | A única ação da tela está coberta pelo cabeçalho. |
| temas | `/admin/temas` | `src/pages/admin/AdminTemasPage.tsx` | a1, a2, a3 | sim | Densa e clara; nomes confusos e botão Salvar redundante com o salvamento automático. |
| dropbox | `/dropbox` | `src/pages/tools/DropboxBrowserPage.tsx` | a1, a2, a3 | sim | Só vista desconectada; a lista de arquivos foi avaliada apenas no código. |
| simulacao | `/simulacao` | `src/pages/Simulation.tsx` | a1, a2, a3 | sim | Tela de desenvolvedor com cartões ilegíveis no tema escuro. |
| external-db-test | `/external-db-test` | `src/pages/system/ExternalDatabaseTest.tsx` | a1, a2, a3 | sim | Tela técnica: o conteúdo é JSON cru; baixa prioridade. |
| dashboard | `/dashboard` | `src/pages/CustomizableDashboard.tsx` | a1, a2, a3, c1 | sim | Painel útil, mas longo (5.882px), com molduras vazias e atalhos que não chegam aonde prometem. |
| clientes | `/clientes` | `src/pages/clients/ClientsPage.tsx` | a1, a2, a3, b1, b2, c1, render próprio | sim | Lista em cartões altos demais, que corta em 200 sem avisar e esquece a busca. |
| cliente-ver | `/clientes/a00bff50-0000-4000-8000-000000000001` | `src/pages/clients/ClientDetailPage.tsx` | a1, a2, a3, b1, b2, c1, render próprio | sim | Ficha simples, com o nome cortado e os valores no menor tamanho da linha. |
| intel-comercial | `/inteligencia-comercial` | `src/pages/bi/CommercialIntelligencePage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Tela rica, em letra miúda: o número principal tem tamanho de texto comum. |
| bi | `/ferramentas/bi` | `src/pages/bi/BusinessIntelligencePage.tsx` | a1, a2, a3, b1, b2, c1, render próprio | sim | A tela mais longa e desigual do grupo: 48px ao lado de 10px, jargão e tour automático. |
| bi-comparar | `/ferramentas/bi/comparar` | `src/pages/clients/ClientComparatorPage.tsx` | a1, a2, a3 | sim | Tela simples, com título menor e identidade própria em relação às vizinhas. |
| cobertura | `/ferramentas/cobertura` | `src/pages/tools/CoverageInsightsDashboardPage.tsx` | a1, a2, a3 | sim | Ferramenta técnica dentro do sistema de vendas, com controle e tabela sem o padrão da casa. |
| tendencias | `/tendencias` | `src/pages/bi/TrendsPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Boa estrutura, mas não dá para ler o período e o tour nasce tapado. |
| login | `/login` | `src/pages/auth/Auth.tsx` | a1 (redirecionado), a2 (redirecionado), prod, render próprio | sim | No computador funciona; no celular a propaganda esconde o formulário. |
| reset-password | `/reset-password` | `src/pages/auth/ResetPassword.tsx` | a1, a2, prod, render próprio | sim | Fluxo correto, com textos rebuscados ("nova chave de acesso"). |
| forgot-conf | `/forgot-password-confirmation` | `src/pages/auth/ForgotPasswordConfirmation.tsx` | a1, a2, prod | sim | Confirmação maior que a tela, com ação principal que pode não servir. |
| sso-callback | `/auth/callback` | `src/pages/auth/SSOCallbackPage.tsx` | a1 (redirecionado), a2 (redirecionado), render próprio | sim | Tela de passagem correta, com linguagem técnica e sem saída manual. |
| unauthorized | `/unauthorized` | `src/components/access/UnauthorizedPage.tsx` | a1, a2, prod | sim | Explica o bloqueio, mas com código técnico e três saídas iguais. |
| termos | `/termos` | `src/pages/auth/TermsPage.tsx` | a1, a2, prod | sim | Texto jurídico curto, com título e fundo que atrapalham a leitura. |
| privacidade | `/privacidade` | `src/pages/auth/PrivacyPage.tsx` | a1, a2, prod | sim | Mesmos problemas de Termos. |
| revista-publica | `/revista-publica/item-0` | `src/pages/magazine/PublicMagazineView.tsx` | a1, a2, a3, b1, c1, render próprio | sim | Vitrine bonita que o cliente vê pela metade e cercada de botões. |
| revista-destinatario | `/r/item-0` | `src/pages/magazine/RecipientMagazineView.tsx` | a1, a2, a3 | sim | Só vista no estado indisponível; com a revista aberta herda os achados da revista pública. |
| aprovar | `/aprovar/item-0` | `src/pages/public/QuoteApprovalPage.tsx` | a1, a2, a3, b1, render próprio | sim | A página decisiva para o cliente mostra a validade errada e corta os itens. |
| aprovacao | `/aprovacao/item-0` | `src/pages/quotes/PublicQuoteApprovalPage.tsx` | a1, a2, a3, b1, c1, render próprio | sim | Mais completa que /aprovar, mas espremida no celular e com o total escondido. |
| magazine-print-pub | `/magazine/print` | `src/pages/magazine/MagazinePrintPage.tsx` | a1, a2, a3, render próprio | sim | Funciona no computador; no celular o botão tampa a capa. |
| nao-encontrada | `/rota-inexistente` | `src/pages/NotFound.tsx` | a1, a2, prod | sim | O número 404 é o maior elemento e o botão de saída fica sem texto visível. |
| admin-usuarios | `/admin/usuarios` | `src/pages/admin/AdminUsuariosPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Lista útil só depois de rolar, com duas colunas de cabeçalho trocado |
| admin-usuarios-promover | `/admin/usuarios/promover` | `src/pages/admin/AdminPromoverUsuarioPage.tsx` | a1, a2, a3, c1 | sim | Quadro explicativo ocupa mais que a lista de agentes |
| admin-vinculos-vendedor-crm | `/admin/vinculos-vendedor-crm` | `src/pages/admin/AdminCrmSellerLinksPage.tsx` | a1, a2, a3, c1 | sim | Tela clara, com erro técnico e ícones maiores que os números |
| admin-limites-desconto | `/admin/limites-desconto` | `src/pages/admin/SellerDiscountLimitsAdminPage.tsx` | a1, a2, a3, c1 | sim | 72 campos sem rótulo visível em página de 7.527px |
| admin-rls-denials | `/admin/rls-denials` | `src/pages/admin/RlsDenialsAdminPage.tsx` | a1, a2, a3, c1 | sim | Filtros e resumos escondem a lista de eventos |
| admin-auditoria-propriedade | `/admin/auditoria-propriedade` | `src/pages/admin/OwnershipAuditAdminPage.tsx` | a1, a2, a3, c1 | sim | Diz "nenhum problema" sem ter verificado; com dados a tela não abriu nos prints |
| admin-cadastros | `/admin/cadastros` | `src/pages/admin/AdminCadastrosPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Tela central com abas inalcançáveis e ações invisíveis |
| admin-colaboradores | `/admin/colaboradores` | `src/pages/admin/AdminColaboradoresPage.tsx` | a1, a2, a3, c1 | sim | Consulta simples; faltam bons estados |
| admin-produtos-sem-foto | `/admin/produtos-sem-foto` | `src/pages/admin/AdminProdutosSemFotoPage.tsx` | a1, a2, a3, c1 | sim | Ações empilhadas dobram a altura da linha |
| admin-tags-automaticas | `/admin/tags-automaticas` | `src/pages/admin/AdminTagsAutomaticasPage.tsx` | a1, a2, a3, c1 | sim | Boa estrutura; quebra no celular |
| admin-grupos-similares | `/admin/grupos-similares` | `src/pages/admin/AdminGruposSimilaresPage.tsx` | a1, a2, a3, c1 | sim | Consistente; lista de 48 sem paginação |
| admin-faqs | `/admin/faqs` | `src/pages/admin/AdminFaqsPage.tsx` | a1, a2, a3, c1 | sim | Boa; pequenos desalinhamentos |
| admin-descontinuados | `/admin/descontinuados` | `src/pages/admin/AdminDescontinuadosPage.tsx` | a1, a2, a3, c1 | sim | Dois painéis de apoio (345px) vêm antes da lista principal |
| admin-cadastros-produto-ver | `/admin/cadastros/produto/a00ae78b-0000-4000-8000-000000000001` | `src/pages/admin/AdminProductFormPage.tsx` | a1, a2, a3, c1 | sim | Produto em edição sem título visível |
| admin-frete | `/admin/frete` | `src/pages/admin/AdminFreteSettingsPage.tsx` | a1, a2, a3, c1 | sim | Bom formulário; largura foge das demais telas |
| admin-permissoes | `/admin/permissoes` | `src/pages/admin/PermissionsPage.tsx` | a1, a2, a3, c1 | sim | Hierarquia invertida e exclusão sem aviso |
| admin-roles | `/admin/roles` | `src/pages/admin/RolesPage.tsx` | a1, a2, a3, c1 | sim | Mesmos problemas de Permissões, em inglês |
| admin-role-permissoes | `/admin/role-permissoes` | `src/pages/admin/RolePermissionsPage.tsx` | a1, a2, a3, c1 | sim | Duas listas para a mesma tarefa |
| admin-video-variantes | `/admin/video-variantes` | `src/pages/admin/AdminVideoVariantsPage.tsx` | a1, a2, a3, c1 | sim | Lista ilegível por mostrar códigos internos |
| admin-kit-templates | `/admin/kit-templates` | `src/pages/admin/KitTemplatesAdminPage.tsx` | a1, a2, a3, c1 | sim | Letra gigante esconde o próprio nome |
| admin-kit-templates-metricas | `/admin/kit-templates/metricas` | `src/pages/admin/KitTemplatesMetricsPage.tsx` | a1, a2, a3, c1 | sim | Relatório simples; "Templates ativos" conta todos |
| admin-embalagens | `/admin/embalagens` | `src/pages/admin/AdminEmbalagensPage.tsx` | a1, a2, a3, c1 | sim | A lista que pede ação fica por último |
| admin-embalagens-ferramentas | `/admin/embalagens/ferramentas` | `src/pages/admin/AdminEmbalagensFerramentasPage.tsx` | a1, a2, a3, c1 | sim | Correta; volta escondida |
| admin-uso-do-catalogo | `/admin/uso-do-catalogo` | `src/pages/admin/AdminUsoCatalogoPage.tsx` | a1, a2, a3, c1 | sim | Muito texto antes do número |
| admin-datas-comemorativas | `/admin/datas-comemorativas` | `src/pages/admin/AdminDatasComemorativasPage.tsx` | a1, a2, a3, c1 | sim | Lista quebra no celular |
| admin-aprovacoes-desconto | `/admin/aprovacoes-desconto` | `src/pages/admin/DiscountApprovalsPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Com dados não abriu nos prints; provável efeito dos dados fictícios |
| admin-aprovacoes-desconto-ver | `/admin/aprovacoes-desconto/a00cf6c5-0000-4000-8000-000000000001` | `src/pages/admin/DiscountRequestDetailPage.tsx` | a1, a2, a3, c1 | sim | Detalhe sem título de página e com volta errada |
| admin-alertas | `/admin/alertas` | `src/pages/admin/AdminAlertasPage.tsx` | a1, a2, a3, b1, b2, c1 | sim | Boa; zero crítico não deveria ser vermelho |
| admin-experiencia-usuario | `/admin/experiencia-usuario` | `src/pages/admin/AdminExperienciaUsuarioPage.tsx` | a1, a2, a3, c1 | sim | Tela em branco quando não há dado |
| admin-seo-catalogo | `/admin/seo-catalogo` | `src/pages/admin/AdminSeoCatalogoPage.tsx` | a1, a2, a3, c1 | sim | Termos técnicos: "meta title", "schema.org" |
| admin-plano-compra-ruptura | `/admin/plano-compra-ruptura` | `src/pages/admin/RupturePurchasePlanPage.tsx` | a1, a2, a3, c1 | sim | Vazio correto, sem data nem botão de atualizar |
| admin-novidades-pipeline | `/admin/novidades-pipeline` | `src/pages/admin/AdminNovidadesPipelinePage.tsx` | a1, a2, a3, c1 | sim | Aviso repete o que o cartão já diz |
| admin-saude-fiscal | `/admin/saude-fiscal` | `src/pages/admin/AdminSaudeFiscalPage.tsx` | a1, a2, a3, c1 | sim | "À venda" em vermelho parece erro |
| admin-promessas-fornecedor | `/admin/promessas-fornecedor` | `src/pages/admin/AdminPromessasFornecedorPage.tsx` | a1, a2, a3, c1 | sim | Explicação maior que o dado |
| admin-curva-abc | `/admin/curva-abc` | `src/pages/admin/AdminCurvaAbcPage.tsx` | a1, a2, a3, c1 | sim | Clara; números em formato americano |
| admin-fila-imagens-asia | `/admin/fila-imagens-asia` | `src/pages/admin/AdminFilaImagensAsiaPage.tsx` | a1, a2, c1, a3 | sim | Bons estados de erro, mas sem dados a tela fica em branco (backlog). |
| admin-categoria-a-revisar | `/admin/categoria-a-revisar` | `src/pages/admin/AdminCategoriaRevisarPage.tsx` | a1, a2, c1 | sim | Fluxo claro; falta rótulo na busca (backlog). |
| admin-dados-backend | `/admin/dados-backend` | `src/pages/admin/AdminDadosBackendPage.tsx` | a1, a2, c1, a3 | sim | Única tela do grupo que guarda a escolha no endereço. |
| admin-seguranca | `/admin/seguranca` | `src/pages/admin/AdminSegurancaPage.tsx` | a1, a2, c1, a3 | sim | Três números/títulos do mesmo peso disputam atenção. A lista de nomes sobreposta é efeito dos dados simulados. |
| admin-seguranca-acesso | `/admin/seguranca-acesso` | `src/pages/admin/AdminSegurancaAcessoPage.tsx` | a1, a2, c1 | sim | Tela carregada: ação perigosa em destaque, aba morta e plural errado (backlog). |
| admin-seguranca-chaves | `/admin/seguranca/chaves` | `src/pages/admin/AdminSegurancaChavesPage.tsx` | a1, a2, c1, a3 | sim | Duas abas ficam invisíveis em 1366 (backlog). |
| admin-seguranca-exemplos-challenge | `/admin/seguranca/exemplos-challenge` | `src/pages/admin/DevChallengeExamplesPage.tsx` | a1, a2, c1 | sim | Página de demonstração para desenvolvedor, baixo uso. |
| admin-seguranca-migracao-papeis | `/admin/seguranca/migracao-papeis` | `src/pages/admin/AdminMigracaoPapeisPage.tsx` | a1, a2, c1 | sim | Troca de papéis em lote sem confirmação e com textos em SQL (E111). |
| admin-prompts-ia | `/admin/prompts-ia` | `src/pages/admin/AdminPromptsIAPage.tsx` | a1, a2, c1 | sim | Tela legada: o próprio aviso diz que editar não muda nada. |
| admin-validade-precos | `/admin/validade-precos` | `src/pages/admin/PriceFreshnessSettings.tsx` | a1, a2, c1, a3 | sim | Produto aparece só por código de 36 caracteres (backlog). |
| admin-badges-inteligencia | `/admin/badges-inteligencia` | `src/pages/admin/IntelligenceBadgeSettingsPage.tsx` | a1, a2, c1, a3 | sim | Tela simples; texto técnico ("limiar", nome de coluna) e largura diferente das demais (backlog). |
| admin-telemetria | `/admin/telemetria` | `src/pages/admin/AdminTelemetriaPage.tsx` | a1, a2, c1 | sim | Página de 12.199px com 291 textos menores que 12px; botões cortados no celular (backlog). |
| admin-diagnosticos | `/admin/diagnosticos` | `src/pages/admin/AdminDiagnosticosPage.tsx` | a1, a2, c1 | sim | Só ~3,5 cartões por tela e nenhum destaque (backlog). |
| admin-ema-health | `/admin/ema-health` | `src/pages/admin/EmaHealthPage.tsx` | a1, a2, c1 | sim | Vocabulário técnico (crons, mat.view, ETL) e erro que quebra no celular. |
| admin-v4-callbacks | `/admin/v4-callbacks` | `src/pages/admin/AdminV4CallbacksPage.tsx` | a1, a2, c1 | sim | A lista de falhas, que é o motivo da tela, começa em y=1030 (backlog). |
| admin-design-tokens | `/admin/design-tokens` | `src/pages/admin/AdminDesignTokensPage.tsx` | a1, a2, c1 | sim | Referência desatualizada: diz "Orange Premium" e o sistema é azul; selo "WCAG AA validado" não confere. |
| admin-client-performance | `/admin/client-performance` | `src/pages/admin/AdminClientPerformancePage.tsx` | a1, a2, c1 | sim | Título em inglês e tabela fora da primeira tela (y=960); "Limpar Logs" só afeta dados locais. |
| admin-rate-limit | `/admin/rate-limit` | `src/pages/system/RateLimitDashboardPage.tsx` | a1, a2, c1 | sim | Só 4 linhas visíveis e erro disfarçado de vazio (E117, backlog, E069). |
| admin-workflows | `/admin/workflows` | `src/pages/admin/AdminWorkflowsPage.tsx` | a1, a2, c1 | sim | Bons estados; nome do fluxo cortado (backlog). |
| admin-login-attempts | `/admin/login-attempts` | `src/pages/admin/AdminLoginAttemptsPage.tsx` | a1, a2, c1, a3 | sim | 3 linhas visíveis e cores trocadas (backlog). |
| admin-sessoes | `/admin/sessoes` | `src/pages/admin/AdminSessionsPage.tsx` | a1, a2, c1, a3 | sim | Boa confirmação; pouca densidade (backlog). |
| admin-external-db | `/admin/external-db` | `src/pages/admin/AdminExternalDbPage.tsx` | a1, a2, c1 | sim | Só uma ação principal (bom), mas ela some no celular; "mismatches" e "required" em inglês. |
| admin-consumo-ia | `/admin/consumo-ia` | `src/pages/admin/AdminAiUsagePage.tsx` | a1, a2, c1 | sim | Pessoa por código, dólar em formato americano e pizza ilegível (backlog). |
| admin-conexoes | `/admin/conexoes` | `src/pages/admin/AdminConexoesPage.tsx` | a1, a2, c1, a3 | sim | Tela mais problemática do grupo (E010, E068; os outros dois, backlog). |
| admin-conexoes-status | `/admin/conexoes/status` | `src/pages/admin/AdminConexoesStatusPage.tsx` | a1, a2, c1 | sim | Nomes de tabela e de variável no lugar de nomes de negócio; botão de recarregar sem nome (backlog). |
| admin-status | `/admin/status` | `src/pages/system/SystemStatusPage.tsx` | a1, a2, c1, a3 | sim | "Sistema Operacional" lê-se como Windows; o certo seria "Tudo funcionando". Largura própria (backlog). |
| admin-rbac-rotas | `/admin/rbac-rotas` | `src/pages/admin/AdminRbacRoutesPage.tsx` | a1, a2, c1 | sim | 2 linhas visíveis e coluna "Abrir" escondida (backlog). |
| admin-storage-test | `/admin/storage-test` | `src/pages/admin/StorageTestPage.tsx` | a1, a2, c1 | sim | Só auditada por código; a captura mostra a tela de falha (backlog). |
| admin-qa | `/admin/qa` | `src/pages/QAPage.tsx` | a1, a2, c1 | sim | Página de teste para desenvolvedor. |
| admin-qa-sidebar | `/admin/qa/sidebar` | `src/pages/SidebarQAPage.tsx` | a1, a2, c1 | sim | Página de teste; a amostra clara não prova o que promete. |
| admin-audit-suite | `/admin/audit-suite` | `src/components/audit/AuditReport.tsx` | a1, a2, c1, a3 | sim | 8 linhas visíveis (bom); vazio quase apagado e largura própria (backlog). |
| admin-observabilidade | `/admin/observabilidade` | `src/pages/admin/ObservabilityDashboard.tsx` | a1, a2, c1 | sim | Pior leitura do grupo: textos claros sobre branco (E045). |
| admin-infra-ops | `/admin/infra-ops` | `src/pages/admin/AdminInfraOpsPage.tsx` | a1, a2, c1 | sim | Bons textos de vazio; seletor ilegível (E045). |
| admin-cloudflare-images | `/admin/cloudflare-images` | `src/pages/admin/AdminCloudflareImagesPage.tsx` | a1, a2, c1 | sim | Vista só no estado vazio; erro aparece como lista vazia. |
| admin-saude-banco | `/admin/saude-banco` | `src/pages/admin/AdminSaudeBancoPage.tsx` | a1, a2, c1, a3 | sim | Com resposta vazia não explica nada. |

### 7.2 Componentes base (`src/components/ui`)

Todos auditados.

| Arquivo | Importações | hover | focus-visible | active | disabled | loading | erro | raio | altura | Observação |
|---|---|---|---|---|---|---|---|---|---|---|
| `CategoryIcon.tsx` | 1 | não | global | não | não | não | não | — | — | ok |
| `ColorSwatchPicker.tsx` | 3 | sim(6) | sim(6) | não | não | não | não | full | h-4 min-h-[var | ok |
| `ConfirmDialog.tsx` | 55 | sim(9) | global | sim(1) | sim(2) | sim(20) | não | full lg md xl | h-1 h-3.5 h-9 h-[18px] h-[26px] h-[3px] min-h-[26px] | botões de 26px (backlog) |
| `DataCard.tsx` | 0 | sim(2) | global | não | não | não | não | lg md | h-3 h-4 h-5 h-6 | sem uso (backlog) |
| `FocusTrap.tsx` | 3 | não | global | não | sim(4) | não | não | lg | — | AccessibleModal exportado sem uso |
| `FormSection.tsx` | 1 | sim(1) | global | não | não | não | não | md | h-5 | 1 uso; FormDivider e FormActions sem uso |
| `LoadingState.tsx` | 0 | não | global | não | não | sim(19) | não | full md t-lg | h-1.5 h-10 h-2 h-20 h-3 h-4 h-6 h-8 | sem uso; candidato a Spinner oficial (backlog) |
| `OptimizedImage.tsx` | 29 | não | global | não | não | sim(5) | sim(3) | — | h-6 h-8 h-full | ok; tem carregando e erro |
| `ShortcutsHelpDialog.tsx` | 1 | sim(3) | global | não | não | não | não | rounded lg | h-3.5 h-5 h-8 | ok; 1 uso |
| `StatusBadge.tsx` | 0 | não | global | sim(6) | não | sim(10) | sim(3) | full | h-3 | sem uso; branco sobre verde 1,64:1 (backlog) |
| `accordion.tsx` | 13 | sim(1) | global | não | não | não | não | — | h-4 | sublinha no mouse; sem foco próprio (usa o global) |
| `alert-dialog.tsx` | 37 | não | global | não | não | não | sim(1) | 2xl | — | raio 2xl, diferente do Dialog (backlog) |
| `alert.tsx` | 40 | não | global | não | não | não | não | lg | — | só default e destructive; falta warning/info |
| `aspect-ratio.tsx` | 1 | não | global | não | não | não | não | — | — | ok |
| `avatar.tsx` | 4 | não | global | não | não | não | não | full | h-10 h-full | ok |
| `badge.tsx` | 549 | sim(13) | só focus:(4) | sim(2) | não | não | não | full | — | estático com efeito de botão; sem warning/info (E076) |
| `breadcrumb.tsx` | 3 | sim(2) | sim(5) | sim(2) | sim(1) | não | não | sm | h-4 h-9 | ok |
| `button.tsx` | 725 | sim(14) | sim(4) | sim(14) | sim(4) | não | não | lg xl | h-10 h-11 h-12 h-14 h-9 min-h-[36px] min-h-[44px] min-h-[48px] min-h-[56px] | pula 2px e encolhe no mouse; sem loading; 10 variantes, 3 repetidas (E071, backlog, E074, E118) |
| `calendar.tsx` | 7 | sim(3) | sim(9) | não | sim(2) | não | não | full none | h-11 h-5 h-full md:h-3 md:h-5 | ok |
| `card.tsx` | 411 | não | global | não | não | não | não | 2xl | — | sobe 4px sem ser clicável; título 24px (E067, E069, E070) |
| `carousel.tsx` | 0 | não | global | não | sim(2) | não | não | full | h-4 h-8 | sem uso (backlog) |
| `chart.tsx` | 1 | não | global | não | não | não | não | [2px] md | h-2 h-2.5 h-3 | ok; 1 uso |
| `checkbox.tsx` | 32 | sim(2) | sim(5) | sim(1) | sim(2) | não | não | md | h-4 h-5 | cresce 5% no mouse; borda azul já desligado |
| `collapsible.tsx` | 30 | não | global | não | não | não | não | — | — | ok (sem estilo) |
| `command.tsx` | 8 | não | só focus:(2) | não | sim(4) | não | não | 2xl md sm | h-11 h-12 h-4 h-5 h-full h-px | linha de 44/48px; raio 2xl |
| `currency-input.tsx` | 4 | não | sim(1) | não | sim(4) | não | sim(10) | — | — | único campo com erro visual próprio |
| `date-picker-field.tsx` | 4 | sim(6) | sim(2) | não | sim(10) | não | sim(4) | full md sm | h-3 h-3.5 h-4 h-5 h-7 h-9 | "Hoje" em vermelho (backlog) |
| `dialog.tsx` | 153 | sim(3) | sim(2) | não | sim(1) | não | não | sm xl | h-4 | borda 2px, raio xl; foco do X em focus: (backlog) |
| `drawer.tsx` | 1 | não | global | não | não | não | não | full t-xl | h-2 h-auto | fundo preto fixo; 1 uso (backlog) |
| `dropdown-menu.tsx` | 40 | sim(2) | só focus:(8) | sim(2) | sim(6) | não | não | md sm xl | h-2 h-3.5 h-4 h-px | negrito no foco desloca o texto (backlog) |
| `form.tsx` | 0 | não | global | não | não | não | sim(9) | — | — | sem uso; tem aria-invalid e mensagem prontos (proposta) |
| `hover-card.tsx` | 3 | não | global | não | não | não | não | md | — | raio md, diferente do Popover |
| `input-otp.tsx` | 1 | não | global | não | sim(2) | não | não | l-md r-md | h-10 h-4 | 40px, menor que os 44px dos campos |
| `input.tsx` | 303 | sim(2) | sim(4) | não | sim(2) | não | não | lg | h-11 | 44px; sem erro (E075, E114) |
| `kpi-card.tsx` | 5 | sim(1) | global | não | não | não | não | md | h-10 h-2.5 h-3 | rótulo 10px e valor 14px; botão de ajuda com ícone de 10px (E058, E073) |
| `label.tsx` | 157 | sim(1) | global | sim(1) | sim(2) | não | não | — | — | fica azul no mouse (backlog) |
| `pagination.tsx` | 1 | não | global | não | não | não | não | — | h-4 h-9 | inglês; usada em 1 tela (backlog) |
| `popover.tsx` | 48 | não | global | não | não | não | não | xl | — | raio xl e borda 2px (backlog) |
| `progress.tsx` | 20 | não | global | não | não | não | não | full | h-4 h-full | 16px; 92% trocam (backlog) |
| `radio-group.tsx` | 6 | não | sim(3) | não | sim(2) | não | não | full | h-2.5 h-5 | ok |
| `scroll-area.tsx` | 90 | não | global | não | não | não | não | [inherit] full | h-2.5 h-full | ok |
| `select.tsx` | 161 | sim(3) | só focus:(6) | não | sim(4) | não | não | lg md | h-11 h-3.5 h-4 h-[var h-px | pula 2px; foco também no clique; sem erro (backlog, E114) |
| `separator.tsx` | 33 | não | global | não | não | não | não | — | h-[1px] h-full | ok |
| `sheet.tsx` | 23 | sim(1) | só focus:(4) | não | sim(1) | não | não | sm | h-4 h-full | "Close" em inglês; abre em 400ms reais (backlog) |
| `sidebar.tsx` | 0 | sim(17) | sim(10) | sim(4) | sim(8) | não | não | lg md xl | h-12 h-4 h-5 h-7 h-8 h-full h-svh min-h-0 min-h-[calc min-h-svh | sem uso, 736 linhas (backlog) |
| `skeleton.tsx` | 285 | não | global | não | não | não | não | md | — | ok; 285 arquivos |
| `slider.tsx` | 14 | não | sim(4) | não | sim(2) | não | não | full | h-2 h-6 h-full md:h-5 | ok; 24px no toque, 20px no computador |
| `sonner.tsx` | 1 | não | global | não | não | não | não | — | min-h-[44px] | ok |
| `stat-card.tsx` | 1 | sim(3) | global | não | não | não | não | full lg xl | h-12 h-24 h-4 h-6 h-9 | ícone branco 1,64 a 2,79:1; <div onClick> sem teclado, mas nenhum uso passa onClick (backlog) |
| `switch.tsx` | 77 | não | sim(4) | sim(1) | sim(2) | não | não | full | h-5 h-6 | desligado quase invisível, 1,39:1 (E103) |
| `table.tsx` | 86 | sim(1) | global | não | não | não | não | — | h-12 | cabeçalho 48px e célula p-4 (E072) |
| `tabs.tsx` | 51 | sim(2) | sim(8) | sim(1) | sim(2) | não | não | lg md | h-11 | borda de 2px; 20 de 50 usos trocam a altura/fundo |
| `textarea.tsx` | 70 | sim(2) | sim(4) | não | sim(2) | não | não | lg | min-h-[80px] | sem erro (E114) |
| `timeline.tsx` | 2 | sim(1) | global | não | não | não | não | full | h-8 | ok; 2 usos |
| `toggle-group.tsx` | 5 | não | global | não | não | não | não | — | — | herda toggle |
| `toggle.tsx` | 2 | sim(4) | sim(4) | não | sim(2) | não | não | md | h-10 h-11 h-9 | borda e altura diferentes do botão (40/36/44) |
| `tooltip.tsx` | 172 | não | só focus:(3) | não | não | não | não | md | — | cor fixa #1a1a1a (backlog) |
| `truncated-tooltip.tsx` | 4 | não | global | não | não | não | não | — | — | herda tooltip |

Obs.: "loading" e "erro" contam palavras do estado no arquivo; em accordion, dialog e outros sem interação de dados o "não" é esperado.

### 7.3 Componentes compartilhados

Contado pelo script da auditoria. Telas = arquivos de `src/pages` importados pelas rotas (151). A conta segue importações diretas e indiretas, então é "a tela alcança o componente", não "aparece na primeira dobra". Os 45 itens com 45 telas entram em bloco: chegam por dependência comum e a cobertura real deles é menor. NÃO VERIFICADO tela a tela.

| Componente | Telas que alcançam | Importadores diretos |
|---|---|---|
| seo/PageSEO.tsx | 124 | 125 |
| simulator/ScenarioComparison.tsx | 47 | 1 |
| a11y/AccessibilityProvider.tsx | 45 | 1 |
| a11y/AriaLive.tsx | 45 | 2 |
| a11y/VisuallyHidden.tsx | 45 | 2 |
| catalog/BulkVariantWizard.tsx | 45 | 11 |
| common/EntityBadge/EntityBadge.tsx | 45 | 1 |
| common/SocialProof.tsx | 45 | 2 |
| favorites/FavoritesSortBar.tsx | 45 | 3 |
| filters/ColorGroupFilter.tsx | 45 | 3 |
| filters/CommemorativeDateFilter.tsx | 45 | 1 |
| filters/DebouncedPriceInput.tsx | 45 | 2 |
| filters/ExternalCategoryFilter.tsx | 45 | 3 |
| filters/FilterPanel.tsx | 45 | 15 |
| filters/InlineColorGroupFilter.tsx | 45 | 2 |
| filters/filter-panel/FilterPanelHeader.tsx | 45 | 1 |
| filters/filter-panel/FilterSection.tsx | 45 | 2 |
| filters/filter-panel/sections/MaterialsFilter.tsx | 45 | 1 |
| filters/filter-panel/sections/RamosFilter.tsx | 45 | 1 |
| filters/filter-panel/sections/SimpleFilters.tsx | 45 | 1 |
| filters/filter-panel/sections/SizeFilter.tsx | 45 | 1 |
| filters/filter-panel/sections/SuppliersFilter.tsx | 45 | 1 |
| magic-up/AdImageResult.tsx | 45 | 4 |
| magic-up/MagicUpCurationStatus.tsx | 45 | 1 |
| magic-up/MagicUpQualityChecklist.tsx | 45 | 1 |
| magic-up/MagicUpQualityScore.tsx | 45 | 1 |
| magic-up/PromptBank.tsx | 45 | 4 |
| materials/MaterialBadge.tsx | 45 | 2 |
| mockup/AreaCard.tsx | 45 | 1 |
| mockup/ArtFileUpload.tsx | 45 | 2 |
| mockup/CompanyAvatar.tsx | 45 | 1 |
| mockup/LogoColorAnalyzer.tsx | 45 | 1 |
| mockup/MockupCatalogStates.tsx | 45 | 1 |
| mockup/MockupClientSelector.tsx | 45 | 1 |
| mockup/MockupColorSelector.tsx | 45 | 1 |
| mockup/MockupConfigPanel.tsx | 45 | 4 |
| mockup/MockupConfigPanelLoadError.tsx | 45 | 2 |
| mockup/MockupPhotoPicker.tsx | 45 | 1 |
| mockup/MockupProductSelector.tsx | 45 | 4 |
| mockup/MockupSuccessToast.tsx | 45 | 1 |
| mockup/MultiAreaManager.tsx | 45 | 8 |
| mockup/TechniqueTooltip.tsx | 45 | 1 |
| mockup/TemplatePreview.tsx | 45 | 1 |
| products/ColumnSelector.tsx | 45 | 21 |
| ramo-atividade/RamoAtividadeBadge.tsx | 45 | 1 |
| ramo-atividade/RamoAtividadeGroupAccordion.tsx | 45 | 1 |
| ramo-atividade/SegmentoCheckbox.tsx | 45 | 1 |
| common/EmptyState.tsx | 14 | 17 |
| shared/Clickable.tsx | 14 | 15 |
| loading/ModernSkeletons.tsx | 13 | 9 |
| products/PriceFreshnessBadge.tsx | 13 | 8 |
| products/LayoutPopover.tsx | 9 | 9 |
| products/share/ShareContactSelector.tsx | 9 | 5 |
| quotes/CompanyContactSelector.tsx | 9 | 5 |
| quotes/QuoteBuilderStepper.tsx | 9 | 3 |
| quotes/company-contact/CompanySearchDropdown.tsx | 9 | 1 |
| quotes/company-contact/ContactSelector.tsx | 9 | 1 |
| quotes/company-contact/shared-types.tsx | 9 | 3 |
| cart/BundleSuggestionCard.tsx | 8 | 2 |
| cart/CartCompanyPicker.tsx | 8 | 3 |
| cart/CartCompanyPickerDialog.tsx | 8 | 5 |
| cart/CartSelectorDialog.tsx | 8 | 6 |
| layout/SkeletonLoaders.tsx | 8 | 5 |
| loading/SkeletonMonitor.tsx | 8 | 1 |
| products/ColorTooltipContent.tsx | 8 | 3 |
| products/QuickAddToQuote.tsx | 8 | 8 |
| products/SingleVariantPicker.tsx | 8 | 2 |
| shared/ColorSwatch.tsx | 8 | 3 |
| collections/AddToCollectionModal.tsx | 7 | 9 |
| common/SelectionCheckbox.tsx | 7 | 10 |
| products/GenderBadge.tsx | 7 | 3 |
| products/ProductCategoryBadges.tsx | 7 | 4 |
| products/ProductColorSelector.tsx | 7 | 1 |
| products/ProductColorSwatches.tsx | 7 | 10 |
| products/ProductQuickView.tsx | 7 | 5 |
| products/VariantPickerDialog.tsx | 7 | 12 |
| products/quick-view/QuickViewBundleSuggestions.tsx | 7 | 1 |
| products/share/PhotoSelector.tsx | 7 | 1 |
| products/share/SharePreviewDialog.tsx | 7 | 7 |
| products/share/WhatsAppPreview.tsx | 7 | 3 |
| dev/DevOnly.tsx | 6 | 3 |
| errors/EnhancedErrorBoundary.tsx | 6 | 6 |
| layout/AppLogo.tsx | 6 | 6 |
| products/NoveltyBadge.tsx | 6 | 3 |
| products/ProductCardActions.tsx | 6 | 2 |
| products/ProductListItem.tsx | 6 | 6 |
| products/ProductStatusBadge.tsx | 6 | 4 |
| products/list-item/ListItemActions.tsx | 6 | 1 |
| quotes/ProductThumb.tsx | 6 | 4 |
| catalog/BulkAddToCartModal.tsx | 5 | 4 |
| common/IntelligenceBadges.tsx | 5 | 2 |
| errors/SectionErrorBoundary.tsx | 5 | 6 |
| freight-plan/FreightMissingActions.tsx | 5 | 2 |
| freight-plan/FreightPlanPanel.tsx | 5 | 4 |
| products/BulkActionBar.tsx | 5 | 5 |
| common/BackButton.tsx | 4 | 4 |
| favorites/FavoritesClientPicker.tsx | 4 | 4 |
| freight-plan/ProductionLeadTimeCard.tsx | 4 | 4 |
| products/ProductCard.tsx | 4 | 3 |
| products/ProductCardImage.tsx | 4 | 1 |
| products/ProductCustomizationOptions.tsx | 4 | 2 |
| products/ProductHoverPreview.tsx | 4 | 1 |
| products/ProductSales90dButton.tsx | 4 | 1 |
| products/ProductTableSortHeader.tsx | 4 | 1 |
| products/ProductTableView.tsx | 4 | 4 |
| products/customization/ConfigurationPanelV6.tsx | 4 | 1 |
| products/customization/LocationPanel.tsx | 4 | 1 |
| products/customization/PriceStatusNotices.tsx | 4 | 1 |
| products/customization/TechniqueCard.tsx | 4 | 1 |
| products/table-view/ProductTableRow.tsx | 4 | 1 |
| products/table-view/TableRowActions.tsx | 4 | 1 |
| quotes/EngravingBadge.tsx | 4 | 3 |
| quotes/QuoteBuilderProductSearch.tsx | 4 | 3 |
| quotes/QuoteItemsList.tsx | 4 | 2 |
| quotes/QuoteProductColorSelector.tsx | 4 | 1 |
| word-magic/WordMagicBadge.tsx | 4 | 1 |
| admin/DiscountApprovalAuditTrail.tsx | 3 | 3 |
| auth/StepUpAuthDialog.tsx | 3 | 1 |
| freight-plan/MixModeSelector.tsx | 3 | 2 |
| inventory/BulkAddToCollectionModal.tsx | 3 | 2 |
| kit-builder/KitOccasionSelector.tsx | 3 | 2 |
| pdf/proposal/LogoWithTransparentBg.tsx | 3 | 3 |
| products/QuickViewThumb.tsx | 3 | 4 |
| quotes/NegotiationMarkupCard.tsx | 3 | 2 |
| quotes/QuoteItemDetailSheet.tsx | 3 | 2 |
| quotes/QuoteItemEditorSheet.tsx | 3 | 2 |
| quotes/QuoteItemMockups.tsx | 3 | 1 |
| quotes/QuoteItemsTable.tsx | 3 | 3 |
| quotes/QuoteProductCustomization.tsx | 3 | 1 |
| quotes/QuoteStatusTimeline.tsx | 3 | 2 |
| quotes/QuoteTemplateForm.tsx | 3 | 2 |
| quotes/QuoteTemplatesList.tsx | 3 | 2 |
| quotes/SectionEyebrow.tsx | 3 | 4 |

#### Componentes sem nenhum importador (44)

effects/MiniConfetti.tsx, admin/ProductPersonalizationManager.tsx, admin/connections/ErrorDetailsDialog.tsx, admin/connections/ConnectionErrorDetailsDialog.tsx, ui/DataCard.tsx, ui/sidebar.tsx, ui/carousel.tsx, ui/form.tsx, ui/LoadingState.tsx, ui/StatusBadge.tsx, kit-builder/KitTemplates.tsx, quotes/QuoteBuilderNavigation.tsx, quotes/ItemsListEditor.tsx, quotes/QuoteFilters.tsx, quotes/QuoteCard.tsx, dev/DevOnlyBridgeOverlay.tsx, simulator/TechniqueCard.tsx, simulator/MockupPreview.tsx, search/GlobalSearch.tsx, search/voice/VoiceOverlaySections.tsx, categories/CategorySidebarPanel.tsx, categories/CategoryTreeNavigation.tsx, common/BulkActionsBar.tsx, common/StatusTimeline.tsx, common/ImageWithFallback.tsx, layout/PageHeader.tsx, filters/SavedFilters.tsx, filters/FilterSection.tsx, inventory/HealthScoreInfoDialog.tsx, inventory/StockCategoryTreeSelect.tsx, novelties/NoveltiesSection.tsx, products/ProductVariations.tsx, products/KitVisualComposition.tsx, products/RelatedProducts.tsx, products/ZoomableGallery.tsx, products/quick-view/QuickViewGallery.tsx, products/customization/LocationCard.tsx, onboarding/RestartTourButton.tsx, personalization/TechniqueSelector.tsx, personalization/TechniqueSLACard.tsx, dashboard/DraggableDashboard.tsx, pricing/simulator/upsell/UpsellPlusPlus.tsx, expert/ExpertChatButton.tsx, security/SecuritySettings.tsx

Arquivos de tour, chat e simulador podem estar aguardando uso; confirmar com o dono antes de apagar os que não são de `ui/`.

## 8. Fora de escopo

Regra de negócio, dado, banco ou código sem efeito visual. Não viraram etapa.

**Orçamentos, CRM e carrinhos**

- "Ramo de Atividade" imprime company_location (src/pages/products/CartsListPage.tsx:932), que recebe o CNPJ antes do ramo (src/components/cart/CartCompanyPickerDialog.tsx:230; src/components/cart/CartCompanyPicker.tsx:182).
- O selo de margem recebe a margem no lugar do desconto aparente e mostra "Aparente -100.1%" (src/components/quotes/QuoteBuilderSummaryPricing.tsx:264).
- Desfazer a exclusão recria o orçamento sem o número original (src/pages/quotes/useQuotesListPage.ts:192; src/pages/quotes/QuoteViewPage.tsx:484).
- Situação de entrega do pedido sem lista de traduções: valor desconhecido sai cru (src/pages/orders/OrderViewPage.tsx:23). O "active" do print é fictício.
- A "tendência" da Taxa de Aprovação repete a própria taxa como se fosse crescimento (src/pages/quotes/QuotesDashboardPage.tsx:221).
- A leitura do orçamento engole o erro e devolve null (src/hooks/quotes/useQuotes.ts:204), por isso quem chama não separa falha de inexistente.

**Catálogo**

- Orçamento gerado de favoritos usa só os 50 primeiros, sem avisar: `src/components/favorites/FavoritesViewHeader.tsx:56`
- O mesmo fluxo fixa quantidade 1, sem olhar o mínimo do produto: `src/components/favorites/FavoritesViewHeader.tsx:65`
- Falha ao remover favorito de lista não tem tratamento de erro próprio: `src/hooks/favorites/useFavoriteLists.ts:340`
- Destaque sem preço aparece como R$ 0,00: `src/components/home/HomeHighlights.tsx:89`
- "Coleção não encontrada" sem distinguir carregamento ou erro: `src/pages/collections/CollectionDetailPage.tsx:315`
- Endereço de SEO `/busca-precos` diferente da rota `/busca-preco`: `src/pages/tools/AdvancedPriceSearchPage.tsx:116`

**Ferramentas de venda**

- src/pages/kit-builder/KitLibraryPage.tsx:371 — toCard não envia `status`; o botão do KitCard (src/components/kit-library/KitCard.tsx:308) diz sempre "Arquivar kit", mesmo em kit arquivado.
- src/pages/Simulation.tsx:283-296 — os itens do "Health Check" são marcas verdes fixas, não resultado de teste.
- src/pages/tools/VisualSearchPage.tsx:175-183 — cada mudança de filtro dispara nova análise de imagem por IA.
- src/pages/mockups/MockupHistoryPage.tsx:160 — endereço informado na página (/mockup-historico) difere da rota real (/mockups/historico).
- src/pages/kit-builder/KitBuilderPage.tsx:261 — endereço informado (/kit-builder) difere da rota real (/montar-kit).

**Clientes, BI, acesso e páginas públicas**

- Clientes além do 200º não são encontrados: a busca filtra só o que foi carregado — src/hooks/crm/useCrmCompanies.ts:53
- Falha da carga da revista sem tratamento próprio na tela; o serviço devolve nulo e tudo vira "link expirou" — src/pages/magazine/PublicMagazineView.tsx:92, src/services/magazineService.ts:403-411
- Rota errada `/cliente/` (o certo é `/clientes/`) — src/hooks/ui/useCurrentSection.ts:34
- Falha de contagem vira zero no painel — src/pages/CustomizableDashboard.tsx:182-186
- Mesma página mostra fatia de compras de 100% e de 43% no modo de demonstração; não confirmado se são fórmulas diferentes — src/components/bi/ClientHealthHero.tsx:365, src/components/bi/ClientVsIndustryComparison.tsx:169
- Selo "Dados reais" visível no modo de demonstração — src/components/bi/ClientVsIndustryComparison.tsx:245
- Marcador `data-tour="health-hero"` duplicado — src/pages/bi/BusinessIntelligencePage.tsx:277-278
- Tela de login mostra IP e localização do visitante — src/pages/auth/Auth.tsx:865-871
- Duas páginas de aprovação para o mesmo fim — src/pages/public/QuoteApprovalPage.tsx, src/pages/quotes/PublicQuoteApprovalPage.tsx

**Administração A**

- Rota /admin/aprovacoes-desconto declarada duas vezes: página e redirecionamento para Usuários — src/routes/admin-routes.tsx:119 e 120-123.
- "Templates ativos" conta todos os templates; a consulta não lê nem filtra ativos — src/pages/admin/KitTemplatesMetricsPage.tsx:57 e 92, exibido em 126.
- Limites dos vendedores são lidos sem checar erro; uma falha aparece como limite padrão — src/pages/admin/SellerDiscountLimitsAdminPage.tsx:90.
- Top 20 de itens lê no máximo 1.000 kits sem avisar que é parcial — src/pages/admin/KitTemplatesMetricsPage.tsx:71.
- Exclusão de papel não confere se alguma linha foi apagada, ao contrário de Permissões — src/pages/admin/RolesPage.tsx:118.

**Administração B**

- Rate Limit não mede limite de requisições: lê as tentativas de login e conta falha de senha como "bloqueada" (src/pages/system/RateLimitDashboardPage.tsx:39 e 51).
- O selo "WCAG AA validado" é texto fixo e não corresponde às medidas (src/pages/admin/AdminDesignTokensPage.tsx:182).
- A nota de segurança chama de "Bom" uma pontuação de 60, mesmo sem verificação em duas etapas (src/components/security/useSecurityData.ts:190).
- "Limpar +7d" apaga dados direto pela tela (src/pages/admin/telemetry/useTelemetryData.ts:91-94); vale conferir a permissão de quem pode.
- A leitura da Saúde do Hardening só avisa erro em mensagem passageira (src/components/admin/security/HardeningHealthCard.tsx:39).

**Encontrado nas varreduras por tema**

- A página `/admin/aprovacoes-desconto` está declarada duas vezes (`src/routes/admin-routes.tsx:119` e `:121`); a segunda nunca é usada.
- O aceite de termos libera o uso quando a consulta falha (`src/hooks/legal/useConsentGate.ts`): decisão a confirmar pelo dono.
- A mensagem ao fornecedor leva consumo diário e falta de estoque (`src/components/inventory/risk/RupturePanelEma.tsx:104`): decidir se esse dado deve sair da empresa.
- Avisos citam mudança de banco ainda não aplicada (`src/lib/mockup/creditos.ts:226`, `src/lib/ai/quota-summary.ts:149`): conferir se já foi.
- 34 formatações de data não fixam o fuso; registros de segurança podem mostrar a hora do computador.
- 5 botões com giro continuam clicáveis durante a gravação e podem gravar duas vezes (ex.: `src/components/mockup/MockupClientSelector.tsx:366`).

## 9. Não verificado

**Uso real.** A consulta aos registros de uso em produção foi negada pela permissão da sessão. O peso das telas veio de menu, atalhos, tamanho da lógica e contagens publicadas. Se o dono liberar a leitura, vale reordenar as ondas 5 e 6.

**Telas internas em produção.** Não havia credencial de teste. As internas foram vistas no mesmo código que está em produção (commit `c88dde3`), aberto localmente com dados fictícios. As 7 rotas públicas foram vistas no endereço real, em três larguras.

**Telas vistas só em parte**

| Tela | O que faltou |
|---|---|
| `/crm/negocios` e `/crm/negocios/:dealId` | conteúdo com dados; vistas carregando, com erro ou vazias |
| `/comparar` | tabela com produtos escolhidos |
| Coleção promocional pública | conteúdo real |
| `/r/:code` | revista aberta; vista só como "indisponível" |
| `/admin/aprovacoes-desconto` e detalhe, `/admin/auditoria-propriedade` | conteúdo com dados: com os dados fictícios abriram a tela de erro; lidas no código e vazias |
| `/admin/storage-test` e `/admin/cloudflare-images` | falharam com os dados fictícios; a segunda foi vista vazia |
| 23 telas de Administração e `/auth/callback` | leitura visual em 1920 px; a captura existe e foi medida por script |
| 87 telas | conteúdo extremo (nome de 80 letras, valor de 9 dígitos): a captura não foi gerada |
| `/login` e `/auth/callback` | medida automática de título: a captura local caiu no catálogo; vistas em produção |

**Não testado**

- Safari, iPhone e iPad reais (só Chromium, com largura de celular).
- Cliques, arraste, envio e gravação: o retorno depois da ação foi lido no código.
- Tema claro: o sistema força o escuro.
- Impressão em papel e PDF final.
- Leitor de tela real: nomes e papéis foram medidos por script.
- Parte de baixo das páginas longas: as medidas cobrem a página inteira, mas a leitura visual se concentrou na primeira tela.

Achado sem imagem que o comprove está marcado no plano como "NÃO VERIFICADO VISUALMENTE".
