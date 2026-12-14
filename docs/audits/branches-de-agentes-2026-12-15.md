# Auditoria das branches remotas — 2026-12-15

Pedido do dono: nenhuma branch ou PR de outro agente pode ser apagada sem prova de que o
trabalho já está na `main`. Este documento registra a prova, branch por branch, e o que foi
arquivado antes da exclusão.

Base: `main` em `eb42bbb7f0` (#5442). 31 branches de agente conferidas; as 31 foram
**arquivadas em tag e apagadas** depois da prova. Nenhuma PR estava aberta para elas.

## Como a prova foi feita

Ancestralidade, `git cherry` e `git diff --stat` **não** servem aqui: o repositório usa
squash merge, então o commit nunca é ancestral, e comparar a branch com a `main` mostra
centenas de arquivos só de atraso (a branch congelou em 13/12).

Dois níveis de prova, nesta ordem:

1. **Blob idêntico por arquivo** — para cada arquivo que a branch altera desde o
   `merge-base`, comparar `git rev-parse origin/main:<arquivo>` com
   `origin/<branch>:<arquivo>`. Igual = conteúdo byte a byte igual.
2. **Presença de linha** — para cada linha adicionada pela branch (>= 20 caracteres),
   verificar se existe idêntica em algum arquivo da `main`. Pega o caso em que o mesmo
   trabalho foi reescrito com outro commit e outro nome de arquivo.

```bash
B=<branch>
MB=$(git merge-base origin/main origin/$B)
for f in $(git diff --name-only $MB origin/$B); do
  a=$(git rev-parse -q --verify origin/main:"$f"); b=$(git rev-parse -q --verify origin/$B:"$f")
  [ "$a" = "$b" ] && echo "IDENTICO $f" || echo "DIVERGE  $f"
done
```

## Resultado por branch

Todas as branches abaixo foram conferidas na `main` em `eb42bbb7f0`.

| branch | prova | veredito |
|---|---|---|
| `claude/feat-cron-expira-aprovacao-desconto-261214-0830` | migration e cron presentes, recibo `applied` | absorvida |
| `claude/feat-detalhes-categoria-261213-0315` | código em `main`; resíduo era comentário no array de dependências do `useEffect` | absorvida |
| `claude/feat-duplicar-kit-validado-261213-0245` | 4/4 blobs idênticos | absorvida |
| `claude/feat-kanban-orcamentos-ligado-261213-0235` | 4/4 blobs idênticos | absorvida |
| `claude/feat-medallion-4-3-selo-video-card-261213-1721` | `has_video` em `src/types/product-catalog.ts:157` e `src/lib/external-db/products-lightweight.ts:85`; só comentários divergiam | absorvida |
| `claude/feat-metricas-hidratacao-261213-0350` | hook ligado em `src/hooks/auth/useProfileRoles.ts:6,69,255` | absorvida |
| `claude/feat-metricas-hidratacao-261213-0530` | idem + teste de montagem em `orphan-mounts.test.ts` | absorvida |
| `claude/feat-mfa-resiliente-261213-0400` | 11/12 blobs idênticos; diálogos usam `safeMfaCall` e `mfaErrorTitle` | absorvida |
| `claude/feat-mfa-resiliente-261213-0540` | `src/lib/auth/safeMfaCall.ts` presente e ligado nos dois diálogos | absorvida |
| `claude/feat-revista-cross-device-261213-0305` | código presente; resíduo no array de dependências | absorvida |
| `claude/feat-rls-boot-261213-0520` | `validateRLSPolicies()` chamado em `AppBootstrap.tsx:5,29` | absorvida |
| `claude/feat-rls-validator-boot-261213-0340` | idem; resíduo no array de dependências | absorvida |
| `claude/feat-seed-personalizacao-grupos-261215-2100` | seed aplicada sob a versão `20261208210000` do ledger, mesmas linhas | absorvida |
| `claude/feat-splash-boot-261213-0325` | código presente; resíduo no array de dependências | absorvida |
| `claude/fix-arte-salva-url-assinada-261213-0250` | 3/4 blobs idênticos | absorvida |
| `claude/fix-catalogo-supabase-29-refs-261213-1535` | a `main` tem o mesmo `audit/supabase-reference-catalog.temporary.json` (retrato de 2026-12-12); a branch tinha subconjunto | absorvida |
| `claude/fix-e2e-logout-global-derruba-smoke-261213-1558` | 1/1 blob idêntico | absorvida |
| `claude/fix-e2e-stock-matrix-e80-261213-0215` | 4/4 blobs idênticos | absorvida |
| `claude/fix-is-admin-sem-supervisor-261213-2010` | migration `20261224230000` presente com recibo `aplicada` | absorvida |
| `claude/fix-lockdown-esteira-rpcs-261214-0915` | `20261214140000` presente na `main`; branch diferia por comentário | absorvida |
| `claude/fix-medallion-1-4-stock-freshness-261213-1500` | corpo da função presente; `ProductDetailHero` da `main` é versão posterior (`Tag` + `MinQuantityInfo` no lugar de `CloseoutBadge`) | absorvida |
| `claude/fix-medallion-1-5-asia-ingestao-261213-1400` | 520/520 linhas presentes | absorvida |
| `claude/fix-medallion-185000-so-restaura-regredidas-261213-1808` | 1/1 linha presente | absorvida |
| `claude/fix-medallion-4-2bc-acesso-anon-views-261213-1907` | `20261211013000` e `20261211014000` presentes com recibo | absorvida |
| `claude/fix-migrations-pendentes-que-falham-261213-1350` | as 3 versões com recibo `aplicada` na `main` | absorvida |
| `claude/fix-p0-suites-verde-261213-0130` | 8/8 blobs idênticos | absorvida |
| `claude/fix-seed-vision360-texto-261214-1000` | 2/3 blobs idênticos + texto do seed presente | absorvida |
| `claude/fix-suites-p0-recuperada-261213-0520` | PR #5440 mergeada; 7/8 blobs idênticos | absorvida |
| `claude/fix-views-estoque-mfa-261214-1130` | `20261214130000` presente na `main`; branch diferia por comentário | absorvida |
| `claude/infra-searchpath-2fn-produto-xbz-261213` | `20261213124000` presente com recibo `APLICADO` | absorvida |
| `copilot/feat-lote3-backend-261212-1655` | PR #5139 fechada como superada em 2026-12-13: as 50 migrations da branch foram aplicadas e as 2 restantes entraram pelas #5191/#5192; a `main` carrega as versões reais do banco e a branch era um ensaio que trocava corpos por no-ops | absorvida |

## Resíduos identificados e descartados de propósito

Nenhum resíduo era trabalho funcional perdido:

- **Array de dependências do `useEffect`** (`src/pages/magazine/PublicMagazineView.tsx`): o
  resíduo era o comentário copiado como dependência `[token, safeIdx, total, setLastPage]`.
  A `main` está em `[token, safeIdx, total, setLastPage, onPageView]` — assinatura posterior,
  mais completa. Aplicar a linha da branch seria regressão.
- **Comentários explicativos** (MFA, métricas de hidratação, RLS no boot): o código de cada
  feature está na `main`; faltava só o texto do comentário.
- **`MIGRATIONS_SYNC_LOG.md`**: em todas as branches esse arquivo divergia porque a `main`
  tem recibos mais novos. Nenhuma linha de recibo das branches era inédita.

## Arquivamento

Cada branch recebeu a tag anotada `arquivo/2026-12-15/<branch-com-hifens>` apontando para o
head no momento da exclusão. Todas estão no remoto, então o conteúdo continua recuperável:

```bash
git ls-remote --tags origin | grep "arquivo/2026-12-15/"
git branch <nome> "arquivo/2026-12-15/<branch-com-hifens>"
```

## Branches que permanecem

| branch | motivo |
|---|---|
| `main` | produção |
| `contexto`, `computador_local` | automação de máquina, republicadas sozinhas |
| `gh-pages`, `release-please--*` | publicadas por ferramenta |
| `copilot/docs-recibo-abc-curve-261214-1755` | PR #5443 aberta (recibo do `get_abc_curve`) |
| `dependabot/*` (4) | PRs #5436, #5438, #5439 abertas — bumps pendentes de decisão |