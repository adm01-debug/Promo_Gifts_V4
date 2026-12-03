# Postmortem — CI do repositório parada por ~7h sem nenhum sinal vermelho (2026-12-01/02)

> **Classe:** configuração de plataforma, não código.
> **Impacto:** 100% dos workflows (PR, push e cron) terminando em `startup_failure`; nenhum merge, nenhum gate, nenhum deploy possível. Nenhum check vermelho em nenhuma PR — os checks simplesmente **não existiam**.
> **Detecção:** por acaso, por um agente que abriu PR e estranhou a ausência de checks. Nenhum gate do repositório detectou.
> **Status:** mitigado em 2026-12-02 02:45Z. Guarda de recorrência nesta mesma PR.

## Linha do tempo (UTC)

| quando | o que |
|---|---|
| 2026-12-01 15:18 | último commit na `main` (`092af71b7`, PR #4381). CI normal. |
| 2026-12-01 19:36 | **último run com sucesso** no repositório (`Uptime Monitor`, `schedule`, `main`). |
| 2026-12-01 ~19:40–21:36 | `allowed_actions` do repositório passa a `local_only`. Nenhum commit no repo nesse intervalo. |
| 2026-12-01 21:36 | primeiro `startup_failure` observado na janela de 100 runs (`Uptime Monitor`). |
| 2026-12-01 21:36 → 2026-12-02 02:45 | **todos** os runs em `startup_failure`: `Uptime Monitor`, `Contexto para agentes de IA (1 h)`, `Quote Number Hardening — Verify`, `Static Checks`, `Deploy Gates`. |
| 2026-12-02 02:35 / 02:41 | duas PRs novas (#4383, #4384) abrem **sem check algum** — `Static Checks` e `Deploy Gates` morrem em `startup_failure`. |
| 2026-12-02 02:44 | diagnóstico: `GET /repos/{owner}/{repo}/actions/permissions` → `{"enabled": true, "allowed_actions": "local_only"}`. |
| 2026-12-02 02:45 | `allowed_actions` restaurado para `selected` com `github_owned_allowed: true`, `verified_allowed: false` e os 7 padrões de terceiros efetivamente usados. |
| 2026-12-02 02:45 | `Static Checks` despachado na `main` entra em `queued` → **CI restaurada**; os runs das duas PRs reiniciam e progridem. |

## Causa raiz

A política de Actions do repositório (Settings → Actions → General → *Actions permissions*) estava em **`local_only`**.

Nesse modo o GitHub só autoriza actions definidas **dentro do próprio repositório**. `actions/checkout`, `actions/setup-node`, `github/codeql-action`, `dorny/paths-filter` — tudo é recusado. A recusa acontece **na montagem do run**, antes de qualquer job existir: o run nasce com `conclusion: startup_failure`, `total_jobs: 0`, sem log e sem step.

Não houve mudança de código: o último commit da `main` é de 15:18Z e a CI seguiu verde até 19:36Z. A mudança foi de configuração, feita fora do repositório.

## Por que ninguém foi avisado — o que torna esta falha pior que uma CI vermelha

Três amplificadores, em ordem de gravidade:

1. **Ausência não é vermelho.** O único required check da `main` é `Gate Final - Deploy Ready` (`.github/required-checks.json`). Com `local_only`, esse check **nunca chega a ser criado**. A PR não fica vermelha: fica eternamente "esperando status". Quem olha a lista de PRs não vê erro nenhum.
2. **Todo gate do repo é um workflow.** O repositório tem dezenas de guardas (`required-checks-guard`, `ci-security-drift`, `ddl-out-of-band-detector`, `branch-protection-sentinel`). Nenhum deles podia rodar — eles próprios eram recusados na montagem. Um sistema de detecção que roda dentro da coisa detectada não detecta a coisa parar.
3. **Nada no repositório vigiava essa configuração.** `required-checks-guard.yml` conferia as regras de branch protection; nenhum arquivo, script ou workflow lia `allowed_actions`. `grep -rn "allowed_actions" docs/ scripts/ .github/` só achava menções em planos (`docs/plans/PLANO_WORKFLOWS_CI_*`), como estado observado em outubro — nunca como invariante conferida.

Agravante de contexto: os crons de observabilidade (`Uptime Monitor`, a cada ~25 min) também morriam, então o próprio sistema que deveria gritar estava mudo pelo mesmo motivo.

## Mitigação aplicada

`allowed_actions` voltou para `selected`, com a lista derivada dos `uses:` reais de `.github/workflows/**` e `.github/actions/**`:

```
github_owned_allowed: true     # actions/* e github/* (codeql-action)
verified_allowed:     false    # conjunto aberto do Marketplace; o controle é a lista explícita
patterns_allowed:
  anchore/sbom-action@*
  crazy-max/ghaction-github-labeler@*
  denoland/setup-deno@*
  dorny/paths-filter@*
  gitleaks/gitleaks-action@*
  googleapis/release-please-action@*
  supabase/setup-cli@*
```

`selected` — e não `all` — porque é o alvo registrado no AGENTS.md ("action de terceiro só da lista liberada em Settings → Actions") e em `docs/plans/PLANO_WORKFLOWS_CI_V2_100_ETAPAS_2026-10-14.md` (E96, supply chain do próprio CI). `all` resolveria a parada, mas abriria a cadeia de suprimentos.

## Guarda de recorrência (nesta PR)

- **`.github/actions-policy.json`** — SSOT da política esperada (`allowed_actions`, as duas flags, a lista de padrões), com o motivo de cada escolha.
- **`scripts/check-actions-policy.mjs`** — duas checagens independentes:
  - **estática** (sem credencial): toda action de terceiro usada nos workflows tem de estar coberta por um padrão do SSOT. Pega o caso "PR adicionou action nova e esqueceu a allowlist", que derruba em `startup_failure` o workflow que a usa. Roda em todo PR via `static-checks.yml`.
  - **viva** (token com `administration: read`): compara a política **real** do repositório com o SSOT. É esta que pega a mudança feita no painel. Sem token, resolve `inconclusive` (exit 2) e o job avisa — mesmo contrato de `scripts/check-result-contract.mjs`.
- **job `actions-policy-guard`** em `required-checks-guard.yml` — mesmo cron diário e mesmo token do guarda de branch protection; abre issue (`actions-policy-drift`, labels `ci,security`) em `schedule`/`push` e a fecha na recuperação.

### Limite honesto desta guarda

Ela só detecta o drift **quando consegue rodar**. Se `allowed_actions` voltar a `local_only`, este job morre em `startup_failure` junto com todos os outros e não abre issue nenhuma — a mesma circularidade descrita acima. O que a guarda realmente cobre:

- a janela em que a política está **errada mas não fatal** (ex.: um padrão de terceiro removido derruba só os workflows que o usam; `verified_allowed` ligado afrouxa sem quebrar) — detectada e com issue aberta;
- a checagem estática, que impede que uma PR introduza o problema;
- e, acima de tudo, deixa a invariante **escrita** em `.github/actions-policy.json`, com a remediação exata no texto do erro: a próxima vez que a CI morrer inteira, o diagnóstico é um comando, não duas horas de investigação.

Dois pontos cegos conhecidos da parte estática, acrescentados em 2026-12-02 depois que a revisão adversarial achou o segundo:

- **Dependência transitiva.** O `uses:` aninhado dentro de uma action composta de terceiro não aparece em nenhum arquivo daqui. Foi exatamente isso no incidente: `oven-sh/setup-bun` está dentro de `supabase/setup-cli`. Por isso existe `transitive_patterns` em `.github/actions-policy.json` — declarado à mão, porque não há como descobrir pelo repositório.
- **Action em subdiretório.** A documentação do GitHub não diz se um padrão de repositório (`acme/tools@*`) libera `acme/tools/sub-action@v1`: os exemplos publicados são de repositório e de owner, nunca de subdiretório. A primeira versão desta guarda comparava só `owner/repo` e dava o subdiretório como coberto — mesma classe de erro do incidente, com o gate verde. Hoje `patternCovers` compara segmento a segmento e, quando só o padrão de repositório cobre, o caso entra em `subpathCoberturaAConferir` no resultado e numa frase de ATENÇÃO no resumo: não derruba o CI (a semântica é desconhecida), mas também não passa calado como coberto.

Também em 2026-12-02: o passo que fecha a issue de drift passou a exigir `status == 'passed'`. Antes rodava em `success()`, e `static-pass` (sem token com `administration:read`, que é o caso padrão) também sai com exit 0 — ou seja, a guarda **fechava o alerta de drift sem ter lido a política viva**. Uma guarda que mente é pior que guarda nenhuma, porque a issue fechada parece confirmação.

Detecção verdadeiramente externa (um monitor fora do GitHub Actions perguntando "houve run com sucesso nas últimas N horas?") fica como pendência — ver "Próximos passos".

## Próximos passos (não cobertos por esta PR)

1. **Monitor externo de vitalidade da CI.** Qualquer coisa que rode fora do GitHub Actions (cron no Supabase via `pg_cron` + edge function, ou o n8n já usado pelo projeto) consultando `GET /repos/{owner}/{repo}/actions/runs?per_page=20` e alertando quando **todos** os runs recentes forem `startup_failure` ou quando não houver run concluído há mais de N horas. É o único desenho que não compartilha o ponto de falha.
2. **Quem mudou e por quê.** O audit log de quem alterou a configuração está em Settings → Logs → Audit log (não acessível por API nesta sessão). Vale olhar: se foi automação, ela vai repetir.
3. **`required_approving_review_count: 0` + `bypass_actors` no ruleset da `main`** (P0 #37/#39 da auditoria de 2026-11-28): enquanto o único required check pode simplesmente deixar de existir e nenhuma aprovação humana é exigida, a `main` não tem porteiro real. São decisões do dono.
