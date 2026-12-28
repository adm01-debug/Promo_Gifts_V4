# 🔒 Branch Protection — `main`

**Status:** ativa, por **rulesets** do repositório (conferido em 27/12/2026).
**Configuração:** https://github.com/adm01-debug/Promo_Gifts_V4/rules

---

## 1. Por que isso importa

Sem branch protection:
- Qualquer pessoa com acesso write pode `git push --force` em `main` e reescrever histórico
- PRs podem ser mergeados sem revisão
- Gitleaks pode falhar e ser ignorado
- Builds quebrados podem entrar em `main`

Com branch protection:
- Force-push bloqueado
- PR obrigatória
- Checks obrigatórios bloqueiam o merge
- Histórico imutável → audit trail confiável

## 2. O que os rulesets exigem na `main`

| Ruleset | Regra |
|---|---|
| `Protect main` | sem exclusão e sem force-push; mudança só por PR (0 aprovações, revisão de code owner ligada, aprovação antiga cai com commit novo); check `Gate Final - Deploy Ready` |
| `Liberacao de banco` | check `Liberacao de banco` |
| `Protect main branch` | sem exclusão da branch |

Conferir o estado atual: `gh api repos/adm01-debug/Promo_Gifts_V4/rules/branches/main`. A lista
`.github/required-checks.json` é o alvo declarado no repositório e pode divergir do ruleset.

## 3. Validação

Abrir uma PR e conferir que o botão de merge fica bloqueado enquanto um check obrigatório estiver pendente ou
vermelho. Não testar force-push na `main`.

## 4. Workflow auxiliar (defesa em profundidade)

`.github/workflows/branch-protection-sentinel.yml` (**desligado** no GitHub em 27/12/2026) é uma camada CI que detecta padrões anômalos de push em `main` e falha o build. **Não substitui a configuração UI**, mas:

- Documenta a política como código
- Serve de audit log na aba Actions
- Cobre o caso de admin contornar inadvertidamente

## 5. Exceções operacionais

Nenhuma. Hotfixes seguem o mesmo fluxo por PR. Se houver incidente que exija bypass, registrar em `docs/INCIDENTS/` com justificativa.

## 6. Revisão periódica

A cada trimestre:
- Confirmar que regra continua ativa
- Revisar lista de status checks obrigatórios (lint, build e testes críticos)
- Auditar logs de override
