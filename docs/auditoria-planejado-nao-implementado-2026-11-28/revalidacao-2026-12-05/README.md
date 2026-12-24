# Revalidação 2026-12-05 — o que falta do catálogo de 2026-11-28

> Repositório público: nos itens de segurança e nos P0 a evidência técnica foi omitida, como na auditoria de 28/11; a versão completa foi entregue ao dono em privado.

Base: `main` 1e05da7b (2026-12-05 ~03h UTC), banco de produção `doufsxqlfjyuvxuezpln` (só leitura), status de deploy no GitHub e edge functions publicadas.
Método: 25 agentes, um por arquivo de `dominios/`, revalidaram as 4.312 linhas. Mais 5 varreduras transversais:
- os 204 itens dados como resolvidos;
- o efeito real dos commits de 28/11 a 05/12;
- regras de negócio × código × banco;
- docs novos depois de 28/11;
- issues, crons e lints.

## Resultado

Faltam **3.782 de 4.312** itens (88%): 111 foram resolvidos e 419 foram superados.

| Situação | P0 | P1 | P2 | P3 | Total |
|---|---:|---:|---:|---:|---:|
| Planejado, nunca começado | 8 | 116 | 477 | 660 | **1261** |
| Começado e parado no meio (parcial) | 19 | 169 | 868 | 621 | **1677** |
| Órfão (código/migration solto, sem uso) | 0 | 19 | 142 | 209 | **370** |
| Abandonado | 0 | 7 | 41 | 74 | **122** |
| Implementado errado | 2 | 25 | 15 | 3 | **45** |
| Não verificável daqui (painel/dono) | 9 | 17 | 93 | 188 | **307** |
| Superado (perdeu o sentido) | 0 | 2 | 49 | 368 | **419** |
| Resolvido | 25 | 50 | 26 | 10 | **111** |

Pendente por severidade: **P0 38 · P1 353 · P2 1.636 · P3 1.755**.

Fora do placar acima, as varreduras transversais apontaram mais 28 casos de "implementado errado", em parte repetidos entre si e com os domínios. Detalhe no Anexo B. Também acharam cerca de 10 itens novos catalogados depois de 28/11, que estão nos Anexos A e B.

### Por domínio

| Domínio | Linhas | Pendente | Não iniciado | Parcial | Órfão+abandonado | Errado | Não verificável | Superado | Resolvido |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| banco-migrations-rls | 629 | **485** | 179 | 261 | 17 | 6 | 22 | 118 | 26 |
| docs-governanca-processo | 486 | **415** | 204 | 151 | 18 | 0 | 42 | 70 | 1 |
| testes-qa-e2e | 435 | **410** | 135 | 206 | 34 | 2 | 33 | 21 | 4 |
| ci-workflows-gates | 423 | **364** | 161 | 175 | 19 | 2 | 7 | 52 | 7 |
| kit-maker | 346 | **326** | 36 | 262 | 23 | 2 | 3 | 5 | 15 |
| catalogo-produtos-medallion | 295 | **263** | 71 | 85 | 92 | 5 | 10 | 30 | 2 |
| ui-design-a11y-mobile | 260 | **241** | 75 | 97 | 49 | 1 | 19 | 15 | 4 |
| auth-rbac-seguranca | 269 | **220** | 64 | 84 | 25 | 5 | 42 | 29 | 20 |
| infra-deploy-observabilidade | 220 | **203** | 74 | 57 | 15 | 2 | 55 | 12 | 5 |
| orcamentos-quotes | 181 | **155** | 68 | 45 | 37 | 3 | 2 | 17 | 9 |
| edge-functions | 147 | **136** | 51 | 53 | 22 | 0 | 10 | 5 | 6 |
| outro | 127 | **117** | 14 | 25 | 58 | 2 | 18 | 9 | 1 |
| mockup-magicup-ia | 112 | **106** | 33 | 43 | 21 | 6 | 3 | 5 | 1 |
| clientes-crm-integracoes | 96 | **91** | 20 | 32 | 19 | 3 | 17 | 4 | 1 |
| estoque-fornecedores-frete | 98 | **89** | 25 | 33 | 19 | 0 | 12 | 7 | 2 |
| notificacoes-comunicacao | 65 | **57** | 23 | 14 | 10 | 3 | 7 | 4 | 4 |
| bi-inteligencia-relatorios | 70 | **57** | 14 | 29 | 8 | 3 | 3 | 11 | 2 |
| magazine-revista | 53 | **47** | 14 | 25 | 6 | 0 | 2 | 5 | 1 |

### Quem destrava os 391 P0/P1

Cerca de 60% é **código** (agente faz), cerca de 21% é **decisão de negócio** do dono e cerca de 19% é **ação do dono** em painel, conta ou rotação de chave. Lista completa no [Anexo A](anexo-a-pendentes-p0-p1.md).

## Mais graves

1. **Produção congelada no commit 0883c6c1 desde 2026-12-04 21:48Z.** A trava de promoção da Vercel (PR #4441, `vercel.json` `ignoreCommand` → `scripts/check-vercel-promotion-gate.mjs`) derruba todo deploy de produção da `main`. Confirmado: status "Vercel: Deployment has failed" em 1e05da7b (03:04Z) e em b1917a12 (04:37Z).
2. **Edge functions corrigidas em 03 e 04/12 não foram publicadas.** As versões no ar são de 01/12:
   - `manage-users` v284: usuário desativado segue logado;
   - `step-up-verify` e `send-transactional-email`: o código de confirmação não chega;
   - `bitrix-sync`.
3. **Alçada máxima de desconto cobrada só no navegador** (P0 #56, dado como resolvido).
4. **Preço do orçamento normal e do de kit sem validação completa no servidor** (P0 #61 e #62, dados como resolvidos).
5. **Kit Maker:** custo de personalização sem validação no servidor (P0 #4).
6. **Migrations mergeadas sem efeito no banco:**
   - `20261130011644`: correção de isolamento por organização em 3 tabelas do catálogo, não aplicada;
   - `20261203190000`: duplicada e órfã; a matriz de status vale pela `20261130015420`.
7. **Testes P0 novos, bateria SQL do Kit Maker e `e2e/flows/p0` não rodam em nenhum workflow.** A malha E2E noturna falha todo dia.
8. **Telas que parecem prontas e não fazem nada:**
   - `/admin/workflows`;
   - o assistente de IA do mockup;
   - técnicas de gravação, que gravam numa tabela e listam outra;
   - o badge "Visualizado", que lê uma tabela vazia.
9. **`process-queue` marca como lidas todas as notificações** a cada 10 minutos.
10. **Detecção de novo dispositivo** só roda no login Google: `user_known_devices` tem 0 linhas.

P0 que dependem do dono:
- repo público, ruleset com bypass de admin e 0 aprovações;
- recibos de rotação (service_role, senha E2E, Asia, Só Marcas, PAT da VPS, Cloudflare Stream);
- PITR nunca confirmado e nenhuma cópia dos dados fora do Supabase;
- 56 de 86 perfis de teste em produção;
- MFA para vendedor;
- estoque SPOT parado em 23/06.

## Atualizações depois da base

- `20261205013000` (revoga anon em `fn_variant_stock_freshness`) **já está no ledger de produção** (recibo na PR #4457). O item do Anexo B que a dá como "não aplicada" está superado.
- A produção continua congelada no HEAD b1917a12.

## Anexos

- [Anexo A: P0/P1 pendentes](anexo-a-pendentes-p0-p1.md). Item, status, tipo (código, decisão, dono) e o que falta.
- [Anexo B: implementado errado](anexo-b-implementado-errado.md). Evidência e impacto.
- [Anexo C: mudanças de status desde 28/11](anexo-c-mudancas-de-status.md). Evidência de cada mudança.
- [Anexo D: notas de método por agente](anexo-d-notas-por-agente.md).

## Limites

- **P2/P3 não foram rechecados um a um.** Nas áreas que nenhum commit, migration ou doc tocou desde 28/11, eles mantêm a verificação de 28/11.
- **307 itens são "não verificáveis" daqui:** painel do Supabase, Vercel, chaves de fornecedor, config de Auth. A listagem de deploys da Vercel via MCP deu 403. O estado de deploy foi lido pelos status de commit no GitHub.
- **Contagens de "implementado errado":** os 45 são linhas do catálogo. As varreduras transversais repetem parte deles; não some os dois números sem deduplicar.
