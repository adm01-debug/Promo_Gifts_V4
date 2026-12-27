# Runbook — Congelar escritores durante uma janela de release

Usar quando a release tem migration que muda ou apaga estrutura usada por quem grava (site, edges, crons,
integrações). Vários agentes e rotinas escrevem neste projeto: sem janela combinada, um sobrescreve o outro.

## Antes (quem conduz a release)

1. Avisar os outros chats e registrar no mural o que entra e o horário.
2. Conferir que não há outra PR com migration esperando aplicação nas mesmas tabelas.
3. Listar os escritores das tabelas afetadas: telas, edges, `cron.job`, webhooks de entrada, integrações.

## Durante

| Escritor                    | Como parar                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| Merge na `main`             | ninguém mergeia até o fim da janela                                                                       |
| Edge function de integração | kill switch em `system_kill_switches`                                                                     |
| Job do `pg_cron`            | `cron.alter_job(..., active := false)` por migration ou com autorização do dono; anotar quais eram ativos |
| Deploy de edge              | não disparar `deploy-edge-functions.yml` de outra entrega                                                 |

Aplicar a migration por `db-apply-migration.yml`, publicar edges e site na ordem de `KIT_MAKER.md` (banco, edge,
site).

## Depois

1. Religar só o que estava ativo antes (conferir a lista anotada).
2. Verificar um fluxo de escrita de ponta a ponta.
3. Avisar o fim da janela.
