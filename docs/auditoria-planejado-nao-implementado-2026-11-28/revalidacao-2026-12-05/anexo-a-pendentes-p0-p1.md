# Anexo A — P0/P1 ainda pendentes (revalidação 2026-12-05)

Gerado a partir do retorno dos 30 agentes da revalidação. Base: `main` 1e05da7b e banco `doufsxqlfjyuvxuezpln` (somente leitura), 2026-12-05.
`tipo`: **codigo** = agente consegue fazer; **decisao** = depende de decisão de negócio do dono; **dono** = ação em painel/conta do dono; **nao_verificavel** = não dá para provar daqui.

## auth-rbac-seguranca (`dominios/auth-rbac-seguranca.md`)

- **P0 · linha 10 · nao_iniciado · decisao** — MFA obrigatório só para supervisor+. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 11 · parcial · dono** — Senha E2E em artefatos públicos. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 13 · parcial · dono** — Credenciais Asia. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 14 · parcial · dono** — Credencial SO MARCAS. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 16 · parcial · dono** — Repo privado, CodeQL bloqueante, aprovação na main. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 17 · parcial · dono** — Repositório GitHub continua público. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 18 · parcial · dono** — Validade da service_role legada não confirmada. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 19 · nao_verificavel · nao_verificavel** — Anonimização LGPD — prova E2E. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 2 · nao_iniciado · decisao** — 0 policies RLS exigem aal2 (MFA não aplicada no servidor). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 20 · nao_verificavel · nao_verificavel** — Aplicar 4–7 e rotacionar service_role de scripts/kit-enrichment. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 21 · nao_verificavel · nao_verificavel** — Função que repassa a qualquer host sem limite. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 22 · nao_verificavel · nao_verificavel** — Incidente DDL fora do fluxo: PITR e rotação. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 23 · nao_verificavel · nao_verificavel** — Rotacionar PAT da VPS. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 24 · nao_verificavel · nao_verificavel** — Rotacionar token Cloudflare Stream. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 25 · nao_verificavel · nao_verificavel** — enable_signup/anonymous em produção. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 3 · nao_iniciado · codigo** — Aplicar propostas 4-7 e rotacionar credencial commitada. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 5 · nao_iniciado · codigo** — Buckets mockup-assets e avatars públicos. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 6 · parcial · dono** — service_role vazada sem rotação confirmada. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 7 · nao_iniciado · dono** — Contas de teste em produção. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 8 · nao_iniciado · dono** — Decisão de tornar o repositório privado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 26 · parcial · codigo** — 13 endurecimentos REVOKE EXECUTE. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 27 · nao_iniciado · codigo** — Blast radius dos conectores MCP. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 28 · nao_iniciado · decisao** — NCM e id Bitrix expostos a visitante. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 30 · nao_iniciado · codigo** — Credenciais de fornecedores fora do Vault. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 31 · implementado · codigo** — Dashboard Rate Limiting lê login_attempts. Resolvido: `src/pages/system/RateLimitDashboardPage.tsx:39` consulta `login_attempts` de verdade e a tela está registrada em `src/routes/admin-routes.tsx:187` (`/admin/rate-limit`); o card de segurança usa a mesma fonte (`src/components/security/useSecurityData.ts:99`). RESSALVA: se a tabela tem linhas depende do registro de tentativas de login em produção — não verificado neste repositório.
- **P1 · linha 32 · parcial · decisao** — ON DELETE das FKs para auth.users. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 33 · implementado_errado · codigo** — Desativar usuário não derruba sessões. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 34 · nao_iniciado · codigo** — Auditoria retroativa de abuso nas 4 RPCs. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 35 · nao_iniciado · dono** — Environment Production permite auto-aprovação. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 36 · nao_iniciado · codigo** — touch_seller_cart_on_item_change sem SECURITY DEFINER. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 37 · nao_iniciado · decisao** — Helper is_coordinator_or_above + 3 buckets privados. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 38 · nao_iniciado · decisao** — Hierarquia coordenador<supervisor<admin<dev. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 39 · nao_iniciado · dono** — Login com Google nunca ativado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 41 · nao_iniciado · decisao** — Enforcement de login em Auth Hook. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 43 · nao_iniciado · decisao** — Revogação de consentimento append-only. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 44 · nao_iniciado · dono** — Rotação da service_role e chave de IA. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 45 · nao_iniciado · dono** — Rotacionar higgsfield_creds. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 46 · nao_iniciado · decisao** — Ruleset da main sem aprovação. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 47 · nao_iniciado · dono** — Schema net.* acessível a anon/PUBLIC. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 48 · nao_iniciado · codigo** — Suite 2x2 de isolamento. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 51 · nao_iniciado · codigo** — Validação de providers/redirects de Auth. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 52 · nao_iniciado · decisao** — 72 perfis sem organização. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 54 · parcial · codigo** — 11 migrations de segurança pré-baseline. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 55 · parcial · codigo** — Persistir arquivos e vínculos com segurança. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 57 · parcial · codigo** — Redação de PII nos logs de edge. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 58 · parcial · codigo** — Alertas CodeQL HIGH abertos. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 59 · parcial · codigo** — Auditoria das funções/views SECURITY DEFINER. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 60 · parcial · codigo** — Auditoria de buckets de Storage. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 61 · parcial · codigo** — Bypass do SSOT de credenciais. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 62 · parcial · decisao** — CodeQL não é check obrigatório. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 63 · parcial · codigo** — Kit Maker: revisão de segurança (checklist 188). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 64 · parcial · codigo** — Matriz RBAC_ROUTES sem gate de CI. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 65 · parcial · codigo** — Matriz de grants/RLS por papel. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 66 · parcial · codigo** — Migration de revogação seletiva. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 67 · parcial · codigo** — Modelo de roles canônico nos helpers de edge. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 68 · parcial · codigo** — Job de pull_request recebe service_role. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 69 · parcial · codigo** — Painel de aprovação/limites de desconto. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 72 · parcial · codigo** — Revisar SECDEF executáveis por authenticated. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 73 · parcial · codigo** — Grants excessivos do anon. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 74 · parcial · decisao** — Rotinas privilegiadas, enums e extensões. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 76 · parcial · dono** — Secret scanning sem validity checks/non-provider. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 77 · implementado · codigo** — Senha de login aceita 6 caracteres. Resolvido: `src/lib/validations/authSchema.ts:10` exige 8 caracteres + maiúscula (`:11`), minúscula, número e especial no cadastro e no reset (`signupSchema` `:40`, `resetPasswordSchema` `:54`); `isWeakPassword` (`authSchema.ts:20`) é aplicada pós-login em `src/pages/auth/Auth.tsx:428` e empurra a conta legada para `/reset-password` (`Auth.tsx:437`). O `min(6)` que sobrou é do `loginSchema` e é intencional: impede que conta antiga com senha curta fique trancada para fora antes de trocar a senha.
- **P1 · linha 78 · parcial · codigo** — Migration rejeitada de signup no repo. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 79 · parcial · codigo** — audit_log com 0 linhas. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 80 · parcial · codigo** — user_2fa_settings com 0 linhas. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 81 · implementado_errado · codigo** — Detecção de novo dispositivo nunca grava. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 82 · parcial · codigo** — bulk-random-passwords sem AAL2 e sem auditar dry_run. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 84 · implementado_errado · codigo** — OTP de step-up nunca chega. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 85 · parcial · codigo** — Teste de carga de papel admin desligado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 87 · orfao · codigo** — Permissões de colaboração do kit. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 89 · nao_verificavel · nao_verificavel** — Env vars Vercel sem segredos de servidor. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 90 · nao_verificavel · nao_verificavel** — CF_ORIGIN_SECRET e Transform Rule. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 91 · nao_verificavel · nao_verificavel** — Configuração do Supabase Auth. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 92 · nao_verificavel · nao_verificavel** — Inventário de segredos de edge em cofre externo. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 93 · nao_verificavel · nao_verificavel** — Revogar PATs de ex-colaboradores. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 94 · nao_verificavel · nao_verificavel** — Rotacionar PAT de maio. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## banco-migrations-rls (`dominios/banco-migrations-rls.md`)

- **P0 · linha 10 · nao_verificavel · nao_verificavel** — Confirmar PITR/backups no painel. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 3 · parcial · dono** — Aplicar 20261008230000 e 20260928212000/213000. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 4 · parcial · decisao** — Aplicar o segundo pacote de correções já aprovadas. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 7 · parcial · decisao** — Mais de 100 migrations só no repositório. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 11 · nao_iniciado · codigo** — Gate de tabela _backup_ em migration destrutiva. Falta: Uma migration que apaga dados ainda pode entrar sem cópia de segurança obrigatória.
- **P1 · linha 12 · nao_iniciado · codigo** — Advisor de segurança sem ERROR. Falta: Ainda há 15 views rodando com privilégio elevado, o que mantém o alerta de segurança em erro.
- **P1 · linha 13 · nao_iniciado · codigo** — Bucket mockup-assets privado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 15 · implementado_errado · decisao** — Tautologia attribute_definitions. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 16 · implementado_errado · decisao** — Tautologia attribute_groups. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 17 · nao_iniciado · decisao** — Tautologia material_types. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 18 · implementado_errado · decisao** — Tautologia material_variations. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 19 · nao_iniciado · codigo** — Tautologia supplier_attribute_definitions. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 20 · nao_iniciado · codigo** — Tautologia supplier_materials. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 21 · nao_iniciado · codigo** — E64 Ledger na transação do apply. Falta: O registro da migration ainda é feito num passo separado (db-apply-migration.yml:274-278) e não há compensação se esse passo falhar.
- **P1 · linha 22 · parcial · dono** — ENG E6 PO decide Pacote #1 + #2. Falta: Falta o dono decidir o restante do Pacote #2 (6 migrations de setembro).
- **P1 · linha 23 · nao_iniciado · codigo** — Gate Q05 compara arquivos, não o banco vivo. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 24 · nao_iniciado · codigo** — Ledger dentro da transacao do db-apply-migration. Falta: Mesmo de #21.
- **P1 · linha 25 · nao_iniciado · codigo** — Relatório de drift a/b/c (E031). Falta: Não existe relatório objeto a objeto do que foi mudado no banco fora de migration.
- **P1 · linha 26 · nao_iniciado · codigo** — Funções internas executáveis por qualquer visitante. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 27 · implementado · codigo** — touch_seller_cart_on_item_change SECURITY DEFINER. Feito: `supabase/migrations/20261111222500_fix_touch_seller_cart_secdef.sql:17` recria `touch_seller_cart_on_item_change` como SECURITY DEFINER com `SET search_path` e `:36` revoga EXECUTE de PUBLIC/anon/authenticated.
- **P1 · linha 28 · nao_iniciado · codigo** — Migrations espelho de E031. Falta: Mudanças feitas fora de migration nunca viraram migration espelho.
- **P1 · linha 29 · nao_iniciado · codigo** — 3 buckets privados de mockup + validação. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 33 · parcial · decisao** — Realtime: tabelas assinadas fora da publication. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 34 · nao_iniciado · codigo** — Reforço da alçada no banco. Falta: O limite de aprovação por valor (approval_required_above) já é lido na tela, mas nenhuma função do banco o confere, então dá para burlar fora da interface.
- **P1 · linha 36 · nao_iniciado · codigo** — Role Postgres somente-leitura para o CI. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 37 · nao_iniciado · codigo** — Tabela consent_logs (LGPD). Falta: Não há registro de quem aceitou os termos, quando nem em qual versão.
- **P1 · linha 38 · nao_iniciado · codigo** — Trigger de MOQ em quote_items. Falta: Ainda se pode gravar orçamento comum abaixo da quantidade mínima do fornecedor, porque a validação no servidor só existe no fluxo de kit.
- **P1 · linha 40 · parcial · decisao** — 133 LIMPA_MUDA aplicar/espelhar/descartar. Falta: Dezenas de migrations que mudam o schema continuam sem decisão.
- **P1 · linha 41 · parcial · codigo** — Views SECURITY DEFINER (v_compras_precos_variante etc.). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 42 · parcial · decisao** — Faxina kit_builder realtime. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 43 · parcial · decisao** — Migrations só-no-repo. Falta: Mesmo de #7.
- **P1 · linha 44 · parcial · decisao** — 90 migrations forward-only fora do ledger. Falta: As de segurança priorizadas já têm efeito, mas a triagem das demais versões não foi feita.
- **P1 · linha 46 · parcial · decisao** — Aplicar DDL faltante por objeto. Falta: O cron 274 pipeline-classify-categories segue inativo e a 20260917070000 fora do ledger, sem decisão.
- **P1 · linha 47 · parcial · decisao** — Aplicar e validar mudanças autorizadas com recibo. Falta: 20260917060000/070000/090000 e 20261013180500 seguem fora do ledger.
- **P1 · linha 48 · parcial · dono** — Back-link products.padronizacao_id. Falta: São 867 produtos sem vínculo de padronização (eram 808), e a migration de setembro nunca rodou pelo workflow.
- **P1 · linha 49 · parcial · codigo** — Classificar migrations locais sem ledger. Falta: 57 migrations 'sem alvo' ainda esperam conferência manual.
- **P1 · linha 51 · parcial · codigo** — Converter ou justificar views SECURITY DEFINER. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 53 · parcial · dono** — Critério 1 Bloco 0. Falta: As metas 6 e 0 continuam longe: hoje são 867 e 583.
- **P1 · linha 54 · parcial · codigo** — Cruzar local-only com classificação anterior. Falta: Mesmo de #49.
- **P1 · linha 55 · parcial · dono** — Decisão PO: Pacotes e migrations prontas. Falta: Magazine e zapp foram decididos; falta a decisão do Bloco 0 do JEV.
- **P1 · linha 56 · parcial · codigo** — Detector de DDL ver policy, trigger e cron. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 57 · parcial · dono** — Dívida crônica: migrations aprovadas e não aplicadas. Falta: As versões 20260928212000/213000 e 20261008230000 seguem fora do ledger.
- **P1 · linha 59 · parcial · codigo** — Helper coordenador+ e 3 buckets privados. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 60 · parcial · codigo** — Kit Maker: duplicar kit direto na tabela. Falta: KitLibraryPage.tsx:224 ainda faz insert direto com preço vindo do navegador, e não existe RPC de duplicar.
- **P1 · linha 61 · parcial · decisao** — Migrations do repo sem registro no ledger. Falta: Mesmo de #7.
- **P1 · linha 62 · parcial · codigo** — P50 #043 matriz RLS/ACL/grants efetivos. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 63 · parcial · dono** — P50 #049 mudanças só em staging. Falta: Não existe ambiente de staging; toda mudança vai direto para produção.
- **P1 · linha 65 · parcial · decisao** — Paridade migrations x ledger. Falta: Mesmo de #7: o repositório tem 3186 versões e o ledger 3083.
- **P1 · linha 66 · parcial · codigo** — RLS dono/coordenador+ em quotes, generated_mockups, magic_up_*. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 69 · parcial · dono** — Preenchimento da categoria principal. Falta: 583 produtos seguem sem categoria principal, e o número piorou.
- **P1 · linha 70 · parcial · codigo** — Testes de acesso antes de mutar RLS. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 72 · parcial · codigo** — db-apply-migration: verify-full, ledger na transação. Falta: ref main e approved-by já estão no workflow, mas faltam verify-full com CA e ledger no mesmo psql -1.
- **P1 · linha 74 · parcial · codigo** — Auditar contratos e segurança do banco (KMX-009). Falta: Falta a função oficial de favoritar kit, e o teste A x B não roda no CI.
- **P1 · linha 75 · parcial · codigo** — Propriedade e isolamento (KMC-020). Falta: Falta testar o colaborador do kit (hoje só dono, outro e supervisor).

## bi-inteligencia-relatorios (`dominios/bi-inteligencia-relatorios.md`)

- **P1 · linha 1 · parcial · decisao** — BI Cliente 360 ainda mostra dados simulados (sazonalidade, afinidade, categorias). Falta: O dono precisa decidir se cliente sem histórico mostra números de exemplo marcados como simulados ou 'sem dados'; enquanto isso, o hero do Cliente 360 mostra score e sugestões simuladas sem nenhum aviso (ClientHealthHero.tsx sem isMock; hooks useClientSeasonality.ts:290-296, useClientAffinity.ts:178-180, useClientCategoryAffinity.ts:113 ainda caem no mock).
- **P1 · linha 2 · implementado · codigo** — D.2.5 tabela app_vitals removida; RPC get_app_health_summary e painel AppHealth quebrados. Feito: `public.app_vitals` existe e o card Web Vitals le `get_app_health_summary` (`src/pages/admin/telemetry/useAppHealth.ts:77`); a ingestao roda na edge `app-vitals-ingest` (`supabase/functions/app-vitals-ingest/index.ts`).
- **P1 · linha 3 · implementado · codigo** — Painel de cobertura de testes mostra dados fictícios e nem está no menu. Feito: percentuais fictícios removidos; a página lê o relatório real de CI importado e agora o guarda no navegador (`src/pages/tools/CoverageInsightsDashboardPage.tsx:29-47`, `:54`, `:107-108`), então o painel não volta vazio ao recarregar; e ganhou entrada no menu Admin, restrita a DEV (`src/components/layout/sidebar/adminGroup.ts:361-367`). Verificado: `tsc --noEmit` sem erro e 20 testes de menu verdes (`tests/components/SidebarReorganized.test.tsx`, `tests/components/layout/SidebarNavGroup.test.tsx`, `tests/lib/filter-dev-only-items.test.ts`).
- **P1 · linha 4 · implementado · codigo** — Telemetria de regeneracao manual (ai_usage_events manual_regenerate) e painel /admin/consumo-ia. Feito: a telemetria grava `event_type='regenerate'` e o painel `/admin/ai-usage` filtra por esse nome (`src/pages/admin/ai-usage/MarketIntelInsightsUsagePanel.tsx:62-66`); o nome antigo `manual_regenerate` nunca casava e forcava totalRegens=0.

## catalogo-produtos-medallion (`dominios/catalogo-produtos-medallion.md`)

- **P1 · linha 10 · parcial · codigo** — Busca Avançada de Preço corta catálogo em 3.000. Feito: o termo digitado vai para o servidor (`search` -> ILIKE) e o limite fixo documentado em `src/pages/advanced-price-search/useAdvancedPriceSearch.ts:35` evita paginacao ilimitada silenciosa. Falta: o filtro de faixa de preco continua no cliente sobre os 3.000 primeiros.
- **P1 · linha 11 · parcial · codigo** — Cobertura de imagem >=99% / 0 produtos Gold sem imagem. Falta: Recolocar as fotos que faltam: hoje são 841 produtos ativos sem imagem (XBZ 719, Só Marcas 113, Asia 9), e o número piorou desde a medição de 782.
- **P1 · linha 12 · implementado · codigo** — Favoritar pelo card do catálogo grava só no navegador (B-4). Feito: o favoritar do card passa pelo store do servidor via `onFavoriteAdd` (`src/components/products/ProductTableView.tsx:303`, `VirtualizedProductGrid.tsx:377,433`) -> `useFavoriteQuickAdd`.
- **P1 · linha 13 · parcial · codigo** — Filtro de técnicas de gravação no Super Filtro não funciona (seção escondida). Falta: Criar a filtragem por técnica no servidor e voltar a exibir a seção Técnicas (FilterPanel.tsx:342 ainda a esconde).
- **P1 · linha 15 · parcial · decisao** — Links públicos de compartilhamento (favoritos, coleções, comparação). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 16 · parcial · dono** — Tabela product_component_location_techniques usada no codigo mas com 0 linhas. Falta: Cadastrar as técnicas por local de componente na aba de gravação de /admin/cadastros (0 linhas hoje), ou decidir abandonar esse modelo.
- **P1 · linha 17 · parcial · dono** — Tabela product_component_locations usada no codigo mas com 0 linhas. Falta: Cadastrar os locais de gravação por componente (0 linhas hoje); sem isso a personalização por peça no orçamento fica vazia.
- **P1 · linha 18 · parcial · dono** — Tabela product_components usada no codigo mas com 0 linhas. Falta: Cadastrar os componentes dos produtos personalizáveis (0 linhas hoje), ou remover o modelo componente, local e técnica.
- **P1 · linha 19 · parcial · codigo** — Upload das fotos XBZ parado na fila xbz_gallery_staging (802 pendentes). Falta: Criar o agendamento do uploader XBZ e liberar os 50 itens presos em 'uploading'; a fila segue parada em pending=802 e é a causa da maior parte dos produtos sem foto.
- **P1 · linha 2 · nao_iniciado · dono** — Acabamento (packaging_finish) das 14 embalagens ativas nunca foi preenchido. Falta: O dono precisa informar o acabamento das 14 caixas ativas: hoje são 0 de 14 preenchidas, e o orçamento e o PDF do kit saem sem essa informação.
- **P1 · linha 20 · implementado · codigo** — price=0 na lista enriquecida quando sale_price nulo (B-3). Feito: produto sem `sale_price` mostra 'Preco a consultar' em vez de R$ 0 (`src/components/products/ProductCard.tsx:905`, `ProductListItem.tsx:766`).
- **P1 · linha 3 · implementado · codigo** — Edição de produto sem checagem de concorrência. Feito: lock otimista por `updated_at` no salvar (`src/pages/admin/AdminProductFormPage.tsx`, PR #5168), com testes em `src/pages/admin/__tests__/AdminProductFormPage.shipsSeparately.test.tsx`.
- **P1 · linha 4 · implementado_errado · codigo** — Filtro preço/kit só na página carregada. Falta: Levar os filtros de preço e de kit da lista do admin para a consulta no servidor, para que o resultado e a contagem valham para o catálogo inteiro.
- **P1 · linha 5 · nao_iniciado · decisao** — Padronizar fn_standardize_variant sem desvio por fornecedor. Falta: O dono decide se unifica a padronização dos 4 fornecedores (a função viva ainda separa SPOT, XBZ, ASIA e SM, e as migrations 20260610120100 e 120500 seguem fora do ledger) ou se remove as migrations órfãs do repositório.
- **P1 · linha 6 · implementado · codigo** — Tecnicas de personalizacao gravam na tabela errada. Feito: lista e mutations leem/escrevem a mesma tabela de preco (`tecnica_gravacao` -> `tabela_preco_gravacao_oficial`; `src/hooks/tecnicas/useTecnicaMutations.ts:27` + `src/lib/tecnicas/tecnica-price-table-patch.ts`), com aviso quando o campo nao persiste.
- **P1 · linha 7 · nao_iniciado · codigo** — Áreas de gravação (impressão) ainda fora do pipeline de importação Silver. Falta: Criar a tabela e as funções Silver de áreas de gravação, com teste de paridade de preço, para que as áreas vindas do fornecedor cheguem ao catálogo sem cadastro manual.
- **P1 · linha 8 · parcial · dono** — Alíquotas de IPI faltando em 215 dos 261 códigos NCM. Falta: O contador precisa confirmar as alíquotas de IPI pela TIPI oficial para os 215 NCM sem valor, e depois aplicar por migration; até lá há risco de imposto errado.
- **P1 · linha 9 · parcial · dono** — Anti-regressao #4: v_system_alerts sem CRITICAL e SCHEMA_DRIFT silencioso. Falta: A estrutura do alerta já existe; falta o dado: informar o NCM dos 74 produtos ativos sem NCM (alerta critical) e recertificar a baseline do schema (drift +606/-44 colunas).

## ci-workflows-gates (`dominios/ci-workflows-gates.md`)

- **P0 · linha 1 · nao_iniciado · dono** — Bypass de admin no portão de deploy (ruleset) continua ativo. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 2 · implementado_errado · codigo** — Deploy na Vercel ainda não é condicionado ao Gate Final verde. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 3 · parcial · dono** — Ruleset da main permite bypass de admin e exige 0 aprovações humanas. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 4 · parcial · dono** — Testes/CI continuam caindo no banco de PRODUÇÃO (fallback hardcoded). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 10 · nao_iniciado · codigo** — Tirar docs/, tests/, e2e/ da allowlist do gitleaks. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 11 · parcial · codigo** — Full E2E em nightly (schedule 02h UTC, timeout 60). Falta: O nightly roda mas falha todo dia (01/12 a 04/12) e cobre só 7 specs com timeout 20; a bateria completa (e2e.yml) segue desligada.
- **P1 · linha 15 · parcial · dono** — Remover branch protection classica e ruleset 24121385. Falta: A proteção clássica (enforce_admins=false) e o ruleset 24121385 seguem ativos junto com o 16764622; o dono precisa apagar os duplicados.
- **P1 · linha 16 · parcial · codigo** — Usuario E2E de CI e E2E_* em todos os workflows. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 18 · implementado · codigo** — Proteger a classe 'arquivo gerado'. Feito: o gate `scripts/check-generated-files-protected.mjs --gate` roda no CI como Gate 1.9 bloqueante (`.github/workflows/deploy-gates.yml:288-293`).
- **P1 · linha 19 · abandonado · codigo** — 58 workflows presentes em main estao desligados no GitHub (disabled_manually) — grupo SEGURANCA. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 5 · nao_iniciado · codigo** — Gate 2 roda a suíte inteira (shard) em vez da lista fixa. Falta: O Gate 2 roda só a lista fixa test:ci-core (deploy-gates.yml:544), então regressão nos demais ~1.900 testes passa verde.
- **P1 · linha 6 · nao_iniciado · codigo** — Gate de segredo varrer o range de commits da PR. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 7 · nao_iniciado · decisao** — O que é documentado como obrigatório para mergear (CodeQL, Secret Scan) não é exigido de fato pelo GitHub. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 8 · nao_iniciado · codigo** — Otimizar nightly-full.yml. Falta: nightly-full.yml ainda repete setup-node/cache em 4 jobs (:43,:115,:229,:277) em vez da action comum; é só manutenção.
- **P1 · linha 9 · nao_iniciado · codigo** — Quebrar o job que esconde 16 gates. Falta: O Gate 1 continua num job único (deploy-gates.yml:197-200) e docs/agentes/ci-gates.md:19,27 ainda manda procurar jobs static-gates que não existem.

## clientes-crm-integracoes (`dominios/clientes-crm-integracoes.md`)

- **P0 · linha 1 · parcial · codigo** — tests/p0/webhooks-resilience.test.ts: 9 testes P0 de webhooks. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 10 · parcial · dono** — Credencial do Dropbox inativa — /dropbox fora do ar. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 11 · parcial · codigo** — Webhooks automáticos de orçamento/pedido/desconto não disparam. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 12 · implementado · codigo** — Contagem destrutiva de inbound_webhook_events usa coluna inexistente. Feito: a contagem/limpeza usa `created_at` (a tabela nao tem `received_at`), com teste de regressao em `pendingDestructiveCounts.test.tsx` e codigo em `src/components/admin/connections/pendingDestructiveCounts.ts:28`.
- **P1 · linha 13 · orfao · codigo** — Alerta automático de falha do CRM nunca agendado. Falta: Se o retorno do CRM falhar ninguém é avisado: o alerta existe mas não tem agendamento e o destino do aviso (SENTRY_DSN_SERVER) não está cadastrado.
- **P1 · linha 14 · orfao · decisao** — Pedidos (orders) sem integração real nem tela. Falta: O dono precisa decidir se pedidos vivem neste sistema ou só no CRM; hoje o histórico de compras do cliente sai sempre vazio.
- **P1 · linha 15 · orfao · decisao** — Tabela companies usada no código mas vazia. Falta: O PDF de comparação com a marca do cliente lê uma tabela vazia e nenhuma tela o usa; decidir se liga via CRM ou se apaga.
- **P1 · linha 16 · abandonado · decisao** — Integração Bitrix24 (bitrix-sync) grava em tabelas inexistentes. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 17 · abandonado · decisao** — Tela e hooks de sincronização Bitrix nunca construídos. Falta: Mesma decisão do Bitrix: construir a tela ou remover a promessa da documentação e do menu.
- **P1 · linha 18 · nao_verificavel · dono** — Vínculo vendedor–CRM inoperante (0 de 80). Falta: Nenhum vendedor tem vínculo com o CRM (0 linhas), então quem depende do CRM vê lista vazia ou erro; o dono precisa vincular os vendedores ou corrigir e-mails/flags no CRM.
- **P1 · linha 2 · nao_verificavel · dono** — Envio de orçamento para o Promo Champions. Falta: Ninguém sabe se os orçamentos chegam ao Promo Champions desde outubro, porque o registro do resultado das entregas está desligado; precisa religar esse registro e dar acesso de leitura ao projeto Promo Champions.
- **P1 · linha 3 · nao_iniciado · decisao** — Fase C.2 reconciliação diária Bitrix. Falta: Depende do dono decidir se o Bitrix24 continua sendo CRM; se sim, falta a rotina diária de reconciliação.
- **P1 · linha 4 · nao_iniciado · decisao** — Fase C.3 webhook receiver Bitrix->Promo. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 5 · implementado · Feito (já na main, verificado em 2026-12-26): vercel.json:122 traz `https://viacep.com.br` no connect-src; guarda em tests/security/security-headers.test.ts:195-204 ('allows viacep.com.br in connect-src'); cliente em src/utils/viacep.ts:20 usado por useNewSupplierForm.ts:10 e useSuppliersManager.ts:12.
- **P1 · linha 6 · implementado_errado · dono** — crm-callback-reprocess sem validar transição de status. Falta: A trava de transição de status que impediria o reprocessamento do CRM de regredir um orçamento aprovado está pronta no repositório mas nunca foi aplicada no banco de produção.
- **P1 · linha 8 · nao_iniciado · codigo** — tests/p0/external-integrations.test.ts: 8 testes P0. Falta: Nenhum dos 8 cenários de queda de integração externa está protegido por teste; uma regressão passa com CI verde.
- **P1 · linha 9 · parcial · decisao** — Conectar atendimento comercial contextual. Falta: O botão 'Falar com o comercial' do Kit Maker leva para a lista de orçamentos sem o kit montado, e o canal comercial certo não foi definido.

## docs-governanca-processo (`dominios/docs-governanca-processo.md`)

- **P1 · linha 1 · nao_iniciado · dono** — CODEOWNERS continua sendo a mesma conta que abre todos os PRs — sem revisão humana obrigatória em governança. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 2 · nao_iniciado · decisao** — Decisões D1 (cliente obrigatório) e D2 (Pantone) (MK-099). Falta: O dono precisa decidir se o cliente é obrigatório só no documento timbrado (D1) e se Pantone é usado (D2), e registrar isso por escrito.
- **P1 · linha 3 · nao_iniciado · decisao** — Fechar contratos de negocio D1-D8. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 4 · nao_iniciado · decisao** — Fechar decisoes D1-D8 (fechamento, embalagem, templates, frete, PDF, badges, publicacao, validacao externa). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 5 · nao_iniciado · decisao** — Kit Maker — decisao D7 (semantica de 'Publicado') e D8 (conta de teste) nunca registradas pelo PO. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## edge-functions (`dominios/edge-functions.md`)

- **P1 · linha 10 · parcial · codigo** — Testes de edge functions desativados. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 11 · parcial · codigo** — Allowlist de destino no webhook-dispatcher. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 12 · parcial · dono** — Código em produção diverge do GitHub (drift). Falta: Drift voltou: drift-check de 2026-12-04 17:52Z (run 47391614954) acusou 22 funções divergentes e não há deploy de edge desde 2026-12-01 15:16Z; correções de 12-03/12-04 (manage-users, step-up-verify, bitrix-sync, external-fetch) não estão em produção. Falta alguém disparar e aprovar o deploy (environment production).
- **P1 · linha 14 · parcial · codigo** — Gate de autorização cobrir as 109 funções. Falta: Gate só confere supervisor/dev (scripts/check-edge-authorization.mjs:120 'continue; // só validamos supervisor/dev'); as edges authenticated/service/scoped podem perder a checagem de login num refactor e o CI passa verde.
- **P1 · linha 15 · implementado · codigo** — kit-ai-builder sem limite de gasto e sem telemetria real. Feito: PR #5160 passou a reservar cota com `acquireAiQuota` antes do gateway (429 sem tocar a chave) e a telemetria grava em `ai_usage_logs` via `logAiUsage`; testes `index.quota.test.ts` + shim `tests/edge-functions/kit-ai-builder.quota.test.ts`.
- **P1 · linha 16 · parcial · decisao** — e2e-cleanup só apaga dados [E2E] em quotes. Falta: Segunda barreira [E2E] cobre só quotes (e2e-cleanup/index.ts:421-455); as outras 6 tabelas apagam por user_id direto — dono decide se estende a marcação ou documenta que a allowlist de e-mail basta.
- **P1 · linha 19 · implementado · decisao** — Edge mockup-assistant sem UI que a chame. Feito: `src/components/ai/AIMockupAssistant.tsx:115` chama a edge e o componente está montado em `src/pages/mockups/MockupGenerator.tsx:71-72,556` (lazy + render).
- **P1 · linha 20 · abandonado · decisao** — Outbox de webhooks desativado, sem caminho de despacho. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 22 · nao_verificavel · dono** — ELEVENLABS_API_KEY ativa mas vazia no banco. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 3 · implementado · codigo — Feito (PR #5176): `InvokeOptions.validate` roda o schema depois dos retries (src/lib/edge/safeInvokeCall.ts:78-81, :310-340); corpo invalido vira `errorKind: 'contract'` com telemetria `edge_invoke_contract_violation` em vez de entregar dado errado. Helper `zodValidator`/`EdgeResponseContractError` em src/lib/edge/zodValidator.ts:26-36. Integrado no fluxo de liberacao de acesso (`validate-access`) em src/hooks/admin/useIPValidation.ts:15-28 e :100-110, substituindo o `as {allowed, reason, details}` cego. 9 testes novos (6 em safeInvokeCall.test.ts, 3 em zodValidator.test.ts) e 116 verdes na pasta src/lib/edge.
- **P1 · linha 4 · nao_iniciado · codigo** — CSP libera cdn.gpteng.co; edges test-* publicadas. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 5 · nao_iniciado · codigo** — Fetches externos sem timeout (webhook-dispatcher e outras). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 6 · nao_iniciado · codigo** — Lado Loggi da cotação de frete (POST /freight-quote) nunca escrito. Falta: Não existe cotação de frete com transportadora: _shared/freightQuoteContract.ts e endpoint /freight-quote inexistentes; rankQuotes() sem chamador em src (só src/lib/freight/rankQuotes.ts:72).
- **P1 · linha 7 · nao_iniciado · decisao** — Migração v1→v2 dos contratos com sunset vencido. Falta: 15 contratos seguem com defaultVersion '1' com datas de desligamento já vencidas; o dono precisa decidir se desliga a v1 (quebra integrações antigas) ou adia as datas.
- **P1 · linha 8 · nao_iniciado · codigo** — Não existe rollback de edge function. Falta: Se um deploy de edge quebrar orçamento/CRM não há botão de voltar: deploy-edge-functions.yml só aceita function_name/functions_json/dry_run (0 ocorrências de rollback).
- **P1 · linha 9 · nao_iniciado · codigo** — Roteador de IA reserva cota antes de filtrar candidatos. Falta: Cada chamada de IA conta dobrado na cota por 5 min e chamada sem roteamento também queima cota; _shared/ai-router/index.ts:201 antes de :219 inalterado e produção já tem 47 linhas 'router-pending' (última 2026-12-03 18:16Z).

## estoque-fornecedores-frete (`dominios/estoque-fornecedores-frete.md`)

- **P0 · linha 1 · parcial · dono** — Estoque da SPOT mostrado ao vendedor está desatualizado há cerca de 5 meses. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 10 · parcial · dono** — Scraping de XBZ e Só Marcas parado desde julho/2026 por falta de saldo na Jina AI. Falta: O dono precisa recarregar o saldo da Jina AI: os HTTP 402 continuam (último em 05/12/2026 02:01) e os itens 'failed' subiram para 10.552 no XBZ e 1.292 na Só Marcas.
- **P1 · linha 11 · parcial · dono** — SoMarcas F3 scraping autenticado (price_tiers, caixa_master). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 12 · implementado · codigo** — Notas de estoque por variante existem no banco, mas a tela nunca aparece para o vendedor. Feito: `VariantStockTable.tsx:26,307` renderiza `VariantStockRowActions` (botao de notas) em cada linha; coberto por `VariantStockTable.notes-action.test.tsx`.
- **P1 · linha 13 · orfao · codigo** — Produtos descontinuados na SPOT continuam ativos no catálogo. Falta: Falta agendar, com uma trava de segurança, a varredura que desativa produto cancelado na SPOT; 1.220 de 1.233 produtos seguem ativos sem essa checagem. Só faz sentido depois que o catálogo SPOT voltar a atualizar.
- **P1 · linha 14 · abandonado · codigo** — Catálogo de produtos da SPOT parou de atualizar há cerca de 5 meses. Falta: Falta um job diário do catálogo SPOT: a última escrita foi em 26/06/2026 e nenhum cron puxa o catálogo.
- **P1 · linha 15 · abandonado · decisao** — Upload de imagens da galeria XBZ (17.709 fotos) nunca foi implementado. Falta: O dono precisa decidir entre implementar o upload real (a tabela de staging não existe e não há cron) ou remover formalmente a edge xbz-image-uploader.
- **P1 · linha 2 · nao_iniciado · dono** — Dados de embalagem (acabamento e medida interna) nunca foram preenchidos. Falta: O dono precisa definir de onde vem o acabamento e preencher as 14 embalagens ativas (0 preenchidas hoje). A tela de admin já grava o dado.
- **P1 · linha 3 · nao_iniciado · codigo** — Dados fiscais e de disponibilidade real do fornecedor XBZ nunca foram coletados. Falta: Falta buscar ICMS-ST/CEST e a disponibilidade real do XBZ: nenhuma das 14.200 variantes tem esses campos.
- **P1 · linha 4 · nao_iniciado · dono** — Workflows do N8N dos fornecedores não estão versionados no repositório. Falta: O dono precisa exportar os workflows n8n de SPOT, XBZ e Só Marcas (ou dar acesso à instância) para versionar no repositório e criar a checagem de diferença.
- **P1 · linha 5 · implementado · codigo** — Biblioteca de prazo de producao (Bloco H) sem consumidor. Feito: cartao de prazo de producao consumido em `QuoteViewPage.tsx:54`, `QuoteBuilderPage.tsx:25` e `KitSummary.tsx:307` (`ProductionLeadTimeCard`).
- **P1 · linha 7 · parcial · decisao** — Frete real por CEP: motor de cálculo construído, mas nunca ligado a uma transportadora real. Falta: O dono precisa escolher o provedor de cotação de frete; depois disso, falta a função que cota por CEP e a ligação dela com a tela.
- **P1 · linha 9 · parcial · codigo** — Preços de personalização e tabelas de customização da SPOT sem sincronização semanal agendada. Falta: Falta um job semanal que puxe da SPOT as tabelas de personalização, paradas em 23/06/2026 (327 linhas).

## infra-deploy-observabilidade (`dominios/infra-deploy-observabilidade.md`)

- **P0 · linha 1 · nao_iniciado · dono** — Backup/PITR do banco de produção nunca confirmado nem testado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 2 · implementado_errado · codigo** — Deploys Vercel falhando de forma recorrente. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 3 · nao_verificavel · codigo** — Backup de dados fora do Supabase (pg_dump para R2/S3) e PITR não confirmados. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 10 · parcial · codigo** — Erros nas edge functions não chegam ao Sentry/GlitchTip. Falta: Só 1 de 115 diretórios de edge (crm-callback-alerts) envia erro. Falta um reporter compartilhado ligado em todas as edges.
- **P1 · linha 11 · parcial · codigo** — Uptime: health-check com timeout sem causa-raiz. Falta: O monitor está ativo, mas a issue #1862 segue aberta desde setembro e não há pós-mortem.
- **P1 · linha 12 · nao_iniciado · decisao** — Causa 3 das quedas: compute Small + CI contra produção. Falta: O compute pequeno está comprovado (90 conexões, 512MB) e a CI ainda bate no banco de produção. O dono precisa decidir o custo.
- **P1 · linha 13 · nao_verificavel · codigo** — Instabilidade de PostgREST/Auth e /api/ready. Falta: Não existe série histórica de /api/ready, então a instabilidade não pode ser provada nem descartada. Falta gravar os probes do uptime-monitor.
- **P1 · linha 14 · implementado · codigo** — Sentry/GlitchTip ativo no site em produção. Feito [PR #5172]: getSentryConfigStatus() em sentry.ts:174-178 expõe {configured, reason}; shouldLoadSentry() (sentry.ts:181-189) loga erro em produção quando o DSN falta; SentryConfigCard.tsx mostra Ativo/Desligado em /admin/status via PipelineObservabilitySection.tsx. 5 testes (src/components/system/__tests__/SentryConfigCard.test.tsx) e 14 de regressão verdes.
- **P1 · linha 15 · nao_verificavel · nao_verificavel** — Pre-requisitos de release e paridade com staging. Falta: O relatório restrito não está no repositório, não existe staging e os previews voltaram a aparecer como 'Deployment was blocked' em 2026-12-05.
- **P1 · linha 16 · nao_verificavel · dono** — r3 ações #1, #2, #6 — configurações externas. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 4 · nao_iniciado · dono** — DR — inventário dos secrets de Edge em cofre externo. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 5 · nao_iniciado · decisao** — Não existe ambiente de staging. Falta: Todo teste e E2E continua rodando contra o banco de produção. O dono precisa decidir pagar um projeto de staging.
- **P1 · linha 6 · nao_iniciado · dono** — Pool de conexões do Auth em número fixo (10). Falta: Trocar no painel Supabase a estratégia de conexões do Auth para percentual. O advisor de 2026-12-05 ainda acusa auth_db_connections_absolute.
- **P1 · linha 7 · nao_iniciado · decisao** — Pool do PostgREST/compute suspeito de causar 504 no login. Falta: Decidir entre reduzir o pool do PostgREST e aumentar o compute. O authenticator segue com idle_session_timeout=0.
- **P1 · linha 8 · nao_iniciado · dono** — Rotacionar chave de IA invalida. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 9 · parcial · dono** — Alertas de falha não chegam a ninguém. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## kit-maker (`dominios/kit-maker.md`)

- **P0 · linha 4 · parcial · codigo** — Custo de personalização pode virar R$0 silenciosamente quando falta preço. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 5 · parcial · decisao** — Pedido mínimo, múltiplos, prazo, desconto. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 10 · implementado · codigo** — Posicionar/escalar arte sobre a área. Feito: `LogoPositionEditor` esta ligado em `src/pages/mockups/MockupGenerator.tsx` (arrastar, escala, rotacao, medidas em cm), com os limites de tamanho da area (`maxWidth`/`maxHeight`); a pagina esta roteada em `/mockup-generator` (`src/routes/tools-routes.tsx:84`). A posicao continua livre sobre a imagem do produto.
- **P1 · linha 11 · nao_iniciado · dono** — Sem staging real para provar o Kit Maker ponta a ponta. Falta: Não existe ambiente de staging para testar o Kit Maker antes de produção.
- **P1 · linha 12 · implementado · codigo** — 027 Restaurar kits existentes. Feito: `useKitBuilderPageState.ts:269,273` mostra a mensagem unica de 'nao encontrado ou sem permissao' (sob RLS o app nao distingue apagado de proibido) e `:333`/`:588` revalidam o preco do catalogo ao restaurar (`useKitCatalogPriceRefresh`), preservando o snapshot cotado.
- **P1 · linha 13 · parcial · decisao** — 035 Definir contrato de embalagem. Falta: Fechamento, tampa/berço e mínimos da embalagem não existem no cadastro nem no app.
- **P1 · linha 14 · parcial · codigo** — 046 Recuperar alteracoes apos interrupcoes. Feito: backup ao fechar a aba, restaurado por `KitBuilderPage.tsx` (mesmo kit e kit diferente). Falta: retomada apos queda de rede durante a sessao.
- **P1 · linha 15 · parcial · codigo** — 067 Selecionar variantes comercializaveis. Feito: `src/lib/kit-builder/allowed-variants.ts` le `product_kit_components.allowed_variant_ids` (a coluna em `products` nao existe) e `useKitBuilderQueries.ts:335` aplica ao item; PR #5156 religou o `VariantSelector`. Falta: produto com `has_colors`/`has_sizes` e sem lista de variantes permitidas continua sem seletor.
- **P1 · linha 16 · implementado · codigo** — 073 Editar quantidades por linha. Feito: `SelectedItemsBadges.tsx` pede confirmacao antes de remover a ultima unidade e `useKitBuilder.ts` restaura item e personalizacao pelo 'Desfazer'.
- **P1 · linha 17 · implementado · codigo** — 077 Trocar produtos mantendo intencao. Feito: `src/lib/kit-builder/replace-item.ts:17-29` preserva a quantidade, `carryPersonalizationToReplacement` (:88-102) leva a arte e descarta so o mockup antigo, e `KitBuilderPage.tsx:40-55` avisa a diferenca de preco.
- **P1 · linha 18 · implementado · codigo** — 088 Selecionar ou substituir embalagem. Feito: PR #5159 ligou `useKitBoxSwapConfirm` em `KitBuilderPage.tsx:61,381`; trocar a caixa com tecnica/area cotadas abre o dialogo com o que sera descartado, e `KitBoxSwapConfirm.wiring.test.ts` guarda a fiacao.
- **P1 · linha 19 · implementado · codigo** — 109 Tratar ausencia de caixa adequada. Feito: o botao do comercial leva a composicao do kit (teste `BoxSelector.comercial.test.tsx`).
- **P1 · linha 20 · implementado · codigo** — 116 Validar dimensoes da aplicacao. Feito: `PersonalizationConfig.tsx` limita a medida (`clampConfiguredDimension`) e mostra a mensagem do limite, bloqueando a revisao.
- **P1 · linha 21 · implementado · codigo** — 118 Permitir personalizacao da embalagem. Feito: `useKitBuilder.ts:206-232` zera tecnica/area/preco da caixa anterior e avisa ao trocar de embalagem.
- **P1 · linha 22 · implementado · codigo** — 125 Construir previas de frente e verso. Feito: PR #5154 tirou o `scaleX(-1)` e avisa quando a foto do verso e ilustrativa.
- **P1 · linha 23 · parcial · decisao** — 134 Calcular lote e faixas comerciais. Falta: Não há preço por faixa de tiragem; o preço unitário é o mesmo para 50 ou 1000 kits.
- **P1 · linha 24 · implementado · codigo** — 142 Identificar kit e cliente corretamente. Feito: nome obrigatorio (PR #5151) e alerta de cliente removido do CRM com revalidacao por id (PR #5153).
- **P1 · linha 25 · implementado · codigo** — 164 Duplicar composicao com independencia. Feito: `KitLibraryPage.tsx` tem `duplicateMutation` com guarda de clique duplo.
- **P1 · linha 26 · implementado · codigo** — 165 Gerenciar favoritos e organizacao da biblioteca. Feito: `KitLibraryPage.tsx:256-268` tem `archiveMutation` com acao na lista e no card.
- **P1 · linha 27 · implementado · codigo** — Aplicar sugestao ao editor de verdade. Feito: o diálogo da IA oferece "Adicionar ao kit atual" além de "Substituir tudo" (`src/components/kit-builder/KitAIPromptDialog.tsx:565-577`), preservando o nome e o cliente do kit em edição.
- **P1 · linha 29 · parcial · decisao** — Calcular lote e faixas comerciais. Falta: A tabela de 50/100/200/500/1000 repete o mesmo preço unitário, sem faixa real do produto (KitPricingCard).
- **P1 · linha 30 · parcial · decisao** — Conectar atendimento comercial contextual. Falta: O botão do comercial não leva o contexto do kit; falta definir o canal comercial aprovado.
- **P1 · linha 31 · implementado · codigo** — Conflito entre dois editores do mesmo kit. Feito: PR #5150 (deteccao de conflito com tratamento proprio).
- **P1 · linha 32 · implementado · codigo** — Construir previas de frente e verso. Feito: PR #5154 (verso deixa de ser a frente espelhada).
- **P1 · linha 33 · parcial · codigo** — Consultar técnicas elegíveis por produto, componente e variante. Falta: Técnicas são buscadas só por produto (PersonalizationConfig.tsx:249,741), não por variante/componente.
- **P1 · linha 34 · parcial · decisao** — Decisao PO: Kit Maker D1-D8. Falta: Só D1 e D7 estão registradas; D2-D6 e D8 (embalagem, templates, frete, PDF, selos, conta de teste) seguem sem decisão escrita.
- **P1 · linha 35 · parcial · codigo** — Estoque, variantes e cache do catalogo. Falta: Falta teste com catálogo real paginado e estoque mudando durante a revisão.
- **P1 · linha 36 · parcial · codigo** — Estoque/lote/frete finais confirmados. Falta: O kit mostra plano de volumes mas não cota frete por CEP, e não há teste de lotes 1/50/100.
- **P1 · linha 38 · implementado · codigo** — Sugestao de IA nao escolhe item sem estoque. Feito: PR #5158 filtro `stock !== 0` em `src/lib/kit-builder/ai-composition.ts` (`null` = desconhecido continua elegivel); teste `ai-composition-estoque.test.ts`.
- **P1 · linha 39 · implementado · codigo** — Identificar kit e cliente corretamente. Feito: `validate-composition.ts` passou a exigir `name` (PR #5151) e cliente removido e tratado (PR #5153).
- **P1 · linha 40 · parcial · codigo** — Kit Maker: maxWeight, weight_g=0, posicao/escala da arte, filtro Publicados. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 41 · parcial · decisao** — Limites comerciais (mínimo, múltiplos, prazo, desconto) não ficam transparentes. Falta: Vendedor não vê múltiplo de venda nem prazo durante a montagem; depende da decisão sobre múltiplo/prazo/desconto.
- **P1 · linha 42 · parcial · decisao** — Lote e faixas comerciais. Falta: Não existe tabela de faixas de preço por quantidade para o kit.
- **P1 · linha 43 · implementado · codigo** — Permitir personalizacao da embalagem. Feito: `useKitBuilder.ts:206-232` zera e avisa a gravacao da caixa anterior.
- **P1 · linha 44 · implementado_errado · codigo** — Persistir arquivos e vínculos com segurança. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 45 · parcial · codigo** — Peso maximo da caixa. Feito: `weightRank` ja entra no ranking de `box-recommendations.ts`. Falta: estoque segue fora porque `KitBox` nao carrega estoque - checado depois por `useKitStockValidation`.
- **P1 · linha 46 · implementado · codigo** — Posição e tamanho da arte no mockup vêm da área real e da escolha do vendedor. Feito: PR #5179 — a posição (0-100%) é escolhida na prévia (`ArtPositionPicker.tsx` montado em `PersonalizationConfig.tsx:1144`), entra no fingerprint e no payload (`kitMockupDimensions.ts:90-91` via `percentNaFace`, `:49`), e o tamanho vem de `efetiva_largura_max`/`efetiva_altura_max` da área com `clampConfiguredDimension` (`PersonalizationConfig.tsx:164-166`, limite em `:289`). Persistência já existia: `mockupGenerationService.ts:232` grava `position_x/position_y` em `generated_mockups`.
- **P1 · linha 47 · implementado · codigo** — Previa frente/verso. Feito: PR #5154.
- **P1 · linha 48 · parcial · codigo** — Ranking de recomendacao de caixas. Feito: peso entra no ranking. Falta: estoque segue fora (mesmo motivo da linha 45) e a versao da regra nao e gravada.
- **P1 · linha 49 · parcial · codigo** — Resumo comercial final: falta rótulo de parcelas. Falta: Aviso de frete/tributos não incluídos existe; falta teste que garanta que o valor da tela é igual ao do PDF.
- **P1 · linha 50 · implementado · codigo** — Selecionar variantes comercializaveis. Feito: PR #5156 - o seletor dependia de `products.is_replaceable`, coluna que nao existe, e nunca aparecia; agora basta ter variantes permitidas. Falta: produto com `has_colors`/`has_sizes` sem lista em `product_kit_components`.
- **P1 · linha 51 · implementado · codigo** — Selecionar area e face de aplicacao. Feito: `src/lib/kit-builder/area-face.ts` deriva a face do codigo/nome da area cadastrada e a previa abre na face correta.
- **P1 · linha 52 · parcial · dono** — Tabela kit_quote_requests usada no codigo mas com 0 linhas em producao. Falta: Nenhum pedido de orçamento de kit foi gravado em produção até hoje (0 linhas, SQL 2026-12-05).
- **P1 · linha 53 · implementado · codigo** — Trocar produtos mantendo intencao. Feito: mesmo fix da linha 17 (`replace-item.ts`).
- **P1 · linha 54 · implementado · codigo** — Validar dimensoes da aplicacao. Feito: mesmo fix da linha 20.
- **P1 · linha 55 · implementado · codigo** — Validar orcamento e compatibilidade da IA. Feito: PR #5155 - aplicar/adicionar ficam bloqueados ate o vendedor assumir a conferencia do encaixe nao verificado.
- **P1 · linha 56 · parcial · codigo** — Validação canônica de encaixe/peso revalidada no servidor. Falta: Servidor revalida encaixe/peso/preço/mínimo, mas não grava a versão da regra nem há teste de paridade TS×SQL.
- **P1 · linha 57 · parcial · dono** — Vitrine de 'kits em destaque' e aba 'Sugeridos': tabela vazia. Falta: kit_templates segue com 0 linhas; falta cadastrar os kits curados na tela /admin/kit-templates.
- **P1 · linha 58 · parcial · dono** — maxWeight da caixa nunca preenchido. Falta: Carga máxima vem de box_weight_kg com valores irreais; falta dado confiável (D1/D2).
- **P1 · linha 59 · implementado · codigo** — Área/geometria enviada ao generate-mockup. Feito: PR #5179 — `buildKitMockupRequest` manda `positionX/positionY` escolhidos (`kitMockupDimensions.ts:90-91`) em vez de 50/50 fixo, mais `logoWidth/logoHeight` limitados à área; `buildMockupPayload` repassa em `mockupGenerationService.ts:376` e a edge normaliza (`generate-mockup/index.ts:426-427`).
- **P1 · linha 8 · nao_iniciado · dono** — Dados confiáveis de embalagem. Falta: Não há dado real de carga máxima das caixas; o box_weight_kg usado tem valores impossíveis (15 kg numa caixa de 37 g).
- **P1 · linha 9 · parcial · dono** — Exercitar upload, mockup, IA e orcamento com JWT real. Falta: Nenhum orçamento de kit foi criado de verdade em produção (kit_quote_requests=0) e upload/mockup/IA nunca foram exercitados com usuário real.


> Estado do bloco em 2026-12-12 (`main` a5fc222f): 22 linhas reclassificadas apos o merge das PRs #5149, #5150, #5151, #5153, #5154, #5155 e #5156. Itens marcados `implementado` trazem o arquivo e a linha que provam a correcao. As linhas 45, 48 e 50 seguem `parcial` com a pendencia exata.
## magazine-revista (`dominios/magazine-revista.md`)

- **P1 · linha 2 · nao_iniciado · dono** — Jornada completa da revista nunca foi provada em um ambiente de staging real. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 3 · nao_iniciado · decisao** — PDF da revista no servidor nunca foi implementado (só impressão do navegador). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 4 · parcial · codigo** — Ciclos de publicar/duplicar/revogar sem teste automático real em CI. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## mockup-magicup-ia (`dominios/mockup-magicup-ia.md`)

- **P1 · linha 1 · implementado · codigo** — Compartilhamento do mockup nunca usa URL pública: o link é assinado de novo no ato de compartilhar/baixar. Feito: o link compartilhado é reemitido como URL assinada antes de copiar, enviar no WhatsApp e baixar PNG (`freshShareUrl` -> `resolveMockupAssetUrl`) — `src/components/mockup/ShareMenu.tsx:36-37`, usado em `:41`, `:51` e `:72`.
- **P1 · linha 10 · implementado · codigo** — Botão WhatsApp do Magic Up não envia imagem. Feito: `ShareMenu.tsx:107` emite a URL assinada antes de abrir o WhatsApp (`freshShareUrl`), entao o link da imagem vai na mensagem.
- **P1 · linha 11 · parcial · dono** — Geração de mockup com área real sem execução/teste autorizado. Falta: Ninguém rodou a geração real de mockup em ambiente autorizado; os testes e2e só checam login.
- **P1 · linha 12 · parcial · decisao** — Magic Up: defeitos E-4/E-8/F-18 e 6 decisões de negócio. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 13 · parcial · codigo** — Mídia XBZ: worker de galeria (17.709 imagens). Falta: O importador de imagens XBZ é só um esqueleto ('not_implemented') e a tabela que ele lê não existe no banco; as 17.709 imagens não são processadas.
- **P1 · linha 14 · implementado · codigo** — Mockup lê asset por URL assinada, não pública. Feito: a leitura assina o caminho do bucket (`createSignedUrl`) em vez de montar URL pública — `src/hooks/mockup/useClientMockups.ts:82` e `src/hooks/mockup/mockupSignedUrls.ts:22`.
- **P1 · linha 15 · implementado · codigo** — Mockup salva product_id nulo no retry. Feito: quando o `product_id` viola a FK o salvamento repete com `null` e avisa o vendedor com `toast.warning('Mockup salvo sem vínculo com o produto')` — `src/hooks/mockup/mockupGenerationService.ts:266-284`.
- **P1 · linha 16 · parcial · dono** — R22 #24/#25 aplicar 3 migrations prontas. Falta: A parte de mockup foi resolvida por outra migration, mas as duas de produtos (20260928212000 e 20260928213000) seguem esperando o disparo do workflow pelo dono.
- **P1 · linha 17 · implementado_errado · decisao** — Workflows de IA (/admin/workflows) sem persistência nem execução. Falta: A tela de workflows existe no menu de dev mas não salva nem executa nada; o dono precisa decidir entre implementar ou retirar.
- **P1 · linha 18 · implementado · codigo** — Posição da arte no mockup. Feito: PR #5179 — antes ia sempre 50/50; agora o vendedor escolhe o ponto na grade 3x3 (`ArtPositionPicker.tsx`), a prévia desenha a arte na posição escolhida e o valor chega à edge e ao banco (`kitMockupDimensions.ts:90-91`; `mockupGenerationService.ts:232`). A geometria automática a partir de `kit_component_print_areas` continua ausente: a tabela não tem colunas de coordenada (baseline `20261210160000_baseline_schema.sql:84805`), por isso a posição é escolha do vendedor, não dedução da área.
- **P1 · linha 2 · implementado · codigo** — Exclusão de mockup não verifica se está anexado a um orçamento. Feito: `deleteMockupFromDb` consulta `findMockupUsage` (quote_items + art_file_attachments) e lança `MockupInUseError` antes de tocar no registro, então mockup dentro de orçamento/arte não vai para a lixeira — `src/hooks/mockup/mockupGenerationService.ts:584-586` (checagem em `:528-567`).
- **P1 · linha 3 · implementado · codigo** — Exclusão de mockup é delete físico, sem soft delete. Feito: a exclusão virou soft delete: grava `deleted_at` e mantém os PNGs no storage (`src/hooks/mockup/mockupGenerationService.ts:576-597`); a lixeira lida por `useClientMockups` passa a receber os itens.
- **P1 · linha 4 · implementado · codigo** — Fila de lote do Magic Up sempre reporta sucesso. Feito: `summarizeBatchOutcome()` conta sucessos e falhas e devolve `success` / `warning` / `error` (`src/lib/magic-up/batch-outcome.ts:40-75`), consumido em `src/hooks/intelligence/useMagicUpState.ts:698-716`: quando nenhuma variação sai, o vendedor recebe toast de erro com as variações sem imagem; teste `src/lib/magic-up/__tests__/batch-outcome.test.ts`.
- **P1 · linha 5 · nao_iniciado · codigo** — Geração paga do Magic Up sem cancelamento/idempotência. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 6 · nao_iniciado · codigo** — Magic Up grava imagem em base64 na tabela. Falta: As imagens do Magic Up ficam dentro do banco (1 de 1 em base64); falta guardar em armazenamento privado e gravar só o caminho.
- **P1 · linha 7 · nao_iniciado · codigo** — Mockup grava em bucket público mockup-assets. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 8 · nao_iniciado · dono** — Não existe staging real para provar mockup/IA ponta a ponta. Falta: Não há ambiente de teste nem conta de teste para provar a geração e o custo de IA antes da produção; depende do dono liberar.
- **P1 · linha 9 · implementado · codigo** — Assistente de IA do mockup (Matheus) não ligado à edge. Feito: `AIMockupAssistant.tsx:115` chama a edge `mockup-assistant` via `invokeEdge`; `AIMockupAssistant.test.tsx` guarda o contrato.

> Estado do bloco em 2026-12-13 (`main` d4d598af): 6 linhas reclassificadas como `implementado` (1, 2, 3, 4, 14 e 15) com arquivo e linha na evidência. As linhas 5, 6, 7, 13 e 18 seguem `nao_iniciado`/`parcial` porque dependem de bucket privado, cancelamento de geração paga e área real de impressão (migration/regra 8).

## notificacoes-comunicacao (`dominios/notificacoes-comunicacao.md`)

- **P1 · linha 1 · nao_iniciado · codigo** — Alerta em tempo real (Slack/WhatsApp) para uptime e falha de deploy. Falta: Quando o site cai ou o deploy de produção falha, o aviso fica só numa issue do GitHub e ninguém é avisado por WhatsApp, e-mail ou Slack (ci-issue/action.yml, uptime-monitor.yml e deployment-failure-alert.yml não têm canal externo, e nada mudou no delta).
- **P1 · linha 2 · nao_iniciado · codigo** — Nenhum alerta de CI/uptime/n8n chega ao dono (WhatsApp ou e-mail). Falta: É o mesmo pedido da linha 1 (acoplar um canal externo à ci-issue e ao uptime-monitor), mais o Error Workflow do n8n, que só pode ser configurado no painel do n8n.
- **P1 · linha 3 · implementado · codigo** — collections-watcher dedupe por data. Feito [PR #5173]: incidentKey = collections_drop:<collectionId> (buildIncidentKey, index.ts:20-27); quedas agrupadas por coleção com action_url por coleção (index.ts:113-140); janela de 24h mantida em alreadyNotified. Contrato textual com 7 asserções novas.
- **P1 · linha 5 · parcial · codigo** — Envio e reenvio de webhooks de saída nunca rodam de fato (sem cron ligado). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 6 · parcial · codigo** — Notificação push no navegador (Web Push/VAPID) não funciona de verdade. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 7 · parcial · codigo** — Relatórios agendados marcados como 'enviados' mesmo quando o e-mail não sai. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 8 · orfao · decisao** — Fila webhook_outbox e seu cron ficaram desligados e nunca rodaram. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## orcamentos-quotes (`dominios/orcamentos-quotes.md`)

- **P0 · linha 1 · parcial · codigo** — Alçada máxima de desconto (approval_required_above). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 3 · parcial · dono** — Orçamento de kit nunca executado ponta a ponta com usuário real. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 10 · implementado · codigo** — CNPJ alfanumérico rejeitado. Feito: `src/utils/masks.ts` normaliza CNPJ alfanumerico (`normalizeCnpj`, `isNormalizedCnpj`, `maskCnpj`): 12 posicoes `[0-9A-Z]` e 2 DVs numericos.
- **P1 · linha 11 · implementado · Feito (já na main, verificado em 2026-12-26): handleGenerateQuote (src/pages/products/CartsListPage.tsx:156-178) chama fetchInactiveProductIds, usa splitCartItemsByAvailability (src/lib/products/cart-availability.ts:20) e buildCartUnavailableMessage; se todos os itens estiverem inativos o orçamento não é gerado (:175-176).
- **P1 · linha 12 · nao_iniciado · codigo** — URL de mockup/arte guardada crua. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 13 · implementado · codigo** — Corrida em updateQuoteStatus sem CAS. Feito: `quoteService.ts:380` faz update condicional por status e devolve `reason: 'concurrent_change'` em `QuoteStatusTransitionError` quando outro clique ja mudou o registro.
- **P1 · linha 14 · nao_iniciado · decisao** — CEP de destino da cotação sem fonte. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 15 · implementado · Feito (já na main): a migration 20260515000000_onda17_fn_quotes_recalc_subtotal_completo.sql:28-34 e :112 grava discount_amount DERIVADO de discount_percent (não mais os dois independentes) e documenta o caso 'discount_amount inconsistente com discount_percent' como resolvido; o log do front continua como guarda de leitura (useQuoteBuilderState.helpers.ts:585-590) e só dispara em dado legado.
- **P1 · linha 16 · nao_iniciado · codigo** — Levantamento das cotações sem custo de personalização. Falta: Ninguém mediu quantas propostas saíram sem custo de gravação nem quanto isso vale em R$.
- **P1 · linha 17 · nao_iniciado · decisao** — Expirar discount_approval_requests via cron. Falta: Pedido de aprovação de desconto fica pendente para sempre (nenhum cron com 'discount'); o dono define o prazo.
- **P1 · linha 18 · implementado · Feito (já na main e aplicado em produção): trigger trg_quote_items_assert_moq chamando fn_quote_items_assert_moq em supabase/migrations/20261210003000_quote_items_assert_moq.sql:44-82; MIGRATIONS_SYNC_LOG.md:1578 marca `applied` em 2026-12-12. Pula kit_group_id (já validado pela view) e itens manuais.
- **P1 · linha 19 · implementado · codigo** — Markup por linha x agregado divergente. Feito: quoteHelpers.ts:110-115 aplica o markup linha a linha (`calculateMarkedSubtotal`) e o subtotal persistido fecha com a soma das linhas; `src/lib/quotes/__tests__/markup-divergence.test.ts` cobre soma das linhas, markup zero, arredondamento da personalização e resumo do builder — 4 testes verdes, sem `it.fails`.
- **P1 · linha 20 · nao_iniciado · codigo** — Bucket privado quotes-private. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 21 · nao_iniciado · dono** — Provar a jornada de orçamento em staging. Falta: Não existe ambiente de staging (sem .env.staging); criar é decisão de custo do dono.
- **P1 · linha 23 · nao_iniciado · codigo** — Registrar as fórmulas das RPCs transacionais de cotação. Falta: Falta o documento que explica como cada RPC calcula o total (pré-requisito dos relatórios de divergência).
- **P1 · linha 24 · nao_iniciado · codigo** — Relatório de cotações com total divergente. Falta: Ninguém sabe quantas propostas foram enviadas com total errado.
- **P1 · linha 25 · implementado · codigo** — Restaurar rascunho de orçamento em edição. Feito: rascunho restaurado com validacao em `useQuoteBuilderState.ts:271-285` + `src/lib/quotes/applyRestoredDraft.ts` (`rascunhoRestauradoEValido`).
- **P1 · linha 26 · implementado_errado · dono** — Trava de transições de status + teste SQL no CI. Falta: A migration 20261203190000 está na main mas não foi aplicada em produção e o teste do CI vigia esse arquivo, não a regra que vale no banco.
- **P1 · linha 27 · nao_iniciado · decisao** — Trigger 'carrinho pronto exige itens'. Falta: Carrinho vazio pode ir para 'pronto para orçamento' pela API; o dono decide se a regra entra no banco.
- **P1 · linha 29 · nao_iniciado · codigo** — crm-callback-reprocess com lógica duplicada. Falta: O reprocessamento de callback do CRM usa cópia própria do mapeamento e pode gravar campos diferentes do caminho normal.
- **P1 · linha 31 · implementado · codigo** — Ação 'Anexar mockups' no orçamento. Feito: `QuoteItemMockups` está montado no editor do item do orçamento (`src/components/quotes/QuoteItemEditorSheet.tsx:171`): lista os mockups salvos do cliente com estados de carregando/erro/vazio e grava os caminhos escolhidos em `item.mockup_urls`.
- **P1 · linha 32 · parcial · dono** — Cobertura de áreas de gravação. Falta: Cerca de 4,3 mil produtos ativos sem área de gravação não podem ser cotados com personalização; falta plano de curadoria do dono.
- **P1 · linha 33 · parcial · decisao** — Config única de teto de markup/desconto. Falta: O teto de 50% segue repetido em 3 arquivos do front e no banco; o dono decide se ele é fixo ou configurável.
- **P1 · linha 34 · parcial · decisao** — E07 — 3 itens P1 sem decisão. Falta: Falta a decisão do PO sobre a trava de carrinho vazio (a trava de preço de quote_items já existe).
- **P1 · linha 35 · parcial · dono** — Prova de aprovação de desconto no canônico. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 36 · parcial · decisao** — Regras de desconto na documentação (15/30%). Falta: regras.md:103-105 promete 15/30% e o banco usa 0/5/10/100; o dono decide qual regra vale.
- **P1 · linha 37 · implementado · codigo** — Técnicas: lista lê uma tabela e mutações escrevem em outra. Feito: editar a tecnica grava na tabela que a lista e a precificacao leem (`src/hooks/tecnicas/useTecnicaMutations.ts:27` + `src/lib/tecnicas/tecnica-price-table-patch.ts`); campos que nao existem na tabela de preco avisam em vez de fingir sucesso.
- **P1 · linha 39 · implementado · Feito (já na main e aplicado em produção): supabase/migrations/20261222110000_dar_expected_version_required.sql recusa a chamada sem versão com 40001 antes de qualquer escrita (:1-17); MIGRATIONS_SYNC_LOG.md:1558 marca `applied` em 2026-12-12. O `DEFAULT NULL` da assinatura é proposital para não criar overload.
- **P1 · linha 40 · parcial · codigo** — e2e-quotes.yml não absorve e2e-discount-approval.yml. Falta: Os dois workflows seguem separados e o E2E de aprovação de desconto está desligado.
- **P1 · linha 41 · implementado · codigo** — Markup default ausente no adapter de preço. Feito: `tests/lib/personalization/adapters/price-response.adapter.test.ts:180-188` garante markup default 0 quando o payload não traz markup (sem NaN e sem preço com margem inventada, o preço vem do RPC já precificado) e `markupToMargin()` separa markup de margem (`src/lib/personalization/adapters/price-response.adapter.ts:99-106`); arquivo com 16 testes verdes.
- **P1 · linha 43 · implementado · decisao** — 7 peças de orçamento órfãs. Feito: `QuoteSignaturePad` e `QuoteApprovalCard` montados em `src/pages/public/QuoteApprovalPage.tsx`, `QuoteValidityBanner` em `src/pages/quotes/QuoteViewPage.tsx`, `MarginInsightBadge` e `NegotiationMarkupCard` em `src/components/quotes/QuoteBuilderSummaryPricing.tsx`; a guarda `src/tests/orphan-mounts.test.ts` impede que saiam de novo.
- **P1 · linha 46 · implementado · decisao** — QuoteSignaturePad órfão. Feito: montado em `src/pages/quotes/PublicQuoteApprovalPage.tsx:9` e `src/pages/public/QuoteApprovalPage.tsx:18`, guardado por `src/tests/orphan-mounts.test.ts:83`.
- **P1 · linha 47 · implementado · decisao** — convert_quote_to_order sem UI. Feito: `QuoteConvertToOrderButton` é renderizado em `src/pages/quotes/QuoteViewPage.tsx:236` e a service chama a RPC em `src/services/quoteLifecycleService.ts:35`.
- **P1 · linha 48 · implementado · codigo** — DiscountApprovalQueue já está montado em /admin/aprovacoes-desconto (deixou de ser órfão), mas grava status sem guarda de concorrência. Feito: a fila chama `respondToApproval` -> RPC `respond_discount_approval_transactional` com `_expected_version` (`discountApprovalResponder.ts:73`), sem updates diretos.
- **P1 · linha 49 · parcial · decisao** — RPCs de orçamento/pedido sem chamador. Falta: `convert_quote_to_order` e `submit_quote_response` já têm chamador (`quoteLifecycleService.ts:35`, `usePublicQuoteApproval.ts:148`); ainda sem chamador: `fn_create_quote_v3` e `fn_save_quote_draft` — ligar ou arquivar.
- **P1 · linha 50 · implementado · codigo** — Badge 'Visualizado' lê tabela nunca alimentada. Feito: abrir o link publico registra a visualizacao (`src/pages/quotes/PublicQuoteApprovalPage.tsx:29` -> `mark_quote_viewed` em `usePublicQuoteApproval.ts:105`; RPC na migration `20261222140000_public_quote_portal.sql:168`), alimentando o badge e o funil.
- **P1 · linha 51 · nao_verificavel · nao_verificavel** — Prova round-trip/E2E de orçamento com variante. Falta: Ninguém provou contra o banco real que a variante do produto é gravada e relida no orçamento (checkbox :30 aberto, 0 specs E2E).
- **P1 · linha 8 · nao_iniciado · decisao** — Aprovação pública de orçamento por link/token. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 9 · nao_iniciado · codigo** — Botão 'cotar frete' no QuoteBuilder. Falta: O frete continua digitado à mão no orçamento (QuoteBuilderPage shipping-cost-input), sem cotação automática.

## outro (`dominios/outro.md`)

- **P1 · linha 1 · parcial · codigo** — Artefatos mortos na raiz e mock no caminho de produção (ProductMatchPage). Falta: O cliente já não vê produto inventado: o mock só aparece em desenvolvimento, pela guarda em ProductMatchPage.tsx:52. Falta apagar os 2 scripts mortos da raiz (test-hooks-safety.mjs e test-magazine-fix.mjs), que continuam lá, e tirar o mock do código da tela.
- **P1 · linha 2 · implementado_errado · decisao** — Editor de Workflows de IA (/admin/workflows) sem persistência. Falta: O dono precisa decidir entre construir de verdade (tabela, salvar e executar) e tirar a tela e o menu do ar. Hoje a tela mostra 'Ativo', mas não salva nem executa nada.
- **P1 · linha 3 · nao_verificavel · nao_verificavel** — Ingestão n8n de imagens (SPOT/Só Marcas), rotação da service_role e Error Workflow global. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## testes-qa-e2e (`dominios/testes-qa-e2e.md`)

- **P0 · linha 1 · parcial · codigo** — 15 fluxos E2E P0 bloqueados por tela de degradação. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 10 · orfao · dono** — Spec E2E real do Fluxo 1 do Kit Maker. Falta: O teste existe mas nenhum robô o executa; precisa da autorização do dono (E2E_ALLOW_PROD_KIT_QUOTE) ou de staging.
- **P1 · linha 11 · nao_iniciado · codigo** — Spec E2E do Fluxo 2 do Kit Maker (caixa primeiro). Falta: Não há nenhum teste de quem monta o kit começando pela caixa.
- **P1 · linha 12 · nao_iniciado · codigo** — Teste contra banco do orçamento do Kit Maker (idempotência/concorrência). Falta: Nunca foi provado contra banco que duplo clique em 'Criar Orçamento' não gera dois pedidos.
- **P1 · linha 13 · nao_iniciado · codigo** — Teste de proteção/papel nas rotas. Falta: Nenhum teste garante que cada tela de admin nasce com guarda e papel mínimo corretos.
- **P1 · linha 14 · parcial · codigo** — Testes P0 críticos ainda esqueleto. Falta: Integrações externas (0 testes reais) e metade das falhas de edge seguem só com título, e a pasta tests/p0 não roda em nenhum robô.
- **P1 · linha 15 · nao_iniciado · codigo** — Testes de RLS de storage. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 16 · parcial · codigo** — Testes reais de banco do Kit Maker. Falta: A ferramenta de banco descartável existe, mas falta a suíte do orçamento de kit (repetição, rollback, concorrência).
- **P1 · linha 17 · nao_iniciado · dono** — Usuário de teste dedicado do Kit Maker + segundo usuário. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 18 · nao_iniciado · codigo** — docs/qa/hooks-sem-teste.md + testes dos hooks do dinheiro. Falta: Hooks de preço de kit, markup e aprovação de desconto seguem sem teste e sem inventário.
- **P1 · linha 19 · parcial · codigo** — Testes P0 Vitest só esqueleto. Falta: external-integrations continua 100% esqueleto e edge-functions-failing tem 8 casos pulados.
- **P1 · linha 2 · parcial · codigo** — RLS kit B×A + duas abas/autosave. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 20 · parcial · codigo** — Bateria de integridade antes da entrega visual. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 21 · parcial · codigo** — E2E com dataset vazio deve reprovar. Falta: 41 pontos de test.skip(true) ainda fazem o E2E ficar verde sem testar nada.
- **P1 · linha 22 · parcial · codigo** — E2E timeout da suíte principal. Falta: A suíte principal e2e.yml segue desligada e o nightly-full falhou todas as noites de 29/11 a 04/12.
- **P1 · linha 23 · parcial · codigo** — Reativar E2E P0 desligados. Falta: Ainda há 23 skips nos specs P0 e a pasta não é executada por nenhum robô ativo.
- **P1 · linha 24 · parcial · codigo** — S14 dois editores salvam a mesma revisão. Falta: Nenhum teste (unitário ou banco) prova que dois vendedores editando o mesmo kit não se sobrescrevem.
- **P1 · linha 25 · parcial · dono** — Smoke tests externos reais. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 26 · parcial · codigo** — Suite P0 de resiliência em skip. Falta: Cenários restantes de vitest e Playwright P0 seguem pulados.
- **P1 · linha 27 · parcial · codigo** — Testes de fachada it.skip em tests/p0. Falta: Zerar ou formalizar como manual os skips/todo restantes de tests/p0 (≈20).
- **P1 · linha 28 · abandonado · decisao** — E48 e2e.yml regressão shardada. Falta: Dono decidir reativar a regressão E2E completa (e2e.yml desligado) — mudança de workflow exige aprovação.
- **P1 · linha 29 · nao_verificavel · nao_verificavel** — Corrigir falhas P0 segurança/authz de jun/2026. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 3 · nao_iniciado · dono** — Conta de teste dedicada do Kit Maker (kitmaker.e2e). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 30 · nao_iniciado · codigo** — Fechar a suíte verde e travar. Falta: A suíte completa de testes não roda em nenhum robô ativo; ninguém sabe se está verde.
- **P1 · linha 31 · nao_verificavel · nao_verificavel** — Teardown de dados de teste incompleto. Falta: Evidência está no anexo privado do dono; por fora só se vê 72 contas de teste em produção sem limpeza.
- **P1 · linha 32 · nao_verificavel · nao_verificavel** — Validar publicação/PDF/persistência da revista em ambiente autorizado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 4 · nao_iniciado · codigo** — Descriptors das edges públicas da revista + token revogado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 5 · parcial · dono** — E2E do Kit Maker até o orçamento (dois percursos). Falta: O teste do percurso 'itens primeiro' existe mas nunca rodou (exige autorizar escrita em produção ou staging) e o percurso 'caixa primeiro' não tem teste.
- **P1 · linha 6 · nao_iniciado · decisao** — Ambiente de staging real. Falta: Decisão de custo do dono: criar um projeto Supabase de staging ou aceitar escrita controlada em produção.
- **P1 · linha 7 · parcial · dono** — Percurso completo do Kit Maker ponta a ponta. Falta: Rodar de verdade o teste do orçamento de kit (kit_quote_requests segue com 0 linhas) e escrever o do percurso pela caixa.
- **P1 · linha 9 · nao_iniciado · decisao** — Separar contas de teste do banco de produção. Falta: 72 das 86 contas em produção são de teste; dono precisa autorizar apagar e ligar a limpeza automática (0 cron de e2e-cleanup).

## Reconferência dos 204 itens dados como resolvidos

- **P0 · linha 41 · parcial · decisao** — Webhooks: retry e idempotência por quote_id sem teste (2 it.todo). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 56 · implementado_errado · codigo** — Alçada máxima de desconto (approval_required_above) só existe no navegador. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 61 · implementado_errado · codigo** — Preço do orçamento normal sem validação completa no servidor. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P0 · linha 62 · implementado_errado · codigo** — Preço do orçamento de kit sem validação completa no servidor. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## Efeito real dos commits mergeados de 28/11 a 05/12

- **P1 · linha 0 · implementado_errado · codigo** — Porteiro de promoção da Vercel (5cb72cfd, P0 #38) faz todo deploy de produção da main falhar. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 0 · implementado_errado · codigo** — Edge functions alteradas depois de 2026-12-01 14:53Z não foram publicadas (manage-users, step-up-verify, send-transactional-email, bitrix-sync, _shared retry). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 0 · implementado_errado · decisao** — Policy de SELECT tautológica em attribute_definitions, attribute_groups e material_variations continua em produção (migration 20261130011644 travada de propósito). Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 0 · implementado_errado · codigo** — Alçada máxima de desconto (approval_required_above) cobrada só no front (1b32f408, P0 #56). Falta: Migration que faça fn_quotes_validate_discount, request_discount_approval_transactional e assert_quote_discount_integrity recusarem desconto acima de approval_required_above. Hoje as quatro funções leem só max_discount_percent.
- **P1 · linha 0 · parcial · dono** — Feed de estoque SPOT parado desde 2026-06-23 (o guard da bdadb4a2 funciona, mas o cron falha 24/24 em 24h). Falta: Religar o fluxo n8n que grava o estoque SPOT no bronze (supplier_products_raw). A última escrita foi em 2026-06-23 07:01Z, segundo cron.job_run_details do spot-stock-fast-sync.

## Regras de negócio × código × banco

- **P1 · linha 0 · implementado_errado · decisao** — Alçada de desconto: approval_required_above só é aplicada no front, e a regra 15/30% do PO não existe. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 0 · implementado · codigo** — Kit Maker: personalização da caixa sem preço entra como R$ 0 e o servidor aceita personalization_cost do cliente. Feito: `useKitBuilderQuote.ts` recusa o kit antes de gravar (throw `Preço de personalização da caixa indisponível...`) e `price-calculator.ts:164` devolve `personalizationPriced=false` quando caixa/item tem gravação habilitada sem preço; `subtotal-personalization.test.ts` cobre caixa sem preço e item com preço zero — 5 testes verdes. Resta o lado servidor (`fn_kit_quote_assert_server_price` faz coalesce) — migration, aguarda aval do dono.
- **P1 · linha 0 · parcial · codigo** — Quantidade mínima (MOQ) não bloqueia no orçamento comum. Falta: O orçamento comum só usa min_quantity como quantidade inicial (src/hooks/quotes/useQuoteItems.ts:72). Não há validação no envio nem trigger em quote_items. O Kit Maker já valida no servidor (migration 20261201060002).
- **P1 · linha 0 · implementado · decisao** — Orçamento aprovado não gera pedido (convert_quote_to_order órfã). Feito: a conversão é manual pelo botão do orçamento (`QuoteViewPage.tsx:236`) via `quoteLifecycleService.ts:35`, e o pedido resultante abre em `/pedidos/:id` (`src/routes/quote-routes.tsx:51`).

## Docs novos catalogados depois de 28/11

- **P1 · linha 0 · nao_iniciado · codigo** — Monitor de vitalidade da CI rodando fora do GitHub Actions (alerta quando todo run vira startup_failure ou nenhum run conclui em N horas). Falta: Criar um monitor fora do Actions (pg_cron + edge ou n8n) que consulte /actions/runs e alerte. Hoje nada fora do Actions confere isso: grep 'startup_failure' em supabase/functions = 0, e só aparece em workflows e scripts que morrem junto com a CI. É o passo 1 do POSTMORTEM_2026-12-02_ACTIONS_LOCAL_ONLY.md.
- **P1 · linha 0 · implementado_errado · dono** — Guarda actions-policy-guard (e a de branch protection) não lê a política real: falta token com administration:read. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 0 · implementado_errado · codigo** — Correção que tira a URL e o token do webhook da resposta de erro (#4389) está mergeada mas não foi publicada. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 0 · parcial · dono** — Rotacionar E2E_*_PASSWORD e apagar os artefatos de E2E gerados antes de o trace ser desligado. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **P1 · linha 0 · implementado_errado · dono** — Porteiro da Vercel: falta GITHUB_TOKEN no projeto e não há re-disparo quando o Gate Final fica verde. Falta: Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.


> Estado deste anexo em 2026-12-12 (`main` d7f67a39): 14 linhas reclassificadas neste passe com arquivo:linha de prova. Merges deste passe: #5158 (IA nao escolhe item sem estoque), #5159 (confirmacao ao trocar a embalagem), #5160 (teto de uso da IA de kit builder). Linhas `implementado` significam codigo presente na `main` coberto pelo arquivo citado; as `parcial` trazem a pendencia exata.

> Estado deste anexo em 2026-12-12 (2o passe, `main` 0994f31c): 12 linhas reverificadas uma a uma. As `implementado` foram confirmadas lendo o codigo citado; as `parcial` trazem a lacuna exata que resta. Nenhum destes itens depende de decisao do dono.
> Estado deste anexo em 2026-12-12 (3o passe, `main` 6d1081f3df): o painel de cobertura deixou de ser parcial — passou a persistir o relatório importado e ganhou entrada de menu DEV (PR #5164).
