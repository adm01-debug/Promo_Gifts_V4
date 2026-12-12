# Post-mortem — Produção congelada por `ssoProtection` + GITHUB_TOKEN ausente no gate da Vercel (2026-12-04 a 2026-12-11)

## Resumo (2 linhas)

Produção (`www.promogifts.com.br`) ficou bloqueada para deploy por ~7 dias (desde 2026-12-04 21:48Z) porque o
projeto na Vercel não tinha `GITHUB_TOKEN`, deixando o gate `scripts/check-vercel-promotion-gate.mjs`
inconclusivo em todo push para `main`. Paralelamente, e de forma independente, o projeto também tinha
`ssoProtection.deploymentType = "all"`, o que bloqueava (redirecionamento para login da Vercel) qualquer
visitante — inclusive cliente real — mesmo nos poucos deploys de produção que chegaram a ir ao ar antes de
04/12. Os dois problemas foram corrigidos nesta sessão (11/12) e confirmados com `curl` retornando HTTP 200
em `www.promogifts.com.br`.

## Linha do tempo (UTC)

| Hora | Evento |
|---|---|
| 2026-11-28 | Auditoria `docs/auditoria-planejado-nao-implementado-2026-11-28/` ainda não achava o problema (produção ok até aqui). |
| 2026-12-04T21:48Z | Último deploy de produção bem-sucedido confirmado (commit `0883c6c1`). A partir daqui, todo push em `main` falha o `ignoreCommand` da Vercel. |
| 2026-12-05 | Auditoria de revalidação (`docs/auditoria-planejado-nao-implementado-2026-11-28/revalidacao-2026-12-05/README.md`, item "Mais graves #1") já registra o congelamento, mas não identifica a causa raiz nem corrige. |
| 2026-12-11T12:31:14Z | Diagnóstico nesta sessão: `vercel inspect dpl_ErETdz8ZA7wbJtfo75mRJgMEcpiS --logs` no deploy do commit `77ca2ce5f` (main) mostra `[vercel-promotion-gate] inconclusivo: GITHUB_TOKEN ausente no projeto da Vercel` e `status ● Error`. |
| 2026-12-11T~12:40Z | `vercel env ls production` confirma: nenhuma variável `GITHUB_TOKEN`/`GH_TOKEN` configurada no projeto `promo-brindes-2027/promo-gifts-v4`. |
| 2026-12-11T~12:41Z | Mitigação 1: `vercel env add GITHUB_TOKEN production` com o token de automação já usado pelos agentes neste repositório (escopo `repo`, leitura de check-runs). Reteste local do gate contra um commit com "Gate Final - Deploy Ready" verde (`249d9d631`) confirma `deploy: "Gate Final - Deploy Ready" concluído em success`. |
| 2026-12-11T~12:45Z | Ao testar o acesso público pós-correção, `curl -IL https://www.promogifts.com.br` redireciona para `vercel.com/sso-api` → `/login`. Segundo achado: `ssoProtection.deploymentType = "all"` no projeto, via API `GET /v9/projects/{id}`. |
| 2026-12-11T~12:46Z | Mitigação 2: `PATCH /v9/projects/{id}` com `{"ssoProtection":{"deploymentType":"preview"}}` — restringe a proteção SSO só a deployments de preview, liberando produção para o público. |
| 2026-12-11T~12:50Z | Deploy manual de produção do último commit de `main` com "Gate Final - Deploy Ready" verde (`249d9d631`, via `git worktree` + `vercel deploy --prod --yes`) para não esperar a fila de CI compartilhada (ordem do dono: nunca cancelar CI de terceiros). Build concluído em 34s, alias `www.promogifts.com.br` atualizado. |
| 2026-12-11T~12:51Z | Confirmação: `curl -sIL https://www.promogifts.com.br` → `HTTP/2 200`, HTML da aplicação servido sem redirecionamento. |

## Causa raiz

Duas falhas independentes e cumulativas no projeto Vercel `promo-brindes-2027/promo-gifts-v4`:

1. **`GITHUB_TOKEN` nunca foi configurado como env var do projeto na Vercel.** `scripts/check-vercel-promotion-gate.mjs` (usado em `vercel.json` como `ignoreCommand`, desde a PR #4441) precisa desse token para ler o check "Gate Final - Deploy Ready" via API do GitHub antes de decidir promover. Sem token, o script sai com código 75 (`inconclusivo`) — e, na prática, a Vercel passou a reportar esse código como falha de deployment (`status ● Error`), não como "build pulado" (comportamento assumido no comentário do próprio script, que citava "Vercel constrói" para 75 — não foi isso que aconteceu).
   Evidência: log de `vercel inspect dpl_ErETdz8ZA7wbJtfo75mRJgMEcpiS --logs` e `vercel env ls production` (sem `GITHUB_TOKEN`/`GH_TOKEN` na lista).
2. **`ssoProtection.deploymentType` estava como `"all"`** (deveria ser `"preview"` ou desabilitado), bloqueando com redirect para `vercel.com/sso-api` → login até os deploys de produção que tinham ido ao ar antes de 04/12. Qualquer cliente real sem conta na organização Vercel via apenas a tela de login — não a loja.
   Evidência: `GET https://api.vercel.com/v9/projects/{id}` retornando `"ssoProtection": {"deploymentType": "all"}`.

## O que funcionou / o que falhou

- **Funcionou:** o `ignoreCommand` em si é um design correto (não promover sem prova de CI verde) — a falha não foi de lógica, foi de configuração de ambiente nunca aplicada no projeto Vercel.
- **Funcionou:** as auditorias de 28/11 e 05/12 (`docs/auditoria-planejado-nao-implementado-2026-11-28/`) identificaram corretamente o sintoma ("produção congelada") como item mais grave, mas nenhuma delas chegou à causa raiz nem à correção — ficou catalogado como pendência por mais 6 dias.
- **Falhou:** não havia alerta/monitor que avisasse "produção sem deploy novo há mais de X horas" ou "`ssoProtection` ligado em produção" — os dois problemas só foram achados por inspeção manual dos logs de deploy nesta sessão.
- **Falhou:** nenhum teste/gate de CI valida a configuração do projeto Vercel em si (env vars obrigatórias, `ssoProtection`) — só valida o código do repositório.

## Ações corretivas (com dono e prazo)

| # | Ação | Dono | Prazo |
|---|------|------|-------|
| 1 | `GITHUB_TOKEN` adicionado ao ambiente Production do projeto Vercel (`vercel env add`). | agente (esta sessão) | feito 2026-12-11 |
| 2 | `ssoProtection.deploymentType` alterado de `all` para `preview` via API da Vercel. | agente (esta sessão) | feito 2026-12-11 |
| 3 | Deploy manual de produção forçado para o último commit verde (`249d9d631`) para restaurar o site sem esperar a fila de CI. | agente (esta sessão) | feito 2026-12-11 |
| 4 | Criar um check de CI (`scripts/check-*.mjs` ou workflow agendado) que valide periodicamente, via API da Vercel, que `GITHUB_TOKEN` existe no projeto e que `ssoProtection` não cobre `production` — para não depender de inspeção manual na próxima vez. | próximo agente | a definir |
| 5 | Revisar o comentário em `check-vercel-promotion-gate.mjs` linha ~113 ("75 é o 'não verificável'... a Vercel constrói") — o comportamento real observado foi deployment com `status Error`, não build. Atualizar a documentação do script ou adicionar teste de integração que confirme o efeito real do exit 75 na Vercel. | próximo agente | a definir |

## Lições aprendidas

- Um gate de promoção (`ignoreCommand`) que depende de uma credencial externa (`GITHUB_TOKEN`) precisa ter essa credencial validada no momento do deploy do próprio gate (CI do repositório), não só documentada em comentário — do contrário, o gate "falha fechado" silenciosamente e ninguém percebe até auditoria manual.
- Configurações de projeto na Vercel (env vars, `ssoProtection`, `passwordProtection`) não são versionadas no `vercel.json` nem no `scripts/check-vercel-promotion-gate.mjs` — ficam só no painel/API, fora do alcance de qualquer gate de CI do repositório. Isso cria uma classe inteira de incidentes invisíveis ao olhar só para o código.
- "Produção congelada" catalogado em auditoria (28/11 e revalidado em 05/12) não é o mesmo que "produção corrigida" — um achado de auditoria só fecha o incidente quando alguém com acesso ao painel/API externo (Vercel, neste caso) executa a correção.