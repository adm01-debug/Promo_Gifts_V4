# Auditoria byte-a-byte das 243 branches locais (2026-12-09)

Objetivo: garantir que nenhum trabalho parcial de outro agente foi descartado. Metodo: para cada branch
local != `main`, calcular `merge-base` com `origin/main`, extrair **cada linha adicionada** do diff e
verificar se ela existe em `origin/main:<arquivo>`.

## Numeros

- 256 branches locais; **243 auditadas** (as 13 restantes sao `main`, as duas minhas e branches sem commit).
- **44 absorvidas** por completo (nenhuma linha adicionada falta na main).
- **199 sinalizadas** com conteudo fora da main.
- **183 PRs abertas** no repo; o cruzamento branch <-> PR mostrou **141 sinalizadas ja cobertas por PR aberta
  de outro agente** e **58 sem nenhuma PR**.
- Das 58 sem PR: **67 arquivos de migration/rollback** (26 versoes unicas) + **1 arquivo de codigo**.

## Veredicto por grupo

| Grupo | Quantidade | Veredicto |
|---|---|---|
| Sinalizadas com PR aberta | 141 | Trabalho preservado na fila de PRs. Nao tocado. |
| Sem PR, conteudo ja presente na main (quase absorvidas) | ~47 | Residuo de 1 linha (SYNC_LOG, baselines, config). Nada funcional perdido. |
| Sem PR, migrations de versoes com PR aberta | 19 versoes | Cobertas pela PR do outro agente. Nao duplicadas. |
| Sem PR, migrations de bugs ja corrigidos no banco (medido) | 4 | `20261128140000` (trigger de historico ja real), `20261128190000` (guard MCP ja existe), `20261128160000` (anon sem SELECT em orders/companies/profiles/quotes/quote_items — medido), `20261205160000` (ja no ledger). |
| Sem PR, **orfao real** | **1 migration** | `20261207031500` (perf do preco direto SPOT, issue #4274) — resgatada nesta PR. |
| Sem PR, codigo | **1 teste** | `src/pages/__tests__/Index.favorite-picker.test.ts` — duplicata do teste que ja entrou no trem de PRs `claude/feat-trem-15-prs-261209-0630`. |

## Bugs de producao medidos com `psql` (nao supostos)

| Item | Estado em 2026-12-09 | Cobertura |
|---|---|---|
| `fn_system_health_summary` | aborta (referencia `_bkp_kit_dims_20260619`) | PR aberta de outro agente |
| `get_abc_curve` | quebrada (`product_variants.price_1` inexistente) | PR aberta de outro agente |
| `ai_workflows` / `ai_workflow_runs` | nao existem | PR aberta de outro agente |
| buckets `avatars` / `mockup-assets` | publicos | PR aberta de outro agente |
| `frontend_telemetry` policy SELECT | 0 | PR aberta de outro agente |
| `asia_image_import_queue` em `uploading` | 9 itens presos | PR aberta de outro agente |
| `vw_packaging_health` grant `authenticated` | `false` | PR aberta de outro agente |
| indice `supplier_sku` em `variant_supplier_sources` | **ausente** | **esta PR** |
| `supplier_categories.ignorar_na_categorizacao` | 0 | PR aberta de outro agente |
| `fn_produtos_categoria_a_revisar` | 0 | PR aberta de outro agente |
| `seller_discount_limits.approval_required_above` | nenhuma funcao le | PR aberta de outro agente |
| grants `anon` em tabelas sensiveis | todos `false` | ja resolvido |

Conclusao: a fila de 183 PRs cobre praticamente todo o trabalho pendente dos outros agentes; o unico
conteudo realmente orfao era a migration de performance desta PR.
