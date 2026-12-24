# Reconfirmação — `devin/probe-e184-legacy-refs` (2026-12-10)

**Veredito mantido: FECHAR (G-cat probe).** Dossiê original: `devin-probe-e184-legacy-refs.md` (sessão 2026-11-01, main `d2033d9237`).

## Prova de hoje
- `git ls-remote origin refs/heads/devin/probe-e184-legacy-refs` → **vazio**. Branch não existe mais no remoto.
- `main` hoje: `6e69ee3971a94c34dd32ebb40b980f3f33f3e2bb` (2026-12-10), ~25 dias e dezenas de PRs além do SHA da última verificação (11/01).
- Motivo de fundo (herdado, ainda válido porque main só avançou): probe do Devin para E184 concluído pela PR #2891. Reconfirmado hoje via `github_graphql`: `state=MERGED`, `mergedAt=2026-11-01T20:20:13Z` — sem alteração desde a última verificação.
- Sem perda de trabalho: nenhuma afirmação acima depende de estado que main possa ter perdido — ou o conteúdo já estava absorvido/mergeado, ou aplicar a branch seria regressão.

**Status: CONFIRMADO — veredito de 11/01 se mantém hoje, com a branch já removida do remoto.**
