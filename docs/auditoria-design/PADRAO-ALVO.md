# Padrão-alvo — Promo Gifts V4

Base: commit `c88dde3` (23/12/2026). O padrão foi escolhido pelo que **já predomina** no código: a meta é a menor mudança possível até tudo ficar igual. Nada aqui muda menu, fluxo, estrutura de tela, azul da marca ou tema escuro.

Como ler: **Parte A** serve para qualquer sistema da empresa. **Parte B** é só deste sistema. **Parte C** é a tabela que o executor usa para trocar valor antigo por token.

---

## Parte A — Regra comum (reaproveitável)

### A1. Escala de texto — 8 papéis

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

### A2. Espaço — grade de 4 px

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

### A3. Forma

| Item | Valores |
|---|---|
| Raio | `rounded-sm` 8 (selo, miniatura) · `rounded-md` 12 (botão, campo, item de lista) · `rounded-lg` 16 (card, modal) · `rounded-full` (avatar, pílula, ponto) |
| Sombra | `shadow-sm` (card) · `shadow-md` (menu, popover) · `shadow-lg` (modal). Sem brilho colorido |
| Borda | 1 px, uma cor (`border-border`); campo usa `border-input-border` |
| Camada | `z-base` 0 · `z-raised` 10 · `z-sticky` 20 · `z-header` 30 · `z-fab` 40 · `z-overlay` 50 · `z-toast` 60 · `z-tooltip` 70 |
| Movimento | 150 ms (cor, foco) · 200 ms (abrir, mover) · 250 ms (painel). Curva única `cubic-bezier(0.4, 0, 0.2, 1)`. Botão não sobe nem encolhe. `prefers-reduced-motion` desliga |

### A4. Controles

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

### A5. Tabela

- Cabeçalho de 40 px, fixo ao rolar; linha de 48 px (uma linha de texto) ou 56 px (duas).
- Texto à esquerda. Número, moeda, quantidade e percentual à direita com `tabular-nums`, inclusive o título da coluna.
- Texto longo corta com reticências **e** dica com o texto completo.
- Em 1366×768: primeiro registro visível até y = 300 px e pelo menos 8 linhas sem rolar.
- No celular: cartão por registro, ou rolagem lateral com a primeira coluna fixa.
- Paginação única: `Pagination` de `src/components/ui/pagination.tsx`.
- Vazio, carregando e erro sempre dentro da moldura da tabela.

### A6. Formulário

Rótulo sempre visível acima do campo · obrigatório marcado com `*` · erro abaixo do campo dizendo como corrigir, só depois de sair do campo ou de tentar enviar · máscara pt-BR para CNPJ, CPF, CEP, telefone e moeda · texto de ajuda em `text-caption`.

### A7. Retorno ao usuário

Toda busca tem carregando (esqueleto do mesmo tamanho do conteúdo), vazio (o que é + o que fazer) e erro (o que houve + botão "Tentar novamente"). Toda ação confirma sucesso ou falha. Exclusão pede confirmação **citando o nome do item**.

### A8. Texto

- pt-BR. Capitalização de frase ("Novo orçamento", não "Novo Orçamento"). Nome próprio de ferramenta mantém maiúscula (Magic Up, Kit Maker).
- Botão começa com verbo.
- Um termo por conceito (tabela em B4).
- Data `dd/mm/aaaa`, hora `HH:mm`, moeda `R$ 1.234,56`, decimal com vírgula. Só pelas funções de `src/lib`.

### A9. Largura de conteúdo

Lista, painel, catálogo e detalhe: largura útil inteira, teto de 1920 px. Formulário de uma coluna e configuração: 960 px centralizado. Texto corrido: 65 caracteres.

### A10. Tela aprovada

Nenhum espaço vazio, nenhuma quebra e nenhum elemento fora de proporção em 375, 1366 e 1920 px, com nome de 80 caracteres, valor de 9 dígitos, lista vazia, 1 item e centenas.

---

## Parte B — Próprio deste sistema (identidade, não muda)

### B1. Duas camadas de token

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

### B2. Fontes

- Interface: **Plus Jakarta Sans** 400, 500, 600 e 700.
- Marca e títulos: **Outfit** 600 e 700 (`font-display`), só em `text-page`, `text-section`, `text-metric` e `text-display`.
- Código, SKU e atalho: monoespaçada do sistema (`font-mono`).

### B3. Tela de trabalho × vitrine

Vitrine: `/login`, `/reset-password`, `/forgot-password-confirmation`, `/auth/callback`, `/unauthorized`, `/termos`, `/privacidade`, 404, `/revista-publica/:token`, `/r/:token`, impressão da revista, `/aprovar/:token`, `/aprovacao/:token` e o modo apresentação. **Todo o resto é tela de trabalho.**

### B4. Um termo por conceito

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

## Parte C — Tabela de migração (valor atual → token)

Ocorrências contadas em `src/**/*.{ts,tsx}` sem testes.

### C1. Texto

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

### C2. Peso, linha e tracking

| Atual | Ocorrências | Vira |
|---|---|---|
| `font-black`, `font-extrabold` | 61 | `font-bold` |
| `font-light` | 2 | `font-normal` |
| pesos 450, 550, 650, 800 e 850 no CSS global | `src/index.css` | 400, 500, 600 e 700 |
| `leading-[…]` | 21 | a altura do papel |
| `tracking-widest`, `tracking-[…]` | 119 | 0,04em em rótulo; 0 no resto |

### C3. Cor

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

### C4. Espaço e forma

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

### C5. Controles

| Atual | Ocorrências | Vira |
|---|---|---|
| `<Button size="sm" className="h-7 …">` e outras alturas menores que o mínimo da variante | 605 (sem efeito hoje: o `min-h` da variante vence) | `size="xs"` ou `icon-xs`; `h-9` → `sm` ou `icon-sm` |
| Botão `default` 44 / `icon` 44 / campo 44 | base | 40 / 40 / 40 |
| Botão `lg` 48, `xl` 56 | 27 / 0 | 40 em trabalho; 48 só em vitrine |

---

## Referências de proporção

Consultadas em 23/12/2026. Servem para calibrar tamanho, não para copiar aparência.

| Produto | O que serve | Número | Fonte |
|---|---|---|---|
| Shopify Admin (Polaris) | corpo de trabalho pequeno, título de página contido | corpo 13 px, título de card 14 px, título grande 20 px | pacote [`@shopify/polaris-tokens` 9.4.2](https://www.npmjs.com/package/@shopify/polaris-tokens), variáveis `--p-text-body-md-font-size`, `--p-text-heading-md-font-size`, `--p-text-heading-lg-font-size` |
| IBM Carbon | tabela densa com altura padronizada | linhas de 24, 32, 40, 48 e 64 px; padrão 40; texto e cabeçalho 14 px; título da tabela 20 px | [Data table – style](https://carbondesignsystem.com/components/data-table/style/) e [usage](https://carbondesignsystem.com/components/data-table/usage/) |
| HubSpot CRM | tela de registro: tirar margem, reduzir linha e uniformizar fonte para caber mais | antes viam-se só 1 a 3 atividades em notebook | [Rethinking HubSpot's record design](https://product.hubspot.com/blog/rethinking-hubspots-record-design-with-usability-in-mind) |

Conclusão aplicada: corpo de 14 px, linha de 48 px e título de 24 px deixam este sistema um pouco mais folgado que os três, sem voltar aos títulos de 30 px e às linhas de 71 px (valor do meio) de hoje.
