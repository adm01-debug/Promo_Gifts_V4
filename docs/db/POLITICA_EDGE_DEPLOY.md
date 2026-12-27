# Política de deploy de Edge Functions (E73)

Projeto canônico: `doufsxqlfjyuvxuezpln`.

## Caminho normal

`.github/workflows/deploy-edge-functions.yml` por `workflow_dispatch`, com `function_name` (uma ou várias,
separadas por vírgula; vazio publica todas). O recibo entra em `supabase/EDGE_FUNCTIONS_DEPLOY_LOG.md` por PR
aberta pelo próprio workflow.

## Emergência fora do fluxo (MCP ou painel)

Só com as três condições:

1. O dono autorizou e existe issue ou PR dizendo por que o fluxo normal não serve.
2. O código publicado é o mesmo que está (ou entra no mesmo dia) na `main`.
3. O deploy é registrado à mão no `EDGE_FUNCTIONS_DEPLOY_LOG.md`, no mesmo dia, com o método `emergência-MCP`.

Sem as três, a função fica diferente do repositório e o próximo deploy a sobrescreve.
