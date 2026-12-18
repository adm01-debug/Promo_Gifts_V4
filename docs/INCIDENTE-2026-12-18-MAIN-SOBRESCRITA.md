# Incidente 18/12/2026 — a `main` apontou por ~4 minutos para um commit de 29/out

## O que aconteceu

Às 06:03 UTC o ponteiro `main` do `adm01-debug/Promo_Gifts_V4` saiu de
`3f416bd129` (o squash da #5546, correto) e passou a apontar para
`eb01479942`, commit de **29/10/2026** com a mensagem
`autosave Promo_Gifts_V4.backup-20261028 [main]`, cujo pai é
`9660159b38` (07/10/2026).

Nenhum commit do histórico atual é ancestral desse commit
(`git merge-base --is-ancestor 3f416bd129 eb01479942` → falso). O diff
era de **6.906 arquivos, +504.841 / −1.386.097 linhas**: um push forçado
nessa direção teria apagado o sistema inteiro.

Por volta de 06:07 UTC a `main` já estava de volta em `3f416bd129`.
**Não houve perda de trabalho** — nenhum commit do histórico de 18/12
ficou órfão.

## Causa raiz

O repositório mantém um espelho de backups dentro das próprias refs:
**667 refs `refs/autosave/**`** e 2.795 refs `refs/arquivo/**`.

```console
$ git ls-remote origin refs/autosave/main
eb01479942eb6ca524e62f73142f976d5809f9a6  refs/autosave/main
```

`refs/autosave/main` está **congelada em 29/10/2026** e nunca acompanha a
`main` real. Qualquer rotina que restaure o espelho (cópia de
`refs/autosave/main` para `refs/heads/main`, clone do bundle, script de
"recupera backup") reproduz exatamente o que aconteceu: um force-push da
versão de outubro por cima do trabalho do dia.

Existem ainda duas cópias do mesmo ponteiro congelado:

- `refs/autosave/main`
- `refs/arquivo/bundles/.../adm01-debug__Promo_Gifts_V4.git/autosave/main`

As duas apontam para `eb01479942`.

## Efeito colateral medido

Durante a janela em que a `main` estava errada, as 11 PRs abertas passaram
de `BLOCKED` para `BEHIND` (comparadas contra um commit de dois meses
atrás). A fila de CI ficou com 50 runs em `queued` e nenhuma PR mergeou
das 05:21 às 06:20 UTC.

## O que fazer

1. **Nunca copiar `refs/autosave/main` para `refs/heads/main`.** O espelho
   é arquivo morto, não fonte de verdade. A fonte de verdade é
   `refs/heads/main`.
2. Se algum script local restaurar backup, ele precisa comparar a data do
   commit antes de qualquer escrita, e se recusar quando o alvo for mais
   antigo que a `main`.
3. A `refs/autosave/main` congelada pode ser reancorada na `main` atual
   para que uma restauração acidental deixe de ser destrutiva.

## Evidência

```console
$ git log -1 --format='%H %ci %an %s' eb01479942
eb01479942eb6ca524e62f73142f976d5809f9a6 2026-10-29 08:50:48 -0300 Joaquim Ataides autosave Promo_Gifts_V4.backup-20261028 [main] 2026-10-29T08:50:48-03:00

$ git diff --shortstat 3f416bd129 eb01479942
6906 files changed, 504841 insertions(+), 1386097 deletions(-)

$ git ls-remote origin 'refs/autosave/*' | wc -l
667
```
