# O que falta no sistema (14/12)

Esta atualização não é uma auditoria nova do zero. O repositório já tinha, antes desta
sessão, um catálogo de **4.312 itens em 18 domínios**, revalidado por completo em
05/12/2026 (ver
[revalidação de 05/12](../auditoria-planejado-nao-implementado-2026-11-28/revalidacao-2026-12-05/README.md)):
**3.782 pendentes (88%)** — P0 38 · P1 353 · P2 1.636 · P3 1.755. Refazer esse
levantamento inteiro custaria de novo os ~5,4 milhões de tokens que a revalidação de
02/12 já gastou só no corte P1 (ver `docs/pendencias/_p1-revalidado-2026-12-02.md`).

O que esta atualização fez: pegou o recorte de maior risco dessa base — os **391 itens
P0/P1** ainda abertos em 05/12 (anexo A), mais as reclassificações para "implementado
errado" (anexo B) e as regressões/pioras desde 28/11 (anexo C) — e extraiu, classificou
e cruzou com evidência ao vivo de hoje (commits, `gh api`, migrations no repo) onde deu
para confirmar sem acesso ao banco (o MCP do Supabase de produção caiu no meio desta
sessão e não voltou).

**384 linhas mapeadas nesta atualização** (P0/P1 do anexo A + achados do anexo B +
regressões do anexo C). **118 delas dependem de uma decisão, credencial ou aprovação
sua** — as outras 266 são trabalho de código que não precisa de você.
Lista completa: [`itens-2026-12-14.csv`](./itens-2026-12-14.csv).

> **Atenção ao número acima:** essas 384 linhas são três extrações diferentes do mesmo
> material e **se sobrepõem** — o mesmo defeito pode aparecer no anexo A (como pendência)
> e de novo no anexo C (como regressão). Não é a contagem de 384 bugs distintos; é a
> contagem de linhas de evidência. O número de pendências distintas é menor. Os 3.391
> itens P2/P3 do catálogo de 4.312 **não foram reverificados** nesta rodada — seguem no
> valor de 05/12.

## Correção importante em relação à fonte de 05/12

O anexo C registra "todo deploy de produção da main falha" como efeito dos commits de
28/11–05/12. **Isso não é mais verdade hoje.** Conferi ao vivo (`gh api
.../commits/{sha}/status`, `.../deployments`): o HEAD atual da main
(`4d1c7c6ed`, 1.29.0) tem deploy de **produção concluído** em 13/12 23:03 UTC. O
mecanismo de porteiro (`vercel.json` → `ignoreCommand` → `check-vercel-promotion-gate.mjs`)
está no repo e funcionando. O que falhou depois disso foi só um deploy de **preview**
(não é produção). Mantive os itens de CI/gate como pendência de robustez, mas **não há
hoje uma produção travada**.

## Por tipo

| Situação | Itens |
|---|---:|
| Existe mas falta ligar de ponta a ponta | 113 |
| Implementado com falha | 89 |
| Planejado e nunca iniciado | 57 |
| Regressão: voltou a quebrar desde 28/11 | 53 |
| Não verificável daqui (precisa painel/credencial) | 27 |
| Regra de negócio indefinida (decisão sua) | 25 |
| Parado ou bloqueado | 20 |

## Por área (as maiores)

| Área | Itens |
|---|---:|
| Segurança / RBAC / acesso | 66 |
| Banco de dados, migrations e RLS | 59 |
| Revisão cruzada (regressões e reclassificações 28/11→05/12) | 38 |
| Testes e QA (E2E) | 36 |
| Kit Maker (montador de kits) | 26 |
| CI, workflows e gates de deploy | 21 |
| Orçamentos e cotações | 20 |
| Catálogo de produtos | 19 |
| Clientes, CRM e integrações | 18 |
| Infra, deploy e observabilidade | 18 |

## O que mais pesa no negócio

1. **Alçada de desconto dá pra burlar direto na API — e isso é uma REGRESSÃO.** Em
   05/12 este item (P0 #56) já tinha sido dado como resolvido, mas a reconferência
   mostrou que nenhuma função do banco lê `approval_required_above`: a PR que corrigiu
   isso (#4427) só mexeu na tela, não no servidor. Quem chamar a API/RPC direto passa do
   teto de desconto sem supervisor nenhum. Não depende de você — é código, mas é
   financeiro e é P0.
2. **MFA (aal2) continua não aplicado no servidor para supervisor/admin.** A tela
   bloqueia sem MFA, mas nada no banco impede a chamada direta via API. Depende de você:
   decidir o período de carência antes de travar todo mundo sem MFA cadastrado.
3. **A chave `service_role` antiga que vazou nunca teve a revogação confirmada.**
   Mesmo item desde a sessão anterior (`PENDENCIAS.md` 53.4) — ainda não foi agendada a
   janela de manutenção para migrar para o novo sistema de chaves e revogar a antiga.
   Depende de você: marcar a janela.
4. **Não existe ambiente de staging.** Toda mudança — inclusive as 391 pendências
   P0/P1 listadas aqui — vai direto para produção, sem onde testar antes. Depende de
   você: decidir se paga por um ambiente de staging.
5. **Backup/PITR do banco de produção nunca foi confirmado nem testado.** Se o banco
   cair ou for corrompido, não há garantia de restauração. Depende de você: confirmar no
   painel do Supabase e autorizar um teste de restauração.
6. **Orçamento de Kit Maker nunca foi fechado de ponta a ponta com usuário real em
   produção** — a tabela que registraria isso (`kit_quote_requests`) está com 0 linhas.
   É uma funcionalidade comercial-chave nunca provada de verdade. Depende parcialmente
   de você: autorizar o teste em produção ou pagar o staging do item 4.
7. **15 fluxos de teste automatizado P0 (orçamento, checkout) estão bloqueados.** Hoje
   não dá para provar, nem no CI nem manualmente, que esses fluxos críticos continuam
   funcionando a cada mudança. Depende parcialmente de você (mesma raiz do staging).
8. **Repositório GitHub continua público, sem exigir aprovação de PR para entrar na
   main.** Qualquer código pode ir para produção sem segunda pessoa olhar. Depende de
   você: decidir tornar o repositório privado.

## O que já foi corrigido desde 05/12 (não listado acima)

Commits entre a revalidação de 05/12 e hoje já resolveram, com evidência: os 11 buckets
de armazenamento (antes públicos) estão todos privados com RLS; os 707 funções
`SECURITY DEFINER` têm `search_path` fixo; a tautologia de RLS em
`attribute_definitions`/`attribute_groups` foi corrigida (commit `b2e506a58`, #5293) —
`material_types` não aparece no título desse commit e segue como pendência separada
nesta lista; a migration que apaga as 14 tabelas de backup do incidente de 13/10 foi
aplicada em produção pelo fluxo correto (`db-apply-migration.yml`, recibo em `dd507b1b9`).

## Metodologia (para quem quiser auditar este documento)

- Fonte: `anexo-a-pendentes-p0-p1.md`, `anexo-b-implementado-errado.md` e
  `anexo-c-mudancas-de-status.md` da revalidação de 05/12, lidos por inteiro (3
  subagentes + leitura direta desta sessão, ~660 mil tokens de subagente).
- Nenhum item dos anexos foi re-testado contra o banco/código vivo nesta rodada, exceto
  os casos citados explicitamente acima (deploy, tautologia de RLS, migration
  `20261013180500`) — esses foram checados ao vivo via `git log`, `grep` no repo e `gh
  api`, sem acesso ao Supabase (MCP de produção indisponível nesta sessão).
- Evidência técnica de itens de segurança P0 foi mantida omitida onde a fonte já a
  omitia, por este ser um repositório público — convenção já em uso em
  `docs/auditoria-planejado-nao-implementado-2026-11-28/`.
