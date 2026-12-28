# Runbook — Rollback de deploy

Voltar primeiro, entender depois. Severidades em `docs/incident-response.md`.

## Site (Vercel)

1. No painel da Vercel, abrir o projeto e usar **Instant Rollback** no último deployment de produção bom.
2. Abrir PR com `git revert` do commit que quebrou; sem isso o próximo merge republica o defeito.
3. Confirmar no site e no workflow `Uptime Monitor`.

## Edge function

Reverter o commit por PR e rodar o workflow `deploy-edge-functions.yml` com `function_name` da função afetada.

## Banco

Migration não se desfaz sozinha. Se houver arquivo em `supabase/rollbacks/<versão>_rollback.sql`, levar o
conteúdo para uma migration compensatória nova e aplicar por `db-apply-migration.yml`. Recuperação por PITR
apaga o que foi gravado depois do ponto escolhido: só com o dono.

## Depois

Registrar em `docs/INCIDENTS/` (SEV1/SEV2, em até 48 h).
