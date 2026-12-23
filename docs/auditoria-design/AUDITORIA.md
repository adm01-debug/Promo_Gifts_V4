# Auditoria de design do Promo Gifts

Base: commit `c88dde3`, o mesmo que está em produção em 23/12/2026. As 135 telas foram fotografadas e medidas por script em 375, 1366 e 1920 px, com dados comuns; 48 delas também com nome de 80 letras e valor de 9 dígitos, 116 vazias e 12 com um item só. A leitura visual cobriu 375 e 1366 px em todas e 1920 px em 111; nas outras 24, 1920 px foi só medido (seção 9). Os achados passaram por uma segunda leitura independente que tentou derrubá-los: 9 foram recusados (6 por repetirem outro) e, juntando os repetidos, 307 ficaram. As 150 etapas estão no Anexo B, os valores de destino no Anexo A.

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
| Contraste por par de cores | tabela B1 do Anexo A |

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

## Anexo A — Padrão-alvo (valores de destino)

Base: commit `c88dde3` (23/12/2026). O padrão foi escolhido pelo que **já predomina** no código: a meta é a menor mudança possível até tudo ficar igual. Nada aqui muda menu, fluxo, estrutura de tela, azul da marca ou tema escuro.

Como ler: **Parte A** serve para qualquer sistema da empresa. **Parte B** é só deste sistema. **Parte C** é a tabela que o executor usa para trocar valor antigo por token.

---

### Parte A — Regra comum (reaproveitável)

#### A1. Escala de texto — 8 papéis

| Papel | Classe | Tamanho / linha | Peso | Tracking | Onde |
|---|---|---|---|---|---|
| Legenda | `text-caption` (= `text-xs`) | 12 / 16 | 400 (600 em rótulo) | 0 | apoio, rótulo de coluna, selo, atalho. **Mínimo absoluto** |
| Corpo | `text-body` (= `text-sm`) | 14 / 20 | 400 (600 em destaque) | 0 | tabela, formulário, detalhe, botão, menu |
| Corpo amplo | `text-body-lg` (= `text-base`) | 16 / 24 | 400 | 0 | vitrine; campo de formulário no celular |
| Título de card | `text-card-title` | 16 / 24 | 600 | -0,01em | card, modal, painel lateral |
| Título de seção | `text-section` | 18 / 24 | 600 | -0,01em | seção dentro da página |
| Título de página | `text-page` | 24 / 32 | 700 | -0,02em | um por tela de trabalho |
| Número de destaque | `text-metric` | 28 / 32 | 700 + `tabular-nums` | -0,02em | indicador de painel e total. Teto do sistema em tela de trabalho |
| Vitrine | `text-display` | 36 / 40 | 700 | -0,02em | só login, 404, termos, revista pública, capa de apresentação |

Regras:
- O nome é `text-card-title`, e não `text-card`: `card` já é cor no Tailwind e pintaria o texto com a cor do fundo do cartão.
- Os 8 nomes precisam ser registrados com `extendTailwindMerge` em `src/lib/utils.ts`; sem isso, o `cn()` apaga o tamanho quando a mesma classe traz uma cor. As classes `.text-display*` atuais de `src/index.css:1363` saem junto.
- Os tamanhos são fixos: nada de `sm:text-3xl lg:text-4xl` em tela de trabalho.
- `h1`–`h4` no CSS global **herdam** tamanho; quem decide é a classe do papel.
- Pesos permitidos: 400, 500, 600 e 700. Nenhum outro é carregado nem usado.
- Maiúsculas só em rótulo de até 3 palavras, com `text-caption` e tracking 0,04em.
- Linha de leitura de texto corrido: `max-w-prose` (65 caracteres).
- Tamanho que depende de zoom ou de escala (selo dentro de miniatura, folha A4 da revista, PDF) é exceção e leva o comentário `// tamanho-livre: motivo`.

#### A2. Espaço — grade de 4 px

`4 · 8 · 12 · 16 · 24 · 32 · 48 · 64` → classes `1 · 2 · 3 · 4 · 6 · 8 · 12 · 16`.

| Papel | Valor |
|---|---|
| Padding de página | 16 no celular · 24 a partir de 1024 px. **Um só dono:** o layout, nunca a página |
| Entre seções | 24 |
| Padding de card, modal e painel | 16 (24 só em modal de formulário) |
| Entre campos | 16 |
| Entre rótulo e campo | 8 |
| Ícone → texto | 8 |
| Entre botões do mesmo grupo | 8 |

Meio-passo de 2 px (`0.5`) só é aceito dentro de selo e de caixa de seleção. `1.5`, `2.5` e `3.5` saem.

#### A3. Forma

| Item | Valores |
|---|---|
| Raio | `rounded-sm` 8 (selo, miniatura) · `rounded-md` 12 (botão, campo, item de lista) · `rounded-lg` 16 (card, modal) · `rounded-full` (avatar, pílula, ponto) |
| Sombra | `shadow-sm` (card) · `shadow-md` (menu, popover) · `shadow-lg` (modal). Sem brilho colorido |
| Borda | 1 px, uma cor (`border-border`); campo usa `border-input-border` |
| Camada | `z-base` 0 · `z-raised` 10 · `z-sticky` 20 · `z-header` 30 · `z-fab` 40 · `z-overlay` 50 · `z-toast` 60 · `z-tooltip` 70 |
| Movimento | 150 ms (cor, foco) · 200 ms (abrir, mover) · 250 ms (painel). Curva única `cubic-bezier(0.4, 0, 0.2, 1)`. Botão não sobe nem encolhe. `prefers-reduced-motion` desliga |

#### A4. Controles

| Altura | Classe do botão | Uso |
|---|---|---|
| 32 | `size="xs"` · `size="icon-xs"` | dentro de linha de tabela, barra de filtro densa, selo removível |
| 36 | `size="sm"` (= padrão) · `size="icon-sm"` | barra de ação, cabeçalho de página |
| 40 | `size="default"` · `size="icon"` | formulário e modal. Campo, seletor e botão na mesma linha têm a mesma altura |
| 44 | automático abaixo de 640 px | toque; só em controle, nunca em link dentro de texto |

- Ícone ao lado de texto: 16. Ícone solto em botão: 16 ou 20. Teto: 24. Ilustração de estado vazio: 40.
- Um botão primário por tela. Os outros são contorno, discreto ou destrutivo.
- Foco: anel de 2 px `ring-ring` com afastamento de 2 px, igual em todo controle.
- Todo controle tem os seis estados: hover, foco, pressionado, desabilitado, carregando e erro.

#### A5. Tabela

- Cabeçalho de 40 px, fixo ao rolar; linha de 48 px (uma linha de texto) ou 56 px (duas).
- Texto à esquerda. Número, moeda, quantidade e percentual à direita com `tabular-nums`, inclusive o título da coluna.
- Texto longo corta com reticências **e** dica com o texto completo.
- Em 1366×768: primeiro registro visível até y = 300 px e pelo menos 8 linhas sem rolar.
- No celular: cartão por registro, ou rolagem lateral com a primeira coluna fixa.
- Paginação única: `Pagination` de `src/components/ui/pagination.tsx`.
- Vazio, carregando e erro sempre dentro da moldura da tabela.

#### A6. Formulário

Rótulo sempre visível acima do campo · obrigatório marcado com `*` · erro abaixo do campo dizendo como corrigir, só depois de sair do campo ou de tentar enviar · máscara pt-BR para CNPJ, CPF, CEP, telefone e moeda · texto de ajuda em `text-caption`.

#### A7. Retorno ao usuário

Toda busca tem carregando (esqueleto do mesmo tamanho do conteúdo), vazio (o que é + o que fazer) e erro (o que houve + botão "Tentar novamente"). Toda ação confirma sucesso ou falha. Exclusão pede confirmação **citando o nome do item**.

#### A8. Texto

- pt-BR. Capitalização de frase ("Novo orçamento", não "Novo Orçamento"). Nome próprio de ferramenta mantém maiúscula (Magic Up, Kit Maker).
- Botão começa com verbo.
- Um termo por conceito (tabela em B4).
- Data `dd/mm/aaaa`, hora `HH:mm`, moeda `R$ 1.234,56`, decimal com vírgula. Só pelas funções de `src/lib`.

#### A9. Largura de conteúdo

Lista, painel, catálogo e detalhe: largura útil inteira, teto de 1920 px. Formulário de uma coluna e configuração: 960 px centralizado. Texto corrido: 65 caracteres.

#### A10. Tela aprovada

Nenhum espaço vazio, nenhuma quebra e nenhum elemento fora de proporção em 375, 1366 e 1920 px, com nome de 80 caracteres, valor de 9 dígitos, lista vazia, 1 item e centenas.

---

### Parte B — Próprio deste sistema (identidade, não muda)

#### B1. Duas camadas de token

O tema real vem de `src/lib/theme-presets.ts` (preset `corporate`), que escreve as variáveis por cima do CSS. O primitivo fica no preset; o semântico é o que a tela usa.

| Semântico | Valor (escuro, `corporate`) | Situação |
|---|---|---|
| `background` | `240 6% 6%` | mantém |
| `card` / `card-elevated` | `240 5% 10%` / `240 5% 13%` | mantém |
| `foreground` | `210 40% 98%` | mantém (18,4:1 no fundo) |
| `muted-foreground` | `215 20% 75%` | mantém (9,3:1 no card) |
| `primary` | `221 83% 53%` | mantém: **fundo** de botão, seleção, foco |
| `primary-text` | `221 83% 67%` | **novo**: azul como texto ou ícone. O atual dá 3,4:1 no card; este dá 5,8:1 |
| `border` | `240 4% 18%` | mantém: divisória decorativa |
| `input-border` | `240 4% 43%` | **novo**: contorno de campo, caixa e botão de contorno. Hoje 1,2–1,4:1; passa a 3,3:1 |
| `destructive` | `0 95% 62%` | mantém como texto e ícone (5,0:1) |
| `destructive-solid` | `0 72% 53%` | **novo**: fundo de botão com texto branco. Hoje 3,5:1; passa a 4,6:1 |
| `success` / `warning` / `info` | `142 90% 48%` / `38 100% 58%` / `210 100% 62%` | mantém (10,8 / 9,7 / 6,4:1) |

Os números foram calculados por script com a fórmula WCAG sobre os valores lidos no navegador.

- Estado nunca é só cor: vai com ícone ou palavra.
- Transparência em cima de `muted-foreground` está proibida em texto (`/40` = 2,6:1, `/50` = 3,3:1, `/60` = 4,3:1).
- Cor de **dado** é livre: cor do produto, Pantone, fornecedor, logo do cliente, capa de revista. Fica em `src/data/**`, `src/lib/product-colors*` e nos modelos de revista e PDF.
- Os demais presets de `/admin/temas` precisam gerar os três tokens novos pela mesma função `buildPreset`.

#### B2. Fontes

- Interface: **Plus Jakarta Sans** 400, 500, 600 e 700.
- Marca e títulos: **Outfit** 600 e 700 (`font-display`), só em `text-page`, `text-section`, `text-metric` e `text-display`.
- Código, SKU e atalho: monoespaçada do sistema (`font-mono`).

#### B3. Tela de trabalho × vitrine

Vitrine: `/login`, `/reset-password`, `/forgot-password-confirmation`, `/auth/callback`, `/unauthorized`, `/termos`, `/privacidade`, 404, `/revista-publica/:token`, `/r/:token`, impressão da revista, `/aprovar/:token`, `/aprovacao/:token` e o modo apresentação. **Todo o resto é tela de trabalho.**

#### B4. Um termo por conceito

| Conceito | Termo | Sai |
|---|---|---|
| Proposta comercial | Orçamento | cotação, proposta (exceto no título do PDF) |
| Quem compra | Cliente | empresa, quando significa cliente. "Empresa" fica para a que fatura |
| Tirar da lista ou da seleção | Remover | tirar, limpar item |
| Apagar para sempre | Excluir | deletar, apagar |
| Guardar | Salvar | gravar (confunde com gravação no brinde) |
| Marca no produto | Gravação | personalização, customização, quando é só a técnica |
| Começar do zero | Limpar | reset |
| Ver antes | Visualizar | preview |
| Repetir depois de um erro | Tentar novamente | tentar de novo, recarregar |
| Painel | Painel | dashboard |

---

### Parte C — Tabela de migração (valor atual → token)

Ocorrências contadas em `src/**/*.{ts,tsx}` sem testes.

#### C1. Texto

| Atual | Ocorrências | Vira |
|---|---|---|
| `text-[5px]` a `text-[8px]` | 35 | `text-caption`; dentro de miniatura, exceção anotada |
| `text-[9px]` | 234 | `text-caption` |
| `text-[10px]`, `text-[10.5px]` | 1.462 | `text-caption` |
| `text-[11px]`, `[11.2px]`, `[11.5px]` | 644 | `text-caption` |
| `text-[12px]`, `[12.5px]`, `[12.8px]`, `[0.8rem]` | 57 | `text-caption` |
| `text-[13px]` | 87 | `text-body` |
| `text-[14px]`, `[0.875rem]`, `[15px]`, `[0.95rem]` | 39 | `text-body` |
| `text-[16px]`, `[17px]`, `[1.036rem]` | 7 | `text-card-title` ou `text-body-lg` |
| `text-[18px]` | 2 | `text-section` |
| `text-xl`, `text-[20px]` | 126 | `text-section` (título) ou `text-metric` (número) |
| `text-[24px]`, `[26px]`, `[28px]`, `[30px]`, `[1.40625rem]`, `[1.6875rem]` | 7 | `text-page` ou `text-metric` |
| `text-3xl` | 104 | `text-page` (título) ou `text-metric` (número) |
| `text-4xl` a `text-8xl` | 58 | trabalho: `text-metric` · vitrine: `text-display` |
| `h1`–`h4` do CSS global (até 60/48/36/30 px) | 4 regras | herdam; o papel decide |

#### C2. Peso, linha e tracking

| Atual | Ocorrências | Vira |
|---|---|---|
| `font-black`, `font-extrabold` | 61 | `font-bold` |
| `font-light` | 2 | `font-normal` |
| pesos 450, 550, 650, 800 e 850 no CSS global | `src/index.css` | 400, 500, 600 e 700 |
| `leading-[…]` | 21 | a altura do papel |
| `tracking-widest`, `tracking-[…]` | 119 | 0,04em em rótulo; 0 no resto |

#### C3. Cor

| Atual | Ocorrências | Vira |
|---|---|---|
| `amber-*`, `yellow-*`, `orange-*` | maior família: amber 628 | `warning` |
| `emerald-*`, `green-*` | 473 | `success` |
| `red-*`, `rose-*` | red 188 | `destructive` |
| `blue-*`, `sky-*` | blue 167 | `primary-text` ou `info` |
| `violet-*`, `purple-*` | violet 130 | `info`; em gráfico, `chart-*` |
| `gray-*`, `slate-*`, `zinc-*` | gray 112 | `muted`, `muted-foreground`, `border` |
| `white`, `black` (com ou sem transparência) | 721 | `foreground`, `background`, `overlay`; sobre foto, exceção anotada |
| `text-primary` em texto ou ícone | — | `text-primary-text` |
| `text-muted-foreground/40` a `/70` | — | `text-muted-foreground` |

#### C4. Espaço e forma

| Atual | Ocorrências | Vira |
|---|---|---|
| `1.5` | 2.240 | `1` ou `2` |
| `2.5` | 529 | `2` ou `3` |
| `3.5` | 50 | `3` ou `4` |
| `5`, `7`, `9`, `10`, `14` | 428 | `4`/`6`, `6`/`8`, `8`, `8`/`12`, `12`/`16` |
| `rounded` (4 px) | 448 | `rounded-sm` |
| `rounded-xl`, `rounded-2xl`, `rounded-3xl`, `rounded-[…]` | 690 | `rounded-lg` |
| `rounded-lg` em botão e campo | base | `rounded-md` |
| `shadow-xl`, `shadow-2xl` | 130 | `shadow-lg` |
| `shadow-glow*`, `shadow-[0_0_…]`, `premium` | ~170 | sem sombra; em seleção, `ring-2 ring-ring` |
| `border-2`, `border-[1.5px]`, `--border-width: 1.5px` | 274 + global | `border` (1 px) |
| `z-[100]`, `z-[101]`, `z-[9999]`, `z-[60]`, `z-[80]` | 15 | escala nomeada |
| `duration-300` (vale 250 ms na prática) | 192 | `duration-200`; painel, `duration-250` |
| `duration-500`, `700`, `1000` (400, 700 e 1000 ms) | 81 | `duration-250` |
| `--ease-out`, `--duration-*` declarados em dois arquivos com valores diferentes | `src/index.css:265-268` e `src/styles/motion-tokens.css:8-19` (vence o segundo) | uma declaração só, com o nome igual ao valor |

#### C5. Controles

| Atual | Ocorrências | Vira |
|---|---|---|
| `<Button size="sm" className="h-7 …">` e outras alturas menores que o mínimo da variante | 605 (sem efeito hoje: o `min-h` da variante vence) | `size="xs"` ou `icon-xs`; `h-9` → `sm` ou `icon-sm` |
| Botão `default` 44 / `icon` 44 / campo 44 | base | 40 / 40 / 40 |
| Botão `lg` 48, `xl` 56 | 27 / 0 | 40 em trabalho; 48 só em vitrine |

---

### Referências de proporção

Consultadas em 23/12/2026. Servem para calibrar tamanho, não para copiar aparência.

| Produto | O que serve | Número | Fonte |
|---|---|---|---|
| Shopify Admin (Polaris) | corpo de trabalho pequeno, título de página contido | corpo 13 px, título de card 14 px, título grande 20 px | pacote [`@shopify/polaris-tokens` 9.4.2](https://www.npmjs.com/package/@shopify/polaris-tokens), variáveis `--p-text-body-md-font-size`, `--p-text-heading-md-font-size`, `--p-text-heading-lg-font-size` |
| IBM Carbon | tabela densa com altura padronizada | linhas de 24, 32, 40, 48 e 64 px; padrão 40; texto e cabeçalho 14 px; título da tabela 20 px | [Data table – style](https://carbondesignsystem.com/components/data-table/style/) e [usage](https://carbondesignsystem.com/components/data-table/usage/) |
| HubSpot CRM | tela de registro: tirar margem, reduzir linha e uniformizar fonte para caber mais | antes viam-se só 1 a 3 atividades em notebook | [Rethinking HubSpot's record design](https://product.hubspot.com/blog/rethinking-hubspots-record-design-with-usability-in-mind) |

Conclusão aplicada: corpo de 14 px, linha de 48 px e título de 24 px deixam este sistema um pouco mais folgado que os três, sem voltar aos títulos de 30 px e às linhas de 71 px (valor do meio) de hoje.

## Anexo B — Plano de 150 etapas

**Total: 150 etapas**, escolhidas por impacto entre 307 problemas distintos confirmados. Outros 157 estão no Backlog. Base: commit `c88dde3` (o mesmo que está em produção). Evidência e medidas nas seções acima desta auditoria; valores de destino no Anexo A.

### Como executar

- Uma etapa = uma branch = uma PR. Fazer na ordem; pular só o que não tem dependência pendente.
- Nenhuma etapa muda regra de negócio, banco ou fluxo. Se a mudança pedir isso, parar e avisar.
- Antes de fechar: rodar o Aceite e abrir a tela em 375, 1366 e 1920 px, com nome de 80 caracteres, lista vazia, 1 item e centenas.
- As linhas citadas valem no commit `c88dde3`. Se o arquivo mudou, procurar pelo trecho descrito em Problema.
- Etapa pronta: trocar `[ ]` por `[x]` no Status, com o link da PR.
- Vários arquivos grandes têm o tamanho congelado por trava do repositório: neles, código novo entra em arquivo próprio.
- Se um teste procurar o texto ou o rótulo que a etapa muda, atualizar o teste na mesma PR.
- As etapas da onda 10 mexem em CI: a PR fica aberta para o dono (AGENTS.md, Git 7).
- Impacto A alto, M médio, B baixo · Esforço P até meia sessão, M uma sessão, G sessão cheia · Risco A alto, M médio, B baixo.

### Índice por onda

| Onda | Nome | Etapas | Intervalo |
|---|---|---|---|
| 1 | Quebras de design | 49 | E001–E049 |
| 2 | Fundação | 5 | E050–E054 |
| 3 | Fontes e proporções globais | 11 | E055–E065 |
| 4 | Componentes base | 11 | E066–E076 |
| 5 | Telas das tarefas frequentes | 21 | E077–E097 |
| 6 | Demais telas | 3 | E098–E100 |
| 7 | Estados e retorno | 20 | E101–E120 |
| 8 | Navegação e acessibilidade | 13 | E121–E133 |
| 9 | Responsivo, textos e formatos | 11 | E134–E144 |
| 10 | Blindagem | 6 | E145–E150 |

### As 15 primeiras, se só der para fazer 15

Já estão na ordem em que devem ser feitas; as dependências entre elas já estão respeitadas.

1. **E013** — Consertar o painel de orçamentos que não abre. O painel de orçamentos volta a abrir.
2. **E028** — Mostrar um só botão flutuante "+" no celular. A lista fica livre e só existe um lugar para criar.
3. **E044** — Subir as barras de ação fixas acima do menu inferior no celular. No celular, o total e os botões de gerar orçamento, enviar e avançar ficam inteiros acima do menu.
4. **E031** — Devolver a forma às chaves e caixas de marcar no celular. A chave de ligar e a caixa de marcar voltam à forma normal no celular.
5. **E041** — Trazer o menu do usuário de volta para dentro da tela no celular e no tablet. No celular e no tablet volta a dar para abrir o perfil e sair do sistema.
6. **E009** — Devolver o texto aos botões azuis que são links. O botão "Ir para o início" da página 404 e o "Abrir PDF" do negócio voltam a ter texto.
7. **E010** — Devolver a cor aos textos de erro, sucesso e alerta. Mensagem de erro volta a ser vermelha, sucesso verde e alerta amarelo.
8. **E011** — Impedir que a busca do cabeçalho estoure a barra em 1366 px. A busca volta a ser uma linha só, sem tapar o caminho da página.
9. **E006** — Mostrar a data de validade certa ao cliente na aprovação do orçamento. O cliente vê a mesma data de validade que o vendedor combinou.
10. **E005** — Mostrar o formulário de entrada na primeira tela do celular. Quem abre o sistema no celular já vê onde digitar e-mail e senha.
11. **E003** — Quebrar a barra do Super Filtro para caber na tela. Todos os botões aparecem no notebook, e o de filtrar volta a aparecer no celular.
12. **E042** — Fazer a tabela de Orçamentos caber na tela, com o contato junto da empresa. Status, número e ações aparecem sem arrastar a tabela; o nome do contato passa a ficar embaixo da empresa.
13. **E014** — Devolver espaço à lista de itens no Resumo do orçamento em edição. Ao editar um orçamento, os produtos dele aparecem logo na abertura.
14. **E002** — Mostrar os produtos de Novidades assim que a lista chega. A tela de novidades abre já com produtos, sem precisar rolar.
15. **E001** — Fazer as 5 últimas abas de Cadastros abrirem ao clicar. Clicar em "Qualidade" abre Qualidade, e as outras quatro abas também funcionam.

### PRs abertas que mexem nos mesmos arquivos

Retrato de 23/12/2026 (72 PRs abertas). Antes de começar uma destas etapas, ver se a PR já entrou ou foi fechada; enquanto estiver aberta, parar e avisar (AGENTS.md, Git 2).

| PR | Etapas | Arquivos em comum |
|---|---|---|
| [#5528](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5528) | E145, E146, E148 | `deploy-gates.yml` |
| [#5535](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5535) | E044, E096, E132 | `QuoteViewPage.tsx` |
| [#5551](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5551) | E017, E094 | `UserTable.tsx` |
| [#5573](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5573) | E017, E094 | `UserTable.tsx` |
| [#5576](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5576) | E044, E128 | `SimuladorWizard.tsx` |
| [#5579](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5579) | E003, E028, E046 | `QuickQuoteFAB.tsx`, `FiltersPage.tsx` |
| [#5590](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5590) | E067 | `ItemCard.tsx` |
| [#5591](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5591) | E145, E146, E148 | `deploy-gates.yml` |
| [#5592](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5592) | E131 | `CollectionDetailPage.tsx` |
| [#5599](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5599) | E025, E093, E131 | `KitCard.tsx`, `KitLibraryPage.tsx` |
| [#5637](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5637) | E026, E059, E067, E088, E089, E090, E109, E141, E144 | `StepProduct.tsx`, `format.ts`, `ProductDetailHero.tsx`, `ProductSearchPanel.tsx`, `VisualSearchPage.tsx` |
| [#5648](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5648) | E003, E028, E046, E130 | `QuickQuoteFAB.tsx`, `SmartSearchInput.tsx`, `FiltersPage.tsx` |
| [#5658](https://github.com/adm01-debug/Promo_Gifts_V4/pull/5658) | E003, E028, E040, E046 | `VirtualizedProductGrid.tsx`, `QuickQuoteFAB.tsx`, `FiltersPage.tsx` |

### Etapas

#### E001 — Fazer as 5 últimas abas de Cadastros abrirem ao clicar

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: 5 das 13 abas (Materiais ecológicos, Atributos, Qualidade, Cadernos, Busca por foto) não estão na lista de abas válidas; o clique grava ?tab=… e a tela volta para Produtos. (/admin/cadastros)
* Usuário percebe: Clicar em "Qualidade" abre Qualidade, e as outras quatro abas também funcionam.
* Evidência: `src/pages/admin/AdminCadastrosPage.tsx:102` · `src/pages/admin/AdminCadastrosPage.tsx:116` · `src/pages/admin/AdminCadastrosPage.tsx:184` — 5 de 13 abas inacessíveis (leitura do código; clique não executado)
* Mudança: VALID_TABS com 8 valores → incluir eco-materials, atributos, qualidade, cadernos e busca-foto (derivar a lista de um único array de abas, que também gera os gatilhos)
* Arquivos: `src/pages/admin/AdminCadastrosPage.tsx`
* Aceite: Abrir /admin/cadastros?tab=qualidade, atributos, cadernos, eco-materials e busca-foto: a aba pedida fica selecionada em 5 de 5
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E002 — Mostrar os produtos de Novidades assim que a lista chega

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366×768 a grade abre com 0 produtos (buraco de ~230px e blocos cinza parados) porque o contador de visíveis é fixado em min(40, 0) antes de os dados chegarem e só cresce quando a pessoa rola. (/novidades)
* Usuário percebe: A tela de novidades abre já com produtos, sem precisar rolar.
* Evidência: `src/components/novelties/NoveltyProductGrid.tsx:238` · `src/components/novelties/VirtualizedNoveltyGrid.tsx:111` · `src/components/novelties/NoveltyProductGrid.tsx:262` — 0 cards na 1ª dobra em a1 e b1; em 1920 carrega (a3)
* Mudança: setVisibleCount(Math.min(40, filteredProducts.length)) → setVisibleCount(40) (o slice já limita ao tamanho real)
* Arquivos: `src/components/novelties/NoveltyProductGrid.tsx`
* Aceite: Abrir /novidades em 1366×768 sem rolar mostra ao menos 1 fileira de produtos; grep "Math.min(40, filteredProducts.length)" em NoveltyProductGrid.tsx = 0
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E003 — Quebrar a barra do Super Filtro para caber na tela

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A linha de controles não quebra: em 1366 vai até x=1569 e "Selecionar"/"Layout" ficam fora da tela; em 375 a busca fica com ~120px e os botões "Filtros" e "Ordenar" somem à direita. (/filtros)
* Usuário percebe: Todos os botões aparecem no notebook, e o de filtrar volta a aparecer no celular.
* Evidência: `src/pages/products/FiltersPage.tsx:244` · `src/pages/products/FiltersPage.tsx:204` · `src/pages/products/FiltersPage.tsx:437` · `src/pages/products/FiltersPage.tsx:506` — 203px além da borda em 1366; 4 controles invisíveis somando 1366 e 375
* Mudança: (1) grupo de controles (linha 244): "flex min-w-0 flex-1 items-center gap-2 sm:flex-none" → "flex w-full min-w-0 flex-wrap items-center gap-2 ultra-wide:w-auto ultra-wide:flex-1"; (2) SmartSearchInput: className "flex-1" → "min-w-[240px] flex-1"; só ele cresce, nunca os grupos do meio (aviso da linha 506), para manter o ml-auto de "Selecionar"/"Layout"; (3) SelectTrigger de ordenação (linha 437): "w-44" → "w-36", mantendo "sm:w-52"; (4) barra (linha 204): "sticky z-20" → "z-20 sm:sticky", para não prender quatro linhas no topo do celular. Resultado em 375: título; busca + histórico; Filtros + Ordenar + Favoritos de filtro; Selecionar + Layout à direita. Em 1366: título; busca e ordenação; Selecionar + Layout à direita. Em 1920: tudo em uma linha, como hoje. A altura dos botões não muda. Só trocar classes na mesma linha: o arquivo está no limite de tamanho congelado (845 linhas). Os testes e2e superfiltro-toolbar-actions-alignment e 03d-superfiltro-toolbar-alignment exigem as ações encostadas à direita e na mesma linha uma da outra
* Arquivos: `src/pages/products/FiltersPage.tsx`
* Aceite: Em 1366 e em 375, [data-testid="superfiltro-toolbar-actions"], [data-testid="catalog-sort-trigger"] e, em 375, o botão "Filtros" têm right menor ou igual à largura da tela menos 16px; em 1920 o título e os controles continuam na mesma linha
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E004 — Mostrar o preço inteiro nos cards de Reposição e Novidades

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O preço divide a linha com o selo de estoque e é cortado: aparece "R$ …" nos 8 cards em 1366 (recebe 29 a 38px e precisa de 59 a 71px), e "A partir de" quebra em 3 linhas. O card de Novidades é outro arquivo com a mesma linha. (/reposicao, /novidades)
* Usuário percebe: O preço dos produtos que voltaram ao estoque e dos lançamentos aparece inteiro.
* Evidência: `src/components/products/BaseProductGridCard.tsx:285` · `src/components/products/BaseProductGridCard.tsx:275` · `src/components/novelties/NoveltyCards.tsx:291` · `src/components/novelties/NoveltyCards.tsx:322` — 8 de 8 cards com preço cortado em /reposicao (5 visíveis na primeira tela); mesmo rodapé em 2 arquivos
* Mudança: Nos dois arquivos: rodapé "mt-auto flex min-h-[2.75rem] items-end justify-between gap-2 pt-2" → "mt-auto flex min-h-[2.75rem] flex-col items-start justify-end gap-1 pt-2" (preço em cima, selo de estoque embaixo); no parágrafo do preço, "truncate text-sm font-semibold text-primary" → "whitespace-nowrap text-sm font-semibold tabular-nums text-primary". Manter mt-auto, min-h-[420px] do card e todos os data-testid (há testes que exigem). Não aumentar a letra do preço: a 16px, valores de quatro dígitos não cabem no card. NoveltyCards.tsx está no limite de tamanho congelado (543 linhas): só trocar classes
* Arquivos: `src/components/products/BaseProductGridCard.tsx`, `src/components/novelties/NoveltyCards.tsx`
* Aceite: Em 1366, em /reposicao e em /novidades, nenhum parágrafo de preço tem right maior que o right do rodapé do card, com preço de R$ 1.234,56; `grep -c "truncate text-sm font-semibold text-primary" src/components/products/BaseProductGridCard.tsx src/components/novelties/NoveltyCards.tsx` = 0 nos dois arquivos
* Impacto: A · Esforço: P · Risco: B
* Depende de: E002
* Status: [ ]

#### E005 — Mostrar o formulário de entrada na primeira tela do celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: No celular o painel de propaganda ocupa a primeira tela inteira (min-h-screen) e o formulário só começa em y=1144, com o botão Entrar em y=1392, numa tela de 812px; no mesmo painel os ícones ficam por cima de "+20.000", "Fornecedores" e "Filtros". (/login)
* Usuário percebe: Quem abre o sistema no celular já vê onde digitar e-mail e senha.
* Evidência: `src/pages/auth/AuthBranding.tsx:442` · `src/pages/auth/AuthBranding.tsx:409` · `src/pages/auth/Auth.tsx:510` · `src/pages/auth/Auth.tsx:516` — formulário em y=1144–1440 com viewport de 812px; página com 1659px; após erro do Google o formulário desce para y=1498
* Mudança: AuthBranding.tsx:442 "relative flex min-h-screen w-full … lg:w-1/2" → "relative hidden min-h-screen w-full … lg:flex lg:w-1/2"; o logo compacto para celular já existe em Auth.tsx:516; atualizar o teste "is visible on all screens", que hoje exige o painel visível no celular
* Arquivos: `src/pages/auth/AuthBranding.tsx`, `src/pages/auth/AuthBranding.visual.test.tsx`
* Aceite: Em 375×812, sem sessão, o botão [data-testid=login-submit] tem getBoundingClientRect().bottom ≤ 812 sem rolar
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E006 — Mostrar a data de validade certa ao cliente na aprovação do orçamento

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O mesmo orçamento com validade 20/01/2027 aparece como "Válido até 19/01/2027" em /aprovar e "20/01/2027" em /aprovacao, porque a data é lida no fuso do navegador (um dia a menos). (/aprovar/:token)
* Usuário percebe: O cliente vê a mesma data de validade que o vendedor combinou.
* Evidência: `src/components/quotes/QuoteApprovalCard.tsx:55` — 1 dia a menos em toda validade gravada só como data
* Mudança: new Date(validUntil).toLocaleDateString("pt-BR") → com { timeZone: "UTC" }, como já faz PublicQuoteApprovalPage.tsx:329
* Arquivos: `src/components/quotes/QuoteApprovalCard.tsx`
* Aceite: Com valid_until=2027-01-20 e fuso America/Sao_Paulo, /aprovar exibe "20/01/2027"
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E007 — Empilhar os 5 campos da cotação de frete em 1 coluna dentro do painel lateral

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O formulário de cotação divide um painel de 360px em 5 colunas: cada campo fica com cerca de 42px, o CEP mostra só "0", a data só "12/" e os rótulos "declarado" e "pronta" se sobrepõem. (/simulador-frete)
* Usuário percebe: CEP, valor e datas da cotação de frete ficam legíveis e fáceis de preencher.
* Evidência: `src/components/freight-plan/FreightQuotePanel.tsx:95` · `src/pages/freight/FreightSimulatorPage.tsx:229` — 5 campos de ~42px; mesmo defeito em 1366 e 1920
* Mudança: grid gap-3 sm:grid-cols-2 lg:grid-cols-5 → grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-1; rótulo em 1 linha (text-xs)
* Arquivos: `src/components/freight-plan/FreightQuotePanel.tsx`
* Aceite: grep -c "lg:grid-cols-5" src/components/freight-plan/FreightQuotePanel.tsx = 0 (hoje 1); a 1366 cada campo tem ≥240px e o CEP "00000-000" e a data aparecem inteiros
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E008 — Tirar o botão "Salvar como PDF" de trás do cabeçalho na página de impressão da revista

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O botão é fixo a 24px do topo, mas o conteúdo fica numa camada (z-0) abaixo do cabeçalho de ~93px: sobra só um brilho azul e metade da frase de ajuda; em 375 nada aparece. (/magazine/:id/print)
* Usuário percebe: O botão de gerar o PDF da revista fica à vista.
* Evidência: `src/pages/magazine/MagazinePrintPage.tsx:99` · `src/components/layout/MainLayout.tsx:180` — única ação da tela, 0% visível em 3 larguras
* Mudança: linha 99: "fixed right-6 top-6 z-50" → "sticky top-[calc(var(--header-h,0px)+var(--breadcrumb-h,0px)+16px)] z-10 ml-auto mr-4 w-fit", no fluxo do conteúdo, mantendo mag-hide-in-print e "flex flex-col gap-2". A reserva é 0px porque a mesma página abre sem cabeçalho na rota pública /magazine/print; no sistema logado, Header.tsx e MainLayout.tsx gravam as duas medidas
* Arquivos: `src/pages/magazine/MagazinePrintPage.tsx`
* Aceite: ao abrir a página, elementFromPoint no centro de [data-testid=magazine-print-btn] devolve o próprio botão (ou um filho dele) em 375, 1366 e 1920
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E009 — Devolver o texto aos botões azuis que são links

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A regra global de link força a cor azul em todo `<a>`; botão azul com link dentro fica com texto azul sobre fundo azul (1:1), invisível.
* Usuário percebe: O botão "Ir para o início" da página 404 e o "Abrir PDF" do negócio voltam a ter texto.
* Evidência: `src/index.css:583` · `src/pages/NotFound.tsx:75` · `src/pages/crm/CrmDealDetailPage.tsx:315` · `src/components/layout/sidebar/RestrictedRouteNotice.tsx:174` · `src/components/bi/ChurnRiskBanner.tsx:92` — 44 botões com link dentro; 4 com fundo sólido (texto some); 30 de contorno mudam de peso
* Mudança: `:root a:not(...)` e `.dark a:not(...)` passam a `:where(a:not([class]))` (só link sem classe, especificidade zero); dar `text-primary` aos 8 links de texto que têm classe sem cor
* Arquivos: `src/index.css`, `src/components/legal/ConsentGate.tsx`, `src/components/products/CompatiblePackagingsList.tsx`, `src/pages/admin/AdminFreteSettingsPage.tsx`, `src/pages/admin/AdminEmbalagensFerramentasPage.tsx`, `src/pages/admin/SellerDiscountLimitsAdminPage.tsx`, `src/pages/admin/AdminSeoCatalogoPage.tsx`, `src/pages/admin/AdminNovidadesPipelinePage.tsx`, `src/pages/admin/AdminCategoriaRevisarPage.tsx`
* Aceite: `grep -c "a:not(\[class\*='link-'\])" src/index.css` = 0 e, na 404, o botão azul mostra texto branco (contraste ≥ 4,5:1)
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E010 — Devolver a cor aos textos de erro, sucesso e alerta

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: `.dark p, .dark span, .dark label, .dark td…` define cor branca com força maior que `text-destructive`, `text-success`, `text-warning` e `text-primary`: o aviso sai branco como texto comum.
* Usuário percebe: Mensagem de erro volta a ser vermelha, sucesso verde e alerta amarelo.
* Evidência: `src/index.css:540` · `src/index.css:547` · `src/index.css:549` — 954 textos coloridos em p/span/label/td/th/li (327 de erro, 81 de alerta, 53 de sucesso) hoje brancos; medido no navegador: `span.text-destructive` = rgb(250,250,249)
* Mudança: apagar `color` das regras `.dark p…li` e `.dark .text-muted-foreground`; a cor base já vem do `body`
* Arquivos: `src/index.css`
* Aceite: no navegador, `<span class="text-destructive">` tem cor diferente de `--foreground`; `perl -0777 -ne '$n++ while /\.dark (?:li|\.text-muted-foreground) \{[^}]*\bcolor:/g; END{print $n+0}' src/index.css` → 0 (hoje 2)
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E011 — Impedir que a busca do cabeçalho estoure a barra em 1366 px

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O texto da busca não trunca: quebra em 3 linhas, a caixa vai a 83 px de altura (de -14 a 69 px) num cabeçalho de 56 px e cobre o breadcrumb.
* Usuário percebe: A busca volta a ser uma linha só, sem tapar o caminho da página.
* Evidência: `src/components/search/GlobalSearchPalette.tsx:159` · `src/components/search/GlobalSearchPalette.tsx:153` · `src/components/layout/Header.tsx:231` — todas as telas logadas em 1366 px
* Mudança: No botão da busca (linha 153): acrescentar "h-9 min-w-0" e retirar "py-[9px]"; no span do texto (linha 159): acrescentar "min-w-0 truncate" e trocar o texto por "Buscar produtos, orçamentos ou clientes"; em Header.tsx:231, "mx-6 hidden max-w-2xl flex-1 md:block" → "mx-6 hidden min-w-0 max-w-2xl flex-1 md:block". Sem o min-w-0 no Header.tsx, a busca empurra os ícones da direita para fora da tela. Em 1366 o texto termina em reticências; em 1920 aparece inteiro. Os dois arquivos estão no limite de tamanho congelado: só trocar classes e texto na mesma linha
* Arquivos: `src/components/search/GlobalSearchPalette.tsx`, `src/components/layout/Header.tsx`
* Aceite: em 1366×768, o botão visível com `aria-label="Abrir busca global"` mede 36 px de altura e fica dentro do cabeçalho, e nenhum botão do cabeçalho tem right maior que 1366; em 1920 o texto da busca aparece sem reticências
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E012 — Remover as pílulas azuis vazias do menu lateral

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A condição `item.badge !== null` deixa passar `undefined`: todo item sem contador ganha uma pílula azul vazia de 20 px, que rouba espaço e corta "Novo Orçamento".
* Usuário percebe: Somem os tracinhos azuis e o nome do item aparece inteiro.
* Evidência: `src/components/layout/sidebar/SidebarNavGroup.tsx:209` — 14 pílulas vazias visíveis ao abrir o menu
* Mudança: `item.badge !== null` → `item.badge !== undefined && item.badge !== null` (não usar `!= null`: o lint do projeto proíbe)
* Arquivos: `src/components/layout/sidebar/SidebarNavGroup.tsx`
* Aceite: no menu aberto, nenhum `span.rounded-full` sem texto (hoje 14); "Novo Orçamento" sem reticências em 1366 px; `npx eslint src/components/layout/sidebar/SidebarNavGroup.tsx` sem erro
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E013 — Consertar o painel de orçamentos que não abre

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O gráfico "Evolução Mensal" usa `ChartTooltipContent` fora de `ChartContainer`; o componente lança erro e a tela inteira vira "Falha no Módulo" quando há dados. (/orcamentos/dashboard)
* Usuário percebe: O painel de orçamentos volta a abrir.
* Evidência: `src/pages/quotes/QuotesDashboardPage.tsx:335` · `src/components/ui/chart.tsx:31` · `src/pages/quotes/QuotesDashboardPage.tsx:331` · `src/pages/quotes/QuotesDashboardPage.tsx:324` — 1 tela, 100% das aberturas com dado mensal
* Mudança: No gráfico "Evolução Mensal": trocar `<div className="h-64"><ResponsiveContainer width="100%" height="100%">…</ResponsiveContainer></div>` por `<ChartContainer className="aspect-auto h-64 w-full" config={{ total: { label: 'Total' }, approved: { label: 'Aprovados' }, rejected: { label: 'Rejeitados' } }}>…</ChartContainer>`, com o mesmo BarChart dentro; importar ChartContainer na linha 17, junto de ChartTooltip. As cores continuam nas barras. O gráfico de pizza não muda e continua usando ResponsiveContainer
* Arquivos: `src/pages/quotes/QuotesDashboardPage.tsx`
* Aceite: `/orcamentos/dashboard` com pelo menos 1 orçamento no mês mostra o gráfico com 256 px de altura e nenhuma tela de erro; ao passar o mouse numa barra aparece o quadro com Total, Aprovados e Rejeitados
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E014 — Devolver espaço à lista de itens no Resumo do orçamento em edição

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em telas com 700px ou mais de altura, a lista de itens pode encolher até sumir: a 1366×768 sobram cerca de 10px para ela, porque desconto, margem e totais ocupam o resto, e nenhum dos 24 itens aparece. (/orcamentos/:id/editar)
* Usuário percebe: Ao editar um orçamento, os produtos dele aparecem logo na abertura.
* Evidência: `src/components/quotes/QuoteBuilderSummaryItems.tsx:81` · `src/components/quotes/QuoteBuilderSummaryColumn.tsx:210` · `src/components/quotes/QuoteBuilderSummaryColumn.tsx:174` — 0 de 24 itens visíveis a 1366 (e 0 de 1 no print com um item só)
* Mudança: Lista (QuoteBuilderSummaryItems:81): `lg:min-h-[140px] lg:flex-1 [@media(min-height:700px)]:lg:min-h-0 [@media(min-height:700px)]:lg:overflow-y-auto` → `lg:min-h-[140px] lg:flex-1 [@media(min-height:700px)]:lg:min-h-[240px] [@media(min-height:700px)]:lg:overflow-y-auto` (a rolagem própria fica). Coluna (QuoteBuilderSummaryColumn:210): `lg:overflow-y-auto [@media(min-height:700px)]:lg:overflow-hidden` → `lg:overflow-y-auto`. Não mover nada: desconto e margem já ficam fora do rodapé e passam a rolar com a coluna; o rodapé com Total e botões continua fixo embaixo. No teste de navegador, atualizar só o comentário do topo que diz que a lista é o único bloco que rola.
* Arquivos: `src/components/quotes/QuoteBuilderSummaryItems.tsx`, `src/components/quotes/QuoteBuilderSummaryColumn.tsx`, `e2e/quotes/quote-summary-sticky-bottom-visual.spec.ts`
* Aceite: A 1366×768 em /orcamentos/:id/editar, ao abrir: [data-testid=quote-summary-items-scroll] com altura ≥ 240px (hoje ~10px) e [data-testid=quote-summary-item-0] inteiro visível; depois de rolar a página 150px, [data-testid=summary-total-value] fica inteiro na tela; rolando a coluna, desconto e margem aparecem inteiros acima do rodapé
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E015 — Remover a segunda faixa de abas de carrinhos

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A página monta CartTabsRich e, logo abaixo, SellerCartTabsBar, que monta o mesmo CartTabsRich: duas faixas idênticas, 84px perdidos no topo a 1366. (/carrinhos/:cartId)
* Usuário percebe: Os carrinhos aparecem em uma fileira só.
* Evidência: `src/pages/products/SellerCartsPage.tsx:614` · `src/pages/products/SellerCartsPage.tsx:636` · `src/pages/products/SellerCartsPage.tsx:61` · `src/pages/products/seller-carts/SellerCartTabsBar.tsx:25` — 2 faixas iguais em 3 de 3 larguras
* Mudança: Remover o bloco das linhas 612-622 e o import de CartTabsRich (linha 61), que fica sem uso; manter só <SellerCartTabsBar> (linha 636), sem alterar esse componente
* Arquivos: `src/pages/products/SellerCartsPage.tsx`
* Aceite: document.querySelectorAll('[role=tablist][aria-label=Carrinhos]').length = 1 em /carrinhos/:cartId; `grep -c "CartTabsRich" src/pages/products/SellerCartsPage.tsx` = 0
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E016 — Impedir que a barra de 13 abas de Cadastros saia da tela

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A barra de abas vai de x=312 a x=1917 numa tela de 1366 (551px para fora), sem rolagem nem quebra; em 1920 encosta na borda direita. (/admin/cadastros)
* Usuário percebe: Todas as abas de Cadastros ficam ao alcance.
* Evidência: `src/pages/admin/AdminCadastrosPage.tsx:151` · `src/components/ui/tabs.tsx:15` — 5 abas cortadas em 1366 (4 invisíveis e 1 parcial); em 375 só 2 cabem
* Mudança: <TabsList> puro (linha 151) → <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1 max-sm:flex-nowrap max-sm:overflow-x-auto">: em telas a partir de 640px as abas quebram em duas linhas; no celular ficam em uma linha com rolagem lateral
* Arquivos: `src/pages/admin/AdminCadastrosPage.tsx`
* Aceite: Em 1366 e 1920, as 13 [role=tab] têm getBoundingClientRect().right menor ou igual ao right do próprio [role=tablist], e este termina dentro da tela; em 375 o [role=tablist] tem right ≤ 359 e scrollWidth maior que clientWidth (rola para o lado)
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E017 — Destrocar os cabeçalhos "Role" e "Cargo (DP)" na tabela de usuários

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O cabeçalho diz Role e depois Cargo (DP), mas as células vêm na ordem inversa: sob "Role" aparece "—" e sob "Cargo (DP)" aparece o selo "Dev" em 24 de 24 linhas. (/admin/usuarios)
* Usuário percebe: Cargo e nível de acesso de cada pessoa aparecem sob o título certo.
* Evidência: `src/components/admin/users/UserTable.tsx:43` · `src/components/admin/users/UserTable.tsx:44` · `src/components/admin/users/UserTable.tsx:74` · `src/components/admin/users/UserTable.tsx:77` — 2 colunas trocadas, 24/24 linhas
* Mudança: <TableHead>Role / <TableHead>Cargo (DP) → <TableHead>Cargo / <TableHead>Papel, na mesma ordem das células
* Arquivos: `src/components/admin/users/UserTable.tsx`
* Aceite: Na tabela, o selo Dev/Supervisor/Agente fica sob "Papel" e o cargo do DP fica sob "Cargo"
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E018 — Empilhar o cabeçalho da coleção no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Ícone, texto e botões ficam lado a lado em 375 e o bloco de botões não encolhe: o título fica com ~106px (6 linhas), o cabeçalho com 560px e "Apresentar" sai cortado. (/colecoes/:id)
* Usuário percebe: No celular, o nome da coleção fica legível e nenhum botão some.
* Evidência: `src/components/collections/CollectionDetailHeader.tsx:54` · `src/components/collections/CollectionDetailHeader.tsx:90` — coluna de 106px; cabeçalho 560px de 812px
* Mudança: linha 54: "flex items-start gap-4" → "flex flex-col gap-4 sm:flex-row sm:items-start"; bloco de botões (linha 90): "flex shrink-0 flex-wrap items-center gap-2" → "flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0". Cada botão mantém a própria largura
* Arquivos: `src/components/collections/CollectionDetailHeader.tsx`
* Aceite: Em 375 o h1 da coleção usa ≥ 240px de largura e todos os botões têm right ≤ 359
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E019 — Reorganizar a linha de cada data do calendário para o nome aparecer

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Data, quantidade e contagem não encolhem e o nome é o único que cede: num card de 241px em 1366 sobram cerca de 75px (umas 9 letras) com data curta, e menos quando a data é uma regra por extenso; em 375, sem coluna base na grade, os cartões estouram até x=504. (/calendario-comemorativo)
* Usuário percebe: O nome da data comemorativa aparece, no computador e no celular.
* Evidência: `src/pages/CommemorativeCalendarPage.tsx:66` · `src/pages/CommemorativeCalendarPage.tsx:67` · `src/pages/CommemorativeCalendarPage.tsx:240` · `src/pages/CommemorativeCalendarPage.tsx:234` — nome com cerca de 9 letras em 1366 (29 a 39px no mock, que usa data longa); 129px além da borda em 375
* Mudança: DateChip: a bolinha continua à esquerda; o resto vira um bloco "min-w-0 flex-1" com duas linhas: na 1ª, o nome ("line-clamp-2 text-sm", no lugar de "min-w-0 flex-1 truncate"); na 2ª, "mt-1 flex flex-wrap items-center gap-2" com a data (text-xs, sem shrink-0), o selo de quantidade e, em campanha, os dias que faltam; no botão, "items-center" → "items-start". Nas duas grades (linhas 234 e 240), "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" → "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"; no Card do mês, className="min-w-0". Manter os data-testid
* Arquivos: `src/pages/CommemorativeCalendarPage.tsx`
* Aceite: Em 375 todo [data-testid="month-card"] tem right ≤ 359 e em 1366 nomes de até 30 caracteres aparecem sem reticências
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E020 — Refazer a quebra da barra de filtros do estoque

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A barra é uma linha só em telas largas e uma coluna no celular: em 1366 a busca encolhe até ~80px ("Busc"); em 375 sobram três botões só com ícone, um por linha. (/estoque)
* Usuário percebe: Dá para ler o que se digita na busca e entender cada botão do estoque.
* Evidência: `src/components/inventory/StockFilterToolbar.tsx:215` · `src/components/inventory/StockFilterToolbar.tsx:655` · `src/components/inventory/StockFilterToolbar.tsx:234` · `src/components/inventory/StockFilterToolbar.tsx:427` · `src/components/inventory/StockFilterToolbar.tsx:533` · `src/components/inventory/StockFilterToolbar.tsx:656` · `src/components/inventory/StockHelpTooltip.tsx:31` — campo de busca com 78px em 1366; 3 botões sem texto em 375
* Mudança: Manter a ordem atual dos campos (quantidade antes da busca é pedido do dono e tem teste). (1) linha 215: "flex flex-col gap-2 sm:flex-row" → "flex flex-row flex-wrap gap-2"; (2) StockHelpTooltip passa a aceitar className, somado ao "inline-flex" do span (linha 31) com cn(); (3) na dica da quantidade, className="w-full sm:w-auto"; na dica da busca, className="w-full sm:flex-1"; (4) no bloco do campo de busca (linha 656), "relative flex-1" → "relative flex-1 sm:min-w-[280px]"; (5) nos três botões (linhas 234, 427 e 533), tirar "hidden sm:inline" para o nome aparecer sempre. O arquivo está no limite de tamanho congelado (813 linhas): para compensar as duas linhas novas, apagar o comentário "Status chips removed…" e a linha em branco depois dele. Em 1366 a busca desce para a segunda linha, ao lado de "Atualizado agora"
* Arquivos: `src/components/inventory/StockFilterToolbar.tsx`, `src/components/inventory/StockHelpTooltip.tsx`
* Aceite: Em 1366 o input "Buscar no Estoque…" tem ≥ 280px (hoje 78); em 375 os botões Filtros, Em Estoque e Risco mostram o nome; `grep -c "hidden sm:inline" src/components/inventory/StockFilterToolbar.tsx` = 0; `npx vitest run tests/StockFilterToolbar.field-order.test.tsx` e `node scripts/check-file-size-baseline.mjs` passam
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E021 — Mostrar o nome completo de cada item no orçamento do cliente

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 375px o nome do item é cortado em ~20 letras ("Kit Executivo Premium c…", "Caneca Cerâmica Branc…") e não há foto nem outra forma de ler o resto. (/aprovar/:token)
* Usuário percebe: O cliente lê o nome completo do que está comprando.
* Evidência: `src/pages/public/QuoteApprovalPage.tsx:181` — 3 de 4 itens cortados no print
* Mudança: "truncate font-medium" → "break-words text-sm font-semibold" (sem truncate e sem limite de linhas)
* Arquivos: `src/pages/public/QuoteApprovalPage.tsx`
* Aceite: Em 375px, um nome de 80 letras em /aprovar aparece inteiro: o elemento do nome tem scrollWidth ≤ clientWidth e scrollHeight ≤ clientHeight
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E022 — Fazer o botão "Criar orçamento com sugestões" caber nele mesmo

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O texto e os ícones do botão principal passam da borda dos dois lados: a coluna tem 224px (lg:w-56) e o botão grande usa 32px de respiro por lado, sobrando 160px para texto + 2 ícones. (/ferramentas/bi)
* Usuário percebe: O botão de criar orçamento aparece inteiro.
* Evidência: `src/components/bi/ClientHealthHero.tsx:343` · `src/components/bi/ClientHealthHero.tsx:345` · `src/components/bi/ClientHealthHero.tsx:356` · `src/hooks/bi/useClientHealthScore.ts:201` — 1 botão, nas 2 larguras vistas
* Mudança: No botão principal: size="lg" → size="default"; na classe, "w-full gap-2 font-semibold shadow-md" → "w-full gap-2 px-3 text-sm font-semibold shadow-md"; retirar a seta ArrowRight da linha 356 (manter o import, que a linha 323 usa); na coluna (linha 343), "lg:w-56" → "lg:w-72" (288px)
* Arquivos: `src/components/bi/ClientHealthHero.tsx`
* Aceite: Em 1366 e 375, com "Criar orçamento com sugestões" e com "Criar orçamento de oportunidade", o botão tem scrollWidth ≤ clientWidth
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E023 — Mostrar o período escolhido por inteiro em Tendências

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O seletor tem 140px fixos e exibe "Últimos …" em todas as larguras: não se lê se são 7, 30 ou 90 dias. (/tendencias)
* Usuário percebe: A pessoa sabe de que período são os números.
* Evidência: `src/pages/bi/TrendsPage.tsx:481` — cortado em 3 de 3 larguras
* Mudança: "w-[140px]" → "w-[150px] px-3 sm:w-[184px] sm:px-4"; ícone Calendar com "hidden sm:block"
* Arquivos: `src/pages/bi/TrendsPage.tsx`
* Aceite: Com "Últimos 30 dias", o span do texto tem scrollHeight ≤ clientHeight em 375, 1366 e 1920 (hoje 46 > 23), e em 375 o botão Atualizar continua na mesma linha
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E024 — Fazer o botão "Usar template" caber dentro do cartão

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Dois botões com ícone disputam ~205px úteis do cartão: o principal ultrapassa a borda e é cortado, com o ícone inteiro escondido, em todos os cartões. (/magazine/templates)
* Usuário percebe: O botão principal do modelo aparece inteiro.
* Evidência: `src/pages/magazine/templates-gallery/TemplateCard.tsx:235` · `src/pages/magazine/templates-gallery/TemplateCard.tsx:242` · `src/pages/magazine/templates-gallery/TemplateCard.tsx:279` — 12 de 12 cartões da grade a 1366
* Mudança: retirar os ícones Eye e ExternalLink (o clique não abre outra janela); nos dois botões flex-1 → flex-auto e px-3; manter a altura de 40px
* Arquivos: `src/pages/magazine/templates-gallery/TemplateCard.tsx`
* Aceite: a 1366, right do botão [data-testid^=template-use-] ≤ right do cartão − 16px nos 12 cartões
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E025 — Permitir que as ações do cartão de kit quebrem linha em vez de sair do cartão

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O rodapé do cartão põe total + "Continuar edição" + 3 ícones numa linha sem quebra: a 1366 o grupo vai até 1392px (1463px com valor grande) e a lixeira fica fora da tela. (/meus-kits)
* Usuário percebe: O botão de excluir aparece em todos os kits.
* Evidência: `src/components/kit-library/KitCard.tsx:263` · `src/components/kit-library/KitCard.tsx:273` — grupo de ~303px em 288px úteis do cartão; termina em 1392px (1463 com valor grande) numa tela de 1366
* Mudança: rodapé: flex flex-wrap items-end justify-between gap-2; grupo de ações: ml-auto flex flex-wrap items-center justify-end gap-1; botões de ícone h-8 w-8 min-h-0 min-w-0 a partir de sm (44px abaixo de 640)
* Arquivos: `src/components/kit-library/KitCard.tsx`
* Aceite: a 1366, nenhum botão dentro do KitCard tem right maior que o right do cartão, com rascunho e valor de R$ 123.456.789,12
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E026 — Quebrar o bloco "Quantidade" do simulador em duas linhas no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O bloco é shrink-0 e soma rótulo + 5 atalhos + campo na mesma linha: chega a 551px numa tela de 375 e corta o "1k" e o campo de digitar a quantidade. (/simulador)
* Usuário percebe: No celular dá para digitar qualquer quantidade.
* Evidência: `src/components/simulator/wizard/StepProduct.tsx:96` · `src/components/simulator/wizard/StepProduct.tsx:121` — 176px de conteúdo fora da tela; campo de quantidade 100% oculto
* Mudança: flex shrink-0 items-center gap-4 → flex w-full flex-wrap items-center gap-3 sm:w-auto; campo w-full sm:w-24 text-right tabular-nums
* Arquivos: `src/components/simulator/wizard/StepProduct.tsx`
* Aceite: a 375, right do input de quantidade ≤ 359px
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E027 — Fazer a barra de carregamento do topo terminar

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O efeito do pai chama `NProgress.start()` depois que o filho já chamou `done()`: a barra azul fica parada no topo para sempre.
* Usuário percebe: A linha azul no topo some quando a página termina de carregar.
* Evidência: `src/routes/AppRoutes.tsx:75` · `src/routes/AppRoutes.tsx:89` · `src/routes/AppRoutes.tsx:101` — todas as rotas; barra ainda em 99,4% após 12 s
* Mudança: iniciar só no `fallback` do Suspense (linha 89) e tirar o `NProgress.start()` do efeito (linha 75); manter o performanceTracker
* Arquivos: `src/routes/AppRoutes.tsx`
* Aceite: 3 s depois de abrir qualquer rota, `document.querySelector("#nprogress")` é nulo
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E028 — Mostrar um só botão flutuante "+" no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em telas menores que 1024 px aparecem dois botões "+" redondos ao mesmo tempo (o flutuante e o da barra inferior), e o flutuante cobre valor, status e botões da lista.
* Usuário percebe: A lista fica livre e só existe um lugar para criar.
* Evidência: `src/components/quotes/QuickQuoteFAB.tsx:123` · `src/components/mobile/SmartMobileNav.tsx:175` · `src/components/mobile/SmartMobileNav.tsx:182` — todas as telas logadas em 375 px
* Mudança: Em QuickQuoteFAB: trocar o `return null` das rotas de `HIDDEN_FAB_PATHS` por uma variável `botaoOculto`, que esconde só o bloco do botão (o `motion.div` das linhas 121 a 213); o `ExpertChatDialog` fica sempre montado, senão o Flow não abre em /orcamentos/novo e /mockup-generator. O mesmo bloco recebe `hidden lg:block`. Em SmartMobileNav: acrescentar em `quickActions` o 6º item `{ icon: Bot, label: "Flow", href: "__open_expert__" }` (a grade de 3 colunas fecha em 2 linhas) e, em `handleQuickAction`, quando o href for `__open_expert__`, fechar o menu e chamar `useOracleVoiceBridge.getState().openOracle()` (src/stores/oracleVoiceBridge.ts) em vez de navegar. Nos dois testes de navegador, conferir o botão flutuante só nas larguras de 1024 px ou mais e, abaixo disso, exigir que ele não apareça.
* Arquivos: `src/components/quotes/QuickQuoteFAB.tsx`, `src/components/mobile/SmartMobileNav.tsx`, `e2e/flows/35-floating-buttons-stability.spec.ts`, `e2e/flows/p0/critical-audit-validation.spec.ts`
* Aceite: Em 375 e 768 px, em /orcamentos: `[data-testid=quick-quote-fab]` não está visível e há exatamente 1 botão "+" fixo (`aria-label="Abrir menu de ações"`); em 1366 px o flutuante continua visível. Em 375 px, tocar "+" e depois "Flow" abre o assistente em /orcamentos e também em /orcamentos/novo
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E029 — Reorganizar o cabeçalho de Orçamentos no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Título e controles disputam a mesma linha: busca, ordenação e 3 botões ficam empilhados em 78px de largura (a busca mostra só 'Bu'), com área morta à esquerda, e a primeira linha de dado só aparece em y≈510 de 812px. (/orcamentos)
* Usuário percebe: No celular, a busca de orçamentos fica larga o bastante para digitar o nome do cliente.
* Evidência: `src/pages/quotes/QuotesListPage.tsx:119` · `src/pages/quotes/QuotesListPage.tsx:135` — 5 controles em 78px
* Mudança: Contêiner dos controles (linha 135): `flex min-w-0 flex-1 flex-col gap-2 sm:flex-none sm:flex-row sm:items-center` → `flex w-full min-w-0 basis-full flex-wrap items-center gap-2 sm:w-auto sm:flex-none sm:basis-auto sm:flex-nowrap`; caixa da busca: `relative w-full sm:w-[260px] lg:w-[320px]` → acrescentar `basis-full sm:basis-auto`; SelectTrigger da ordenação: `w-full sm:w-[170px]` → `w-auto min-w-0 flex-1 sm:w-[170px] sm:flex-none`. Os 3 botões de ícone ficam na mesma 2ª linha, sem mudança.
* Arquivos: `src/pages/quotes/QuotesListPage.tsx`
* Aceite: A 375, [data-testid=quotes-search-input] com largura ≥ 300px (hoje 78px), ordenação e 3 botões na mesma linha, e [data-testid=quotes-table-hscroll] começando em y ≤ 400 (hoje 467); a 1366 o cabeçalho continua em uma linha
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E030 — Remover o segundo bloco Prazo de produção do formulário de orçamento

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O mesmo cartão 'Prazo de produção', com o mesmo campo 'Prazo de entrega estimado (dias úteis)', é desenhado 2 vezes no cartão Condições, antes e depois do Frete: ~165px repetidos. (/orcamentos/novo e /orcamentos/:id/editar)
* Usuário percebe: O prazo de produção é pedido uma vez só.
* Evidência: `src/pages/quotes/QuoteBuilderPage.tsx:515` · `src/pages/quotes/QuoteBuilderPage.tsx:612` — 2 blocos iguais ligados ao mesmo campo
* Mudança: Manter QuoteProductionLeadTimeSection (:515-518) e remover o ProductionLeadTimeCard avulso (:612-634) junto com o import que sobra; os dados e as funções são os mesmos
* Arquivos: `src/pages/quotes/QuoteBuilderPage.tsx`
* Aceite: grep -c '<ProductionLeadTimeCard' src/pages/quotes/QuoteBuilderPage.tsx deve dar 0 e a tela mostrar 1 título 'Prazo de produção'
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E031 — Devolver a forma às chaves e caixas de marcar no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: No celular, a chave de ligar (44×24) vira um disco e a caixa de marcar (20×20) vira um quadrado de 44, porque a regra de tamanho mínimo de toque estica o desenho inteiro. (todas as telas)
* Usuário percebe: A chave de ligar e a caixa de marcar voltam à forma normal no celular.
* Evidência: `src/styles/responsive.css:107` · `src/styles/responsive.css:112` · `src/styles/responsive.css:113` · `src/styles/responsive.css:110` · `src/components/ui/switch.tsx:12` · `src/components/ui/checkbox.tsx:14` · `src/components/ui/radio-group.tsx:23` — medido com o CSS compilado a 375: chave 44×44, caixa 44×44, opção 44×44, rótulo ao lado 44 de altura; afeta 163 usos (106 chaves, 50 caixas, 7 opções) em 111 arquivos
* Mudança: No bloco `@media (max-width: 639px)` de responsive.css (linhas 107 a 115): `button:not([aria-hidden='true'])` → `button:not([aria-hidden='true']):not([role='switch']):not([role='checkbox']):not([role='radio'])` e apagar a linha de `label`. Em Switch, Checkbox e RadioGroupItem, acrescentar ao elemento raiz `relative max-sm:after:absolute max-sm:after:left-1/2 max-sm:after:top-1/2 max-sm:after:h-11 max-sm:after:w-11 max-sm:after:-translate-x-1/2 max-sm:after:-translate-y-1/2 max-sm:after:content-['']`: a área de toque continua com 44px só no celular, sem mudar o desenho.
* Arquivos: `src/styles/responsive.css`, `src/components/ui/switch.tsx`, `src/components/ui/checkbox.tsx`, `src/components/ui/radio-group.tsx`
* Aceite: A 375px: chave mede 44×24, caixa e opção medem 20×20 (hoje 44×44) e tocar 10px acima ou abaixo delas ainda aciona; a 1366px nada muda
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E032 — Reduzir as colunas de Reposição, Novidades e Favoritos quando há painel lateral

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A grade mostra 5 colunas a partir de 1280px de janela, com 32px entre elas, sem descontar o menu (256px) e o painel lateral (280px): sobram cerca de 115px por cartão. (/reposicao, /novidades e /favoritos)
* Usuário percebe: Os cartões de Reposição, Novidades e Favoritos ficam largos o bastante para ler nome e preço.
* Evidência: `src/components/replenishments/grid-layout.ts:27` · `src/components/replenishments/grid-layout.ts:53` · `src/components/replenishments/grid-layout.ts:65` — card de 115px em /reposicao, 112px em /novidades e 118px em /favoritos, em 1366
* Mudança: Em GRID_COLS_CLASS: opção 4 → `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4`; opção 5 → `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4 ultra-wide:grid-cols-5` (`ultra-wide` = 1920px, já existe no tailwind.config.ts). Em useResponsiveColumns, a mesma conta: acrescentar `useMediaQuery('(min-width: 1536px)')` e `useMediaQuery('(min-width: 1920px)')`; no caso 4: 2xl 4, xl 3, lg 4, sm 3, senão 2; no caso 5 e no padrão: ultra-wide 5, 2xl 4, xl 3, lg 4, sm 3, senão 2. Em getGridGapClass, o retorno final `gap-x-8 gap-y-8` → `gap-x-4 gap-y-8`. As opções 3, 6 e 8 não mudam de número de colunas.
* Arquivos: `src/components/replenishments/grid-layout.ts`
* Aceite: Com a opção padrão de 5 colunas, o card de /reposicao, /novidades e /favoritos tem ≥ 180px de largura em 1366, 1536 e 1920 (hoje 115, 112 e 118px em 1366), e a rolagem não deixa buraco nem repete cartão
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E033 — Impedir que preço e estoque se atropelem no card de produto

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A linha de preço e estoque não quebra: com preço ou estoque grandes o selo passa da borda (x=1393 numa tela de 1366) e o preço sai cortado como "R$ 123.456". (/ e /filtros)
* Usuário percebe: Preço e quantidade aparecem inteiros, mesmo em produto caro ou com muito estoque.
* Evidência: `src/components/products/ProductCard.tsx:891` · `src/components/products/ProductCard.tsx:928` — estoque até x=1393 (home b1); preço cortado em 3/3 cards (filtros b2)
* Mudança: flex items-end justify-between → flex flex-wrap items-end justify-between gap-x-2 gap-y-1, preço whitespace-nowrap tabular-nums
* Arquivos: `src/components/products/ProductCard.tsx`
* Aceite: Com dados extremos nenhum .stock-indicator ultrapassa a borda do card
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E034 — Mostrar as medidas do produto por inteiro

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: As especificações ficam em 3 colunas fixas com corte no rótulo e no valor: "D. 1.." em 1366 e "Circunferê…"/"Profundida…" em 1920. (/produto/:id)
* Usuário percebe: As medidas do produto aparecem completas.
* Evidência: `src/components/products/ProductDimensions.tsx:157` · `src/components/products/ProductDimensions.tsx:44` · `src/components/products/ProductDimensions.tsx:47` — rótulos e valores cortados em 1366 e 1920
* Mudança: Na versão compacta (linha 157): `grid grid-cols-3 gap-2` → `grid grid-cols-1 gap-2 ultra-wide:grid-cols-2` (`ultra-wide` = 1920px, já existe no tailwind.config.ts). No SpecItem compacto: rótulo `truncate text-[10px] leading-none` → `text-xs leading-tight`; valor `truncate text-sm font-bold leading-none` → `text-sm font-semibold leading-tight tabular-nums`; unidade `text-[10px]` → `text-xs`. A versão não compacta não muda.
* Arquivos: `src/components/products/ProductDimensions.tsx`
* Aceite: Nenhum rótulo ou valor do bloco de medidas tem scrollWidth > clientWidth em 375, 1366, 1536 e 1920 (hoje há cortes em 375, 1366 e 1920)
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E035 — Dar largura ao nome do item na proposta vista no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Foto de 64px + valor na mesma linha deixam ~100px para o nome, que quebra em 8 linhas num item de cerca de 75 letras; esse item passa de 200px de altura e os outros ficam em ~140px. (/aprovacao/:token)
* Usuário percebe: No celular, cada item ocupa poucas linhas e o nome é legível.
* Evidência: `src/pages/quotes/PublicQuoteApprovalPage.tsx:119` · `src/pages/quotes/PublicQuoteApprovalPage.tsx:125` · `src/pages/quotes/PublicQuoteApprovalPage.tsx:142` — 8 linhas e ~213px no 1º item; ~140px nos demais; ~100px de largura útil
* Mudança: Foto (linha 125): `h-16 w-16` → `h-12 w-12 shrink-0 sm:h-16 sm:w-16`. Tirar o `<p>` do subtotal (linha 142) de fora e colocá-lo dentro do bloco do texto, na mesma linha da quantidade, em qualquer largura: `<div className="mt-1 flex items-baseline justify-between gap-2">` com a quantidade à esquerda (`text-xs text-muted-foreground tabular-nums`, escrita com `item.quantity.toLocaleString('pt-BR')`) e o subtotal à direita (`whitespace-nowrap text-sm font-semibold tabular-nums`). Existe um só subtotal por item; nenhum cálculo muda.
* Arquivos: `src/pages/quotes/PublicQuoteApprovalPage.tsx`
* Aceite: Em 375px, um nome de até 80 letras ocupa no máximo 3 linhas (hoje 8 com cerca de 75 letras) e cada item mostra o subtotal uma única vez; 1500 unidades aparecem como "1.500"
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E036 — Descer a barra de cliente/desfazer para baixo das abas no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Abas e barra dividem uma linha sem quebra: a 375 a barra vai de 312 a 533px e "Sem cliente", "Trocar cliente", refazer e "Meus mockups" ficam cortados. (/mockup-generator)
* Usuário percebe: No celular, cliente, desfazer e refazer aparecem inteiros.
* Evidência: `src/pages/mockups/MockupGenerator.tsx:263` — 4 controles cortados a 375; 158px fora da tela
* Mudança: mb-2 flex items-center justify-between gap-2 → mb-4 flex flex-wrap items-center justify-between gap-2
* Arquivos: `src/pages/mockups/MockupGenerator.tsx`
* Aceite: a 375, nenhum elemento de [data-testid=mockup-toolbar-client] nem "Meus mockups" tem right > 359px
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E037 — Impedir que o tour de boas-vindas abra por cima do aceite de termos

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O tour é z-[100] e cobre a tela com pointer-events-auto; o aceite de termos é um Dialog z-50 e useOnboarding abre o tour sem consultar o aceite.
* Usuário percebe: No primeiro acesso aparece uma janela por vez, na ordem certa.
* Evidência: `src/components/onboarding/OnboardingTour.tsx:138` · `src/hooks/ui/useOnboarding.ts:163` · `src/components/layout/GlobalOverlay.tsx:41` · `src/components/layout/MainLayout.tsx:120` — 2 sobreposições independentes no mesmo primeiro acesso · NÃO VERIFICADO VISUALMENTE
* Mudança: em OnboardingTour: const gate = useConsentGate(); const ativo = showTour && !gate.isLoading && !gate.mustAccept; usar ativo no return e nos efeitos (inclusive o que navega); manter z-[100]
* Arquivos: `src/components/onboarding/OnboardingTour.tsx`
* Aceite: Usuário novo sem aceite registrado: só o diálogo de termos aparece; depois de aceitar, o tour abre (hoje os dois abrem juntos)
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E038 — Tirar a barra de etapas da linha do título no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A barra de etapas divide a linha com ícone, título e Reset: em 375px os 5 círculos se sobrepõem em ~45px no novo e somem por completo no editar (nav com overflow-hidden e botões shrink-0). (/orcamentos/novo e /orcamentos/:id/editar)
* Usuário percebe: No celular dá para ver em que passo do orçamento você está.
* Evidência: `src/pages/quotes/QuoteBuilderPage.tsx:176` · `src/components/quotes/QuoteBuilderStepper.tsx:54` · `src/components/quotes/QuoteBuilderStepper.tsx:78` — 5 etapas sobrepostas (novo), 0 visíveis (editar)
* Mudança: Linha (176): `flex flex-row items-center gap-2 sm:gap-4 lg:gap-6` → `flex flex-row flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-4 lg:gap-6`; bloco do título: `flex min-w-0 shrink items-center` → `flex min-w-0 flex-1 items-center sm:flex-initial`; contêiner da barra de etapas: `w-full min-w-0 flex-1 lg:flex lg:justify-end` → `order-last w-full min-w-0 flex-1 basis-full sm:order-none sm:basis-0 lg:flex lg:justify-end`. O Reset fica na 1ª linha, à direita.
* Arquivos: `src/pages/quotes/QuoteBuilderPage.tsx`
* Aceite: A 375, em /orcamentos/novo e /orcamentos/:id/editar, os 5 [data-testid^=quote-step-] sem interseção entre si e dentro de 0–375px, com título e Reset na mesma linha acima; a 1366 título, Reset e etapas continuam em uma linha
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E039 — Fazer os cartões de templates caberem no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A grade não declara coluna base: a 375px o cartão cresce com o nome até 514px, corta título, valor e menu, e a busca encolhe para ~54px ao lado de 2 botões. (/orcamentos/templates)
* Usuário percebe: No celular, os modelos cabem na tela e o campo de busca volta a ser um campo.
* Evidência: `src/components/quotes/QuoteTemplatesList.tsx:223` · `src/components/quotes/QuoteTemplatesList.tsx:170` — cartão até x=514 numa tela de 375
* Mudança: grid gap-4 → grid grid-cols-1 gap-4; barra: flex items-center → flex flex-wrap, com a busca em basis-full sm:basis-0 sm:flex-1
* Arquivos: `src/components/quotes/QuoteTemplatesList.tsx`
* Aceite: A 375, nenhum cartão com borda direita > 359px e busca com largura ≥ 300px
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E040 — Calcular as colunas da grade pela largura disponível, não pela janela

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O padrão é 5 colunas a partir de 1024px (3 abaixo), sem descontar menu de 256px e painel de 320px: cards de 96px em 1366 e 78px em 375, com nome em ~5 letras por linha. (/filtros)
* Usuário percebe: Os produtos ficam largos o bastante para ler nome e preço.
* Evidência: `src/components/products/ColumnSelector.tsx:72` · `src/components/products/ColumnSelector.tsx:74` · `src/components/products/VirtualizedProductGrid.tsx:49` · `src/components/products/VirtualizedProductGrid.tsx:55` · `src/components/products/VirtualizedProductGrid.tsx:354` — card 96px (1366), 78px (375)
* Mudança: Criar `src/components/products/useColumnsByWidth.ts`: recebe o máximo de colunas e devolve `[ref, colunas]`; o ref é função (callback ref) e liga um ResizeObserver, porque a área rolável é recriada quando o carregamento termina. Conta: largura útil = clientWidth − 32; colunas = `Math.max(2, Math.min(maximo, Math.floor(largura / 180)))`; enquanto a largura for 0 ou não houver ResizeObserver, devolver o máximo. Em VirtualizedProductGrid: `effectiveColumns = viewMode === "list" ? 1 : colunas` (a escolha da pessoa vira o máximo); ligar esse ref no mesmo elemento do `parentRef`; espaço entre colunas sempre 16 (apagar os casos 24 e 32); nos dois esqueletos (linhas 221 e 304) trocar as classes `grid-cols-2 sm:… lg:… xl:… 2xl:…` por `gridTemplateColumns: repeat(effectiveColumns, minmax(0, 1fr))` no style, para o carregamento ter as mesmas colunas da lista.
* Arquivos: `src/components/products/VirtualizedProductGrid.tsx`, `src/components/products/useColumnsByWidth.ts`
* Aceite: Nenhum card de produto em /filtros com menos de 160px de largura em 1366 e 1920, nem menos de 140px em 375 (hoje 96px e 78px); abrir e fechar o painel de filtros recalcula as colunas sem recarregar; no modo lista continua 1 por linha
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

#### E041 — Trazer o menu do usuário de volta para dentro da tela no celular e no tablet

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Os ícones do cabeçalho pedem 32 px (`h-8 w-8`) mas a variante impõe mínimo de 44 px; a soma passa da largura e o menu do usuário fica fora da tela, sem rolagem para alcançá-lo.
* Usuário percebe: No celular e no tablet volta a dar para abrir o perfil e sair do sistema.
* Evidência: `src/components/layout/Header.tsx:478` · `src/components/layout/Header.tsx:255` · `src/components/layout/Header.tsx:422` · `src/components/ui/button.tsx:40` · `src/styles/responsive.css:107` · `src/components/layout/Header.tsx:195` · `src/components/layout/Header.tsx:209` · `src/components/layout/Header.tsx:235` — 375 px: sino, "Mais opções" e menu do usuário fora (até x=483); 768 px: 6 botões fora (até x=1040); 1024 px: 4 fora (até x=1271). O menu do usuário é o único lugar com "Sair"
* Mudança: 1) button.tsx: novo tamanho `'icon-xs': "btn-icon-xs relative h-8 w-8 min-h-[32px] min-w-[32px] after:absolute after:-inset-x-0.5 after:-inset-y-1.5 after:content-['']"` (desenho de 32; área de toque de 44 de altura por 36 de largura, para não invadir o ícone vizinho). 2) responsive.css, no bloco abaixo de 640px: acrescentar `:not(.btn-icon-xs)` ao seletor de `button`. 3) Usar `size="icon-xs"` e tirar `h-8 w-8` e `h-9 w-9` nos botões de ícone do Header, nos 3 botões de CartHeaderButton (169, 260 e 307), em DiscountApprovalHeaderBadge:59, NotificationDrawer:437 e StockAlertsIndicator:141. 4) Header: grupo utilitário `hidden … md:flex` → `hidden … xl:flex` e o menu "Mais opções" `md:hidden` → `xl:hidden` (ele já tem os 5 itens); caixa da busca `mx-6` → `mx-3 xl:mx-6`; nome e papel do usuário `lg:flex` → `xl:flex`. 5) Logo só com o símbolo abaixo de 640px: em `textClassName` e `subtextClassName` acrescentar `hidden sm:block` e passar `className="gap-0 sm:gap-3"` ao AppLogo. Header.tsx não pode passar de 550 linhas e CartHeaderButton.tsx não pode crescer (trava de tamanho).
* Arquivos: `src/components/layout/Header.tsx`, `src/components/ui/button.tsx`, `src/styles/responsive.css`, `src/components/cart/CartHeaderButton.tsx`, `src/components/admin/DiscountApprovalHeaderBadge.tsx`, `src/components/notifications/NotificationDrawer.tsx`, `src/components/inventory/StockAlertsIndicator.tsx`
* Aceite: Em 375, 768, 1024 e 1280 px, `getBoundingClientRect().right` de todo botão visível do `header` ≤ largura da janela (hoje 483, 1040 e 1271 nas três primeiras) e o menu do usuário abre e mostra "Sair"; em 768 e 1024 px, "Mais opções" mostra favoritos, comparar, dicas, selos e IA
* Impacto: A · Esforço: M · Risco: M
* Depende de: E031
* Status: [ ]

#### E042 — Fazer a tabela de Orçamentos caber na tela, com o contato junto da empresa

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A tabela usa largura w-max com mínimo de 1100px e colunas que somam 1.446px, numa área de 998px a 1366: Status sai cortado e Expiração, Nº Orçamento e o menu ⋮ ficam fora; com nome de 80 letras só 2 das 9 colunas aparecem. (/orcamentos)
* Usuário percebe: Status, número e ações aparecem sem arrastar a tabela; o nome do contato passa a ficar embaixo da empresa.
* Evidência: `src/components/quotes/QuotesConfigurableList.tsx:364` · `src/components/quotes/QuotesConfigurableList.tsx:77` · `src/components/quotes/QuotesConfigurableList.tsx:369` — 9 colunas + ações; 1.446px pedidos × 998px disponíveis
* Mudança: 1) Contêiner (linha 364): tirar o `style` minWidth e usar `w-full min-w-[1100px] xl:min-w-[960px]`. 2) Cabeçalho e linhas: `gap-5` → `gap-3` e `px-5` → `px-4`. 3) Larguras em ALL_COLUMNS: Empresa `minmax(0, 1.4fr)`, Contato `minmax(140px, 0.9fr)`, Data 80px, Entrega 80px, Itens 52px, Valor 112px, Status 136px, Expiração 72px, Nº 104px; ações continua 56px (soma sem Contato: 692 + 96 de espaços + 32 de margem = 820; em 1366 sobram cerca de 176px para Empresa). Manter a ordem de ALL_COLUMNS e o `pr-4` de Itens: `scripts/validate-quotes-list.mjs` exige. 4) `const telaLarga = useMediaQuery("(min-width: 1536px)")` (src/hooks/ui/useMediaQuery.ts) e `visibleColumns` = todas se telaLarga, senão todas menos `contact`. 5) Em renderQuoteCell, novo último parâmetro opcional `contatoNaEmpresa`: quando verdadeiro, a 2ª linha da Empresa mostra "Contato · CNPJ" (só o que existir), com `truncate` e `title` com o texto inteiro. 6) O arquivo está no limite de 618 linhas: mover `PrefetchRow` para `src/components/quotes/PrefetchRow.tsx`. 7) Testes de navegador: tirar `contact` das colunas esperadas em 04o e em quote-list-columns (rodam em 1280 px) e, em quote-list-column-alignment, pôr a lista ORDER na ordem real, sem `contact`.
* Arquivos: `src/components/quotes/QuotesConfigurableList.tsx`, `src/components/quotes/QuoteListCellRenderer.tsx`, `src/components/quotes/PrefetchRow.tsx`, `e2e/routes/quotes/quote-list-columns.spec.ts`, `e2e/routes/quotes/quote-list-column-alignment.spec.ts`, `e2e/flows/04o-quotes-columns-always-visible.spec.ts`
* Aceite: A 1366, em [data-testid=quotes-table-hscroll], scrollWidth − clientWidth = 0 (hoje cerca de 450) com dados normais e com nome de 80 letras; nenhum título de coluna cortado; última coluna = 56px; em 1536 ou mais, Contato aparece como coluna; `node scripts/validate-quotes-list.mjs` passa nas invariantes estáticas
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

#### E043 — Mostrar o número do orçamento inteiro na lista

* Onda: 1 Quebras de design
* Tipo: Ajuste
* Problema: A coluna Nº tem 120px mas a célula gasta 32px de recuo (pl-8), então 'ORC-2026-0148' aparece como 'ORC-2026-0…' até em 1920px: todas as linhas ficam com o mesmo texto. (/orcamentos)
* Usuário percebe: O número que o cliente fala ao telefone aparece inteiro na lista.
* Evidência: `src/components/quotes/QuoteListCellRenderer.tsx:38` · `src/components/quotes/QuotesConfigurableList.tsx:85` · `scripts/validate-quotes-list.mjs:90` — todas as linhas desenhadas (25 por vez) cortadas a 1366 e 1920
* Mudança: Na célula `quote_number` (linha 38): `block truncate pl-8 text-left font-mono text-[13px] tabular-nums text-muted-foreground/70` → `block truncate text-left font-mono text-xs tabular-nums text-muted-foreground`, com `title={quote.quote_number}` (13 letras ≈ 94px; cabem nos 104px definidos em E042). Manter `className` como texto fixo entre aspas, porque a trava lê o arquivo. Em `scripts/validate-quotes-list.mjs`, a regra "'quote_number' renderer text-left + pl-8" passa a exigir `text-left` e a ausência de `pl-8`; no exemplo de tests/scripts/validate-quotes-list.test.mjs, `text-left pl-8` → `text-left`.
* Arquivos: `src/components/quotes/QuoteListCellRenderer.tsx`, `scripts/validate-quotes-list.mjs`, `tests/scripts/validate-quotes-list.test.mjs`
* Aceite: A 1366 e 1920, nenhuma célula de Nº com scrollWidth > clientWidth (hoje todas) · `grep -c 'pl-8' src/components/quotes/QuoteListCellRenderer.tsx` → 0 (hoje 1) · a regra de `quote_number` passa em `node scripts/validate-quotes-list.mjs`
* Impacto: A · Esforço: P · Risco: B
* Depende de: E042
* Status: [ ]

#### E044 — Subir as barras de ação fixas acima do menu inferior no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Cinco barras presas ao rodapé usam o mesmo lugar do menu inferior e ficam atrás dele no celular: some o botão "Gerar Orçamento" do carrinho, os botões do orçamento e do cadastro de produto e o total do kit e do simulador. (/carrinhos/:cartId, /orcamentos/:id, /montar-kit, /simulador, /admin/cadastros/produto/:id)
* Usuário percebe: No celular, o total e os botões de gerar orçamento, enviar e avançar ficam inteiros acima do menu.
* Evidência: `src/components/kit-builder/KitMobileSummaryBar.tsx:65` · `src/components/simulator/wizard/MobilePersonalizationSummary.tsx:36` · `src/components/admin/products/ProductFormFullscreen.tsx:597` · `src/components/cart/cart-utils/CartMobileSheet.tsx:28` · `src/components/quotes/QuoteMobileActionBar.tsx:22` · `src/components/mobile/SmartMobileNav.tsx:161` · `src/pages/kit-builder/KitBuilderPage.tsx:361` · `src/pages/tools/SimuladorWizard.tsx:153` — 5 barras em 5 arquivos; em 375 só 7 a 12 px dos botões do carrinho e do cadastro aparecem acima do menu · NÃO VERIFICADO VISUALMENTE
* Mudança: Nas cinco barras, `bottom-0` → `bottom-[calc(4.5rem+env(safe-area-inset-bottom))]` (4,5rem porque o botão central do menu sobe acima da barra; quando o menu se esconde na rolagem, a barra fica no mesmo lugar). Na barra do orçamento, `aria-label="Compartilhar link"` no botão só com ícone. Espaço no fim da página, para o último item não ficar atrás da barra: SellerCartsPage.tsx:602, "py-3 pb-24" → "pb-48 pt-3" e "sm:py-4" → "sm:pt-4"; QuoteViewPage.tsx:142, "py-2.5 pb-24" → "pb-40 pt-2.5" e "sm:py-3" → "sm:pt-3"; SimuladorWizard.tsx:153, "py-3 pb-24" → "pb-40 pt-3", "sm:py-4" → "sm:pt-4" e "md:pb-6" → "lg:pb-6"; KitBuilderPage.tsx:361, "py-3" → "pb-40 pt-3" e "sm:py-4" → "sm:pt-4 lg:pb-4"; ProductFormFullscreen.tsx:492, "pb-20" → "pb-40". Só trocar classes na mesma linha: vários destes arquivos estão no limite de tamanho congelado
* Arquivos: `src/components/kit-builder/KitMobileSummaryBar.tsx`, `src/components/simulator/wizard/MobilePersonalizationSummary.tsx`, `src/components/admin/products/ProductFormFullscreen.tsx`, `src/components/cart/cart-utils/CartMobileSheet.tsx`, `src/components/quotes/QuoteMobileActionBar.tsx`, `src/pages/products/SellerCartsPage.tsx`, `src/pages/quotes/QuoteViewPage.tsx`, `src/pages/tools/SimuladorWizard.tsx`, `src/pages/kit-builder/KitBuilderPage.tsx`
* Aceite: `cat src/components/kit-builder/KitMobileSummaryBar.tsx src/components/simulator/wizard/MobilePersonalizationSummary.tsx src/components/admin/products/ProductFormFullscreen.tsx src/components/cart/cart-utils/CartMobileSheet.tsx src/components/quotes/QuoteMobileActionBar.tsx | grep -c "fixed bottom-0"` = 0 (hoje 5); a 375×812, com o menu inferior visível, as cinco barras têm bottom ≤ 740 e seus botões aparecem inteiros; no fim da rolagem das cinco telas, o último campo ou item fica acima da barra
* Impacto: A · Esforço: M · Risco: M
* Depende de: E028
* Status: [ ]

#### E045 — Trocar as cores claras fixas de Observabilidade e Infra do Banco pelas cores do tema

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Nas duas telas de acompanhamento técnico, título dos cartões, selo ATIVO, cabeçalho das tabelas e botão Atualizar quase somem (contraste entre 1:1 e 1,17:1), porque usam branco e cinzas fixos dentro do tema escuro. (/admin/observabilidade e /admin/infra-ops)
* Usuário percebe: Os dois painéis ficam legíveis, sem texto claro sobre fundo branco.
* Evidência: `src/pages/admin/ObservabilityDashboard.tsx:93` · `src/pages/admin/ObservabilityDashboard.tsx:64` · `src/pages/admin/ObservabilityDashboard.tsx:96` · `src/pages/admin/ObservabilityDashboard.tsx:131` · `src/pages/admin/AdminInfraOpsPage.tsx:171` · `src/components/admin/CapacityForecastCard.tsx:23` — 107 linhas com cor fixa em 5 arquivos: 42 em ObservabilityDashboard, 22 em AdminInfraOpsPage, 16 em SpotHealthCard, 14 em ConnectionHealthCard e 13 em CapacityForecastCard
* Mudança: Um só mapa de troca, igual nos 5 arquivos: `bg-white` → `bg-card`; `bg-gray-50`, `bg-gray-100` e `hover:bg-gray-50` → `bg-muted` (`hover:bg-muted`); `text-gray-400` a `text-gray-700` → `text-muted-foreground`; selo verde (green ou emerald 100 com texto 800) → `bg-success/15 text-success`; caixa `border-green-200 bg-green-50` → `border-success/40 bg-success/10`; âmbar (50 ou 100 com texto 800 ou 900) → `bg-warning/15 text-warning` e `border-amber-200` → `border-warning/40`; vermelho (50 ou 100 com texto 600 a 800) → `bg-destructive/10 text-destructive` e `border-red-200` → `border-destructive/40`; selos de origem azul e roxo (ObservabilityDashboard:158-159) → `bg-muted text-foreground`; aviso azul (CapacityForecastCard:23) → `bg-info/15 text-info`; fundos cheios red-500, green-500 e amber-500 com `text-white` → `bg-destructive text-destructive-foreground`, `bg-success text-success-foreground` e `bg-warning text-warning-foreground`. Os selos continuam `<span>` (não trocar por Badge). Botões "Atualizar" → `<Button variant="outline" size="sm">`; "Rodar agora" → `<Button size="sm">`; o `<select>` de AdminInfraOpsPage:171 continua nativo, com `h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground`. Não mudar textos nem `data-testid`.
* Arquivos: `src/pages/admin/ObservabilityDashboard.tsx`, `src/pages/admin/AdminInfraOpsPage.tsx`, `src/components/admin/CapacityForecastCard.tsx`, `src/components/admin/ops/SpotHealthCard.tsx`, `src/components/admin/ops/ConnectionHealthCard.tsx`
* Aceite: `grep -hE 'bg-white|text-white|(bg|text|border)-(gray|red|green|purple|amber|blue|emerald)-' src/pages/admin/ObservabilityDashboard.tsx src/pages/admin/AdminInfraOpsPage.tsx src/components/admin/CapacityForecastCard.tsx src/components/admin/ops/SpotHealthCard.tsx src/components/admin/ops/ConnectionHealthCard.tsx | wc -l` → 0 (hoje 107) · em 1366 px, todo texto das duas telas tem contraste ≥ 4,5:1 com o fundo · os testes de AdminInfraOpsPage, CapacityForecastCard e ops-cards passam
* Impacto: A · Esforço: M · Risco: B
* Depende de: E010
* Status: [ ]

#### E046 — Tirar o botão flutuante "+" de cima de valores e ações no computador

* Onda: 1 Quebras de design
* Tipo: Ajuste
* Problema: O botão "+" flutuante fica parado sobre a coluna da direita: cobre status na lista, valor no funil, excluir nos follow-ups, Subtotal no pedido e no carrinho, e "Salvar Rascunho" no editar. (/orcamentos/*, /pedidos/:id, /crm/*, /carrinhos/*)
* Usuário percebe: Com um orçamento, pedido ou carrinho aberto, o botão "+" não tapa mais totais nem botões; nas listas, dá para rolar até o fim e ver tudo.
* Evidência: `src/components/quotes/QuickQuoteFAB.tsx:123` · `src/components/quotes/QuickQuoteFAB.tsx:71` · `src/components/mobile/SmartMobileNav.tsx:30` · `src/components/quotes/QuickQuoteFAB.tsx:194` — 12 das 13 telas do grupo (a exceção é /orcamentos/novo)
* Mudança: Criar `src/components/quotes/quickQuoteFabRoutes.ts` com `mostraBotaoRapido(pathname)`: devolve falso nas rotas de `HIDDEN_FAB_PATHS` (mover a lista para cá), em `/admin` e `/magazine` e tudo abaixo deles, e quando `matchPath` (react-router-dom) casar `/orcamentos/:id`, `/orcamentos/:id/editar`, `/pedidos/:id` ou `/carrinhos/:cartId`; antes disso, devolve verdadeiro para `/orcamentos/dashboard`, `/orcamentos/lista`, `/orcamentos/kanban`, `/orcamentos/follow-ups` e `/orcamentos/templates`. Em QuickQuoteFAB, usar a função para esconder só o bloco do botão (o `motion.div`); o `ExpertChatDialog` fica sempre montado, porque a busca e a voz também o abrem. Posição: `lg:bottom-[140px]` → `lg:bottom-24`, que deixa 28px até o "voltar ao topo". Em MainLayout, o `main` recebe `lg:pb-40` só quando `mostraBotaoRapido(location.pathname)` for verdadeiro (usar `cn` e manter `overflow-x-clip`, exigido por trava).
* Arquivos: `src/components/quotes/QuickQuoteFAB.tsx`, `src/components/quotes/quickQuoteFabRoutes.ts`, `src/components/layout/MainLayout.tsx`
* Aceite: Em 1366×768, `document.querySelectorAll("[data-testid=quick-quote-fab]").length` = 0 em /admin/usuarios, /orcamentos/:id, /orcamentos/:id/editar, /pedidos/:id e /carrinhos/:cartId (hoje 1) e = 1 em /orcamentos, /orcamentos/kanban e /orcamentos/templates; em /orcamentos, no fim da rolagem, o botão não cobre nenhum valor nem o "voltar ao topo" (mais de 20px entre os dois); o assistente Flow continua abrindo pela busca, inclusive em /orcamentos/:id
* Impacto: A · Esforço: M · Risco: M
* Depende de: E028
* Status: [ ]

#### E047 — Dar leitura à tabela de itens do orçamento no celular

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A tabela é table-fixed com ~512px de colunas mínimas dentro de overflow-hidden/overflow-x-hidden: a 375px os títulos PRODUTO, PERSONALIZAÇÃO, QTD e UNITÁRIO ficam um sobre o outro e não há como rolar para o lado para separar as colunas. (/orcamentos/:id)
* Usuário percebe: No celular, dá para ler item, quantidade e valor.
* Evidência: `src/components/quotes/QuoteItemsTable.tsx:457` · `src/components/quotes/QuoteItemsTable.tsx:499` · `src/components/quotes/QuoteItemsTable.tsx:444` · `src/components/quotes/QuoteItemsTable.tsx:430` — 5 colunas de dados + ações em ~300px
* Mudança: Criar `src/components/quotes/QuoteItemsMobileList.tsx` (o arquivo da tabela está no limite de 576 linhas e não pode crescer) e mostrá-lo só abaixo de 768 px, com `md:hidden print:hidden`; o bloco atual da tabela recebe `hidden md:block print:block` e não muda em mais nada. Cada item vira um bloco: miniatura e nome (até 2 linhas) com selo de produto removido; abaixo, as gravações; na última linha, "Qtd × unitário" à esquerda e o total em 600 à direita; botão "Detalhes" abrindo o mesmo `QuoteItemDetailSheet`. Repetir os títulos de kit ("Kit: nome · n itens") e "Itens Avulsos" na mesma ordem da tabela. Usar `data-testid` próprios (`quote-item-mobile-row`), sem repetir os da tabela. No teste quote-items-personalization-column, 320 e 375 px passam a conferir as gravações na lista e 768 px continua conferindo a tabela; no teste quote-items-table-header-radius, tirar a linha `mobile`, de 390 px, porque nessa largura a tabela deixa de aparecer
* Arquivos: `src/components/quotes/QuoteItemsTable.tsx`, `e2e/quotes/quote-items-personalization-column.spec.ts`, `e2e/quotes/quote-items-table-header-radius.spec.ts`
* Aceite: A 375 px, em /orcamentos/:id, a tabela não aparece, há um bloco `quote-item-mobile-row` por item e o total de cada um aparece inteiro sem rolar para o lado; a 768 px e na impressão a tabela aparece igual a hoje; `src/components/quotes/QuoteItemsTable.tsx` continua com 576 linhas ou menos; o teste QuoteItemsTableLayout passa
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

#### E048 — Fazer a tabela de Carrinhos caber em 1366

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: As larguras fixas somam 1.120px (90+320+180+90+130+140+170) numa área de 998px: 'Atualizado' sai cortado e o menu ⋮, que fica dentro dessa célula, vai para fora da tela. (/carrinhos)
* Usuário percebe: Editar, Duplicar e Excluir ficam visíveis em cada carrinho.
* Evidência: `src/pages/products/CartsListPage.tsx:707` · `src/pages/products/CartsListPage.tsx:708` · `src/pages/products/CartsListPage.tsx:712` · `src/pages/products/CartsListPage.tsx:1017` — 1.120px pedidos × 998px disponíveis; 1 coluna e o menu ⋮ fora
* Mudança: Larguras: Status 156, Empresa `min-w-[180px]` (fica com a sobra), Ramo 120 com reticências e `title`, Itens 72, Valor 112, Prazo 120, Atualizado 140 e menu ⋮ em coluna própria de 48 px, com título só para leitor de tela ("Ações"). Soma: 948 px; com a coluna de seleção de 44 px, 992 px. A coluna do menu fica presa à direita com `sticky right-0 bg-card`, para o texto não aparecer por baixo em tela menor. O arquivo está no limite de 1.060 linhas: não pode crescer, então cada linha nova precisa sair de outro ponto do próprio trecho
* Arquivos: `src/pages/products/CartsListPage.tsx`
* Aceite: A 1366 px, em /carrinhos, todos os `[data-testid^=cart-row-more-]` ficam entre 0 e 1366 px sem rolar, com e sem o modo de seleção ligado (hoje ficam fora); `wc -l src/pages/products/CartsListPage.tsx` ≤ 1060
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E049 — Afastar "Ações rápidas" e as métricas da borda do cartão

* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Títulos e botões começam a 1px da borda (x=313 num cartão que começa em 312) porque o cartão zera o respiro e o painel não tem o seu. (/dashboard)
* Usuário percebe: Os blocos do painel ficam com a mesma margem, sem parecer cortados.
* Evidência: `src/pages/CustomizableDashboard.tsx:343` · `src/components/dashboard/QuickActionsPanel.tsx:112` — 0px de respiro (padrão 16)
* Mudança: QuickActionsPanel.tsx:112 "space-y-4" → "space-y-6 p-4"
* Arquivos: `src/components/dashboard/QuickActionsPanel.tsx`
* Aceite: A distância entre a borda do cartão e o título "Ações rápidas" é 16px em 375, 1366 e 1920
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E050 — Criar os 8 papéis de texto no Tailwind

* Onda: 2 Fundação
* Tipo: Padronização
* Problema: Não há papel nomeado: 47 tamanhos distintos em 10.116 usos (12 classes + 35 valores soltos).
* Usuário percebe: Sozinha, esta etapa não muda nenhuma tela: ela cria os tamanhos que as próximas etapas usam.
* Evidência: `tailwind.config.ts:20` · `src/lib/utils.ts:5` · `src/index.css:1363` — 47 tamanhos em 10.116 usos; 71,6% já dentro da escala
* Mudança: acrescentar `fontSize: { caption, body, "body-lg", "card-title", section, page, metric, display }` com altura, peso e tracking da tabela A1 (`card-title` no lugar de `card`, que já é cor); registrar os 8 nomes com `extendTailwindMerge` em src/lib/utils.ts; apagar `.text-display`, `-xl` e `-2xl` de index.css (sem uso)
* Arquivos: `tailwind.config.ts`, `src/lib/utils.ts`, `src/index.css`
* Aceite: `grep -c extendTailwindMerge src/lib/utils.ts` ≥ 1 (hoje 0); `grep -cE "^  \.text-display" src/index.css` = 0 (hoje 3); `<div class="text-page">` mede 24/32 px e peso 700 no navegador; `cn('text-card-title','text-muted-foreground')` mantém as duas classes
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E051 — Reduzir os raios a sm, md, lg e full

* Onda: 2 Fundação
* Tipo: Padronização
* Problema: Existem 35 variantes de raio e três fontes: tokens 8/12/16/20/24px, classes .radius-* 6/8/12/16/24px e --radius 14px do tema; 677 usos passam de 16px (xl, 2xl, 3xl)
* Usuário percebe: Os cantos ficam iguais em cartões, botões e janelas.
* Evidência: `src/index.css:254` · `src/index.css:255` · `src/styles/design-polish.css:13` · `tailwind.config.ts:177` — 3.091 de 3.824 usos na escala (80,8%)
* Mudança: Em `src/index.css`, `--radius-xl` e `--radius-2xl` → `1rem` (16 px, igual ao lg); em `tailwind.config.ts`, `"3xl": "calc(var(--radius-2xl) + 8px)"` → `"3xl": "var(--radius-lg)"`; apagar as seis classes `.radius-*` de `design-polish.css`, que ninguém usa. O `--radius` de 14 px do tema fica como está (o teste theme-radius-smoke confere esse valor)
* Arquivos: `src/index.css`, `tailwind.config.ts`, `src/styles/design-polish.css`
* Aceite: `grep -rnE -e '--radius-(xl|2xl): *1\.(25|5)rem|^\.radius-' src/index.css src/styles/design-polish.css | wc -l` → deve dar 0 (hoje 8); `grep -c 'calc(var(--radius-2xl)' tailwind.config.ts` → deve dar 0 (hoje 1)
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E052 — Criar os tokens de azul legível, contorno de campo e vermelho sólido

* Onda: 2 Fundação
* Tipo: Padronização
* Problema: O azul primário como texto dá 3,4:1 no card, o contorno de campo 1,2–1,4:1 e o branco sobre vermelho 3,5:1.
* Usuário percebe: Sozinha, esta etapa não muda nenhuma tela: ela cria as cores que deixam links, campos e o botão de excluir fáceis de enxergar.
* Evidência: `src/lib/theme-presets.ts:102` · `src/lib/theme-presets.ts:224` · `src/lib/theme-presets.ts:332` · `tailwind.config.ts:34` · `tailwind.config.ts:49` — 1.270 usos de `text-primary`; 645 campos
* Mudança: Em `theme-presets.ts`, acrescentar as três chaves em `ThemeModeColors`, em `CSS_VARS_TO_APPLY` e em `buildPreset`. Escuro: `primary-text` = `${h} ${s}% ${h >= 240 && h <= 260 ? Math.max(l, 70) : Math.max(l, 67)}%`; `input-border` = `240 4% 43%`; `destructive-solid` = `0 72% 53%`. Claro: `primary-text` = `${h} ${s}% ${Math.min(l, 24)}%`; `input-border` = `${h} 14% 50%`; `destructive-solid` = `0 72% 53%`. Em `applyGxDarkSurfaces`, `input-border` = `265 18% 50%`. O tema Diversity troca a cor primária depois do `buildPreset`: recalcular o `primary-text` dele com a mesma fórmula. Em `src/index.css`, pôr as três variáveis em `:root` e em `.dark` com os valores do corporate escuro (`221 83% 67%`, `240 4% 43%`, `0 72% 53%`). No Tailwind, criar as cores `primary-text`, `input-border` e `destructive-solid`
* Arquivos: `src/lib/theme-presets.ts`, `src/index.css`, `tailwind.config.ts`, `tests/lib/theme-presets.test.ts`
* Aceite: `grep -cE "'(primary-text|input-border|destructive-solid)'," src/lib/theme-presets.ts` = 3 (hoje 0); um teste novo em tests/lib/theme-presets.test.ts passa por todos os temas, no modo escuro, e confere `primary-text` ≥ 4,5:1 e `input-border` ≥ 3:1 sobre `card` e `background`, e branco sobre `destructive-solid` ≥ 4,5:1
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E053 — Aplicar o azul legível, o contorno novo e o vermelho sólido onde já existem

* Onda: 2 Fundação
* Tipo: Padronização
* Problema: O azul usado como texto aparece 1.270 vezes com contraste de 3,4:1; os campos usam uma borda de 1,2–1,4:1; e o branco sobre o vermelho de excluir dá 3,5:1.
* Usuário percebe: Links, ícones, campos e botões de excluir ficam nítidos em todas as telas de uma vez.
* Evidência: `tailwind.config.ts:41` · `src/components/ui/input.tsx:35` · `src/components/ui/textarea.tsx:29` · `src/components/ui/select.tsx:21` · `src/components/ui/button.tsx:15` — 1.270 usos de `text-primary`; 3 componentes de campo; 39 linhas com fundo vermelho sólido e letra branca, fora o Badge
* Mudança: No Tailwind, dentro de `extend`, `textColor: { primary: { DEFAULT: 'hsl(var(--primary-text))' } }` — em forma de objeto; se for texto simples, `text-primary-foreground` e `text-primary-hover` deixam de existir e o botão azul fica sem letra. Fundo e borda continuam em `--primary`. Nos três campos, `border border-border` → `border border-input-border`. Em toda linha com `bg-destructive` sólido e letra branca (`text-white` ou `text-destructive-foreground`), `bg-destructive` → `bg-destructive-solid` (letra em `text-destructive-foreground`) e `hover:bg-destructive/90` → `hover:bg-destructive-solid/90`; o Badge fica fora, porque E133 cuida dele. Texto azul sobre fundo branco fixo passa a `text-primary-hover` em `StepComparison.tsx:287` e `MagazineEditorPage.tsx:660`. Caixa e bolinha de marcar vazias: `border-2 border-primary` → `border border-input-border` (marcadas continuam azuis). Botão `outline`: `border-2 border-primary/30` → `border border-input-border`
* Arquivos: `tailwind.config.ts`, `src/components/ui/input.tsx`, `src/components/ui/textarea.tsx`, `src/components/ui/select.tsx`, `src/components/ui/button.tsx`, `src/components/**/*.tsx`, `src/pages/**/*.tsx`, `src/components/ui/checkbox.tsx`, `src/components/ui/radio-group.tsx`
* Aceite: no navegador, `.text-primary` dá ≥ 4,5:1 sobre `card`, a borda de campo, caixa de marcar e botão de contorno ≥ 3:1 e o botão de excluir ≥ 4,5:1; a letra do botão azul continua branca; `bg-primary` não muda; `grep -rnP '(?<![\w:/-])bg-destructive(?![\w/-])' src --include=*.tsx --include=*.ts --exclude-dir=__tests__ --exclude='*.test.*' | grep -P '(?<![\w:-])text-(white|destructive-foreground)' | grep -v ui/badge.tsx | wc -l` = 0 (hoje 39)
* Impacto: A · Esforço: M · Risco: M
* Depende de: E052
* Status: [ ]

#### E054 — Declarar duração e curva de animação em um lugar só

* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `--duration-*` e `--ease-out` têm valores diferentes em dois arquivos; a classe `duration-300` na prática vale 250 ms e `duration-200` vale 150 ms.
* Usuário percebe: As animações têm o mesmo ritmo no sistema inteiro.
* Evidência: `src/index.css:265` · `src/index.css:268` · `src/styles/motion-tokens.css:8` · `src/styles/motion-tokens.css:19` · `tailwind.config.ts:219` — 5 variáveis duplicadas; 535 usos de duração, 456 deles duration-200/300/500 com nome diferente do tempo real
* Mudança: Ficar só `motion-tokens.css`: `--duration-fast` 150ms, `--duration-normal` 200ms, `--duration-slow` 250ms, `--ease-out` e `--ease-in-out` = `cubic-bezier(0.4, 0, 0.2, 1)`. Apagar as cinco linhas `--duration-*`/`--ease-*` de `src/index.css` (a `--transition-standard` fica e usa as variáveis) e o `--ease-spring` repetido de `missing-root-tokens.css`. No Tailwind, apagar as chaves `200`, `300` e `500` de `transitionDuration` (o nome volta a valer o tempo) e manter `150` e `250`. Nas telas: `duration-300` → `duration-200`; `duration-500`, `duration-700` e `duration-1000` → `duration-250`; em `ui/sheet.tsx`, 300 e 500 → `duration-250`. Fora: `src/pages/magazine/**` (tempos próprios) e o cursor piscando de `ui/input-otp.tsx`. Atualizar o teste ConfigurationPanelV6.collapse (procura `duration-300`) e as cópias de tela dos testes
* Arquivos: `src/index.css`, `src/styles/motion-tokens.css`, `src/styles/missing-root-tokens.css`, `tailwind.config.ts`, `src/components/**/*.tsx`, `src/pages/**/*.tsx`, `src/components/products/customization/__tests__/ConfigurationPanelV6.collapse.test.tsx`
* Aceite: `grep -cE "^\s+--(duration|ease)-" src/index.css` = 0 (hoje 5); `grep -rohE "duration-(300|500|700|1000)" src --include=*.tsx --include=*.ts --exclude-dir=__tests__ --exclude='*.test.*' --exclude-dir=magazine --exclude=input-otp.tsx | wc -l` = 0 (hoje 274); `duration-200` = 0,2 s no navegador
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E055 — Parar de forçar altura de linha 1,625 em todo span, p e div

* Onda: 3 Fontes e proporções globais
* Tipo: Correção
* Problema: A regra global p,span,div {leading-relaxed} vence a herança: span dentro de botão text-xs leading-none mede 19,5px de linha em vez de 12px, e dentro de título leading-tight mede 29,25px em vez de 22,5px
* Usuário percebe: Etiquetas, botões e linhas de tabela ficam mais baixos, e cabe mais na tela.
* Evidência: `src/index.css:668` · `src/index.css:670` — +7,5px por linha em text-xs e +6,75px em título de 18px · NÃO VERIFICADO VISUALMENTE
* Mudança: Apagar o bloco `p, span, div { @apply leading-relaxed; }`, para a altura voltar a ser herdada. Nas duas regras de `body`, `line-height: 1.6` → `1.43` (não mexer no tamanho da letra). Termos e Privacidade já pedem `leading-relaxed` no próprio parágrafo e não mudam. Para as folhas de impressão ficarem iguais a hoje, acrescentar `:where(.mag-page, .proposal-page, .folha-impressa) :where(p, span, div) { line-height: 1.625; }` e pôr a classe `folha-impressa` no elemento raiz de `MockupApprovalTemplate.tsx`, atualizando a cópia de tela do teste dele
* Arquivos: `src/index.css`, `src/components/mockup/approval/MockupApprovalTemplate.tsx`
* Aceite: `grep -c '@apply leading-relaxed;' src/index.css` → deve dar 0 (hoje 1); no navegador, um `span` dentro de botão `text-xs leading-none` mede 12 px de linha; o PDF de um orçamento com 8 itens sai com o mesmo número de páginas de antes
* Impacto: A · Esforço: P · Risco: M
* Depende de: E050
* Status: [ ]

#### E056 — Usar só os quatro pesos de fonte carregados

* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: O CSS global pede pesos 450, 550, 650, 800 e 850, que não existem na fonte de interface: 450 vira 500 e o texto comum sai mais grosso.
* Usuário percebe: Texto comum fica mais leve e o destaque volta a destacar.
* Evidência: `src/index.css:530` · `src/index.css:546` · `src/index.css:554` · `src/index.css:557` · `src/index.css:560` · `src/index.css:541` · `src/components/compare/SupplierComparisonModal.tsx:619` — 5 pesos inexistentes em 15 linhas do CSS global; no navegador, nenhum texto usa 400; 50 usos de `font-black` e `font-extrabold` nas telas, fora os 11 dos modelos de revista
* Mudança: Em `src/index.css`: apagar o `font-weight` das regras `.dark p, .dark span, .dark label, .dark td, .dark th, .dark li` e `.dark .text-muted-foreground` (passa a herdar do `body`); nas outras linhas, 450 → 400, 550 → 500, 650 → 600, 800 e 850 → 700; no `h1`, `@apply … font-extrabold` → `font-bold`. Nas telas, `font-black` e `font-extrabold` → `font-bold`. Os modelos de revista (`src/pages/magazine/**`) ficam como estão, porque usam fontes próprias
* Arquivos: `src/index.css`, `src/components/**/*.tsx`, `src/pages/**/*.tsx`
* Aceite: `grep -cE "font-weight: (450|550|650|800|850)" src/index.css` = 0 (hoje 15); `grep -rnE 'font-(black|extrabold)' src/components src/pages --include=*.tsx --include=*.ts | grep -v 'pages/magazine/' | wc -l` = 0 (hoje 50); no navegador, um parágrafo comum mede peso 400
* Impacto: A · Esforço: P · Risco: M
* Depende de: E010
* Status: [ ]

#### E057 — Tirar o crescimento automático dos títulos h1–h4

* Onda: 3 Fontes e proporções globais
* Tipo: Ajuste
* Problema: O CSS global dá até 60, 48, 36 e 30 px a `h1`–`h4` conforme a tela cresce; título sem classe de tamanho fica gigante.
* Usuário percebe: Títulos param de crescer em monitor grande.
* Evidência: `src/index.css:607` · `src/index.css:622` · `src/index.css:637` · `src/index.css:652` · `src/components/bi/ClientAffinityProducts.tsx:42` · `src/components/bi/IndustryTrendingProducts.tsx:117` · `src/components/bi/ClientLookalikes.tsx:121` — 71 títulos sem classe de tamanho escrita (3 h1, 14 h2, 31 h3, 22 h4, 1 h5); cerca de 50 herdam mesmo o tamanho gigante, porque os outros recebem o tamanho por constante (revista, folha de detalhe do item), por estilo próprio ou são só para leitor de tela
* Mudança: Primeiro, nos cerca de 50 títulos sem tamanho: `h2` → `text-section`; `h3`, `h4` e `h5` → `text-card-title`. Não mexer nos que usam as constantes `PG_*` e `qvType`, nos que têm `fontSize` no `style`, nos `sr-only` e no `product-card-name`. Depois, em `src/index.css`, apagar as regras de tamanho, peso extra e entrelinha de `h1`, `h2`, `h3` e `h4`, com todos os `@screen`, e o `line-height: 1.1` da regra comum `h1…h6`: o Tailwind já faz o título herdar tamanho
* Arquivos: `src/index.css`, `src/components/**/*.tsx`, `src/pages/**/*.tsx`
* Aceite: `<h2>` sem classe mede 14–16 px no navegador; `perl -0777 -ne '$n++ while /\bh[1-4]\s*\{[^}]*text-(?:xl|[2-6]xl)/g; END{print $n+0}' src/index.css` → 0 (hoje 12); em /ferramentas/bi, com um cliente escolhido, o título "Clientes parecidos também compram" mede 18 px
* Impacto: A · Esforço: M · Risco: M
* Depende de: E050
* Status: [ ]

#### E058 — Levar para 12 px os textos minúsculos no cabeçalho, no menu, em orçamentos e em carrinhos

* Onda: 3 Fontes e proporções globais
* Tipo: Ajuste
* Problema: 279 textos têm entre 5 e 11,5 px no cabeçalho, no menu, em orçamentos e em carrinhos.
* Usuário percebe: Rótulos, selos e informações de apoio ficam legíveis sem apertar os olhos.
* Evidência: `src/components/layout/Header.tsx:219` · `src/components/cart/CartHeaderButton.tsx:274` · `src/pages/products/SellerCartsPage.tsx:303` — 279 usos em 80 arquivos, sem contar testes; no sistema todo, 23,3% dos textos visíveis em 1366 px têm menos de 12 px
* Mudança: `text-[5px]`…`text-[11.5px]` → `text-caption`, também nas variantes `sm:`, `md:` e `lg:`; exceção só em selo dentro de miniatura, com `// tamanho-livre: motivo`; conferir em 375 e 1366 px se nada passou a cortar; atualizar os dois testes que procuram `text-[10px]` no código
* Arquivos: `src/components/{layout,search,common,navigation,notifications,mobile,errors}/**`, `src/components/{quotes,cart}/**`, `src/pages/quotes/**`, `src/pages/orders/**`, `src/pages/crm/**`, `src/pages/products/seller-carts/**`, `src/pages/products/SellerCartsPage.tsx`, `src/pages/products/CartsListPage.tsx`, `src/components/quotes/__tests__/QuoteBuilderSummaryColumn.collapsedHeader.test.ts`, `src/components/cart/__tests__/CartHeaderButton.priceAlignment.test.ts`
* Aceite: `grep -rohE "text-\[(5|6|7|8|9|10|10\.5|11|11\.2|11\.5)px\]" --include=*.ts --include=*.tsx --exclude-dir=__tests__ --exclude='*.test.*' src/components/{layout,search,common,navigation,notifications,mobile,errors,quotes,cart} src/pages/{quotes,orders,crm} src/pages/products/{seller-carts,SellerCartsPage.tsx,CartsListPage.tsx} | wc -l` → 0, sem contar linhas com `tamanho-livre` (hoje 279); os testes das pastas tocadas passam
* Impacto: A · Esforço: M · Risco: M
* Depende de: E050
* Status: [ ]

#### E059 — Levar para 12 px os textos minúsculos no catálogo, no produto e no estoque

* Onda: 3 Fontes e proporções globais
* Tipo: Ajuste
* Problema: 618 textos têm entre 5 e 11,5 px no catálogo, no produto e no estoque.
* Usuário percebe: Rótulos, selos e informações de apoio ficam legíveis sem apertar os olhos.
* Evidência: `src/pages/tools/VisualSearchPage.tsx:505` · `src/components/products/kit-composition/KitComponentCard.tsx:91` — 618 usos em 159 arquivos, sem contar testes nem as telas de carrinho (tratadas em E058); no sistema todo, 23,3% dos textos visíveis em 1366 px têm menos de 12 px
* Mudança: `text-[5px]`…`text-[11.5px]` → `text-caption`, também nas variantes `sm:`, `md:` e `lg:`; exceção só em selo dentro de miniatura, com `// tamanho-livre: motivo`; conferir em 375 e 1366 px se nada passou a cortar; as telas de carrinho dentro de `src/pages/products` são de E058 e ficam fora; atualizar os quatro testes que procuram o tamanho antigo
* Arquivos: `src/components/{products,catalog,filters,collections,favorites,inventory,novelties,replenishments,compare,home,categories}/**`, `src/pages/products/**`, `src/pages/collections/**`, `src/pages/tools/VisualSearchPage.tsx`, `src/components/products/__tests__/ProductStatusBadge.test.tsx`, `src/components/products/__tests__/BadgeVisualRegression.test.tsx`, `src/components/products/ProductCardLayout.test.tsx`, `tests/components/inventory/ReliabilityBadge.test.tsx`
* Aceite: `grep -rohE "text-\[(5|6|7|8|9|10|10\.5|11|11\.2|11\.5)px\]" --include=*.ts --include=*.tsx --exclude-dir=__tests__ --exclude='*.test.*' --exclude-dir=seller-carts --exclude=SellerCartsPage.tsx --exclude=CartsListPage.tsx src/components/{products,catalog,filters,collections,favorites,inventory,novelties,replenishments,compare,home,categories} src/pages/{products,collections} src/pages/tools/VisualSearchPage.tsx | wc -l` → 0, sem contar linhas com `tamanho-livre` (hoje 618); os testes das pastas tocadas passam
* Impacto: A · Esforço: M · Risco: M
* Depende de: E050
* Status: [ ]

#### E060 — Reduzir a faixa vazia entre o caminho da página e o conteúdo

* Onda: 3 Fontes e proporções globais
* Tipo: Ajuste
* Problema: O layout aplica 24 px e a página aplica mais 16 a 24 px por cima: sobra uma faixa morta de cerca de 46 px acima do título em 1366 px.
* Usuário percebe: O conteúdo sobe e cabem mais registros na tela.
* Evidência: `src/components/layout/MainLayout.tsx:180` — mediana de 46 px (caminho da página termina em y=93, conteúdo começa em y=139); 110 blocos de página com `max-w-[1920px]` e espaço próprio
* Mudança: No `main` do layout, `p-2 pb-6 sm:p-4 lg:p-6` → `p-4 pb-6 lg:p-6`, mantendo depois dela o `lg:pb-40` condicional que E046 pôs. No bloco raiz de cada página que abre dentro do layout, apagar as classes de espaço dos lados e de cima (`px-*`, `py-*`, `pt-*` e `p-*`, com as variantes `sm:`, `lg:` e `xl:`) e manter largura máxima, `space-y-*` e o espaço de baixo (`pb-*`, `md:pb-*`), que afasta o conteúdo do menu do celular; quem tinha só `py-*` ou `p-*` fica sem espaço de baixo próprio. Tratar também os estados de carregando e erro da mesma página, para nada pular ao carregar. Em `MockupGenerator.tsx`, tirar junto as margens negativas `-mt-3 sm:-mt-4 lg:-mt-6`. Fora: páginas sem o layout (`auth`, `public`, `dev`, `__visual`, `PublicQuoteApprovalPage`, revista pública) e avisos centralizados como 404 e sem acesso
* Arquivos: `src/components/layout/MainLayout.tsx`, `src/pages/**/*.tsx`
* Aceite: `grep -rnE 'max-w-\[1920px\][^"]* (px|py|pt|p)-[0-9]' src/pages --include=*.tsx | grep -vE '/(public|auth|dev|__visual)/|__tests__' | wc -l` = 0 (hoje 110); em 1366×768, em /orcamentos, /clientes, /carrinhos, /estoque, /mockup-generator e /admin/embalagens, o primeiro elemento do conteúdo começa a 24 px do fim do caminho da página; em 375 px o último botão não fica atrás do menu inferior
* Impacto: A · Esforço: M · Risco: M
* Depende de: E044, E046
* Status: [ ]

#### E061 — Tirar a transparência do texto de apoio

* Onda: 3 Fontes e proporções globais
* Tipo: Ajuste
* Problema: Texto de apoio com `/20` a `/70` de opacidade cai para 2,6 a 4,3:1 e some no fundo escuro.
* Usuário percebe: Dicas, exemplos e textos secundários ficam legíveis.
* Evidência: `src/components/layout/sidebar/SidebarNavGroup.tsx:205` · `src/components/search/GlobalSearchPalette.tsx:159` · `src/components/products/inline-price/QuantityCalculator.tsx:52` — 309 usos em 153 arquivos, sem contar testes
* Mudança: `text-muted-foreground/20` a `/70` → `text-muted-foreground`, inclusive em `placeholder:` e em ícone, sem exceção; `/80` e `/90` ficam. Atualizar os dois testes que procuram a classe antiga no código e a cópia de tela do NegotiationMarkupCard
* Arquivos: `src/**/*.tsx`, `src/components/quotes/__tests__/QuoteBuilderSummaryColumn.collapsedHeader.test.ts`, `src/hooks/mockup/__tests__/mockup-audit.test.ts`, `src/components/quotes/__tests__/__snapshots__/NegotiationMarkupCard.visualA11y.test.tsx.snap`
* Aceite: `grep -rnE "text-muted-foreground/(20|25|30|35|40|45|50|55|60|70)" src --include=*.tsx --exclude-dir=__tests__ --exclude='*.test.*' | wc -l` = 0 (hoje 309)
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E062 — Levar para 12 px os textos minúsculos nas ferramentas, em clientes e no BI

* Onda: 3 Fontes e proporções globais
* Tipo: Ajuste
* Problema: 506 textos têm entre 5 e 11,5 px nas ferramentas, em clientes e no BI.
* Usuário percebe: Rótulos, selos e informações de apoio ficam legíveis sem apertar os olhos.
* Evidência: `src/components/magic-up/PromptGenerator.tsx:270` · `src/components/bi/ClientHealthHero.tsx:187` — 506 usos em 158 arquivos, sem contar testes nem a busca visual (tratada em E059); no sistema todo, 23,3% dos textos visíveis em 1366 px têm menos de 12 px
* Mudança: `text-[5px]`…`text-[11.5px]` → `text-caption`, também nas variantes `sm:`, `md:` e `lg:`; exceção só em selo dentro de miniatura, com `// tamanho-livre: motivo`; conferir em 375 e 1366 px se nada passou a cortar; `VisualSearchPage.tsx` é de E059 e fica fora
* Arquivos: `src/components/{mockup,magic-up,kit-builder,kit-library,simulator,pricing,freight-plan,engraving,ai,expert,bi,intelligence,clients,dashboard}/**`, `src/pages/{mockups,magic-up,kit-builder,tools,bi,clients,freight,trends}/**`
* Aceite: `grep -rohE "text-\[(5|6|7|8|9|10|10\.5|11|11\.2|11\.5)px\]" --include=*.ts --include=*.tsx --exclude-dir=__tests__ --exclude='*.test.*' --exclude=VisualSearchPage.tsx src/components/{mockup,magic-up,kit-builder,kit-library,simulator,pricing,freight-plan,engraving,ai,expert,bi,intelligence,clients,dashboard} src/pages/{mockups,magic-up,kit-builder,tools,bi,clients,freight,trends} | wc -l` → 0, sem contar linhas com `tamanho-livre` (hoje 506); os testes das pastas tocadas passam
* Impacto: A · Esforço: M · Risco: M
* Depende de: E050
* Status: [ ]

#### E063 — Usar um único tamanho de título de página

* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 137 títulos <h1> de tela usam 28 combinações de tamanho, peso e família (20 a 30px)
* Usuário percebe: O título tem o mesmo tamanho e lugar em todas as telas.
* Evidência: `src/pages/clients/ClientsPage.tsx:102` · `src/pages/quotes/QuotesListPage.tsx:124` · `src/pages/products/CartsListPage.tsx:424` · `src/pages/admin/AdminSegurancaPage.tsx:25` · `src/pages/tools/MagicUp.tsx:59` · `src/components/catalog/CatalogHeader.tsx:80` · `src/components/inventory/StockDashboard.tsx:441` · `src/components/layout/PageHeader.tsx:30` — 40 de 137 (29,2%) na combinação mais comum; PageHeader com 0 usos
* Mudança: No próprio arquivo, trocar todas as classes de tamanho do `<h1>` (inclusive `sm:text-…`, `md:text-…` e `lg:text-…`) por `text-page` (24/32, 700), com ícone ao lado de até 24 px; login, 404, termos e privacidade usam `text-display`; `h1` só para leitor de tela (`sr-only`) fica. Fazer o mesmo nos oito títulos de tela que estão em componentes: Catálogo, Estoque, detalhe do cliente, detalhe da coleção, comparador vazio, Kit Maker e as duas telas de acesso negado. Não trocar pelo `PageHeader` atual, que ninguém usa
* Arquivos: `src/pages/**/*.tsx`, `src/components/catalog/CatalogHeader.tsx`, `src/components/inventory/StockDashboard.tsx`, `src/components/clients/ClientDetailHeader.tsx`, `src/components/collections/CollectionDetailHeader.tsx`, `src/components/compare/CompareEmptyStateSmart.tsx`, `src/components/kit-builder/KitMakerLanding.tsx`, `src/components/access/UnauthorizedPage.tsx`, `src/components/access/DevAccessDeniedPage.tsx`
* Aceite: `perl -0777 -ne '$n++ while /<h1(?![^>]*(text-page|text-display|sr-only))/g; END{print $n+0}' $(grep -rlE '<h1' src/pages --include=*.tsx | grep -vE 'pages/(magazine|dev|__visual|public)/|__tests__|\.test\.')` → deve dar 0 (hoje 119); nos mesmos arquivos e nos oito componentes, nenhum `<h1>` tem `sm:text-`, `md:text-`, `lg:text-` ou `xl:text-` de tamanho; em /estoque e no Catálogo o título mede 24 px em 1366 e em 1920
* Impacto: A · Esforço: G · Risco: B
* Depende de: E050, E057
* Status: [ ]

#### E064 — Trocar as cores soltas por cores do sistema em orçamentos, menu e ferramentas

* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 261 cores escritas à mão (`amber-500`, `emerald-400`…) em orçamentos, menu e ferramentas: o mesmo estado aparece em tons diferentes.
* Usuário percebe: Verde, amarelo e vermelho passam a significar sempre a mesma coisa.
* Evidência: `src/components/quotes/QuotesStatusChips.tsx:105` · `src/types/crmDeals.ts:86` · `src/components/layout/sidebar/RestrictedRouteNotice.tsx:116` · `src/components/engraving/EngravingAuditLogPanel.tsx:86` — 261 usos em 29 arquivos, sem contar testes e sem as listas de cor de técnica de gravação e de tipo de resultado da busca, que são dado
* Mudança: `emerald|green` → `success`; `amber|yellow|orange` → `warning`; `red|rose` → `destructive`; `blue|sky|violet|purple` → `info`; `gray|slate|zinc` → `text-muted-foreground`, `bg-muted` ou `border-border`, conforme a classe seja de texto, fundo ou borda. Formato do selo: `border-X/40 bg-X/10 text-X`, sem a parte `dark:`. Fundo cheio com letra branca: verde → `bg-success text-success-foreground`, amarelo → `bg-warning text-warning-foreground`, azul e roxo → `bg-info text-info-foreground`, vermelho → `bg-destructive-solid text-destructive-foreground`. Etapas do CRM em `crmDeals.ts`: Novo → `muted`, Qualificado → `info`, Proposta enviada → `primary`, Em negociação → `warning`, Ganho → `success`, Perdido → `destructive`. Não mexer nas listas de cor que são dado: `gravacao-constants.ts`, `types/gravacao.ts`, `TechniqueTooltip.tsx` e `search-types.ts`. Atualizar o teste getQuoteRowBadge, que procura `purple`, `orange` e `emerald`
* Arquivos: `src/components/{quotes,layout,search,mockup,magic-up,kit-builder,simulator,engraving}/**`, `src/types/crmDeals.ts`, `src/pages/{quotes,crm,tools}/**`, `src/components/quotes/__tests__/getQuoteRowBadge.test.ts`
* Aceite: `grep -rohE '(text|bg|border|from|to|via|ring|fill|stroke)-(amber|emerald|red|blue|green|violet|gray|orange|yellow|purple|sky|rose|slate|zinc)-[0-9]+' --include=*.ts --include=*.tsx --exclude-dir=__tests__ --exclude='*.test.*' --exclude=TechniqueTooltip.tsx --exclude=search-types.ts src/components/{quotes,layout,search,mockup,magic-up,kit-builder,simulator,engraving} src/types/crmDeals.ts src/pages/{quotes,crm,tools} | wc -l` = 0 (hoje 261); os testes das pastas tocadas passam
* Impacto: M · Esforço: M · Risco: M
* Depende de: E052, E053
* Status: [ ]

#### E065 — Trocar as cores soltas por cores do sistema no catálogo, no estoque e no BI

* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 596 cores escritas à mão (`amber-500`, `emerald-400`…) no catálogo, no estoque e no BI: o mesmo estado aparece em tons diferentes.
* Usuário percebe: Verde, amarelo e vermelho passam a significar sempre a mesma coisa.
* Evidência: `src/components/inventory/StockHeroRiskBanner.tsx:22` · `src/components/products/PriceFreshnessBadge.tsx:138` · `src/components/bi/ClientHealthHero.tsx:42` · `src/components/bi/ClientSeasonalityHeatmap.tsx:39` — 596 usos em 43 arquivos, sem contar testes; `violet` sozinho tem 109
* Mudança: `emerald|green` → `success`; `amber|yellow|orange` → `warning`; `red|rose` → `destructive`; `blue|sky|violet|purple` → `info`; `gray|slate|zinc` → `text-muted-foreground`, `bg-muted` ou `border-border`, conforme a classe seja de texto, fundo ou borda. Formato do selo: `border-X/40 bg-X/10 text-X`, sem a parte `dark:`. Fundo cheio com letra branca: verde → `bg-success text-success-foreground`, amarelo → `bg-warning text-warning-foreground`, azul e roxo → `bg-info text-info-foreground`, vermelho → `bg-destructive-solid text-destructive-foreground`. Em gráfico e mapa de calor, o roxo vira `chart-4`; os sete degraus de `ClientSeasonalityHeatmap.tsx` viram `bg-chart-4/10`, `/20`, `/35`, `/50`, `/65`, `/80` e `bg-chart-4`. Atualizar os testes que procuram as cores antigas: PriceFreshnessBadge (matriz de cores, cor e ícone, acessibilidade, visibilidade no catálogo e cópia de tela), ReliabilityBadge e RuptureConfidencePanel
* Arquivos: `src/components/{products,inventory,catalog,filters,collections,bi,intelligence,clients}/**`, `src/pages/{products,bi,trends}/**`, `tests/components/PriceFreshnessBadge.colorMatrix.test.tsx`, `tests/components/PriceFreshnessBadge.a11y.test.tsx`, `tests/components/PriceFreshnessBadge.colorAndIcon.test.tsx`, `tests/components/PriceFreshnessBadge.catalog-visibility.test.tsx`, `src/components/products/PriceFreshnessBadge.snapshots.test.tsx`, `tests/components/inventory/ReliabilityBadge.test.tsx`, `src/components/inventory/__tests__/RuptureConfidencePanel.test.tsx`
* Aceite: `grep -rohE '(text|bg|border|from|to|via|ring|fill|stroke)-(amber|emerald|red|blue|green|violet|gray|orange|yellow|purple|sky|rose|slate|zinc)-[0-9]+' --include=*.ts --include=*.tsx --exclude-dir=__tests__ --exclude='*.test.*' src/components/{products,inventory,catalog,filters,collections,bi,intelligence,clients} src/pages/{products,bi,trends} | wc -l` = 0 (hoje 596); os testes das pastas tocadas passam
* Impacto: M · Esforço: M · Risco: M
* Depende de: E052, E053
* Status: [ ]

#### E066 — Mostrar as duas pontas da faixa de preço

* Onda: 4 Componentes base
* Tipo: Correção
* Problema: O controle deslizante sempre desenha um único botão, mas a faixa de preço usa dois valores (mínimo e máximo): o máximo não tem onde segurar. (/busca-preco)
* Usuário percebe: Dá para mover o preço mínimo e o máximo.
* Evidência: `src/components/ui/slider.tsx:23` · `src/pages/tools/AdvancedPriceSearchPage.tsx:300` — 1 alça para 2 valores em 1 tela em uso
* Mudança: Em `slider.tsx`, desenhar um botão por valor de `value` (ou de `defaultValue`; um só quando não houver nenhum) e aceitar `thumbLabels?: string[]` para o nome de cada um; sem `thumbLabels`, manter o `aria-label`/`aria-labelledby` de hoje. Em `AdvancedPriceSearchPage.tsx`, passar `thumbLabels={['Preço mínimo', 'Preço máximo']}`. As telas com um valor só não mudam
* Arquivos: `src/components/ui/slider.tsx`, `src/pages/tools/AdvancedPriceSearchPage.tsx`
* Aceite: Em /busca-preco, `document.querySelectorAll('[role="slider"]').length` = 2 (hoje 1), com nomes "Preço mínimo" e "Preço máximo"; `grep -c thumbLabels src/components/ui/slider.tsx` ≥ 1 (hoje 0); em /simulador cada controle continua com um botão só
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E067 — Parar de levantar cartões que não são clicáveis

* Onda: 4 Componentes base
* Tipo: Correção
* Problema: Todo Card sobe 4px, ganha halo azul e brilho infinito ao passar o mouse; só 14 dos 884 têm clique
* Usuário percebe: Só se mexe com o mouse o que é clicável.
* Evidência: `src/components/ui/card.tsx:10` · `src/index.css:1299` · `src/index.css:1281` — 884 usos; 14 com onClick (1,6%); translateY(-4px) medido no navegador · NÃO VERIFICADO VISUALMENTE
* Mudança: Em `card.tsx`, tirar `card-glow` da base e criar a propriedade `interactive`, que acrescenta `cursor-pointer transition-colors duration-200 hover:border-primary/50`. Ligar `interactive` nos 14 cartões que têm `onClick` (quando o clique for opcional, `interactive={!!onClick}` ou a mesma condição já usada ali), tirando deles `hover:-translate-y-0.5` e `hover:shadow-md`. Não apagar `.card-glow` de `src/index.css`: o cartão de produto e a revista usam
* Arquivos: `src/components/ui/card.tsx`, `src/components/ai/AIRecommendationsPanel.tsx`, `src/components/ui/DataCard.tsx`, `src/components/magic-up/PromptBank.tsx`, `src/components/magic-up/PromptGenerator.tsx`, `src/components/kit-builder/ItemCard.tsx`, `src/components/quotes/QuoteTemplatesList.tsx`, `src/components/quotes/QuoteCard.tsx`, `src/components/clients/ClientCard.tsx`, `src/components/mockup/ArtFileUpload.tsx`, `src/components/products/SmartRecommendations.tsx`, `src/pages/admin/RolePermissionsPage.tsx`, `src/pages/tools/VisualSearchPage.tsx`
* Aceite: `grep -c 'card-glow' src/components/ui/card.tsx` → deve dar 0 (hoje 1); `grep -c 'interactive' src/components/ui/card.tsx` ≥ 1 (hoje 0); no navegador, um cartão sem clique não muda nada ao passar o mouse e um cliente em /clientes só troca a cor da borda
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E068 — Corrigir as cores dos botões do aviso flutuante (toast)

* Onda: 4 Componentes base
* Tipo: Correção
* Problema: No aviso com duas ações os dois botões saem brancos no tema escuro, porque as classes do sistema perdem para o estilo padrão da biblioteca: "Adiar 1h" fica com contraste 1,38:1 e "Reconhecer" não parece a ação principal.
* Usuário percebe: Os dois botões do aviso ficam legíveis.
* Evidência: `src/components/ui/sonner.tsx:21` · `src/components/ui/sonner.tsx:22` · `src/components/admin/connections/useSeverityChangeNotifier.ts:127` — 1 componente, usado em todo o sistema
* Mudança: actionButton → "!h-9 !bg-primary !text-primary-foreground"; cancelButton → "!h-9 !bg-muted !text-foreground"; abaixo de 640px continua valendo o mínimo de 44px que já existe
* Arquivos: `src/components/ui/sonner.tsx`
* Aceite: No alerta de /admin/conexoes os dois rótulos têm contraste de pelo menos 4,5:1 e só "Reconhecer" usa a cor primária
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E069 — Baixar o título padrão do cartão de 24px para 16px

* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: CardTitle nasce com text-2xl (24px, igual ao título da página) e 404 dos 513 usos precisam trocar o tamanho na mão
* Usuário percebe: O título da tela volta a mandar, e os cartões ficam mais discretos.
* Evidência: `src/components/ui/card.tsx:31` · `src/pages/system/RateLimitDashboardPage.tsx:140` · `src/components/admin/security/role-migration/RoleMigrationPanel.tsx:231` · `src/components/admin/security/keys/McpKeysList.tsx:40` · `src/pages/admin/AdminSegurancaChavesPage.tsx:37` — 404 de 513 usos trocam o tamanho na mão (78,8%); os outros cerca de 100 nascem com 24 px · NÃO VERIFICADO VISUALMENTE
* Mudança: Em `card.tsx`, `text-2xl font-semibold leading-none tracking-tight` → `text-card-title` (16/24, peso 600). Em `McpKeysList.tsx`, tirar o `CardTitle` "Chaves MCP", que repete o título da página, e manter a descrição e o botão. Os usos que já escrevem o próprio tamanho ficam como estão nesta etapa
* Arquivos: `src/components/ui/card.tsx`, `src/components/admin/security/keys/McpKeysList.tsx`
* Aceite: `grep -c 'text-2xl' src/components/ui/card.tsx` → deve dar 0 (hoje 1); em /admin/seguranca/chaves o texto "Chaves MCP" aparece como título uma vez só; em /admin/rate-limit o título "Logs de Requisições" mede 16 px
* Impacto: A · Esforço: P · Risco: M
* Depende de: E050
* Status: [ ]

#### E070 — Reduzir o respiro e o raio padrão do cartão

* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: Card nasce com p-6 (24px) e rounded-2xl (24px); 282 de 535 cabeçalhos e 380 de 823 conteúdos já trocam o espaço na mão
* Usuário percebe: Os cartões ficam com a mesma margem interna e sobra mais espaço para o conteúdo.
* Evidência: `src/components/ui/card.tsx:21` · `src/components/ui/card.tsx:48` · `src/components/ui/card.tsx:10` — 662 de 1.358 usos sobrescrevem o espaço (48,7%)
* Mudança: p-6 → p-4 (16); rounded-2xl → rounded-lg (16)
* Arquivos: `src/components/ui/card.tsx`
* Aceite: `grep -rnE -e 'p-6|rounded-2xl' src/components/ui/card.tsx  | wc -l` → deve dar 0 (hoje 4)
* Impacto: A · Esforço: P · Risco: M
* Depende de: E051
* Status: [ ]

#### E071 — Parar o botão de pular e encolher

* Onda: 4 Componentes base
* Tipo: Ajuste
* Problema: Todo Button sobe 2px, ganha sombra grande e encolhe para 96% no clique, em 300ms
* Usuário percebe: Os botões ficam parados e só mudam de cor.
* Evidência: `src/components/ui/button.tsx:8` — 2.075 usos; translateY(-2px) medido · NÃO VERIFICADO VISUALMENTE
* Mudança: Na base do botão: `transition-all duration-300 ease-out` → `transition-colors duration-150`; apagar `active:scale-[0.96]`, `hover:-translate-y-0.5` e `hover:shadow-lg`. Na variante `premium`, apagar `hover:shadow-premium-hover hover:scale-[1.02] active:scale-[0.98] active:shadow-premium`; na `gradient`, apagar `hover:shadow-premium-hover active:scale-[0.98]`; nas duas, usar `hover:opacity-90` para continuar havendo resposta ao mouse, com `transition-[color,background-color,border-color,opacity]` no lugar de `transition-colors`. Atualizar as cópias de tela dos testes que guardam as classes do botão
* Arquivos: `src/components/ui/button.tsx`
* Aceite: `grep -oE 'hover:-translate-y|hover:shadow-(lg|premium-hover)|(hover|active):scale-' src/components/ui/button.tsx | wc -l` → deve dar 0 (hoje 8); no navegador, o botão não muda de lugar nem de tamanho ao passar o mouse e ao clicar
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E072 — Compactar a tabela base e igualar o cabeçalho das tabelas de venda

* Onda: 4 Componentes base
* Tipo: Ajuste
* Problema: A célula base tem 16 px de cada lado e o cabeçalho 48 px, sem ficar fixo: a linha mediana medida tem 71 px e só 1 de 39 telas com tabela mostra 8 linhas em 1366×768. E as quatro tabelas de venda usam três estilos de cabeçalho.
* Usuário percebe: Cabem mais registros na tela, o cabeçalho tem a mesma cara nas telas de venda e, em Carrinhos, o nome da coluna não some ao rolar.
* Evidência: `src/components/ui/table.tsx:7` · `src/components/ui/table.tsx:63` · `src/components/ui/table.tsx:77` · `src/components/quotes/QuotesConfigurableList.tsx:368` · `src/components/quotes/QuotesConfigurableList.tsx:377` · `src/components/quotes/QuoteItemsTable.tsx:105` · `src/pages/products/CartsListPage.tsx:691` · `src/pages/orders/OrderViewPage.tsx:144` — 39 tabelas medidas em 1366: 11 com 0 linhas visíveis, 1 com 8 ou mais, 3 com cabeçalho fixo; 3 estilos em 4 tabelas de venda
* Mudança: Criar em `tailwind.config.ts` a escala `zIndex` da tabela A3 do padrão (base 0, raised 10, sticky 20, header 30, fab 40, overlay 50, toast 60, tooltip 70), sem trocar ainda os usos antigos. Em `ui/table.tsx`: título da coluna `h-12 border-b-2 border-primary/20 … font-bold text-foreground` → `h-10 border-b border-border … text-caption font-semibold text-muted-foreground`; célula `p-4` → `px-4 py-2`; `Table` ganha `stickyHeader`, que põe `max-h-[calc(100dvh-16rem)]` no contêiner e `[&_th]:sticky [&_th]:top-0 [&_th]:z-sticky [&_th]:bg-muted` na tabela. Ligar `stickyHeader` em /carrinhos e tirar o `overflow-x-auto` de fora, que é repetido. Cabeçalho das quatro tabelas de venda: fundo `bg-muted`, texto `text-caption font-semibold text-muted-foreground`, sem maiúsculas, 40 px de altura. Em `QuotesConfigurableList.tsx` (linha 368) e `QuoteItemsTable.tsx` (linhas 103–107) o cabeçalho já fica fixo: trocar só cor, letra e altura, com `print:bg-muted` no segundo; na caixa de seleção da linha 377, apagar o `className` para voltar ao visual padrão. Em `OrderViewPage.tsx`, só o `thead`. Os arquivos de orçamentos, itens e carrinhos estão no limite de linhas e não podem crescer
* Arquivos: `tailwind.config.ts`, `src/components/ui/table.tsx`, `src/components/quotes/QuotesConfigurableList.tsx`, `src/components/quotes/QuoteItemsTable.tsx`, `src/pages/products/CartsListPage.tsx`, `src/pages/orders/OrderViewPage.tsx`
* Aceite: célula só com uma linha de texto deixa a linha com 48 px ou menos; em /carrinhos, com 20 carrinhos, o cabeçalho continua visível depois de rolar até o fim; `grep -nE 'bg-primary (px-5|print)|bg-primary/10 hover:bg-primary/10' src/components/quotes/QuotesConfigurableList.tsx src/components/quotes/QuoteItemsTable.tsx src/pages/products/CartsListPage.tsx | wc -l` = 0 (hoje 3); as quatro tabelas têm o mesmo fundo e a mesma letra no cabeçalho; o teste quote-items-table-header-radius passa
* Impacto: A · Esforço: M · Risco: M
* Depende de: E048, E050
* Status: [ ]

#### E073 — Usar o mesmo cartão de número nas telas de administração e nas listas

* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: 19 telas e painéis têm cada um a sua cópia do cartão de número (função `Kpi`), com valor de 20 ou 24 px, e as fileiras de Novidades, Reposição, Estoque e Revista usam de 18 a 24 px. O cartão oficial (KpiCard) só existe no tamanho pequeno.
* Usuário percebe: Os números do topo têm o mesmo tamanho e formato nas telas de administração e nas listas.
* Evidência: `src/components/ui/kpi-card.tsx:44` · `src/components/ui/kpi-card.tsx:101` · `src/pages/admin/AdminEmbalagensPage.tsx:26` · `src/components/admin/CostPriceFreshnessPanel.tsx:43` · `src/components/novelties/NoveltyStatsCards.tsx:78` · `src/components/inventory/StockStatCard.tsx:169` — 19 cópias da função Kpi em 19 arquivos, mais 4 fileiras de cartões
* Mudança: 1) `kpi-card.tsx`: `icon` e `sub` passam a opcionais; novas propriedades `testId` (vai no valor), `children` (barra ou selo abaixo do valor) e `size`, com `sm` como padrão, igual a hoje, e `lg` = caixa `rounded-lg border border-border bg-card p-4 text-left`, linha do rótulo alinhada à esquerda, rótulo e apoio em `text-caption` e valor em `text-metric`. 2) Apagar as 19 funções `Kpi` locais e usar `<KpiCard size="lg">`, com os mesmos textos e os mesmos `data-testid`; o vermelho de alerta vira `alert`, o amarelo vira `warning`, outra cor vira `customValueColor`; a barra de progresso e o selo de situação entram por `children`; onde o `data-testid` está na caixa (DimensionQualityPanel e EngravingCoveragePanel), pôr o KpiCard dentro de uma `<div>` com ele. 3) Novidades, Reposição, Estoque e Revista: manter componente, clique e `data-testid`; só o valor → `text-metric`, espaço interno → `p-4`, rótulo e apoio → `text-caption`, e ícone com `max-sm:hidden` para o número caber em 375 px. `stat-card.tsx` não muda. 4) Criar também `size="md"` = caixa `p-3 text-left`, valor em `text-section` 700 `tabular-nums`, para fileira de 5 ou mais cartões; quem a usa é E083
* Arquivos: `src/components/ui/kpi-card.tsx`, `src/components/admin/mockup-creditos/MockupCreditosPanel.tsx`, `src/components/admin/connections/CredentialCacheMetricsPanel.tsx`, `src/components/admin/FreightDataGapsPanel.tsx`, `src/components/admin/CostPriceFreshnessPanel.tsx`, `src/components/admin/DimensionQualityPanel.tsx`, `src/components/admin/classification-audit/ClassificationKpis.tsx`, `src/components/admin/security/AnonAccessAuditPanel.tsx`, `src/components/engraving/EngravingCoveragePanel.tsx`, `src/pages/admin/AdminEmbalagensPage.tsx`, `src/pages/admin/AdminFilaImagensAsiaPage.tsx`, `src/pages/admin/AdminSaudeFiscalPage.tsx`, `src/pages/admin/AdminDescontinuadosPage.tsx`, `src/pages/admin/AdminExperienciaUsuarioPage.tsx`, `src/pages/admin/AdminGruposSimilaresPage.tsx`, `src/pages/admin/AdminPromessasFornecedorPage.tsx`, `src/pages/admin/AdminProdutosSemFotoPage.tsx`, `src/pages/admin/ai-usage/AiQuotaPerUserPanel.tsx`, `src/pages/admin/AdminInfraOpsPage.tsx`, `src/pages/admin/AdminUsoCatalogoPage.tsx`, `src/components/novelties/NoveltyStatsCards.tsx`, `src/components/replenishments/ReplenishmentStatsCards.tsx`, `src/components/inventory/StockStatCard.tsx`, `src/pages/magazine/components/MagazineStatsCards.tsx`
* Aceite: `grep -rnE '^function Kpi\(' src --include=*.tsx | wc -l` = 0 (hoje 19); em 1366 px o valor mede 28 px em /admin/embalagens, /novidades e /estoque; nos gráficos de vendas e de estoque o KpiCard continua com valor de 14 px; `tests/StockStatCard.test.tsx` passa
* Impacto: A · Esforço: G · Risco: M
* Depende de: E050
* Status: [ ]

#### E074 — Criar o botão de 32 px e aposentar as alturas que não funcionam

* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: 643 botões, em 301 arquivos, pedem uma altura menor no próprio uso (`h-5` a `h-9`), mas em cerca de 600 deles a altura mínima do componente vence: o código pede 28 px e a tela mostra 36 ou 44.
* Usuário percebe: Botões dentro de tabela e filtro ficam no tamanho certo e param de empurrar a linha.
* Evidência: `src/components/ui/button.tsx:37` · `src/components/ui/button.tsx:40` · `src/styles/responsive.css:107` · `src/components/admin/DiscountManagementPanel.tsx:400` · `src/components/catalog/CatalogHeader.tsx:68` — 643 botões em 301 arquivos (o comando do aceite conta 639); 52 alturas de botão distintas medidas em 135 telas
* Mudança: em `button.tsx`, criar `xs: 'h-8 px-3 text-xs'` e `'icon-sm': 'h-9 w-9'`, sem altura mínima (`icon-xs`, de 32, já existe desde E041); não criar regra de celular: `src/styles/responsive.css` já dá 44 px a todo botão abaixo de 640 px. Depois, em cada `<Button>`: com texto, `h-5` a `h-8` → `size="xs"` e `h-9` → `size="sm"`; só com ícone, `h-5` a `h-8` → `size="icon-xs"` e `h-9` → `size="icon-sm"`; apagar do `className` a altura e também `w-5` a `w-9`, `min-h-*` e `min-w-*` que a acompanham, inclusive nos pares por largura de tela (`sm:h-9`, `md:h-7`). O resto do `className` fica igual
* Arquivos: `src/components/ui/button.tsx`, `src/**/*.tsx`
* Aceite: `perl -0777 -ne 'while(/<Button\b((?:=>|[^>])*)>/g){$n++ if $1=~/(?<![\w:-])h-[5-9](?![\w.\/])/}END{print $n+0,"\n"}' $(grep -rl '<Button' src --include=*.tsx | grep -vE '__tests__|\.test\.')` = 0 (hoje 639); em 1366 px, botão `size="xs"` mede 32 px e `size="icon-sm"` mede 36 px; em 375 px os dois medem 44 px
* Impacto: A · Esforço: G · Risco: M
* Depende de: E041
* Status: [ ]

#### E075 — Igualar a altura de campo, lista e botão para 40px

* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: Input, Select e Tabs têm 44px, Button 44/36/48/56px; 242 de 653 inputs e 112 de 238 selects já trocam a altura (28 a 56px)
* Usuário percebe: Campo, lista e botão da mesma linha ficam alinhados.
* Evidência: `src/components/ui/input.tsx:35` · `src/components/ui/select.tsx:21` · `src/components/ui/tabs.tsx:15` · `src/components/ui/button.tsx:36` — 354 de 891 campos sobrescrevem (39,7%); /orcamentos/novo tem campos de 44, 36 e 32px
* Mudança: Input, SelectTrigger e TabsList: `h-11` → `h-10`; Input e TabsList ganham `max-sm:min-h-[44px]` (o gatilho do Select e os botões já recebem 44 px no celular por `src/styles/responsive.css`); Button `default`: `min-h-[44px]` → `max-sm:min-h-[44px]`; Button `icon`: `h-11 w-11 min-h-[44px] min-w-[44px]` → `h-10 w-10 max-sm:min-h-[44px] max-sm:min-w-[44px]`. Não criar tamanho novo nos campos: quem já usa `h-9` ou `h-8` no próprio uso continua como está. Nos testes do MockupHistoryPanel, trocar `h-11`, `min-h-[44px]` e `min-w-[44px]` pelas classes novas
* Arquivos: `src/components/ui/input.tsx`, `src/components/ui/select.tsx`, `src/components/ui/tabs.tsx`, `src/components/ui/button.tsx`, `tests/components/mockup/MockupHistoryPanel.targets.test.tsx`, `tests/components/mockup/MockupHistoryPanel.actions.test.tsx`
* Aceite: `grep -nE '\bh-11\b|[^:]min-h-\[44px\]' src/components/ui/input.tsx src/components/ui/select.tsx src/components/ui/tabs.tsx src/components/ui/button.tsx | wc -l` = 0 (hoje 5); em 1366 px, campo, lista e botão padrão medem 40 px; em 375 px, 44 px; os dois testes do MockupHistoryPanel e `tests/e2e/ui-components.test.tsx` passam
* Impacto: A · Esforço: M · Risco: M
* Depende de: E074
* Status: [ ]

#### E076 — Criar etiquetas de aviso e informação e usá-las no lugar da cor escrita à mão

* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: A etiqueta (Badge) só tem versão pronta para sucesso e erro; faltam aviso e informação. Por isso 64 etiquetas, em 52 arquivos, escrevem à mão a cor de aviso, sucesso ou informação, cada uma com um tom.
* Usuário percebe: Etiquetas de aviso, sucesso e informação têm sempre a mesma cor, em qualquer tela.
* Evidência: `src/components/ui/badge.tsx:17` · `src/components/admin/DiscountApprovalQueue.tsx:221` — 64 etiquetas em 52 arquivos com fundo de aviso, sucesso ou informação escrito no uso; 1.248 etiquetas no total · NÃO VERIFICADO VISUALMENTE
* Mudança: em `badge.tsx`, criar `warning: 'border-warning/30 bg-warning/10 text-warning'` e `info: 'border-info/30 bg-info/10 text-info'` e trocar `success` para `'border-success/30 bg-success/10 text-success'`; nos 64 usos contados pelo comando do aceite, pôr `variant="warning"`, `"success"` ou `"info"` conforme a cor do fundo e apagar do `className` só as classes de borda, fundo e texto dessa cor. Não criar `danger`: o vermelho é o `destructive`, que ganha contraste em E133; não mexer nos usos vermelhos aqui
* Arquivos: `src/components/ui/badge.tsx`, `src/components/admin/DiscountApprovalQueue.tsx`, `src/**/*.tsx`
* Aceite: `grep -cE '^ +(warning|info):' src/components/ui/badge.tsx` = 2 (hoje 0); `perl -0777 -ne 'while(/<Badge\b((?:=>|[^>])*)>/g){$n++ if $1=~/className="[^"]*bg-(warning|success|info)\//}END{print $n+0,"\n"}' $(grep -rl '<Badge' src --include=*.tsx | grep -vE '__tests__|\.test\.')` = 0 (hoje 64)
* Impacto: M · Esforço: M · Risco: B
* Depende de: E052
* Status: [ ]

#### E077 — Colocar título, busca e tabela de estoque no topo da tela

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: O título "Estoque" só aparece em y=452 e a 1ª linha da tabela em y=911 (1366×768) porque o painel de risco e o de saúde vêm antes: 0 linhas visíveis ao abrir; em 375 a tabela começa em y≈1573. (/estoque)
* Usuário percebe: Quem entra para ver estoque já encontra a busca e os primeiros produtos.
* Evidência: `src/pages/admin/StockDashboardPage.tsx:87` · `src/pages/admin/StockDashboardPage.tsx:90` · `src/pages/admin/StockDashboardPage.tsx:93` — 0 linhas visíveis em 768px de altura; 1ª linha em y=911
* Mudança: StockHeroRiskBanner e InventoryHealthPanel antes de StockDashboard → StockDashboard primeiro; os dois painéis abaixo da tabela
* Arquivos: `src/pages/admin/StockDashboardPage.tsx`
* Aceite: Em 1366×768 o h1 começa em y ≤ 180 e a 1ª linha da tabela em y ≤ 620 (hoje 452 e 911)
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E078 — Mostrar o total e o botão Gerar Orçamento no carrinho em computador

* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: A partir de 768px o subtotal do carrinho não é exibido em lugar nenhum e 'Gerar Orçamento' só existe dentro do menu '…', acima de Excluir; o resumo com total e botão é md:hidden. (/carrinhos/:cartId)
* Usuário percebe: O total do carrinho e o botão para virar orçamento ficam sempre à vista.
* Evidência: `src/pages/products/seller-carts/CartActionsMenu.tsx:51` · `src/pages/products/seller-carts/CartActionsMenu.tsx:38` · `src/components/cart/cart-utils/CartMobileSheet.tsx:28` · `src/pages/products/SellerCartsPage.tsx:762` — 0 totais e 0 botões principais visíveis a 1366 e 1920
* Mudança: Criar `src/pages/products/seller-carts/CartHeaderTotal.tsx` (`hidden md:flex items-center gap-3`): à esquerda, 'Total' em text-caption sobre o valor em text-section tabular-nums, sem quebra de linha (18 px, porque divide a linha com empresa e prazo); à direita, Button size="sm" 'Gerar orçamento', desligado sem itens, com `data-testid="cart-header-generate-quote"` (não repetir `cart-checkout-cta`, que é o do celular). Usá-lo em SellerCartsPage como primeiro item de `cart-header-actions`, antes do status, com `s.cartSubtotal` e `s.handleGenerateQuote(s.activeCart)`. No cabeçalho `active-cart-header`, somar `sm:flex-wrap min-[1360px]:flex-nowrap`, para as ações descerem de linha em telas menores. No menu '…', retirar 'Gerar Orçamento', o divisor e as propriedades que só ele usava; abaixo de 768 px o botão já está no resumo de baixo. Nos testes do menu, retirar os casos desse item e fazer os de teclado com 'Excluir'
* Arquivos: `src/pages/products/seller-carts/CartHeaderTotal.tsx` (novo), `src/pages/products/SellerCartsPage.tsx`, `src/pages/products/seller-carts/CartActionsMenu.tsx`, `src/pages/products/seller-carts/__tests__/CartActionsMenu.test.tsx`
* Aceite: A 1366 e a 1920, o total do carrinho e o botão 'Gerar orçamento' aparecem sem abrir menu e sem sair da tela; `grep -c 'cart-actions-generate-quote' src/pages/products/seller-carts/CartActionsMenu.tsx` = 0 (hoje 1); SellerCartsPage.tsx não passa de 1.209 linhas; os testes de `src/pages/products/seller-carts/__tests__` e `src/pages/products/__tests__` passam
* Impacto: A · Esforço: P · Risco: B
* Depende de: E015, E050
* Status: [ ]

#### E079 — Abrir o produto ao clicar no resultado da busca por preço

* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: Nenhuma das três visões de resultado (cartões, tabela, lista) tem link ou clique, embora o cartão levante e mude de cor ao passar o mouse. (/busca-preco)
* Usuário percebe: Clicar no produto encontrado abre a página dele.
* Evidência: `src/pages/advanced-price-search/ResultViews.tsx:18` · `src/pages/advanced-price-search/ResultViews.tsx:148` · `src/pages/advanced-price-search/ResultViews.tsx:227` — 0 links em 3 visões (grep navigate|Link|onClick = 0) · NÃO VERIFICADO VISUALMENTE
* Mudança: Card com efeito de hover sem ação → envolver em <Link className="block" to={`/produto/${product.id}`}>, e o mesmo no nome nas visões tabela e lista (a cor do texto fica a de hoje: E009 já tirou a regra que pintava todo link)
* Arquivos: `src/pages/advanced-price-search/ResultViews.tsx`
* Aceite: grep -cE "<Link" src/pages/advanced-price-search/ResultViews.tsx ≥ 3 (hoje 0) e clicar em um resultado leva a /produto/:id
* Impacto: A · Esforço: P · Risco: B
* Depende de: E009
* Status: [ ]

#### E080 — Dar nome visível aos três campos de limite de cada vendedor

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Cada vendedor tem 3 campos numéricos identificados só por "%", "% máx." e "R$ aprov." depois do campo; o significado está em dica que só aparece com o mouse. (/admin/limites-desconto)
* Usuário percebe: Cada campo de limite diz o que é.
* Evidência: `src/pages/admin/SellerDiscountLimitRow.tsx:123` · `src/pages/admin/SellerDiscountLimitRow.tsx:138` · `src/pages/admin/SellerDiscountLimitRow.tsx:152` — 3 campos × 24 vendedores = 72 campos sem rótulo visível
* Mudança: unidade solta depois do campo → <Label htmlFor> acima, em text-caption: "Limite máximo (%)", "Bloqueia acima de (%)", "Pede aprovação acima de (R$)", com id único por vendedor (user_id); remover o aria-label que ficaria repetido e atualizar os textos buscados no teste
* Arquivos: `src/pages/admin/SellerDiscountLimitRow.tsx`, `src/pages/admin/__tests__/SellerDiscountLimitsAdminPage.approvalAbove.test.tsx`
* Aceite: Cada um dos 3 campos tem <label> visível ligado por htmlFor; o teste SellerDiscountLimitsAdminPage.approvalAbove passa
* Impacto: A · Esforço: P · Risco: B
* Depende de: E050
* Status: [ ]

#### E081 — Manter o botão Buscar visível na busca por preço

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: A tela manda clicar em "Buscar", mas o botão fica em y≈1100, abaixo da dobra até em 1920×1080, depois de todos os filtros. (/busca-preco)
* Usuário percebe: O botão de buscar fica sempre visível.
* Evidência: `src/pages/tools/AdvancedPriceSearchPage.tsx:318` — botão em y=1080 (1366 e 1920) e y=1124 (375)
* Mudança: rodapé no fim do cartão → rodapé sticky bg-card border-t dentro do painel de filtros, com bottom-0 em ≥1024px e `bottom-[calc(4.5rem+env(safe-area-inset-bottom))]` em <1024px (a mesma altura das barras de E044); o cartão não pode ter overflow-hidden
* Arquivos: `src/pages/tools/AdvancedPriceSearchPage.tsx`
* Aceite: Em 1366×768 o botão "Buscar" está visível sem rolar
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E082 — Levar "Pendentes de Aprovação" para a lista já filtrada e não fingir clique em "Meus Clientes"

* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: O botão com o número de pendentes abre a lista completa de orçamentos, sem filtro; em "Meus Clientes" a linha acende ao passar o mouse mas não abre nada. (/dashboard)
* Usuário percebe: Clicar em "Pendentes" abre só os pendentes.
* Evidência: `src/components/dashboard/QuickActionsPanel.tsx:72` · `src/components/dashboard/QuickActionsPanel.tsx:45` · `src/pages/quotes/useQuotesListPage.ts:95` · `src/components/dashboard/MyClientsWidget.tsx:235` — 1 atalho sem filtro; todas as linhas de cliente sem ação
* Mudança: navigate("/orcamentos") → navigate("/orcamentos?status=pending,sent"); useQuotesListPage.ts:95 quote.status === statusFilter → statusFilter.split(",").includes(quote.status); linhas de "Meus Clientes" perdem hover:bg-secondary/50 e transition-colors
* Arquivos: `src/components/dashboard/MyClientsWidget.tsx`, `src/components/dashboard/QuickActionsPanel.tsx`, `src/pages/quotes/useQuotesListPage.ts`
* Aceite: Clicar em "Pendentes de Aprovação" abre a lista só com pendentes e enviados, na mesma quantidade do número do botão; grep -c "hover:bg-secondary/50" src/components/dashboard/MyClientsWidget.tsx → 0
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E083 — Aumentar os números do resumo da Inteligência de Mercado

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: O faturamento aparece em 14px com rótulo e apoio em 10px, centralizados, num cartão de ~190px (≈290px em 1920); a tela soma 36 textos de 9px e 142 de 10px. (/inteligencia-comercial)
* Usuário percebe: Os números principais saltam aos olhos.
* Evidência: `src/components/ui/kpi-card.tsx:44` · `src/components/ui/kpi-card.tsx:71` · `src/components/ui/kpi-card.tsx:101` · `src/components/ui/kpi-card.tsx:115` · `src/components/intelligence/IntelligenceKPICards.tsx:71` — 5 indicadores + 4 de mercado; 178 textos abaixo de 12px na tela
* Mudança: IntelligenceKPICards usa o `size="md"` do KpiCard, criado em E073, nos 5 indicadores (caixa `p-3 text-left`, valor em `text-section` 700 `tabular-nums`, para fileira de 5 ou mais cartões); no KpiCard, linha do rótulo com `justify-start` no tamanho `md`, rótulo e apoio `text-[10px]` → `text-caption` em todos os tamanhos e botão de ajuda `inline-flex h-6 w-6 items-center justify-center -my-1`, com o ícone do tamanho de hoje
* Arquivos: `src/components/intelligence/IntelligenceKPICards.tsx`, `src/components/ui/kpi-card.tsx`
* Aceite: `grep -c "text-\[10px\]" src/components/ui/kpi-card.tsx src/components/intelligence/IntelligenceKPICards.tsx` → 0 nos dois; em 1366 os 5 valores de /inteligencia-comercial têm 18px e scrollWidth ≤ clientWidth
* Impacto: A · Esforço: P · Risco: M
* Depende de: E050, E073
* Status: [ ]

#### E084 — Mostrar pelo menos 8 orçamentos na primeira tela

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Cada linha tem 73px (py-3.5 mais avatar de 40px) e a tabela começa em y≈285: só 6 linhas completas cabem em 768px. (/orcamentos)
* Usuário percebe: Pelo menos oito orçamentos aparecem sem rolar.
* Evidência: `src/components/quotes/QuotesConfigurableList.tsx:449` · `src/components/quotes/QuoteListCellRenderer.tsx:46` · `src/pages/quotes/QuotesListPage.tsx:129` — linha 73px; 6 linhas visíveis
* Mudança: Linha: `py-3.5` → `h-14` (56px, com data e hora em 2 linhas); avatar 40 → 32px com `size="md"` só nesta lista; QUOTES_ROW_H 80 → 56 em quotesLayout.ts e na cópia dos testes (a área da lista tem 448px a 1366×768, exatamente 8 linhas). Subtítulo 'orçamento(s) encontrado(s)': somar `text-body`; com o título de E063, o cabeçalho cai de 64 para 56px e a 8ª linha entra na tela
* Arquivos: `src/components/quotes/QuotesConfigurableList.tsx`, `src/components/quotes/QuoteListCellRenderer.tsx`, `src/pages/quotes/QuotesListPage.tsx`, `src/lib/quotes/quotesLayout.ts`, `e2e/helpers/quotes-layout.ts`
* Aceite: A 1366×768, ≥ 8 linhas completas visíveis em /orcamentos sem rolar (hoje 6); `grep -c 'QUOTES_ROW_H = 56' src/lib/quotes/quotesLayout.ts e2e/helpers/quotes-layout.ts` dá 1 em cada arquivo (hoje 0)
* Impacto: A · Esforço: P · Risco: M
* Depende de: E050, E063, E072
* Status: [ ]

#### E085 — Escrever o nome da ação principal no lugar do círculo com +

* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: A ação principal é um círculo de 44px só com '+' e um pulso infinito de 3s; Funil e Modelos também são círculos sem texto, ao lado de mais 2 botões '+' (flutuante e barra inferior) no celular. (/orcamentos e /carrinhos)
* Usuário percebe: O botão diz o que faz, sem precisar passar o mouse.
* Evidência: `src/pages/quotes/QuotesListPage.tsx:213` · `src/pages/quotes/QuotesListPage.tsx:206` · `src/pages/quotes/QuotesListPage.tsx:176` · `src/pages/products/CartsListPage.tsx:517` · `src/pages/products/CartsListPage.tsx:512` — 4 botões só com ícone; 2 animações sem fim
* Mudança: Botão principal das duas telas: apagar o `<span>` que pulsa e as classes de círculo, degradê, sombra e aumento ao passar o mouse; usar `<Button>` no tamanho padrão (40px, igual à busca ao lado; 44 no celular é automático) com ícone Plus de 16px e `<span className="hidden sm:inline">` 'Novo orçamento' / 'Novo carrinho'. Funil e Modelos: `variant="outline"`, sem `size="icon"`, `h-11`, `w-11` nem rounded-full; abaixo de 2xl (1536px) só o ícone, com `w-10 px-0 2xl:w-auto 2xl:px-4` (40px); a partir de 2xl, ícone de 16px e texto 'Funil' / 'Modelos'. Busca lg:w-[320px] → lg:w-[280px]. Manter data-testid, aria-label e dica nos quatro botões. Nos testes: trocar as exigências de rounded-full, h-11, w-11, texto vazio e largura igual à altura por 'o botão contém o texto Novo orçamento' e altura mínima de 40px; refazer as imagens de referência do cabeçalho
* Arquivos: `src/pages/quotes/QuotesListPage.tsx`, `src/pages/products/CartsListPage.tsx`, `src/pages/quotes/__tests__/QuotesListPage.fab.test.tsx`, `e2e/quotes/quote-new-fab.spec.ts`
* Aceite: grep -n 'animate-\[ping' src/pages/quotes/QuotesListPage.tsx src/pages/products/CartsListPage.tsx não acha nada (hoje 2) e, a 1366, os botões principais mostram 'Novo orçamento' e 'Novo carrinho'
* Impacto: A · Esforço: P · Risco: M
* Depende de: E075
* Status: [ ]

#### E086 — Dar largura aos campos de empresa e condições do orçamento

* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: A coluna do formulário tem 403px (5 de 12) e se divide em 2 e em 3: a busca mostra 'Buscar empresa p', 'Selecione uma empresa primeiro' quebra em 2 linhas numa caixa de 40px e os rótulos 'Forma | Pagamento' quebram. (/orcamentos/novo e /orcamentos/:id/editar)
* Usuário percebe: Os campos mostram o texto inteiro.
* Evidência: `src/pages/quotes/QuoteBuilderPage.tsx:240` · `src/pages/quotes/QuoteBuilderPage.tsx:305` · `src/components/quotes/CompanyContactSelector.tsx:168` · `src/components/quotes/CompanyContactSelector.tsx:190` — 3 rótulos e 1 caixa em 2 linhas a 1366
* Mudança: Empresa/Contato (CompanyContactSelector:168): `md:grid-cols-2` → `md:grid-cols-2 lg:grid-cols-1 ultra-wide:grid-cols-2` (`ultra-wide` = 1920px, já existe no Tailwind; a 1536 cada metade ainda seria estreita); primeira linha de Condições (QuoteBuilderPage:305): `md:grid-cols-3` → `md:grid-cols-3 lg:grid-cols-2 ultra-wide:grid-cols-3`. Não mexer na grade do frete (`freight-grid`), que tem teste de largura
* Arquivos: `src/pages/quotes/QuoteBuilderPage.tsx`, `src/components/quotes/CompanyContactSelector.tsx`
* Aceite: A 1366, 1536 e 1920, nenhum rótulo da primeira linha de Condições ocupa mais de 1 linha, 'Selecione uma empresa primeiro' fica em 1 linha e o texto de exemplo da busca de empresa aparece inteiro; o teste CompanyContactSelector.layout passa
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E087 — Reduzir a altura das linhas da tabela de estoque

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Cada linha mede 98px porque a miniatura usa tamanho médio; só 1–2 linhas aparecem até em 1920×1080. (/estoque)
* Usuário percebe: Cabem mais cores e quantidades na tela para comparar.
* Evidência: `src/components/inventory/VariantStockTable.tsx:199` · `src/components/inventory/VariantStockVisuals.tsx:42` — linha 98px (alvo 56px)
* Mudança: VariantThumb da linha: size="md" (64px) → size="sm" (46px, já existe); todas as `<TableCell>` de FlatVariantRow com `py-1`; coluna de selos: `gap-1` → `gap-0.5` e, nos dois selos (fornecedor e categoria), `py-0.5` → `py-0 leading-5` (22px cada, 46px os dois). Os botões da linha já saem com 32px por E074; o cabeçalho segue E072. Não aumentar o arquivo, que está no teto de 800 linhas
* Arquivos: `src/components/inventory/VariantStockTable.tsx`
* Aceite: Em 1366 a altura da 1ª linha (tbody tr) em /estoque é ≤ 56px (hoje 98px)
* Impacto: A · Esforço: P · Risco: B
* Depende de: E072, E074
* Status: [ ]

#### E088 — Inverter o peso entre nome e preço no produto

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: O nome usa 30px em 1366 e 36px em 1920, maior que o preço (27px); com nome longo ocupa 3 linhas e empurra o preço. (/produto/:id)
* Usuário percebe: O preço, que é o que o cliente pergunta, ganha destaque.
* Evidência: `src/pages/products/product-detail/ProductDetailHero.tsx:242` · `src/pages/products/product-detail/ProductDetailHero.tsx:283` — título 30/36px; preço 27px
* Mudança: preço: `text-[1.40625rem] font-extrabold leading-none tracking-tight xl:text-[1.6875rem]` → `text-metric` em todas as larguras (28/32 tabular-nums); nome: conferir que ficou só com `text-page` (24/32), sem `sm:`, `lg:`, `xl:` nem `2xl:text-*` (E063 já faz a troca); no teste do preço, 22,5 e 27 → 28 nas duas larguras
* Arquivos: `src/pages/products/product-detail/ProductDetailHero.tsx`, `e2e/product-detail-price-size.spec.ts`
* Aceite: Em 1366 e 1920 o h1 mede 24px e o preço 28px; `grep -c '1.6875rem' src/pages/products/product-detail/ProductDetailHero.tsx` = 0 (hoje 1)
* Impacto: A · Esforço: P · Risco: B
* Depende de: E050, E063
* Status: [ ]

#### E089 — Deixar um único lugar para enviar a foto no Raio X e reduzir o painel de boas-vindas

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Há duas áreas de envio lado a lado ("Anexar Imagem" e "Iniciar Scanner") para o mesmo arquivo, e a maior tem ícone de 80px e um slogan de 30px, maior que o título de 24px. (/raio-x)
* Usuário percebe: Existe um lugar só para colocar a foto.
* Evidência: `src/pages/tools/VisualSearchPage.tsx:603` · `src/pages/tools/VisualSearchPage.tsx:865` · `src/pages/tools/VisualSearchPage.tsx:850` · `src/pages/tools/VisualSearchPage.tsx:856` — 2 envios iguais; slogan 30px > título 24px
* Mudança: sem foto: remover o cartão "Anexar Imagem" e, abaixo de lg, pôr a área de envio antes dos filtros (order-first lg:order-none); ícone 24px; "O futuro da busca de brindes" → "Envie a foto do produto" em text-section; botão → "Enviar foto"; h-full min-h-[500px] → min-h-[320px]
* Arquivos: `src/pages/tools/VisualSearchPage.tsx`
* Aceite: grep -c "Anexar Imagem" src/pages/tools/VisualSearchPage.tsx = 0 (hoje 1); a 375 o botão "Enviar foto" aparece sem rolar; a 1366 nenhum texto da tela é maior que o h1
* Impacto: A · Esforço: P · Risco: B
* Depende de: E050
* Status: [ ]

#### E090 — Trazer Carrinho e Orçamento para a primeira dobra do produto

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Em 1366×768 os dois botões ficam abaixo da dobra e têm o mesmo peso (azul e verde, mesma largura), sem dizer qual é o principal. (/produto/:id)
* Usuário percebe: Ao abrir o produto, os botões já aparecem e dá para ver qual é o principal.
* Evidência: `src/pages/products/product-detail/ProductDetailHero.tsx:333` · `src/pages/products/product-detail/ProductDetailHero.tsx:349` — botões em y=811 numa tela de 768px; 2 botões cheios
* Mudança: Mover o bloco dos dois botões (com o BulkVariantWizard) para logo depois do bloco do preço e dos selos de validade, antes do 'Estoque por cor'; `flex gap-2.5` → `flex flex-col gap-2`, cada botão na largura toda. Primeiro 'Gerar orçamento' (é o botão 'Orçamento' de hoje, com o mesmo clique): Button padrão azul, `w-full`, sem verde, sombra nem aumento ao passar o mouse. Depois 'Carrinho' (QuickAddToQuote): `buttonSize="default"` e className `w-full gap-2 border border-input-border bg-transparent text-foreground shadow-none hover:bg-accent hover:text-accent-foreground`. Tirar `h-12`, `xl:h-13`, `flex-1` e `basis-0` dos dois (40px). Atualizar o teste de cores: carrinho sem `bg-primary`, orçamento sem `bg-success`
* Arquivos: `src/pages/products/product-detail/ProductDetailHero.tsx`, `tests/pages/ProductDetailHero.buttonColors.test.tsx`
* Aceite: Em 1366×768 os dois botões terminam em y ≤ 768 sem rolar (hoje 859) e só 'Gerar orçamento' tem fundo cheio no cartão de preço; os testes ProductDetailHero.buttonColors e B2BProductDetailFlow passam
* Impacto: A · Esforço: M · Risco: B
* Depende de: E052, E075
* Status: [ ]

#### E091 — Mostrar pelo menos 8 clientes por tela na lista

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Cada cliente ocupa um cartão de 79px + 12px de vão (91px), então cabem 5 inteiros em 1366×768 e a lista de 200 tem 18.601px (24 telas); em 1920 a linha tem ~1.550px com nome à esquerda e um selo à direita. (/clientes)
* Usuário percebe: Pelo menos oito clientes aparecem por tela.
* Evidência: `src/pages/clients/ClientsPage.tsx:232` · `src/components/clients/ClientCard.tsx:42` · `src/components/clients/ClientCard.tsx:43` — 5 linhas visíveis (meta ≥8); 91px por cliente
* Mudança: ClientsPage: `<div className="grid gap-3">` → `<div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">`. ClientCard: trocar Card e CardContent por uma `<div>` única, com os mesmos papel, foco, clique e teclado, e classes `flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary`; a partir de 1024px, `lg:grid lg:grid-cols-[2rem_minmax(0,1fr)_14rem_11rem_9rem]`, na ordem: avatar, nome, cidade, CNPJ e selos (alinhados à direita). Avatar `h-11 w-11` → `h-8 w-8`, com ícone de 16px. Cidade e CNPJ em colunas próprias (text-body) só a partir de 1024px; abaixo disso continuam na linha sob o nome
* Arquivos: `src/components/clients/ClientCard.tsx`, `src/pages/clients/ClientsPage.tsx`
* Aceite: Em 1366×768 há ≥ 8 clientes inteiros visíveis sem rolar (hoje 5), cada linha com 56 ou 57px, e as colunas de cidade e CNPJ começam no mesmo ponto em todas as linhas
* Impacto: A · Esforço: M · Risco: B
* Depende de: E050
* Status: [ ]

#### E092 — Juntar busca e total numa linha para caberem 8 mockups na primeira tela

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Cartão de busca + cartão de "Total" sozinho numa grade de 3 empurram a tabela: a primeira linha só começa em y=564; com linhas de 130px (210px com nome longo) só 1 mockup aparece a 1366×768. (/mockups/historico)
* Usuário percebe: Pelo menos oito mockups aparecem sem rolar.
* Evidência: `src/pages/mockups/MockupHistoryPage.tsx:175` · `src/pages/mockups/MockupHistoryPage.tsx:177` · `src/pages/mockups/MockupHistoryPage.tsx:190` · `src/pages/mockups/MockupHistoryPage.tsx:193` — 1 linha visível de 20 por página; 2/3 da faixa do total vazios
* Mudança: remover os 2 cartões: busca (h-9, w-80) e "48 mockups" em text-caption na mesma linha do título da tabela; nome, técnica e posição em 1 linha (truncate com title), SKU abaixo do nome; padding do cartão 16px; linha 56px, th 40px
* Arquivos: `src/pages/mockups/MockupHistoryPage.tsx`
* Aceite: a 1366×768, ≥8 linhas de mockup visíveis sem rolar (nome longo incluído)
* Impacto: A · Esforço: M · Risco: B
* Depende de: E050, E072
* Status: [ ]

#### E093 — Fazer o primeiro kit aparecer na primeira tela da Biblioteca de Kits

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Quatro indicadores, a barra de comparar (sempre visível, mesmo com 0 marcados), busca, etiquetas, situação e abas empurram o primeiro kit para y≈684 de 768; a 375 só os indicadores ocupam ~430px. (/meus-kits)
* Usuário percebe: O primeiro kit aparece ao abrir a tela.
* Evidência: `src/pages/kit-builder/KitLibraryPage.tsx:448` · `src/components/kit-library/KitLibraryStats.tsx:17` · `src/pages/kit-builder/KitLibraryPage.tsx:457` — 1º kit a 89% da altura; 6 faixas de controle
* Mudança: barra de comparar só com `compareIds.length > 0`; indicadores `grid-cols-2 sm:grid-cols-4` compactos (`p-3`, sem a frase de apoio, cerca de 72 px de altura); busca, situação, ordenação e grade/lista na mesma linha; etiquetas numa linha própria de 24 px. KitLibraryPage.tsx está no teto de linhas (813) e não pode crescer
* Arquivos: `src/components/kit-library/KitLibraryStats.tsx`, `src/pages/kit-builder/KitLibraryPage.tsx`
* Aceite: a 1366×768 o primeiro kit começa em y ≤ 500 (hoje 684); a 375 os 4 indicadores ocupam ≤ 170px (hoje ~428)
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E094 — Subir a tabela de usuários para a primeira tela

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: A primeira linha da tabela só começa em y=726 de 768: 0 usuários visíveis. Antes vêm aviso técnico de 90px, 5 cartões de 112px, abas e um segundo título. (/admin/usuarios)
* Usuário percebe: A lista de usuários aparece ao abrir a tela.
* Evidência: `src/pages/admin/AdminUsuariosPage.tsx:153` · `src/components/admin/DevAccessAuditAlert.tsx:40` · `src/components/admin/users/UserStatsCards.tsx:20` · `src/pages/admin/AdminUsuariosPage.tsx:207` — 0 linhas visíveis em 1366×768 (meta: 5 ou mais)
* Mudança: DevAccessAuditAlert: sem problema de acesso, não mostrar nada (`if (!hasMismatch) return null`) e apagar o bloco verde 'RBAC do dev validado' e o estado 'Ocultar'; o aviso vermelho não muda. UserStatsCards: cada cartão vira uma linha só, `CardContent className="flex items-center justify-between gap-2 p-4"`, com o rótulo em text-body à esquerda e o número em text-metric à direita (cerca de 66px); tirar CardHeader, CardTitle e ícone. AdminUsuariosPage: apagar CardTitle e CardDescription da aba Usuários; no CardHeader, `flex flex-row flex-wrap items-center justify-between gap-2 p-4`, a busca (`w-72`) à esquerda e os três botões à direita; CardContent com `p-4 pt-0`. UserTable: linhas com `h-14`; botões com os tamanhos de E074
* Arquivos: `src/pages/admin/AdminUsuariosPage.tsx`, `src/components/admin/DevAccessAuditAlert.tsx`, `src/components/admin/users/UserStatsCards.tsx`, `src/components/admin/users/UserTable.tsx`
* Aceite: Em 1366×768 com 24 usuários, 5 ou mais linhas da tabela visíveis sem rolar
* Impacto: A · Esforço: M · Risco: B
* Depende de: E050, E072, E074, E075
* Status: [ ]

#### E095 — Abrir o orçamento novo sem tudo em vermelho

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Antes de qualquer digitação a tela já mostra 2 cartões e 4 campos com borda vermelha, 2 avisos e um selo '7'; Criar e Salvar Rascunho ficam desligados e o motivo só aparece ao clicar no triângulo. (/orcamentos/novo e /orcamentos/:id/editar)
* Usuário percebe: O orçamento novo abre limpo e diz, embaixo dos botões, o que falta preencher; o vermelho só aparece quando você pede para ver as pendências.
* Evidência: `src/pages/quotes/QuoteBuilderPage.tsx:246` · `src/pages/quotes/QuoteBuilderPage.tsx:379` · `src/components/quotes/QuoteBuilderSummaryColumn.tsx:419` · `src/components/quotes/QuoteBuilderSummaryColumn.tsx:446` — 6 contornos vermelhos + 2 avisos em 0 interações
* Mudança: 1) QuoteBuilderPage: `const [showErrors, setShowErrors] = useState(false)` e `const visibleErrors = showErrors ? s.validationErrors : []`; bordas, textos e avisos vermelhos passam a usar `visibleErrors`; só o '*' dos rótulos continua com `s.validationErrors`, na cor do rótulo. 2) Passar `showErrors` e `onShowErrors` (opcionais) ao QuoteBuilderSummaryColumn e ao QuoteMissingFieldsPopover: antes do clique, o botão de pendências fica neutro (`border-border text-muted-foreground`, número com `bg-muted text-foreground`); ao abrir, chama `onShowErrors` e tudo fica vermelho como hoje. 3) Sob os botões, novo `QuoteMissingFieldsHint` em text-caption text-muted-foreground: 'Faltam 7 campos: empresa, contato, forma de pagamento…' ('Falta 1 campo: …' quando for um só), com a lista de `getMissingFieldLabels`. Criar e Salvar Rascunho continuam desligados como hoje. Os dois arquivos estão no teto de linhas: antes, mover sem alterar o título 'Condições' com o botão de recolher (QuoteBuilderPage:281-302) para `QuoteConditionsHeader.tsx` e o botão Salvar Rascunho com a dica para `QuoteSaveDraftButton.tsx`. Refazer a imagem de referência 'quote-action-row-invalid'
* Arquivos: `src/pages/quotes/QuoteBuilderPage.tsx`, `src/components/quotes/QuoteBuilderSummaryColumn.tsx`, `src/components/quotes/QuoteMissingFieldsPopover.tsx`, `src/components/quotes/QuoteMissingFieldsHint.tsx` (novo), `src/components/quotes/QuoteConditionsHeader.tsx` (novo), `src/components/quotes/QuoteSaveDraftButton.tsx` (novo), `e2e/quotes/quote-missing-fields-popover.spec.ts`
* Aceite: Ao abrir /orcamentos/novo sem interagir, `document.querySelectorAll('.border-destructive, .border-destructive\\/50, .border-destructive\\/40').length` = 0 e o texto 'Faltam 7 campos' aparece sob os botões; ao clicar no botão de pendências, as bordas vermelhas aparecem; QuoteBuilderPage.tsx não passa de 789 linhas e QuoteBuilderSummaryColumn.tsx de 520
* Impacto: A · Esforço: M · Risco: M
* Depende de: E050
* Status: [ ]

#### E096 — Trazer título e valor total do orçamento para o topo

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: A linha do tempo e a faixa de validade vêm antes do título, que fica em y≈273 com 16px; o Total não aparece na primeira tela e a tabela de itens só começa em y≈646. (/orcamentos/:id)
* Usuário percebe: O valor do orçamento aparece assim que ele abre.
* Evidência: `src/pages/quotes/QuoteViewPage.tsx:144` · `src/pages/quotes/QuoteViewPage.tsx:170` · `src/pages/quotes/QuoteViewPage.tsx:313` — título em y=273; total fora da 1ª dobra
* Mudança: Criar `src/components/quotes/QuoteViewHeading.tsx` com o que hoje é o lado esquerdo da linha do título (botão Voltar, h1, selo e data) e, ao lado, 'Total' em text-caption sobre o valor em text-metric, usando `quote.total` (o mesmo total gravado do orçamento) e formatCurrency; h1 `text-base` → `text-page`. Em QuoteViewPage, nova ordem: linha do título com os botões, QuoteValidityBanner, QuoteStatusTimeline; o QuoteValidityBanner continua escrito em QuoteViewPage. Repetir a ordem em QuoteViewOrderHarness.tsx e, no teste, exigir o título antes da linha do tempo; refazer as imagens de referência
* Arquivos: `src/components/quotes/QuoteViewHeading.tsx` (novo), `src/pages/quotes/QuoteViewPage.tsx`, `src/pages/__visual/QuoteViewOrderHarness.tsx`, `e2e/quotes/quote-view-timeline-order.spec.ts`
* Aceite: A 1366×768, h1 em y ≤ 160 (hoje 273) e o total do orçamento visível sem rolar, igual ao total do fim da página; QuoteViewPage.tsx não passa de 545 linhas; `src/tests/orphan-mounts.test.ts` passa
* Impacto: A · Esforço: M · Risco: B
* Depende de: E050
* Status: [ ]

#### E097 — Compactar o item do carrinho em lista

* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Cada item ocupa 324px de altura para 5 dados: foto de 224px, 'Unitário' em 8px, subtotal longe da quantidade (~660px a 1366 e ~1.100px a 1920) e observação sempre aberta; cabe 1 item na tela a 1366. (/carrinhos/:cartId)
* Usuário percebe: Um carrinho de três produtos cabe em uma tela.
* Evidência: `src/components/cart/SortableCartItem.tsx:168` · `src/components/cart/SortableCartItem.tsx:78` · `src/components/cart/SortableCartItem.tsx:358` · `src/components/cart/CartUtilComponents.tsx:77` — 324px por item; 1 item visível
* Mudança: Só no modo lista (`isRow`); o modo grade não muda. Foto: `sm:w-40 md:w-48 lg:w-56` → `sm:w-24` (96px), mantendo `h-40` no celular; esconder nela o botão 'Ver Produto' (a foto e o nome já abrem o produto) e levar os selos de cor e de estoque para baixo do nome. Corpo: `p-3` e, a partir de xl (1280px), `xl:grid xl:grid-cols-[minmax(0,1fr)_7rem_8.5rem_8rem] xl:items-center xl:gap-x-4`: código, nome (sem altura mínima) e selos; preço unitário com 'Atacado'; quantidade; subtotal à direita. Embaixo, na largura toda (`xl:col-span-4`), a observação: começa sempre fechada no modo lista; com texto, o botão mostra a própria observação cortada em 1 linha, em text-caption e sem maiúsculas; sem texto, 'Adicionar observação'. Mover o bloco da observação para `CartItemNotes.tsx`, porque o arquivo está no teto de linhas. Manter todos os data-testid. No teste, trocar as larguras antigas por `sm:w-24` e o seletor do corpo
* Arquivos: `src/components/cart/SortableCartItem.tsx`, `src/components/cart/CartItemNotes.tsx` (novo), `src/components/cart/__tests__/SortableCartItemVariant.test.tsx`
* Aceite: A 1366×768, ≥ 3 itens completos visíveis em /carrinhos/:cartId no modo lista (hoje 1), cada um com até 130px; SortableCartItem.tsx não passa de 544 linhas; os testes SortableCartItemVariant e SortableCartItemExcellence passam
* Impacto: A · Esforço: M · Risco: M
* Depende de: E015, E050, E058
* Status: [ ]

#### E098 — Deixar o nome do kit em até duas linhas no cartão

* Onda: 6 Demais telas
* Tipo: Correção
* Problema: O nome do kit é cortado em uma linha só ("Garrafa Tér…") e não há dica com o nome completo. Mesmo depois de a letra voltar a 16px (hoje sai com 36px), um nome longo não cabe nos cerca de 224px do cartão em 1366. (/admin/kit-templates)
* Usuário percebe: O nome do kit aparece inteiro no cartão.
* Evidência: `src/pages/admin/KitTemplatesAdminPage.tsx:176` — 24 cartões; nomes cortados nos 6 visíveis em 1366
* Mudança: h3 "truncate font-display font-semibold" → "line-clamp-2 text-card-title" (16/24 600) com title={t.name}
* Arquivos: `src/pages/admin/KitTemplatesAdminPage.tsx`
* Aceite: Em 1366, nome do kit com 16px e nenhum nome de até 40 caracteres cortado
* Impacto: A · Esforço: P · Risco: B
* Depende de: E050, E057
* Status: [ ]

#### E099 — Limpar a linha do cliente: selo repetido, ponto solto e CNPJ cortado

* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: Todas as linhas trazem o selo "Cliente" (a lista já só tem clientes), as empresas sem cidade começam com "·" solto e, no celular, o CNPJ é cortado em "12." quando a empresa tem cidade. (/clientes)
* Usuário percebe: O nome da empresa ganha espaço e o CNPJ aparece inteiro.
* Evidência: `src/components/clients/ClientCard.tsx:57` · `src/components/clients/ClientCard.tsx:64` · `src/components/clients/ClientCard.tsx:70` — 1 selo repetido por linha; ponto solto em toda empresa sem cidade; CNPJ cortado em 375 nas empresas com cidade
* Mudança: Sobre a linha criada em E091: retirar o selo "Cliente" (Fornecedor e Transportadora ficam); entre 640 e 1023px, cidade e CNPJ na linha sob o nome, com "·" só quando houver os dois; abaixo de 640px, cidade e CNPJ em 2 linhas de text-caption, sem "·" (a linha pode passar de 56px); nome com `title={name}`
* Arquivos: `src/components/clients/ClientCard.tsx`
* Aceite: Em 375px o CNPJ aparece com 18 caracteres e nenhuma linha começa com "·"
* Impacto: M · Esforço: P · Risco: B
* Depende de: E050, E091
* Status: [ ]

#### E100 — Tirar os cartões que repetem as abas em Follow-ups

* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: Atrasados, A fazer e Concluídos aparecem em 3 cartões de 95px e, logo abaixo, nas 3 abas com os mesmos números; a 375px os cartões empilham ~312px e o primeiro follow-up só surge em y≈660. (/orcamentos/follow-ups)
* Usuário percebe: Os números aparecem uma vez e a lista sobe.
* Evidência: `src/pages/quotes/FollowUpsPage.tsx:191` · `src/pages/quotes/FollowUpsPage.tsx:195` · `src/pages/quotes/FollowUpsPage.tsx:225` — 3 números repetidos; 95px (1366) e 312px (375)
* Mudança: Remover a grade de cartões (:191-216) e os imports que sobrarem (CardHeader, CardTitle, CardDescription). Em cada aba, o número passa a ser um `<span data-testid="kpi-atrasados">` (e `kpi-a-fazer`, `kpi-concluidos`) dentro dos parênteses que já existem. O número de Atrasados recebe `text-warning` só quando for maior que 0 e a aba não estiver aberta (a aba aberta tem fundo azul); os outros dois números seguem a cor da aba
* Arquivos: `src/pages/quotes/FollowUpsPage.tsx`
* Aceite: A 375, primeiro [data-testid=follow-up-card] em y ≤ 360 (hoje ~660) e npx vitest run src/pages/quotes/__tests__/FollowUpsPage.test.tsx passa
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E101 — Dizer quando a lista de clientes está incompleta

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: O texto diz "200 clientes cadastrados", mas 200 é o máximo que a tela pede ao CRM, não o total; ao filtrar, o número continua o mesmo, e durante a carga aparece "0 clientes cadastrados". (/clientes)
* Usuário percebe: A pessoa sabe quando a lista não mostra todos os clientes.
* Evidência: `src/pages/clients/ClientsPage.tsx:109` · `src/hooks/crm/useCrmCompanies.ts:53` — limite fixo de 200; 0 indicação de resultado filtrado
* Mudança: Trocar a frase única (:109) por quatro casos, nesta ordem: carregando → "Carregando clientes…"; com texto na busca → "{filtrados} de {carregados} clientes carregados"; com 200 ou mais carregados → "Mostrando os 200 primeiros clientes, por razão social"; nos demais → "N clientes cadastrados", como hoje. O caso de erro continua igual. O 200 vira uma constante exportada em useCrmCompanies.ts, usada na consulta e na tela
* Arquivos: `src/pages/clients/ClientsPage.tsx`, `src/hooks/crm/useCrmCompanies.ts`
* Aceite: Com 200 registros, a tela não exibe "200 clientes cadastrados"; digitando na busca, o contador muda; durante a carga não aparece "0 clientes cadastrados"
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E102 — Explicar a falha do CRM sem termo técnico e sem dizer que o cliente não existe

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: A lista mostra "CRM DB error: Operação não pôde ser concluída…"; no detalhe, qualquer falha vira "Cliente não encontrado.", sem botão de voltar ou tentar de novo. (/clientes, /clientes/:id)
* Usuário percebe: A pessoa entende que faltou conexão e pode tentar de novo.
* Evidência: `src/pages/clients/ClientsPage.tsx:202` · `src/pages/clients/ClientsPage.tsx:206` · `src/pages/clients/ClientDetailPage.tsx:13` · `src/pages/clients/ClientDetailPage.tsx:30` — 2 telas com mensagem errada
* Mudança: Lista: o título do cartão de erro vira "Não foi possível carregar os clientes" e o texto abaixo vira sempre "Verifique sua conexão e tente novamente." (sai error.message e a variável error); o botão já existe e fica igual. Detalhe: ler isError e refetch de useCrmCompany e, antes do teste `!client`, mostrar um Card com "Não foi possível carregar este cliente", o mesmo texto e os botões "Tentar novamente" (refetch) e "Voltar para Clientes" (/clientes). "Cliente não encontrado." continua só para resposta vazia e ganha o botão "Voltar para Clientes"
* Arquivos: `src/pages/clients/ClientDetailPage.tsx`, `src/pages/clients/ClientsPage.tsx`
* Aceite: `grep -cE "error\.message|empresas do CRM" src/pages/clients/ClientsPage.tsx` → 0 (hoje 2); com o CRM fora do ar, /clientes/:id mostra "Tentar novamente" e não "Cliente não encontrado."
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E103 — Tornar visível o interruptor desligado

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: O trilho desligado é bg-muted (44,44,48) e a bolinha é bg-background (14,14,16): 1,39:1 entre eles
* Usuário percebe: Dá para ver quando a opção está desligada.
* Evidência: `src/components/ui/switch.tsx:12` · `src/components/ui/switch.tsx:20` — 109 usos em 77 arquivos; mínimo exigido 3:1 · NÃO VERIFICADO VISUALMENTE
* Mudança: No trilho: `data-[state=unchecked]:bg-muted` → `data-[state=unchecked]:bg-input-border` (cor criada por E052) e remover `active:scale-90`. Na bolinha: `bg-background` → `bg-primary-foreground` e remover `data-[state=checked]:scale-110` e `data-[state=unchecked]:scale-100`. Nada mais muda, inclusive a área de toque feita por E031
* Arquivos: `src/components/ui/switch.tsx`
* Aceite: `grep -cE 'unchecked\]:bg-muted|bg-background shadow-lg|scale-' src/components/ui/switch.tsx` → 0 (hoje 2); em qualquer tela com chave, o trilho desligado se distingue do cartão e da bolinha
* Impacto: A · Esforço: P · Risco: B
* Depende de: E052
* Status: [ ]

#### E104 — Não dizer "nenhuma proposta" enquanto ainda está carregando

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: Os blocos de propostas, de clientes e de descontos mostram "Nenhum(a) … com os filtros atuais." durante o carregamento, e falha de conexão cai no mesmo texto ou no sumiço do bloco. (/dashboard)
* Usuário percebe: Durante a carga, o painel mostra que está carregando; se falhar, mostra o erro com um botão para tentar novamente.
* Evidência: `src/components/dashboard/MyRecentQuotesWidget.tsx:116` · `src/components/dashboard/MyRecentQuotesWidget.tsx:88` · `src/components/dashboard/MyClientsWidget.tsx:227` · `src/components/dashboard/MyClientsWidget.tsx:198` · `src/components/dashboard/MyDiscountRequestsWidget.tsx:252` · `src/components/dashboard/MyDiscountRequestsWidget.tsx:199` — 3 blocos sem aviso de carregamento e sem aviso de erro · NÃO VERIFICADO VISUALMENTE
* Mudança: Nos três blocos, ler também isError e refetch de useInfiniteQuery. A linha que esconde o bloco vazio passa a `if (!isLoading && !isError && lista.length === 0) return null`. Dentro do bloco: isLoading → 5 linhas `<Skeleton className="h-12 w-full" />`; isError sem dados → "Não foi possível carregar" + `<Button variant="outline" size="sm">` "Tentar novamente" (refetch); a frase "Nenhum(a) … com os filtros atuais." só depois da resposta
* Arquivos: `src/components/dashboard/MyClientsWidget.tsx`, `src/components/dashboard/MyDiscountRequestsWidget.tsx`, `src/components/dashboard/MyRecentQuotesWidget.tsx`
* Aceite: Com a rede lenta, "Nenhuma proposta encontrada", "Nenhum cliente encontrado" e "Nenhuma solicitação encontrada" não aparecem antes da resposta; com a consulta falhando, os três blocos continuam na tela com "Tentar novamente"
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E105 — Mostrar carregamento em Favoritos em vez de "Comece a salvar"

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: O hook devolve isLoading, mas a página não o usa, e a falha nem é devolvida: enquanto a lista carrega (ou se falhar) aparece "0 itens" e o convite de primeira vez. (/favoritos)
* Usuário percebe: Quem já tem favoritos vê que a lista está carregando, e não uma lista vazia.
* Evidência: `src/pages/products/FavoritesPage.tsx:149` · `src/pages/products/FavoritesPage.tsx:865` · `src/hooks/favorites/useEnrichedFavoriteItems.ts:17` · `src/hooks/favorites/useFavoriteLists.ts:431` · `src/components/common/EmptyState.tsx:191` — 0 usos de isLoading/isError na página
* Mudança: Em useFavoriteLists.ts, no retorno de useFavoriteListItems, trocar a linha `refetch: itemsQuery.refetch` por `itemsQuery` (o único consumidor é useEnrichedFavoriteItems). Em useEnrichedFavoriteItems, devolver `refetch` e um campo `status`: "loading" quando a consulta de itens carrega, ou quando há itens, nenhum produto foi encontrado ainda e o ProductsContext está com isLoading; "error" quando a consulta falhou sem dados, ou quando há itens, nenhum produto e o ProductsContext tem fetchError; "ready" nos demais casos. Criar FavoritesLoadState.tsx, que substitui o bloco `<FavoritesEmptyStateSmart>` da linha 865: mostra `<ProductGridSkeleton count={8} />` se status for "loading" ou se as listas ainda carregam (isLoading de useFavoriteLists) sem lista escolhida; `EmptyState variant="error"` com o título "Não foi possível carregar seus favoritos" e um `<Button>` "Tentar novamente" em children se status for "error" ou se as listas falharam; e o FavoritesEmptyStateSmart de hoje nos demais casos. No cabeçalho (:466) o número vira "…" enquanto carrega. As duas telas no teto de linhas não podem crescer. Em EmptyState.tsx, com `variant="error"`, o botão da propriedade `action` usa o ícone RefreshCw no lugar do Plus, para as próximas telas de erro
* Arquivos: `src/pages/products/FavoritesPage.tsx`, `src/components/favorites/FavoritesLoadState.tsx` (novo), `src/hooks/favorites/useEnrichedFavoriteItems.ts`, `src/hooks/favorites/useFavoriteLists.ts`, `src/components/common/EmptyState.tsx`
* Aceite: Com a resposta atrasada, /favoritos mostra 8 esqueletos e nem "Comece a salvar seus favoritos" nem "0 itens"; com a consulta falhando, mostra "Tentar novamente"; node scripts/check-file-size-baseline.mjs passa
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E106 — Avisar quando a busca por preço falha

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: A tela só recebe "carregando" da consulta de produtos; se ela falhar, a lista vira [] e aparece "Nenhum produto encontrado". (/busca-preco)
* Usuário percebe: Erro de conexão aparece como erro, e não como falta de produto.
* Evidência: `src/pages/advanced-price-search/useAdvancedPriceSearch.ts:73` · `src/pages/tools/AdvancedPriceSearchPage.tsx:397` · `src/pages/tools/AdvancedPriceSearchPage.tsx:350` — 0 usos de isError na tela · NÃO VERIFICADO VISUALMENTE
* Mudança: No hook, incluir isError e refetch da consulta de produtos e devolvê-los. Na página, quando isError e a busca foi feita: mostrar `EmptyState variant="error"` com o título "Não foi possível buscar os produtos" e, em children, um `<Button variant="outline">` "Tentar novamente" (ícone RefreshCw) que chama refetch, no lugar do cartão "Nenhum produto encontrado"; e trocar a linha "0 produtos encontrados" por texto vazio. Não usar a prop `action`, que desenha um "+"
* Arquivos: `src/pages/advanced-price-search/useAdvancedPriceSearch.ts`, `src/pages/tools/AdvancedPriceSearchPage.tsx`
* Aceite: Com a consulta de produtos falhando, a tela mostra "Tentar novamente" e não mostra "Nenhum produto encontrado" nem "0 produtos encontrados"
* Impacto: A · Esforço: P · Risco: B
* Depende de: E105
* Status: [ ]

#### E107 — Separar "falhou ao carregar", "nada encontrado" e "ainda sem mockups" no histórico

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: A consulta só usa data e isLoading; erro de rede, busca sem resultado e lista vazia caem na mesma frase "Nenhum mockup gerado ainda", sem botão nenhum. (/mockups/historico)
* Usuário percebe: Falha de conexão, busca sem resultado e histórico vazio têm mensagens diferentes.
* Evidência: `src/pages/mockups/MockupHistoryPage.tsx:64` · `src/pages/mockups/MockupHistoryPage.tsx:225` — 3 situações com 1 mensagem; 0 ações
* Mudança: Ler isError da consulta. No lugar da linha única da tabela (:225): se isError, "Não foi possível carregar os mockups" + botão "Tentar novamente" (refetch); se há busca sem resultado, "Nada encontrado para «termo»" + botão "Limpar busca" (limpa o campo e volta à página 1); se está vazio de verdade, manter "Nenhum mockup gerado ainda" + botão "Gerar primeiro mockup" → /mockup-generator. No teste e2e, linha 96, esperar "Nada encontrado para"
* Arquivos: `src/pages/mockups/MockupHistoryPage.tsx`, `e2e/flows/mockup-history-flow.spec.ts`
* Aceite: com a rede bloqueada a tela mostra "Tentar novamente" e não mostra "Nenhum mockup gerado ainda"; buscando um termo inexistente mostra "Nada encontrado para" e "Limpar busca"; npx vitest run src/pages/mockups/__tests__/MockupHistoryPage.test.tsx tests/pages/MockupHistoryPage.test.tsx passa
* Impacto: A · Esforço: P · Risco: B
* Depende de: E105
* Status: [ ]

#### E108 — Parar de mostrar erro e lista vazia ao mesmo tempo em Orçamentos

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: Na falha, a tela exibe a faixa 'Módulo de orçamentos indisponível', sem botão de tentar de novo, e logo abaixo 'Nenhum orçamento encontrado. Crie seu primeiro orçamento'. (/orcamentos)
* Usuário percebe: A tela mostra só o erro, com o botão de tentar de novo.
* Evidência: `src/pages/quotes/QuotesListPage.tsx:238` · `src/pages/quotes/QuotesListPage.tsx:243` · `src/pages/quotes/QuotesListPage.tsx:301` · `src/components/quotes/QuotesConfigurableList.tsx:594` — 2 mensagens que se contradizem · NÃO VERIFICADO VISUALMENTE
* Mudança: Remover a faixa de erro (:238-249) e o import AlertTriangle. Com error e `quotes.length === 0`: no lugar do EmptyState de hoje, `EmptyState variant="error"` com título "Não foi possível carregar os orçamentos", descrição "Verifique sua conexão e tente novamente." e um `<Button>` "Tentar novamente" (RefreshCw) em children, que chama `fetchQuotes()`. Com orçamentos já carregados não muda nada: a lista já mostra o próprio aviso com botão no rodapé. No teste, o caso "banner de erro" passa a esperar o título novo e a ausência de "falha xpto"
* Arquivos: `src/pages/quotes/QuotesListPage.tsx`, `src/pages/quotes/__tests__/QuotesListPage.render.test.tsx`
* Aceite: Com a consulta de orçamentos em erro, "Crie seu primeiro orçamento" não aparece e há um só botão "Tentar novamente"; `grep -c "Módulo de orçamentos indisponível" src/pages/quotes/QuotesListPage.tsx` → 0 (hoje 1); npx vitest run src/pages/quotes/__tests__/QuotesListPage.render.test.tsx passa
* Impacto: A · Esforço: P · Risco: B
* Depende de: E105
* Status: [ ]

#### E109 — Não dizer "Nenhum produto encontrado" enquanto o Match carrega ou falha

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: A lista não recebe isLoading e a página ignora o erro da consulta: na carga a lista diz "Nenhum produto encontrado" ao lado de "Carregando catálogo…"; em falha, diz o mesmo ao lado de "Selecione um produto". (/match)
* Usuário percebe: A tela diferencia "carregando", "sem conexão" e "não encontrei".
* Evidência: `src/pages/products/product-match/ProductSearchPanel.tsx:97` · `src/pages/products/ProductMatchPage.tsx:31` — 2 estados errados (carga e erro)
* Mudança: passar isLoading/isError ao painel: 6 linhas de esqueleto na carga; em erro, EmptyState variant="error" com "Tentar novamente"; vazio só com consulta concluída
* Arquivos: `src/pages/products/ProductMatchPage.tsx`, `src/pages/products/product-match/ProductSearchPanel.tsx`
* Aceite: com a rede lenta a lista mostra esqueleto; com a rede bloqueada mostra "Tentar novamente"
* Impacto: A · Esforço: P · Risco: B
* Depende de: E105
* Status: [ ]

#### E110 — Mostrar erro quando o orçamento em edição não carrega

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: Se a leitura falha ou o orçamento não existe, fetchQuote devolve null e a tela abre um formulário vazio 'Editar Rascunho', com campos em vermelho e botão Salvar; o único aviso é um toast que some. (/orcamentos/:id/editar)
* Usuário percebe: Se o orçamento não carregar, aparece um aviso com "Tentar novamente", e não um formulário vazio.
* Evidência: `src/hooks/quotes/useQuotes.ts:204` · `src/hooks/quotes/useQuoteBuilderState.ts:309` · `src/hooks/quotes/useQuoteBuilderState.ts:316` · `src/hooks/quotes/useQuoteBuilderState.ts:346` · `src/pages/quotes/QuoteBuilderPage.tsx:99` · `src/pages/quotes/quote-view/QuoteUnavailableState.tsx:10` — 0 estados de erro no editor
* Mudança: 1) Extrair o efeito que carrega o orçamento (useQuoteBuilderState.ts:307-357) e o estado loadingQuote para useLoadExistingQuote.ts, que recebe quoteId, fetchQuote e um onLoaded (a chamada atual de applyLoadedQuote) e devolve loadingQuote, quoteLoadError (boolean) e reloadQuote. Se fetchQuote devolver null ou falhar, quoteLoadError fica verdadeiro. fetchQuote em useQuotes.ts não muda. 2) O hook do editor repassa quoteLoadError e reloadQuote. 3) Criar QuoteBuilderBootState.tsx: mostra QuoteUnavailableState (já usado em QuoteViewPage) quando há erro, com error="Verifique sua conexão. Se o orçamento foi excluído, volte para a lista.", onRetry e onBack para /orcamentos; senão, mostra o QuoteBuilderSkeleton. 4) Em QuoteBuilderPage.tsx:99, `if (s.loadingQuote || s.quoteLoadError)` devolve esse componente, que entra no lugar do import do QuoteBuilderSkeleton. Os dois arquivos no teto não podem crescer
* Arquivos: `src/hooks/quotes/useLoadExistingQuote.ts` (novo), `src/hooks/quotes/useQuoteBuilderState.ts`, `src/pages/quotes/components/QuoteBuilderBootState.tsx` (novo), `src/pages/quotes/QuoteBuilderPage.tsx`
* Aceite: Com a leitura do orçamento falhando, /orcamentos/:id/editar mostra "Tentar novamente" e nenhum campo editável, e o botão repete a leitura; npx vitest run src/hooks/__tests__/useQuoteBuilderState.amountClamp.test.tsx src/hooks/__tests__/useQuoteBuilderState.overwrite.test.tsx passa; node scripts/check-file-size-baseline.mjs passa
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

#### E111 — Pedir confirmação com nomes e papel antes de executar a troca de papéis em lote

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: "Executar lote" fica a 8px de "Dry-run" e aplica na hora, inclusive "Substituir todos" (apaga todos os papéis da pessoa): 0 diálogos de confirmação; o retorno diz só "Batch 1a2b3c4d… registrado". (/admin/seguranca/migracao-papeis)
* Usuário percebe: Mudar o acesso de várias pessoas pede confirmação, com os nomes.
* Evidência: `src/components/admin/security/role-migration/RoleMigrationPanel.tsx:393` · `src/components/admin/security/role-migration/RoleMigrationPanel.tsx:72` · `src/components/admin/security/role-migration/RoleMigrationPanel.tsx:196` — 0 perguntas de confirmação; 1 clique altera o acesso de todas as pessoas marcadas
* Mudança: Criar RoleMigrationConfirmDialog.tsx com o botão "Executar lote" (:393-400) e o ConfirmDialog de src/components/ui/ConfirmDialog.tsx. O clique roda primeiro as validações de hoje (seleção, rótulo, justificativa); se passarem, abre a pergunta; só o onConfirm grava. Título por operação: adicionar "Adicionar o papel {papel} a {n} pessoas?"; remover "Remover o papel {papel} de {n} pessoas?"; substituir "Trocar todos os papéis de {n} pessoas por {papel}?". {papel} = getRoleLabel (src/lib/roles.ts) seguido do código entre parênteses, porque admin, manager e supervisor têm o mesmo nome. impactPreview: título "Pessoas afetadas" e até 20 nomes (nome completo, ou e-mail se não houver), com "e mais N" no fim. variant="destructive" em remover e substituir, "warning" em adicionar. O aviso final troca "Batch 1a2b3c4d… registrado." por "{n} pessoas · {papel}". "Dry-run" continua sem pergunta. O painel não pode passar de 537 linhas
* Arquivos: `src/components/admin/security/role-migration/RoleMigrationPanel.tsx`, `src/components/admin/security/role-migration/RoleMigrationConfirmDialog.tsx` (novo)
* Aceite: `grep -rl 'ui/ConfirmDialog' src/components/admin/security/role-migration | wc -l` → 1 (hoje 0); "Executar lote" só grava depois da confirmação, e cancelar mantém a seleção; node scripts/check-file-size-baseline.mjs passa
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E112 — Dar saída ao cliente quando o link falha ou expira

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: Em /aprovar e /aprovacao a mensagem fica colada no topo (y=116–212) com o resto da tela vazio e sem botão; em queda de internet nenhuma das 3 telas tem "Tentar novamente", e a revista diz que "o link expirou" mesmo quando foi a conexão que falhou. (/aprovar/:token, /aprovacao/:token, /revista-publica/:token)
* Usuário percebe: Se o link falhar, o cliente sabe o que fazer.
* Evidência: `src/pages/public/QuoteApprovalPage.tsx:276` · `src/pages/quotes/PublicQuoteApprovalPage.tsx:68` · `src/pages/quotes/PublicQuoteApprovalPage.tsx:49` · `src/pages/magazine/PublicMagazineView.tsx:396` · `src/services/magazineService.ts:403` — 3 telas sem botão; 2 com a mensagem no topo; ~85% da tela vazia em 1366
* Mudança: Em /aprovar e /aprovacao: bloco no meio da tela (`flex min-h-dvh items-center justify-center`, `max-w-md`), ícone de 24 px, título em `text-section`, texto em `text-body`. Nas três telas, em falha de conexão: "Não foi possível carregar. Verifique sua internet." e botão "Tentar novamente", sem mensagem técnica. `magazineService` passa a lançar o erro de rede ou servidor em vez de devolver nulo, e a revista só diz que o link expirou quando a resposta vier vazia. PublicMagazineView.tsx (652 linhas) e magazineService.ts (848) estão no teto da trava de tamanho e não podem crescer: a tela de falha vai para `src/pages/magazine/components/PublicLinkError.tsx`, usada pelas três
* Arquivos: `src/pages/magazine/components/PublicLinkError.tsx` (novo), `src/pages/magazine/PublicMagazineView.tsx`, `src/pages/public/QuoteApprovalPage.tsx`, `src/pages/quotes/PublicQuoteApprovalPage.tsx`, `src/services/magazineService.ts`
* Aceite: Com a página já aberta e só a consulta dos dados falhando (requisição abortada), as 3 telas mostram "Tentar novamente"; em /aprovar e /aprovacao o bloco fica centralizado na altura (±40px)
* Impacto: A · Esforço: M · Risco: B
* Depende de: E050
* Status: [ ]

#### E113 — Diferenciar erro de carregamento de lista vazia em Carrinhos

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: A consulta lança erro, mas o contexto só repassa carts e isLoading: numa falha de rede, /carrinhos mostra "Nenhum carrinho aberto" e convida a criar um novo, e /carrinhos/:cartId diz "Carrinho nao encontrado" e volta para a lista. (/carrinhos e /carrinhos/:cartId)
* Usuário percebe: Falha de conexão deixa de parecer "você não tem carrinhos".
* Evidência: `src/hooks/products/useSellerCarts.ts:87` · `src/hooks/products/useSellerCarts.ts:625` · `src/contexts/SellerCartContext.tsx:121` · `src/pages/products/CartsListPage.tsx:144` · `src/pages/products/CartsListPage.tsx:656` · `src/pages/products/SellerCartsPage.tsx:661` · `src/pages/products/seller-carts/useSellerCartsPage.ts:152` — 0 tratamentos de erro em 2 telas · NÃO VERIFICADO VISUALMENTE
* Mudança: 1) useSellerCarts.ts: trocar a linha `refetch: cartsQuery.refetch` (sem uso) por `retryLoad: cartsQuery.isError ? cartsQuery.refetch : null`. 2) SellerCartContext: repassar `retryLoad` (tipo, leitura, valor e dependências), apagando as linhas em branco repetidas antes de `interface SellerCartContextType` para compensar. 3) Criar CartsEmptyState.tsx, que lê retryLoad do contexto: se existir, mostra `EmptyState variant="error"` "Não foi possível carregar os carrinhos" com um `<Button>` "Tentar novamente" (RefreshCw) em children; senão, mostra o vazio de hoje da tela, escolhido pela prop `tela` ("lista" ou "carrinho"), com os mesmos textos, botão e data-testid. 4) CartsListPage (:656) e SellerCartsPage (:661) passam a usar esse componente. 5) useSellerCartsPage.ts:152: não procurar nem redirecionar quando retryLoad existir e carts estiver vazio. Nenhum dos 5 arquivos existentes pode passar do número de linhas de hoje
* Arquivos: `src/hooks/products/useSellerCarts.ts`, `src/contexts/SellerCartContext.tsx`, `src/components/cart/CartsEmptyState.tsx` (novo), `src/pages/products/CartsListPage.tsx`, `src/pages/products/SellerCartsPage.tsx`, `src/pages/products/seller-carts/useSellerCartsPage.ts`
* Aceite: Com a consulta seller_carts em erro, /carrinhos mostra "Tentar novamente" e não "Nenhum carrinho aberto"; /carrinhos/:cartId também mostra "Tentar novamente", sem o aviso "Carrinho nao encontrado" e sem trocar de endereço; node scripts/check-file-size-baseline.mjs passa
* Impacto: A · Esforço: M · Risco: M
* Depende de: E105
* Status: [ ]

#### E114 — Mostrar erro no próprio campo de formulário

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: Input, Textarea e Select não têm estilo para aria-invalid; só 19 de 653 inputs usam aria-invalid e 9 pintam a borda de vermelho na mão
* Usuário percebe: O campo com erro fica com a borda vermelha, mesmo durante a digitação.
* Evidência: `src/components/ui/input.tsx:38` · `src/components/ui/textarea.tsx:31` · `src/components/ui/select.tsx:23` · `src/components/admin/ramos-atividade/RamoFormDialog.tsx:136` — 0 de 3 componentes com estado de erro · NÃO VERIFICADO VISUALMENTE
* Mudança: Acrescentar à lista de classes, antes de `className`: em Input e Textarea, `aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/20`; no SelectTrigger, as mesmas com `focus:` no lugar de `focus-visible:`. Escrever `aria-[invalid=true]:`, porque `aria-invalid:` não existe na versão do Tailwind do projeto. As telas que pintam a borda na mão continuam como estão. Três campos precisam de ajuste para não ficarem vermelhos sem erro: em KitIdentificationCard.tsx:44, aria-invalid só depois que a pessoa sair do campo (estado ligado no onBlur); em QuoteBuilderSummaryDialogs.tsx:197, só quando houver texto e ele for menor que o mínimo; em QuoteBuilderSummaryPricing.tsx:164, somar `aria-[invalid=true]:border-amber-500/50 aria-[invalid=true]:focus-visible:border-amber-500/50 aria-[invalid=true]:focus-visible:ring-amber-500/30` às classes do desconto acima do limite
* Arquivos: `src/components/ui/input.tsx`, `src/components/ui/textarea.tsx`, `src/components/ui/select.tsx`, `src/components/kit-builder/kit-summary/KitIdentificationCard.tsx`, `src/components/quotes/QuoteBuilderSummaryDialogs.tsx`, `src/components/quotes/QuoteBuilderSummaryPricing.tsx`
* Aceite: `grep -lF 'aria-[invalid=true]:border-destructive' src/components/ui/input.tsx src/components/ui/textarea.tsx src/components/ui/select.tsx | wc -l` → 3 (hoje 0); no navegador, pôr aria-invalid="true" num campo deixa a borda vermelha, com e sem foco; abrir o resumo de um kit sem nome não mostra campo vermelho
* Impacto: M · Esforço: P · Risco: B
* Depende de: E052
* Status: [ ]

#### E115 — Pedir confirmação antes de limpar todos os itens do frete

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: "Limpar tudo" zera a lista de itens do frete com um clique, ao lado de "Adicionar produto", sem perguntar nem permitir desfazer. (/simulador-frete)
* Usuário percebe: Limpar a lista do frete pede confirmação.
* Evidência: `src/pages/freight/FreightSimulatorPage.tsx:242` · `src/pages/freight/FreightSimulatorPage.tsx:110` — 1 ação que apaga tudo sem perguntar · NÃO VERIFICADO VISUALMENTE
* Mudança: O botão "Limpar tudo" passa a abrir o ConfirmDialog de src/components/ui/ConfirmDialog.tsx com variant="destructive", título "Limpar todos os itens?", descrição "{n} itens serão removidos desta simulação." (singular quando for 1) e confirmLabel "Limpar tudo"; clearItems só roda no onConfirm. O rascunho do simulador fica com E128
* Arquivos: `src/pages/freight/FreightSimulatorPage.tsx`
* Aceite: clicar em "Limpar tudo" abre a pergunta com a quantidade; cancelar mantém os itens e confirmar esvazia a lista
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E116 — Desfazer a contradição entre técnica e tipo de preço

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: Com a técnica em "Sem personalização", a chave logo abaixo aparece ligada em "Com personalização" e bloqueada. (/busca-preco)
* Usuário percebe: A tela passa a dizer uma coisa só sobre o preço mostrado.
* Evidência: `src/pages/tools/AdvancedPriceSearchPage.tsx:255` · `src/pages/tools/AdvancedPriceSearchPage.tsx:262` — 1 par de controles contraditório no estado inicial
* Mudança: criar comPersonalizacao = technique !== "all" && priceType === "with_personalization" e usá-lo no rótulo, na descrição e na chave; com a chave bloqueada, mostrar "Escolha uma técnica para incluir a gravação"
* Arquivos: `src/pages/tools/AdvancedPriceSearchPage.tsx`
* Aceite: Com técnica "Sem personalização" a chave aparece desligada e o rótulo diz "Sem personalização"
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E117 — Mostrar erro com "Tentar novamente" nas telas de gestão em que a falha parece lista vazia

* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: 12 telas de gestão não têm aviso de erro na página: a falha vira "Nenhum usuário encontrado", "Nenhuma negação registrada", "Nenhum template cadastrado", números zerados, ou uma área em branco em Permissões e Papéis. (/admin/usuarios, /admin/usuarios/promover, /admin/limites-desconto, /admin/rls-denials, /admin/permissoes, /admin/roles, /admin/video-variantes, /admin/kit-templates, /admin/kit-templates/metricas, /admin/rate-limit, /admin/login-attempts, /admin/cloudflare-images)
* Usuário percebe: Falha de conexão nas telas de gestão aparece como falha, com botão para tentar novamente.
* Evidência: `src/pages/admin/AdminUsuariosPage.tsx:248` · `src/pages/admin/AdminPromoverUsuarioPage.tsx:168` · `src/pages/admin/SellerDiscountLimitsAdminPage.tsx:355` · `src/pages/admin/SellerDiscountLimitsAdminPage.tsx:407` · `src/pages/admin/RlsDenialsAdminPage.tsx:332` · `src/pages/admin/PermissionsPage.tsx:278` · `src/pages/admin/RolesPage.tsx:212` · `src/pages/admin/AdminVideoVariantsPage.tsx:236` — 12 telas sem aviso de erro; 0 usos de "Tentar novamente" nelas · NÃO VERIFICADO VISUALMENTE
* Mudança: Regra única: antes do ramo de lista vazia, se a leitura falhou e não há dados, mostrar `<EdgeFallback variant="error" title="Não foi possível carregar {o conteúdo da tela}" onRetry={…} className="min-h-0" />` (src/components/shared/EdgeFallback.tsx, que já traz o botão "Tentar novamente"); em tabela, dentro de uma linha com colSpan. De onde vem o erro: a) consultas useQuery (Limites de desconto, Negações, Variantes de vídeo, Métricas, Tentativas de login, Imagens): ler isError e refetch; em Limites e Métricas isso vale para as duas consultas de cada tela; b) Modelos de kit: devolver isError e refetch em useAdminKitTemplates; c) Usuários e Promover: guardar loadError em useUserManagement (ligar no catch de fetchUsers, desligar no início) e repetir com fetchUsers; d) Permissões, Papéis e Rate limit: novo estado loadError ligado no catch da leitura e repetir com a própria função. Em useLoginAttemptStats, lançar o erro das três contagens em vez de devolver 0. Em Tentativas de login, Rate limit, Imagens e Métricas, os números do topo mostram "—" quando a leitura falhou. SellerDiscountLimitsAdminPage (488 linhas) e AdminCloudflareImagesPage (493) não podem passar de 500: nelas, usar o mesmo elemento do vazio, trocando só o conteúdo
* Arquivos: `src/pages/admin/AdminUsuariosPage.tsx`, `src/pages/admin/AdminPromoverUsuarioPage.tsx`, `src/components/admin/users/useUserManagement.ts`, `src/pages/admin/SellerDiscountLimitsAdminPage.tsx`, `src/pages/admin/RlsDenialsAdminPage.tsx`, `src/pages/admin/PermissionsPage.tsx`, `src/pages/admin/RolesPage.tsx`, `src/pages/admin/AdminVideoVariantsPage.tsx`, `src/pages/admin/KitTemplatesAdminPage.tsx`, `src/hooks/admin/useAdminKitTemplates.ts`, `src/pages/admin/KitTemplatesMetricsPage.tsx`, `src/pages/system/RateLimitDashboardPage.tsx`, `src/pages/admin/AdminCloudflareImagesPage.tsx`, `src/pages/admin/AdminLoginAttemptsPage.tsx`, `src/hooks/auth/useLoginAttempts.ts`
* Aceite: `grep -l EdgeFallback src/pages/admin/{AdminUsuariosPage,AdminPromoverUsuarioPage,SellerDiscountLimitsAdminPage,RlsDenialsAdminPage,PermissionsPage,RolesPage,AdminVideoVariantsPage,KitTemplatesAdminPage,KitTemplatesMetricsPage,AdminCloudflareImagesPage,AdminLoginAttemptsPage}.tsx src/pages/system/RateLimitDashboardPage.tsx | wc -l` → 12 (hoje 0); com a consulta respondendo 500, as 12 telas mostram "Tentar novamente", nenhuma mostra a mensagem de vazio e nenhum número do topo mostra 0; node scripts/check-file-size-baseline.mjs passa
* Impacto: A · Esforço: G · Risco: B
* Depende de: E105
* Status: [ ]

#### E118 — Dar ao botão um estado de carregamento próprio

* Onda: 7 Estados e retorno
* Tipo: Padronização
* Problema: Button não tem loading: 253 botões em 214 arquivos montam o giro na mão e 243 deles não avisam o leitor de tela (sem aria-busy)
* Usuário percebe: Ao adicionar produtos ao carrinho ou salvar o orçamento, o botão troca o ícone pelo giro sem mudar de tamanho.
* Evidência: `src/components/ui/button.tsx:8` · `src/components/catalog/BulkAddToCartModal.tsx:186` · `src/components/quotes/QuoteBuilderSummaryColumn.tsx:434` — 253 giros manuais; 243 sem aria-busy (96,0%); 5 sem disabled · NÃO VERIFICADO VISUALMENTE
* Mudança: Em button.tsx, nova prop `loading?: boolean`. Quando true: `disabled`, `aria-busy="true"`, um `<Loader2 data-spinner className="animate-spin" aria-hidden />` antes do conteúdo e a classe `[&>svg:not([data-spinner])]:hidden`, que esconde o ícone normal (os dois têm 16px, então a largura não muda); o texto continua visível. Com asChild a prop é ignorada, porque o Slot aceita um filho só. Usar a prop em BulkAddToCartModal.tsx:186 (`loading={adding}`, sai o ramo "Adicionando...") e nos botões quote-request-approval-button e quote-save-final de QuoteBuilderSummaryColumn.tsx (`loading={quotesLoading}`, sai o ternário do Loader2). Os outros giros manuais ficam como estão; código novo usa a prop
* Arquivos: `src/components/ui/button.tsx`, `src/components/catalog/BulkAddToCartModal.tsx`, `src/components/quotes/QuoteBuilderSummaryColumn.tsx`
* Aceite: `grep -c 'aria-busy' src/components/ui/button.tsx` → 1 (hoje 0); `grep -c 'Loader2' src/components/catalog/BulkAddToCartModal.tsx` → 0; ao salvar um orçamento, o botão mostra o giro com a mesma largura; node scripts/check-file-size-baseline.mjs passa
* Impacto: M · Esforço: M · Risco: B
* Depende de: E074
* Status: [ ]

#### E119 — Usar o aviso oficial de "nada aqui" em vez de frase solta

* Onda: 7 Estados e retorno
* Tipo: Padronização
* Problema: 453 mensagens "Nenhum…/Sem…" em 342 arquivos são texto solto, cada uma com tamanho e espaço próprios; o componente oficial tem 27 usos em 17 arquivos
* Usuário percebe: Listas e cartões sem dados mostram a mensagem sempre do mesmo jeito, com ícone.
* Evidência: `src/pages/trends/TrendsCharts.tsx:111` · `src/components/system/MedallionPipelineCard.tsx:73` · `src/components/quotes/QuoteTemplatesList.tsx:208` · `src/pages/admin/AdminClientPerformancePage.tsx:405` · `src/components/common/EmptyState.tsx:215` — 27 de 480 no componente oficial (5,6%); esta etapa troca as 62 frases da forma mais comum
* Mudança: Trocar os 62 pontos achados pelo comando do Aceite, sem mudar nenhuma frase: a) bloco grande com título, texto e botão (ex.: QuoteTemplatesList.tsx:208, AdminTemplatesManager.tsx:205) → EmptyState com os mesmos title, description e action; b) frase em cartão, tabela ou painel → `<InlineEmptyState message="…" />`; em tabela, dentro do mesmo TableCell; c) frase em lista de opções ou janela pequena → InlineEmptyState com className="bg-transparent px-2 py-2". Se já houver ícone próprio acima da frase, passá-lo na prop `icon` e remover o antigo. Em AdminClientPerformancePage.tsx, apagar a função local EmptyState e usar InlineEmptyState. Frases fora do comando ficam como estão. Em arquivo no teto de linhas, compensar a linha do import removendo o ícone ou a div que sobrou
* Arquivos: `src/components/**/*.tsx`, `src/pages/**/*.tsx`
* Aceite: `grep -rnE '<(p|td|div|TableCell|h3)[^>]*>(Nenhum|Nenhuma) [^<{]*(encontrad|cadastrad|registrad|dispon)' src/components src/pages --include=*.tsx | wc -l` → deve dar 0 (hoje 62); npm test passa; node scripts/check-file-size-baseline.mjs passa
* Impacto: M · Esforço: G · Risco: B
* Depende de: —
* Status: [ ]

#### E120 — Padronizar a caixa de erro

* Onda: 7 Estados e retorno
* Tipo: Padronização
* Problema: 96 caixas de erro em 89 arquivos repetem borda e fundo vermelhos na mão, contra 32 usos do Alert destructive
* Usuário percebe: Os avisos de erro dentro dos cartões têm o mesmo formato e o mesmo botão.
* Evidência: `src/components/ai/AIChat.tsx:322` · `src/components/admin/freight/FreightReadinessReport.tsx:80` · `src/components/admin/ProductVisualSearchPanel.tsx:191` — 32 de 128 no componente (25,0%) · NÃO VERIFICADO VISUALMENTE
* Mudança: Usar só para falha dentro de cartão, painel ou diálogo; tela ou lista inteira continua com `EmptyState variant="error"` ou `EdgeFallback`. Criar src/components/common/ErrorState.tsx sobre `<Alert variant="destructive" className="bg-destructive/5">`: ícone AlertTriangle, `title`, `description` opcional e, se vier `onRetry`, botão outline sm "Tentar novamente" (RefreshCw); repassa className, data-testid e um `retryTestId`. Nos 80 pontos achados pelo comando do Aceite: a) falha ao carregar ou consultar → ErrorState, mantendo frase e data-testid de hoje, com onRetry quando o arquivo já tem refetch ou função de repetir; b) aviso que não é erro de carga (validação, "não pode ser desfeita", permissão bloqueada, expirado, motivo da rejeição) → `<Alert variant="destructive">` com o mesmo texto; c) quadros de número em vermelho (StockAlertDialogs, ProductCompositionAuditPanel:129, RestockForecastPanel:194) e as telas de erro geral (ErrorBoundary, EnhancedErrorBoundary) ficam como estão. O que E108 já removeu sai da conta. Atualizar os testes que procuram "Tentar novamente" nesses arquivos. Arquivo no teto de linhas não pode crescer
* Arquivos: `src/components/common/ErrorState.tsx` (novo), `src/components/**/*.tsx`, `src/pages/**/*.tsx`
* Aceite: `grep -rnE -e '<div.*border-destructive.*bg-destructive|className="[^"]*border-destructive/30 bg-destructive/5' src/components src/pages --include=*.tsx --include=*.ts | wc -l` → no máximo 10 (hoje 80); npm test passa; node scripts/check-file-size-baseline.mjs passa
* Impacto: M · Esforço: G · Risco: B
* Depende de: E105
* Status: [ ]

#### E121 — Trocar o atalho Ctrl+W, que fecha a aba do navegador, por um botão

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: A tela registra Ctrl+W para abrir a simulação e um aviso ensina a pessoa a usá-lo, mas nos navegadores comuns esse atalho é reservado para fechar a aba; não foi encontrado botão visível para a mesma função na página. (/estoque)
* Usuário percebe: A simulação de estoque abre por um botão visível, e a tela não ensina mais um atalho que fecha a página.
* Evidência: `src/pages/admin/StockDashboardPage.tsx:75` · `src/pages/admin/StockDashboardPage.tsx:73` · `src/pages/admin/StockDashboardPage.tsx:132` — 1 atalho + 1 aviso + 1 dica fixa na tela · NÃO VERIFICADO VISUALMENTE
* Mudança: Remover `useKeyboardShortcut("ctrl+w", …)` sem pôr outro atalho. Na linha do título "Painel de Risco EMA", ao lado do StockSavedViewsMenu, criar `<Button variant="outline" size="sm" aria-expanded={showWhatIf}>` que alterna showWhatIf, com o texto "Simular cenário" (fechado) e "Fechar simulação" (aberto). O aviso do Ctrl+E passa a dizer só "Ctrl+E = ir para o painel"; a dica fixa (:130-133) perde a parte do Ctrl+W; os comentários das linhas 42, 70 e 105 deixam de citá-lo
* Arquivos: `src/pages/admin/StockDashboardPage.tsx`
* Aceite: `grep -ci "ctrl+w" src/pages/admin/StockDashboardPage.tsx` → 0 (hoje 6); clicar em "Simular cenário" abre o painel de simulação e clicar de novo fecha
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E122 — Ligar os rótulos aos campos do orçamento

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: Forma e prazo de pagamento, prazo de entrega, observações, desconto e busca de empresa não têm nome acessível; o rótulo existe na tela, mas não está ligado ao campo. (/orcamentos/novo)
* Usuário percebe: Clicar em "Forma de pagamento", "Prazo de pagamento" ou "Para o cliente" leva ao campo, e o leitor de tela diz o nome dos seis campos.
* Evidência: `src/pages/quotes/QuoteBuilderPage.tsx:336` · `src/pages/quotes/QuoteBuilderPage.tsx:375` · `src/pages/quotes/QuoteBuilderPage.tsx:461` · `src/pages/quotes/components/QuoteBuilderNotesCard.tsx:67` · `src/components/quotes/QuoteBuilderSummaryPricing.tsx:155` · `src/components/quotes/company-contact/CompanySearchDropdown.tsx:259` — 6 campos na tela mais usada · NÃO VERIFICADO VISUALMENTE
* Mudança: Forma e prazo de pagamento: `<Label htmlFor="quote-payment-method">` + `<SelectTrigger id="quote-payment-method">`, e o mesmo com "quote-payment-terms". Observações: `<Label htmlFor="quote-notes">` + `<Textarea id="quote-notes">`. Prazo de entrega: aria-label="Prazo de entrega" no SelectTrigger delivery-time-select. Desconto: aria-label="Valor do desconto" no CurrencyInput. Busca: aria-label="Buscar empresa" no Input. QuoteBuilderPage.tsx não pode passar de 789 linhas: compensar as 5 linhas novas apagando 5 comentários que só repetem o que o código diz, como {/* Validade | Proposta */}, {/* Forma | Pagamento */}, {/* Prazo | Pagamento */}, {/* Entrega */} e {/* COL 1 — Cliente + Condições */}; manter {/* Frete */}, que um teste procura, e todos os data-testid
* Arquivos: `src/pages/quotes/QuoteBuilderPage.tsx`, `src/pages/quotes/components/QuoteBuilderNotesCard.tsx`, `src/components/quotes/QuoteBuilderSummaryPricing.tsx`, `src/components/quotes/company-contact/CompanySearchDropdown.tsx`
* Aceite: Em /orcamentos/novo e /orcamentos/:id/editar, no console: [...document.querySelectorAll('[data-testid=payment-method-select],[data-testid=payment-terms-select],[data-testid=delivery-time-select],[data-testid=quote-notes-input],[data-testid=quote-discount-input],[data-testid=company-search-input]')].filter(e => !e.labels?.length && !e.ariaLabel && !e.getAttribute('aria-labelledby')).length → 0; npx vitest run src/pages/quotes/__tests__ passa; node scripts/check-file-size-baseline.mjs passa
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E123 — Permitir soltar o cartão em etapa vazia do funil

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: Só os cartões registram área de soltura; a coluna não usa useDroppable. Com closestCorners, soltar numa etapa vazia escolhe o cartão mais próximo de outra etapa. (/orcamentos/kanban)
* Usuário percebe: Arrastar para uma etapa vazia funciona.
* Evidência: `src/components/quotes/QuoteKanbanBoard.tsx:422` · `src/components/quotes/QuoteKanbanBoard.tsx:352` · `src/components/quotes/QuoteKanbanBoard.tsx:243` · `src/components/quotes/QuoteKanbanBoard.tsx:252` — 0 usos de useDroppable no quadro de 7 etapas · NÃO VERIFICADO VISUALMENTE
* Mudança: KanbanColumn: useDroppable({ id: column.id }) na área de cartões, com contorno ring-primary quando isOver
* Arquivos: `src/components/quotes/QuoteKanbanBoard.tsx`
* Aceite: Arrastar um cartão para uma etapa vazia permitida muda o status para ela; grep -c useDroppable src/components/quotes/QuoteKanbanBoard.tsx ≥ 1
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

#### E124 — Deixar visíveis os botões que só aparecem com o mouse

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: O menu "…" do modelo de orçamento, do item do carrinho e da lista de favoritos, a alça de arrastar do carrinho e os botões Editar e Desativar do produto ficam invisíveis até o mouse passar: no toque e no teclado ninguém os vê, e no carrinho é ali que estão Remover, Mover e Duplicar. (/orcamentos/templates, /carrinhos/:cartId, /favoritos, /admin/cadastros)
* Usuário percebe: Os botões de editar, remover e mover ficam sempre visíveis, inclusive no celular.
* Evidência: `src/components/quotes/QuoteTemplatesList.tsx:257` · `src/components/cart/SortableCartItem.tsx:175` · `src/components/cart/SortableCartItem.tsx:230` · `src/components/favorites/FavoriteListsSidebar.tsx:126` · `src/components/admin/ProductsManager.tsx:383` — 5 pontos em 4 telas; em Cadastros são 2 botões escondidos em cada uma das 48 linhas
* Mudança: Nos 5 pontos, remover `opacity-0`, `group-hover:opacity-100` e a transição que só servia a isso. Os botões ficam em `text-muted-foreground`, com `hover:text-foreground` onde não houver outra cor de mouse, e com o anel de foco `focus-visible:ring-2 focus-visible:ring-primary` na alça e no botão do menu do carrinho, que não usam o componente Button. O "Ver Produto" que cobre a foto do carrinho (:215) continua só com o mouse: a mesma ação está no menu
* Arquivos: `src/components/quotes/QuoteTemplatesList.tsx`, `src/components/cart/SortableCartItem.tsx`, `src/components/favorites/FavoriteListsSidebar.tsx`, `src/components/admin/ProductsManager.tsx`
* Aceite: `grep -nE 'opacity-0[^"]*group-hover:opacity-100' src/components/quotes/QuoteTemplatesList.tsx src/components/cart/SortableCartItem.tsx src/components/favorites/FavoriteListsSidebar.tsx src/components/admin/ProductsManager.tsx | wc -l` → 1, só o "Ver Produto" (hoje 6); a 375, os botões aparecem sem tocar em nada; node scripts/check-file-size-baseline.mjs passa
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E125 — Pedir confirmação antes de excluir acessos, permissões e cadastros da administração

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: 11 lixeiras da administração apagam no primeiro clique: papel, permissão, IP liberado (3 telas), país, dispositivo conhecido, limite de desconto, vídeo de variante, cor e produto excluído de uma data comemorativa. (/admin/roles e outras 9 telas)
* Usuário percebe: Um clique errado na lixeira não apaga mais nada: o sistema pergunta antes, com o nome do item.
* Evidência: `src/pages/admin/RolesPage.tsx:237` · `src/pages/admin/PermissionsPage.tsx:314` · `src/pages/admin/AdminSegurancaAcessoPage.tsx:691` · `src/components/admin/security/ActiveIpsList.tsx:290` · `src/components/security/IPRestrictionManager.tsx:201` · `src/components/security/GeoBlockingManager.tsx:289` · `src/components/auth/KnownDevicesManager.tsx:186` · `src/components/admin/DiscountManagementPanel.tsx:361` — 11 ações sem confirmação em 10 arquivos · NÃO VERIFICADO VISUALMENTE
* Mudança: criar src/components/common/ConfirmDeleteButton.tsx: renderiza o Button (mesmas props; padrão variant="ghost", size="sm" e ícone Trash2) e guarda o abre/fecha de um <ConfirmDialog variant="destructive"> de @/components/ui/ConfirmDialog; props próprias: question, confirmLabel (padrão "Excluir") e onConfirm. Trocar cada <Button onClick={…}><Trash2/></Button> por ele, mantendo aria-label, className e disabled; o que estava no onClick vai para onConfirm. Pergunta: `Excluir "${nome}"?`, com nome = role.name; perm.label; entry.ip_address; ip.ip_address; country.country_name; `${device.browser_name} - ${device.os_name}`; `limite de ${seller.full_name || seller.email}`; link.variant_name || link.variant_id; c.color_name; e.product_name ?? "Produto removido". Em ActiveIpsList: `Revogar "${i.ip_address}"?` com confirmLabel "Revogar". AdminSegurancaAcessoPage (733 linhas) e DiscountManagementPanel (849) não podem crescer: usar os padrões do componente para compensar o import
* Arquivos: `src/components/common/ConfirmDeleteButton.tsx`, `src/pages/admin/RolesPage.tsx`, `src/pages/admin/PermissionsPage.tsx`, `src/pages/admin/AdminSegurancaAcessoPage.tsx`, `src/components/admin/security/ActiveIpsList.tsx`, `src/components/security/IPRestrictionManager.tsx`, `src/components/security/GeoBlockingManager.tsx`, `src/components/auth/KnownDevicesManager.tsx`, `src/components/admin/DiscountManagementPanel.tsx`, `src/pages/admin/AdminVideoVariantsPage.tsx`, `src/pages/admin/AdminDatasComemorativasPage.tsx`
* Aceite: `grep -rl "<ConfirmDeleteButton" src/pages/admin src/components --include=*.tsx | wc -l` → 10 (hoje 0); clicar na lixeira abre a pergunta com o nome do item e nada é apagado antes de confirmar; `node scripts/check-file-size-baseline.mjs` sai com 0
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E126 — Mostrar o nome certo da tela em "Seção atual" em todas as rotas

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: 29 rotas internas mostram "Início" no cabeçalho (Negócios, Carrinhos, Clientes, Magazine, Kits, BI…) porque não existem no mapa e o texto padrão é "Início"; o mapa ainda procura /cliente/ e /orcamento/, mas os endereços reais são /clientes/ e /orcamentos/.
* Usuário percebe: O topo da página mostra o nome certo da tela.
* Evidência: `src/hooks/ui/useCurrentSection.ts:4` · `src/hooks/ui/useCurrentSection.ts:34` · `src/hooks/ui/useCurrentSection.ts:35` · `src/hooks/ui/useCurrentSection.ts:45` · `src/components/layout/Header.tsx:223` — 29 de 122 rotas autenticadas erradas; cerca de 60 telas de /admin/* mostram só "Administração"
* Mudança: criar src/lib/navigation/route-labels.ts com o mapa rota → nome e getRouteLabel(pathname): tenta a rota exata, depois a mesma rota com :id no lugar do código, depois sobe um nível por vez. Tela que está no menu usa o rótulo do menu (SidebarReorganized.tsx, sidebar/adminGroup.ts e sidebar/intelligenceGroup.ts). As outras: '/': 'Catálogo', '/produtos': 'Catálogo', /admin/temas 'Skins' (como hoje); /dashboard 'Painel'; /clientes 'Clientes'; /clientes/:id 'Detalhes do cliente'; /produto/:id 'Detalhes do produto'; /orcamentos/:id 'Detalhes do orçamento'; /orcamentos/:id/editar 'Editar orçamento'; /orcamentos/dashboard 'Painel de orçamentos'; /orcamentos/kanban 'Funil de orçamentos'; /orcamentos/lista 'Orçamentos'; /orcamentos/templates 'Modelos de orçamento'; /pedidos/:id 'Pedido'; /crm/negocios/:id 'Negócio'; /carrinhos/:id 'Carrinho'; /colecoes/:id e /colecoes/promo/:slug 'Coleção'; /mockups/historico 'Histórico de mockups'; /meus-kits 'Meus kits'; /magazine/:id 'Revista'; /magazine/templates 'Modelos de revista'; /ferramentas/bi 'BI'; /ferramentas/bi/comparar 'Comparar clientes'; /dropbox 'Arquivos'; /simulacao 'Simulação'. Administração fora do menu: /admin/usuarios/promover 'Promover usuário', produtos-sem-foto 'Produtos sem foto', tags-automaticas 'Tags automáticas', grupos-similares 'Grupos de similares', faqs 'Perguntas dos produtos', descontinuados 'Produtos descontinuados', cadastros/produto/:id 'Cadastro do produto', permissoes 'Permissões', roles 'Papéis', role-permissoes 'Permissões por papel', video-variantes 'Vídeos por variante', embalagens/ferramentas 'Ferramentas de embalagem', aprovacoes-desconto 'Aprovações de desconto', aprovacoes-desconto/:id 'Pedido de desconto', categoria-a-revisar 'Categoria a revisar', dados-backend 'Dados do sistema', seguranca/chaves 'Chaves MCP', seguranca/exemplos-challenge 'Exemplos de verificação', seguranca/migracao-papeis 'Migração de papéis', v4-callbacks 'V4 Callbacks', design-tokens 'Padrão visual', rate-limit 'Limite de requisições', login-attempts 'Tentativas de login', external-db 'Banco de dados externo', consumo-ia 'Consumo de IA', conexoes/status 'Status das conexões', storage-test 'Teste de armazenamento', qa 'Testes', qa/sidebar 'Teste do menu'. Rota sem nome → "Promo Gifts", nunca "Início". useCurrentSection passa a só chamar getRouteLabel. O caminho de navegação fica para E127
* Arquivos: `src/lib/navigation/route-labels.ts`, `src/hooks/ui/useCurrentSection.ts`
* Aceite: `grep -c "return 'Início'" src/hooks/ui/useCurrentSection.ts` → 0 (hoje 1); /carrinhos mostra "Carrinhos", /crm/negocios mostra "Negócios", /clientes/:id mostra "Detalhes do cliente" e /admin/roles mostra "Papéis"
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E127 — Dar nome em português a todos os níveis do caminho de navegação

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: O breadcrumb só conhece 18 rotas; nas demais imprime o endereço cru: "Crm > Negocios", "Montar-kit", "Role-permissoes", "Conexoes".
* Usuário percebe: O caminho no topo aparece em português, com acento e sem hífen.
* Evidência: `src/components/common/PersistentBreadcrumbs.tsx:27` · `src/components/common/PersistentBreadcrumbs.tsx:108` — 106 de 122 telas internas têm ao menos 1 nível cru
* Mudança: apagar routeLabels e usar o mapa de src/lib/navigation/route-labels.ts, criado em E126. Acrescentar ali os níveis que não são tela, usados só no caminho: /crm 'CRM', /pedidos 'Pedidos', /mockups 'Mockups', /ferramentas 'Ferramentas', /colecoes/promo 'Promoções'; e os finais editar 'Editar' e print 'Impressão'. '/' continua 'Início' no caminho. Nível sem nome é pulado, nunca impresso cru, e o último nível visível fica sem link. Os códigos de registro continuam como hoje até E132
* Arquivos: `src/components/common/PersistentBreadcrumbs.tsx`, `src/lib/navigation/route-labels.ts`
* Aceite: `grep -c "part.charAt(0).toUpperCase()" src/components/common/PersistentBreadcrumbs.tsx` → 0 (hoje 1); /crm/negocios mostra "CRM > Negócios", /admin/role-permissoes mostra "Permissões por papel"; `npx vitest run src/components/common/PersistentBreadcrumbs.test.tsx` passa
* Impacto: A · Esforço: M · Risco: B
* Depende de: E126
* Status: [ ]

#### E128 — Pedir confirmação nas exclusões rápidas da rotina de venda

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: Follow-up, rascunho do simulador, conversa do Flow, visão salva, variante de kit e "excluir de vez" das 2 lixeiras são apagados do banco no primeiro clique, sem pergunta e sem desfazer. (/orcamentos/follow-ups)
* Usuário percebe: Um clique errado não apaga mais o trabalho do vendedor: o sistema pergunta antes, com o nome do item.
* Evidência: `src/pages/quotes/FollowUpsPage.tsx:125` · `src/pages/tools/SimuladorWizard.tsx:232` · `src/components/expert/chat/ChatHistoryPanel.tsx:129` · `src/components/intelligence/SavedViewsManager.tsx:138` · `src/components/kit-builder/KitVariantsManager.tsx:90` · `src/components/collections/CollectionsTrashView.tsx:180` · `src/components/favorites/FavoritesTrashView.tsx:113` — 7 ações sem pergunta · NÃO VERIFICADO VISUALMENTE
* Mudança: Follow-up (reminder.title), variante de kit (v.label) e as 2 lixeiras (p?.name ?? "este produto"): trocar o botão pelo ConfirmDeleteButton criado em E125, com a pergunta `Excluir "${nome}"?`; nas lixeiras, `Excluir "${nome}" de vez?`. Simulador (draft.title), visões salvas (v.name) e conversa do Flow (conv.title): o clique guarda o item em um estado do componente e um único <ConfirmDialog variant="destructive"> fica fora da lista e fora do DropdownMenu, para não fechar junto nem abrir o item ao confirmar. Em ChatHistoryPanel, o botão faz stopPropagation e onDeleteConversation passa a receber só o id; ajustar handleDeleteConversation em useExpertChat.ts. No teste do follow-up, clicar em "Excluir" na pergunta antes de esperar a chamada
* Arquivos: `src/pages/quotes/FollowUpsPage.tsx`, `src/pages/tools/SimuladorWizard.tsx`, `src/components/expert/chat/ChatHistoryPanel.tsx`, `src/components/expert/chat/useExpertChat.ts`, `src/components/intelligence/SavedViewsManager.tsx`, `src/components/kit-builder/KitVariantsManager.tsx`, `src/components/collections/CollectionsTrashView.tsx`, `src/components/favorites/FavoritesTrashView.tsx`, `src/pages/quotes/__tests__/FollowUpsPage.test.tsx`
* Aceite: Nos 7 pontos, clicar na lixeira abre a pergunta com o nome do item; cancelar mantém o registro (hoje some no clique)
* Impacto: A · Esforço: M · Risco: B
* Depende de: E125
* Status: [ ]

#### E129 — Manter o item do menu aceso nas telas filhas

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: 33 telas internas ficam sem nenhum item ativo; em Orçamentos a causa é exact: true, que apaga o item em detalhe, edição, kanban, painel e modelos. (/orcamentos/:id)
* Usuário percebe: O menu lateral continua mostrando onde você está ao abrir um orçamento.
* Evidência: `src/components/layout/SidebarReorganized.tsx:75` · `src/lib/navigation/active-match.ts:14` · `src/components/layout/sidebar/SidebarNavGroup.tsx:180` — 33 de 122 telas internas sem item ativo
* Mudança: no item Orçamentos: exact: true → activeExcept: ['/orcamentos/novo', '/orcamentos/follow-ups']; alsoActive para telas filhas: /pedidos → Orçamentos, /produto → Produtos, /mockups/historico → Mockup, /meus-kits → Kit Maker; NavLink → Link com aria-current={isActive ? 'page' : undefined}, para destaque e leitor de tela dizerem o mesmo; atualizar o teste que fixa o comportamento antigo
* Arquivos: `src/components/layout/SidebarReorganized.tsx`, `src/lib/navigation/active-match.ts`, `src/components/layout/sidebar/SidebarNavGroup.tsx`, `src/components/layout/sidebar/__tests__/SidebarNavGroup.a11y.test.tsx`
* Aceite: Em /orcamentos/:id, /orcamentos/kanban e /orcamentos/templates só "Orçamentos" fica destacado e com aria-current="page"; em /orcamentos/novo, só "Novo Orçamento"
* Impacto: A · Esforço: M · Risco: M
* Depende de: E126
* Status: [ ]

#### E130 — Permitir usar por teclado os itens clicáveis que hoje só respondem ao mouse

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: 5 itens clicáveis só respondem ao mouse e não têm outro botão que faça o mesmo: lista de favoritos, histórico da busca, empresa escolhida no orçamento, filtro de datas e cartão de papel. (/favoritos)
* Usuário percebe: Quem usa o teclado consegue abrir esses 5 itens com Tab e Enter.
* Evidência: `src/components/favorites/FavoriteListsSidebar.tsx:77` · `src/components/search/SmartSearchInput.tsx:306` · `src/components/quotes/company-contact/CompanySearchDropdown.tsx:231` · `src/components/filters/CommemorativeDateFilter.tsx:98` · `src/pages/admin/RolePermissionsPage.tsx:305` — 5 pontos em 5 arquivos, os únicos sem outro caminho entre 87 elementos com clique e sem teclado · NÃO VERIFICADO VISUALMENTE
* Mudança: FavoriteListsSidebar: motion.div → <Clickable strictTarget isPressed={isActive}> de @/components/shared/Clickable, com hover:translate-x-0.5 no lugar de whileHover (o Clickable não aceita essa prop). SmartSearchInput e CompanySearchDropdown: div → <Clickable strictTarget>. RolePermissionsPage: Card → <Clickable as={Card} isPressed={selectedRole === role.value}>. CommemorativeDateFilter: <label> com 2 cliques internos → um só <button type="button" role="checkbox" aria-checked={isSelected} onClick={onSelect}> com w-full text-left, sem onClick nos filhos
* Arquivos: `src/components/favorites/FavoriteListsSidebar.tsx`, `src/components/search/SmartSearchInput.tsx`, `src/components/quotes/company-contact/CompanySearchDropdown.tsx`, `src/components/filters/CommemorativeDateFilter.tsx`, `src/pages/admin/RolePermissionsPage.tsx`
* Aceite: `grep -c "<Clickable" src/components/favorites/FavoriteListsSidebar.tsx src/components/search/SmartSearchInput.tsx src/components/quotes/company-contact/CompanySearchDropdown.tsx src/pages/admin/RolePermissionsPage.tsx` → 1 ou mais em cada (hoje 0); `grep -c 'role="checkbox"' src/components/filters/CommemorativeDateFilter.tsx` → 1 (hoje 0); Tab alcança cada item, Enter aciona e o anel de foco aparece
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

#### E131 — Preservar busca e filtros ao voltar do detalhe para a lista

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: Em Clientes, Meus kits, Histórico de mockups, Magazine, Favoritos e Coleção, abrir um item e voltar apaga a busca e os filtros; em Orçamentos, Carrinhos, Comparar e Estoque eles continuam. (/clientes)
* Usuário percebe: Ao voltar de um registro, a busca e os filtros continuam como estavam.
* Evidência: `src/pages/clients/ClientsPage.tsx:32` · `src/pages/kit-builder/KitLibraryPage.tsx:193` · `src/pages/mockups/MockupHistoryPage.tsx:59` · `src/pages/magazine/MagazineListPage.tsx:145` · `src/pages/products/FavoritesPage.tsx:154` · `src/pages/collections/CollectionDetailPage.tsx:79` · `src/components/clients/ClientDetailHeader.tsx:24` — 6 listas guardam a busca só na memória da tela; 4 já guardam no endereço · NÃO VERIFICADO VISUALMENTE
* Mudança: trocar os useState por useListUrlState de @/hooks/common (searchKey 'q'; searchInput no lugar da busca atual). Chaves e valores padrão: clientes q ''; kits q '', tab 'mine', tag '', color '', category '', sort 'recent', status 'all' (vazio = null na tela); mockups q '' e page '1', digitando volta para a página 1; magazine q '', status 'all', sort 'updated', dir 'desc'; favoritos q '' (ordem e modo já ficam salvos no navegador); coleção q '', sort 'added'. Magazine e Coleção estão no limite de linhas: a chamada vai em useMagazineListState.ts e useCollectionListState.ts, que devolvem os mesmos nomes usados hoje; em Favoritos, juntar o import ao de useUndoStack (linha 50). Clientes: os 2 navigate para a ficha levam state { from: location.search } e o Voltar de ClientDetailHeader vai para '/clientes' + (state?.from ?? '')
* Arquivos: `src/pages/clients/ClientsPage.tsx`, `src/components/clients/ClientDetailHeader.tsx`, `src/pages/kit-builder/KitLibraryPage.tsx`, `src/pages/mockups/MockupHistoryPage.tsx`, `src/pages/magazine/MagazineListPage.tsx`, `src/pages/magazine/hooks/useMagazineListState.ts`, `src/pages/products/FavoritesPage.tsx`, `src/pages/collections/CollectionDetailPage.tsx`, `src/pages/collections/useCollectionListState.ts`
* Aceite: `grep -lE "useListUrlState|useMagazineListState|useCollectionListState" src/pages/clients/ClientsPage.tsx src/pages/kit-builder/KitLibraryPage.tsx src/pages/mockups/MockupHistoryPage.tsx src/pages/magazine/MagazineListPage.tsx src/pages/products/FavoritesPage.tsx src/pages/collections/CollectionDetailPage.tsx | wc -l` → 6 (hoje 0); em /clientes, buscar "hotel", abrir um cliente e clicar em Voltar: o endereço tem ?q=hotel e o campo segue preenchido; nas outras 5, o botão voltar do navegador mantém a busca; `node scripts/check-file-size-baseline.mjs` sai com 0
* Impacto: A · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

#### E132 — Mostrar o número do orçamento ou o nome do cliente no caminho, no lugar de "#a001f683…"

* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: Em pedido, negócio, carrinho, coleção, cliente e revista o último nível é um pedaço de código interno; em /orcamentos/:id o nível some. (/pedidos/:id)
* Usuário percebe: O caminho mostra o número do orçamento ou o nome do cliente.
* Evidência: `src/components/common/PersistentBreadcrumbs.tsx:102` · `src/components/common/PersistentBreadcrumbs.tsx:99` — 8 telas de detalhe
* Mudança: criar src/stores/useBreadcrumbDetailStore.ts (zustand) com o hook useBreadcrumbDetail(nome), que grava o nome ao abrir e limpa ao sair. Quem informa: OrderViewPage `Pedido ${order.order_number}`; CrmDealDetailPage deal.title; SellerCartsPage s.activeCart?.company_name (1209 linhas, no limite: tirar 2 linhas do comentário do topo); CollectionDetailHeader collection.name; ClientDetailPage o nome já calculado na tela; useMagazineEditor magazine?.title; DiscountRequestDetailPage `Orçamento ${data.quotes?.quote_number}`; QuoteViewPage quote.quote_number. PersistentBreadcrumbs mostra esse nome no lugar de part.slice(0, 8) e deixa de pular o último nível em /orcamentos/:id; sem nome → 'Detalhe'. Produto continua como está
* Arquivos: `src/stores/useBreadcrumbDetailStore.ts`, `src/components/common/PersistentBreadcrumbs.tsx`, `src/components/common/PersistentBreadcrumbs.test.tsx`, `src/pages/orders/OrderViewPage.tsx`, `src/pages/crm/CrmDealDetailPage.tsx`, `src/pages/products/SellerCartsPage.tsx`, `src/components/collections/CollectionDetailHeader.tsx`, `src/pages/clients/ClientDetailPage.tsx`, `src/pages/magazine/useMagazineEditor.ts`, `src/pages/admin/DiscountRequestDetailPage.tsx`, `src/pages/quotes/QuoteViewPage.tsx`
* Aceite: `grep -c "part.slice(0, 8)" src/components/common/PersistentBreadcrumbs.tsx` → 0 (hoje 1); em /pedidos/:id o último nível é o número do pedido e em /clientes/:id é o nome do cliente; `node scripts/check-file-size-baseline.mjs` sai com 0
* Impacto: M · Esforço: M · Risco: B
* Depende de: E127
* Status: [ ]

#### E133 — Escurecer o selo vermelho para o texto branco ficar legível

* Onda: 8 Navegação e acessibilidade
* Tipo: Padronização
* Problema: O selo vermelho cheio, usado em "Rejeitado" e em prazos vencendo, tem texto branco com contraste de 3,5:1, abaixo do mínimo de 4,5:1.
* Usuário percebe: O selo vermelho, como "Rejeitado", fica fácil de ler.
* Evidência: `src/components/ui/badge.tsx:16` · `src/index.css:225` · `src/index.css:226` — 11 telas com selo vermelho
* Mudança: variante destructive do Badge: bg-destructive text-destructive-foreground hover:bg-destructive/90 → bg-destructive-solid text-destructive-foreground, sem trocar a cor ao passar o mouse (4,6:1). O token vem de E052. Não mexer em --destructive nem nas variantes suaves de E076
* Arquivos: `src/components/ui/badge.tsx`
* Aceite: `grep -c "bg-destructive text-destructive-foreground" src/components/ui/badge.tsx` → 0 (hoje 1); `grep -c "bg-destructive-solid" src/components/ui/badge.tsx` → 1 (hoje 0); na tela de um orçamento rejeitado, o selo "Rejeitado" mede 4,5:1 ou mais
* Impacto: M · Esforço: P · Risco: B
* Depende de: E010, E052, E053, E076
* Status: [ ]

#### E134 — Pôr acento na mensagem de WhatsApp que vai para o cliente aprovar o orçamento

* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: A mensagem pronta enviada ao cliente tem 5 palavras sem acento e chama o orçamento de "cotacao". (/orcamentos/:id)
* Usuário percebe: O cliente recebe uma mensagem escrita corretamente.
* Evidência: `src/components/quotes/QuoteApprovalLinkDialog.tsx:141` · `src/components/quotes/QuoteApprovalLinkDialog.tsx:135` — 2 textos no mesmo arquivo · NÃO VERIFICADO VISUALMENTE
* Mudança: "Ola! A cotacao … esta pronta para aprovacao" → "Olá! O orçamento … está pronto para aprovação"; "Nao foi possivel enviar" → "Não foi possível enviar"
* Arquivos: `src/components/quotes/QuoteApprovalLinkDialog.tsx`
* Aceite: `grep -nE 'cotacao|Ola!|Nao foi' src/components/quotes/QuoteApprovalLinkDialog.tsx | wc -l` → 0
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E135 — Pôr acento na janela de aceite dos termos

* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Os 3 textos da janela obrigatória de LGPD estão sem acento ("voce precisa aceitar a versao vigente"). (— (janela que bloqueia o sistema até aceitar))
* Usuário percebe: A primeira janela que todo usuário lê fica sem erro de português.
* Evidência: `src/components/legal/ConsentGate.tsx:59` · `src/components/legal/ConsentGate.tsx:80` · `src/components/legal/ConsentGate.tsx:43` — 3 textos · NÃO VERIFICADO VISUALMENTE
* Mudança: "voce" → "você", "versao" → "versão", "Nao foi possivel" → "Não foi possível"
* Arquivos: `src/components/legal/ConsentGate.tsx`
* Aceite: `grep -nE 'voce|versao|Nao foi' src/components/legal/ConsentGate.tsx | grep -vE '^[0-9]+: *(//|\*)' | wc -l` → 0 (hoje 3)
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E136 — Mostrar o preço com vírgula nas telas de produto, gravação e mockup

* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: 10 preços aparecem como "R$ 12.90" e, acima de mil, sem separador ("R$ 1250.00"); o eixo do gráfico de preço, o 11º ponto, mostra "R$1250". (/produto/:id, /simulador, /mockup-generator e o PDF da coleção)
* Usuário percebe: O preço aparece sempre no formato brasileiro.
* Evidência: `src/components/products/ProductCustomizationOptions.tsx:428` · `src/components/products/ProductCustomizationOptions.tsx:434` · `src/components/products/customization/ConfigurationPanelV6.tsx:435` · `src/components/products/customization/ConfigurationPanelV6.tsx:452` · `src/components/products/VariantGridMatrix.tsx:412` · `src/components/products/PriceHistoryChart.tsx:68` · `src/components/mockup/MockupConfigPanel.tsx:313` · `src/components/mockup/TechniqueTooltip.tsx:277` — 11 pontos em 7 arquivos (10 com toFixed e 1 no eixo do gráfico); "R$" digitado à mão aparece em 47 pontos de 30 arquivos no total · NÃO VERIFICADO VISUALMENTE
* Mudança: `R$ {x.toFixed(2)}` → `{formatCurrency(x)}` de src/lib/format.ts; eixo do gráfico → `formatCurrencyCompact(n)`; valor nulo continua "—" ou "-". ProductCustomizationOptions (669 linhas) e ConfigurationPanelV6 (538) estão no limite: tirar 1 linha em branco do comentário do topo para o import caber
* Arquivos: `src/components/products/ProductCustomizationOptions.tsx`, `src/components/products/customization/ConfigurationPanelV6.tsx`, `src/components/products/VariantGridMatrix.tsx`, `src/components/products/PriceHistoryChart.tsx`, `src/components/mockup/MockupConfigPanel.tsx`, `src/components/mockup/TechniqueTooltip.tsx`, `src/lib/export-collection-pdf.ts`
* Aceite: `grep -nE 'R\$ ?\$?\{' src/components/products/ProductCustomizationOptions.tsx src/components/products/customization/ConfigurationPanelV6.tsx src/components/products/VariantGridMatrix.tsx src/components/products/PriceHistoryChart.tsx src/components/mockup/MockupConfigPanel.tsx src/components/mockup/TechniqueTooltip.tsx src/lib/export-collection-pdf.ts | wc -l` → 0 (hoje 11)
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E137 — Traduzir os rótulos e as opções do briefing do Magic Up

* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Rótulos e opções saem do nome técnico do campo: "Objective", "Channel", "Audience", "Tone", "Orcamento Rapido"; o topo ainda mostra "whatsapp · orcamento-rapido · premium". (/magic-up)
* Usuário percebe: O formulário fica todo em português correto.
* Evidência: `src/components/magic-up/MagicUpCampaignPanel.tsx:96` · `src/components/magic-up/MagicUpCampaignPanel.tsx:107` · `src/pages/tools/MagicUp.tsx:170` · `src/pages/magic-up/magicUpStrategy.ts:450` — 4 rótulos em inglês + opções sem acento + 3 códigos no topo
* Mudança: criar src/pages/magic-up/magicUpLabels.ts com o mapa e a função toHuman (regra atual para o que não estiver no mapa); magicUpStrategy.ts apaga a sua toHuman, importa e reexporta essa. Rótulos: objective "Objetivo", channel "Canal", audience "Público", tone "Tom". Opções: orcamento-rapido "Orçamento rápido", lancamento "Lançamento", pos-venda "Pós-venda", whatsapp "WhatsApp", instagram-feed "Instagram feed", instagram-story "Instagram story", linkedin "LinkedIn", catalogo "Catálogo", orcamento "Orçamento", email "E-mail", compras-rh "Compras e RH", clientes-vip "Clientes VIP", produto-heroi "Produto em destaque", social-ads "Anúncio em rede social", kit-combinacao "Kit combinado", mockup-realista "Mockup realista", centro-limpo "Centro limpo", produto-esquerda "Produto à esquerda", produto-direita "Produto à direita", close-up "Bem de perto", ambiente-aberto "Ambiente aberto", com-pessoas "Com pessoas", com-props "Com objetos de cena", alta-qualidade "Alta qualidade", pro-final "Final profissional", variacao-rapida "Variação rápida", icone "Ícone". MagicUp.tsx:170: canal, objetivo e tom passam por toHuman
* Arquivos: `src/pages/magic-up/magicUpLabels.ts`, `src/pages/magic-up/magicUpStrategy.ts`, `src/pages/tools/MagicUp.tsx`
* Aceite: `grep -c "toHuman(m.brief" src/pages/tools/MagicUp.tsx` → 1 (hoje 0); a tela /magic-up não contém "Objective", "Channel", "Audience", "Tone", "Orcamento" nem "orcamento-rapido"; `node scripts/check-file-size-baseline.mjs` sai com 0
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E138 — Mostrar valores com vírgula na aprovação de desconto e nos produtos do cadastro

* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: 7 valores em reais saem com ponto e sem separador de milhar ("R$ 15480.50") onde o gestor decide. (/admin/aprovacoes-desconto, /admin/cadastros)
* Usuário percebe: Quem aprova desconto lê o total no formato certo.
* Evidência: `src/components/admin/DiscountApprovalQueue.tsx:246` · `src/components/admin/DiscountApprovalQueue.tsx:256` · `src/components/admin/DiscountApprovalQueue.tsx:258` · `src/components/admin/ProductsManager.tsx:362` · `src/components/admin/products/bulk-import/StepPreview.tsx:149` · `src/components/admin/products/sections/ProductPriceSection.tsx:42` · `src/components/admin/ProductsManager.tsx:119` — 7 pontos em 4 arquivos (percentuais da mesma fila estão em E141) · NÃO VERIFICADO VISUALMENTE
* Mudança: `R$ {x.toFixed(2)}` → `{formatCurrency(x)}` de src/lib/format.ts; em DiscountApprovalQueue:258, tirar também o "R${' '}" do fim da linha 257; preço médio → `formatCurrencyCompact`; `product.price` nulo passa a mostrar só "—"; os campos de digitação (linhas 69, 84 e 112 de ProductPriceSection) não mudam. ProductsManager.tsx está no limite de 503 linhas: tirar a 2ª linha do comentário do topo ("Refatorado: …") para o import caber
* Arquivos: `src/components/admin/DiscountApprovalQueue.tsx`, `src/components/admin/ProductsManager.tsx`, `src/components/admin/products/bulk-import/StepPreview.tsx`, `src/components/admin/products/sections/ProductPriceSection.tsx`
* Aceite: `grep -nE 'toFixed\((0|2)\)' src/components/admin/DiscountApprovalQueue.tsx src/components/admin/ProductsManager.tsx src/components/admin/products/bulk-import/StepPreview.tsx src/components/admin/products/sections/ProductPriceSection.tsx | grep -vE 'Pct|Display|suggestedPrice' | wc -l` → 0 (hoje 7)
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E139 — Tirar termos de programação das telas de estoque e revista

* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: O estoque mostra "EMA α=0.3 × lead time… Sort: score DESC", "materialized view" e "mv_stock_rupture_alert"; a revista mostra "O UPDATE não retornou dados… (RLS)". (/estoque, /magazine)
* Usuário percebe: O vendedor lê frases que entende.
* Evidência: `src/components/inventory/risk/RupturePanelEma.tsx:247` · `src/components/inventory/risk/RupturePanelEma.tsx:241` · `src/components/inventory/risk/RupturePanelEma.tsx:115` · `src/components/inventory/risk/RupturePanelEma.tsx:117` · `src/components/inventory/risk/RupturePanelEma.tsx:104` · `src/components/inventory/risk/RupturePanelEma.tsx:301` · `src/components/inventory/risk/RupturePanelEma.tsx:362` · `src/components/inventory/VariantStockTable.tsx:696` — 13 textos em 4 arquivos; a linha 104 vai em mensagem de WhatsApp ao fornecedor · NÃO VERIFICADO VISUALMENTE
* Mudança: RupturePanelEma: 71 (coluna do arquivo exportado) "EMA/dia" → "Saída/dia"; 104 → `Saída média: ${fmt(row.ema_diaria, 2)} por dia. Faltam: ${(row.gap_unidades ?? 0).toLocaleString('pt-BR')} un. `; 115 → "Painel desligado"; 117 → "Este painel ainda não está ligado para a sua conta."; 241 → "Risco de faltar por fornecedor"; 247 → "Mostra primeiro o que deve faltar antes."; 301 → "Não foi possível carregar os alertas de falta."; 362 "EMA/d" → "Saída/dia". VariantStockTable: 696 → "Quantos dias o estoque dura no ritmo atual de saída"; 698 → "Dura quantos dias". StockVelocityPanel:99-100 → "Nenhuma variante teve saída nos últimos 90 dias." useMagazinePublish: 112 "Não foi possível concluir o UPDATE no banco. …" → "Não foi possível publicar. Verifique sua conexão e tente novamente."; 120 → "Não foi possível publicar. Tente novamente em alguns segundos."
* Arquivos: `src/components/inventory/risk/RupturePanelEma.tsx`, `src/components/inventory/VariantStockTable.tsx`, `src/components/inventory/StockVelocityPanel.tsx`, `src/pages/magazine/useMagazinePublish.ts`
* Aceite: `grep -nE 'α=|mv_stock_rupture_alert"|materialized view|UPDATE (não|no banco)|\(RLS\)|Sort:|feature flag|\(EMA\)|EMA: \$|Motor EMA|alertas EMA|EMA/d' src/components/inventory/risk/RupturePanelEma.tsx src/components/inventory/VariantStockTable.tsx src/components/inventory/StockVelocityPanel.tsx src/pages/magazine/useMagazinePublish.ts | grep -vE ': *(//|\*|\{?/\*)' | wc -l` → 0 (hoje 13)
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E140 — Colocar a lista de produtos antes dos painéis no celular

* Onda: 9 Responsivo, textos e formatos
* Tipo: Ajuste
* Problema: No celular a ordem é invertida: cartões de números e os painéis "Expirando em breve"/"+ Recentes" vêm primeiro, e a lista só começa depois da primeira tela inteira (812px). (/novidades e /reposicao)
* Usuário percebe: No celular, os produtos aparecem antes dos painéis.
* Evidência: `src/pages/products/NoveltiesPage.tsx:72` · `src/pages/products/NoveltiesPage.tsx:77` · `src/pages/products/ReplenishmentsPage.tsx:67` · `src/pages/products/ReplenishmentsPage.tsx:72` — 0 produtos da lista na 1ª tela, em 2 telas
* Mudança: order-2 na lista e order-1 no painel → lista order-1 e painel order-2 em <1280px
* Arquivos: `src/pages/products/NoveltiesPage.tsx`, `src/pages/products/ReplenishmentsPage.tsx`
* Aceite: Em 375 a busca e a lista vêm antes do painel lateral nas 2 telas
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

#### E141 — Escrever percentuais de desconto, margem e meta com vírgula

* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Percentuais de desconto, margem e meta saem com ponto ("12.5%") em 9 arquivos de venda e 4 da administração, na mesma tela em que o preço usa vírgula. (/orcamentos/novo, /orcamentos/:id/editar, /orcamentos/dashboard, /dashboard, /montar-kit, /admin/curva-abc, /admin/aprovacoes-desconto, /admin/aprovacoes-desconto/:id, /admin/seo-catalogo, /admin/promessas-fornecedor, /admin/plano-compra-ruptura)
* Usuário percebe: Desconto e margem usam vírgula, como o resto da tela.
* Evidência: `src/components/quotes/MarginInsightBadge.tsx:77` · `src/components/quotes/MarginInsightBadge.tsx:133` · `src/components/quotes/NegotiationMarkupCard.tsx:90` · `src/components/quotes/NegotiationMarkupCard.tsx:111` · `src/components/quotes/NegotiationMarkupCard.tsx:255` · `src/pages/quotes/QuotesDashboardPage.tsx:262` · `src/pages/quotes/quotes-dashboard/useQuotesDashboard.ts:234` · `src/hooks/quotes/discount-approval-guard.ts:27` — venda: 25 usos em 23 linhas de 9 arquivos; administração: 14 percentuais com toFixed, 2 sem formato e 4 números soltos (nota, dias, remarcações) em 6 arquivos · NÃO VERIFICADO VISUALMENTE
* Mudança: criar em src/lib/format.ts `formatDecimal(valor, casas = 1)` ("12,5", com Intl pt-BR e casas fixas) e `formatPercent(valor, casas = 1)` ("12,5%"). Trocar cada `x.toFixed(n)%` por `formatPercent(x, n)` e "pp" por `${formatDecimal(x)} pp`, com as mesmas casas de hoje. Na administração: percentuais de curva ABC, detalhe do desconto e fila de descontos (e o limite) → formatPercent; os 2 percentuais do SEO (linhas 216 e 228) → formatPercent; nota do SEO (191), média de remarcações (AdminPromessasFornecedorPage:144) e dias de RupturePurchasePlanPage (181 e 231) → formatDecimal. Não mudam: toFixed(4) usado como chave, o CSV de MyDiscountRequestsWidget:185, toFixed(0) e os valores em reais da fila, que são de E138. Atualizar os textos esperados nos 5 testes listados; no de SEO, 82.35 passa a aparecer "82,4", porque o arredondamento do Intl é outro
* Arquivos: `src/lib/format.ts`, `src/components/quotes/MarginInsightBadge.tsx`, `src/components/quotes/NegotiationMarkupCard.tsx`, `src/pages/quotes/QuotesDashboardPage.tsx`, `src/pages/quotes/quotes-dashboard/useQuotesDashboard.ts`, `src/hooks/quotes/discount-approval-guard.ts`, `src/hooks/quotes/useDiscountApproval.ts`, `src/components/dashboard/MyDiscountRequestsWidget.tsx`, `src/components/goals/SalesGoalsCard.tsx`, `src/components/kit-builder/KitMarginSimulator.tsx`, `src/pages/admin/AdminCurvaAbcPage.tsx`, `src/pages/admin/AdminPromessasFornecedorPage.tsx`, `src/pages/admin/RupturePurchasePlanPage.tsx`, `src/pages/admin/DiscountRequestDetailPage.tsx`, `src/pages/admin/AdminSeoCatalogoPage.tsx`, `src/components/admin/DiscountApprovalQueue.tsx`, `src/components/quotes/__tests__/QuoteBuilderMarginInsight.test.tsx`, `src/components/goals/__tests__/SalesGoalsCard.test.tsx`, `src/hooks/quotes/__tests__/discountApprovalGuard.test.ts`, `src/hooks/__tests__/useQuoteBuilderState.discountBlocking.test.tsx`, `src/pages/admin/__tests__/AdminSeoCatalogoPage.test.tsx`
* Aceite: `grep -nE 'toFixed\([12]\)\}(%| ?pp)' src/components/quotes/MarginInsightBadge.tsx src/components/quotes/NegotiationMarkupCard.tsx src/pages/quotes/QuotesDashboardPage.tsx src/pages/quotes/quotes-dashboard/useQuotesDashboard.ts src/hooks/quotes/discount-approval-guard.ts src/hooks/quotes/useDiscountApproval.ts src/components/dashboard/MyDiscountRequestsWidget.tsx src/components/goals/SalesGoalsCard.tsx src/components/kit-builder/KitMarginSimulator.tsx | wc -l` → 0 (hoje 23); `grep -n 'toFixed(' src/pages/admin/AdminCurvaAbcPage.tsx src/pages/admin/AdminPromessasFornecedorPage.tsx src/pages/admin/DiscountRequestDetailPage.tsx src/pages/admin/AdminSeoCatalogoPage.tsx | wc -l` → 0 (hoje 7); `grep -c 'toFixed(1)' src/pages/admin/RupturePurchasePlanPage.tsx` → 0 (hoje 2); `grep -cE '(realPct|apparent|markup)\.toFixed' src/components/admin/DiscountApprovalQueue.tsx` → 0 (hoje 6); na tela, 12,5%
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

#### E142 — Avisar que a tabela rola para o lado no celular

* Onda: 9 Responsivo, textos e formatos
* Tipo: Ajuste
* Problema: De 148 arquivos com tabela, 2 escondem colunas no celular e 2 fixam a primeira; nos outros 144 as colunas somem na borda sem nenhum sinal. (39 telas com tabela aberta em 375)
* Usuário percebe: No celular dá para perceber que há mais colunas, e o nome da linha não some.
* Evidência: `src/components/ui/table.tsx:7` · `src/styles/responsive.css:330` · `src/styles/responsive.css:347` — 144 de 148 arquivos sem alternativa; 85 usam o componente Table e entram aqui; os 63 com <table> comum ficam de fora
* Mudança: em ui/table.tsx, envolver o contêiner que rola em um <div className="relative"> e, por cima da borda direita, pôr <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-foreground/20 to-transparent">, só enquanto scrollWidth − clientWidth − scrollLeft > 1 (medir no scroll e com ResizeObserver). A cor vem do texto, então aparece nos dois temas. Criar a prop `stickyFirst` em Table: abaixo de 768px, a 1ª célula das linhas do cabeçalho e do corpo (não do rodapé) ganha `sticky left-0 z-10 bg-card`; ligar só em src/pages/crm/CrmDealDetailPage.tsx, onde a 1ª coluna é o nome do produto. Tabela com a última coluna fixa à direita (menu ⋮ de Carrinhos, E048) desliga a faixa por uma propriedade, para não cobrir o menu
* Arquivos: `src/components/ui/table.tsx`, `src/pages/crm/CrmDealDetailPage.tsx`, `src/pages/products/CartsListPage.tsx`
* Aceite: `grep -c 'stickyFirst' src/components/ui/table.tsx` → 1 ou mais (hoje 0); a 375px em /admin/usuarios a borda direita mostra a faixa e ela some ao rolar até o fim; em /carrinhos o menu ⋮ continua visível e clicável
* Impacto: A · Esforço: M · Risco: M
* Depende de: E048, E072
* Status: [ ]

#### E143 — Alinhar números à direita e com dígitos de mesma largura nas tabelas

* Onda: 9 Responsivo, textos e formatos
* Tipo: Padronização
* Problema: Só 38 de 144 colunas de número têm alinhamento à direita e dígitos da mesma largura. As 8 tabelas piores estão nesta etapa: busca de preço, negócio, composição do kit, simulador, infra, consumo de IA, estoque e orçamentos. (/busca-preco, /crm/negocios/:id, /montar-kit, /simulador, /admin/infra-ops, /admin/consumo-ia, /estoque, /orcamentos)
* Usuário percebe: Os valores ficam em coluna, um embaixo do outro, e dá para comparar de relance.
* Evidência: `src/pages/advanced-price-search/ResultViews.tsx:161` · `src/pages/crm/CrmDealDetailPage.tsx:101` · `src/components/kit-builder/kit-summary/KitCompositionCard.tsx:206` · `src/components/simulator/wizard/QuantityRangeComparison.tsx:285` · `src/pages/admin/AdminInfraOpsPage.tsx:291` · `src/pages/admin/ai-usage/AiTables.tsx:73` · `src/components/inventory/VariantStockTable.tsx:293` · `src/components/quotes/QuotesConfigurableList.tsx:82` — 38 de 144 no padrão (26%); aqui entram 53 células em 6 arquivos, 2 colunas do estoque e 1 de orçamentos · NÃO VERIFICADO VISUALMENTE
* Mudança: criar a prop `numeric` em TableHead e TableCell (ui/table.tsx), que aplica `text-right tabular-nums`. Nos 6 primeiros arquivos: com TableCell usar `numeric`; com <td> comum, acrescentar `tabular-nums` na célula e `text-right` no título; quantidade no centro (KitCompositionCard) → à direita. Estoque (VariantStockTable): "Em Trânsito" e "Dura quantos dias" à direita no título e na célula (o bloco interno passa de items-start para items-end); `{variant.inTransitStock}` e `toFixed(1)` → toLocaleString("pt-BR"), com 1 casa nos dias. Orçamentos: coluna value de QuotesConfigurableList ganha align: 'right' e, em QuoteListCellRenderer:119, text-left → text-right. Datas, situação e textos não mudam
* Arquivos: `src/components/ui/table.tsx`, `src/pages/advanced-price-search/ResultViews.tsx`, `src/pages/crm/CrmDealDetailPage.tsx`, `src/components/kit-builder/kit-summary/KitCompositionCard.tsx`, `src/components/simulator/wizard/QuantityRangeComparison.tsx`, `src/pages/admin/AdminInfraOpsPage.tsx`, `src/pages/admin/ai-usage/AiTables.tsx`, `src/components/inventory/VariantStockTable.tsx`, `src/components/quotes/QuoteListCellRenderer.tsx`, `src/components/quotes/QuotesConfigurableList.tsx`
* Aceite: `grep -nE '<(td|TableCell)[^>]*text-(right|center)' src/pages/advanced-price-search/ResultViews.tsx src/pages/crm/CrmDealDetailPage.tsx src/components/kit-builder/kit-summary/KitCompositionCard.tsx src/components/simulator/wizard/QuantityRangeComparison.tsx src/pages/admin/AdminInfraOpsPage.tsx src/pages/admin/ai-usage/AiTables.tsx | grep -vE 'tabular-nums|numeric|px-2 py-1.5 text-center' | wc -l` → 0 (hoje 53); `grep -c 'toFixed(1)} d' src/components/inventory/VariantStockTable.tsx` → 0 (hoje 1); em /orcamentos, a borda direita dos valores difere no máximo 1px entre linhas
* Impacto: A · Esforço: M · Risco: B
* Depende de: E072
* Status: [ ]

#### E144 — Reunir as cópias da função de moeda em uma só

* Onda: 9 Responsivo, textos e formatos
* Tipo: Padronização
* Problema: Há 66 definições locais de "formatar moeda" e 3 módulos centrais que fazem a mesma conta (format, currency, format-utils).
* Usuário percebe: O mesmo preço aparece igual em todas as telas.
* Evidência: `src/lib/format.ts:22` · `src/utils/currency.ts:38` · `src/lib/format-utils.ts:31` · `src/components/cart/CartUtilComponents.tsx:29` · `src/pages/clients/ClientDetailPage.tsx:38` · `src/pages/quotes/quote-view/QuoteActionHandlers.ts:12` · `src/components/products/ProductListItem.tsx:74` · `src/components/bi/BIProductCard.tsx:38` — 66 definições locais; `style: "currency"` em 96 arquivos; lib/format é usado por 48 arquivos, utils/currency por 2, format-utils por 1 · NÃO VERIFICADO VISUALMENTE
* Mudança: src/lib/format.ts é a fonte. A lista de arquivos é a saída do comando do Aceite sem o `| wc -l` (93 hoje; Arquivos traz só a base e exemplos). Regra: cópia com 2 casas ou sem casas definidas → formatCurrency; com 0 casas → formatCurrencyCompact; formato curto ("R$ 1,2 mi") → formatBRLCompact de src/utils/currency.ts; valor nulo mantém o que a tela mostra hoje ("—", "R$ 0,00" ou "Sem dados"). Apagar a função local e importar, sem mudar o nome das props. utils/currency e format-utils passam a chamar format.ts por dentro. InventoryHealthPanel (moeda variável) fica. Fazer uma pasta por commit, nesta ordem: src/components/products, bi, admin, intelligence, quotes, pdf, os demais componentes, src/pages, src/hooks e src/lib. Se um teste comparar o texto, manter o resultado igual ao de hoje
* Arquivos: `src/lib/format.ts`, `src/utils/currency.ts`, `src/lib/format-utils.ts`, `src/components/cart/CartUtilComponents.tsx`, `src/components/bi/BIProductCard.tsx`, `src/components/intelligence/TopClients.tsx`
* Aceite: `grep -rlE "style: *'currency'" src --include=*.ts --include=*.tsx --exclude='*.test.*' | grep -vE 'src/lib/format.ts|src/utils/currency.ts|InventoryHealthPanel' | wc -l` → 0 (hoje 93)
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

#### E145 — Travar tamanhos de texto fora da escala e títulos sem tamanho

* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: 2.549 textos usam medida solta (`text-[11px]`) em 646 arquivos e 71 títulos não declaram tamanho; nada impede um novo.
* Usuário percebe: Letra miúda e título gigante não voltam em tela nova.
* Evidência: `.github/workflows/deploy-gates.yml:331` · `.github/workflows/deploy-gates.yml:339` · `.github/workflows/deploy-gates.yml:120` · `src/components/ui/input.tsx:35` · `src/pages/admin/KitTemplatesAdminPage.tsx:176` · `src/pages/tools/VisualSearchPage.tsx:538` — cerca de 2.600 `text-[Npx|rem]` em 665 arquivos (2.549 em 646 sem o código que nenhuma tela abre) e 71 h1–h4 sem classe de tamanho; a base congelada é gerada pelo próprio script no dia · NÃO VERIFICADO VISUALMENTE
* Mudança: criar scripts/check-design-ratchet.mjs no molde de scripts/check-outline-none.mjs, com contagem por arquivo e por regra em .design-ratchet-baseline.json: falha se um arquivo passar da contagem dele; UPDATE_BASELINE=1 regrava. Regra A: `text-[N(px|rem)]`. Regra B: <h1> a <h4> sem classe de tamanho (text-xs a text-9xl, text-caption, text-body, text-card-title, text-section, text-page, text-metric, text-display ou text-[…]); cor como text-foreground não conta. Exceção: comentário `tamanho-livre: motivo` na mesma linha ou na de cima. Criar em package.json os comandos check:design-ratchet e check:design-ratchet:update-baseline e pôr `node scripts/check-design-ratchet.mjs` como linha nova no passo "Gate 1.9 — Dívida técnica"
* Arquivos: `scripts/check-design-ratchet.mjs`, `.design-ratchet-baseline.json`, `package.json`, `.github/workflows/deploy-gates.yml`
* Aceite: `node scripts/check-design-ratchet.mjs` sai com 0 na base e com 1 quando se acrescenta `text-[11px]` em um arquivo novo (hoje o script não existe); a PR fica aberta para o dono, por mexer em workflow
* Impacto: A · Esforço: M · Risco: B
* Depende de: E050, E057, E058, E059, E062
* Status: [ ]

#### E146 — Travar cor, sombra e camada (z-index) escritas direto na tela

* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: 2.174 cores cruas (`bg-blue-500`) em 211 arquivos, 710 `white`/`black`, 101 sombras com medida própria e camadas de `z-[1]` a `z-[9999]` ignoram o tema.
* Usuário percebe: Cor e janela fora do padrão não voltam em tela nova.
* Evidência: `src/pages/admin/ObservabilityDashboard.tsx:93` · `src/components/products/PriceFreshnessBadge.tsx:201` · `src/components/quotes/PdfGenerationDialog.tsx:317` · `src/components/loading/SkeletonMonitor.tsx:75` · `src/components/presentation/PresentationMode.tsx:157` · `src/components/common/EnhancedSpotlight.tsx:207` · `.github/workflows/deploy-gates.yml:502` — base congelada: 2.174 paleta, 710 white/black, 101 `shadow-[…]`, 20 `z-[N]`; na escala: cor 87% (18.691 de 21.575), sombra 90%, camada 93% (269 de 289). Hoje só existe trava para 1 cartão (Gate E118e, check-summary-color-tokens) · NÃO VERIFICADO VISUALMENTE
* Mudança: acrescentar ao check-design-ratchet.mjs, criado em E145: regra C, paleta crua (`bg-red-500` e afins) e `white|black` em bg/text/border/ring/from/to/via/fill/stroke; regra D, `shadow-[`; regra E, `z-[N]`. A mensagem de erro sugere o token da tabela de troca de cores do Anexo A (red e rose → destructive). Fora da regra: src/hooks/gravacao/gravacao-constants.ts, src/pages/magazine/components/templates/, src/components/pdf/ e src/lib/pdf/. O que já existe nos outros arquivos entra na base com UPDATE_BASELINE=1
* Arquivos: `scripts/check-design-ratchet.mjs`, `.design-ratchet-baseline.json`, `package.json`, `.github/workflows/deploy-gates.yml`
* Aceite: com o script de E145, acrescentar `text-red-500` em uma tela faz `node scripts/check-design-ratchet.mjs` sair com 1 e sugerir `text-destructive`; `z-[9999]` novo também sai com 1 e sugere uma camada nomeada (`z-overlay`, `z-toast`…); sem mudança, sai com 0
* Impacto: A · Esforço: P · Risco: B
* Depende de: E064, E065, E072, E145
* Status: [ ]

#### E147 — Barrar no editor a formatação de moeda, número e data feita à mão

* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: A regra do verificador de código que barra trechos proibidos está ligada sem nenhuma proibição; há 87 formatadores de número próprios em 69 arquivos e 365 `toFixed` em 184.
* Usuário percebe: Preço em formato errado não volta em tela nova.
* Evidência: `eslint.config.js:895` · `eslint.config.js:1267` · `src/lib/format.ts:22` · `src/lib/date-utils.ts:12` · `src/components/bi/BIProductCard.tsx:38` — 87 `new Intl.NumberFormat` em 69 arquivos, 365 `toFixed` em 184, 34 `toLocale*` sem idioma; a base de erros do lint hoje é 0 · NÃO VERIFICADO VISUALMENTE
* Mudança: em eslint.config.js, no bloco files: ['src/**/*.{ts,tsx}'], apagar a entrada 'no-restricted-syntax' da linha 895 e trocar a da 1267 (a última é a que vale) por uma lista com 3 seletores: `NewExpression[callee.object.name='Intl'][callee.property.name=/^(NumberFormat|DateTimeFormat)$/]`; `JSXExpressionContainer CallExpression[callee.property.name='toFixed']`; `CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/][arguments.length=0]`. Mensagem: "use formatCurrency de src/lib/format" (data: src/lib/date-utils). Novo bloco logo depois desliga a regra em src/lib/format.ts, src/lib/date-utils.ts e src/utils/currency.ts. O bloco dos testes (linha 1438) já tem a sua lista e não muda. O que já existe entra com `npm run lint:baseline:update`
* Arquivos: `eslint.config.js`, `.eslint-baseline.json`
* Aceite: `grep -c "'no-restricted-syntax': 'error'" eslint.config.js` → 0 (hoje 2); `{x.toFixed(2)}` novo em JSX faz `npm run lint` falhar com a mensagem "use formatCurrency de src/lib/format"
* Impacto: A · Esforço: M · Risco: M
* Depende de: E136, E141, E144
* Status: [ ]

#### E148 — Travar botão e campo criados sem os componentes do sistema

* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: 639 `<button>` crus em 315 arquivos e 78 campos crus em 57 não herdam altura, foco e estado de espera.
* Usuário percebe: Botões e campos novos nascem com a altura e a reação certas.
* Evidência: `src/components/mobile/SmartMobileNav.tsx:112` · `src/components/expert/FlowFilterSections.tsx:61` · `src/pages/products/SellerCartsPage.tsx:894` · `.github/workflows/ci-security-drift.yml:59` — base congelada: 639 `<button>` (76% já usam `<Button>`: 1.991 de 2.630) e 78 `<input|select|textarea>` (92% já usam o componente) · NÃO VERIFICADO VISUALMENTE
* Mudança: regra F no check-design-ratchet.mjs, criado em E145: `<button`, `<input`, `<select` e `<textarea` fora de src/components/ui; o que já existe entra na base com UPDATE_BASELINE=1. Acrescentar também `node scripts/check-outline-none.mjs` ao passo "Gate 1.9 — Dívida técnica" de deploy-gates.yml, para rodar na PR; o passo de ci-security-drift.yml, que roda só depois do merge, fica como está
* Arquivos: `scripts/check-design-ratchet.mjs`, `.design-ratchet-baseline.json`, `package.json`, `.github/workflows/deploy-gates.yml`
* Aceite: `grep -c 'outline-none' .github/workflows/deploy-gates.yml` → 1 ou mais (hoje 0); `<button` novo fora de components/ui faz `node scripts/check-design-ratchet.mjs` sair com 1
* Impacto: M · Esforço: P · Risco: B
* Depende de: E074, E145
* Status: [ ]

#### E149 — Refazer a página de tokens para mostrar o padrão que vale hoje

* Onda: 10 Blindagem
* Tipo: Correção
* Problema: A página se chama "Orange Premium" e mostra azul, afirma "WCAG AA validado" sem medir e não mostra escala de texto, alturas de controle, espaços, camadas nem estados. (/admin/design-tokens)
* Usuário percebe: A página de referência mostra o padrão que vale.
* Evidência: `src/pages/admin/AdminDesignTokensPage.tsx:172` · `src/pages/admin/AdminDesignTokensPage.tsx:182` · `src/pages/admin/AdminDesignTokensPage.tsx:186` · `src/pages/admin/AdminDesignTokensPage.tsx:210` · `src/pages/admin/AdminDesignTokensPage.tsx:323` — 10 seções hoje, 0 das 6 que faltam: 8 papéis de texto, alturas 32/36/40/44, espaços, camadas z, tabela e formulário de exemplo, estados (vazio, erro, carregando)
* Mudança: título da página e da aba → "Padrão visual"; seção 1 → "1. Cor principal"; frase da linha 323 → texto em português sem "orange"; selo "WCAG AA validado" sai e, na seção de contraste, cada par mostra a razão calculada na hora com getComputedStyle. Criar src/components/admin/design-tokens/DesignPadraoBlocks.tsx com as 6 seções novas, em listas fixas de classes como as que a página já usa: 8 papéis de texto (E050), alturas 32/36/40/44, espaços 4 a 64, camadas z nomeadas, tabela e formulário de exemplo, estados (vazio, erro, carregando), usando só componentes de src/components/ui e dados fixos. A página importa esses blocos
* Arquivos: `src/pages/admin/AdminDesignTokensPage.tsx`, `src/components/admin/design-tokens/DesignPadraoBlocks.tsx`
* Aceite: `grep -ciE 'orange|WCAG AA validado' src/pages/admin/AdminDesignTokensPage.tsx` → 0 (hoje 4); as 6 seções aparecem na tela
* Impacto: M · Esforço: M · Risco: B
* Depende de: E050, E051, E052, E054, E072, E075
* Status: [ ]

#### E150 — Comparar a imagem da página de padrão a cada merge

* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: O workflow visual-tests.yml, que roda no merge e à noite, compara só 2 telas de teste (calendário e anel da revista); mudança em botão, campo ou tabela passa sem comparação. (/__visual/padrao (nova, sem login))
* Usuário percebe: Uma mudança que estrague botões, campos ou tabelas em muitas telas gera aviso logo depois do merge, sem esperar alguém reclamar.
* Evidência: `.github/workflows/visual-tests.yml:99` · `.github/workflows/visual-tests.yml:100` · `src/routes/AppRoutes.tsx:21` · `.github/workflows/deploy-gates.yml:263` · `.github/workflows/visual-tests.yml:5` — 2 specs no visual-tests.yml; 9 telas de teste em src/pages/__visual, nenhuma com o conjunto de componentes · NÃO VERIFICADO VISUALMENTE
* Mudança: criar src/pages/__visual/DesignPadraoHarness.tsx (os blocos de src/components/admin/design-tokens/DesignPadraoBlocks.tsx, criados em E149, com dados fixos), registrar a rota /__visual/padrao em AppRoutes.tsx no mesmo molde das outras (só em desenvolvimento) e e2e/ui/design-padrao-visual.spec.ts em 375 e 1366, tema escuro e claro (4 imagens). Acrescentar o spec ao passo do Playwright de visual-tests.yml e à lista PROTECTED de check-visual-baselines.mjs. Gerar as imagens com o workflow update-snapshots.yml (spec do design-padrao, project chromium-public, mode push na branch da etapa). Não religar os testes de tela nas PRs (decisão já tomada)
* Arquivos: `src/pages/__visual/DesignPadraoHarness.tsx`, `e2e/ui/design-padrao-visual.spec.ts`, `e2e/ui/design-padrao-visual.spec.ts-snapshots/`, `src/routes/AppRoutes.tsx`, `.github/workflows/visual-tests.yml`, `scripts/check-visual-baselines.mjs`
* Aceite: `grep -c 'design-padrao-visual' .github/workflows/visual-tests.yml` → 1 (hoje 0); `node scripts/check-visual-tests-specs.mjs` e `node scripts/check-visual-baselines.mjs` saem com 0; mudar a altura do Button em 4px faz `npx playwright test --project=chromium-public e2e/ui/design-padrao-visual.spec.ts` falhar
* Impacto: A · Esforço: M · Risco: B
* Depende de: E149
* Status: [ ]

### Backlog além das 150

157 achados confirmados que ficaram abaixo do corte de impacto. Só os títulos, por onda.

**Quebras de design**

- Permitir quebra de linha no cabeçalho de Conexões para os botões caberem
- Fazer as 9 abas de Chaves MCP caberem ou rolarem dentro da tela
- Fazer a tabela de promessas caber em 1366
- Tirar o tour de Tendências de baixo do botão "+"
- Trocar as 3 colunas fixas dos resultados de produto por 1 coluna no celular
- Retirar a aba "Tokens suspeitos", que abre vazia
- Impedir que o cabeçalho do Magic Up esmague o ícone e quebre o selo no celular
- Impedir que a tabela do pedido corte o Subtotal no celular
- Abrir o histórico de buscas junto do botão no celular
- Corrigir as interrogações no lugar de acentos nos textos do Kit Maker

**Fundação**

- Unificar os dois azuis: brand-primary/cart e primary
- Trocar as classes brand-primary-100…800, que não existem
- Trocar as opacidades de cor que o CSS não gera (/3, /4, /6, /8, /12, /98)
- Alinhar as classes shadow-soft e shadow-medium aos tokens de mesmo nome
- Trocar os valores laranja que sobraram nos tokens base
- Usar uma única largura e margem de página na administração
- Usar camadas nomeadas no lugar de z-index soltos
- Limitar as animações às propriedades que mudam
- Reduzir a borda padrão a 1 px
- Reduzir as sombras coloridas e arbitrárias à escala sm/md/lg
- Trocar as medidas h-4.5, w-4.5 e h-13, que não existem
- Corrigir as cores escritas como rgba(var(--primary)), que o navegador ignora
- Remover os componentes base e de layout sem nenhum uso
- Apagar as variáveis de cor mortas e repetidas
- Remover as classes CSS próprias que ninguém usa
- Deixar cada animação declarada em um só arquivo

**Fontes e proporções globais**

- Levar para 12 px os textos minúsculos na administração
- Carregar só os pesos de fonte usados
- Remover as declarações de fonte que só procuram no computador da pessoa
- Corrigir a ordem dos títulos no celular: text-4xl menor que text-3xl
- Trocar as cores soltas por cores do sistema na administração

**Componentes base**

- Aumentar os botões das janelas de confirmação
- Fazer a lista de seleção ficar parada e com foco só no teclado
- Deixar as etiquetas (Badge) paradas
- Parar de pintar os rótulos de campo de azul ao passar o mouse
- Evitar que o texto do menu engrosse ao ser destacado
- Dar a mesma moldura a menus, listas e janelas
- Dar contraste aos ícones dos indicadores coloridos
- Igualar os campos de busca de cliente
- Eliminar as variantes repetidas do botão
- Ligar as dicas (tooltip) às cores do tema
- Migrar as tabelas escritas à mão para o componente Table
- Trocar as listas nativas do navegador pelo Select do sistema
- Usar uma única paginação
- Traduzir os textos em inglês da paginação e do painel lateral
- Tirar o vermelho do atalho "Hoje" no seletor de data
- Afinar a barra de progresso padrão

**Telas das tarefas frequentes**

- Compactar os destaques para o catálogo aparecer ao abrir
- Fazer a página da revista caber na altura da tela
- Subir os produtos favoritos para a primeira dobra
- Compactar o topo do editor de revista para a revista aparecer mais cedo
- Manter "Adicionar foto" e "Dispensar" lado a lado na tabela
- Mostrar o nome do produto como título na edição
- Usar a coluna de filtros vazia para alargar a lista de produtos do Match
- Exibir o nome do produto em cada card do comparador
- Ancorar o resultado do Magic Up abaixo do cabeçalho ao rolar
- Alinhar o tour do Kit Maker ao caminho recomendado pela própria tela
- Alinhar os números e a linha do tempo do orçamento
- Reduzir a barra de botões da revista do cliente
- Mostrar a capa inteira na miniatura da revista e tirar o selo de cima dela
- Aumentar o número de etapas visíveis no funil
- Dar destaque ao nome do cliente e aos valores comprados
- Alinhar a linha das etapas do mockup com os círculos

**Demais telas**

- Encurtar os códigos longos e a linha da tabela de vídeos
- Acertar a ordem dos títulos em Permissões: hoje o da página é o menor
- Trocar a pizza "Por Função" por barras com nome inteiro
- Mostrar o e-mail da pessoa e o custo em formato brasileiro no Consumo de IA
- Reduzir os indicadores do Dashboard de Orçamentos e abrir espaço para os gráficos
- Usar verde para login com sucesso e alerta para taxa de falha alta
- Dar largura ao nome e à descrição do workflow
- Reduzir os 30 botões azuis "Consultar" a ações secundárias
- Tirar o destaque máximo de "Forçar logout global"
- Mostrar o produto pelo nome e remover o vazio do cartão "Padrão Global"
- Compactar os cartões do topo para caberem 8 linhas nas telas de acesso
- Usar a largura da tela no pedido
- Caber a matriz de acesso na tela e mostrar o nome dos filtros
- Fazer o contador vermelho das abas aceitar 3 dígitos
- Trocar os cartões brancos da tela de simulação pelas cores do tema e quebrar os botões no celular

**Estados e retorno**

- Não mostrar "Nenhum problema detectado" quando a auditoria não carregou
- Remover os riscos vazios quando um bloco do painel não tem dados
- Dizer o que fazer nos avisos de erro
- Não abrir o tour do BI sozinho por cima do cliente escolhido
- Permitir desfazer o "Limpar" da comparação
- Trocar o ícone de "+" nos botões que não criam nada
- Mostrar um só anel de foco no teclado
- Trocar mensagens técnicas de erro do Raio X por texto para vendedor
- Oferecer 'Tentar novamente' nos erros de Dashboard, Follow-ups e Templates
- Trocar mensagens técnicas de erro por frase simples com "Tentar novamente"
- Dizer a verdade quando a lista está vazia e oferecer o próximo passo
- Ter um único indicador de carregamento
- Avisar quando a Fila Asia e a Saúde do Banco não recebem dados

**Navegação e acessibilidade**

- Pedir confirmação antes de excluir webhooks e cadastros de gravação
- Guardar a aba aberta no endereço nas telas de uso diário
- Dizer o nome do item na pergunta de exclusão
- Tirar o link dos níveis do breadcrumb que levam à página 404
- Tornar legíveis o contador de aprovações, o "RECOLHER" e os atalhos do menu
- Fazer "Fila de aprovações" voltar para a fila de aprovações
- Trocar "Teletransporte" por "Voltar"
- Tirar o X que não fecha do aceite de termos e oferecer "Sair"
- Fazer a tecla "?" abrir só a ajuda de atalhos
- Desligar também as animações do framer-motion para quem pede menos movimento
- Guardar a aba no endereço nas telas administrativas
- Dar nome acessível aos botões só de ícone
- Definir o título da aba nas telas que hoje herdam "Catálogo de Produtos"
- Usar o mesmo nome da tela na aba, no menu e no breadcrumb
- Tirar o X que não fecha da verificação em duas etapas e rotular o campo do código
- Dar teclado e foco ao tour de boas-vindas
- Corrigir os atalhos anunciados que não funcionam ou levam a outro lugar
- Fazer os 3 links de pular funcionarem
- Nomear chaves e caixas de marcar das telas de gestão
- Dar título principal às telas que não têm nenhum
- Dar nome às caixas de busca
- Fazer CardTitle e AlertTitle respeitarem a ordem dos títulos
- Abrir o grupo do menu quando a tela atual é um subitem
- Nomear os botões do cabeçalho pelo que fazem
- Aumentar os alvos de clique abaixo de 24px no computador
- Tirar o h1 das páginas de revista exibidas dentro do sistema
- Acender só um item do menu em Métricas de Kits
- Trocar "Expandir" por "Recolher" quando o submenu está aberto

**Responsivo, textos e formatos**

- Quebrar o cabeçalho em duas linhas no celular em vez de esmagar título e botões
- Mostrar cada mockup como cartão no celular para as ações ficarem visíveis
- Levar a pessoa até os resultados do Match depois de escolher o produto no celular
- Trocar "Business Analytic" e termos em inglês do BI por português
- Manter o caminho em uma linha no celular
- Arrumar a ordem e os textos do cartão de entrada
- Trocar os textos confusos do formulário de orçamento
- Pôr acento nos avisos e formulários que ainda estão sem
- Trocar "T?cnica" por "Técnica" nos avisos de técnicas de gravação
- Fixar o português nos números e datas que seguem o idioma do computador
- Aplicar máscara nos campos de telefone, CNPJ e CEP que ainda aceitam qualquer texto
- Remover o aviso "Cotação: disponível em breve." que fica acima da cotação que já existe
- Mostrar o nome completo da etapa atual no celular em vez de números e palavras cortadas
- Fazer todas as mensagens iniciais do mockup pedirem a mesma coisa: a empresa
- Encaixar a barra de filtros da lista de revistas em uma linha e corrigir "1 produtos"
- Trocar 'Preview' e deixar Editar visível no orçamento
- Formatar a faixa de preço nos filtros aplicados
- Usar um só formato de data e hora
- Ligar os rótulos aos campos do Magic Up e dos filtros do painel
- Trocar "Preview" por "Prévia" ou "Visualizar"
- Traduzir "Quick View", "Reset", "Upload", "view" e os textos em inglês das notificações
- Chamar as telas de "Painel" em vez de "Dashboard"
- Mostrar peso, volume e estoque em português ("1,5 kg", "1,5 mil")
- Chamar de "orçamento" o que hoje também aparece como "proposta"
- Chamar de "cliente" quem compra, em todos os seletores
- Escrever singular e plural de verdade no lugar de "(s)"
- Devolver o tamanho dos pontos da linha do tempo de incidentes no celular
- Traduzir os nomes técnicos dos filtros, indicadores e colunas de V4 Callbacks
- Traduzir "Role", "Reset", "Share" e os status em inglês para português
- Usar "gravação" quando o texto fala só da técnica no brinde
- Trocar emojis de títulos e selos pelos ícones do sistema
- Escrever botões e itens de menu com maiúscula só na primeira palavra
- Escrever títulos, rótulos de campo e colunas com maiúscula só na primeira palavra
- Usar o campo de moeda pronto onde se digita preço
- Trocar "template" por "modelo" e "clonar" por "duplicar"
- Dar um nome só ao Kit Maker e ao Gerador de mockup
- Unificar a grafia de "E-mail", das reticências e de "Tentar novamente"

**Blindagem**

- Travar texto sem acento, com "?", com "(s)" e com termo aposentado

### Propostas além do refinamento

Mudam estrutura, fluxo ou identidade. Não são etapas; dependem de decisão do dono.

**Orçamentos, carrinhos e clientes**

- Cabeçalho único do orçamento, com total e "Enviar ao cliente" como ação principal
- Lista, Funil e Painel de orçamentos como um só seletor de visão
- Painel de negociação recolhido por padrão no Resumo
- Resumo lateral fixo do carrinho no computador
- Lista de carrinhos ao lado do carrinho aberto, no lugar das abas
- Cartões no lugar de tabela para orçamentos e carrinhos no celular
- "Novo orçamento" na ficha do cliente
- Clientes, Análise do cliente e Painel no menu lateral
- Lista de clientes com páginas e ordenação

**Catálogo e estoque**

- Super Filtro e Catálogo numa tela só, com painel recolhível
- Estoque em duas abas: consulta (vendedor) e risco (compras)
- Novidades e Reposição numa tela com alternância
- Busca por preço dentro do Super Filtro
- Painel da data comemorativa na lateral, sem empurrar os meses
- Tabela como visão inicial do comparador, destacando as diferenças
- Páginas ou carga gradual nas coleções

**Ferramentas**

- "Simulador" e "Simulador de Preços" numa ferramenta só
- Aba Histórico, "Meus mockups" e página de histórico numa só
- CEP da cotação preenchido pelo plano de volumes
- Formulário do Magic Up em etapas de uma tela
- Impressão da revista fora do layout do sistema
- Tour do Kit Maker só pelo botão "Como funciona?"
- Nome único: Revistas no lugar de Magazine, Temas no lugar de Skins
- Nomes que dizem o que a ferramenta faz ("Super Filtro", "Match", "Raio X", "Magic Up")
- Retirar `/simulacao` e `/external-db-test` das telas do produto

**BI e páginas do cliente**

- Botão "Responder ao vendedor" em `/aprovar`
- Marca e contato do vendedor nas páginas públicas
- `/aprovar` e `/aprovacao` em uma página só
- BI dividido em abas: Resumo, O que oferecer, Comparação
- Inteligência de Mercado, Tendências e BI em uma área só
- Tirar Cobertura do sistema de vendas
- Emoji fora do PDF do orçamento

**Administração**

- 13 abas de Cadastros trocadas por menu lateral agrupado
- Limites de desconto em tabela, com busca por vendedor
- Permissões, Papéis e Permissões por papel numa tela só
- Motivo obrigatório ao recusar desconto
- Escolher produto, variante e vídeo por busca, em vez de digitar o código
- Segurança, Sessões e Tentativas de login em uma área única
- 12 abas de Segurança e Acesso agrupadas em 4 temas
- Telemetria (12.199 px de altura) dividida por assunto
- 30 cartões de Diagnósticos trocados por lista com "Rodar todos"
- Aposentar Prompts IA, que avisa não ter efeito
- Tirar do menu e da produção as páginas de teste

**Estrutura geral**

- Um seletor de cliente e um seletor de produto para o sistema todo
- `ui/form.tsx` como base de todos os formulários
- Cabeçalho de página obrigatório com título, descrição e ações
- Um caminho de navegação só, aposentando o segundo componente
- Tirar "Seção atual" do cabeçalho, que repete o caminho e o título
- Páginas de entrada para CRM, Ferramentas e Mockups
- Menu Administração agrupado por assunto
- Atalhos Ctrl+Shift+N e Ctrl+Shift+C trocados por combinações livres
- Lixeira com prazo de 30 dias para itens de cadastro
