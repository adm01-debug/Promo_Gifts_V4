# Runbook — Kit Maker: publicar, reverter e recuperar

Projeto: `doufsxqlfjyuvxuezpln`. Camadas: banco (`custom_kits`, RPC `save_custom_kit_atomic`), edges
(`kit-ai-builder`, `kit-identity-suggest`) e site (`src/pages/kit-builder`, `src/hooks/kit-builder`).

## Ordem de publicação

1. **Banco**, só com mudança aditiva (coluna ou função nova que o site antigo ignora), por `db-apply-migration.yml`.
2. **Edge**, por `deploy-edge-functions.yml`.
3. **Site**, por merge na `main`.

Remoção de coluna ou mudança de assinatura vai em uma entrega posterior, depois do site novo no ar.

## Reversão (ordem inversa)

1. Site: `ROLLBACK_DEPLOY.md` (Instant Rollback e `git revert`).
2. Edge: reverter por PR e publicar de novo a função.
3. Banco: migration compensatória; coluna aditiva pode ficar.

## Conferir depois de publicar

- Salvar um kit, reabrir e conferir itens, quantidade e total.
- Erros do Kit Maker no Sentry e nos logs das duas edges.
- Gravações recusadas: o banco rejeita `total_price` diferente da soma das partes e revisão desatualizada
  (dois editores no mesmo kit).

## Recuperação

| Caso                                                               | O que fazer                                                                                                                     |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Vendedor perdeu edição não salva                                   | o site guarda cópia no navegador (`kit-builder-unload-backup-…`): reabrir o kit no mesmo navegador, sem limpar os dados do site |
| Erro "kit alterado em outra sessão"                                | recarregar a página e refazer a última alteração                                                                                |
| Kit apagado                                                        | não há lixeira: recuperar do backup do banco (PITR), só com o dono                                                              |
| Fila de automação do kit parada (`kit-ficha-*`, `kit-component-*`) | `CRON_TRAVADO.md`                                                                                                               |
