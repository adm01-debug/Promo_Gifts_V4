# P1 da auditoria de 2026-11-28 — revalidado contra a main e o banco vivo (2026-12-02)

Isto NÃO é a auditoria. É o resultado de reconferir, item por item, os 406 P1 que ela
listou — contra `origin/main` de 2026-12-02 e contra o banco de produção
`doufsxqlfjyuvxuezpln` (somente leitura). A coluna de status da auditoria original não foi
usada como verdade: cada item foi reaberto do zero.

**Por que existe:** a auditoria tem 4.312 entregáveis e várias já estavam feitas. Sem este
registro, a próxima sessão recomeça a conferência de 403 itens — foram ~5,4 milhões de
tokens e 1.090 chamadas de ferramenta para produzir o que está abaixo.

## Números

- **403 linhas P1** existem de fato nos 18 arquivos de domínio (o cabeçalho da auditoria diz 406; a diferença é contagem, ver as notas por domínio).
- **403 conferidas**, nenhuma amostragem.
- **45 já estavam resolvidas** e saem da fila, cada uma com a evidência que fecha.
- **232 confirmadas como pendentes**, assim classificadas:

| classificação | o que significa | itens |
|---|---|---|
| `PENDENTE-CODIGO` | dá para fazer sem decisão de negócio | 155 |
| `PENDENTE-DECISAO` | precisa de uma escolha técnica/arquitetural | 37 |
| `PENDENTE-DONO` | só o dono resolve (rotação de chave, painel, custo) | 38 |
| `NAO-VERIFICAVEL` | sem acesso (painel GitHub/Supabase/Vercel/Cloudflare) | 2 |

**Limite de evidência declarado:** tudo acima é leitura de código em `origin/main`, catálogo
e dados de produção, e API do GitHub. Nenhuma escrita: sem commit, PR, DDL ou
INSERT/UPDATE/DELETE. O app não foi aberto em runtime e a suíte não foi executada.
A fase de verificação adversarial de cada achado **não terminou** — o limite semanal de uso
cortou 292 dos 333 agentes. Onde há contagem de votos, ela está no item; onde não há, o
achado tem a evidência do revisor mas não passou por refutação independente.

## Fila por domínio

| domínio | P1 no arquivo | já resolvidos | confirmados pendentes |
|---|---|---|---|
| `banco-migrations-rls` | 65 | 8 | 25 |
| `kit-maker` | 54 | 4 | 25 |
| `orcamentos-quotes` | 44 | 6 | 25 |
| `auth-rbac-seguranca` | 69 | 7 | 23 |
| `mockup-magicup-ia` | 18 | 0 | 18 |
| `testes-qa-e2e` | 31 | 4 | 16 |
| `catalogo-produtos-medallion` | 19 | 1 | 16 |
| `edge-functions` | 20 | 5 | 15 |
| `clientes-crm-integracoes` | 17 | 1 | 15 |
| `estoque-fornecedores-frete` | 14 | 2 | 12 |
| `ci-workflows-gates` | 15 | 3 | 11 |
| `infra-deploy-observabilidade` | 13 | 1 | 11 |
| `notificacoes-comunicacao` | 8 | 1 | 7 |
| `bi-inteligencia-relatorios` | 5 | 1 | 5 |
| `docs-governanca-processo` | 5 | 0 | 3 |
| `magazine-revista` | 3 | 0 | 3 |
| `outro` | 3 | 1 | 2 |
| `ui-design-a11y-mobile` | 0 | 0 | 0 |

## banco-migrations-rls

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

CONTAGEM. O arquivo parte 1 tem exatamente 65 linhas P1 (confere com o cabecalho). A parte 2 tem 0. A parte 3 tem 0: os 2 "P1" que aparecem num grep ingenuo sao falsos positivos do texto "P18 migration 1" (linha 85) e "P100-085" (linha 46), dentro da tabela de 4 colunas da secao "## Superados ou decididos como nao fazer (117)", que nao tem coluna de severidade. Conferi as 65, nenhuma ficou de fora.

JA RESOLVIDOS (8 de 65), com a evidencia que me fez descartar:
- #14 colisao de versao 20261128160000 entre PRs #4213/#4215: resolvida por renumeracao — em origin/main existe so supabase/migrations/20261128220000_kit_quote_server_authoritative_price.sql e nenhum arquivo 20261128160000.
- #35 revogar privilegios PUBLIC nas tabelas net: information_schema.role_table_grants schema 'net' grantee 'PUBLIC' = nenhum.
- #39 fn_cron_safe_run mascara falhas: pg_proc.prosrc de fn_cron_safe_run contem RAISE EXCEPTION (= true).
- #45 REVOKE de zapp_catalog_stats sem efeito: has_function_privilege anon=false, authenticated=false.
- #64 Pacote #1/#2 (mcp_kv_get, zapp_catalog_stats, fix_004): mcp_kv_get/set/check_secret todos anon=false auth=false; zapp revogada; current_org_id (alvo do fix_004) nao existe mais no banco. Sobrou so o registro formal da aprovacao, que virou um item da lista.
- #50 e #71 Revista/Catalogo Digital so por RPC: as tabelas de conteudo da Revista nao tem mais INSERT/UPDATE/DELETE para authenticated. Residuo que NAO reportei como P1 porque nao impede nada para o usuario: magazine_templates e magazine_view_rollup_watermark ainda tem escrita direta para authenticated (as outras tres — reader_state, public_reactions, public_view_events — sao estado por usuario, escrita direta e o desenho correto).
- #73 migration-dry-run com lock_timeout efetivo: .github/workflows/migration-dry-run.yml:37 define PGOPTIONS '-c lock_timeout=5s -c statement_timeout=60s' no nivel do job, o que vale para o psql.
- Parcialmente resolvidos, reportados apenas pela metade que falta: #52 (user_roles ja tem trg_user_roles_audit; falta quote_items) e #44 (fix_security_definer_search_path cumprido — 0 funcoes SECURITY DEFINER sem search_path; fix_004 sem objeto; falta so o e17 do fn_super_filtro, que foi dobrado no item das funcoes executaveis por anon e no item do ledger).

AGRUPAMENTOS QUE FIZ (65 linhas -> 25 itens), para o dono nao ler o mesmo problema cinco vezes:
- #15 a #20 (6 linhas, uma por tabela) -> 1 item de tautologia de RLS.
- #12, #41, #51 -> 1 item de views SECURITY DEFINER.
- #33, #42 -> 1 item de Realtime.
- #13, #29, #59 -> 1 item de baldes de mockup.
- #48, #53, #69 -> 1 item do Bloco 0 / categoria principal.
- #21, #24, #72 -> 1 item de ledger fora da transacao.
- #5, #31, #32, #70, #74, #75 -> 1 item de testes de RLS com duas contas.
- #22, #55, #64 -> 1 item de aprovacao formal dos pacotes.
- #21(ledger), #25, #28, #40, #43, #44, #46, #47, #49, #54, #57, #61, #62(parte E17), #65 -> 1 item das 111 migrations so-no-repo. Os numeros da auditoria conferem hoje: 3168 versoes no repo contra 3063 no ledger = 111 so-no-repo, 6 so-no-banco.

ONDE DISCORDO DA SEVERIDADE DA AUDITORIA (reportei, mas com o risco real escrito):
- #69/#53 (categoria principal de 576 produtos): nao quebra tela nenhuma, porque o front sempre cai para category_id (useProductsManager.ts:208 e dois hooks de inteligencia). O prejuizo e em relatorio por categoria, nao em navegacao. Piorou desde a auditoria: era 572, hoje 576; padronizacao_id nulo era 808, hoje 814.
- #30 (recibo de entrega sem policy de leitura): a infraestrutura existe no banco e nao ha UMA linha de codigo em src/ nem em supabase/functions/ que use o balde recibos-entrega. Antes de escrever a policy, vale o dono dizer se a funcionalidade ainda e desejada.
- #67 (acesso anon a mockup_approval_links): classifiquei como PENDENTE-CODIGO mas o fix comeca com uma pergunta de negocio, porque aplicar a migration 20261008230000 as cegas pode quebrar a aprovacao de mockup pelo cliente sem login.
- #11, #23, #36, #56, #63 e o item de ledger-fora-da-transacao sao de processo/CI: o usuario final nao sente diretamente. Mantive porque sao o motivo pelo qual os itens de banco desta lista escapam da deteccao — #23 e #56 em particular explicam como a tautologia de RLS viveu em producao sem registro.

NAO-VERIFICAVEL: nenhum. Todos os 65 tinham como ser conferidos no banco vivo ou em origin/main.

RESSALVA DE METODO: conferi contra origin/main em 82aaacf3b (o working tree pode estar em outra branch) e contra o banco doufsxqlfjyuvxuezpln em 2026-12-02. Nao conferi PRs abertas: se alguma das correcoes acima estiver em PR aberta ainda nao mergeada, ela aparece aqui como pendente — foi o caso provavel da tautologia de RLS, que a lista de tarefas desta sessao registra como "branch claude/fix-rls-select-leak", mas o efeito nao esta nem em main nem no banco. Nao fiz nenhuma escrita: sem commit, PR, DDL ou DML.

</details>

### `PENDENTE-CODIGO` · tamanho medio

O limite de alcada por valor nunca foi implementado: a coluna approval_required_above existe e nada no sistema a le nem permite preenche-la.

- **Risco se ficar como está:** A alcada por percentual funciona, mas a por valor nao existe: um desconto pequeno em percentual sobre um orcamento muito grande passa sem aprovacao de ninguem. O dono acha que configurou um teto em reais e nao configurou — nem ha onde configurar.

- **Evidência:** SQL ao vivo: nenhuma funcao de public tem approval_required_above no corpo (pg_proc prosrc ilike = 0 resultados); triggers de seller_discount_limits = so trg_sdl_updated_at. As 4 funcoes que de fato validam alcada (assert_quote_discount_integrity, fn_ensure_seller_discount_limit, fn_quotes_validate_discount, request_discount_approval_transactional) usam apenas max_discount_percent. No front, approval_required_above aparece somente em src/integrations/supabase/types.ts:37585,37595,37605 (tipo gerado); o painel src/components/admin/SellerDiscountLimitsPanel.tsx:50-77 le e grava so max_discount_percent.
- **Correção proposta:** Duas partes. (1) Migration com trigger BEFORE INSERT/UPDATE em quotes (ou extensao de fn_quotes_validate_discount) que, quando o total do orcamento passa de seller_discount_limits.approval_required_above do vendedor, exige aprovacao — reaproveitando request_discount_approval_transactional e discount_approval_requests. (2) Campo de valor em SellerDiscountLimitsPanel.tsx para o admin definir o limite. Rollback junto.

### `PENDENTE-CODIGO` · tamanho pequeno

Seis telas assinam atualizacao em tempo real de tabelas que nao estao na publicacao do Realtime: a tela nunca atualiza sozinha e ninguem percebe que esta quebrada.

- **Risco se ficar como está:** Colaboracao do Kit Maker: comentario de outro usuario nunca aparece sem recarregar a pagina. Biblioteca de kits: kit criado em outra aba/usuario nao aparece. Preferencia de notificacao mudada em uma aba nao propaga. Banner de credencial alterada nunca acende. Sao funcionalidades que o dono ve como 'tem no sistema' e que na pratica nao funcionam.

- **Evidência:** SQL: pg_publication_tables de supabase_realtime = 9 tabelas (device_login_notifications, discount_approval_requests, login_attempts, notifications, order_items, orders, quote_items, quotes, workspace_notifications). Assinaturas postgres_changes em origin/main fora dessa lista: src/hooks/kit-builder/useKitCollaboration.ts:124 (kit_comments), src/hooks/kit-builder/useCustomKitsRealtime.ts:30 (custom_kits), src/components/intelligence/RealtimeBadge.tsx:21 (product_views) e :22-26 (search_analytics), src/services/notificationPreferenceService.ts:72 (user_notification_preferences), src/components/admin/connections/CredentialsChangedBanner.tsx:43 (integration_credentials).
- **Correção proposta:** Migration com ALTER PUBLICATION supabase_realtime ADD TABLE public.custom_kits, public.kit_comments, public.product_views, public.search_analytics, public.user_notification_preferences, public.integration_credentials — ou, para as que forem assinatura morta, remover o canal do front. Decidir uma a uma: as 4 primeiras tem consumidor de tela ativo; product_views/search_analytics so alimentam um badge. Rollback com DROP TABLE na publicacao. Itens 33 e 42 da auditoria sao o mesmo problema; juntei.

### `PENDENTE-CODIGO` · tamanho pequeno

Excluir um usuario que tem itens no carrinho falha: o gatilho que atualiza o carrinho nao roda com privilegio elevado.

- **Risco se ficar como está:** Exclusao/anonimizacao de conta (inclusive o fluxo LGPD de 'Excluir meus dados', src/components/privacy/AnonymizeAccountDialog.tsx) quebra para qualquer usuario que tenha deixado item no carrinho. O admin ve erro sem explicacao e a conta fica.

- **Evidência:** SQL ao vivo: pg_proc.prosecdef de public.touch_seller_cart_on_item_change = false; o gatilho esta ativo em seller_cart_items.trg_touch_seller_cart_on_item_change. A unica policy de seller_carts e 'Users can manage own carts' (cmd=ALL), logo o UPDATE que o gatilho faz em seller_carts e barrado quando quem apaga nao e o dono do carrinho. A migration que corrige isso, 20261111222500, esta so no repositorio: SELECT em supabase_migrations.schema_migrations where version='20261111222500' = 0.
- **Correção proposta:** Aplicar supabase/migrations/20261111222500*.sql (que torna touch_seller_cart_on_item_change SECURITY DEFINER com search_path fixo) via workflow db-apply-migration.yml, registrar o recibo e conferir prosecdef=true. Ja esta escrita — e so promover.

### `PENDENTE-CODIGO` · tamanho grande

O balde de arquivos de mockup continua publico e os 3 baldes privados por vendedor (com o helper de coordenador) nunca foram criados.

- **Risco se ficar como está:** Hoje qualquer pessoa com a URL ve o mockup e a arte do cliente, sem login — inclusive arte de cliente concorrente. E o pedido explicito do dono ('cada vendedor so ve a sua pasta') nao esta de pe: nao existe nem o conceito de coordenador no storage.

- **Evidência:** SQL ao vivo em storage.buckets: mockup-assets tem public=true (avatars tambem, o que e esperado); os baldes existentes sao art-files, avatars, component-media, mockup-art-files, mockup-assets, personalization-images, product-videos, quarantine, recibos-entrega, scripts, supplier-logos — nenhum dos 3 novos privados por vendedor do plano. pg_proc: nao existe nenhuma funcao com 'coordinator' no nome, ou seja is_coordinator_or_above(uid) (base das policies planejadas) nao existe. O codigo ainda usa URL publica: src/components/mockup/approval/OffscreenLayoutCapture.tsx:135 supabase.storage.from('mockup-assets').getPublicUrl(storagePath). O plano esta em docs/PLANO_MOCKUP_50_ETAPAS_ADENDO_CODEX.md:104-122.
- **Correção proposta:** Ordem obrigatoria, porque inverter quebra orcamento antigo (o proprio plano avisa em :83): (1) migration com o helper is_coordinator_or_above(uid); (2) migration criando os 3 baldes privados com policies em storage.objects por pasta {uid}/ (dono: tudo na sua; coordenador+: SELECT em todas; anon: nada); (3) trocar getPublicUrl por createSignedUrl no front (mockup-storage.ts, OffscreenLayoutCapture.tsx:126-135); (4) backfill convertendo as URLs publicas gravadas em quote_items.mockup_urls/artwork_urls e generated_mockups.* para caminho de storage, em lotes, com contagem antes/depois; (5) so entao tornar mockup-assets privado. Itens 13, 29 e 59 da auditoria sao o mesmo trabalho; juntei.

### `PENDENTE-CODIGO` · tamanho medio

Coordenador nao ve os mockups e as geracoes de Magic Up da equipe: as policies sao estritamente por dono.

- **Risco se ficar como está:** O coordenador nao consegue revisar nem acompanhar o trabalho do time em mockup e Magic Up — a tela existe, os dados existem, o acesso nao. Na pratica a supervisao prometida nao funciona.

- **Evidência:** SQL ao vivo em pg_policies: as 6 tabelas magic_up_* (brand_kits, campaigns, comments, generations, public_shares, reactions) tem exclusivamente policies 'Users can ... own ...' para authenticated, sem nenhum caminho de admin/coordenador. generated_mockups tem gm_select_own_or_admin (admin passa, coordenador nao e um papel reconhecido ali). Nao existe a funcao is_coordinator_or_above (pg_proc com 'coordinator' = 0).
- **Correção proposta:** Depende do helper is_coordinator_or_above(uid) do item dos baldes. Depois: migration adicionando policy de SELECT para coordenador+ nas 6 tabelas magic_up_* e alinhando generated_mockups e quotes a mesma regra (dono le a sua, coordenador+ le todas). Rollback junto.

### `PENDENTE-CODIGO` · tamanho medio

O portao que deveria garantir RLS nas tabelas sensiveis le arquivos .sql do repositorio, nao o banco — justamente o caso em que o banco e o repositorio divergem.

- **Risco se ficar como está:** O portao passa verde enquanto o banco esta errado. Foi o que aconteceu com a tautologia: o arquivo 20261022100010 esta no repo, o gate o le e aceita, e a policy ruim esta viva em producao sem ninguem ser avisado.

- **Evidência:** scripts/check-sensitive-tables-rls.mjs em origin/main, cabecalho do proprio arquivo linha 12: 'As migrations sao reduzidas a ESTADO FINAL (ordem lexicografica = ordem de ...)'; linha 85 'Reduz o corpus de migrations ao estado final por tabela'; o snapshot que o gate avalia vem de loadMigrations() (linha 207). Nao ha nenhuma chamada a pg_policies, execute_sql ou ao snapshot do banco vivo no script.
- **Correção proposta:** Trocar a fonte do gate: ler pg_policies do banco canonico (mesmo caminho que scripts/check-ddl-out-of-band.mjs:184-190 ja usa) e manter a reconstrucao por arquivo apenas como checagem secundaria para PR de fork sem segredos. Aproveitar que o gate ja roda com credenciais no ci.yml.

### `PENDENTE-CODIGO` · tamanho medio

Duplicar kit na Biblioteca de Kits grava direto na tabela a partir do navegador, com os precos vindos do cliente — nao existe funcao oficial (RPC) nem recalculo no servidor.

- **Risco se ficar como está:** O preco do kit duplicado e o que o navegador mandar: um usuario pode gravar um kit com total_price arbitrario e levar esse valor para o orcamento. Alem disso, qualquer mudanca na regra de preco precisa ser reimplementada no cliente, e nada garante que a copia fique consistente.

- **Evidência:** src/pages/kit-builder/KitLibraryPage.tsx:213-224 — duplicateMutation monta o payload com buildCustomKitInsert e chama supabase.from('custom_kits').insert(payload as never). src/lib/kit-library/buildCustomKitInsert.ts:9-27 inclui no payload box_price, items_price, personalization_price e total_price, copiados do objeto do navegador. SQL ao vivo: triggers de custom_kits = set_updated_at_trigger, trg_custom_kits_sync_user_id (nenhum recalculo de preco); grants de custom_kits para authenticated = INSERT, UPDATE, DELETE, SELECT. pg_proc: nao existe nenhuma funcao de duplicar kit (so fn_kit_* de outros assuntos; fn_kit_quote_assert_server_price cobre orcamento de kit, nao a tabela custom_kits).
- **Correção proposta:** Criar RPC fn_custom_kit_duplicate(p_kit_id uuid) SECURITY DEFINER com search_path fixo, que le a linha de origem no servidor, confere a propriedade (user_id = auth.uid() ou coordenador+), recalcula items_price/box_price/personalization_price/total_price a partir dos dados de produto e insere a copia; trocar o insert de KitLibraryPage.tsx:213-224 por supabase.rpc. Em seguida revogar INSERT em custom_kits de authenticated (ou adicionar trigger BEFORE INSERT que recalcule o preco), padronizando os codigos de erro.

### `PENDENTE-CODIGO` · tamanho pequeno

O detector de mudanca de banco feita fora do processo nunca chega a checar policies e tarefas agendadas no caminho mais comum.

- **Risco se ficar como está:** Policy de RLS ou tarefa agendada criada/alterada direto no painel passa indetectada para sempre, porque o detector sai antes de olhar. E o caminho exato que produziu a tautologia de RLS e o cron 274 desligado sem registro.

- **Evidência:** scripts/check-ddl-out-of-band.mjs em origin/main: a checagem E076 de policies e cron esta implementada nas linhas 181-236 e e chamada na linha ~400 (const [policiesDrift, cronDrift] = await Promise.all([fetchPoliciesDrift(), fetchCronJobsDrift()])), mas a funcao retorna antes, na linha 340: 'if (candidates.length === 0) { ... return concludeCheck({ status: PASSED ...' — ou seja, quando nao ha divergencia de assinatura de schema (o caso normal), policy e cron nunca sao comparados com o baseline.
- **Correção proposta:** Mover o bloco E076 (fetchPoliciesDrift/fetchCronJobsDrift) para antes do early return da linha 340, e so concluir PASSED se candidates, policiesDrift.drift e cronDrift.drift estiverem todos vazios. Diff de poucas linhas, sem mudanca de assinatura.

### `PENDENTE-CODIGO` · tamanho medio

Nao existe papel de banco somente-leitura para o CI: tudo usa a credencial de escrita.

- **Risco se ficar como está:** Qualquer workflow de leitura, inclusive um disparado por PR, carrega credencial capaz de apagar producao. Um unico script com erro ou um segredo vazado chega ao banco inteiro.

- **Evidência:** SQL ao vivo: pg_roles com nome contendo 'readonly' ou 'ci_' = nenhum. Os gates que leem o banco vivo (check-ddl-out-of-band.mjs, o gate de SECURITY DEFINER ACL, o pos-check do preflight) usam os segredos PG* de escrita do repositorio — ver .github/workflows/db-apply-migration.yml:185, que autentica com a mesma PGPASSWORD usada para aplicar DDL.
- **Correção proposta:** Migration criando o papel ci_readonly com CONNECT e SELECT nos schemas de leitura (public, ops) e nada mais; o dono gera a senha e cadastra como segredo novo (documentando em docs/ci/SEGREDOS.md); depois migrar os workflows de leitura para esse segredo, deixando o PAT/PGPASSWORD de escrita so no db-apply-migration.yml.

### `PENDENTE-CODIGO` · tamanho pequeno

Falta o gatilho de auditoria em quote_items: nao ha registro de quem alterou item de orcamento.

- **Risco se ficar como está:** Quando o valor de um item de orcamento muda, nao da para saber quem mudou nem quando. Em disputa com cliente ou suspeita de desconto indevido, nao ha trilha — enquanto a tabela de papeis de usuario, que e menos movimentada, ja tem.

- **Evidência:** SQL ao vivo: user_roles JA tem trg_user_roles_audit (a metade de user_roles do item 52 esta resolvida), mas os 7 triggers de quote_items sao set_updated_at_trigger, trg_prevent_non_admin_quote_item_price_change, trg_quote_items_calc_subtotal, trg_quote_items_discount_integrity_deferred, trg_quote_items_parent_immutable, trg_quotes_recalc_from_items e trg_validate_selected_packaging — nenhum de auditoria.
- **Correção proposta:** Migration adicionando trigger AFTER INSERT OR UPDATE OR DELETE em quote_items que grave na mesma tabela de auditoria usada por trg_user_roles_audit (reaproveitar a funcao existente, passando o nome da tabela por TG_TABLE_NAME), com rollback.

### `PENDENTE-CODIGO` · tamanho pequeno

O registro da migration no ledger acontece fora da transacao que aplica o SQL, e nao ha compensacao se o registro falhar.

- **Risco se ficar como está:** Se a rede cair entre o SQL e o repair, a migration esta no banco e nao no ledger — e o repositorio ganha mais um dos 111 casos de divergencia que ninguem sabe explicar depois.

- **Evidência:** .github/workflows/db-apply-migration.yml em origin/main: o SQL e aplicado em psql -X -w -1 na linha 263 (passo 'Aplica a migration', linha 218) e o registro no ledger e um passo separado na linha 274 ('migration repair --status applied', comando na linha 278), sem nenhum passo com if: failure() que compense. Itens 21, 24 e 72 da auditoria descrevem o mesmo; juntei.
- **Correção proposta:** Duas opcoes de tamanho parecido: (a) gravar a linha do ledger dentro do mesmo psql -1 (INSERT em supabase_migrations.schema_migrations junto do -f do arquivo), aposentando o passo de repair; ou (b) manter o repair e adicionar um passo com if: failure() que abre issue no GitHub com a versao aplicada-mas-nao-registrada, para que a reconciliacao nao dependa de alguem lembrar.

### `PENDENTE-CODIGO` · tamanho pequeno

O balde de recibo de entrega aceita gravacao mas nao tem policy de leitura — nem o proprio autor consegue abrir o recibo depois.

- **Risco se ficar como está:** Se alguem gravar um recibo de entrega (hoje so por caminho fora da aplicacao), ele fica inacessivel — o arquivo entra e nunca sai. E a funcionalidade esta meio feita: infraestrutura no banco, nada na tela.

- **Evidência:** SQL ao vivo em pg_policies, schema storage, tabela objects: o balde recibos-entrega tem apenas recibos_authenticated_write e recibos_authenticated_update; nao existe nenhuma policy de SELECT. SQL em storage.buckets: recibos-entrega tem public=false. Grep em origin/main (src/ e supabase/functions/): 'recibos-entrega' e 'recibo' = zero ocorrencias no codigo.
- **Correção proposta:** Migration criando a policy recibos_authenticated_read em storage.objects (FOR SELECT TO authenticated USING (bucket_id = 'recibos-entrega' AND <regra de propriedade/coordenador>)), com rollback. Mas antes vale a pena o dono confirmar se a funcionalidade de recibo de entrega ainda e desejada: nao ha uma linha de codigo no front que grave ou leia esse balde, so o balde e duas policies de escrita.

### `PENDENTE-CODIGO` · tamanho pequeno

Visitante anonimo ainda consegue ler a tabela de links de aprovacao de mockup; a migration que fecha isso esta pronta e nunca foi aplicada.

- **Risco se ficar como está:** Se o acesso anonimo nao for necessario, qualquer visitante pode enumerar os links de aprovacao e ver mockups de clientes. Se for necessario, a migration ja escrita vai quebrar a aprovacao do cliente quando for aplicada — por isso a pergunta vem antes.

- **Evidência:** SQL ao vivo em pg_policies, tabela mockup_approval_links: a policy mal_public_select_active segue existindo com roles={anon} e cmd=SELECT. SQL: version 20261008230000 nao esta em supabase_migrations.schema_migrations (=0), embora o arquivo esteja no repositorio.
- **Correção proposta:** Antes de aplicar, decidir com o dono (uma frase): o cliente que recebe o link de aprovacao por e-mail precisa abrir a pagina SEM login? Se precisa, a policy anon tem de ficar e a migration 20261008230000 deve ser revista para filtrar por token em vez de remover o acesso; se nao precisa, aplicar 20261008230000 via db-apply-migration.yml e conferir que mal_public_select_active desapareceu.

### `PENDENTE-CODIGO` · tamanho medio

Nao existe registro de consentimento (LGPD): nem a tabela consent_logs nem o fluxo de aceite dos termos.

- **Risco se ficar como está:** Se um cliente contestar o uso dos dados, a empresa nao tem como provar que ele aceitou os termos, nem qual versao. Obrigacao de LGPD sem nenhuma evidencia guardada.

- **Evidência:** SQL: to_regclass('public.consent_logs') = NULL; information_schema.tables em public com nome contendo consent/term_accept/lgpd = nenhuma. No front, origin/main so tem a pagina de leitura src/pages/auth/TermsPage.tsx:44 ('1. Aceitacao dos Termos') e o fluxo de exclusao src/components/privacy/AnonymizeAccountDialog.tsx — nenhum ponto grava quem aceitou os termos, quando, nem qual versao.
- **Correção proposta:** Migration criando public.consent_logs (id, user_id, consent_type, document_version, accepted_at, ip_hash, user_agent) com RLS: o dono le as suas linhas, admin le todas, ninguem faz UPDATE/DELETE; funcao fn_record_consent(p_type text, p_version text) SECURITY DEFINER para gravar. No front: caixa de aceite obrigatoria no cadastro/primeiro login chamando a RPC, e versao do documento versionada em TermsPage.

### `PENDENTE-CODIGO` · tamanho pequeno

Nao existe o portao que exige tabela de backup em migration destrutiva.

- **Risco se ficar como está:** Uma migration que apaga dado de producao entra sem copia de seguranca e sem ninguem notar na revisao. Nao ha volta depois.

- **Evidência:** grep -i 'destructive' e '_backup_' em scripts/preflight-migration-apply.mjs de origin/main = zero ocorrencias. O preflight e o script que o db-apply-migration.yml usa como pre e pos-check (linhas 123 e 299 do workflow), ou seja e o lugar certo e nao tem a regra.
- **Correção proposta:** Em scripts/preflight-migration-apply.mjs: detectar no SQL da migration os comandos destrutivos (DROP TABLE/COLUMN, TRUNCATE, DELETE sem WHERE, ALTER ... TYPE com perda) e, quando houver, exigir no mesmo arquivo a criacao de _backup_<tabela>_<data> (ou um marcador explicito '-- destructive: no-backup-needed' com justificativa). Falhar o gate se faltar. Teste unitario com uma migration de exemplo de cada lado.

### `PENDENTE-CODIGO` · tamanho medio

O papel anonimo (visitante nao logado) tem permissao de INSERT/UPDATE/DELETE em 56 tabelas, inclusive orders, order_items, notifications, permissions, organization_members e mockup_credits.

- **Risco se ficar como está:** Uma unica policy de RLS mal escrita (ou um WITH CHECK ausente) vira gravacao direta de pedido, notificacao ou permissao por visitante anonimo. E o mesmo padrao que acabou de ser encontrado tautologico nas tabelas de atributos — a defesa em profundidade nao existe.

- **Evidência:** SQL: information_schema.role_table_grants, schema public, grantee='anon', privilege_type in (INSERT,UPDATE,DELETE) -> 56 tabelas, entre elas orders, order_items, notifications, permissions, organization_members, mockup_credits, user_favorites, user_preferences, user_known_devices, edge_rate_limits, kill_switch_hits, pipeline_control. get_advisors(security) ao vivo: lint pg_graphql_anon_table_exposed count=45. Nenhuma tabela com SELECT para anon esta sem RLS (checado), ou seja RLS e hoje a unica barreira.
- **Correção proposta:** Migration de REVOKE INSERT,UPDATE,DELETE ON <tabela> FROM anon para todas as tabelas fora da allowlist publica (as tabelas que o catalogo publico realmente precisa escrever, hoje praticamente nenhuma). Gerar a lista a partir da propria query acima, revisar caso a caso as 3-4 de telemetria publica (analytics_events, frontend_telemetry, product_views, search_analytics), e revogar o resto. Rollback com os GRANT equivalentes.

### `PENDENTE-CODIGO` · tamanho medio

Cinco tabelas de atributos/materiais tem policy de leitura tautologica: qualquer usuario logado le os dados de TODAS as organizacoes, nao so da sua.

- **Risco se ficar como está:** Vazamento de dados entre clientes/organizacoes: definicoes de atributo, grupos de atributo, variacoes de material e o vinculo fornecedor-material de qualquer organizacao ficam legiveis por qualquer conta logada. Confidencialidade comercial (quais materiais cada fornecedor oferece).

- **Evidência:** SQL ao vivo em pg_policies: attribute_definitions_select_policy / attribute_groups_select_policy / mv_select (material_variations) / supplier_attribute_definitions_select_policy tem qual = 'organization_id IN (SELECT <a_propria_tabela>.organization_id FROM profiles WHERE profiles.id = auth.uid())' — a subquery seleciona a coluna da tabela EXTERNA, logo X IN (X) = sempre true. sm_select (supplier_materials) repete o padrao via suppliers. Origem documentada no proprio repo: tests/security/rls-ach013-tautologia.test.ts:1-40 aponta supabase/migrations/20261022100010_perf_rls_auth_uid_wrapper.sql; SQL: version 20261022100010 NAO esta em supabase_migrations.schema_migrations (=0), ou seja o efeito esta em producao sem registro. material_types tem ainda material_types_public_read com qual=true para anon+authenticated.
- **Correção proposta:** Migration recriando as 6 policies de SELECT trocando a subquery correlacionada por 'organization_id IN (SELECT p.organization_id FROM profiles p WHERE p.id = (SELECT auth.uid()))' (alias obrigatorio para impedir a resolucao na tabela externa). Tabelas: attribute_definitions, attribute_groups, material_types, material_variations, supplier_attribute_definitions, supplier_materials. Rollback junto. Aplicar via db-apply-migration.yml. O teste tests/security/rls-ach013-tautologia.test.ts ja serve de prova (camada estatica + runtime).

### `PENDENTE-CODIGO` · tamanho medio

Nada no banco impede orcar abaixo do minimo do fornecedor (MOQ): quote_items nao tem gatilho nem restricao de quantidade minima.

- **Risco se ficar como está:** Vendedor fecha orcamento com quantidade que o fornecedor nao atende; o problema so aparece na compra, com o cliente ja com a proposta na mao. Hoje a validacao, quando existe, e so na tela e pode ser contornada.

- **Evidência:** SQL ao vivo: triggers de quote_items = set_updated_at_trigger, trg_prevent_non_admin_quote_item_price_change, trg_quote_items_calc_subtotal, trg_quote_items_discount_integrity_deferred, trg_quote_items_parent_immutable, trg_quotes_recalc_from_items, trg_validate_selected_packaging — nenhum de MOQ. CHECKs de quote_items: so chk_quote_items_qty_pos (quantity > 0), subtotal >= 0, unit_price >= 0 e valid_product_reference. A unica funcao que olha min_quantity em contexto de orcamento e create_kit_quote_transactional (caminho de kit). O caminho normal grava direto: src/services/quoteService.ts:398 supabase.from('quote_items').insert(itemsPayload).
- **Correção proposta:** Migration criando fn_quote_items_assert_moq() como trigger BEFORE INSERT OR UPDATE OF quantity, product_id ON quote_items: busca a quantidade minima efetiva do produto/variante (products.min_quantity e a propagacao por categoria de fn_propagate_category_min_quantity) e levanta RAISE EXCEPTION com mensagem clara quando quantity < minimo. Rollback com DROP TRIGGER/FUNCTION. Avaliar o impacto no CRM (itens legados abaixo do minimo) com um SELECT de contagem antes de aplicar, e decidir se o gatilho vale so para linhas novas.

### `PENDENTE-CODIGO` · tamanho medio

115 funcoes internas de gatilho estao executaveis por usuario logado e 10 por visitante anonimo — inclusive check_login_rate_limit, a funcao que limita tentativas de login.

- **Risco se ficar como está:** check_login_rate_limit chamavel diretamente pelo visitante permite poluir ou zerar o contador de tentativas de login — ou seja, derrubar a protecao contra ataque de forca bruta na tela de login. As outras 114 permitem disparar logica de gatilho (recalculo de preco, sincronizacao de papel, auditoria) fora do fluxo previsto.

- **Evidência:** SQL ao vivo: funcoes em public que retornam trigger com EXECUTE para authenticated = 115; com EXECUTE para anon = 10. has_function_privilege: check_login_rate_limit -> anon=true, authenticated=true. get_advisors(security) confirma: authenticated_security_definer_function_executable count=115, anon_security_definer_function_executable count=9. Extra na mesma familia: fn_super_filtro tem EXECUTE para PUBLIC=true e anon=true — a migration 20260916200000_e17_revoke_public_fn_super_filtro.sql esta so no repo, fora do ledger.
- **Correção proposta:** Migration com REVOKE EXECUTE ON FUNCTION <fn>() FROM anon, authenticated para toda funcao de public cujo prorettype = 'trigger' (gerar a lista com a query de pg_proc acima; funcao de trigger e chamada pelo motor, nunca pelo cliente). Separar check_login_rate_limit e fn_super_filtro em um segundo bloco, porque sao chamadas por RPC — confirmar o chamador antes de revogar (grep em src/ e supabase/functions/). Rollback com os GRANT.

### `PENDENTE-CODIGO` · tamanho medio

14 views rodam com privilegio elevado (SECURITY DEFINER) sem security_invoker, incluindo v_compras_precos_variante, que expoe custo de compra (unit_cost).

- **Risco se ficar como está:** v_compras_precos_variante carrega unit_cost (custo de compra). Rodando como dono, a view ignora a RLS da tabela de origem: quem consegue consultar a view ve a margem da empresa. mv_product_intelligence e v_system_health_dashboard expoem inteligencia comercial e saude do sistema pelo mesmo caminho.

- **Evidência:** get_advisors(security) ao vivo: unico lint de nivel ERROR e security_definer_view com count=14. SQL: 16 views em public sem reloption security_invoker=true — categories_tree_visual, mv_product_cards, mv_product_compositions, mv_product_intelligence, mv_stock_velocity, v_compras_catalogo, v_compras_precos_faixa, v_compras_precos_variante, v_kit_component_media_public, v_product_compositions_public, v_products_public, v_suppliers_public, v_system_health_dashboard, v_tabela_preco_gravacao_oficial_public, v_variant_sale_prices_public, vw_system_health_quick.
- **Correção proposta:** Migration com ALTER VIEW <nome> SET (security_invoker = true) para as views comuns; as 4 materialized views (mv_*) nao aceitam security_invoker — para essas, revogar SELECT de anon/authenticated e expor por view normal com security_invoker, ou registrar allowlist formal justificada em docs/security/. Validar depois que get_advisors(security) nao tem mais lint de nivel ERROR (itens 12, 41 e 51 da auditoria sao o mesmo problema; juntei os tres).

### `PENDENTE-DONO` · tamanho medio

Os testes de RLS com duas contas (A nao ve B, coordenador ve tudo, anonimo nao ve nada) existem so como esqueleto desligado.

- **Risco se ficar como está:** Nenhuma garantia automatica de isolamento entre clientes. A tautologia de RLS que esta viva hoje seria pega na primeira execucao desses testes — eles existem, estao desligados, e e por isso que o problema sobreviveu.

- **Evidência:** tests/rls/personas.test.ts:1-18 em origin/main: 'Estes testes validam que as policies de RLS bloqueiam corretamente acesso cross-user. Marcados como skip por padrao; habilite ao configurar TEST_SELLER_PASSWORD e TEST_ADMIN_PASSWORD no ambiente' e 'const enabled = !!(SELLER_PASS && ADMIN_PASS); const d = enabled ? describe : describe.skip;'. Nenhum dos dois segredos existe no repositorio. Outros arquivos da pasta tests/rls/ tambem tem casos skip/todo (owner-only-tables-rls.test.ts: 2, no-empty-rls-policies.test.ts: 1, e tests/p0/rls-data-integrity.test.ts: 2).
- **Correção proposta:** Acao do dono primeiro: criar duas contas de teste (um vendedor A e um admin/coordenador) no banco canonico ou em projeto de teste e cadastrar TEST_SELLER_PASSWORD e TEST_ADMIN_PASSWORD como segredos do repositorio. Depois um agente completa a matriz em tests/rls/personas.test.ts (cenario A x B por tabela sensivel: quotes, custom_kits, generated_mockups, magic_up_*, as 6 de atributos/materiais) e liga a suite no CI. Itens 5, 31, 32, 70, 74 e 75 da auditoria pedem a mesma coisa em modulos diferentes; juntei.

### `PENDENTE-DONO` · tamanho grande

111 migrations existem so no repositorio, sem registro no ledger de producao — inclusive migrations de seguranca cujo efeito nao esta no banco.

- **Risco se ficar como está:** O portao diario que reconstroi o banco a partir das migrations nunca vai fechar verde, logo ninguem detecta mudanca feita fora do processo — foi exatamente assim que a tautologia de RLS entrou em producao sem registro. E o dono precisa decidir o custo: regularizar os 111 arquivos ou declarar o historico anterior como legado.

- **Evidência:** Comparacao feita agora: 3168 versoes unicas em supabase/migrations de origin/main (82aaacf3b) contra 3063 versoes em supabase_migrations.schema_migrations -> 111 so no repo, 6 so no banco (001-005 e 2026062311292414001). Exemplos de seguranca entre as 111: 20261022100010 (o wrapper que introduziu a tautologia de RLS e esta ativo em producao sem registro), 20260916200000_e17_revoke_public_fn_super_filtro (fn_super_filtro segue com EXECUTE para PUBLIC e anon), 20261111222500 (gatilho do carrinho), 20260928212000/213000, 20261008230000, 20260917060000/070000/090000, 20261013180500. Extra: cron.job 274 pipeline-classify-categories existe com active=false e 20260917070000 esta fora do ledger.
- **Correção proposta:** Triagem em lote, uma decisao por grupo, nao item a item: (a) as de seguranca acima vao primeiro para db-apply-migration.yml; (b) as cujo efeito ja esta no banco entram com 'migration repair --status applied' (modo repair-only do mesmo workflow); (c) as obsoletas sao marcadas como legado no supabase/MIGRATIONS_SYNC_LOG.md e saem da conta. A lista individual ja existe em supabase/MIGRATIONS_RECONCILIACAO_20261125.md, com a ressalva de que 57 versoes ficaram em 'sem alvo extraivel — conferir a mao'. Juntei aqui os itens 21, 24, 25, 28, 40, 43, 44, 46, 47, 49, 54, 57, 61 e 65 da auditoria, que descrevem esse mesmo numero por caminhos diferentes.

### `PENDENTE-DONO` · tamanho pequeno

As duas migrations do 'Bloco 0' nunca foram aplicadas: 814 produtos sem padronizacao e 576 sem categoria principal preenchida.

- **Risco se ficar como está:** Relatorio e inteligencia comercial que agrupam por categoria principal deixam 576 produtos de fora ou em 'sem categoria'; a padronizacao de 814 produtos nao tem vinculo gravado. O numero cresce sozinho a cada produto novo enquanto a migration nao roda.

- **Evidência:** SQL ao vivo: versions 20260928212000 e 20260928213000 ausentes de supabase_migrations.schema_migrations (ambas =0), embora os arquivos estejam no repositorio e a funcao fn_promote_padronizacao exista no banco. Contagens de hoje: products com padronizacao_id NULL = 814 (a auditoria de 28/11 registrava 808) e products com main_category_id NULL tendo category_id preenchido = 576 (a auditoria registrava 572). Os numeros PIORARAM desde a auditoria.
- **Correção proposta:** Disparar db-apply-migration.yml para 20260928212000 e depois 20260928213000, com o approved-by do dono, e rodar o pos-check esperando padronizacao_id NULL perto de 6 e main_category_id NULL = 0. Itens 48, 53 e 69 da auditoria sao a mesma coisa; juntei. Observacao honesta sobre o impacto: a tela nao quebra hoje porque o front sempre cai para category_id quando main_category_id e nulo (src/components/admin/products/useProductsManager.ts:208, src/hooks/intelligence/useCommercialIntelligence.helpers.ts:626, src/hooks/intelligence/useZeroResultSubstitutes.ts:158) — o prejuizo e nos relatorios e agrupamentos que contam por categoria principal, nao na navegacao.

### `PENDENTE-DONO` · tamanho pequeno

A rodada formal de aprovacao dos Pacotes #1/#2 nunca foi registrada, embora a maior parte do conteudo tecnico ja tenha entrado em producao.

- **Risco se ficar como está:** Risco baixo para o usuario final — o efeito tecnico ja esta no banco. O custo e de governanca: sem a decisao escrita, cada auditoria nova conta esses itens outra vez como pendentes e o dono gasta atencao revisitando algo resolvido.

- **Evidência:** docs/arquivo/2026-09/PACOTE_APROVACAO_1_2026-09-16.md:3 em origin/main continua dizendo '[REQUER-PO]. Nenhuma acao abaixo foi executada. Aprovacao pode ser dada por item, por grupo, ou para o pacote inteiro'. Mas o conteudo em si avancou: SQL ao vivo mostra zapp_catalog_stats com anon=false e authenticated=false (o REVOKE pegou), mcp_kv_get/mcp_kv_set/mcp_kv_check_secret todos com anon=false auth=false, e a funcao current_org_id (alvo do fix_004) nem existe mais. O que sobra do pacote sao as migrations do Bloco 0 (20260928212000/213000, item proprio nesta lista) e o registro escrito da decisao.
- **Correção proposta:** Acao do dono em uma linha: responder 'aprovado' (ou aprovar por item) nos dois documentos de pacote e deixar a resposta registrada no proprio arquivo, para que a auditoria pare de reabrir esses itens. Nao e trabalho de codigo: o codigo correspondente, fora do Bloco 0, ja esta em producao. Itens 22, 55 e 64 da auditoria sao esse mesmo pedido; juntei.

### `PENDENTE-DONO` · tamanho grande

Nao ha ambiente de teste (staging) de verdade: toda mudanca de banco e validada no proprio banco de producao.

- **Risco se ficar como está:** Toda migration, toda mudanca de policy e todo teste de RLS que precise de duas contas acontece no banco que atende o cliente. Nao existe lugar para errar — e por isso varios itens desta lista ficam travados esperando 'ambiente autorizado'.

- **Evidência:** .github/workflows/security-definer-acl-multi-env.yml em origin/main, comentario de cabecalho linhas 8-15: '2026-11-13: removidos o environment: e a matriz staging/production. ... O environment staging nao tem secrets proprios: a perna staging lia os secrets do repositorio, ou seja, o mesmo banco canonico. Nao ha staging real.'
- **Correção proposta:** Decisao e acao do dono, porque custa dinheiro e precisa do painel: criar um projeto Supabase separado de staging (ou usar branch de banco do Supabase), cadastrar os segredos PG* desse projeto no repositorio e so entao um agente aponta os workflows de ensaio (migration-dry-run, security-definer-acl-multi-env, os testes de RLS com duas contas) para ele. Pergunta curta para o dono: vale pagar um segundo projeto Supabase para ensaiar mudanca de banco antes de producao?

## kit-maker

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

CONTAGEM. O arquivo kit-maker.md tem 54 linhas P1 (nao 55 como diz o cabecalho do proprio documento: 'Severidade P0: 7, P1: 55'); kit-maker-parte-2.md nao tem nenhuma linha P1 (so P2/P3). Conferi todas as 54. As 54 linhas sao, na verdade, ~31 problemas distintos: a auditoria repete o mesmo item em varias origens. Juntei os duplicados e indiquei acima quais numeros de linha cada entrada cobre: mockup/arte = linhas 10,40,46,59; maxWeight/dado de embalagem = 8,45,58; variantes = 15,50; faixas por tiragem = 23,29,42; trocar produto = 17,53; trocar embalagem = 18,21,43; dimensao cortada = 20,54; verso espelhado = 22,32,47; cliente placeholder = 24,39; IA = 27,38,55; caixa inadequada/canal comercial = 19,30; jornada real + staging = 9,11,52.

JA RESOLVIDOS desde 2026-11-28 (4, nao reportados acima):
- Linha 28 'Arredondamento monetario — centavos em todas as linhas': resolvido. src/lib/kit-builder/money.ts (novo) com toCents/fromCents/roundMoney espelhando round(numeric,2) do Postgres; src/lib/kit-builder/price-calculator.ts:14-16,78,87,150-153 arredonda cada parcela; src/pages/kit-builder/useKitBuilderQuote.ts:257 e :291 usam roundMoney (eram 'boxRef.price * boxQty' cru). Testes novos: src/lib/kit-builder/__tests__/money-cents.test.ts e src/pages/kit-builder/__tests__/useKitBuilderQuote.centavos.test.tsx.
- Linha 37 'Fonte autoritativa de preco': resolvido. src/hooks/kit-builder/useKitBuilderTransformers.ts:24-29 — o fallback 'sale_price ?? base_price' foi removido, agora e sale_price unico e sem preco o produto nao entra no kit (:83-86, :124-127). O servidor impoe o mesmo contrato: fn_kit_quote_assert_server_price le products.sale_price e recusa com 23514 quando o unit_price, o subtotal da linha ou o total divergem (pg_get_functiondef em producao, 2026-12-02).
- Linha 61 'KitCollaborationPanel nunca montado': resolvido no codigo. src/components/kit-builder/KitCollaborationDialog.tsx (novo) monta KitCollaborationPanel e KitVariantsManager, e e aberto por src/components/kit-builder/KitBuilderHeader.tsx. As tabelas kit_collaborators e kit_comments seguem com 0 linhas, mas isso agora e falta de uso, nao de tela.
- Linha 49 'Resumo comercial final: falta rotulo de parcelas': resolvido na parte que o usuario ve. src/components/kit-builder/kit-summary/KitPricingCard.tsx:164 avisa 'Frete e tributos nao estao incluidos neste total. Eles sao calculados a parte no orcamento final.' Falta so o teste de paridade financeira tela x PDF (ver abaixo).

CORTADOS DO TOP 25 por limite do campo (6 itens, todos conferidos, risco menor que os 25 acima):
- Linha 56 'persistir a versao da regra de encaixe/peso': a revalidacao no servidor existe (migration 20261121203000 + 20261201060002; create_kit_quote_transactional revalida encaixe, peso e minimo — pg_get_functiondef) e ha teste de contrato (tests/contracts/kit-quote-server-fit-weight-min-qty-migration.test.ts). Falta a versao da regra: nenhuma funcao 'kit' em public menciona rule_version/ruleset (pg_proc regex = false em todas as 40). PENDENTE-CODIGO, pequeno.
- Linha 25 '164 Duplicar composicao com independencia': src/pages/kit-builder/KitLibraryPage.tsx:214-232 duplica com insert direto, sem protecao contra clique duplo, sem revalidar preco/estoque da copia e sem abrir a copia. PENDENTE-CODIGO, pequeno.
- Linha 14 '046 Recuperar alteracoes apos interrupcoes': o backup em localStorage no beforeunload existe (src/hooks/kit-builder/useKitAutoSave.ts:373-416, leitura e limpeza em :440-442, re-persistencia em :466). Falta retomada apos reconexao offline, limpeza no logout e escolha entre versao local e remota. PENDENTE-CODIGO, medio.
- Linha 16 '073 Editar quantidades por linha': src/components/kit-builder/SelectedItemsBadges.tsx:144-146 — com quantity <= 1 o botao de diminuir chama onRemoveItem sem confirmacao, levando embora a personalizacao da linha; sem anuncio acessivel da mudanca. PENDENTE-CODIGO, pequeno.
- Linha 35 'Estoque, variantes e cache do catalogo': item de teste (catalogo real paginado com estoque mudando na revisao). A paginacao completa existe (src/hooks/kit-builder/useKitBuilderQueries.ts:60-80, fetchAllActiveProducts com countMode exact); falta o teste. PENDENTE-CODIGO, medio.
- Linha 49 (resto) 'teste de paridade financeira tela x PDF do orcamento': nao existe (git grep paridade/parity em tests/ e src/**/__tests__ so retorna tests/components/kit-builder/ItemSelector.parity.test.tsx, que e outra coisa). PENDENTE-CODIGO, pequeno.

ESCOPO E METODO. Li o codigo de origin/main (82aaacf3b), nao o working tree (que esta na branch claude/feat-alerta-cron-falho-261202-0600 e nao contem origin/main). O commit auditado 110dc341f nao esta mais alcancavel neste clone (git merge-base com origin/main vem vazio), entao comparei contra o conteudo atual de origin/main, nao contra o diff. O banco foi consultado somente por SELECT via MCP em doufsxqlfjyuvxuezpln em 2026-12-02. Nao fiz nenhuma escrita (sem commit, PR, DDL, deploy).

NAO INCLUI, conforme a regra: os 7 itens P0 do mesmo arquivo (linhas 1-7, fora deste pedido) — vale registrar que o P0 7 'RPC nao revalida preco nem quantidade minima no servidor' ESTA resolvido (fn_kit_quote_assert_server_price + migration 20261201060002, ambos em producao), o que muda o peso de varios itens P1 acima. Nenhuma linha P1 deste dominio esta marcada 'Superado'.

</details>

### `PENDENTE-CODIGO` · tamanho medio

Trocar a embalagem nao zera nem revalida a personalizacao da caixa anterior

- **Risco se ficar como está:** A arte e o preco de gravacao da caixa antiga ficam colados na caixa nova: o orcamento cobra gravacao de uma area que nao existe na embalagem escolhida.

- **Evidência:** src/hooks/kit-builder/useKitBuilder.ts:207-209 selectBox so faz setSelectedBox(box); apenas clearBox (:211-215) zera personalization.box. src/pages/kit-builder/KitBuilderPage.tsx:354 passa onSelect={actions.selectBox} direto, sem dialogo de troca.
- **Correção proposta:** Em useKitBuilder.ts, fazer selectBox limpar/revalidar personalization.box quando a caixa nova nao aceitar a tecnica/area configurada (usar useProductCustomizationOptions da caixa nova) e, em KitBuilderPage.tsx:354, abrir confirmacao listando o que sera perdido.

### `PENDENTE-CODIGO` · tamanho medio

O ranking de caixas recomendadas ignora peso e estoque da embalagem, e a regra nao e versionada

- **Risco se ficar como está:** A caixa sugerida em primeiro lugar pode estar sem estoque ou nao suportar o peso: o vendedor segue a sugestao e descobre depois.

- **Evidência:** src/lib/kit-builder/box-recommendations.ts:100-112 ordena so por status, distancia de 70% de ocupacao, preco e nome; grep -i 'weight|stock|version' no arquivo = 0.
- **Correção proposta:** Incluir maxWeight/peso dos itens e estoque da caixa (useKitStockValidation.ts ja consulta estoque) nos criterios de rankBoxesForItems, documentar o desempate e gravar a versao da regra na recomendacao; teste de empate. Depende do item do maxWeight para o peso valer algo.

### `PENDENTE-CODIGO` · tamanho pequeno

O placeholder 'Cliente a definir' e gravado no orcamento como se fosse o nome do cliente

- **Risco se ficar como está:** A lista de orcamentos enche de linhas chamadas 'Cliente a definir', indistinguiveis entre si, e o PDF sai com esse texto no lugar do cliente.

- **Evidência:** src/pages/kit-builder/useKitBuilderQuote.ts:221 - client_name: client.client_name?.trim() || 'Cliente a definir'. Ha um aviso pos-criacao (:473-477) mas o valor fica gravado em quotes.client_name.
- **Correção proposta:** Gravar NULL em client_name quando nao houver cliente e tratar o vazio na listagem/PDF de orcamentos, ou exigir cliente antes de criar. Tocar useKitBuilderQuote.ts:221 e os consumidores de quotes.client_name.

### `PENDENTE-CODIGO` · tamanho pequeno

A face de aplicacao ('Frente'/'Verso') vem do botao de visualizacao, nao do cadastro da area de gravacao

- **Risco se ficar como está:** Duas areas na mesma face aparecem como 'Frente' e 'Verso' ao vendedor: ele configura a gravacao na face errada.

- **Evidência:** src/components/kit-builder/PersonalizationConfig.tsx:882, :908 e :947 derivam o rotulo de side === 'front' ? 'Frente' : 'Verso'. As areas reais ja chegam (areaOptions vindo de options.locations, ~:467-475), mas nao carregam a face.
- **Correção proposta:** Levar a face real da area (print_area_techniques/locations) para o rotulo e para o toggle em PersonalizationConfig.tsx, e invalidar a configuracao quando a area deixar de existir.

### `PENDENTE-CODIGO` · tamanho grande

Variantes comercializaveis (cor/tamanho/SKU) nunca sao carregadas nem exigidas ao adicionar item ao kit

- **Risco se ficar como está:** Kit fechado e orcado sem cor/tamanho definido em produtos que tem variante: a fabrica escolhe por conta propria ou o pedido volta para o vendedor. quote_items com product_variant_id preenchido = 2 em toda a producao.

- **Evidência:** src/hooks/kit-builder/useKitBuilderQueries.ts:42 (KIT_ITEM_SELECT) nao pede allowed_variant_ids; pior, a coluna nao existe: SELECT count(*) FROM information_schema.columns WHERE table_name='products' AND column_name='allowed_variant_ids' = 0, logo src/hooks/kit-builder/useKitBuilderTransformers.ts:162-164 le campo inexistente e allowedVariantIds e sempre undefined. Ha 21.063 linhas em product_variants cobrindo 8.092 produtos. updateItemColor segue orfao (git grep: so a definicao em src/hooks/kit-builder/useKitBuilder.ts).
- **Correção proposta:** Decidir a fonte das variantes elegiveis (product_variants por product_id, ou nova coluna/visao), incluir no KIT_ITEM_SELECT, popular allowedVariantIds no transformer, exigir escolha no ItemSelector/SelectedItemsBadges antes de permitir avancar e ligar updateItemColor a essa escolha. A RPC ja valida que product_variant_id pertence ao produto.

### `PENDENTE-CODIGO` · tamanho medio

Abrir um kit salvo depende da lista ja carregada, da um unico erro para 'nao existe' e 'sem acesso', e nao revalida preco/estoque

- **Parcial (revalidacao de preco/estoque feita):** `useKitOpenRevalidation` avisa, sem bloquear a edicao, quando preco ou estoque mudou ao abrir o kit. Resta a busca direta por id e as mensagens separadas para 404/403.

- **Risco se ficar como está:** Kit reaberto semanas depois mostra precos antigos como se fossem atuais; e quando o kit nao abre, o vendedor nao sabe se foi apagado ou se perdeu acesso.

- **Evidência:** src/hooks/kit-builder/useKitBuilderPageState.ts:222 const row = savedKits.find((kit) => kit.id === kitIdParam) e :224-230 um unico texto 'Nao foi possivel abrir este kit salvo.'. src/hooks/kit-builder/useKitCatalogPriceRefresh.ts (cabecalho) so substitui preco nas linhas SEM preco conhecido.
- **Correção proposta:** Buscar o kit por id com escopo de usuario em useKitBuilderPageState.ts (em vez de find na lista), distinguir 404 de 403 na mensagem e revalidar preco e estoque de todas as linhas ao abrir (validateKitPricesForQuote e validateKitStockForQuote ja existem).

### `PENDENTE-CODIGO` · tamanho medio

A arte enviada pelo cliente no Kit Maker pode ser lida por qualquer usuario autenticado do sistema

- **Risco se ficar como está:** Logo e arte de um cliente ficam visiveis para qualquer vendedor logado de qualquer carteira. Exposicao de material de marca de terceiros.

- **Evidência:** A arte do kit sobe para o bucket personalization-images (src/components/kit-builder/PersonalizationConfig.tsx:933 folder="kit-maker/artwork" via ImageUploadButton -> edge secure-upload). Policies de storage.objects em producao: 'Authenticated users can view personalization images' USING (bucket_id = 'personalization-images') e 'Authenticated direct read personalization-images' USING (bucket_id = ... AND name IS NOT NULL) - nenhuma restricao por owner ou organizacao. O bucket e privado (storage.buckets.public=false), entao a unica barreira e essa policy.
- **Correção proposta:** Trocar as duas policies de leitura por owner = auth.uid() OR is_supervisor_or_above(auth.uid()) (padrao que mockup-art-files ja usa), gravar o caminho sob a pasta do usuario e servir por createSignedUrl com renovacao, como ArtFileUpload.tsx:138 faz. Migration em supabase/migrations/ + ajuste no secure-upload.

### `PENDENTE-CODIGO` · tamanho grande

O mockup mostra a arte sempre no centro e num quadro fixo, nao na area de impressao real cadastrada no produto

- **Risco se ficar como está:** O cliente aprova um mockup que nao corresponde ao que a fabrica vai gravar: arte fora da area, em escala e posicao erradas. E retrabalho/refugo pago depois da aprovacao.

- **Evidência:** src/components/kit-builder/kitMockupDimensions.ts:75-76 envia positionX: 50 / positionY: 50 fixos para a edge generate-mockup; src/components/kit-builder/PersonalizationConfig.tsx:893 desenha a arte em caixa fixa (absolute inset-x-[22%] top-[35%] aspect-square). Nenhum dos dois le coordenada de area de impressao.
- **Correção proposta:** Levar positionX/positionY e largura/altura maxima da area escolhida (useProductCustomizationOptions ja traz as locations; areas de gravacao tem print_area_width_cm/height_cm em public.packagings e print_area_techniques) ate buildKitMockupRequest em src/components/kit-builder/kitMockupDimensions.ts e ate o preview em PersonalizationConfig.tsx; adicionar estado de posicao/escala arrastavel limitado a area.

### `PENDENTE-CODIGO` · tamanho pequeno

Arquivar kit nao existe na interface (so o filtro 'Arquivados'), e favoritar grava direto na tabela sem RPC

- **Risco se ficar como está:** O filtro 'Arquivados' esta sempre vazio porque nada arquiva: a biblioteca so cresce e a unica saida e apagar o kit.

- **Evidência:** src/pages/kit-builder/KitLibraryPage.tsx:51 e :271 e :424 tem o filtro 'Arquivados'; git grep "status: 'archived'" em src/ nao retorna nenhuma acao do kit que grave esse status. Favorito: KitLibraryPage.tsx:148 supabase.from('custom_kits').update({ is_favorite: value }) direto; exclusao idem em :138-142 (delete direto).
- **Correção proposta:** Adicionar acao Arquivar no KitCard/KitLibraryPage que grave status='archived' e trocar setOwnKitFavorite por RPC (set_custom_kit_pinned ja existe como modelo em supabase, usada por useCustomKitPersistence.ts:194).

### `PENDENTE-CODIGO` · tamanho pequeno

As telas /admin/kit-templates e /admin/kit-templates/metricas nao tem link em nenhum menu

- **Risco se ficar como está:** O supervisor nao tem como chegar na unica tela que resolve a vitrine vazia a nao ser digitando a URL. Na pratica a funcionalidade nao existe.

- **Evidência:** src/routes/admin-routes.tsx:83-84 registra as duas rotas; git grep 'kit-templates' em src/components/layout = 0; src/components/layout/SidebarReorganized.tsx:182-183 so tem 'Kit Maker' -> /montar-kit.
- **Correção proposta:** Adicionar os dois itens no grupo Admin/Kit Maker de src/components/layout/SidebarReorganized.tsx (mesmo padrao dos outros itens admin, com guarda de supervisor).

### `PENDENTE-CODIGO` · tamanho pequeno

Largura/altura da gravacao sao cortadas em silencio quando passam do maximo da tecnica

- **Risco se ficar como está:** O vendedor digita 20 cm, o campo mostra 8 cm sem avisar, e ele acredita que pediu 20. O preco e o mockup saem da medida errada.

- **Evidência:** src/components/kit-builder/PersonalizationConfig.tsx:130-132 clampConfiguredDimension = Math.min(value, maximum); :641 e :671 fazem Math.min(value, currentTech.efetiva_largura_max / efetiva_altura_max) no onChange do input, sem mensagem de erro no campo. Nada impede concluir a etapa com a arte fora da area.
- **Correção proposta:** Em PersonalizationConfig.tsx, guardar o valor digitado, exibir erro junto ao campo ('maximo X cm para esta tecnica/area') e bloquear o avanco no wizard (src/hooks/kit-builder/wizard-navigation.ts / personalization-review.ts) enquanto estiver fora do limite; aceitar virgula sem truncar.

### `PENDENTE-CODIGO` · tamanho medio

O contrato de embalagem esta incompleto: nao existe carga maxima, fechamento, tampa/berco nem minimos no cadastro

- **Risco se ficar como está:** O vendedor escolhe a caixa sem saber se fecha, se tem berco ou qual o minimo de compra: decisao de embalagem tomada no escuro.

- **Evidência:** information_schema.columns para public.packagings: so medidas interna/externa, weight_g, material, color, is_customizable e print_area; nenhuma coluna de carga, fechamento, tampa/berco ou minimo. src/hooks/kit-builder/useKitBuilderQueries.ts:33 (KIT_PACKAGING_SELECT) tambem nao pede nada disso.
- **Correção proposta:** Migration em supabase/migrations/ criando as colunas do contrato (carga util, tipo de fechamento, tampa/berco, minimo de compra) em products ou packagings, incluir no KIT_PACKAGING_SELECT e mapear campo a campo em useKitBuilderTransformers.ts. Vai junto da carga de dados do maxWeight.

### `PENDENTE-CODIGO` · tamanho medio

A sugestao da IA so substitui o kit inteiro, nao bloqueia encaixe duvidoso e nao considera estoque nem variante

- **Risco se ficar como está:** O vendedor perde o kit que montou ao clicar na sugestao, e a composicao sugerida pode conter item sem estoque ou que nao cabe.

- **Evidência:** src/components/kit-builder/KitAIPromptDialog.tsx:504 mostra badge 'Encaixe requer conferencia' sem impedir a aplicacao; :516-520 o unico caminho e 'Substituir e usar esta composicao' com aviso 'Isso substituira a composicao atual'. src/lib/kit-builder/ai-composition.ts:60-68 seleciona candidatos no cliente filtrando apenas preco conhecido e dimensao conhecida - sem estoque e sem variante (:45 delega estoque ao catalogo).
- **Correção proposta:** Em KitAIPromptDialog.tsx: adicionar 'Adicionar ao kit atual', escolha explicita de preservar nome/cliente, bloquear aplicacao quando o encaixe for 'inconclusive' (ou exigir confirmacao), e invalidar a sugestao quando o catalogo mudar. Em ai-composition.ts: filtrar por estoque (useKitStockValidation) e exigir variante quando o produto tiver.

### `PENDENTE-CODIGO` · tamanho medio

Trocar um produto do kit perde a quantidade e a arte, e nao mostra a diferenca de preco antes de confirmar

- **Risco se ficar como está:** O vendedor troca um item de 10 unidades e o kit volta com 1 unidade e sem arte, silenciosamente. O orcamento sai errado se ele nao reparar.

- **Evidência:** src/pages/kit-builder/KitBuilderPage.tsx:399-401 - onReplaceItem = actions.removeItem(oldItemId) seguido de actions.addItem(newItem), sem levar item.quantity, sem reaplicar a personalizacao e sem comparar preco.
- **Correção proposta:** Criar uma acao replaceItem atomica em src/hooks/kit-builder/useKitBuilder.ts que preserve quantity, reaplique a personalizacao quando a tecnica/area do substituto for compativel (reconcilePersonalizationForTechnique ja existe em PersonalizationConfig.tsx) e devolva a diferenca de preco para um dialogo de confirmacao em KitBuilderPage.tsx.

### `PENDENTE-CODIGO` · tamanho medio

Dois vendedores editando o mesmo kit: nao existe tela de resolucao de conflito, so um toast pedindo para recarregar (o que descarta o trabalho local)

- **Risco se ficar como está:** Quem perder a corrida recarrega e perde a montagem inteira sem copia - o kit volta para a versao do outro.

- **Evidência:** src/hooks/kit-builder/useKitAutoSave.ts:230-235 - no erro 40001 mostra 'Outro dispositivo editou este kit ao mesmo tempo. Recarregue a pagina...'. O flag isConflictError e exposto (useKitAutoSave.ts:49,479 e src/hooks/kit-builder/useKitBuilderPageState.ts:129,553) mas git grep mostra que nenhum .tsx o consome.
- **Correção proposta:** Consumir isConflictError em src/pages/kit-builder/KitBuilderPage.tsx: dialogo que preserva o snapshot local (o backup em localStorage de useKitAutoSave.ts:405,466 ja existe), mostra o que mudou no remoto e deixa escolher. Teste com duas abas.

### `PENDENTE-CODIGO` · tamanho medio

As tecnicas de gravacao sao consultadas so por produto, nunca por componente ou variante

- **Risco se ficar como está:** Tecnica oferecida para uma variante que nao a aceita (ex. serigrafia numa cor que so aceita laser): a gravacao e orcada e nao pode ser feita.

- **Evidência:** src/components/kit-builder/PersonalizationConfig.tsx:248 e :740 - useProductCustomizationOptions(productId), sem passar variante nem componente do kit. Nada revalida a tecnica quando o material muda.
- **Correção proposta:** Estender useProductCustomizationOptions (src/hooks/products) para aceitar variante/componente, desabilitar tecnica indisponivel com justificativa visivel e revalidar a configuracao quando a variante/material mudar.

### `PENDENTE-DECISAO` · tamanho pequeno

A previa do verso e a imagem da frente espelhada, nao a foto real do verso

- **Risco se ficar como está:** O cliente aprova um 'verso' que e a frente invertida. Gravacao no verso aprovada sobre uma imagem que nao e o verso.

- **Evidência:** src/components/kit-builder/PersonalizationConfig.tsx:884 - style={{ transform: side === 'back' ? 'scaleX(-1)' : undefined }} sobre a MESMA imagem do produto (:882 alt alterna 'Frente'/'Verso').
- **Correção proposta:** Pergunta ao dono: o catalogo vai passar a ter foto de verso dos produtos, ou a aba 'Verso' deve ser desabilitada quando nao houver imagem real? Com a resposta: ler a segunda imagem de products.images em PersonalizationConfig.tsx e remover o espelhamento, ou desabilitar o toggle (:947).

### `PENDENTE-DECISAO` · tamanho medio

O kit nao cota frete: mostra plano de volumes e peso, sem valor por CEP

- **Risco se ficar como está:** O total do kit nao inclui frete e o vendedor so descobre o custo real no orcamento: proposta fechada com margem errada.

- **Evidência:** src/components/kit-builder/KitSummary.tsx:101 e :264 usam useKitFreightPlan + FreightPlanPanel; src/hooks/freight/useKitFreightPlan.ts (cabecalho) e explicito: 'plano de volumes do kit', monta PlanInput e chama planFreight, sem CEP (grep -i 'cep|postal|zipcode' no arquivo = 0). KitPricingCard.tsx:164 avisa que frete nao esta incluido.
- **Correção proposta:** Pergunta ao dono: o Kit Maker deve cotar frete por CEP na propria tela (o contrato Loggi existe em docs/frete/contrato-cotacao-loggi.md) ou o frete fica so no orcamento final? Se for na tela, ligar o plano de volumes a cotacao em src/lib/freight/quoteContract.ts e fixar testes para lotes 1/50/100.

### `PENDENTE-DECISAO` · tamanho pequeno

Sem caixa adequada e 'Falar com o comercial' levam para /orcamentos sem dizer qual item causou o problema nem levar o contexto do kit

- **Risco se ficar como está:** O vendedor trava na etapa da caixa sem saber qual item remover e sem canal real de ajuda: abandona a montagem.

- **Evidência:** src/components/kit-builder/BoxSelector.tsx:517-518 ('Nenhuma caixa atende a composicao atual. Ajuste as quantidades do kit ou fale com o time comercial.') e :524-526 onClick={() => navigate('/orcamentos')} - sem identificar o item causador e sem passar nada do kit.
- **Correção proposta:** Pergunta ao dono: qual e o canal oficial de atendimento nesse ponto (abrir orcamento pre-preenchido, WhatsApp, e-mail para um responsavel)? Com a resposta: em BoxSelector.tsx apontar o item que estourou (box-recommendations.ts ja sabe qual item nao encaixou) e levar o contexto do kit no destino.

### `PENDENTE-DECISAO` · tamanho grande

Nao existe faixa de preco por tiragem: o painel 'Preco por Quantidade' mostra o mesmo preco por kit de 50 a 1000

- **Risco se ficar como está:** O vendedor ve que 1000 kits custam o mesmo por unidade que 50 e orca sem o desconto de escala, ou concede desconto no escuro. Perda de margem ou perda de venda.

- **Evidência:** src/components/kit-builder/kit-summary/KitPricingCard.tsx:180-181 - [50,100,200,500,1000].map(qty => calculateTotalKitPrice(box, items, personalization, qty)) reaplica o MESMO preco unitario; src/lib/kit-builder/price-calculator.ts nao tem nenhuma nocao de faixa (grep tier/faixa = 0). No banco a unica tabela de faixa de produto e _archive_supplier_price_tiers_20260626 (arquivada).
- **Correção proposta:** Pergunta ao dono: o desconto por tiragem do kit vem de uma tabela de faixas por produto/fornecedor, de um percentual por faixa de quantidade de kits, ou de negociacao manual? Definido isso, criar a tabela/visao, consumir em price-calculator.ts, exibir a faixa aplicada no KitPricingCard e revalidar em fn_kit_quote_assert_server_price (que hoje valida contra sale_price puro).

### `PENDENTE-DECISAO` · tamanho medio

Multiplos de producao, prazo de entrega e desconto nunca sao aplicados nem mostrados durante a montagem

- **Risco se ficar como está:** Orcamento aprovado com quantidade que a fabrica nao produz e sem prazo: o pedido volta para renegociacao depois de o cliente ter aceito o preco.

- **Evidência:** grep -i 'multipl|lead_time|prazo' em src/components/kit-builder, src/hooks/kit-builder, src/lib/kit-builder, src/pages/kit-builder = 0 ocorrencias relevantes; src/pages/kit-builder/useKitBuilderQuote.ts:227-228 grava discount_percent: 0 e discount_amount: 0 fixos. A RPC create_kit_quote_transactional valida quantidade minima (vw_products_min_quantity) mas nao multiplo, prazo nem desconto.
- **Correção proposta:** Pergunta ao dono: existe multiplo de compra por produto (ex. caixa de 12) e prazo de producao que o kit deve respeitar, e de onde vem o numero? Com a resposta: expor min/multiplo/prazo por linha no SelectedItemsBadges durante a montagem (hoje o minimo so aparece no clique final), validar multiplo em useKitMinQuantityValidation.ts e na RPC.

### `PENDENTE-DECISAO` · tamanho pequeno

As decisoes do dono D2 a D6 e D8 (embalagem, templates, frete, PDF, selos, conta de teste) nunca foram registradas, e varios itens acima dependem delas

- **Risco se ficar como está:** Seis frentes do Kit Maker ficam paradas esperando uma resposta que ninguem pediu formalmente - e cada agente que passa reabre a mesma duvida.

- **Evidência:** Registro existente so de D1 e D7: src/lib/kit-builder/types.ts:398 ('Carga util maxima da caixa de brinde em kg (fonte do maxWeight, D1 2026-11-21)') e src/lib/kit-builder/__tests__/status-classification.test.ts:4 ('Decisao D7 (PO, 2026-11-21)'). docs/estado/backlog/funcionalidades.md:171 e :200 citam 'D1/D2 (PO)' e 'D3 (PO)' como pendencia, nao como decisao tomada. Nao existe documento consolidado (git ls-tree: nenhum docs/decisoes/ do Kit Maker).
- **Correção proposta:** Pergunta ao dono, uma por decisao, e registro num unico arquivo (ex. docs/estado/DECISOES_KIT_MAKER.md): D2 quem carrega os dados de embalagem; D3 quais 6 kits viram template; D4 se o kit cota frete; D5 o que entra no PDF; D6 quais selos; D8 qual conta de teste. Sem isso, os itens de embalagem, templates e frete acima ficam parados.

### `PENDENTE-DONO` · tamanho medio

A carga maxima da caixa (maxWeight) vem de products.box_weight_kg, que no banco real nao e carga util - a validacao de peso no cliente e no servidor valida contra um numero inventado

- **Risco se ficar como está:** A barreira de sobrepeso nunca dispara onde deveria (5 kg liberados numa caixa de pen drive) e pode disparar onde nao deveria. O vendedor confia num 'cabe' que o servidor tambem confirma, e a caixa arrebenta na montagem.

- **Evidência:** SQL em doufsxqlfjyuvxuezpln (2026-12-02): das 14 embalagens ativas, 13 tem medida interna e TODAS tem box_weight_kg desproporcional - 'Caixa para pen drive' 15,9x3,6x1,3 cm (0,07 L, 1 g) com box_weight_kg=5,000; 'Caixa em cartao' 7,2x7,2x26,7 cm de 53 g com box_weight_kg=16,000. O codigo usa esse valor como limite: src/hooks/kit-builder/useKitBuilderTransformers.ts:110-115 (maxWeight = box_weight_kg*1000) e a RPC create_kit_quote_transactional (pg_get_functiondef: 'Peso dos itens (% kg) excede a carga util da caixa').
- **Correção proposta:** Decidir a fonte do dado (coluna nova de carga util em products ou em public.packagings, que hoje nao tem nenhuma coluna de carga - information_schema.columns) e carregar os 13 valores reais; depois trocar o mapeamento em useKitBuilderTransformers.ts e a leitura em create_kit_quote_transactional. Enquanto nao houver dado, marcar o limite como 'inconclusivo' na UI em vez de validar.

### `PENDENTE-DONO` · tamanho grande

A jornada autenticada do Kit Maker (upload, mockup, IA, orcamento) nunca foi exercitada de ponta a ponta, e nao existe staging para exercita-la fora de producao

- **Risco se ficar como está:** Nenhum orcamento de kit jamais foi criado em producao. Todo o caminho final do Kit Maker esta sem prova de que funciona - e qualquer mudanca nele e testada direto no cliente.

- **Evidência:** SQL em doufsxqlfjyuvxuezpln (2026-12-02): kit_quote_requests = 0 linhas (a RPC create_kit_quote_transactional grava nessa tabela a cada orcamento criado - pg_get_functiondef, INSERT final), quotes com tags ? 'source_custom_kit_id' = 0, generated_mockups = 1 no total. custom_kits = 28 (max updated_at 2026-12-01 14:35), ou seja: gente monta kit, ninguem chega a orcar.
- **Correção proposta:** Acao do dono: liberar conta de teste (decisao D8) e, se for o caso, um projeto Supabase de staging; depois rodar e registrar os 4 fluxos autenticados (e2e/flows/06b-kit-quote-end-to-end.spec.ts ja existe como roteiro) e inspecionar o orcamento/mockup gerados.

### `PENDENTE-DONO` · tamanho pequeno

A vitrine de 'kits em destaque' e a aba 'Sugeridos' estao vazias: nenhum template cadastrado em producao

- **Risco se ficar como está:** Quem abre a biblioteca de kits ve aba 'Sugeridos' vazia e nenhuma vitrine: a promessa de 'comece de um kit pronto' nao existe para o usuario.

- **Evidência:** SELECT count(*) FROM public.kit_templates = 0 (total e ativos), verificado em 2026-12-02 em doufsxqlfjyuvxuezpln. O CRUD admin existe e esta roteado (src/routes/admin-routes.tsx:83-84 -> KitTemplatesAdminPage).
- **Correção proposta:** Cadastrar os kits curados na tela /admin/kit-templates (6 kits da decisao D3, ainda nao registrada). Nao precisa codigo - mas o link do menu tambem falta (item seguinte).

## orcamentos-quotes

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

ESCOPO. O arquivo docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/orcamentos-quotes.md tem 44 linhas P1 na tabela principal (itens #8 a #51), nao 45 como diz o cabecalho — a 45a provavelmente migrou para a secao "Superados" (17 itens), que eu nao reportei, conforme a regra. Conferi todas as 44, no codigo de origin/main (82aaacf3b) e no banco de producao doufsxqlfjyuvxuezpln. Nenhuma escrita foi feita.

JA RESOLVIDOS (6, nao entraram na lista): (28) PDF da proposta ja usa createSignedUrl — src/pages/quotes/quote-view/QuoteActionHandlers.ts:154 e QuoteBitrixSync.ts:150, com teste que proibe getPublicUrl. (30) arredondamento do kit padronizado em centavos inteiros com paridade declarada com round(numeric,2) do servidor — src/lib/kit-builder/money.ts e price-calculator.ts:7,86-89; useKitBuilderQuote.ts nem existe mais. (38) e2e-quotes.yml esta active (gh api) e a matriz nao duplica mais o 04ck. (42) /admin/limites-desconto sem link no menu deixou de ser falta de funcionalidade: limites + fila de aprovacao vivem em /admin/usuarios?tab=discounts (src/pages/admin/AdminUsuariosPage.tsx:267-270 renderiza DiscountManagementPanel), que esta no menu (src/components/layout/SidebarReorganized.tsx:255-261). (45) SellerDiscountLimitsPanel e (48) DiscountApprovalQueue sao duplicatas mortas desse painel vivo — DiscountApprovalQueue.tsx:161-163 realmente grava status sem guarda, mas o arquivo e inalcancavel (git grep -w devolve so comentarios), entao e limpeza, nao buraco funcional. Vale uma PR de remocao dos tres (42/45/48) junto, pequena.

TRES P1 CONFERIDOS QUE FICARAM FORA DA LISTA DE 25 (limite do campo), por risco menor: (21) "provar a jornada em staging" — PENDENTE-DONO, nao existe .env.staging (git ls-tree origin/main: so .env.example, .env.e2e.example, .env.production) e criar ambiente de staging e decisao de custo do dono. (23) "registrar as formulas das RPCs transacionais de cotacao" — PENDENTE-CODIGO pequeno, docs/qa nao tem o documento (git ls-tree -r origin/main -- docs/qa); e so documentacao de leitura, pre-requisito dos relatorios do item de divergencia. (36) "faixas de desconto 15/30% na documentacao" — PENDENTE-DECISAO, o SQL mostra que seller_discount_limits so tem as combinacoes approval_required_above=10 com max 0 (72 usuarios), 5 (4), 10 (6) e 100 (4); o susto dos "4 usuarios com teto de 100%" se desfaz porque os quatro sao dev/admin (user_roles: dev,admin,admin,admin) e fn_quotes_validate_discount libera is_supervisor_or_above antes de olhar o limite — sobra corrigir manual/regras.md:101-106, que descreve faixas inexistentes.

CALIBRAGEM (coisas que a auditoria dava como pendentes e o banco mostra feitas): a matriz de transicao de status existe no banco para as 8 origens restantes (fn_quotes_enforce_immutability, bloco "P0 #60"), ha trigger impedindo delete de orcamento protegido (trg_quotes_block_delete_protected), a trava de preco de quote_items existe (trg_prevent_non_admin_quote_item_price_change) e fn_kit_quote_assert_server_price ja esta no banco. Por isso rebaixei o item de corrida em updateQuoteStatus: o que sobra e perda de atualizacao entre duas transicoes validas, nao transicao proibida.

NAO-VERIFICAVEL: a contagem de produtos ativos sem area de gravacao (item 32) nao pode ser remedida pelo MCP — print_area_techniques e tecnica_gravacao vivem no banco externo Promobrind, alcancado por dbInvoke/bridge, e o canonico nao tem nenhuma coluna com esse nome (information_schema). Reportei o item pelo caminho de decisao, nao pelo numero.

</details>

### `PENDENTE-CODIGO` · tamanho medio

URL de mockup/arte e guardada crua no orcamento e nao existe bucket privado de orcamentos.

- **Risco se ficar como está:** A imagem do mockup na proposta expira ou nao abre para o cliente (bucket privado + URL crua), e nada separa os arquivos de um vendedor dos de outro.

- **Evidência:** src/hooks/quotes/quoteHelpers.ts:240 'mockup_urls: item.mockup_urls ?? []' (repasse cru). SQL storage.buckets com '%quote%' ou '%art%': so art-files (public=false) e mockup-art-files (public=false) — nenhum bucket quotes-private.
- **Correção proposta:** Guardar caminho (bucket+path) em vez de URL e gerar createSignedUrl na leitura, como ja foi feito para o PDF da proposta (src/pages/quotes/quote-view/QuoteActionHandlers.ts:154); se o dono quiser isolamento por vendedor, migration criando o bucket quotes-private com policy por created_by e migrando os caminhos. Itens 12 e 20 JUNTADOS.

### `PENDENTE-CODIGO` · tamanho pequeno

### `RESOLVIDO` · tamanho medio

Prazo de producao nao aparece no orcamento: ProductionLeadTimeCard/useProductionLeadTime nunca foram montados.

- **Como foi feito:** o card foi montado em `src/pages/quotes/QuoteBuilderPage.tsx`, logo depois do `FreightPlanCard`, recebendo itens (produto, quantidade e personalizacoes), modo de entrega e data pedida. O prazo passou a ser estado do construtor (`estimatedDeliveryDays`) e e gravado em `quotes.estimated_delivery_days` junto com o resto do orcamento; ao reabrir o orcamento e ao restaurar um rascunho o valor volta (casos cobertos por `src/lib/quotes/__tests__/estimatedDeliveryDays.test.ts`).

### `PENDENTE-CODIGO` · tamanho medio

Tela de tecnicas de gravacao le uma tabela e salva em outra: a lista nunca reflete a edicao.

- **Risco se ficar como está:** Admin edita/cria/apaga uma tecnica, ve 'salvo com sucesso' e a lista continua igual — a alteracao foi para outra tabela e o preco cotado nao muda.

- **Evidência:** src/hooks/tecnicas/useTecnicasList.ts:77,152,171 dbInvoke table:'tecnica_gravacao' (bridge -> tabela_preco_gravacao_oficial, comentario :4-6) contra src/hooks/tecnicas/useTecnicaMutations.ts:22,41,59,78 dbInvoke table:'personalization_techniques'; no banco canonico as duas relacoes existem separadas (pg_class: public.personalization_techniques r, public.tabela_preco_gravacao_oficial r) e nao ha view 'tecnica_gravacao'.
- **Correção proposta:** Escolher a tabela dona (provavelmente tabela_preco_gravacao_oficial, que alimenta o preco) e apontar useTecnicaMutations para ela, ou criar view atualizavel no bridge; em qualquer caso checar linhas afetadas antes do toast.success em useTecnicaMutations.

### `PENDENTE-CODIGO` · tamanho medio

Rede de protecao de CI do orcamento desligada: testes SQL de transicao/desconto nao rodam em nenhum workflow e o E2E de aprovacao de desconto esta desativado.

- **Risco se ficar como está:** As travas de transicao de status e de desconto podem ser quebradas por um merge futuro sem nenhum teste reclamando.

- **Evidência:** package.json:98-99 define test:quote-transitions:postgres e test:quote-discount-invariant:postgres; git grep 'tests/sql' em .github/workflows de origin/main acha so contract-tests.yml:170 (contract_smoke_schema.sql). gh api actions/workflows: .github/workflows/e2e-discount-approval.yml state=disabled_manually (e2e-quotes.yml esta active e ja nao duplica o 04ck).
- **Correção proposta:** Job novo (ou dentro de contract-tests.yml) rodando tests/sql/quote-status-transitions e tests/sql/quote-discount-invariant contra um Postgres de servico, e absorver os specs 04c* na matriz do e2e-quotes.yml ou reativar e2e-discount-approval.yml. PR fica aberta para o dono (regra Git 7: workflows). Itens 26 e 40 JUNTADOS.

### `PENDENTE-CODIGO` · tamanho medio

CNPJ alfanumerico (formato vigente da Receita desde jul/2026) e truncado e rejeitado no cadastro usado pelo orcamento.

- **Risco se ficar como está:** Cliente com CNPJ novo nao entra no orcamento: o campo recusa o documento e o vendedor nao consegue emitir a proposta.

- **Evidência:** src/utils/masks.ts:8-10 normalizeCnpj faz replace(/\D/g,'').slice(0,14); :37-39 validateCnpj exige digits.length===14 e so digitos, com DV numerico.
- **Correção proposta:** Reescrever normalizeCnpj/maskCnpj/validateCnpj em src/utils/masks.ts para o alfanumerico (valor ASCII-48 por caractere no calculo do DV), manter compatibilidade com os 14 digitos antigos, e revisar os consumidores (CompanyContactSelector, CartsListPage cnpjByCompanyId) e pixMask.ts.

### `PENDENTE-CODIGO` · tamanho pequeno

_expected_version continua opcional na RPC de resposta a aprovacao de desconto (replay tolerado).

- **Risco se ficar como está:** Duplo clique ou duas abas do gerente podem aprovar/reprovar duas vezes a mesma solicitacao, gravando decisao sobre decisao.

- **Evidência:** SQL pg_get_function_arguments: respond_discount_approval_transactional(_request_id uuid, _approved boolean, _admin_notes text DEFAULT NULL, _expected_version integer DEFAULT NULL); src/hooks/quotes/discountApprovalResponder.ts:64-68 so envia a versao quando a linha ja tem version.
- **Correção proposta:** Migration tornando _expected_version obrigatorio (sem DEFAULT) e levantando excecao quando 0 linhas sao afetadas; no cliente, sempre enviar a versao lida e tratar o conflito com mensagem de recarregar.

### `PENDENTE-CODIGO` · tamanho pequeno

Troca de status de orcamento sem CAS: duas pessoas mexendo ao mesmo tempo, a ultima escrita vence.

- **Risco se ficar como está:** Gerente aprova enquanto o vendedor cancela: um dos dois cliques desaparece sem erro e o orcamento fica no status errado.

- **Evidência:** src/services/quoteService.ts:460 'supabase.from("quotes").update({ status }).eq("id", quoteId)' depois de um SELECT de status em :435-444, sem condicao no status anterior; src/lib/quotes/status-transition.ts faz a mesma coisa (le o status e depois atualiza).
- **Correção proposta:** Acrescentar .eq('status', fromStatus) no UPDATE (CAS barato) e tratar 0 linhas afetadas como conflito, ou criar RPC de transicao com SELECT ... FOR UPDATE. Observacao: o par proibido ja e barrado no banco por fn_quotes_enforce_immutability (matriz das 8 origens), entao o que sobra e perda de atualizacao entre duas transicoes validas.

### `PENDENTE-CODIGO` · tamanho pequeno

Relatorios de conferencia de dinheiro ja gravado nunca foram gerados: cotacoes sem custo de personalizacao e cotacoes com total divergente.

- **Risco se ficar como está:** Ninguem sabe quantas propostas ja foram enviadas com preco errado nem quanto dinheiro isso representa.

- **Evidência:** git ls-tree -r origin/main -- docs/qa nao tem cotacoes-sem-custo-personalizacao.md nem cotacoes-total-divergente.md (as etapas 065 e 120 seguem '[ ]' em docs/qa/05-PROGRESSO.md:101,358).
- **Correção proposta:** Duas consultas somente leitura no canonico (quote_items com personalization_cost nulo/zero onde ha personalizacao; quotes cujo total difere de subtotal - desconto + frete), gerar os dois documentos com contagem e soma em R$ e levar ao dono a decisao sobre as propostas ja enviadas. Itens 16 e 24 JUNTADOS.

### `PENDENTE-CODIGO` · tamanho medio

Markup por linha nao fecha com o subtotal persistido e o adapter de preco nao aplica markup default — os dois testes que provariam isso estao desligados.

- **Risco se ficar como está:** O cliente ve a soma das linhas diferente do subtotal da proposta (centavos) e, quando o payload de preco vem sem markup, o item e cotado sem margem.

- **Evidência:** src/lib/quotes/__tests__/markup-divergence.test.ts:33 ainda 'it.fails("a soma das linhas com markup fecha com o subtotal persistido")' (comentario :16 cita 7,98 vs 7,99); tests/lib/personalization/adapters/price-response.adapter.test.ts:162 ainda 'it.skip("garante markup default quando ausente no payload")' contra src/lib/personalization/adapters/price-response.adapter.ts:91 num(v) -> 0.
- **Correção proposta:** Padronizar o arredondamento no caminho agregado (src/hooks/quotes/quoteMarkup.ts + src/hooks/quotes/quoteHelpers.ts) usando centavos inteiros como src/lib/kit-builder/money.ts ja faz, aplicar o markup default no adapter e trocar it.fails/it.skip por it. Itens 19 e 41 JUNTADOS (mesma causa: markup).

### `PENDENTE-CODIGO` · tamanho medio

Nao existe acao 'Anexar mockups' no orcamento: o servico de mockups do cliente nao e consumido ali.

- **Risco se ficar como está:** O mockup aprovado no gerador nao entra na proposta: o vendedor baixa e reanexa por e-mail, fora do sistema.

- **Evidência:** git grep -l useClientMockups em origin/main -> src/hooks/mockup/useClientMockups.ts e src/pages/mockups/mockup-generator/ClientMockupsMenu.tsx (+ testes); nenhuma ocorrencia em src/components/quotes ou src/pages/quotes.
- **Correção proposta:** Acao no item do orcamento (src/components/quotes/QuoteItemEditorSheet.tsx) abrindo um seletor com useClientMockups e gravando o caminho em quote_items/mockup_urls — fazer junto com a troca de URL crua por caminho assinado.

### `PENDENTE-CODIGO` · tamanho grande

Nao da para cotar frete dentro do orcamento: o custo e digitado a mao e nao existe CEP de destino na quote.

- **Risco se ficar como está:** O vendedor chuta o frete: o total enviado ao cliente pode ficar abaixo do custo real e nao ha como conferir pelo CEP de entrega.

- **Evidência:** src/pages/quotes/QuoteBuilderPage.tsx:650-655 CurrencyInput data-testid='shipping-cost-input' com s.setShippingCost manual; FreightPlanCard (montado em :672) nao faz nenhum invoke/fetch/useQuery (git grep de invoke|dbInvoke|fetch em src/components/freight-plan/FreightPlanCard.tsx = 0) — ele so monta plano de volumes. SQL: colunas de endereco em public.quotes = shipping_cost, shipping_type, shipping_method (nenhum CEP/endereco).
- **Correção proposta:** Decidir a fonte do CEP (cadastro do cliente no CRM ou campo manual na quote) e, se manual, migration adicionando quotes.shipping_zip; depois botao 'Cotar frete' no QuoteBuilderPage chamando a edge de frete e preenchendo shippingCost, mantendo a edicao manual como fallback. Itens 9 e 14 da auditoria JUNTADOS aqui (mesmo caminho).

### `PENDENTE-CODIGO` · tamanho pequeno

CartsListPage gera orcamento sem checar se o produto foi descontinuado/inativado.

- **Risco se ficar como está:** Orcamento sai com produto que a fabrica nao fornece mais: o cliente aprova e o pedido nao pode ser atendido pelo preco cotado.

- **Evidência:** src/pages/products/CartsListPage.tsx:144-186 handleGenerateQuote so valida 'carrinho vazio' e navega para /orcamentos/novo com os itens; git grep de 'discontinu' ou 'is_active' em src/hooks/quotes/useQuoteBuilderState.ts = 0.
- **Correção proposta:** Antes do navigate em CartsListPage.tsx:181, consultar is_active/descontinuado dos product_id do carrinho (a mesma leitura usada no catalogo) e avisar/remover os itens invalidos; alternativa melhor: validar na entrada do builder (useQuoteBuilderState handoff) para cobrir todos os caminhos.

### `PENDENTE-CODIGO` · tamanho pequeno

crm-callback-reprocess mantem copia propria do mapeamento de callback (buildQuoteUpdates duplicado).

- **Risco se ficar como está:** Reprocessar um callback do CRM pode gravar campos diferentes do caminho normal: o status/valor do orcamento fica divergente do CRM sem ninguem perceber.

- **Evidência:** supabase/functions/crm-callback-reprocess/index.ts:41 define buildQuoteUpdates (usada em :163) e supabase/functions/receive-crm-callback/index.ts:410 define outra buildQuoteUpdates; invocada por src/hooks/admin/useV4Callbacks.ts.
- **Correção proposta:** Extrair buildQuoteUpdates para supabase/functions/_shared/ e importar nas duas edges; deploy so por deploy-edge-functions.yml.

### `PENDENTE-CODIGO` · tamanho pequeno

Kanban de orcamentos nao trata erro de carregamento: mostra colunas vazias como se nao houvesse orcamento.

- **Risco se ficar como está:** Se a consulta falhar, o vendedor ve o kanban vazio e acredita que nao tem orcamento nenhum.

- **Evidência:** src/pages/quotes/QuotesKanbanPage.tsx:26 'const { quotes, isLoading } = useQuotes();' — nao le error/isError e nao ha nenhum estado de erro na pagina.
- **Correção proposta:** Ler error de useQuotes em QuotesKanbanPage.tsx:26 e renderizar EmptyState variant='error' com 'Tentar novamente' (padrao ja usado em outras telas), mais teste de render com erro.

### `PENDENTE-CODIGO` · tamanho medio

Desconto por percentual grava os DOIS campos no banco: o trigger de recalculo sobrescreve quotes.discount_amount mesmo quando discount_percent > 0, e o item de orcamento com desconto proprio nao reduz o total do orcamento.

- **Risco se ficar como está:** Todo orcamento com desconto percentual volta do banco com percentual e valor preenchidos (ambiguidade de qual vale) e o alarme de corrupcao dispara sempre; se algum dia o desconto por item for usado, ele aparece na linha mas nao abate no total enviado ao cliente.

- **Evidência:** DB fn_quotes_recalc_subtotal_from_items: 'IF _disc_pct > 0 THEN _disc_value := ROUND(...)' e em seguida 'UPDATE quotes SET ... discount_amount = _disc_value'; o front manda o campo zerado (src/hooks/quotes/quoteHelpers.ts:144 'discount_amount: usingPercent ? 0 : ...'), por isso o alarme src/hooks/quotes/useQuoteBuilderState.helpers.ts:543 'possible data corruption' dispara a cada reabertura. Alem disso fn_quote_items_calc_subtotal subtrai COALESCE(NEW.discount_amount,0) do subtotal do item, mas fn_quotes_recalc_subtotal_from_items recalcula o subtotal da quote com SUM(quantity*unit_price + personalization_cost), ignorando o desconto do item.
- **Correção proposta:** Migration via db-apply-migration.yml: em fn_quotes_recalc_subtotal_from_items zerar o campo nao escolhido (discount_amount := 0 quando _disc_pct > 0) e somar quote_items.subtotal (ja liquido) em vez de recompor a soma crua; depois remover o logger.warn de useQuoteBuilderState.helpers.ts:541-545. Testes SQL ja existem em tests/sql/quote-discount-invariant/.

### `PENDENTE-CODIGO` · tamanho medio

Rascunho nao e restaurado quando o orcamento e aberto em edicao.

- **Risco se ficar como está:** Vendedor edita um orcamento salvo, o navegador fecha ou recarrega e perde tudo o que digitou — o resgate so funciona em orcamento novo.

- **Evidência:** src/hooks/quotes/useQuoteBuilderState.ts:270-271 'enabled: (!!clientId || items.length > 0) && !isEditMode' e 'restoreEnabled: !isEditMode && !hasIncomingHandoff'.
- **Correção proposta:** Habilitar autosave/restore no modo edicao com chave por quoteId e conflito contra o que veio do banco (useQuoteBuilderState.ts:270-271 + src/lib/quotes/quoteDraftRecovery.ts), com teste do caso de recarregar a pagina no meio da edicao.

### `RESOLVIDO` · tamanho pequeno

MOQ (quantidade minima do produto) nao e validada no envio do orcamento comum.

- **Como foi feito:** o item do orcamento passou a carregar `min_quantity` do catalogo (`src/hooks/quotes/quoteTypes.ts`, gravado em `useQuoteItems.addProductWithColor` e no pre-fill por query string em `useQuoteBuilderState.helpers.ts`) e dois gates usam isso: o avanco do passo "Itens" (`validateStep('items')`, bloquearia o vendedor de seguir com quantidade inviavel) e o envio (`handleSaveQuote` em `useQuoteBuilderState.ts`, para `pending_approval`/`pending` — rascunho continua liberado). A mensagem cita produto, minimo e quantidade atual (`findItemsBelowMinQuantity`/`formatMinQuantityViolations` em `src/lib/validations/quoteSchema.ts`). `min_quantity` e runtime-only: `buildItemsInsertPayload` monta o payload campo a campo, entao a coluna nao vai para `quote_items` (a tabela nao tem esse campo). Casos cobertos por `src/lib/validations/__tests__/quoteSchema.minQuantity.test.ts` (4), `src/hooks/quotes/__tests__/useQuoteBuilderState.moq.test.tsx` (4 — bloqueio no envio, rascunho liberado, item no minimo passa, avanco barrado) e um caso em `useQuoteItems.test.ts` (o item guarda o minimo).

### `PENDENTE-DECISAO` · tamanho grande

Aprovacao publica do orcamento por link/token (assinatura, validade, card de aprovacao) nao existe e o README ainda a promete ao cliente.

- **Risco se ficar como está:** A documentacao promete ao cliente um link de aprovacao que nao existe; o vendedor nao tem assinatura nem aceite registrado, so conversa por fora.

- **Evidência:** git grep de '/aprovar' e 'approval_token' em origin/main sobre src/routes e src/pages = 0 (nenhuma rota publica). Componentes existem e nenhuma tela monta: src/components/quotes/QuoteSignaturePad.tsx, QuoteApprovalCard.tsx, QuoteValidityBanner.tsx, MarginInsightBadge.tsx (git grep -lw de cada, sem testes, devolve so o proprio arquivo).
- **Correção proposta:** Pergunta ao dono, em uma frase: o cliente aprova o orcamento clicando num link que o sistema manda, ou a aprovacao continua acontecendo no CRM/WhatsApp? Se descontinuada: apagar os 4+ componentes orfaos, tirar a promessa do README e dropar quote_approval_tokens. Se mantida: rota publica /aprovar/:token + edge de emissao/validacao de token + gravacao de viewed_at. Itens 8, 43 e 46 JUNTADOS (mesma decisao).

### `PENDENTE-DECISAO` · tamanho medio

Conversao de orcamento em pedido e as RPCs transacionais de orcamento nao tem nenhum chamador (convert_quote_to_order, fn_create_quote_v3, fn_save_quote_draft, submit_quote_response).

- **Risco se ficar como está:** A etapa 'Convertido' do funil nunca e alcancada pelo app: o vendedor aprova o orcamento e nao tem como transformar em pedido dentro do sistema.

- **Evidência:** pg_proc no canonico tem as quatro: convert_quote_to_order(p_quote_id,p_seller_id,p_organization_id), fn_create_quote_v3(jsonb,jsonb), fn_save_quote_draft(jsonb), submit_quote_response(text,text,text). git grep de cada nome em origin/main sobre src e supabase/functions (fora de types.ts) retorna 0 arquivos.
- **Correção proposta:** Dono decide se o pedido nasce no app ou no CRM. Se no app: botao 'Converter em pedido' em src/pages/quotes/QuoteViewPage.tsx chamando supabase.rpc('convert_quote_to_order'). Se no CRM: migration dropando as RPCs mortas e tirar 'Convertido' do funil.

### `PENDENTE-DECISAO` · tamanho medio

Teto de markup/desconto de 50% continua hardcoded em varios lugares, sem config unica.

- **Risco se ficar como está:** Hoje funciona, mas qualquer mudanca de teto exige alterar 4 lugares (3 no front, 1 no banco) e um ficar para tras significa venda acima ou abaixo da alcada.

- **Evidência:** src/hooks/quotes/quoteHelpers.ts:14 MARKUP_MAX_PERCENT = 50; src/hooks/quotes/quoteMarkup.ts:20 MARKUP_MAX_PERCENT = 50; src/components/quotes/NegotiationMarkupCard.tsx:42 MAX_MARKUP = 50; no banco fn_quotes_recalc_subtotal_from_items usa LEAST(50, GREATEST(0, ...)). src/config/ so tem skeleton.config.ts.
- **Correção proposta:** Pergunta ao dono: o teto de 50% de margem vale igual para todos e para sempre, ou precisa ser configuravel? Se fixo: uma unica constante exportada consumida pelos 3 arquivos (o banco continua espelhando). Se configuravel: tabela de parametros + leitura no front e no trigger.

### `PENDENTE-DECISAO` · tamanho medio

Badge 'Visualizado' e o funil de orcamento leem uma tabela que ninguem escreve.

- **Risco se ficar como está:** O vendedor ve sempre 'nao visualizado' e o funil mostra zero nessa etapa: um indicador que mente, nao um indicador vazio.

- **Evidência:** SQL: quote_approval_tokens = 0 linhas; quotes = 8 linhas com viewed_at nao-nulo = 0 e approval_token nao-nulo = 0. Leitores: src/hooks/quotes/useQuoteViewedMap.ts:35-37 (.from('quote_approval_tokens').select('quote_id, viewed_at').not('viewed_at','is',null)) e src/hooks/quotes/useQuoteFunnel.ts:4; nenhum INSERT em quote_approval_tokens em src nem em supabase/functions.
- **Correção proposta:** Amarrado a decisao da aprovacao publica. Se descontinuada: migration dropando quote_approval_tokens + remover useQuoteViewedMap e a etapa 'viewed' de useQuoteFunnel. Se mantida: emissor de token na edge + gravacao de viewed_at na abertura do link.

### `PENDENTE-DECISAO` · tamanho pequeno

Solicitacao de aprovacao de desconto nunca expira: nao existe cron levando discount_approval_requests a 'expired'.

- **Risco se ficar como está:** Pedido de aprovacao fica pendente para sempre na fila do gerente; o vendedor nao sabe se ainda vale e o orcamento trava em pending_approval.

- **Evidência:** SQL em cron.job: os unicos jobs ligados a orcamento sao 198 daily-expire-quotes (fn_expire_overdue_quotes), 258 quote-followup-reminders e 309 purge-kit-quote-requests; nenhum job com 'discount' no nome ou no comando.
- **Correção proposta:** Dono define o prazo (ex.: 7 dias). Depois: migration com fn_expire_discount_approvals() + cron.job via db-apply-migration.yml, espelhando o padrao de fn_expire_overdue_quotes, e respeitar app.write_source='cron_expire' que os triggers de quotes ja reconhecem.

### `PENDENTE-DECISAO` · tamanho pequeno

Carrinho do vendedor pode ir para 'pronto_orcamento' vazio: trigger e migration 20260710203410 nunca aplicados.

- **Risco se ficar como está:** Pela API ou por um caminho futuro de UI, um carrinho vazio entra na fila de 'pronto para orcamento' e o vendedor abre um orcamento sem produto.

- **Evidência:** SQL: supabase_migrations.schema_migrations nao tem 20260710203410; triggers de public.seller_carts = enforce_seller_cart_limit, trg_audit_seller_carts, trg_owner__seller_carts__seller_id, trg_seller_carts_updated_at, trg_seller_carts_version (nenhum 'ready requires items'); CHECK permite status 'pronto_orcamento'. Do item E07 da auditoria, a trava de preco de quote_items JA EXISTE (trg_prevent_non_admin_quote_item_price_change -> prevent_non_admin_quote_item_price_change) e handle_password_reset_request nao existe no banco vivo (so em supabase/migrations-snapshot/ALL_IN_ONE.sql:133953) — esse ultimo e de auth, nao deste dominio.
- **Correção proposta:** Pergunta ao dono: carrinho sem nenhum item pode ser marcado 'pronto para orcamento'? Se nao: migration (db-apply-migration.yml) com trg_enforce_seller_cart_ready_requires_items. Hoje a UI ja barra o caminho principal (src/pages/products/CartsListPage.tsx:146-151 recusa carrinho vazio), entao a trava e defesa em profundidade. Itens 27 e 34 JUNTADOS.

### `PENDENTE-DONO` · tamanho medio

As provas no banco canonico seguem sem rodar: teste de integracao da aprovacao de desconto sem credenciais e round-trip E2E de orcamento com variante nunca executado.

- **Risco se ficar como está:** Duas regras de dinheiro (alcada de desconto e variante do produto no orcamento) nunca foram provadas contra o banco real — o dono nao tem evidencia de que funcionam.

- **Evidência:** git grep INTEGRATION_TEST_SUPABASE em origin/main acha so tests/integration/discountApprovalFlow.test.ts (nenhum workflow define o segredo); git grep product_variant_id em e2e/ = 0 (so tests/sql/quote-rpc-fixture.sql:132,180) e docs/db/DECISAO_QUOTE_VARIANT_ROUNDTRIP_2026-09-22.md:30 segue com a caixa aberta.
- **Correção proposta:** Dono cria o usuario de teste e os segredos INTEGRATION_TEST_SUPABASE_URL/KEY em Settings -> Actions (documentar em docs/ci/SEGREDOS.md); depois um agente liga o teste no CI e escreve o spec E2E autenticado de round-trip com product_variant_id. Itens 35 e 51 JUNTADOS.

### `PENDENTE-DONO` · tamanho grande

~4,3 mil produtos ativos sem perfil de area de gravacao continuam sem plano de curadoria (produto nao cotavel).

- **Risco se ficar como está:** Mais da metade do catalogo ativo nao pode ser cotada com personalizacao: o vendedor abre o produto e o simulador nao oferece tecnica.

- **Evidência:** O dado vive no banco EXTERNO Promobrind, nao no canonico: information_schema do projeto doufsxqlfjyuvxuezpln nao tem nenhuma coluna '%print_area_tech%' (consulta retornou so public.packagings.print_area_width_cm/height_cm) e o acesso e por bridge (src/components/admin/products/sections/engraving/useEngravingWizard.ts:84 dbInvoke table:'print_area_techniques'). A contagem da auditoria (7984 ativos / 3613 com area) nao pude remedir.
- **Correção proposta:** Levantar a contagem atual via dbInvoke/crm-db-bridge (leitura), priorizar por giro e decidir: curadoria manual em lote, perfil padrao por categoria ou despublicar os sem area. Sem decisao do dono nao ha caminho de codigo.

## auth-rbac-seguranca

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

ARQUIVO: 69 linhas P1 (itens 26 a 94), nao 70 como o cabecalho da auditoria afirma — contei com awk na coluna de severidade. Confiei zero na coluna de status: a coluna "O que existe hoje" esta inteira omitida nesse documento publico ("detalhe no anexo privado entregue ao dono"), que nao esta no repo, portanto reverifiquei os 69 do zero no banco de producao (doufsxqlfjyuvxuezpln, somente leitura), no codigo de origin/main (82aaacf3) e no GitHub.

JA RESOLVIDOS (7), com a evidencia que fecha cada um — nao entraram na lista de pendentes:
- #71 zapp_catalog_stats: EXECUTE hoje so para postgres,service_role (routine_privileges). O REVOKE pegou.
- #50 trigger impedindo o usuario de mudar o proprio role/organization_id: trg_profiles_guard_privileged_columns existe em profiles e fn_profiles_guard_privileged_columns levanta RAISE EXCEPTION ... ERRCODE 42501 quando current_user e authenticated/anon. (Os grants de coluna UPDATE em role/organization_id para authenticated continuam, mas o trigger barra — escalada bloqueada.)
- #49 trigger de guarda de aprovacao do mockup: trg_gm_guard_approval em generated_mockups (pg_trigger).
- #29 RLS em quotes/mockups/magic_up: 24 tabelas desses prefixos, todas com relrowsecurity=true e policies (quotes:4, generated_mockups:4, magic_up_*:1-4, mockup_*:1-5). Nenhuma tabela de public sem RLS.
- #75 SIMULATION_BYPASS_KEY contornando auth em cnpj-lookup: o bypass foi removido — supabase/functions/cnpj-lookup/index.ts:28-34 chama authenticateRequest e, no catch, apenas loga simulation_key_configured e retorna authErrorResponse. Resta so a confirmacao da rotacao/remocao do segredo no cofre (acao do dono, risco baixo, nao listei).
- #61 bypass do SSOT de credenciais: quote-sync-promo-champions e receive-crm-callback usam resolveCredential/invalidateCredentialCache (index.test.ts:367, index.ts:66 com 503 service_misconfigured quando ausente).
- #79 "audit_log usada no codigo com 0 linhas": superado. Nao existe nenhum from('audit_log') no codigo; o app escreve em admin_audit_log, que tem 21.108 linhas. A trilha de auditoria app-level funciona.

PENDENTES: 62 no total; relatei os 25 de maior risco. Os 37 que ficaram de fora, agrupados (todos conferidos, nenhum corte silencioso):
(a) NAO-VERIFICAVEL por falta de acesso — o proxy desta sessao bloqueia os endpoints de admin do GitHub e nao ha acesso a Management API/painel Supabase, Vercel ou Cloudflare: #35 (auto-aprovacao no environment Production: gh api repos/.../environments => HTTP 403 "not permitted through this proxy"), #58 (~25 alertas CodeQL HIGH: code-scanning/alerts => 403 "Resource not accessible by integration"), #76 (secret scanning validity checks: gh api repos/... devolve security_and_analysis: null), #89 (env vars da Vercel), #90 (CF_ORIGIN_SECRET + Transform Rule do Cloudflare), #91 (config de Auth: rate limit, JWT, sessao, HIBP, redirect URLs), #92 (inventario de segredos de edge em cofre externo). Para fechar esses 7 o dono precisa abrir o painel ou liberar a Management API.
(b) PENDENTE-DONO, rotacao de chave/credencial — nao ha como provar rotacao por SQL ou codigo: #44 (service_role vazada no historico do Git + chave de IA), #45 (higgsfield_creds em mcp_kv: SQL mostra updated_at=2026-06-16 21:21:57+00, ou seja 5 meses sem troca), #93 (PATs de ex-colaboradores), #94 (PAT de maio).
(c) PENDENTE-DECISAO / revisao humana, sem entregavel de codigo claro: #26 (13 endurecimentos de REVOKE: hoje 9 funcoes SECDEF com EXECUTE para anon e 1 para PUBLIC — o trabalho esta coberto pelo item agregado de SECURITY DEFINER que relatei), #27 (inventario do blast radius dos conectores MCP), #34 (auditoria retroativa de abuso nas 4 RPCs authenticated), #41 (mover enforcement de login para Auth Hook — grep por auth_hook/custom_access_token em supabase/ e docs/SUPABASE_PANEL_CONFIG.md: zero ocorrencia), #46 e #62 (juntei num unico item do ruleset), #47 (schema net.* com U para PUBLIC/anon/authenticated em pg_namespace.nspacl — exige supabase_admin, defesa em profundidade), #65 (matriz de grants/RLS por papel em ambiente clonado), #74 (revisao humana de rotinas privilegiadas/enums/extensoes), #38 ja relatado.
(d) Pendentes reais de menor risco que nao couberam no limite de 25: #28 entrou; ficaram #30 (entrou), #32 (19 FKs para auth.users com ON DELETE NO ACTION — confirmado por pg_constraint.confdeltype='a'; trava exclusao de conta, mesma familia do #36 que relatei), #37/#60 (buckets avatars e mockup-assets ainda PUBLIC em storage.buckets; art-files e component-media ja estao privados — parcialmente resolvido), #43 (nao existe nenhuma tabela de consentimento em public: information_schema => none; revogacao de consentimento LGPD nao existe), #51 (sem teste de contrato provider-habilitado x botao exibido; juntei a evidencia no item do SSO), #54 e #66 (11 migrations pre-baseline + revogacao seletiva: confirmei que 4 das versoes citadas nao estao em schema_migrations — os dois casos de impacto real, 20260916200000 e 20261111222500, relatei separadamente), #55 (persistencia de arquivos: 16 usos de createSignedUrl no front, sem separacao original x preview nem autorizacao por org), #57 (log-safety/redacao de PII usada em 15 das 113 edge functions), #63 entrou, #64 entrou, #67 (modelo de roles duplicado: rankOf existe so em supabase/functions/_shared/authorize.ts:183-197, enquanto _shared/auth.ts:61-116 mantem logica propria de userRoles/requireRole com o historico 'agente' x 'vendedor'), #78 (supabase/migrations/20260920120000_fix_handle_new_user_missing_profiles_user_id.sql — a migration rejeitada — segue no repo; nao esta aplicada em schema_migrations, entao nao causa dano hoje, mas um reapply a aplicaria), #82 (bulk-random-passwords: audita o apply em admin_audit_log na linha ~209, nao audita dry_run e nao exige AAL2/step-up — zero ocorrencia de 'aal' no arquivo), #86 entrou, #87 entrou, #88 entrou.

OBSERVACAO DE DEPENDENCIA: varios itens de step-up/AAL2 (#82, parte do #33) dependem do OTP de step-up, que esta quebrado (item 1 da lista). Consertar o OTP primeiro, senao exigir AAL2 em mais lugares trava o dono fora das proprias operacoes administrativas.

LIMITE DE EVIDENCIA: nao abri o app em runtime nem rodei a suite de testes; tudo acima e leitura de codigo em origin/main, catalogo e dados de producao, e API do GitHub. Nao houve nenhuma escrita (sem commit, PR, DDL ou UPDATE/INSERT/DELETE).

</details>

### `PENDENTE-CODIGO` · tamanho grande

A auditoria das funções e views SECURITY DEFINER nunca fecha e o escopo não diminui (junta os itens 59 e 72)

- **Risco se ficar como está:** Cada função SECDEF aberta a authenticated/anon é um caminho para ler ou gravar dado fora do escopo do papel, ignorando a RLS. 115 caminhos sem veredito registrado.

- **Evidência:** SQL: 115 funções SECURITY DEFINER em public executáveis por authenticated (a auditoria registrava 121 e um delta 94->113 — continua na mesma ordem de grandeza); 16 views em public sem security_invoker=true. Dessas, 9 funções SECDEF são executáveis por anon e 1 por PUBLIC.
- **Correção proposta:** Varredura função a função em pg_proc (as 115) e view a view (as 16) classificando em: precisa de SECDEF + grant justificado no manifesto do gate scripts/check-security-definer-acl.mjs, ou REVOKE/ALTER VIEW SET (security_invoker=true) por migration em supabase/migrations/. Entregar em lotes pequenos, começando pelas 9 expostas a anon.

### `PENDENTE-CODIGO` · tamanho medio · votos refutando: 0/2

Desativar um usuário não encerra as sessões dele: ele continua usando o sistema

- **Risco se ficar como está:** Funcionário desligado segue logado e operando (ver preços, orçamentos, clientes) até o token expirar, mesmo depois de o admin marcá-lo como inativo.

- **Evidência:** src/components/admin/users/useUserManagement.ts:177-199 ao salvar o formulário só faz update de {full_name, email, is_active} no profile; não chama revoke_sessions nem ban. A edge supabase/functions/manage-users/index.ts tem a action 'revoke_sessions' (:56, :294) mas ela exige papel dev + claim aal=aal2 (:297) e não é acionada pelo fluxo de desativar; não há nenhuma referência a ban_duration em todo o repo.
- **Correção proposta:** Em src/components/admin/users/useUserManagement.ts, ao gravar is_active=false disparar a action 'revoke_sessions' de manage-users; em supabase/functions/manage-users/index.ts adicionar admin.auth.admin.updateUserById(id, { ban_duration }) na mesma action e rebaixar o requisito de aal2 para o caso de desativação (ou pedir step-up — ver item do OTP, hoje quebrado).

### `PENDENTE-CODIGO` · tamanho pequeno · votos refutando: 0/2

Recibos de entrega podem ser enviados e sobrescritos por qualquer usuário logado, e ninguém consegue lê-los de volta

- **Risco se ficar como está:** Hoje o comprovante de entrega sobe mas não aparece em nenhuma tela (leitura negada), e qualquer usuário logado pode sobrescrever o recibo de outro cliente — prova de entrega adulterável.

- **Evidência:** SQL pg_policies schema='storage', table='objects': 'recibos_authenticated_write' (INSERT/authenticated) with_check = (bucket_id='recibos-entrega') e 'recibos_authenticated_update' (UPDATE/authenticated) qual/with_check = (bucket_id='recibos-entrega') — nenhum filtro de owner/pasta. Nenhuma policy de SELECT cita 'recibos-entrega' (listei todas as SELECT/ALL de storage.objects; as policies 'Admins can list protected buckets' e 'Service role full access protected buckets' cobrem só supplier-logos, product-videos, personalization-images, component-media). Bucket é privado (storage.buckets: recibos-entrega:priv), logo sem SELECT não há leitura.
- **Correção proposta:** Migration nova em supabase/migrations/ (aplicada por db-apply-migration.yml): (a) criar policy SELECT 'recibos_authenticated_read' no bucket recibos-entrega restrita a (storage.foldername(name))[1] = auth.uid()::text OR is_supervisor_or_above(auth.uid()); (b) recriar recibos_authenticated_write/recibos_authenticated_update com o mesmo filtro de pasta/owner.

### `PENDENTE-CODIGO` · tamanho pequeno · votos refutando: 1/1

Visitante não logado lê links de aprovação de mockup já expirados

- **Risco se ficar como está:** Link de aprovação enviado a um cliente continua valendo depois do prazo: arte e dados do orçamento seguem acessíveis por quem tiver o link antigo.

- **Evidência:** SQL pg_policies public.mockup_approval_links: 'mal_public_select_active' (SELECT/anon) qual = (is_active = true) — não checa expires_at, embora a coluna expires_at exista (information_schema.columns). A migration supabase/migrations/20261008230000_restringir_anon_mockup_approval_links.sql existe no repo mas a versão 20261008230000 não está em supabase_migrations.schema_migrations.
- **Correção proposta:** Migration nova forward-only recriando mal_public_select_active com (is_active = true AND expires_at > now()), aplicada por db-apply-migration.yml; marcar 20261008230000 como obsoleta.

### `PENDENTE-CODIGO` · tamanho medio

Testes de autenticação prometidos não existem: 7 esqueletos vazios, 1 teste desligado e nenhuma suíte de isolamento entre contas (junta os itens 48, 53 e 85)

- **Risco se ficar como está:** Nenhuma rede de proteção: uma regressão de RLS ou de papel entra na produção sem teste vermelho — foi exatamente assim que os 72 perfis sem organização passaram.

- **Evidência:** tests/p0/auth-recovery.test.ts: 7 ocorrências de it.todo (grep -c => 7, nenhum corpo). tests/contexts/AuthContext.test.tsx:149: it.skip('authenticates and loads admin role'). Em tests/contracts/ e tests/integration/ o único teste de isolamento é demo-data-isolation.contract.test.ts — não existe suíte 2x2 (dois usuários x duas organizações).
- **Correção proposta:** Escrever os 7 casos de recuperação em tests/p0/auth-recovery.test.ts; reativar tests/contexts/AuthContext.test.tsx:149 (papel admin -> permissões); criar tests/contracts/org-isolation-2x2.contract.test.ts com 2 usuários em 2 organizações provando que nenhum lê dado do outro em quotes, custom_kits, orders e profiles.

### `PENDENTE-CODIGO` · tamanho medio · votos refutando: 0/2

O OTP de step-up (confirmação em 2 passos para operações privilegiadas) nunca chega no e-mail, e o sistema diz que enviou

- **Risco se ficar como está:** Ninguém consegue concluir operação que exige step-up (emitir chave MCP, promover papel, reset de senha em massa): o código pede o OTP, o e-mail nunca sai e o painel registra 'enviado'. O usuário fica travado sem mensagem de erro.

- **Evidência:** supabase/functions/step-up-verify/index.ts:204-211 invoca send-transactional-email com {templateName:'step-up-otp', recipientEmail, templateData}; o contrato aceito é supabase/functions/_shared/contracts/schemas/send-transactional-email.ts:16-21 {event_type: enum('quote_sent','quote_approved','quote_rejected','order_created'), recipient_email} -> parseContract rejeita com 400. O catch em :212 só pega exceção lançada; functions.invoke devolve {error} sem lançar, então emailDispatched fica true e o audit grava event_type='requested', email_dispatched:true. SQL: select name from notification_templates where name ilike '%step%' => 0 linhas; o template 'step-up-otp' não existe em produção.
- **Correção proposta:** Em supabase/functions/step-up-verify/index.ts: (a) checar o {error} devolvido por admin.functions.invoke e marcar emailDispatched=false + retornar 503 quando falhar; (b) alinhar o payload ao contrato — criar o evento 'step_up_otp' em supabase/functions/_shared/contracts/schemas/send-transactional-email.ts e o case correspondente em buildEmailContent() (supabase/functions/send-transactional-email/index.ts:30-57). Deploy pelo workflow deploy-edge-functions.yml.

### `PENDENTE-CODIGO` · tamanho pequeno

A revogação automática de chave MCP ao perder o papel não está agendada: a função existe, o gatilho não

- **Risco se ficar como está:** No dia em que a primeira chave MCP FULL for emitida, perder o papel não revoga a chave: o ex-dev segue com acesso total pela API. Hoje não dói porque há 0 chaves.

- **Evidência:** SQL pg_proc: existem auto_revoke_orphan_full_keys, trg_auto_revoke_mcp_on_role_loss e fn_auto_revoke_secdef_public_execute. Mas pg_trigger (não internos) em public.user_roles traz só trg_ensure_seller_discount_limit, trg_user_roles_audit, user_roles_sync_profile_role — nenhum gatilho de revogação; e em cron.job (147 jobs) o único job com 'revoke' no nome é revoke-truncate-daily/'5 0 * * *'. Risco atenuado hoje: select count(*) from mcp_api_keys => 0.
- **Correção proposta:** Migration em supabase/migrations/ criando o trigger AFTER DELETE/UPDATE em public.user_roles que chama trg_auto_revoke_mcp_on_role_loss, e/ou um cron.job diário chamando auto_revoke_orphan_full_keys; aplicar por db-apply-migration.yml. Toda DDL de cron.job nasce como migration (AGENTS.md).

### `PENDENTE-CODIGO` · tamanho pequeno · votos refutando: 0/2

Geo-blocking (bloqueio por país) nunca carrega a configuração: a tela abre vazia e o erro é engolido

- **Risco se ficar como está:** O admin abre a tela de bloqueio geográfico, vê os campos em branco/default, salva e acredita que configurou. A proteção por país simplesmente não existe e nada avisa.

- **Evidência:** src/hooks/admin/useGeoBlocking.ts:67-71 faz select('id, setting_key, setting_value') em security_settings; SQL: columns de public.security_settings = created_at,description,setting_key,setting_value,updated_at,updated_by — não existe coluna 'id' (erro 42703). Além disso a linha nem existe: select setting_value from security_settings where setting_key='geo_blocking' => MISSING, e select count(*) from geo_allowed_countries => 0. settingsRes.error nunca é checado (só countriesRes.error em :74).
- **Correção proposta:** src/hooks/admin/useGeoBlocking.ts: trocar o select para 'setting_key, setting_value', checar settingsRes.error e exibir erro na UI; usar maybeSingle() em vez de single(); semear a linha geo_blocking em security_settings via migration. untypedFrom() está driblando a checagem de tipos de src/integrations/supabase/types.ts — considerar tipar.

### `PENDENTE-CODIGO` · tamanho pequeno · votos refutando: 0/2

Excluir um usuário que tem carrinho falha; a correção está no repo e nunca foi aplicada

- **Risco se ficar como está:** O admin tenta excluir uma conta e recebe erro de permissão sem explicação; a conta fica no sistema.

- **Evidência:** SQL: select proname, prosecdef from pg_proc where proname='touch_seller_cart_on_item_change' => secdef=false. supabase/migrations/20261111222500_fix_touch_seller_cart_secdef.sql existe no repo, mas a versão 20261111222500 não está em supabase_migrations.schema_migrations (consultei as versões 20260916200000, 20261111222500, 20260920120000, 20261008230000, 20261119103000, 20261201060003: só as duas últimas constam).
- **Correção proposta:** Reemitir a migration como versão nova forward-only em supabase/migrations/ e aplicar por db-apply-migration.yml; registrar no ledger.

### `PENDENTE-CODIGO` · tamanho medio · votos refutando: 0/2

2FA e detecção de novo dispositivo não funcionam para ninguém: zero registros em produção

- **Risco se ficar como está:** O dono acredita que tem 2FA e alerta de dispositivo novo; na prática nenhum usuário tem 2FA configurado e nenhum login novo gera alerta.

- **Evidência:** SQL: count(*) from user_2fa_settings => 0; count(*) from user_known_devices => 0 (há 50.407 linhas em login_attempts, logo há logins acontecendo). anon tem INSERT/UPDATE/DELETE em user_known_devices (information_schema.role_table_grants), o que indica grant largo e não uso. A edge verify-2fa-token não tem chamador no front.
- **Correção proposta:** Instrumentar o fluxo: no primeiro login de cada usuário, gravar em user_known_devices (chamada no fluxo de src/contexts/AuthContext.tsx ou edge dedicada) e tratar o erro em vez de engolir; ligar a tela de configuração de 2FA à edge verify-2fa-token. Antes de codar, confirmar com logs (query_logs) se o insert está falhando por RLS ou se a chamada nunca acontece.

### `PENDENTE-CODIGO` · tamanho medio · votos refutando: 0/2

Colaboradores de kit não conseguem abrir o kit compartilhado

- **Risco se ficar como está:** O usuário convida um colega para o kit, o convite é gravado e o colega abre a tela vazia: o compartilhamento não entrega nada.

- **Evidência:** SQL: existem as tabelas kit_collaborators e kit_share_tokens; as policies de public.custom_kits são apenas ck_select_own_or_coord/SELECT, ck_insert_self/INSERT, ck_update_own_or_coord/UPDATE, ck_delete_own_or_coord/DELETE — nenhuma referencia kit_collaborators. No front existem src/components/kit-builder/KitCollaborationDialog.tsx e src/hooks/kit-builder/useKitCollaboration.ts.
- **Correção proposta:** Migration em supabase/migrations/ ampliando ck_select_own_or_coord (e uma policy de UPDATE em modo leitura/edição) com EXISTS em kit_collaborators para o auth.uid(); depois montar o painel de permissões no editor e o modo somente-leitura em KitCollaborationDialog.tsx.

### `PENDENTE-CODIGO` · tamanho pequeno

Funções do Kit Maker executáveis por visitante não logado

- **Risco se ficar como está:** Qualquer pessoa na internet chama o cálculo de dimensões/encaixe do kit direto na API, consumindo o banco e expondo regra de negócio.

- **Evidência:** SQL information_schema.routine_privileges: fn_calculate_kit_dimensions com EXECUTE para authenticated, anon e PUBLIC; fn_check_item_fits com EXECUTE para anon e authenticated.
- **Correção proposta:** Migration em supabase/migrations/ com REVOKE EXECUTE ON FUNCTION fn_calculate_kit_dimensions, fn_check_item_fits FROM PUBLIC, anon (manter authenticated), aplicada por db-apply-migration.yml. Se o montador de kit tem versão pública, documentar a exceção no manifesto do gate scripts/check-security-definer-acl.mjs.

### `PENDENTE-CODIGO` · tamanho pequeno · votos refutando: 0/2

A chave service_role de produção é injetada num job que roda em pull_request

- **Risco se ficar como está:** Um PR malicioso ou um script comprometido no CI vaza a chave que dá acesso total ao banco de produção, sem passar por nenhuma aprovação.

- **Evidência:** .github/workflows/ci.yml:3-6 dispara em push e pull_request; :120-124 o step '🔐 SECURITY DEFINER ACL gate' recebe env SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }} e roda node scripts/check-security-definer-acl.mjs. Combinado com o ruleset da main (gh api repos/adm01-debug/Promo_Gifts_V4/rulesets/16764622: required_approving_review_count=0), qualquer PR de branch do repo roda esse job com a chave de acesso total ao banco.
- **Correção proposta:** Em .github/workflows/ci.yml, condicionar o step a github.event_name != 'pull_request' (mover o gate para o cron/push de deploy-gates.yml), ou criar uma role Postgres somente-leitura dedicada e usar um secret SUPABASE_RO_KEY no lugar do service_role. Governança: .github/** só por PR (AGENTS.md Git 10/Git 7).

### `PENDENTE-CODIGO` · tamanho grande

Credenciais de fornecedores seguem em coluna de texto, sem Vault

- **Risco se ficar como está:** Um vazamento de backup ou de service_role entrega as chaves de todos os fornecedores em texto claro, e não há rotação por fornecedor.

- **Evidência:** SQL: colunas de public.integration_credentials = created_at,created_by,credential_type,description,expires_at,id,is_active,length,masked_suffix,metadata,notes,provider,secret_name,secret_value,updated_at,updated_by — secret_value é coluna comum, não há referência a vault. Mitigação já feita: authenticated tem apenas INSERT,UPDATE,DELETE (sem SELECT) em information_schema.table_privileges.
- **Correção proposta:** Fase 1: migration adicionando secret_vault_id (uuid de vault.secrets) + backfill; trocar a leitura em supabase/functions/_shared/credentials.ts (resolveCredential) para o Vault; fase 2: migration de DROP COLUMN secret_value. Tudo por db-apply-migration.yml.

### `PENDENTE-CODIGO` · tamanho grande

O papel anon (visitante não logado) tem INSERT/UPDATE/DELETE em tabelas de negócio, incluindo orders, organization_members e permissions

- **Risco se ficar como está:** Uma policy mal escrita (ou removida por engano) numa dessas tabelas vira escrita anônima direta em pedidos, membros de organização e permissões. Hoje só a RLS separa o visitante do banco.

- **Evidência:** SQL information_schema.role_table_grants where grantee='anon' and table_schema='public' => 400 grants; os de escrita incluem orders, order_items, organization_members, user_organizations, permissions, notifications, mockup_credits, user_known_devices, edge_rate_limits (lista completa na consulta). RLS está ativa em todas as tabelas de public (pg_class.relrowsecurity: 0 tabelas sem RLS), o que é a única barreira hoje.
- **Correção proposta:** Inventariar o uso real de anon (rotas públicas: catálogo, revista, links de aprovação) e emitir migration de REVOKE seletivo em supabase/migrations/, mantendo SELECT só nas views/tabelas públicas. O gate scripts/check-security-definer-acl.mjs pode ser estendido para travar grant novo de escrita a anon.

### `PENDENTE-CODIGO` · tamanho medio

A matriz RBAC_ROUTES não tem gate de CI e pode divergir das rotas reais sem ninguém notar

- **Risco se ficar como está:** Uma rota nova entra sem papel definido (ou cai no default) e usuário vê tela que não deveria; a tela de auditoria de RBAC mostra um retrato errado.

- **Evidência:** src/lib/rbac/route-matrix.ts:40 define RBAC_ROUTES e :488 exporta findInconsistencies(); os únicos consumidores são src/pages/admin/AdminRbacRoutesPage.tsx:63-64 (uma tela de admin). Nenhum arquivo em tests/, e2e/ ou scripts/ importa route-matrix ou RBAC_ROUTES — não há gate comparando a matriz às rotas reais.
- **Correção proposta:** Criar tests/rbac/route-matrix.contract.test.ts comparando RBAC_ROUTES às rotas realmente registradas no router (src/App.tsx / arquivos de rotas), falhando em rota fantasma e em rota real ausente; pendurar no job de testes de .github/workflows/ci.yml e remover/acrescentar as entradas que o teste apontar.

### `PENDENTE-CODIGO` · tamanho pequeno

submit_quote_response continua executável por anon mesmo com as rotas públicas de orçamento descontinuadas

- **Risco se ficar como está:** Visitante não logado grava resposta em orçamento de cliente — fraude de proposta sem nenhuma autenticação.

- **Evidência:** SQL information_schema.routine_privileges: submit_quote_response => EXECUTE para service_role, anon, postgres. A irmã get_quote_token_by_value já está limpa (service_role, postgres), o que mostra que a revogação foi feita só pela metade.
- **Correção proposta:** Migration em supabase/migrations/ com REVOKE EXECUTE ON FUNCTION submit_quote_response FROM anon (ou DROP, se a rota pública foi descontinuada de vez), aplicada por db-apply-migration.yml.

### `PENDENTE-CODIGO` · tamanho pequeno · votos refutando: 0/2

fn_super_filtro continua executável por PUBLIC e anon; a migration que revoga existe no repo mas nunca foi aplicada

- **Risco se ficar como está:** Visitante não logado pode executar a função de filtro do catálogo direto na API, varrendo dados e carga do banco sem autenticação.

- **Evidência:** SQL information_schema.routine_privileges: fn_super_filtro EXECUTE concedido a PUBLIC,anon,authenticated,postgres,service_role. supabase_migrations.schema_migrations não contém a versão 20260916200000, embora supabase/migrations/20260916200000_e17_revoke_public_fn_super_filtro.sql exista no repo. Contagem geral: 1 função SECURITY DEFINER em public com EXECUTE para PUBLIC e 9 para anon.
- **Correção proposta:** Reemitir o REVOKE como migration nova forward-only (supabase/migrations/<nova>_revoke_public_fn_super_filtro.sql) e aplicar pelo workflow db-apply-migration.yml; marcar 20260916200000 como obsoleta no ledger de migrations.

### `PENDENTE-DECISAO` · tamanho pequeno

Colunas internas (NCM e id do Bitrix) expostas a visitante não logado na view pública do catálogo

- **Risco se ficar como está:** Concorrente lê a classificação fiscal e o id interno de cada produto direto na API pública, e dá para mapear o ERP por trás.

- **Evidência:** SQL information_schema.columns em public.v_products_public: bitrix_images_synced_at, bitrix_product_id, ncm_code, ncm_id — a view é a fonte do catálogo público.
- **Correção proposta:** Pergunta ao dono: código NCM e id do Bitrix podem aparecer para quem não está logado? Se não: migration recriando v_products_public sem essas 4 colunas (verificando antes quem as consome em src/), aplicada por db-apply-migration.yml.

### `PENDENTE-DECISAO` · tamanho pequeno

A main pode ser mergeada sem nenhuma aprovação e o CodeQL não bloqueia (junta os itens 46 e 62 da auditoria)

- **Risco se ficar como está:** Hoje qualquer merge entra na produção com um único check verde; vulnerabilidade apontada pelo CodeQL não impede o deploy.

- **Evidência:** gh api repos/adm01-debug/Promo_Gifts_V4/rulesets/16764622: regra pull_request com required_approving_review_count=0 e require_last_push_approval=false; regra required_status_checks com apenas [{context:'Gate Final - Deploy Ready'}]. Já .github/required-checks.json lista também 'Analyze (javascript-typescript)' (codeql.yml) e 'Gate E23 - Secret Scan (gitleaks)' como obrigatórios — ou seja, o SSOT do repo e o ruleset ativo divergem.
- **Correção proposta:** Pergunta ao dono: PR na main passa a exigir 1 aprovação (o que freia o fluxo de agentes que mergeiam sozinhos, AGENTS.md Git 6), ou o SAST fica declarado como advisory? Dependendo da resposta: ajustar o ruleset 16764622 (approvals e/ou acrescentar os 2 contexts) ou corrigir .github/required-checks.json para refletir a realidade.

### `PENDENTE-DECISAO` · tamanho medio

A hierarquia de papéis coordenador < supervisor < admin < dev nunca foi implementada e os helpers prometidos não existem

- **Risco se ficar como está:** Não há nível intermediário: quem precisa aprovar/coordenar recebe permissão de supervisor cheia, ou fica sem permissão nenhuma.

- **Evidência:** SQL: select proname from pg_proc where proname in ('is_coordinator_or_above','is_dev_strict') => NONE (nenhuma das duas existe). As policies em produção usam is_supervisor_or_above/is_admin_or_above (ex.: pg_policies 'Only admins can manage supplier logos', 'quarantine_select_admin_or_service').
- **Correção proposta:** Pergunta ao dono: o 'coordenador' existe como papel de verdade, e o que ele pode fazer que o vendedor não pode? Com a resposta: migration criando is_coordinator_or_above/is_dev_strict + revisão das policies que hoje usam is_supervisor_or_above, e alinhar src/lib/rbac/route-matrix.ts.

### `PENDENTE-DECISAO` · tamanho medio

72 dos 86 perfis não têm vínculo com organização nenhuma

- **Risco se ficar como está:** Qualquer tela ou policy que filtra por organização entrega lista vazia (ou vaza tudo) para 84% dos usuários — isolamento entre contas não é confiável.

- **Evidência:** SQL: count(*) from profiles => 86; count de profiles sem linha em user_organizations => 72; count(*) from organization_members => 18.
- **Correção proposta:** Pergunta ao dono: cada um desses 72 usuários pertence a qual organização (ou todos à organização principal)? Com a resposta, migration de backfill em supabase/migrations/ preenchendo user_organizations + organization_members, aplicada por db-apply-migration.yml.

### `PENDENTE-DONO` · tamanho pequeno

Login com Google nunca foi ativado em produção, mas o botão está na tela

- **Risco se ficar como está:** O usuário clica em 'Entrar com Google' e recebe erro do provedor. Parece sistema quebrado na primeira tela.

- **Evidência:** SQL: select count(*) from auth.identities where provider='google' => 0. O front já tem src/components/auth/SocialLoginButtons.tsx e src/services/authService.ts com signInWithOAuth, mais testes em src/services/__tests__/authService.oauth.test.ts. Não existe teste de contrato ligando provider habilitado ao botão exibido (item 51 da auditoria).
- **Correção proposta:** Dono: habilitar o provider Google no painel Supabase (Auth > Providers) e criar o OAuth client no Google Cloud Console com as redirect URLs do projeto. Depois: reativar os specs de Google OAuth e criar um teste de contrato que leia a config de Auth e esconda o botão quando o provider estiver desligado.

## mockup-magicup-ia

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi os 18 de 18 itens P1 do arquivo (a contagem do cabeçalho confere: `awk` na coluna de severidade devolve exatamente 18). Nenhum está 100% resolvido, por isso ja_resolvidos = 0 — mas vários encolheram e isso muda o esforço: (a) item 3 (soft delete) virou mudança de uma linha: a coluna generated_mockups.deleted_at JÁ existe no banco e src/hooks/mockup/useClientMockups.ts:58-59,124 já filtra a lixeira — falta só o write em mockupGenerationService.ts:488; (b) item 5 já está feito no estúdio de mockup (mockupGenerationService.ts:393,397 + generate-mockup/index.ts:508-531) e falta apenas no Magic Up; (c) item 11 só depende da execução autorizada — a matriz de erros 401/403/429 já existe em tests/edge-functions/integration/generate-mockup.test.ts; (d) item 18 já avisa quando o PRODUTO não tem medidas (kitMockupDimensions.ts:85-105) e já manda o tamanho real do logo em cm — falta a posição/limite por ÁREA; (e) item 1 já gera o PDF com nome do produto e técnica (ShareMenu.tsx:71-89), mas só para download local. Junções: o item 11 do arquivo está dentro do item de staging (mesmo bloqueio, dito no texto); do item 12 do arquivo separei E-4 como item de código e as decisões como item de decisão, e seus E-8 e E-7 foram absorvidos pelos itens de fila de lote e de idempotência (mesma evidência, mesmas linhas). Relato 18 entradas para os 18 itens, sem corte. Um achado que a auditoria não registrava e é pior do que ela dizia: a tabela xbz_image_import_staging que a edge xbz-image-uploader consulta NÃO existe no banco de produção, então aquela edge falharia mesmo se fosse implementada. Não consegui verificar duas coisas por serem fora do repo/banco: se as edges mockup-assistant e generate-ad-image estão de fato deployadas no projeto (não usei list_edge_functions para não extrapolar o escopo de leitura pedido — o indício de que o Matheus nunca rodou é ai_usage_logs = 0), e a policy de storage.objects que a migration 20261008230000 remove (não consta do dump público citado no MIGRATIONS_SYNC_LOG). Nenhuma escrita foi feita: só SELECT via MCP e leitura de git show origin/main.

</details>

### `PENDENTE-CODIGO` · tamanho medio

Mockups continuam sendo gravados no bucket público mockup-assets, sem isolamento por usuário.

- **Risco se ficar como está:** Artes e logos de clientes ficam acessíveis a quem tiver (ou adivinhar) o caminho, sem login.

- **Evidência:** SQL: select id, public from storage.buckets -> mockup-assets public=true; não existem buckets mockup-private nem magic-up-private. supabase/functions/generate-mockup/index.ts:528-531 faz upload em .from("mockup-assets"); src/hooks/mockup/mockupGenerationService.ts:498 e :508 ainda tratam o caminho /storage/v1/object/public/mockup-assets/.
- **Correção proposta:** Criar o bucket mockup-private (public=false) com policy de storage.objects por prefixo <uid>/; apontar o upload da edge (generate-mockup/index.ts:528) e as leituras/limpezas em mockupGenerationService.ts:495-513 para ele; migrar os objetos existentes.

### `PENDENTE-CODIGO` · tamanho grande

O worker de galeria de imagens XBZ nunca foi implementado — a edge é um esqueleto e a tabela que ela consulta não existe.

- **Risco se ficar como está:** As ~17.700 imagens de produto descobertas no site da XBZ nunca entram no catálogo: esses produtos continuam sem foto para o cliente final.

- **Evidência:** supabase/functions/xbz-image-uploader/index.ts:11 'TODO: implementar a lógica de upload', :57-58 'TODO ... Por ora retorna contagem de pendentes sem processar', :61 message 'not_implemented', processed: 0. SQL: a tabela xbz_image_import_staging que a edge consulta NÃO existe ('relation does not exist'), embora as funções complete_xbz_image_import / insert_xbz_image_staging / fn_import_xbz_image existam em pg_proc; em cron.job há xbz-site-scrape, xbz-stock-sync e xbz-enrich-gold-extractors, mas nenhum job de xbz-image-uploader (o comentário :2 anuncia um que não existe).
- **Correção proposta:** Migration criando xbz_image_import_staging (compatível com insert_xbz_image_staging/complete_xbz_image_import) + o job em cron.job; implementar em supabase/functions/xbz-image-uploader/index.ts o upload para Cloudflare Images e a chamada a complete_xbz_image_import; secret XBZ_IMAGE_UPLOADER_CRON_SECRET no vault e na allowlist de get_edge_function_secret. Antes de construir, vale confirmar com o dono se a galeria XBZ ainda é desejada — nada no banco indica que a importação começou.

### `PENDENTE-CODIGO` · tamanho medio

O Magic Up grava a imagem gerada em base64 dentro da tabela em vez de subir para storage.

- **Risco se ficar como está:** Cada imagem incha a tabela em megabytes de texto, o histórico do Magic Up fica lento/quebra ao crescer, e a imagem do cliente vive dentro do banco sem controle de acesso por arquivo.

- **Evidência:** src/hooks/intelligence/useMagicUpGeneration.ts:223 generated_image_url: data.imageUrl (o que a edge devolve é data:image/...;base64). SQL: select count(*) from magic_up_generations -> 1; select count(*) where generated_image_url like 'data:%' -> 1 (100% das linhas em base64). Não existe bucket magic-up-private em storage.buckets.
- **Correção proposta:** Criar bucket magic-up-private (public=false, prefixo <uid>/); em supabase/functions/generate-ad-image/index.ts subir o PNG e devolver o caminho; em useMagicUpGeneration.ts:223 gravar o caminho e resolver URL assinada na leitura (:543 imageUrl: item.generated_image_url). Backfill da linha existente.

### `PENDENTE-CODIGO` · tamanho medio

Pontos restantes do mockup ainda montam URL pública (getPublicUrl) em vez de caminho + URL assinada.

- **Risco se ficar como está:** Mesmo depois de o bucket virar privado, essas duas chamadas devolvem uma URL que não abre, e a aprovação do mockup passa a mostrar imagem quebrada ao cliente.

- **Evidência:** supabase/functions/generate-mockup/index.ts:542 supabase.storage.from("mockup-assets").getPublicUrl(filePath); src/components/mockup/approval/OffscreenLayoutCapture.tsx:135 supabase.storage.from('mockup-assets').getPublicUrl(storagePath).
- **Correção proposta:** Gravar o caminho (não a URL) em generated_mockups.mockup_url e resolver a URL assinada na leitura (src/hooks/mockup/useClientMockups.ts já devolve o caminho); trocar os dois getPublicUrl por createSignedUrl. É o par do item do bucket privado — fazer os dois no mesmo PR evita um estado intermediário quebrado.

### `PENDENTE-CODIGO` · tamanho pequeno

Quando a FK de produto falha, o mockup é salvo com product_id nulo em silêncio só para não dar erro.

- **Risco se ficar como está:** O mockup entra no histórico desconectado do produto: não aparece ao filtrar por produto e não dá para rastrear de qual item ele é — e o vendedor nunca é avisado de que salvou pela metade.

- **Evidência:** src/hooks/mockup/mockupGenerationService.ts:270-281 — no erro 23503 faz .insert({ ...insertPayload, product_id: null }) e, se der certo, devolve o id sem nenhum toast de estado parcial (o toast de :283 só aparece se o retry também falhar). SQL: generated_mockups tem 1 linha e 0 com product_id null, então o caminho existe mas ainda não sujou dados em produção.
- **Correção proposta:** Em mockupGenerationService.ts:270-281: investigar a causa raiz (o safeProductId vem de um id de kit/componente que não está em products) e enviar o id correto; enquanto isso, se o retry com null for mantido, emitir toast de estado parcial ('mockup salvo sem vínculo com o produto') e registrar o motivo no payload para o histórico poder mostrar o aviso.

### `PENDENTE-CODIGO` · tamanho medio

A prévia de mockup do Kit Maker coloca a arte sempre no centro (50,50) e ignora a área de impressão real do componente.

- **Risco se ficar como está:** O mockup que o vendedor manda ao cliente mostra a logo no meio do produto, no tamanho que ele digitou, mesmo quando a área real de gravação é menor ou fica em outro lugar (lateral, alça, tampa). O cliente aprova uma arte que a fábrica não consegue produzir.

- **Evidência:** src/components/kit-builder/kitMockupDimensions.ts:75-76 positionX: 50 / positionY: 50 fixos para todos os casos; `grep maxWidth|max_width` no arquivo -> 0. supabase/functions/generate-mockup/geometry.ts só expõe hasProductDimensions/checkProductDimensions/cmParaPx/logoSizePx (linhas 67,89,134,171) — nada de posição ou limite de área. SQL: kit_component_print_areas tem 6099 linhas com location_code, location_name, max_width, max_height, shape, is_curved — geometria real existe e não é lida.
- **Correção proposta:** Em src/components/kit-builder/kitMockupDimensions.ts, buscar a área por location_code em kit_component_print_areas (ou na view v_kit_component_print_areas_public) e montar o payload com a posição/limites daquela área; em supabase/functions/generate-mockup/geometry.ts adicionar um clamp do logo a max_width/max_height (e tratar is_curved). O aviso de produto sem medidas já existe (kitMockupDimensions.ts:85-105, MISSING_DIMENSIONS_MESSAGE) — falta o aviso de ÁREA sem medidas.

### `PENDENTE-CODIGO` · tamanho medio

O assistente "Matheus" do mockup continua desligado da edge real: só devolve 4 dicas estáticas e uma mensagem de "em desenvolvimento".

- **Risco se ficar como está:** O vendedor abre o chat do "Matheus" dentro do estúdio de mockup, pergunta qualquer coisa e recebe "está em desenvolvimento" (ou 4 dicas genéricas que não olham o produto da tela). A IA prometida não existe para o usuário, embora a edge esteja paga e pronta.

- **Evidência:** src/components/ai/AIMockupAssistant.tsx:106-115 (QUICK_ACTION_TIPS estáticos), :119-121 ASSISTANT_UNAVAILABLE_MSG, :168 freeTextEnabled = import.meta.env.DEV, :189 setTimeout(...,500); `grep -n "invoke|fetch(|supabase"` no arquivo em origin/main -> 0 ocorrências. A edge existe e está pronta (supabase/functions/mockup-assistant/index.ts:1-40, contrato JWT/Zod/rate-limit/ai-router). SQL: select count(*) from ai_usage_logs where function_name like '%mockup%' -> 0 (a edge nunca foi chamada em produção).
- **Correção proposta:** Em src/components/ai/AIMockupAssistant.tsx: trocar postHonestReply/QUICK_ACTION_TIPS por invokeEdge('mockup-assistant', { body: { messages, productName, techniqueName, dimensoes }, timeoutMs: 30_000 }) via src/lib/edge/safeInvokeCall.ts; remover ASSISTANT_UNAVAILABLE_MSG, o setTimeout e o gate freeTextEnabled=DEV; tratar 401/422/429/502 com as mensagens que a própria edge já define (PROVIDER_ERROR_MESSAGE, QUOTA_ERROR_MESSAGE). Confirmar deploy da edge por deploy-edge-functions.yml e o pin verify_jwt em supabase/config.toml.

### `PENDENTE-CODIGO` · tamanho pequeno

O botão de WhatsApp do Magic Up manda só texto: a imagem publicitária gerada não vai nem como anexo nem como link.

- **Risco se ficar como está:** O vendedor clica em "enviar no WhatsApp" depois de gerar a imagem e o cliente recebe uma mensagem sem imagem nenhuma — a peça que ele acabou de pagar não chega.

- **Evidência:** src/hooks/intelligence/magicUpShare.ts:46-54 — prepareMagicUpShare exige imageUrl só como guarda e devolve url: `https://wa.me/?text=${encodeURIComponent(text)}`, onde text = descrição + nome do criativo (buildMagicUpShareText, :35-45). A imageUrl nunca entra no texto nem é anexada.
- **Correção proposta:** Em src/hooks/intelligence/magicUpShare.ts: quando navigator.canShare({files}) for suportado, usar navigator.share com o arquivo da imagem; senão, subir a imagem (depende do bucket privado do item do Magic Up) e incluir a URL assinada no final do texto do wa.me.

### `PENDENTE-CODIGO` · tamanho pequeno

A fila de lote do Magic Up avisa "concluída" mesmo quando 100% das gerações falharam.

- **Risco se ficar como está:** O vendedor enfileira 10 variações, vê "Fila de variações concluída", sai da tela e não tem nenhuma imagem — e nada indica quais falharam. (Este item e o E-8 da linha 12 do arquivo são o mesmo defeito; juntei.)

- **Evidência:** src/hooks/intelligence/useMagicUpState.ts:675-688 — o for/await chama generation.handleGenerate e depois toast.success('Fila de variações concluída') incondicionalmente; src/hooks/intelligence/useMagicUpGeneration.ts:288-291 catch faz log.error + toast.error e NÃO relança, então o loop nunca entra no catch da fila.
- **Correção proposta:** Em useMagicUpGeneration.ts, fazer handleGenerate devolver um resultado ({ ok, error }) ou relançar quando chamado em lote; em useMagicUpState.ts:675-688 contar sucessos/falhas e emitir toast.success / toast.warning / toast.error conforme o placar (ex.: '3 de 5 variações geradas'), marcando no item da fila qual falhou.

### `PENDENTE-CODIGO` · tamanho pequeno

Excluir um mockup não verifica se ele já está anexado a um orçamento.

- **Risco se ficar como está:** O vendedor limpa o histórico de mockups e o orçamento que já foi enviado ao cliente passa a mostrar imagem quebrada, sem aviso nenhum.

- **Evidência:** src/hooks/mockup/mockupGenerationService.ts:474-515 deleteMockupFromDb — nenhuma consulta a quote_items (grep 'quote' no trecho -> 0). SQL: quote_items tem a coluna mockup_urls; em generated_mockups os únicos triggers são trg_gm_guard_approval (só aprovação), trg_gm_update_job_progress e trg_gm_updated_at — nenhum guarda exclusão.
- **Correção proposta:** Em deleteMockupFromDb (mockupGenerationService.ts:474), antes do delete, consultar quote_items onde mockup_urls contém a URL/caminho do mockup e bloquear com toast nomeando o orçamento; reforçar no banco com trigger BEFORE DELETE em generated_mockups (migration em supabase/migrations/, aplicada por db-apply-migration.yml).

### `PENDENTE-CODIGO` · tamanho medio

Compartilhar mockup envia a URL pública do arquivo em vez de um PDF timbrado com link assinado de 7 dias.

- **Risco se ficar como está:** Qualquer pessoa com o link vê a arte do cliente para sempre, sem expiração, e o que o cliente recebe é um PNG solto em vez do PDF timbrado que foi prometido na aprovação.

- **Evidência:** src/components/mockup/ShareMenu.tsx:33 clipboard.writeText(mockupUrl), :98 texto de WhatsApp com ${mockupUrl}, :105 corpo de e-mail com ${mockupUrl}; o PDF existe mas só é baixado localmente (:71-89 jsPDF + pdf.save), nunca persistido; `rg createSignedUrl` no arquivo -> 0. SQL: storage.buckets mostra mockup-assets com public = true.
- **Correção proposta:** Gerar o PDF no servidor (ou subir o PDF do cliente) para o bucket privado de mockup, criar createSignedUrl(path, 7*24*3600) e usar essa URL em ShareMenu.tsx:33,98,105. Depende do bucket privado (item do mockup-private) e da troca de getPublicUrl por URL assinada.

### `PENDENTE-CODIGO` · tamanho pequeno

A pontuação de qualidade do Magic Up é chamada sem tempo limite nem nova tentativa (defeito E-4).

- **Risco se ficar como está:** Se a edge de score pendurar, a tela fica em 'gerando' indefinidamente com a imagem já paga e invisível para o vendedor.

- **Evidência:** src/hooks/intelligence/useMagicUpGeneration.ts:100 supabase.functions.invoke<MagicUpQualityDiagnosis>('magic-up-score', {...}) direto no cliente, sem timeoutMs — contra o padrão do projeto em src/lib/edge/safeInvokeCall.ts:175-176 (timeoutMs 10_000, maxRetries 2), usado na própria linha 158 do mesmo arquivo.
- **Correção proposta:** Trocar o supabase.functions.invoke de useMagicUpGeneration.ts:100 por invokeEdge('magic-up-score', { timeoutMs: 15_000, headers: log.headers(), body: {...} }); o fallback de buildQualityDiagnosis (:96) já existe e cobre a falha.

### `PENDENTE-CODIGO` · tamanho pequeno

A exclusão de mockup é delete físico, embora a coluna de lixeira já exista e a leitura já a respeite.

- **Risco se ficar como está:** Um clique errado apaga o mockup e a arte do storage sem volta; a lixeira que a tela já sabe exibir nunca recebe nada.

- **Evidência:** src/hooks/mockup/mockupGenerationService.ts:488 supabase.from('generated_mockups').delete().eq('id', id). O resto do caminho JÁ está pronto: SQL information_schema.columns confirma generated_mockups.deleted_at existente, e src/hooks/mockup/useClientMockups.ts:58-59,124 já filtra os itens com deleted_at (isMockupTrashed). Não existe RPC de soft delete (pg_proc: nenhuma função de delete de mockup).
- **Correção proposta:** Reescrever deleteMockupFromDb (mockupGenerationService.ts:474-515) para .update({ deleted_at: new Date().toISOString() }) e mover a limpeza de storage para um purge posterior (cron) em vez de apagar o arquivo na hora; manter o filtro de userId. Só esse arquivo muda — banco e leitura já estão prontos.

### `PENDENTE-CODIGO` · tamanho medio

Geração paga do Magic Up sem cancelamento e sem chave de idempotência: um timeout dispara até 2 novas gerações cobradas.

- **Risco se ficar como está:** Uma geração lenta (modo pro passa de 60 s com frequência) é cobrada 2 ou 3 vezes e o vendedor não tem botão para cancelar; o custo de IA sobe sem o dono ver.

- **Evidência:** src/hooks/intelligence/useMagicUpGeneration.ts:158-173 invokeEdge('generate-ad-image', { timeoutMs: 60_000, ... }) sem idempotencyKey e sem signal; src/lib/edge/safeInvokeCall.ts:176 maxRetries = 2 por padrão (logo até 3 chamadas pagas); supabase/functions/generate-ad-image/index.ts não tem nenhuma ocorrência de 'idempot' nem 'abort'. O lado do mockup JÁ foi resolvido (src/hooks/mockup/mockupGenerationService.ts:393 newIdempotencyKey(), :397 signal; supabase/functions/generate-mockup/index.ts:508-531 usa o header para caminho determinístico + upsert) — falta só o Magic Up.
- **Correção proposta:** Copiar o padrão já aplicado no mockup: passar idempotencyKey: newIdempotencyKey() e signal (AbortController no hook, abortado na troca de produto/saída/reset) na chamada de useMagicUpGeneration.ts:158; em supabase/functions/generate-ad-image/index.ts ler o header idempotency-key e reaproveitar a geração/caminho já produzido para a mesma key em vez de chamar o provedor de novo.

### `PENDENTE-DECISAO` · tamanho pequeno

Seis decisões de negócio do Magic Up seguem sem resposta do dono e travam as correções restantes.

- **Risco se ficar como está:** Enquanto não há resposta, qualquer correção nesses pontos vira chute de produto, e o histórico do Magic Up continua guardando um prompt diferente do que o servidor usou (reabrir mostra outro texto).

- **Evidência:** docs/MAGIC_UP_AUDITORIA_2026-10-08.md:21-24 ('as decisões de produto que os cartões deliberadamente não resolveram... Onde não existe resposta do dono, este documento pergunta'), :110-113 (aprovação do criativo por link público vs WhatsApp) e :152. Defeitos ainda abertos listados no mesmo doc: :36 E-4, :37 E-7, :38 E-8, :39 E-10 (prompt gravado é o resumo em português, não o do servidor), :40 E-9 (campos que a edge não devolve).
- **Correção proposta:** Levar as perguntas ao dono em uma rodada. A principal: o cliente aprova a imagem publicitária do Magic Up por link público (como já acontece no mockup, com PDF e link assinado de 7 dias) ou só por WhatsApp? Depois dela, E-10 e E-9 podem ser corrigidos sem chute. E-4 está reportado como item próprio acima; E-7 e E-8 foram juntados nos itens de idempotência e de fila.

### `PENDENTE-DECISAO` · tamanho grande

A tela /admin/workflows deixa montar fluxos de IA que não são salvos nem executados — nada persiste.

- **Risco se ficar como está:** Um admin monta um fluxo de automação de IA, fecha a aba e perde tudo — e nenhum passo roda de verdade. Pergunta para o dono: automação de IA por fluxo montado na tela é algo que você quer ter, ou pode tirar essa tela do menu?

- **Evidência:** src/components/workflows/WorkflowCanvas.tsx:54 const [workflow, setWorkflow] = useState<WorkflowDefinition>({...}) — estado só em memória; `grep -n ".from(|.rpc(|invoke|localStorage"` em src/components/workflows -> 0. A rota existe e está no menu: src/components/layout/SidebarReorganized.tsx:355 href '/admin/workflows', src/lib/rbac/route-matrix.ts:414, inventario/estado/rotas.json:1826. SQL: select table_name from information_schema.tables where table_schema='public' and table_name like '%workflow%' -> nenhuma tabela.
- **Correção proposta:** Decisão primeiro. Se for construir: migration criando workflows + workflow_steps + workflow_runs com RLS por usuário/admin, hook de persistência em src/hooks/ e uma edge executora dos passos; ligar WorkflowCanvas.tsx:54 ao hook. Se for remover: tirar a rota de src/App.tsx/rotas, de SidebarReorganized.tsx:355, de route-matrix.ts:414, de restricted-routes.ts:20 e de SpotlightItems.ts:298 e apagar src/components/workflows/ + src/pages/admin/AdminWorkflowsPage.tsx.

### `PENDENTE-DONO` · tamanho pequeno

As 3 migrations prontas nunca foram aplicadas — a policy que deixa anônimo ler links de aprovação de mockup continua viva em produção.

- **Risco se ficar como está:** A policy anônima sobre mockup_approval_links segue em produção (o grant de anon já foi fechado por outra via, então o risco hoje é a policy remanescente + a policy de storage que o dump não cobre); e os dois backfills de categoria/padronização de produto continuam não aplicados.

- **Evidência:** SQL: select version from supabase_migrations.schema_migrations where version in ('20260928212000','20260928213000','20261008230000') -> nenhuma linha; select policyname from pg_policies where policyname like '%mal_public_select_active%' -> mockup_approval_links.mal_public_select_active ainda existe. Os 3 arquivos estão no repo (supabase/migrations/20260928212000_fix_products_padronizacao_backlink.sql, 20260928213000_backfill_products_main_category_id.sql, 20261008230000_restringir_anon_mockup_approval_links.sql) e supabase/MIGRATIONS_SYNC_LOG.md:1558-1560 registra as três como 'aguardando workflow_dispatch E15 pelo PO'.
- **Correção proposta:** Disparar o workflow db-apply-migration.yml para as 3 versões, na ordem 20260928212000 -> 20260928213000 -> 20261008230000. A 3ª é a de segurança (DROP POLICY mal_public_select_active + REVOKE de anon em mockup_approval_links + listagem do bucket restrita a <uid>/). Por AGENTS.md (Git 7) migration em produção é aprovação do dono — um agente não dispara sozinho.

### `PENDENTE-DONO` · tamanho grande

Não existe ambiente de staging para provar o fluxo de mockup/IA ponta a ponta — e por isso a geração de mockup com área real nunca foi executada e verificada.

- **Risco se ficar como está:** Nenhuma geração de mockup foi comprovada ponta a ponta: o dono não sabe se a geração funciona nem quanto custa por imagem antes de o vendedor usar com cliente. Juntei aqui o item 11 do arquivo ('geração com área real sem execução/teste autorizado') — é o mesmo bloqueio; a parte de código dele (matriz 401/403/429/5xx) já está feita em tests/edge-functions/integration/generate-mockup.test.ts.

- **Evidência:** .github/workflows/security-definer-acl-multi-env.yml:14 — 'secrets do repositório, ou seja, o mesmo banco canônico. Não há staging real.' SQL: select count(*) from ai_usage_logs where function_name like '%mockup%' -> 0 (nenhuma geração real registrada); select count(*) from generated_mockups -> 1. e2e/mockup-generate.spec.ts:12,18 só testa redirecionamento para /auth.
- **Correção proposta:** Criar um projeto Supabase de staging (com sandbox/chave de IA separada) ou autorizar uma execução controlada em produção com teto de custo, e rodar a jornada completa: upload de logo -> área -> generate-mockup -> histórico -> aprovação -> compartilhamento, guardando os recibos (ai_usage_logs + generated_mockups). Depende de decisão de custo do dono.

## testes-qa-e2e

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

COBERTURA: 31 linhas P1 no dominio, todas conferidas. testes-qa-e2e.md tem as 31 (linhas #2 a #32); testes-qa-e2e-parte-2.md NAO tem nenhuma linha P1 (so P2) — a contagem do cabecalho da auditoria (31 P1) confere. Nada foi cortado.

JA RESOLVIDOS (4), com evidencia:
- #2 e #8 (RLS "usuario B nao abre kit de A", leitura e escrita): RESOLVIDO por tests/sql/custom-kits-rls/ (README.md: 43 verificacoes, usuarios A/B vendedor + C supervisor + D coordenador, conexoes PostgreSQL reais e separadas, inclusive duas transacoes simultaneas e duas abas do mesmo dono). A auditoria afirmava "grep newContext/storageState -> vazio" olhando so para Playwright; a cobertura veio por harness SQL. RESSALVA IMPORTANTE: essa suite nao roda em workflow nenhum — virou item proprio no relatorio.
- #16 (parte "nao existe nenhuma ferramenta de banco de teste instalada"): SUPERADO. tests/sql/ tem 5 harness com run-tests.py sobre Docker postgres:17.6 (--network none) ou cluster initdb descartavel. O que sobrou de #16 (orcamento do kit contra banco) foi mantido, junto com #12.
- #20 e #32 (premissa "A01: magazine_items_via_owner_or_org FOR ALL authenticated permite DML direto"): RESOLVIDO. SQL ao vivo em doufsxqlfjyuvxuezpln: pg_policies para magazine_items retorna uma unica politica, magazine_items_select_owner_or_org, cmd=SELECT, roles={authenticated}. A politica FOR ALL nao existe mais; A01 esta fechado. O residuo de #20/#32 ("rodar bateria contra banco real") ficou sem premissa propria e nao foi reportado como pendencia separada — a bateria SQL da revista existe (scripts/test-magazine-hardening-v2.sh, rodada por .github/workflows/magazine-unit-tests.yml).

TAMBEM DESATUALIZADO NA AUDITORIA (nao e pendencia, e correcao de fato):
- tests/p0/rls-data-integrity.test.ts e tests/p0/webhooks-resilience.test.ts foram implementados (14 e 17 casos it reais). A auditoria contava 6 e 9 placeholders. Sobraram 3 dos 5 arquivos.
- nightly-full.yml, e2e-critical-flows.yml, e2e-quotes.yml, e2e-cart.yml, e2e-freight.yml e e2e-stock.yml estao ACTIVE hoje (gh api actions/workflows, 2026-12-02), nao disabled_manually. e2e.yml, visual-tests.yml, ci.yml, kit-coverage-integration.yml e e2e-modules.yml seguem disabled_manually. Por isso #22 e #28 ("e2e.yml desligado") viraram um item diferente do que a auditoria descrevia: a regressao shardada hoje roda via nightly-full e falha por snapshot ausente, o que e mais acionavel do que "esta desligado".
- As 5 edges da revista ganharam teste live (shims de 9 linhas); a auditoria dizia que nenhuma edge de revista tinha teste. Falta o descritor enriquecido.

JUNTADOS (declarado em cada item): #14+#19+#26+#27 (tests/p0); #5+#7+#10 (E2E autenticado do kit ate o orcamento); #11+#12+#16 (fluxo 2 + teste live da RPC); #6+#25 (staging/smoke externo); #9+#31 (contas e teardown em producao); #22+#28+#29+#30 distribuidos em dois itens (nightly vermelho; suite completa nao roda); #3+#17 (conta dedicada).

NAO-VERIFICAVEL residual: #25 e #31 tinham a evidencia omitida do documento publico (anexo privado do dono). Reportei-os pelo que consegui provar por fora (ausencia de segredo de staging; 72 contas de teste em producao). Se o anexo privado disser outra coisa, esses dois itens precisam de releitura.

NAO FIZ NENHUMA ESCRITA: nenhum commit, push, PR, deploy, DDL ou UPDATE/INSERT/DELETE. Todo SQL foi SELECT em pg_policies, auth.users, storage.buckets e contagens.

</details>

### `PENDENTE-CODIGO` · tamanho medio

Nenhum teste exercita as politicas RLS do Storage, embora 11 buckets de producao dependam delas (arte do cliente, imagens de personalizacao, recibos de entrega).

- **Risco se ficar como está:** A arte que o cliente envia e o recibo de entrega sao os arquivos mais sensiveis do sistema. Se uma politica de bucket afrouxar, o arquivo de um cliente fica visivel para outro e nada acusa.

- **Evidência:** SQL ao vivo: storage.buckets tem 11 buckets; art-files e personalization-images com 8 politicas cada, supplier-logos 7, recibos-entrega 1, e o bucket 'scripts' (privado) com 0 politicas. No codigo: git grep -l 'storage' em tests/rls -> vazio; git grep -l 'storage.from|storage.objects' em tests/ -> so 3 scripts de inventario, nenhum teste de acesso.
- **Correção proposta:** Criar tests/rls/storage-buckets-rls.test.ts no mesmo padrao de tests/rls/owner-only-tables-rls.test.ts, com dois usuarios, cobrindo pelo menos art-files, personalization-images e recibos-entrega (ler/subir/apagar objeto do outro = negado). Conferir tambem por que o bucket 'scripts' esta privado com zero politicas.

### `PENDENTE-CODIGO` · tamanho pequeno

A suite E2E noturna (nightly-full.yml) falha TODAS as noites porque 4 baselines de snapshot nunca foram commitados e um teste depende de dado que nao existe no catalogo.

- **Risco se ficar como está:** A unica malha E2E ativa fica vermelha todo dia por um motivo trivial. Qualquer regressao real nos fluxos de catalogo, kit, login e mockup chega ao cliente sem alerta, porque o sinal ja esta vermelho por ruido.

- **Evidência:** gh api runs nightly-full.yml: 2026-12-02, 12-01, 11-30, 11-29 = failure (run 46798410766, jobs 'Playwright E2E (1)' e '(2)' failure). Log: "Error: A snapshot doesn't exist at e2e/catalog/product-card-badges-visual.spec.ts-snapshots/product-card-{mobile,tablet,desktop}-chromium-authed-linux.png" + "Error: [E108] Nenhum produto Hot Item no dataset atual.". git ls-tree origin/main | grep -c product-card-badges-visual.spec.ts-snapshots = 0 (pasta de snapshots inexistente).
- **Correção proposta:** Gerar e commitar as 3 baselines (npx playwright test e2e/catalog/product-card-badges-visual.spec.ts --project=chromium-authed --update-snapshots) e, no teste de tooltip do Hot Item (e2e/catalog/product-card-badges-visual.spec.ts:65), trocar a dependencia de dado vivo por seed/fixture ou marcar como pre-condicao explicita. Enquanto esses 4 testes vermelhos ficam, o nightly inteiro e vermelho e ninguem olha o resto.

### `PENDENTE-CODIGO` · tamanho medio

A suite completa de testes unitarios/integracao nao roda em nenhum workflow ativo; os testes de seguranca (bypass de authz em edges e validacao de RLS) nao sao executados por ninguem.

- **Risco se ficar como está:** Existem centenas de testes escritos que nunca rodam. Uma quebra de RLS ou de autorizacao de edge function (vazamento de dado de um cliente para outro) tem teste pronto que a acusaria e ninguem o executa.

- **Evidência:** package.json origin/main: "test:ci-core" = lista fixa de ~70 arquivos; "test:ci-core:coverage" (o que o nightly roda) = apenas 3 arquivos. gh api workflows: ci.yml = disabled_manually. git grep 'edge-authz-bypass|rls-validation' em .github/workflows e package.json -> nenhum resultado, apesar de tests/security/edge-authz-bypass.test.ts e tests/security/rls-validation.test.ts existirem em origin/main. Unicos workflows ativos com vitest: deploy-gates.yml, e2e-critical-flows.yml, edge-functions-deno-tests.yml, nightly-full.yml, static-checks.yml.
- **Correção proposta:** Adicionar um job em nightly-full.yml que rode 'TZ=America/Sao_Paulo npx vitest run' (suite completa) e registrar o recibo; no minimo incluir tests/security/ e tests/rls/ no test:ci-core. Itens #29 e #30 da auditoria sao a mesma causa e foram juntados aqui.

### `PENDENTE-CODIGO` · tamanho medio

18 dos 54 hooks do caminho do dinheiro nao tem nenhum arquivo de teste, e o inventario prometido (docs/qa/hooks-sem-teste.md) nao existe.

- **Risco se ficar como está:** Markup de orcamento, validacao de preco de kit, minimo de compra e resposta de aprovacao de desconto mudam de valor cobrado do cliente e nao tem rede. Um erro de arredondamento ou de sinal passa direto.

- **Evidência:** git ls-tree origin/main: docs/qa/ tem 14 arquivos, sem hooks-sem-teste.md. Varredura de src/hooks/{quotes,kit-builder}/*.ts contra tests/ e src/**/__tests__/: 18 sem nenhuma mencao, entre eles useKitPriceValidation.ts, useKitMinQuantityValidation.ts, quoteMarkup.ts, useQuoteConcurrencyGuard.ts, discountApprovalResponder.ts, useFreightPlanOptions.ts.
- **Correção proposta:** Gerar docs/qa/hooks-sem-teste.md com essa lista e cobrir primeiro os 5 que mexem em preco e aprovacao: useKitPriceValidation, useKitMinQuantityValidation, quoteMarkup, useQuoteConcurrencyGuard, discountApprovalResponder.

### `PENDENTE-CODIGO` · tamanho grande

Tres dos cinco arquivos de teste P0 seguem como esqueleto puro: 24 casos it.todo/it.skip e ZERO testes reais em auth-recovery, edge-functions-failing e external-integrations.

- **Risco se ficar como está:** Nao existe nenhuma prova automatica de que o usuario consegue recuperar a senha, de que a sessao expirada o leva de volta ao lugar certo e de que uma edge function fora do ar degrada em vez de dar tela branca.

- **Evidência:** origin/main: tests/p0/auth-recovery.test.ts = 7 it.todo e 0 it( (arquivo tem 27 linhas, so titulos); tests/p0/edge-functions-failing.test.ts = 9 skip/todo e 0 it(; tests/p0/external-integrations.test.ts = 8 skip/todo e 0 it(. Em contraste, tests/p0/rls-data-integrity.test.ts (14 it reais) e webhooks-resilience.test.ts (17 it reais) JA foram implementados desde a auditoria.
- **Correção proposta:** Implementar os cenarios dos 3 arquivos usando o mock de tests/p0/_mocks.ts, que ja serviu para os outros dois. Prioridade: auth-recovery (login com auth 503 nao travar a UI, sessao expirada redirecionar preservando returnTo, logout global invalidar todas as sessoes, reset de senha em 3 fases). Itens #14, #19, #26 e #27 da auditoria descrevem a mesma pasta e foram juntados aqui.

### `PENDENTE-CODIGO` · tamanho pequeno

As suites SQL contra Postgres real que JA EXISTEM nao estao ligadas em nenhum workflow: custom-kits-rls (43 verificacoes), quote-status-transitions, quote-discount-invariant e quote-comments.

- **Risco se ficar como está:** O teste que prova que o vendedor B nao le o kit do vendedor A existe e nunca roda. Se uma migration afrouxar a politica de custom_kits em producao, nada avisa.

- **Evidência:** tests/sql/ tem 5 harness com run-tests.py (custom-kits-rls, device-trust, quote-comments, quote-discount-invariant, quote-status-transitions). git grep ':postgres' em .github/workflows -> so deploy-gates.yml:586 (test:quote-rpc:postgres) e :594 (test:device-trust:postgres). Os outros 4 scripts npm existem no package.json e nao sao chamados por workflow nenhum.
- **Correção proposta:** Acrescentar em .github/workflows/deploy-gates.yml, logo depois da linha 594, os passos 'npm run test:custom-kits-rls:postgres', 'npm run test:quote-transitions:postgres' e 'npm run test:quote-discount-invariant:postgres' (mesmo guarda de Docker do Gate 2.5 ja presente em :578-582).

### `PENDENTE-CODIGO` · tamanho grande

Os 5 primeiros specs de fluxo P0 (e2e/flows/p0/01 a 05) tem 16 test.skip e NENHUM teste ativo — continuam inertes.

- **Risco se ficar como está:** Os cinco cenarios de 'o sistema caiu e o usuario precisa entender o que fazer' nao tem nem teste nem tela. Em queda de banco ou de edge, o vendedor ve erro cru.

- **Evidência:** origin/main, contagem por arquivo (skip/test ativos): 01-auth-recovery 3/0, 02-catalog-degraded 3/0, 03-quote-blocked 3/0, 04-checkout-blocked 3/0, 05-admin-down 4/0. Os demais ja foram implementados: 06-auth-lifecycle 4/5, 07-rls-enforcement 2/4, 08-password-recovery 0/6, 09-auth-session-expiration 2/4, critical-audit-validation 0/3.
- **Correção proposta:** Separar em cada um dos 5 specs os skips condicionais (ambiente/credencial) dos skips duros. Os duros dependem da tela de degradacao (cache+banner, fila de retry) que e o item P0 #1 do mesmo dominio — sem ela, 01 a 05 nao tem o que navegar. Entregar a experiencia de degradacao primeiro, depois destravar os specs.

### `PENDENTE-CODIGO` · tamanho grande

O Fluxo 2 do Kit Maker (comecar pela caixa) nao tem spec E2E; e o orcamento do kit nunca foi testado contra banco para idempotencia, atomicidade e concorrencia.

- **Risco se ficar como está:** Quem monta o kit pela caixa nao tem nenhuma cobertura. E a garantia de que um duplo clique em 'Criar Orcamento' nao gera dois pedidos nunca foi exercitada contra banco — so lida como texto do .sql.

- **Evidência:** origin/main: nenhum arquivo *fluxo2* em e2e/; o unico spec real (e2e/flows/06b-kit-quote-end-to-end.spec.ts) tem 1 test so, 'monta kit com 2 itens + caixa' = itens primeiro. Para o orcamento: git grep -l create_kit_quote_transactional em tests/ e scripts/ -> so tests/contracts/kit-maker-quote-idempotency-migration.test.ts (readFile do .sql), tests/contracts/kit-quote-server-fit-weight-min-qty-migration.test.ts e tests/pages/kit-builder/useKitBuilderQuote.test.ts (Supabase mockado). Nenhum harness em tests/sql/ cobre a RPC do orcamento.
- **Correção proposta:** Dois entregaveis: (1) e2e/flows/06c-kit-fluxo2.spec.ts (caixa -> itens compativeis -> revisao), reaproveitando os helpers de 06b; (2) tests/sql/kit-quote-rpc/ no molde de tests/sql/custom-kits-rls (fixture lida de producao + run-tests.py com PG17 descartavel) exercitando create_kit_quote_transactional: mesmo request_id duas vezes = 1 linha, falha tardia = rollback total, duas sessoes concorrentes = sem orcamento duplicado. Itens #11, #12 e #16 da auditoria foram juntados aqui.

### `PENDENTE-CODIGO` · tamanho medio

O caminho de conflito do autosave do kit (dois editores na mesma revisao) nao tem teste, em nenhum nivel.

- **Risco se ficar como está:** Se o controle otimista quebrar, dois vendedores editando o mesmo kit sobrescrevem um ao outro em silencio — o kit perde itens e ninguem percebe antes do cliente receber a caixa errada.

- **Evidência:** src/hooks/kit-builder/useKitAutoSave.ts:230 trata o erro 40001 e mostra 'Outro dispositivo editou este kit ao mesmo tempo. Recarregue a pagina...'. Nenhum dos 3 testes do hook (tests/hooks/useKitAutoSave.financial.test.tsx, .legacy, .validation-recovery) menciona 40001 ou conflito (grep = 0 ocorrencias). tests/contracts/kit-maker-optimistic-persistence-migration.test.ts so le o .sql como texto. tests/sql/custom-kits-rls/README.md declara explicitamente: 'UPDATE direto nao incrementa revision: o controle otimista fica na RPC save_custom_kit_atomic, fora do escopo desta suite.'
- **Correção proposta:** Dois passos: (1) teste unitario em tests/hooks/ forcando o mock de save_custom_kit_atomic a devolver code '40001' e afirmando isConflictError + a mensagem; (2) caso no harness tests/sql/custom-kits-rls/run-tests.py chamando save_custom_kit_atomic de duas conexoes com a mesma revision e afirmando que a segunda levanta 40001 sem perder a escrita da primeira.

### `PENDENTE-CODIGO` · tamanho medio

41 pontos de test.skip(true) fazem o E2E passar em verde quando o ambiente esta sem dado, em vez de reprovar.

- **Risco se ficar como está:** Um E2E verde hoje pode significar 'nao testei nada'. O dono le verde e acredita que o fluxo foi exercitado.

- **Evidência:** git grep -c 'test.skip(true' origin/main -- e2e = 41 ocorrencias em 20 arquivos (eram 40 na auditoria; subiu 1). Concentracao: e2e/catalog/novidades-reposicao-card-parity.spec.ts com 10, os specs 04m-04s de orcamento com 'seed falhou', e e2e/helpers/auth.ts:236,252,276 que pula todo spec autenticado quando a credencial falta.
- **Correção proposta:** Classificar os 41 em dois grupos e tratar diferente: os de credencial ausente (e2e/helpers/auth.ts) viram falha dura em CI (a variavel STRICT ja existe na linha 273); os de dataset vazio ([E108]) passam a exigir seed obrigatorio antes do teste em vez de pular.

### `PENDENTE-CODIGO` · tamanho pequeno

As 5 edges publicas da revista rodam so o teste live genérico (shim com descritor padrao); nao existe descritor proprio nem o caso de token revogado/despublicado -> 401.

- **Risco se ficar como está:** Uma revista despublicada ou com link revogado pode continuar abrindo para quem tem a URL antiga. Catalogo e preco que o dono tirou do ar seguem visiveis e nada acusa.

- **Evidência:** origin/main: tests/edge-functions/live/magazine-{public-view,public-react,import-local,reader-state-read,reader-state-write}.test.ts existem mas tem 9 linhas cada — shims que chamam runLiveSuite(descriptorFor(...)). Em tests/edge-functions/live/descriptors.ts (263 linhas) nao ha nenhuma chave magazine*; grep -i 'magazine|revista|revog|despublic' no arquivo -> 0. Sem entrada, o descritor padrao so testa CORS + fronteira de auth + 6 inputs malformados.
- **Correção proposta:** Adicionar as 5 chaves em tests/edge-functions/live/descriptors.ts com happyPath (token valido de revista publicada, read-only) e invalidInputs cobrindo token inexistente, token de revista despublicada e token revogado, esperando 401/404 — nunca 200 e nunca 5xx.

### `PENDENTE-CODIGO` · tamanho medio

Nao existe teste orientado a dado afirmando o guarda e o papel de cada uma das rotas do app.

- **Risco se ficar como está:** Uma rota de admin publicada sem guarda passa em todos os checks de hoje. O teste atual prova que o guarda funciona, nao que ele esta aplicado nas telas certas.

- **Evidência:** origin/main: src/routes/__tests__/ tem so magazine-print-public e quote-templates-route. tests/admin/route-guards-redirects.test.tsx (217 linhas) testa os componentes ProtectedRoute/AdminRoute/DevRoute em 8 casos genericos, nao rota por rota. scripts/route-test-matrix.mjs so gera relatorio de cobertura rota<->teste (artifacts/route-test-matrix.json), nao afirma guarda. inventario/estado/rotas.json nao e lido por teste nenhum (git grep 'rotas.json' em tests/ -> vazio).
- **Correção proposta:** Escrever um teste que leia inventario/estado/rotas.json (ou o router) e, para cada rota, afirme qual guarda a envolve e qual papel minimo abre — uma tabela esperada versionada, falhando quando uma rota nova nasce sem guarda.

### `PENDENTE-DECISAO` · tamanho pequeno

72 das 86 contas de auth.users em PRODUCAO sao contas de teste, e nao existe limpeza recorrente.

- **Risco se ficar como está:** Toda contagem de usuario, todo relatorio de BI e todo alerta por volume de conta esta inflado 6x. O dono nao consegue saber quantos clientes reais tem. Itens #9 e #31 (teardown incompleto) tem a mesma causa.

- **Evidência:** SQL ao vivo (doufsxqlfjyuvxuezpln, 2026-12-02): select count(*) from auth.users = 86; count com email ~* '\.(local|internal|test)$' = 72; count com email ilike '%e2e%' = 6. Numeros identicos aos da auditoria de 28/11 — nada foi limpo em 4 dias.
- **Correção proposta:** Pergunta ao dono, em uma frase: 'podemos apagar as 72 contas cujo e-mail termina em .local, .internal ou .test do banco de producao, e passar a apagar automaticamente toda noite as que a suite criar?' Com o sim: migration de cron chamando a edge e2e-cleanup (que ja existe em supabase/functions/e2e-cleanup/index.ts e ja filtra por dominio de teste).

### `PENDENTE-DONO` · tamanho pequeno

O E2E real do orcamento do Kit Maker foi escrito mas NUNCA rodou uma unica vez, e cobre so o Fluxo 1 (itens primeiro).

- **Risco se ficar como está:** A auditoria registrou kit_quote_requests vazia em producao; isso segue verdade. Ninguem jamais comprovou, nem em teste nem em producao, que 'Criar Orcamento' no Kit Maker grava o orcamento certo. O item #5, #7 e #10 da auditoria viram este.

- **Evidência:** e2e/flows/06b-kit-quote-end-to-end.spec.ts existe em origin/main (289 linhas, le ledger, itens e total via PostgREST sob RLS) mas o describe esta travado em test.skip(!ALLOW_PROD_WRITE) (linhas ~130-134 do arquivo) e git grep 'E2E_ALLOW_PROD_KIT_QUOTE' em .github/ nao retorna nada. SQL em producao: select count(*) from kit_quote_requests = 0 — nenhum orcamento de kit jamais foi criado pelo caminho real. e2e-critical-flows.yml (ativo) roda so catalog/kit-builder/login/mockup-generate.spec.ts.
- **Correção proposta:** Decisao do dono: autorizar a execucao com E2E_ALLOW_PROD_KIT_QUOTE=1 num workflow_dispatch (o spec escreve 1 orcamento real em producao, preso por FK ON DELETE RESTRICT, com limpeza manual documentada no cabecalho do arquivo), OU provisionar o staging do item seguinte. Sem uma das duas, o spec e codigo morto.

### `PENDENTE-DONO` · tamanho pequeno

A conta de teste dedicada do Kit Maker (kitmaker.e2e) e o segundo storageState para concorrencia nunca foram criados.

- **Risco se ficar como está:** Baixo hoje: a infraestrutura de segundo usuario existe via loginAs(seller). O impacto real e que os testes de concorrencia e de RLS de kit em Playwright ficam sem um par de contas acordado.

- **Evidência:** SQL ao vivo: select count(*) from auth.users where email ilike 'kitmaker.e2e%' = 0. playwright.config.ts tem um unico storageState (e2e/.auth/storageState.json, linhas 103-166). Mitigacao parcial ja existente: e2e/helpers/auth.ts:232-276 (loginAs) aceita os papeis user/seller/admin/dev/editor por credencial propria, o que permite um segundo usuario sem storageState novo.
- **Correção proposta:** Como loginAs ja resolve o segundo usuario, o que falta de verdade e decisao: ou criar as credenciais E2E_KITMAKER_EMAIL/PASSWORD como segredo do repo, ou assumir E2E_SELLER_* como o segundo usuario e documentar. Itens #3 e #17 da auditoria foram juntados aqui.

### `PENDENTE-DONO` · tamanho medio

Nao existe projeto Supabase de staging nem credenciais de smoke test.

- **Risco se ficar como está:** Todo teste que precisa escrever (orcamento, kit, carrinho) ou roda contra producao ou nao roda. Hoje nao roda, e e por isso que a prova ponta a ponta do Kit Maker nunca aconteceu.

- **Evidência:** gh api repos/adm01-debug/Promo_Gifts_V4/actions/secrets -> nenhum segredo com 'staging', 'smoke' ou 'kitmaker' no nome. git grep -il staging em .github/workflows -> so 4 arquivos (e2e-crm-callback-approved, e2e-freight, schema-snapshot-export, security-definer-acl-multi-env), nenhum apontando para um projeto de staging real. O proprio 06b-kit-quote-end-to-end.spec.ts documenta no cabecalho: 'Nao ha banco de staging; o E2E aponta para o Supabase de producao.'
- **Correção proposta:** Decisao de custo do dono: criar um projeto Supabase de staging (ou aceitar escrita controlada em producao). Itens #6 e #25 da auditoria sao o mesmo bloqueio e foram juntados. Este item destrava o anterior e o teste live do orcamento.

## catalogo-produtos-medallion

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi 19 de 19 linhas P1 do domínio (nenhum corte). O arquivo catalogo-produtos-medallion-parte-2.md não tem nenhuma linha P1 — os 19 estão todos na parte 1 (linhas 21 a 39 da tabela, itens #2 a #20; o item #1 é o único P0 e ficou fora do escopo).

JÁ RESOLVIDO (1 item, retirado da lista): item #14 'Histórico de preço do produto: gráfico nunca é exibido ao cliente'. A auditoria registrou fn_log_price_change com corpo 'BEGIN RETURN NEW; END;' e nenhum <PriceHistoryChart renderizado. Hoje: a função grava de verdade (pg_get_functiondef mostra INSERT INTO public.price_history para sale_price como 'manual_adjustment' e para cost_price como 'cost_update'), os triggers trg_log_price_change_products e trg_log_price_change estão ativos (tgenabled='O'), price_history tem 214 linhas com source='trigger', o gráfico é renderizado em src/pages/products/ProductDetail.tsx:427 via src/pages/products/product-detail/ProductPriceHistorySection.tsx:30, e a policy catalog_read_price_history libera leitura anônima das linhas 'manual_adjustment'. Ponta a ponta funcionando.

PARCIALMENTE RESOLVIDO (mantive na lista, com a ressalva): item #9 'v_system_alerts sem CRITICAL e SCHEMA_DRIFT silencioso'. A estrutura está pronta — a view já emite severidade 'critical' (CRON_FAIL_RECENT, PRODUCTS_NO_NCM) e tem o bloco schema_drift lendo schema_signature_drift_log. O que sobrou é o dado que o alerta aponta (71 produtos sem NCM e drift de 606 colunas vs baseline), e foi isso que reportei.

ITENS JUNTADOS: os itens #16, #17 e #18 da auditoria (product_component_location_techniques, product_component_locations e product_components com 0 linhas) são a mesma pendência — o modelo componente->local->técnica inteiro está vazio, mesma tela, mesma causa. Reportei como um item único. Por isso a lista tem 16 entradas para 18 linhas P1 ainda pendentes.

OBSERVAÇÃO DE SOBREPOSIÇÃO: os itens #11 (788 produtos ativos sem imagem) e #19 (fila xbz_gallery_staging parada) não são duplicata, mas 705 dos 788 são XBZ e dependem de destravar a fila do #19 — resolver #19 primeiro resolve a maior parte do #11.

Nada ficou como NÃO-VERIFICÁVEL. Todas as medições de banco são do projeto de produção doufsxqlfjyuvxuezpln em 2026-12-02 (somente SELECT); o código foi lido em origin/main @ 82aaacf3bcfa244c2b56487b83796579d16259f9, não no working tree (que está na branch claude/feat-alerta-cron-falho-261202-0600). Não houve nenhuma escrita em repositório, GitHub ou banco.

</details>

### `PENDENTE-CODIGO` · tamanho pequeno

20 produtos aparecem com preço R$ 0,00 na listagem porque sale_price é nulo e não há preço base para cair.

- **Risco se ficar como está:** 20 fichas mostram 'R$ 0,00' para o cliente — parece produto de graça e derruba a confiança no catálogo.

- **Evidência:** src/utils/product-mapper.ts:146 'price: p.base_price ?? p.sale_price ?? 0'; src/lib/external-db/product-types.ts:235-243 PRODUCT_SELECT_FIELDS_WITH_SALE não traz base_price. SQL prod: v_products_public sale_price is null = 20 (de 7.990) e nenhum deles tem cost_price; information_schema: v_products_public NÃO tem coluna base_price.
- **Correção proposta:** Duas frentes: (a) migration que exponha um preço base em v_products_public (ou passe a filtrar esses 20 produtos da view pública); (b) em product-mapper.ts:146, em vez de 0, marcar o produto como 'preço a consultar' e esconder o valor no card. Sem (a), só selecionar base_price não resolve: a coluna não existe na view.

### `PENDENTE-CODIGO` · tamanho grande

788 produtos ativos sem nenhuma imagem; meta de cobertura >=99% não foi atingida.

- **Risco se ficar como está:** 788 fichas de produto abrem sem foto — o cliente não compra nem pede orçamento de produto sem imagem.

- **Evidência:** SQL prod 2026-12-02: produtos ativos sem linha em product_images — XBZ Brindes 705, Só Marcas 77, Asia Import 6 (788 total; a auditoria media 782, piorou). v_system_alerts também acusa PRODUCTS_NO_IMAGE=143 sem primary_image_url.
- **Correção proposta:** Para XBZ depende de destravar a fila xbz_gallery_staging (item abaixo). Para Só Marcas/Asia: rodar o re-fetch de imagens dos respectivos uploaders (cron asia-image-uploader já existe, jobid 278) e criar o equivalente para Só Marcas; medir de novo com a query acima.

### `PENDENTE-CODIGO` · tamanho medio

Edição de produto não checa concorrência: duas pessoas salvando a mesma ficha, a última sobrescreve a outra sem aviso.

- **Risco se ficar como está:** Dois cadastradores no mesmo produto: o trabalho de um desaparece sem nenhum aviso.

- **Evidência:** src/pages/admin/AdminProductFormPage.tsx:423-428 e 432-437 chamam dbInvokeSingle({table:'products',operation:'update',id:product.id,data}) só por id, sem condição em updated_at; o initialUpdatedAt de AdminProductFormPage.tsx:684 vai para src/components/admin/products/hooks/useProductFormDraft.ts:37, onde serve apenas para descartar rascunho velho do localStorage. SQL prod: products tem updated_at e NÃO tem coluna version.
- **Correção proposta:** Passar um filtro de updated_at no update (PostgREST eq em updated_at = valor carregado) em AdminProductFormPage.tsx:423-437, tratar retorno vazio como conflito e mostrar toast de 'produto alterado por outra pessoa, recarregue'. Exige suporte a filtro condicional em src/lib/db/postgrest.ts.

### `PENDENTE-CODIGO` · tamanho grande

Seção 'Técnicas' do Super Filtro continua escondida: não existe filtro de produto por técnica.

- **Risco se ficar como está:** Filtrar o catálogo por técnica de gravação (serigrafia, laser, bordado) é funcionalidade prometida e hoje o controle nem aparece na tela.

- **Evidência:** src/components/filters/FilterPanel.tsx:342 'if (sId === \'tecnicas\') return false;' (comentário nas linhas 331-341 explica que a filtragem é no-op); o renderer TechniquesFilter existe em FilterPanel.tsx:235-243 mas nunca é exibido.
- **Correção proposta:** Criar RPC server-side (ex.: fn_products_by_technique, migration em supabase/migrations/) + hook useProductsByTechnique, ligar em src/components/filters/* e trocar a linha 342 de FilterPanel.tsx pelo gate de disponibilidade real.

### `PENDENTE-CODIGO` · tamanho medio

Cadastro de técnicas de gravação grava numa tabela e a lista lê de outra: criar/editar/excluir técnica não aparece na tela.

- **Risco se ficar como está:** O admin cadastra ou corrige uma técnica de gravação, recebe sucesso e a técnica nunca aparece na lista nem na simulação de preço: edição perdida em silêncio.

- **Evidência:** src/hooks/tecnicas/useTecnicasList.ts:77,152,171 lê table 'tecnica_gravacao', que src/lib/db/postgrest.ts:55 mapeia para 'tabela_preco_gravacao_oficial' (BD externo Promobrind); src/hooks/tecnicas/useTecnicaMutations.ts:22,41,59,78 escreve em 'personalization_techniques'. SQL prod: to_regclass('tecnica_gravacao')=NULL, personalization_techniques=11 linhas — tabelas diferentes.
- **Correção proposta:** Alinhar as 4 mutações de src/hooks/tecnicas/useTecnicaMutations.ts ao mesmo destino da leitura (dbInvoke com table:'tecnica_gravacao', que o bridge resolve para tabela_preco_gravacao_oficial), ou — se a SSOT passar a ser personalization_techniques — trocar fetchTecnicasExterno em useTecnicasList.ts:75-85. Conferir também src/hooks/simulation/useTecnicasUnificadas.ts, que consome as mutações.

### `PENDENTE-CODIGO` · tamanho medio

Filtro de preço mínimo/máximo e 'é kit' na lista do admin filtra só a página carregada, não o catálogo.

- **Risco se ficar como está:** O admin filtra 'produtos até R$ 10' e vê só os que por sorte estavam na página aberta: a contagem e o resultado mentem.

- **Evidência:** src/components/admin/products/useProductsManager.ts:345-353 displayedProducts filtra price_min/price_max/is_kit com .filter() sobre o array 'products' já paginado; grep por price_min|price_max|is_kit no restante do arquivo mostra que fetchProducts (linha 155) não envia esses parâmetros ao servidor.
- **Correção proposta:** Levar price_min/price_max/is_kit para a query de fetchProducts em useProductsManager.ts:155-230 (filtros PostgREST gte/lte/eq sobre v_products_public) e remover o bloco client-side das linhas 345-353, recalculando o total para a paginação.

### `PENDENTE-CODIGO` · tamanho medio

Favoritar pelo card do catálogo grava só no navegador: não entra nas listas do servidor.

- **Risco se ficar como está:** O cliente favorita produtos no celular e não encontra nada no computador; limpar o navegador apaga tudo.

- **Evidência:** src/components/products/ProductCard.tsx:356,407 usa useFavoritesStore.addFavorite; src/stores/useFavoritesStore.ts:41,64 lê/grava apenas localStorage (nenhuma chamada a supabase/dbInvoke no arquivo).
- **Correção proposta:** Em useFavoritesStore.ts, quando houver sessão, espelhar add/remove nas listas remotas (hooks de collections/favoritos já existentes em src/hooks/collections/useCollections.ts) mantendo o localStorage como cache offline; ProductCard.tsx:407 passa a usar a mutação remota.

### `PENDENTE-CODIGO` · tamanho medio

Busca Avançada de Preço só considera 3.000 produtos de 7.990 e não avisa que cortou.

- **Risco se ficar como está:** Sem termo de busca, o usuário vê resultado de preço sobre 3.000 produtos e acredita que é o catálogo inteiro: 4.990 produtos ficam invisíveis sem nenhum aviso.

- **Evidência:** src/pages/advanced-price-search/useAdvancedPriceSearch.ts:35 limit: 3000; SQL prod: v_products_public total=7990; grep por 'truncad|limite de' na pasta advanced-price-search = 0 ocorrências.
- **Correção proposta:** Em useAdvancedPriceSearch.ts: mover o filtro de preço/técnica para o servidor (RPC ou query paginada em v_products_public) ou, no mínimo, expor um flag isTruncated quando products.length === limit e renderizar o aviso na tela da busca.

### `PENDENTE-CODIGO` · tamanho grande

Áreas de gravação (impressão) continuam fora do pipeline de importação Silver.

- **Risco se ficar como está:** Área de gravação importada do fornecedor não chega ao catálogo: a simulação de gravação e o preço por área dependem de cadastro manual e ficam desatualizados a cada sync.

- **Evidência:** SQL prod 2026-12-02: to_regclass('public.produtos_padronizacao_print_areas') = NULL; funções com 'print_area' no nome são apenas fn_kit_print_area_normalizar_eixos, fn_validate_print_area_dimensions e update_print_area_images_updated_at — não existem fn_standardize_print_areas nem fn_promote_print_areas_of_parent.
- **Correção proposta:** Migrations em supabase/migrations/: (1) tabela produtos_padronizacao_print_areas (camada Prata) com hash canônico; (2) fn_standardize_print_areas(p_raw_id) lendo supplier_products_raw; (3) fn_promote_print_areas_of_parent para herdar do produto pai; (4) ligar nas funções de promoção Prata->Ouro existentes; (5) teste de paridade de preço de gravação antes de aplicar. Aplicar por db-apply-migration.yml.

### `PENDENTE-CODIGO` · tamanho medio

Fila de upload de fotos XBZ parada desde julho: 802 pending + 50 presos em 'uploading', sem cron que a processe.

- **Risco se ficar como está:** É a causa de 705 dos 788 produtos sem imagem: as fotos existem no fornecedor e estão paradas na fila há 4 meses.

- **Evidência:** SQL prod 2026-12-02: xbz_gallery_staging uploaded=17.772, pending=802, uploading=50 (idêntico à medição de 2026-11-20); max(updated_at) dos 852 não concluídos = 2026-07-30 11:51. cron.job com nome ilike '%xbz%|%upload%|%galler%' lista xbz-site-scrape, xbz-stock-sync, xbz-enrich-gold-extractors, asia-image-uploader — nenhum uploader de xbz_gallery_staging.
- **Correção proposta:** Migration em supabase/migrations/ criando o cron.job do uploader XBZ (espelhar o asia-image-uploader, jobid 278) e um reset dos 50 registros travados em 'uploading' há mais de 1h; aplicar por db-apply-migration.yml.

### `PENDENTE-DECISAO` · tamanho grande

Compartilhar favoritos/coleções/comparação não funciona: não existe rota pública por token nem botão que gere o link.

- **Risco se ficar como está:** Compartilhar lista/coleção/comparação é anunciado, mas hoje não há nem como gerar o link — o usuário procura o botão e não acha.

- **Evidência:** SQL prod: colunas share_token/share_expires_at existem em collections, user_comparisons e magic_up_public_shares. src/routes/public-routes.tsx: a única rota pública com token é '/revista-publica/:token' (linha 58). grep por shareToken|share_token em src/components e src/pages = 0 ocorrências (nenhuma UI gera ou copia o link); o campo só é escrito em src/hooks/collections/useCollections.ts:371-372.
- **Correção proposta:** Pergunta para o dono: cliente pode abrir uma lista/comparação compartilhada sem fazer login? Se sim: rota pública '/lista/:token' + '/comparacao/:token' em src/routes/public-routes.tsx, policy de leitura anônima por token em collections/user_comparisons (migration) e botão 'copiar link' na UI de coleções e comparação. Se não: remover as colunas share_token e o código morto em useCollections.ts.

### `PENDENTE-DECISAO` · tamanho grande

fn_standardize_variant ainda tem desvio hardcoded por fornecedor e não existe teste de paridade; 2 das 6 migrations silver_depara seguem só no repositório.

- **Risco se ficar como está:** Hoje nada quebra para o usuário: é dívida técnica. O risco é de regressão futura — cada fornecedor novo exige mexer na função crítica que padroniza cor/tamanho/preço, e não há teste de paridade para pegar erro antes de ir ao ar.

- **Evidência:** SQL prod 2026-12-02: pg_get_functiondef(fn_standardize_variant) declara v_SPOT/v_XBZ/v_ASIA/v_SM e ramifica em 'IF r.supplier_id = v_SPOT THEN' + 3 ELSIF. Nenhuma função com 'parity' no nome existe no banco. supabase_migrations.schema_migrations tem 20260610120001, 120200, 120300 e 120400 aplicadas, mas NÃO 20260610120100 (helper_sm_hex) nem 20260610120500 (parity_check), que estão no repo (git ls-tree origin/main supabase/migrations).
- **Correção proposta:** Pergunta ao dono: vale gastar o esforço de unificar a padronização dos 4 fornecedores agora, com risco de mudar preço/cor de produto já no ar? Se sim: rebasear 20260610120400_silver_depara_05 sobre a função viva, aplicar 20260610120100 e 20260610120500, semear supplier_field_mappings (hoje 64 regras ativas em 5 fornecedores) e exigir diff zero no parity_check antes de promover. Se não: remover as 2 migrations órfãs do repositório para o log de migrations parar de divergir.

### `PENDENTE-DONO` · tamanho medio

215 dos 261 códigos NCM continuam sem alíquota de IPI, sem conferência do contador.

- **Risco se ficar como está:** Imposto calculado errado em orçamento e venda para os produtos ligados a esses 215 NCM — risco fiscal direto.

- **Evidência:** SQL prod 2026-12-02: select count(*) from ncm_codes = 261; where ipi_rate is null = 215.
- **Correção proposta:** Dono/contador fecha a planilha TIPI oficial; depois migration em supabase/migrations/ que faz UPDATE em ncm_codes.ipi_rate por código, com coluna de origem (source='tipi_<ano>'), aplicada pelo workflow db-apply-migration.yml.

### `PENDENTE-DONO` · tamanho pequeno

As 14 embalagens ativas estão sem acabamento preenchido (e 1 sem medida interna).

- **Risco se ficar como está:** Kit montado nessas caixas sai sem a informação de acabamento no orçamento e no PDF do cliente; a caixa sem medida interna pode gerar plano de volume e frete errados.

- **Evidência:** SQL prod 2026-12-02: products product_type='packaging' and is_active → total=14, packaging_finish null=14, sem medida interna (internal_width/height/length)=1. A tela de cadastro já tem o campo: src/components/admin/products/sections/ProductPackagingSection.tsx:184-189 (Select de packaging_finish).
- **Correção proposta:** Dono informa acabamento/fechamento das 14 caixas (a tela /admin/cadastros já grava) ou entrega a lista e um agente aplica por migration de UPDATE. Consumidor do dado: src/hooks/kit-builder/useKitBuilderTransformers.ts:104.

### `PENDENTE-DONO` · tamanho medio

Modelo componente -> local de gravação -> técnica está vazio em produção, embora a tela de cadastro exista.

- **Risco se ficar como está:** Personalização por componente no orçamento não tem dado nenhum: a tela abre vazia e o vendedor não consegue escolher local de gravação por peça do produto.

- **Evidência:** SQL prod 2026-12-02: product_components=0, product_component_locations=0, product_component_location_techniques=0. CRUD completo existe e está acessível: src/components/admin/personalization-manager/usePersonalizationManager.ts:218,241,253 (components), 272,298,310 (locations), 327,350,364 (techniques), renderizado por src/pages/tools/EngravingRegistrationPage.tsx:68 dentro de src/pages/admin/AdminCadastrosPage.tsx:201 (/admin/cadastros). RLS permite insert de admin (policies 'Admins insert components' etc.).
- **Correção proposta:** Nada a programar: o dono (ou um agente com login admin) precisa cadastrar componentes, locais e técnicas de pelo menos os produtos personalizáveis mais vendidos na aba de gravação de /admin/cadastros. Se a decisão for não usar esse modelo, remover o leitor src/components/admin/personalization/usePersonalizationData.ts:123,139,175 e a aba.

### `PENDENTE-DONO` · tamanho medio

71 produtos ativos sem NCM (alerta critical ligado) e schema divergente da baseline certificada.

- **Risco se ficar como está:** Produto sem NCM não calcula imposto na venda; e com o drift aceso o alerta de alteração indevida do banco (bot Lovable) perde valor porque está sempre ligado.

- **Evidência:** SQL prod 2026-12-02 em v_system_alerts: PRODUCTS_NO_NCM severidade=critical detalhe=71; SCHEMA_DRIFT_DETECTED detalhe='cols +606/-44/~0; tabelas +62/-6 (baseline=certified_baseline_20260627_v3_post_lovable_audit; verificado 2026-12-02 02:11)'. A parte estrutural do item (view sem CRITICAL e drift silencioso) está RESOLVIDA: a view já tem severidade critical e o bloco schema_drift.
- **Correção proposta:** NCM: dono informa o NCM dos 71 produtos (tela de cadastro já grava products.ncm_id) ou aprova regra de herança por categoria. Drift: recertificar a baseline (migration que atualiza schema_signature_drift_log/baseline_label) depois de conferir as 62 tabelas novas, senão o alerta fica warning permanente e ninguém olha mais.

## edge-functions

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi as 20 linhas P1 do arquivo (itens #3 a #22). Nenhuma estava marcada como 'Superado'. 15 continuam pendentes e 5 ja estao resolvidas na main/producao.

RESOLVIDOS (nao reportados acima, com a evidencia):
- #12 e #21 (drift entre codigo e producao; sao a mesma pendencia, juntei): as 111 edge functions foram redeployadas em 2026-12-01 entre 14:37 e 14:53 UTC (list_edge_functions: updated_at de todas as 111 cai em 2026-12-01), e o edge-functions-drift-check.yml voltou a passar — runs 46672878454 (14:54, success) e 46677315899 (15:17, success), depois de falhar de 11-20 a 2026-12-01 12:14. Houve 8 execucoes workflow_dispatch de deploy-edge-functions.yml em 2026-12-01, todas success. A issue #1895 segue aberta, mas o ultimo comentario dela e de 2026-10-30; e burocracia, nao drift.
- #13 (ROLE_RANK admin no webhook-dispatcher nao deployado): o fix esta na main em supabase/functions/_shared/dispatcher-auth.ts:30-36 (admin: 2, supervisor: 2) e webhook-dispatcher foi redeployada em 2026-12-01T14:53Z (v317) com drift verde. Conta admin nao e mais bloqueada.
- #17 (materials-api com auth decorativa): a auditoria pedia 'exigir usuario OU documentar como publico'. Esta documentada em supabase/functions/_shared/edge-authz-manifest.ts:69 ('materials-api': category public, rationale 'Catalogo de materiais publico'), e em producao a funcao esta com verify_jwt=true, ou seja o gateway ja exige JWT. O bloco decorativo em materials-api/index.ts:41-52 (getUser cujo resultado so vai para console.log) e codigo morto cosmetico, nao P1.
- #18 (verify_jwt sem revisao formal por categoria): a revisao existe hoje — .security/edge-functions-verify-jwt-false-allowlist.json tem as 36 funcoes com verify_jwt=false, cada uma com category e justificativa em texto, e scripts/check-edge-verify-jwt-allowlist.mjs faz o gate (recusa funcao nova sem entrada e placeholder sem revisao humana). A contagem de producao hoje e 75 com verify_jwt=true e 36 com false (a auditoria dizia 7 true). O que restava do item (teste por funcao nas categorias nao-sensiveis) e exatamente a mesma lacuna do item #14, entao juntei os dois: esta reportada uma unica vez, no item do gate de autorizacao.

OBSERVACAO sobre o item #4: a auditoria pedia tres coisas. Reportei duas (cdn.gpteng.co na CSP e as 5 edges test-* publicadas). A terceira — trocar String.fromCharCode(42) por '*' literal em supabase/functions/_shared/cors.ts:20 — NAO e defeito: o proprio arquivo documenta em :17-19 que a constante e computada de proposito para o gate E95 de CI nao dar falso positivo, e ela so e usada em buildPublicCorsHeaders (:241), que serve endpoints publicos por design. Trocar por literal quebraria o gate.

NAO FICOU NADA DE FORA. O unico ponto que nao consegui fechar por limite de ferramenta e o item #22: o MCP de producao e somente leitura e nao tem como listar os secrets de edge function do painel do Supabase, entao nao da para afirmar se ELEVENLABS_API_KEY existe no painel (fallback de env). O que conferi e esta provado: a linha no banco esta is_active=true com valor vazio, e o codigo cai para o env quando o banco vem vazio. Por isso classifiquei como PENDENTE-DONO, nao como quebrado.

</details>

### `PENDENTE-CODIGO` · tamanho medio

A allowlist de destino do webhook-dispatcher e a lista fixa de CDNs de imagem de fornecedor; nao existe forma de o admin liberar um host, entao qualquer destino que nao seja *.supabase.co e recusado com 403.

- **Risco se ficar como está:** Hoje o admin so consegue entregar webhook para *.supabase.co. Qualquer URL de n8n, Zapier, Bitrix ou cliente final volta 403 e o admin nao tem como liberar sem deploy de codigo — o 'teste de conexao' falha e ele nao sabe por que.

- **Evidência:** supabase/functions/webhook-dispatcher/index.ts:24 importa validateExternalUrl de ../_shared/url-allowlist.ts e a usa em :164 (test mode) e :329 (despacho real), recusando com 403 allowlist_blocked. supabase/functions/_shared/url-allowlist.ts:26-42 ALLOWED_HOSTS = imagedelivery.net, cdn.xbzbrindes.com.br, spotgifts.com.br, cdndeprodutos.azureedge.net, s.asiaimport.com.br, 88brindes.com.br; :46-49 ALLOWED_HOST_SUFFIXES = supabase.co, supabase.in. Nenhuma tabela/env de allowlist de webhook: grep por allowlist em _shared nao retorna fonte dinamica.
- **Correção proposta:** Separar a allowlist de SSRF de catalogo da allowlist de destino de webhook: criar tabela public.webhook_allowed_hosts (host, criado_por, motivo) com RLS para admin, uma funcao de leitura em supabase/functions/_shared/ que una essa tabela as regras de IP privado de url-allowlist.ts, trocar validateExternalUrl por ela em webhook-dispatcher/index.ts:164,329, e uma tela/secao em /admin/conexoes para o admin liberar host. Teste com host fora da lista como evidencia.

### `PENDENTE-CODIGO` · tamanho medio

Os 9 testes de edge function marcados como pendentes continuam desligados, e o arquivo nao tem um unico teste ativo.

- **Risco se ficar como está:** Nenhum impacto direto para o usuario. O efeito e que regressao nessas edges (CRM offline devolvendo 500, vazamento de erro interno, logout global) passa no CI sem ser notada.

- **Evidência:** tests/p0/edge-functions-failing.test.ts: it.todo em :33 (full-op-diagnostics), :96 (e2e-cleanup), :99 (force-global-logout), :102 (nenhuma edge vaza error unknown); it.skip em :57 e :70 (crm-db-bridge), :79 (external-db-bridge), :93 (connections-auto-test) — 4 todo + 5 skip, 0 it() ativo. tests/edge-functions/catalog-integration.test.ts:8,9 mais 2 it.todo (categories-api, product-webhook).
- **Correção proposta:** Escrever os 9 casos de tests/p0/edge-functions-failing.test.ts e os 2 de tests/edge-functions/catalog-integration.test.ts contra as edges correspondentes (o padrao de suite live ja existe em tests/edge-functions/live/_live-suite.ts, que se auto-skipa sem credencial), e ligar o arquivo no comando de teste.

### `PENDENTE-CODIGO` · tamanho grande

A cotacao de frete com transportadora (lado Loggi) nunca foi escrita: o contrato zod do lado Promo existe mas ninguem o chama e o endpoint POST /freight-quote nao existe em lugar nenhum.

- **Risco se ficar como está:** O usuario nao consegue cotar frete com transportadora em nenhum lugar do sistema. O motor de frete calcula caixas e peso, mas nao existe o passo que devolve preco e prazo — a funcionalidade de frete para o cliente final nao existe.

- **Evidência:** docs/frete/contrato-cotacao-loggi.md:4-5 diz 'O lado Loggi (supabase/functions/_shared/freightQuoteContract.ts) deve ser escrito a partir do bloco abaixo'. git ls-tree origin/main supabase/functions/_shared/ | grep -i freight = vazio. git grep 'freight-quote' origin/main -- supabase/ src/ = 0 resultados. src/lib/freight/quoteContract.ts e src/lib/freight/rankQuotes.ts existem, mas rankQuotes( so aparece na propria definicao (rankQuotes.ts:72) e nos testes — nenhum chamador em src/.
- **Correção proposta:** Escrever supabase/functions/_shared/freightQuoteContract.ts com o zod do bloco de contrato (hash sha256 ad08f297... no rodape do doc), criar a edge que responde POST /freight-quote com header x-service-key, rate limit 60/min e os erros 400/401/429/502/504 do doc, e ligar src/lib/freight/quoteContract.ts + rankQuotes.ts no fluxo de orcamento. O segredo x-service-key precisa do dono.

### `PENDENTE-CODIGO` · tamanho medio

O roteador de IA reserva a cota antes de escolher o modelo e nunca encerra a reserva, deixando uma linha 'pendente' por chamada que conta dobrado na cota do usuario por 5 minutos.

- **Risco se ficar como está:** Quem usa IA perto do limite mensal e bloqueado antes da hora: cada chamada conta duas vezes durante 5 minutos, e chamada que nem chegou a rodar (funcao sem routing) tambem queima cota.

- **Evidência:** supabase/functions/_shared/ai-router/index.ts:201 acquireAiQuota(...,'router-pending') acontece antes de :219 getRouting e antes da filtragem de candidatos. A reserva devolve quota.log_id, mas log_id nunca e usado no arquivo (grep log_id = so :473 p_usage_log_id de outro fluxo) e o sucesso grava uma linha NOVA via logAiUsage em :353. DB: acquire_ai_quota faz INSERT em ai_usage_logs com status='pending'; check_ai_quota conta status!='error' incluindo pending dos ultimos 5 min. SQL producao: 46 linhas com model='router-pending' em ai_usage_logs (todas viraram status='error' pelo cron), de 2026-06-23 a 2026-11-24.
- **Correção proposta:** Em supabase/functions/_shared/ai-router/index.ts: mover o acquireAiQuota de :201 para depois de getRouting e da montagem de candidates (apos :260), e em todos os ramos de saida (sucesso, no_routing, AdapterError, catch) encerrar a reserva — atualizar a linha quota.log_id para success/error em vez de inserir uma segunda linha em :353. Alternativa menor: passar quota.log_id para logAiUsage e fazer UPDATE.

### `PENDENTE-CODIGO` · tamanho pequeno

A CSP de producao ainda libera o script da Lovable (cdn.gpteng.co) sem ninguem carregar esse script, e as 5 edges de teste continuam publicadas em producao.

- **Risco se ficar como está:** Risco baixo: o dominio liberado na CSP amplia a superficie de XSS sem necessidade, e as edges de teste continuam no ar mas exigem papel dev. Nenhum impacto direto no uso diario.

- **Evidência:** vercel.json:121 script-src inclui https://cdn.gpteng.co, e git grep gpteng fora de docs/ so acha essa linha (index.html nao carrega o script). Producao (list_edge_functions): test-cart-concurrency v130, test-cart-limit v132, test-cart-rls v128, test-contract-orchestrator v241, test-inventory-orchestrator v236 — todas ACTIVE, redeployadas em 2026-12-01.
- **Correção proposta:** Remover 'https://cdn.gpteng.co' do script-src em vercel.json:121 (o Lovable pode readicionar; se readicionar, rodar as duas guardas de Comandos). Para as edges de teste, decidir com o dono: elas estao protegidas por authorize(dev) (supabase/functions/_shared/edge-authz-manifest.ts:162,163,187,188,189), entao o risco e baixo; despublicar exige delete no painel ou um passo novo no workflow, que hoje nao existe.

### `PENDENTE-CODIGO` · tamanho pequeno

Nao existe caminho de rollback de edge function: o workflow oficial nao aceita nem SHA nem versao anterior.

- **Risco se ficar como está:** Se um deploy de edge quebrar o checkout, o orcamento ou o CRM, nao ha botao de voltar: a correcao depende de abrir PR, mergear e redeployar — minutos ou horas com o sistema quebrado para o usuario.

- **Evidência:** .github/workflows/deploy-edge-functions.yml:10-41 — os inputs de workflow_call e workflow_dispatch sao apenas function_name, functions_json e dry_run; nenhum input de ref/sha/versao. git grep -il rollback em .github/workflows/ retorna db-apply-migration.yml, deploy-vercel.yml, quote-number-hardening-verify.yml, sentinel-self-test.yml — nada de edge. git ls-tree scripts/ | grep -i rollback = so faxina-rollback.sql e faxina-rollback-tier1.sql.
- **Correção proposta:** Adicionar input 'ref' (SHA ou tag) ao workflow_dispatch de .github/workflows/deploy-edge-functions.yml e usa-lo no actions/checkout (hoje fixo em github.sha nas linhas 74 e 222), mais um scripts/rollback-edge-function.sh que recebe nome + SHA. Atualizar docs/DEPLOYMENT.md, que ainda aponta caminho nao-oficial (MCP deploy_edge_function).

### `PENDENTE-CODIGO` · tamanho medio

As respostas de edge function chegam ao front sem nenhuma validacao em tempo de execucao: o tipo e apenas um cast.

- **Risco se ficar como está:** Se uma edge mudar o formato da resposta, o front aceita o dado errado e quebra depois, longe da causa — a tela mostra campo vazio ou NaN em vez de um erro claro.

- **Evidência:** src/lib/edge/safeInvokeCall.ts:219 'return { data: (data ?? null) as T | null, error: null }' e :314 '(raw.body as T)'; o arquivo nao tem nenhuma ocorrencia de 'zod' ou 'schema' (git grep -iE 'zod|schema' origin/main -- src/lib/edge/ = vazio; a pasta tem so invokeBottlenecks.ts, invokeExport.ts, invokeTelemetrySink.ts e safeInvokeCall.ts).
- **Correção proposta:** Adicionar um campo opcional responseSchema?: ZodType<T> em InvokeOptions (src/lib/edge/safeInvokeCall.ts) e, quando presente, trocar o cast de :219 e :314 por safeParse, devolvendo o erro padrao de 'client' quando falhar. Aplicar primeiro nos fluxos de quotes, carrinho e CRM.

### `PENDENTE-CODIGO` · tamanho pequeno

Chamadas HTTP externas sem timeout em 5 edges, inclusive nas duas do webhook-dispatcher; o inventario pedido nunca foi gerado.

- **Risco se ficar como está:** Um destino de webhook que aceita a conexao e nao responde prende a edge ate a plataforma matar o isolate: a entrega nao falha nem tenta de novo, fica pendurada. Em validate-access o mesmo trava o login de quem depende da checagem de IP.

- **Evidência:** supabase/functions/webhook-dispatcher/index.ts:185 e :349 fetch(hook.url,{method:'POST',headers,body}) sem signal. github-credentials-test/index.ts:103,161,225; product-visual-search/index.ts:160; analyze-logo-colors/index.ts:81; validate-access/index.ts:28 (fetch para http://ip-api.com sem signal). ls docs/qa | grep -i timeout = vazio (docs/qa/edges-fetch-sem-timeout.md nao existe).
- **Correção proposta:** Aplicar signal: AbortSignal.timeout(ms) nos 8 fetches citados (10s para webhook-dispatcher:185,349; 5s para validate-access:28 e analyze-logo-colors:81; 15s para github-credentials-test e product-visual-search) e gerar docs/qa/edges-fetch-sem-timeout.md com a varredura. Idealmente trocar por fetchWithBreaker/fetchWithTimeout de _shared.

### `PENDENTE-CODIGO` · tamanho pequeno

O assistente de IA do kit (kit-ai-builder) nao tem nenhum limite de gasto por usuario e nao registrou uma unica chamada real de telemetria.

- **Risco se ficar como está:** Um unico usuario pode gerar kits por IA sem teto e estourar a fatura do gateway. E como nao ha telemetria real registrada, o dono nao consegue ver quanto gastou nem quem gastou.

- **Evidência:** supabase/functions/kit-ai-builder/index.ts:36 so chama requireRole(authCtx,'agente'); nao ha acquireAiQuota, checkRateLimit nem callAiForFunction no arquivo (grep por rate.?limit|acquireAiQuota|callAiForFunction retorna so logAiUsage em :58). SQL producao: SELECT function_name,status,count(*) FROM public.ai_usage_logs WHERE function_name='kit-ai-builder' = 0 linhas.
- **Correção proposta:** Em supabase/functions/kit-ai-builder/index.ts, antes de resolveAiApiKey, chamar acquireAiQuota(authCtx.userId,'kit-ai-builder',MODEL) de ../_shared/ai-usage.ts e devolver 429 com QuotaExceededError quando allowed=false (mesmo padrao do _shared/ai-router/index.ts:201); medir duration_ms do inicio do handler, nao so do gateway. Depois, uma chamada real pela UI do kit para provar que a linha aparece em ai_usage_logs.

### `PENDENTE-CODIGO` · tamanho medio

O gate de autorizacao e o teste de bypass so verificam de fato as categorias supervisor e dev; as 58 edges 'authenticated', 'service' e 'scoped' passam por declaradas sem nenhuma checagem de enforcement.

- **Risco se ficar como está:** Uma dessas 58 edges pode perder a checagem de login ou de escopo num refactor e o CI passa verde. Para o usuario isso aparece como dado de outro vendedor aparecendo no painel, sem nenhum alerta previo.

- **Evidência:** scripts/check-edge-authorization.mjs:120 'if (!ROLE_REQUIRED[entry.category]) continue; // so validamos supervisor/dev', com ROLE_REQUIRED definido em :90-93 apenas para supervisor e dev. tests/security/edge-authz-bypass.test.ts:40-42 filtra SENSITIVE por category==='supervisor'||category==='dev'. Saida real do gate: 'Edges no FS: 112 / authenticated 47, dev 26, public 23, scoped 4, service 7, supervisor 5 / OK (112/112 declaradas e enforced)' — a mensagem diz 112 enforced, mas so 31 sao conferidas.
- **Correção proposta:** Em scripts/check-edge-authorization.mjs, estender ROLE_REQUIRED (ou um segundo bloco) para authenticated/service/scoped: authenticated exige authenticateRequest/authorize(req) no index.ts; service exige comparacao de secret em tempo constante (timingSafeEqual) ou x-cron-secret; scoped exige filtro por seller_id/user_id. Em tests/security/edge-authz-bypass.test.ts:40, incluir authenticated e scoped no filtro SENSITIVE. Corrigir a mensagem final para contar so o que foi verificado.

### `PENDENTE-DECISAO` · tamanho medio

A edge do assistente de mockup esta publicada e rodando em producao, mas nenhuma tela do sistema a chama.

- **Risco se ficar como está:** Funcionalidade prometida que o usuario nao encontra em nenhuma tela. Enquanto isso, a funcao fica no ar consumindo infraestrutura e aparecendo nas auditorias como superficie de ataque sem dono.

- **Evidência:** Producao (list_edge_functions): mockup-assistant ACTIVE v7, verify_jwt=true, redeployada em 2026-12-01T14:47Z. supabase/config.toml:122 [functions.mockup-assistant]. git grep 'mockup-assistant' origin/main -- src/ = 0 resultados.
- **Correção proposta:** Pergunta ao dono: o assistente de mockup (IA que sugere ajustes no mockup) deve existir na tela ou foi abandonado? Se deve existir: criar hook src/hooks/mockup/useMockupAssistant.ts com invokeEdgeSafe('mockup-assistant') e ligar no painel de mockup (src/components/mockup/). Se nao: remover a pasta supabase/functions/mockup-assistant, a entrada em supabase/config.toml:122 e despublicar a funcao.

### `PENDENTE-DECISAO` · tamanho medio

Doze contratos de edge passaram da data de desligamento da versao 1 e continuam com a v1 como padrao; o desligamento nunca aconteceu.

- **Risco se ficar como está:** Nada quebra para o usuario hoje (o sunset e so um header informativo). O custo e de governanca: a documentacao e os headers prometem um desligamento que nunca ocorre, e a v1 fica mantida para sempre.

- **Evidência:** git grep defaultVersion em supabase/functions/_shared/contracts/schemas/: 15 arquivos com "1", so webhook-inbound.ts:52 com "2". Sunsets ja vencidos (hoje 2026-12-02): product-webhook.ts:211 2026-08-31; webhook-dispatcher.ts:67 2026-09-30; bi-copilot.ts:36, kit-ai-builder.ts:71, market-intelligence-insights.ts:48, send-transactional-email.ts:40, step-up-verify.ts:79 todos 2026-10-31; ownership-audit.ts:26, ownership-repair.ts:31, simulation-orchestrator.ts:42, sync-external-db.ts:52, trends-insights.ts:26 todos 2026-11-30. supabase/functions/_shared/contracts/versioning.ts:75-85 so acrescenta os headers Deprecation e Sunset — nao recusa nada.
- **Correção proposta:** Pergunta ao dono: pode desligar de vez a versao antiga desses 12 contratos, sabendo que qualquer integracao externa que ainda mande a v1 vai parar de funcionar? Se sim: trocar defaultVersion para "2" nos 12 schemas e, em versioning.ts, recusar a versao depreciada com 410 depois da data de sunset. Se nao: adiar as datas no proprio schema para nao ficar mentindo.

### `PENDENTE-DECISAO` · tamanho medio

Webhook de eventos de orcamento esta morto: o cron que drena o outbox esta desligado, nenhum gatilho enfileira evento de orcamento e nunca houve uma entrega.

- **Risco se ficar como está:** O admin cadastra um webhook em /admin, ve 'ativo', e nenhum evento de orcamento sai nunca. Integracao externa (Champions/CRM) baseada nesses eventos simplesmente nao recebe nada, sem erro visivel.

- **Evidência:** SQL producao: cron.job jobid=202 'process-webhook-outbox' schedule='* * * * *' active=false. SELECT count(*) FROM public.webhook_outbox = 0. SELECT count(*) FROM public.webhook_deliveries = 0 (nenhuma entrega desde sempre). public.outbound_webhooks: total=1, ativos=1 (criado 2026-07-09). pg_trigger: a unica trigger que chama dispatch_quote_webhook_event e trg_dispatch_webhook_kit_share em kit_share_tokens — nada em quotes. Edge process-webhook-outbox nao existe no repo nem em producao (list_edge_functions, 111 funcoes).
- **Correção proposta:** Pergunta ao dono: o webhook de eventos de orcamento deve funcionar? Se sim: (1) migration criando trigger AFTER INSERT/UPDATE em public.quotes que chame public.dispatch_quote_webhook_event; (2) migration reativando cron.job 202 (fn_process_webhook_outbox_batch ja existe e esta correta); (3) configurar o secret de endpoint que fn_process_webhook_outbox_batch le via get_edge_function_secret. Se nao: remover outbound_webhooks/webhook_outbox da UI de admin para o dono nao configurar algo que nunca dispara.

### `PENDENTE-DECISAO` · tamanho pequeno

A segunda barreira de seguranca do e2e-cleanup (so apagar o que esta marcado [E2E]) cobre apenas quotes; as outras 6 tabelas apagam por seller_id/user_id direto.

- **Risco se ficar como está:** Risco baixo hoje, porque a allowlist de email ja e fail-closed. Mas se um email real entrar na allowlist por engano, os pedidos, notificacoes e favoritos desse usuario sao apagados sem rede de protecao.

- **Evidência:** supabase/functions/e2e-cleanup/index.ts:421 E2E_CLIENT_NAME_PREFIX='[E2E]%' aplicado no lookup e no delete de quotes (:421-461); :464-489 const tables = [orders, workspace_notifications, follow_up_reminders, mockup_drafts, generated_mockups, favorites] deletadas apenas por .eq(column,userId). A allowlist de email e fail-closed (:251-252), e o deploy ja saiu: producao e2e-cleanup v313 de 2026-12-01T14:38Z (a auditoria viu v309 de 2026-11-13).
- **Correção proposta:** Pergunta ao dono: vale marcar tambem pedidos, notificacoes, lembretes, mockups e favoritos de teste com um prefixo [E2E], ou a allowlist de email ja basta? Se sim: adicionar coluna/convencao de marcacao e um filtro .like por tabela em e2e-cleanup/index.ts:464-489. Se nao: registrar o porque em docs/qa (a auditoria aceita as duas saidas).

### `PENDENTE-DONO` · tamanho pequeno

A chave da ElevenLabs esta cadastrada como ativa no banco com valor vazio; o painel de admin mostra a integracao de voz como configurada quando pode nao estar.

- **Risco se ficar como está:** Se a chave nao estiver no painel, o usuario clica em ouvir/narrar e recebe erro, enquanto o admin ve a integracao ElevenLabs marcada como ativa.

- **Evidência:** SQL producao: SELECT provider,secret_name,is_active,length FROM public.integration_credentials WHERE secret_name ILIKE '%ELEVEN%' -> elevenlabs / ELEVENLABS_API_KEY / is_active=true / length=0 / updated_at 2026-11-19. supabase/functions/_shared/credentials.ts:447 'if (!error && data?.secret_value)' — string vazia e falsy, entao cai para Deno.env.get(name) em :475; supabase/functions/elevenlabs-tts/index.ts:50-52 lanca 'ELEVENLABS_API_KEY is not configured' se nada resolver.
- **Correção proposta:** Dono confirma no painel do Supabase (Edge Functions > Secrets) se ELEVENLABS_API_KEY existe com valor. Se existir, preencher ou desativar (is_active=false) a linha vazia em integration_credentials para a tela de admin parar de mentir. Se nao existir, cadastrar a chave. Depois: uma chamada real de TTS como evidencia.

## clientes-crm-integracoes

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi as 17 linhas P1 do arquivo (linhas 19 a 35 de docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/clientes-crm-integracoes.md, itens #2 a #18 da tabela) — nenhum corte. Resolvido desde a auditoria: 1 item. O item #7 (receive-crm-callback descartava reenvio do CRM apos falha da RPC) ESTA FEITO: supabase/functions/receive-crm-callback/index.ts:255-279 agora consulta o campo result do evento duplicado e, quando result='error', reaplica o evento (log 'crm_callback_retry_after_error') em vez de devolver duplicate_ignored; o duplicate_ignored ficou so para result diferente de 'error' (:269-272). Juntei dois itens: #17 (tela e hooks BitrixSyncPageV2/useBitrixSync) entrou no item do Bitrix (#16), porque e a mesma decisao do dono e a mesma evidencia — reportar separado contaria duas vezes. Os itens #3 e #4 (fases C.2 e C.3 do Bitrix) ficaram na lista mas estao bloqueados por essa mesma decisao; se o dono desligar o Bitrix, os tres caem juntos. Duas correcoes de rumo contra a auditoria: (a) no item #2 (Promo Champions) a auditoria afirma destino inexistente/NXDOMAIN, e o banco mostra o oposto — webhook_dispatcher_log tem http_status=200 e corpo {"ok":true,"status":"processed"} daquele mesmo host em 2026-09-04; nao consegui testar DNS porque neste sandbox nenhum host *.supabase.co resolve (nem o canonico), entao o que falta de verdade e acesso de leitura ao projeto rapjswienfhkobhlamxb e religar o job dispatcher-log-sync (active=false) para voltar a gravar o status das entregas; (b) no item #18 a auditoria fala de erro 500 em resolveCrmUserId e eu nao achei nenhum 500 — nas ultimas 24h o crm-db-bridge respondeu 60 POST com 403 e 42 com 200, o que casa com o caminho "Vendedor nao mapeado no CRM" (index.ts:537) e nao com falha de codigo. Nao conferivel por limite de ferramenta: os valores dos secrets de edge (SENTRY_DSN_SERVER, PROMO_CHAMPIONS_WEBHOOK_SECRET) — public.integration_credentials nao tem linha para nenhum dos dois e o vault tem CHAMPIONS_RECEIVE_QUOTE_SYNC_URL e WEBHOOK_DISPATCHER_SECRET, mas resolveCredential tambem le variavel de ambiente da edge, que o MCP nao expoe; e o schema do CRM externo (pgxfvjmuubtbowutlide), que so e alcancavel pela edge crm-db-bridge. Nenhuma escrita foi feita: so leitura de arquivo, git show origin/main (HEAD 82aaacf3b), SELECTs e query_logs.

</details>

### `PENDENTE-CODIGO` · tamanho pequeno

Auto-preenchimento de endereco por CEP (ViaCEP) e bloqueado pela CSP em producao

- **Risco se ficar como está:** Cadastro de fornecedor/cliente nao preenche endereco pelo CEP em producao; quem digita o CEP ve o campo vazio sem erro visivel (o catch devolve null).

- **Evidência:** src/utils/viacep.ts:20 faz fetch do browser para https://viacep.com.br/ws/<cep>/json/ (usado em src/components/admin/products/new-supplier/useNewSupplierForm.ts:10 e src/components/admin/suppliers-manager/useSuppliersManager.ts:12). vercel.json:121 define connect-src 'self' ... sem viacep.com.br, e a politica e enforce (report-uri .../csp/enforce). Nenhum proxy de CEP em supabase/functions.
- **Correção proposta:** Duas saidas de baixo risco: acrescentar https://viacep.com.br ao connect-src em vercel.json:121 (1 linha), ou criar uma edge fina cep-lookup e trocar o fetch de src/utils/viacep.ts para supabase.functions.invoke. Preferir a edge se nao se quiser abrir host externo na CSP.

### `PENDENTE-CODIGO` · tamanho pequeno

Alerta de falha do CRM (crm-callback-alerts) continua sem agendamento: se o CRM cair, ninguem e avisado

- **Risco se ficar como está:** Callback do CRM falhando passa silencioso; so se descobre quando alguem abre o painel ou um orcamento nao atualiza.

- **Evidência:** A edge esta no repo (supabase/functions/crm-callback-alerts/index.ts) e deployada (list_edge_functions: slug crm-callback-alerts, status ACTIVE, version 89). SQL cron.job (159 jobs listados) nao tem nenhum job apontando para crm-callback-alerts. SQL: public.integration_credentials nao tem linha SENTRY_DSN_SERVER, e a propria edge avisa em index.ts:18 'Sem SENTRY_DSN_SERVER -> dry-run' (resolveCredential em index.ts:187).
- **Correção proposta:** Migration com cron.schedule chamando net.http_post para /functions/v1/crm-callback-alerts com header x-cron-secret (copiar o padrao de cleanup-notifications, jobid 9), aplicada por db-apply-migration.yml. A parte do dono: cadastrar SENTRY_DSN_SERVER (integration_credentials ou secret de edge), senao o alerta roda em dry-run e nao notifica ninguem.

### `PENDENTE-CODIGO` · tamanho pequeno

PDF white-label de comparacao le a tabela local companies, que tem 0 linhas, e nenhuma tela chama essa funcao

- **Risco se ficar como está:** Impacto baixo hoje: nenhuma tela expoe o recurso. Se alguem ligar o botao como esta, o PDF sai sempre sem logo e sem cor do cliente.

- **Evidência:** src/lib/pdf/whitelabel-comparison.ts:15-22 faz db.from('companies').select('name, brand_logo_url, brand_color'). SQL: select count(*) from public.companies = 0. git grep por whitelabel-comparison / fetchClientBranding / exportWhitelabelComparisonPDF em origin/main -- src: ocorrencias apenas dentro do proprio arquivo (nenhum importador).
- **Correção proposta:** Decidir junto com o item de Bitrix/CRM: se o cadastro de empresa vive no CRM externo, trocar fetchClientBranding para ler via crm-db-bridge (como src/hooks/crm/useCrmCompanies.ts ja faz) e ligar exportWhitelabelComparisonPDF a um botao na tela de comparacao; se ninguem quer o recurso, apagar o arquivo, que hoje e codigo morto.

### `PENDENTE-CODIGO` · tamanho grande

Os 8 testes P0 de integracoes externas continuam todos desligados

- **Risco se ficar como está:** Nao quebra nada para o usuario hoje, mas nenhuma dessas degradacoes esta protegida: uma regressao em qualquer integracao externa passa a CI verde.

- **Evidência:** tests/p0/external-integrations.test.ts em origin/main: grep -cE '^\s*it\(' = 0 e grep -cE '^\s*it\.(skip|todo)' = 8 (it.todo nas linhas 22,35,44,46,49; it.skip em 27,32,41).
- **Correção proposta:** Implementar a degradacao que cada caso cobra (cache local do catalogo quando o DB externo cai, idade do cache em stale, timeout de 10s no CNPJ, fallback de imagem no video 530, 402 do elevenlabs, 429/402 do lovable-ai, degraded por latencia no connections-auto-test) e destravar os it() correspondentes.

### `PENDENTE-CODIGO` · tamanho medio

Webhooks automaticos de orcamento, pedido e desconto nunca disparam, e o consumidor da fila esta desligado

- **Risco se ficar como está:** Nenhum sistema externo e avisado quando um orcamento muda de status, um pedido entra ou um desconto e aprovado. Quem configurou um webhook em outbound_webhooks (inclusive o 'Promo Champions Sync', active=true) nunca recebe nada: webhook_deliveries fica vazio.

- **Evidência:** SQL pg_trigger: a unica trigger que usa dispatch_quote_webhook_event e kit_share_tokens.trg_dispatch_webhook_kit_share; quotes, orders e discount_approval_requests nao tem nenhuma trigger de webhook (lista completa de triggers conferida). SQL cron.job: jobname='process-webhook-outbox' existe com schedule '* * * * *' mas active=false. SQL: select count(*) from public.webhook_outbox = 0. A funcao public.dispatch_quote_webhook_event ja existe e ja insere na outbox.
- **Correção proposta:** Migration em supabase/migrations/ recriando as triggers AFTER INSERT OR UPDATE que chamam public.dispatch_quote_webhook_event em public.quotes, public.orders e public.discount_approval_requests, e reativando o job process-webhook-outbox (cron.alter_job/cron.schedule na mesma migration). Aplicar por db-apply-migration.yml. O segredo WEBHOOK_DISPATCHER_SECRET ja esta no vault, e fn_process_webhook_outbox_batch tem fallback de URL, entao nao falta segredo.

### `RESOLVIDO` · tamanho pequeno

Contagem da confirmacao destrutiva do Connections Hub consulta coluna inexistente e sempre soma 0

- **Como foi feito:** `src/components/admin/connections/pendingDestructiveCounts.ts` passou a filtrar `inbound_webhook_events` por `created_at` (a tabela tem `created_at` e `processed_at`, nao tem `received_at`) e a propagar o erro do PostgREST em vez de somar `?? 0` — com erro, `useIntegrationsHealthCard.ts` mostra "Falha ao calcular impacto" em vez de um "0 registros" falso antes de um ato destrutivo. A mesma coluna errada estava na funcao do banco `public.cleanup_webhook_logs()`, que por isso nunca apagou nada; a correcao da funcao foi junto como migration (`supabase/migrations/20261222120000_fix_cleanup_webhook_logs_column_and_cron.sql`), junto do `cron.schedule` que faltava. Casos cobertos por `src/components/admin/connections/__tests__/pendingDestructiveCounts.test.tsx` (usa `created_at` e propaga erro).

### `RESOLVIDO` · tamanho pequeno

No Kit Maker, 'Falar com o comercial' continua jogando para /orcamentos sem levar o kit montado

- **Como foi feito:** o botão do passo de caixa (`src/components/kit-builder/BoxSelector.tsx`) deixou de navegar para `/orcamentos` e passou a abrir o WhatsApp com a composição do kit na mensagem — nome do kit (`kitName`, novo prop, alimentado por `state.kitState.name` em `KitBuilderPage.tsx`) e cada linha com quantidade e nome, mais o motivo (nenhuma caixa compatível / nenhuma caixa disponível com os filtros). A mensagem é montada por `src/lib/kit-builder/commercial-inquiry.ts`, no mesmo padrão do botão WhatsApp do resumo (`KitActionsBar.tsx`): `https://wa.me/?text=...`, sem número fixo — o vendedor escolhe a conversa. Casos cobertos por `src/lib/kit-builder/__tests__/commercial-inquiry.test.ts`.

### `PENDENTE-CODIGO` · tamanho medio

crm-callback-reprocess ainda atualiza quotes sem validar a transicao de status, e a guarda do banco nao o alcanca

- **Risco se ficar como está:** Um reprocessamento em lote pode voltar um orcamento ja aprovado/convertido para rejeitado ou expirado, no banco, sem bloqueio nenhum; o front valida mas essa rota passa por cima.

- **Evidência:** supabase/functions/crm-callback-reprocess/index.ts:46,53,59,69 montam patch.status (approved/rejected/converted/expired) e :164 faz admin.from('quotes').update(updates) direto, sem checar o status atual. A trigger trg_quotes_immutability existe, mas o corpo de fn_quotes_enforce_immutability (SQL pg_get_functiondef) comeca com dois bypasses: role service_role e 'IF auth.uid() IS NULL THEN RETURN NEW' — exatamente o contexto do client service_role da edge.
- **Correção proposta:** Validar a transicao dentro da edge antes do update (ler quotes.status atual e aceitar so os pares permitidos, os mesmos ja escritos em fn_quotes_enforce_immutability), ou melhor: criar uma RPC SECURITY DEFINER fn_crm_apply_callback(quote_id, novo_status) que aplique a matriz de transicao sem bypass e trocar o .update() por ela.

### `PENDENTE-DECISAO` · tamanho grande

Pedidos nao tem gravador nem tela: o historico de compras do cliente e sempre vazio

- **Risco se ficar como está:** A ficha do cliente (Cliente 360) promete historico de compras e produtos mais comprados e devolve sempre vazio, porque as 5 linhas de orders tem client_id NULL e nada grava novas.

- **Evidência:** SQL: select count(*) from public.orders = 5, todas criadas em 25/05 a 12/06/2026 com client_id NULL (seed). git grep em origin/main: nenhum insert/upsert em 'orders' em src ou supabase/functions; nenhuma rota de pedidos (git grep 'pedido' em src/routes = 0). Ao mesmo tempo 14 hooks leem orders, entre eles src/hooks/bi/useClientOrdersHistory.ts:52 e src/hooks/crm/useClientTopProducts.ts:25, ambos filtrando por client_id. src/services/orderService.ts:1-12 documenta a decisao 'Caminho C' (PR #99): pedidos gravados por sistema externo, UI removida.
- **Correção proposta:** Pergunta ao dono: os pedidos entram nesta aplicacao ou ficam so no CRM externo? Se ficam no CRM, trocar useClientOrdersHistory/useClientTopProducts para ler via crm-db-bridge e apagar o orderService morto; se entram aqui, falta rota, tela e o gravador que escreve em orders/order_items.

### `PENDENTE-DECISAO` · tamanho medio

Bitrix24: a edge bitrix-sync segue publicada gravando em 4 tabelas que nao existem, e nenhuma tela consome a integracao (junta os itens 16 e 17 do arquivo, que sao a mesma decisao)

- **Risco se ficar como está:** Edge publicada que quebra com erro 42P01 se alguem a acionar, e um item de menu que promete 'Sincronizacao Bitrix' sem tela nenhuma por tras.

- **Evidência:** SQL to_regclass: bitrix_clients, bitrix_deals, bitrix_sync_logs e sync_logs = NULL (todas inexistentes). supabase/functions/bitrix-sync/index.ts:172,192,200,236 grava nessas tabelas; list_edge_functions mostra slug bitrix-sync status ACTIVE version 281 (atualizada em 2026-11-26). Em src o nome so aparece como rotulo de menu (src/components/navigation/Breadcrumbs.tsx:56) e os hooks citados nao existem (git grep useBitrixSync / useBitrixSyncAsync em src = 0; nenhum arquivo *BitrixSync* em src).
- **Correção proposta:** Pergunta ao dono, em uma frase: o Bitrix24 continua sendo CRM deste sistema ou ficou so o CRM atual (crm-db-bridge)? Se ficou so o atual, um agente remove a edge bitrix-sync, o rotulo em Breadcrumbs.tsx:56 e as mencoes na documentacao; se o Bitrix volta, e preciso migration criando bitrix_clients/bitrix_deals/bitrix_sync_logs mais a tela e os hooks.

### `PENDENTE-DECISAO` · tamanho grande

Fase C.2 do Bitrix: reconciliacao diaria (edge bitrix-deal-status-pull + cron) nunca foi feita

- **Risco se ficar como está:** Nenhum impacto hoje, porque nada mais consome o Bitrix — mas o plano C.2 continua aberto no backlog e sera recontado em toda auditoria.

- **Evidência:** list_edge_functions: slug bitrix-deal-status-pull ABSENT (nao existe no projeto); git ls-tree origin/main supabase/functions so tem bitrix-sync e sync-quote-bitrix. SQL cron.job: nenhum job com bitrix no nome ou no comando.
- **Correção proposta:** Bloqueado pela mesma decisao do item do Bitrix acima. Se o Bitrix for mantido: criar supabase/functions/bitrix-deal-status-pull, migration com cron.schedule e gravacao do resultado em public.external_connections_sync_log (essa tabela ja existe). Se nao, encerrar o item na documentacao.

### `PENDENTE-DECISAO` · tamanho grande

Fase C.3 do Bitrix: webhook receiver Bitrix->Promo e a tabela bitrix_webhook_events nunca foram criados

- **Risco se ficar como está:** Nenhum impacto hoje; so mantem o plano aberto.

- **Evidência:** SQL: to_regclass('public.bitrix_webhook_events') = NULL. list_edge_functions: slug bitrix-webhook-receiver ABSENT.
- **Correção proposta:** Mesma decisao do Bitrix. Se mantido: migration criando bitrix_webhook_events com RLS, edge bitrix-webhook-receiver com validacao HMAC e configuracao do outbound webhook no painel do Bitrix (passo do dono).

### `PENDENTE-DONO` · tamanho medio

Vendedor nao ve nenhum cliente do CRM: 0 vinculos gravados e 60 de 102 POSTs no crm-db-bridge respondem 403 nas ultimas 24h

- **Risco se ficar como está:** Hoje o vendedor que abre qualquer tela alimentada pelo CRM (clientes, historico, Cliente 360) recebe 403 ou lista vazia. E a falha de maior alcance do dominio: atinge os 80 vendedores.

- **Evidência:** SQL: select count(*) from public.crm_seller_identity_links = 0 (com 80 vendedores cadastrados). Logs 24h (function_edge_logs, function_id 35ac35ca-fdbe-4a3d-86ea-431968b6dd42): 'POST | 403' x60, 'POST | 200' x42, e 541 linhas 'Authenticated CRM request role=vendedor' em function_logs. O codigo do bootstrap esta correto (supabase/functions/crm-db-bridge/index.ts:523-567) e so cria vinculo quando o e-mail do vendedor casa com um public.users do CRM com is_active=true e is_vendedor=true; sem vinculo o escopo nao abre (comentario e sentinela -1 em index.ts:462-463) e a resposta e 403 'Vendedor nao mapeado no CRM' (index.ts:537).
- **Correção proposta:** Nao e bug de codigo: o dono precisa (a) vincular os vendedores na tela /admin/vinculos-vendedor-crm, que ja existe e usa fn_admin_link_crm_seller (migration 20261126060000, aplicada), ou (b) corrigir no CRM externo pgxfvjmuubtbowutlide os e-mails / flags is_active e is_vendedor dos 80 vendedores para o bootstrap por e-mail funcionar. Depois disso, conferir que os 403 caem a zero nos logs de crm-db-bridge.

### `PENDENTE-DONO` · tamanho medio

Botao 'Sincronizar com Promo Champions' esta ligado para um destino que ninguem consegue validar

- **Risco se ficar como está:** O vendedor clica em sincronizar e nao ha como saber se o orcamento chegou: sem http_status gravado, sucesso e falha sao indistinguiveis.

  ⚠️ [LEGACY_INFORMATIVO] A evidência abaixo cita o host de um projeto Supabase EXTERNO
  (Promo Champions), não o banco deste app. Está reproduzida como prova do achado, não como
  endereço a usar. O banco canônico deste app é `doufsxqlfjyuvxuezpln`.
- **Evidência:** supabase/functions/quote-sync-promo-champions/index.ts:15-16 fixa https://rapjswienfhkobhlamxb.supabase.co/functions/v1/receive-quote-sync; botao ativo em src/pages/quotes/QuoteViewPage.tsx:285 -> useQuoteViewData.ts:300-305 -> QuotePromoChampionsSync.ts:45; edge ACTIVE (version 78). CONTRA a evidencia da auditoria (NXDOMAIN): SQL public.webhook_dispatcher_log mostra que esse mesmo destino respondeu http_status=200 com {'ok':true,'status':'processed'} em 2026-09-04; as duas tentativas seguintes (2026-10-20 e 2026-11-15) ficaram com http_status NULL porque o job cron dispatcher-log-sync esta active=false, e net._http_response ja foi purgado. DNS nao e conferivel deste sandbox (nem doufsxqlfjyuvxuezpln.supabase.co resolve aqui).
- **Correção proposta:** Dono: confirmar se o projeto rapjswienfhkobhlamxb ainda e o Promo Champions vigente e dar acesso somente-leitura a ele (sem isso nao se verifica migration, edge receptora nem PROMOGIFTS_WEBHOOK_SECRET). Em paralelo, um agente pode reativar o job dispatcher-log-sync por migration para que o http_status das entregas volte a ser gravado — hoje nao ha como saber se chega.

### `PENDENTE-DONO` · tamanho pequeno

Rota /dropbox esta no ar com a credencial inativa: toda navegacao devolve erro 400

- **Risco se ficar como está:** Quem abre /dropbox ve a tela carregar e falhar; o recurso esta anunciado no menu e nao funciona desde maio/2026.

- **Evidência:** SQL: select secret_name, is_active, length(secret_value) from public.integration_credentials where secret_name ilike '%DROPBOX%' -> DROPBOX_ACCESS_TOKEN, is_active=false, val_len=0 (updated_at 2026-05-26). A edge dropbox-list esta ACTIVE (version 303) e sem token retorna status 400 {'error':'DROPBOX_ACCESS_TOKEN nao configurado'} (supabase/functions/dropbox-list/index.ts:43,52-57). A rota segue montada em src/routes/tools-routes.tsx:91.
- **Correção proposta:** Dono: gerar um access token no painel do Dropbox e cadastra-lo (integration_credentials com is_active=true, ou secret de edge). Alternativa de codigo, se o recurso estiver aposentado: esconder a rota /dropbox (tools-routes.tsx:91) atras da verificacao action:'check' que a propria edge ja oferece.

## estoque-fornecedores-frete

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi 14 de 14 linhas P1 do arquivo (linhas # 2 a # 15 da tabela; a linha # 1 é P0 e ficou fora por severidade). Nenhum corte: as 12 pendentes acima + 2 já resolvidas = 14.

JÁ RESOLVIDOS (não reportados como pendentes):
- P1 # 6 "Dropbox: UI nunca pede próxima página" — RESOLVIDO. src/hooks/intelligence/useDropboxFiles.ts:24-25 (tipos cursor/has_more), :38-39 (estado cursor/hasMore), :86-105 (loadMore que reenvia o cursor para a edge); src/pages/tools/DropboxBrowserPage.tsx:194-210 renderiza o botão "Carregar mais arquivos" com hasMore/isLoadingMore. A auditoria registrou 0 ocorrências de cursor nesse hook; hoje elas existem.
- P1 # 8 "Gráfico de estoque mostra números e nomes de fornecedor fabricados" — RESOLVIDO no que fazia dele P1 (o usuário não era avisado). Hoje há aviso: src/components/products/StockHistoryChart.tsx:127-131 mostra o Badge "dados simulados (sem histórico)" no cabeçalho do único Card do componente (o Card abre em :117 e fecha em :439, e o painel de fornecedores SupplierComparisonCards é renderizado em :410, dentro dele), e :424 acrescenta "(demo)" no insight de mudança de preço. Resíduo que eu rebaixaria a P2, não P1: src/lib/stock-chart-utils.ts:93-99 ainda inventa nomes de fornecedor e dois deles colidem com fornecedores reais do banco ("Asia Import" é o nome do fornecedor de code ASIA, e "Spot Promo" lembra "Spot | Stricker") — com o selo de simulação na tela o risco de confusão caiu muito, mas trocar por "Fornecedor A/B/C" é um diff de 3 linhas.

AGRUPAMENTOS: não juntei nenhum item, mas há dependência forte entre dois pares, que precisa entrar na ordem de execução: # 13 (desativar descontinuado da SPOT) só funciona de verdade depois de # 14 (catálogo SPOT voltar a atualizar), porque sem pull diário não há lista de SKUs vigentes confiável para a varredura; e # 11 (Só Marcas autenticado) só pode ser testado depois de # 10 (saldo da Jina), que hoje derruba todo scraping do Só Marcas.

NADA FOI ESCRITO: só SELECT no banco de produção (doufsxqlfjyuvxuezpln) e leitura de origin/main. Nenhum commit, PR, DDL ou deploy.

LIMITE DE VERIFICAÇÃO (não virou NÃO-VERIFICÁVEL porque a falta de dado já é prova suficiente, mas registro): em # 11, o valor do cookie/secret do Só Marcas não é legível pelo agente, então não consigo dizer se ele está expirado, revogado ou malformado — só que 4 meses de job ativo produziram 0 linhas. Em # 14, não consegui confirmar se a chave de acesso da SPOT (lida por fn_get_spot_access_key) ainda é válida; se estiver vencida, o item vira PENDENTE-DONO antes de ser código.

</details>

### `PENDENTE-CODIGO` · tamanho medio

Produtos descontinuados/cancelados na SPOT continuam ativos: a função que os desativaria não tem cron, trigger nem nenhum chamador.

- **Risco se ficar como está:** 1220 produtos SPOT seguem ativos sem nunca passar por essa checagem — o vendedor orça e vende item que o fornecedor já não produz.

- **Evidência:** SQL prod: fn_mark_removed_from_spot(p_current_skus text[]) existe em pg_proc, mas nenhum job em cron.job tem 'mark_removed_from_spot' no command e nenhuma outra função do schema public cita o nome no prosrc (ambas as buscas voltaram '(nenhum)'). products do fornecedor STRICKER: 1220 ativos de 1233 totais; variant_supplier_sources STRICKER com removed_from_api=true: 0.
- **Correção proposta:** Agendar a varredura: migration com cron.schedule de um job diário que colete os SKUs vigentes da SPOT e chame fn_mark_removed_from_spot(array_de_skus). Antes de agendar, acrescentar a guarda de segurança na própria função (abortar se o array vier vazio ou com menos de X% dos SKUs esperados), para um pull falho não desativar o catálogo inteiro. Depende do item anterior para ter SKUs vigentes de verdade.

### `PENDENTE-CODIGO` · tamanho grande

Upload das imagens da galeria XBZ nunca foi implementado: a edge devolve 'not_implemented' e a tabela de staging que ela consulta não existe em produção.

- **Risco se ficar como está:** As ~17,7 mil fotos da galeria XBZ nunca entraram: produto XBZ aparece sem imagem (ou com imagem de pior qualidade) na vitrine e no orçamento. E a edge publicada hoje é código morto que erra se chamada.

- **Evidência:** supabase/functions/xbz-image-uploader/index.ts:56 (TODO de implementar o upload) e :61 (resposta com message: 'not_implemented'); :43 faz .from('xbz_image_import_staging'). SQL prod: information_schema.tables para xbz_image_import_staging = 0 linhas (tabela inexistente), enquanto a função complete_xbz_image_import existe em pg_proc; nenhum job em cron.job com 'xbz-image' no nome ou command.
- **Correção proposta:** Dois caminhos, o dono escolhe: (a) aplicar as migrations pendentes que criam xbz_image_import_staging, criar o secret de Cloudflare Images e implementar em supabase/functions/xbz-image-uploader/index.ts o upload + chamada a complete_xbz_image_import, agendando o job; ou (b) abandonar formalmente e remover a edge, a função complete_xbz_image_import e as migrations. Hoje a edge quebraria na primeira linha útil, porque a tabela não existe.

### `PENDENTE-CODIGO` · tamanho grande

O catálogo da SPOT/Stricker parou de atualizar em 26/06/2026 e nenhum job ativo faz o pull diário de produtos novos/descontinuados.

- **Risco se ficar como está:** Há 5 meses o vendedor vê o catálogo SPOT congelado: produto novo do fornecedor não aparece e produto que a SPOT já tirou de linha continua sendo oferecido e orçado. É a raiz do item seguinte.

- **Evidência:** SQL prod: max(updated_at) de supplier_products_raw por fornecedor = STRICKER (bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0) 2026-06-26 06:40, enquanto XBZ=2026-12-02 05:01, SOMARCAS=2026-12-02 04:59, ASIA=2026-12-01 09:52. SQL em cron.job: os únicos jobs com 'spot' no command são spot-stock-fast-sync(265), spot-relink-family-images(225) e spot-health-check-daily(257) — nenhum de catálogo.
- **Correção proposta:** Criar job de catálogo SPOT: migration em supabase/migrations/ com cron.schedule chamando uma edge (ou net.http_post) que puxa o catálogo da SPOT e grava em supplier_products_raw, e então encadear o pipeline já existente no banco (fn_spot_process_batch, fn_spot_to_silver, fn_spot_gold_enrich, fn_spot_batch_to_silver). A chave de acesso já tem leitor no banco (fn_get_spot_access_key); validar que ela ainda é válida antes de agendar. Aplicar só pelo workflow db-apply-migration.yml.

### `PENDENTE-CODIGO` · tamanho medio

Preços de personalização e tabelas de customização da SPOT sem job de sincronização: dado parado em 23/06/2026.

- **Risco se ficar como está:** O preço de personalização que o vendedor cobra do cliente usa tabela de junho — se a SPOT reajustou, a empresa orça abaixo do custo (ou perde venda por cobrar acima).

- **Evidência:** SQL prod: supplier_customization_raw count=327, max(updated_at)=2026-06-23 07:03. Nenhum job em cron.job tem 'customization' no command (a única linha que casou foi analyze-weekly-supplement(195), que é VACUUM/ANALYZE). As funções de ingestão e promoção já existem: fn_ingest_customization_options_batch, upsert_supplier_customization_raw, fn_promote_customization_to_gold, fn_spot_customization_prices_to_gold.
- **Correção proposta:** Migration com cron.schedule semanal de uma edge que puxa customizationOptions/customization_tables da SPOT e chama upsert_supplier_customization_raw / fn_ingest_customization_options_batch, seguido de fn_promote_customization_to_gold e fn_spot_customization_prices_to_gold para levar a Gold. Toda a parte de banco já está pronta; falta o agendamento e o puxador.

### `PENDENTE-CODIGO` · tamanho pequeno

Notas de estoque por variante: banco, hook e diálogo existem, mas o componente que abre o diálogo nunca é renderizado em nenhuma tela.

- **Risco se ficar como está:** O vendedor não tem como registrar nem ler observação de estoque de uma variante (ex.: 'fornecedor prometeu reposição dia 10') — a tela nunca mostra o botão. Zero notas em produção.

- **Evidência:** git grep -n 'VariantStockRowActions' origin/main -- src: só o próprio arquivo (src/components/inventory/VariantStockRowActions.tsx:76 export) e o teste src/components/inventory/__tests__/VariantStockRowActions.test.tsx:12 — zero imports de tela. SQL prod: stock_notes tem 4 policies em pg_policies e count(*)=0.
- **Correção proposta:** Renderizar <VariantStockRowActions product={...} variant={v} /> numa nova TableCell de ação na linha de variante em src/components/inventory/VariantStockTable.tsx (as células da linha vão de :172 a :303), que é a tabela da tela /estoque. O hook src/hooks/stock/useStockNotes.ts e o src/components/inventory/VariantStockNotesDialog.tsx já existem e já têm teste. Alternativa: decidir remover os três arquivos e a tabela.

### `PENDENTE-CODIGO` · tamanho pequeno

Prazo de produção (Bloco H): o card e o hook existem e são testados, mas nenhuma tela do vendedor os renderiza.

- **Risco se ficar como está:** O vendedor não vê em nenhuma tela em quantos dias úteis o pedido fica pronto; o prazo é combinado de cabeça com o cliente, mesmo com o cálculo já pronto e testado no código.

- **Evidência:** git grep -n 'ProductionLeadTimeCard' origin/main -- src: aparece apenas no próprio arquivo, no seu teste e na linha de export src/components/freight-plan/index.ts:9 — nenhum import de página. useProductionLeadTime só é consumido por src/components/freight-plan/ProductionLeadTimeCard.tsx:88 e pelo próprio teste. git grep de prazo/lead time em src/pages só acha lead_time_days no formulário admin (AdminProductFormPage.tsx:225,397) e o prazo do produto na vitrine (ProductDetailHero.tsx:400). Os dados existem: SQL prod, supplier_settings com default_lead_time_days não-nulo = 5 linhas.
- **Correção proposta:** Importar e renderizar <ProductionLeadTimeCard> ao lado do FreightPlanCard nas telas que já consomem o bloco de frete: src/pages/quotes/QuoteBuilderPage.tsx, src/pages/quotes/QuoteViewPage.tsx e src/components/kit-builder/KitSummary.tsx, passando os quote_items e a data de aprovação. O card já calcula sozinho via useProductionLeadTime (quotes/quote_items/supplier_settings/feriados).

### `PENDENTE-CODIGO` · tamanho medio

Dados fiscais (ICMS-ST/CEST) e disponibilidade real do XBZ nunca foram coletados: 0 de 14.142 variantes têm esses campos.

- **Risco se ficar como está:** Risco tributário em nota de venda de item XBZ (sem CEST/ICMS-ST) e disponibilidade exibida errada: o sistema não sabe se o XBZ tem o item, em 14 mil variantes.

- **Evidência:** SQL prod (variant_supplier_sources join suppliers, code='XBZ'): n=14142, cest não-nulo=0, icms_rate não-nulo=0, supplier_availability_status não-nulo=0. Para contraste, supplier_ipi_rate já está preenchido em 11183 linhas — ou seja, a ingestão existe, faltam só estas duas fontes.
- **Correção proposta:** Implementar as fontes 2 e 3 do XBZ documentadas em docs/suppliers/xbz-fontes-de-dados.md:77-109: uma edge (ou extensão da ingestão XBZ que já grava supplier_ipi_rate) que chama /api/ruiz para ICMS-ST/CEST e /api/carrinho para Disponível/Múltiplos/IPI, gravando em variant_supplier_sources.cest, .icms_rate e .supplier_availability_status; agendar junto do xbz-stock-sync(277) ou xbz-enrich-gold-extractors(266).

### `PENDENTE-DECISAO` · tamanho grande

Frete real por CEP: o motor de cálculo existe, mas não há nenhuma integração com transportadora — nenhuma edge de cotação por CEP no repositório.

- **Risco se ficar como está:** O vendedor nunca consegue dizer ao cliente quanto custa o frete até o CEP dele: o sistema calcula caixas, peso e cubagem, mas o valor do frete continua fora do orçamento. Promessa repetida em mais de dez auditorias.

- **Evidência:** git ls-tree -r origin/main: não existe nenhum diretório supabase/functions/* com freight|frete|cep|correios|shipping no nome. git grep de 'CEP' em supabase/functions só casa cnpj-lookup/index.ts, crm-db-bridge/query-policy.ts e load-test/index.ts. No banco, pg_proc só tem guard_freight_settings_row e guard_shipping_boxes_row — nenhuma função de cotação. O motor é puro, sem rede, por contrato: src/lib/freight/README.md:1-3 ('Funções puras. Sem React, sem Supabase').
- **Correção proposta:** Pergunta ao dono (uma frase): qual provedor de cotação de frete vamos contratar — Correios direto, Melhor Envio, Frenet, Kangu, ou tabela negociada com uma transportadora? Respondida essa, o caminho é: uma edge supabase/functions/freight-quote/ que recebe CEP de destino + os volumes que planFreight já devolve e retorna as cotações, consumida por um hook em src/hooks/freight/ e exibida em FreightPlanCard (já renderizado em QuoteBuilderPage, QuoteViewPage, KitSummary e FreightSimulatorPage).

### `PENDENTE-DONO` · tamanho pequeno

Scraping de XBZ e Só Marcas parado por HTTP 402 (saldo da Jina AI) desde 30/07/2026 — e os jobs continuam rodando e queimando chamada em erro hoje.

- **Risco se ficar como está:** Dois fornecedores (XBZ e Só Marcas) estão com os dados de site congelados há 4 meses; o vendedor vê preço e característica desatualizados e os jobs seguem marcando produto como 'failed'.

- **Evidência:** SQL prod em net._http_response (últimos 30 dias): status_code 402, n=8, último em 2026-12-02 05:01:04 — ou seja, ainda falhando hoje. supplier_products_raw: XBZ site_status failed=10366 (max site_scraped_at 2026-07-30 14:01) e pending=1396; SOMARCAS failed=1289 (max 2026-07-30 09:14). Jobs ativos que disparam isso: xbz-site-scrape(269), sm-site-scrape(276), sm-site-scrape-auth(264).
- **Correção proposta:** Ação do dono: recarregar saldo/plano da Jina AI (decisão de custo). Em paralelo, item de código pequeno: fazer o alerta tratar 402 como falha de saldo (hoje ele não avisa) e/ou pausar os jobs 269/276/264 enquanto não houver saldo, para não acumular 10 mil linhas failed.

### `PENDENTE-DONO` · tamanho pequeno

Scraping autenticado do Só Marcas (faixas de preço e caixa master) nunca capturou um único dado — a sessão/cookie não está funcionando.

- **Risco se ficar como está:** Faixa de preço por quantidade e caixa master do Só Marcas não existem no sistema: o vendedor não consegue montar desconto por volume nem calcular frete por caixa fechada desse fornecedor.

- **Evidência:** SQL prod em product_properties: property_code='price_tiers_sm' → 0 linhas; 'caixa_master_sm' → 0 linhas; os únicos codes terminando em _sm que existem são fotos_cdn_sm e TWIST_MECHANISM. Os jobs estão ativos em cron.job: sm-site-scrape-auth(264, '19,39,59 1-8 * * *') e sm-session-check(256, '7 8 * * *'). Isto se soma ao HTTP 402 da Jina (item acima), que também derruba o sm-site-scrape.
- **Correção proposta:** Ação do dono: renovar o cookie/sessão autenticada do portal Só Marcas e gravá-lo no secret da edge (supabase secrets set ou painel — o valor atual não é legível pelo agente, por isso não dá para diagnosticar mais fundo daqui). Depois disso, rodar sm-session-check(256) uma vez e conferir se product_properties passa a receber price_tiers_sm.

### `PENDENTE-DONO` · tamanho pequeno

Nenhum workflow N8N dos fornecedores está exportado e versionado no repositório.

- **Risco se ficar como está:** Não é o usuário final que sente, mas é a causa de os itens acima serem opacos: a ingestão dos fornecedores roda fora do repositório, sem histórico nem revisão — quando ela para (como a da SPOT em junho), ninguém vê o que mudou.

- **Evidência:** git ls-tree -r --name-only origin/main | grep -i n8n devolve apenas três arquivos, nenhum deles um workflow: docs/pipelines/n8n-workflows-melhorias-2026-06-07.md, medallion/fornecedores/PLANO_INGESTAO_N8N.md e src/components/admin/connections/N8nTab.tsx. Nenhum JSON de workflow.
- **Correção proposta:** Ação do dono: exportar os workflows de XBZ/SPOT/Só Marcas da instância N8N (ou dar ao agente a URL + API key da instância, via secret). Com o JSON em mão, o resto é código pequeno: commitar em uma pasta n8n/ e acrescentar um check de drift no CI que compare o exportado com o versionado.

### `PENDENTE-DONO` · tamanho pequeno

Dados de embalagem: nenhuma das 6.610 linhas de product_packaging tem acabamento preenchido, nenhum produto tem packaging_finish, e 1 das 14 embalagens ativas não tem medida interna.

- **Risco se ficar como está:** O Kit Maker não sabe o acabamento da embalagem (o campo chega sempre vazio em useKitBuilderTransformers.ts:104) e, para uma embalagem, não sabe se o produto cabe dentro — o vendedor monta kit com embalagem que pode não servir.

- **Evidência:** SQL prod: product_packaging total=6610, com packaging_finish vazio/nulo=6610; products com packaging_finish preenchido=0; packagings active=14 de 14 totais, sendo 1 com internal_width_cm e internal_diameter_cm ambos nulos. A UI de escrita já existe: src/components/admin/products/sections/ProductPackagingSection.tsx:184-189 tem o Select de packaging_finish e o schema aceita o campo (ProductFormSchema.ts:59).
- **Correção proposta:** Ação do dono: decidir a fonte comercial do acabamento (catálogo do fornecedor de embalagem? medição interna?) e informar o acabamento das embalagens e a medida interna que falta. A tela de admin já grava — não falta código, falta o dado. Observação de evidência: a coluna packaging_finish não existe na tabela packagings (que tem material e color); ela vive em products e product_packaging — a frase da auditoria ('14 embalagens ativas, 0 com packaging_finish') mistura as duas tabelas, mas o vazio é real nas duas pontas.

## ci-workflows-gates

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Cobertura: os 15 P1 do dominio estao todos no arquivo ci-workflows-gates.md, linhas 24 a 38 (itens numerados 5 a 19). ci-workflows-gates-parte-2.md NAO tem nenhum item P1 — as 2 ocorrencias de "P1" que o grep acha ali (linhas 72 e 104) sao os codigos de origem "P100-012" e "P100-006", nao severidade. Conferi 15 de 15, nenhum corte.

3 itens ja estavam resolvidos e por isso nao entraram na lista de pendentes:
- item 12 (Gate E40 vermelho herdado bloqueando PRs de schema): o drift-check passa hoje — ultimo run agendado de db-schema-drift-check.yml em 01/12 09:40Z conclusion=success, e os 4 ultimos runs de deploy-gates.yml na main sao success. A PR #4217 foi FECHADA sem merge e a migration 20261128170000 nao existe no banco (consulta em supabase_migrations.schema_migrations, versoes >= 20261128000000); get_catalog_bestseller_page continua 'SETOF v_products_public' e isso nao gera mais drift.
- item 13 (Gitleaks Full History Audit vermelho): os 8 runs mais recentes de gitleaks-history-audit.yml, de 01/12 10:00Z a 02/12 04:05Z, sao todos success.
- item 17 (deploy sem ambiente protegido nem politica de exclusao dev/test): resolvido nas duas metades. deploy-vercel.yml:14 roda so em workflow_dispatch e :71 'environment: production'; GET /environments/production mostra protection_rules com required_reviewers=[adm01-debug]. E vercel.json tem git.deploymentEnabled=false para claude/**, codex/**, dependabot/**, docs/**, chore/**, infra/** e outros. Residual que NAO reporto como pendencia (fora do que o item pedia): can_admins_bypass=true, prevent_self_review=false e deployment_branch_policy=null.

Itens juntados: o 11 ("Full E2E em nightly, schedule 02h, timeout 60") e o 16 ("Usuario E2E de CI e E2E_* em todos os workflows / reativar com runs verdes") descrevem o mesmo buraco e viraram UMA pendencia na lista. O item 16, como a auditoria o escreveu, esta parcialmente errado: os secrets E2E_* funcionam (o projeto 'chromium-authed' do Playwright autentica nos runs do nightly), o que falta e run verde.

Nao verificavel: nao consegui listar os nomes dos secrets de Actions do repo — tanto `gh api repos/.../actions/secrets` quanto `gh api repos/.../environments` sao recusados pelo proxy desta sessao ("Access to this GitHub Actions path is not permitted through this proxy"); o ambiente 'production' eu consegui ler pelo MCP GITHUB, os secrets nao. A presenca dos E2E_* eu inferi do comportamento dos runs, nao de uma listagem.

Calibracao de severidade: para este dominio, "P1 = o usuario nao consegue fazer a coisa" quase nunca se aplica literalmente — CI nao e tela de usuario. Ordenei pelo risco real que a falta cria: vazamento de credencial em artefato publico (item 14) e ausencia de gate de seguranca de banco (item 19) no topo; o ultimo da lista (otimizacao do nightly-full) nao tem impacto nenhum para o usuario e esta ali so para nao sumir em silencio.

</details>

### `PENDENTE-CODIGO` · tamanho pequeno

O Gate E23 (Secret Scan) varre so a arvore de trabalho, nao o range de commits da PR: um segredo adicionado e removido dentro da mesma PR passa.

- **Risco se ficar como está:** Chave vazada em commit intermediario da PR fica no historico publico da main sem nenhum check reclamar; o Gate E23 e o unico varredor de segredo que realmente bloqueia o merge.

- **Evidência:** .github/workflows/deploy-gates.yml:971 e :973 — 'gitleaks detect --source . --config .gitleaks.toml --exit-code 1 --no-git'. O --no-git ignora o historico; nao existe nenhum '--log-opts' nem range BASE_SHA..HEAD no job (grep por 'log-opts' no arquivo = 0). O checkout do job ja usa fetch-depth: 0 (linha 960), ou seja, o historico esta disponivel e nao e usado.
- **Correção proposta:** Em deploy-gates.yml, acrescentar ao job secret-scan um step bloqueante com 'gitleaks detect --config .gitleaks.toml --exit-code 1 --log-opts "${{ github.event.pull_request.base.sha }}..HEAD"' em PR, mantendo o --no-git para push.

### `PENDENTE-CODIGO` · tamanho pequeno

O gate que protege arquivos gerados contra truncamento (check-generated-files-protected.mjs) existe, tem teste, e nunca executa.

- **Risco se ficar como está:** Commit do Lovable (ou de qualquer agente) que esvazia 20%+ de src/integrations/supabase/types.ts ou outro arquivo gerado entra na main sem aviso; o gate existe para isso e esta desligado.

- **Evidência:** scripts/check-generated-files-protected.mjs e tests/scripts/check-generated-files-protected.test.mjs existem em origin/main. git grep 'check-generated-files-protected' em .github/ e package.json = NENHUM resultado. A unica referencia e scripts/automation.config.json:1237-1250, com "triggers": ["manual"] e o texto "O dispatcher nao executa esta operacao" — e o dispatcher (scripts/automation.mjs) so roda em static-checks.yml:135 e :138.
- **Correção proposta:** Acrescentar ao job lint-typecheck de deploy-gates.yml um step 'node scripts/check-generated-files-protected.mjs --gate' com GITHUB_BASE_SHA=${{ github.event.pull_request.base.sha }} (o script exige esse env, ver check-generated-files-protected.mjs:62), e mudar o trigger no automation.config.json de 'manual' para o gate.

### `PENDENTE-CODIGO` · tamanho medio

Um unico job de CI concentra 41 verificacoes e a documentacao que os agentes leem aponta para jobs que nao existem.

- **Risco se ficar como está:** Gate 1 vermelho nao diz qual das 41 checagens caiu, e o agente que vai consertar procura um job 'static-gates' que nao existe — cada CI vermelha custa um ciclo a mais.

- **Evidência:** .github/workflows/deploy-gates.yml:197-200 job 'lint-typecheck' / name 'Gate 1 - Lint + TypeScript' / timeout-minutes: 15, com 41 steps '- name:' entre as linhas 197 e 522. git grep 'static-gates|drift-gates|security-gates' nos workflows = 0; mas docs/agentes/ci-gates.md:19 ('agregador static-gates, drift-gates, security-gates ou build') e :27 ('job static-gates') continuam citando esses jobs.
- **Correção proposta:** Opcao minima e de maior retorno: corrigir docs/agentes/ci-gates.md:19 e :27 para 'lint-typecheck'. Opcao completa: quebrar o job em static-gates / drift-gates / security-gates em deploy-gates.yml e acrescentar os tres a needs: de deploy-ready (:976) e aos nomes do agregador.

### `PENDENTE-CODIGO` · tamanho pequeno

nightly-full.yml nao usa a action composta de setup do repo: repete setup-node e cache em 4 jobs.

- **Risco se ficar como está:** Nenhum impacto funcional para o usuario — e so manutencao e minutos de runner; esta por ultimo porque P1 aqui esta superestimado.

- **Evidência:** .github/actions/setup-node-ci/action.yml existe em origin/main. nightly-full.yml usa actions/setup-node direto em :43, :115, :229, :277 e actions/cache direto em :50, :122, :133, :235; grep 'setup-node-ci' no arquivo = 0. (A metade do item que a auditoria registrava — workflow em disabled_manually — ja esta resolvida: a API lista nightly-full.yml como 'active'.)
- **Correção proposta:** Trocar os 4 pares setup-node+cache de nightly-full.yml por 'uses: ./.github/actions/setup-node-ci'.

### `PENDENTE-CODIGO` · tamanho grande

A bateria completa de E2E nao roda em lugar nenhum e o E2E que roda de madrugada esta vermelho ha dias (junta os itens 11 e 16 do arquivo, que descrevem o mesmo buraco).

- **Risco se ficar como está:** Nenhuma regressao de fluxo de usuario (catalogo, kit, orcamento, estoque) e pega fora dos 7 specs do nightly; e o nightly vermelho cronico treina todos a ignorar o sinal.

- **Evidência:** nightly-full.yml:10 cron '43 2 * * *' e o workflow agora esta 'active' (a auditoria o dava como disabled_manually) — mas :142-150 roda apenas 7 specs de um total de 579 arquivos e2e/*.spec.ts em origin/main, com timeout-minutes: 20 (:104), nao 60. e2e.yml (a bateria grande) segue disabled_manually e sem cron (e2e.yml:8-38, timeouts 30 em :69 e :207). Runs reais: nightly-full falhou em 30/11, 01/12 e 02/12; log do run de 02/12, job 'Playwright E2E (1)': '20 failed' (snapshot visual ausente em e2e/routes/app/replenishment-grid-visual.spec.ts, timeout de 120s em locator.boundingBox, violacao de a11y em expect(results.violations).toEqual([])). e2e-stock.yml falhou em 30/11, 01/12 e 02/12. Os secrets E2E_* funcionam (o projeto 'chromium-authed' autentica nos runs), ao contrario do que o item 16 sugeria.
- **Correção proposta:** Primeiro zerar os 20 testes vermelhos (regerar os snapshots faltantes via update-snapshots.yml, corrigir o timeout do boundingBox e a violacao de a11y do replenishment-grid); depois ampliar a lista de nightly-full.yml:142-150 para a bateria completa (ou reativar e2e.yml so em schedule) e subir timeout-minutes de 20 para 60.

### `PENDENTE-CODIGO` · tamanho pequeno

Workflows de E2E ativos sobem a pasta test-results inteira como artefato, incluindo os trace.zip do Playwright, que gravam o formulario de login (senha do usuario E2E).

- **Risco se ficar como está:** Qualquer pessoa com acesso aos artefatos de CI (14 dias de retencao) baixa o trace e le a senha do usuario E2E de producao; o run verde de e2e-quotes sobe o artefato sempre, nao so em falha.

- **Evidência:** .github/workflows/e2e-freight.yml:102, e2e-quotes.yml:356, e2e-stock.yml:128 e nightly-full.yml:260 listam 'test-results' no path do actions/upload-artifact SEM a linha '!test-results/**/trace.zip' que os outros 9 workflows ja tem (ex. delivery-quality.yml:87, e2e-focused.yml:146). playwright.config.ts:58 trace: 'retain-on-failure'. Os 4 estao 'active' na API de workflows; e2e-quotes.yml:356 usa 'if: always()' (sobe tambem em run verde) e retention-days: 14.
- **Correção proposta:** Acrescentar '!test-results/**/trace.zip' (e, se quiser, '!test-results/**/*.webm') ao bloco path: dos 4 arquivos; a PR #4386 (aberta) ja ataca o mesmo problema desligando trace/video no CI — escolher um dos dois caminhos e fechar o outro.

### `PENDENTE-CODIGO` · tamanho grande

O Gate 2 do deploy roda 69 arquivos de teste de uma lista fixa, nao a suite.

- **Risco se ficar como está:** Regressao em qualquer um dos ~1944 arquivos de teste fora da lista mergeia na main verde — o Gate 2 cobre 3% da suite.

- **Evidência:** .github/workflows/deploy-gates.yml:523 job unit-tests, :544 'npm run test:ci-core'. package.json:102 test:ci-core = lista literal de 69 arquivos (contados), sem --shard e sem 'npm test'. O repo tem 2013 arquivos *.test|spec.(ts|tsx|mjs) fora de e2e/ em origin/main.
- **Correção proposta:** Medir 'npm test' completo (tempo e falhas) em branch; corrigir/quarentenar o que estiver vermelho; trocar deploy-gates.yml:544 por matriz 'vitest run --shard=${{matrix.shard}}/N' e apagar test:ci-core do package.json.

### `PENDENTE-CODIGO` · tamanho medio

Os gates de seguranca de banco (grants de escrita para anon, permissoes de RPC, auditoria de SECURITY DEFINER, espelho de cabecalhos HTTP, sentinela de branch protection) nao rodam em nenhum workflow ativo.

- **Risco se ficar como está:** Uma PR pode conceder INSERT/UPDATE a anon, expor uma RPC a authenticated ou criar SECURITY DEFINER sem ACL e mergear verde — nenhum check ativo olha isso hoje.

- **Evidência:** API list_workflows (02/12): 66 de 111 workflows em disabled_manually. git grep nos workflows: check-anon-write-grants.mjs, check-rpc-permissions.mjs, check-security-definer-audit.mjs e check-rpc-get-profile-and-roles.mjs aparecem SO em supabase-security-gate.yml (disabled); check-headers-mirror.mjs so em security.yml (disabled); sentinel-check.sh so em branch-protection-sentinel.yml e sentinel-self-test.yml (ambos disabled). Mitigado em parte: check-security-definer-acl.mjs roda em migration-dry-run.yml:104 (active) e supabase-linter-gate.yml/required-checks-guard.yml estao active.
- **Correção proposta:** Mover os 6 scripts para steps do job lint-typecheck (ou um job novo security-gates) em .github/workflows/deploy-gates.yml, com os secrets ja usados em migration-dry-run.yml; ou reativar supabase-security-gate.yml e security.yml depois de verificar que passam.

### `PENDENTE-CODIGO` · tamanho medio

A allowlist do gitleaks isenta docs/, tests/, e2e/, audit/, analise-prs/ e dist/ inteiros, cegando o unico gate de segredo bloqueante nessas pastas.

- **Risco se ficar como está:** e2e/ e tests/ sao exatamente onde credenciais de verdade entram por engano (fallback de chave anon, senha de usuario de teste); hoje passam direto pelo Gate E23.

- **Evidência:** .gitleaks.toml:37-68 bloco paths = [ 'docs/.*' (:39), 'audit/.*' (:40), 'analise-prs/.*' (:43 e :64), 'tests/.*' (:45), 'src/.*__tests__.*' (:46), 'dist/.*' (:61), 'e2e/.*' (:66) ]. Combinado com o --no-git de deploy-gates.yml:971, um segredo real comitado em e2e/ ou tests/ nao e detectado nem na arvore nem no historico.
- **Correção proposta:** Trocar as regras de pasta por fingerprints especificos (a secao de commits historicos do proprio .gitleaks.toml ja usa esse padrao): remover 'tests/.*', 'e2e/.*', 'src/.*__tests__.*' e 'dist/.*' do bloco paths, rodar gitleaks localmente e adicionar um fingerprint por falso positivo. PR precisa de aprovacao do dono (.gitleaks.toml e arquivo de governanca, AGENTS.md Git 10).

### `PENDENTE-DONO` · tamanho pequeno

A main ainda tem duas camadas de protecao sobrepostas e um ruleset duplicado: branch protection classica ativa com enforce_admins=false e o ruleset 24121385 nunca apagado.

- **Risco se ficar como está:** Duas fontes de verdade divergentes para o que bloqueia um merge; com enforce_admins=false e bypass_actors ativo, um admin mergeia sem o Gate Final e ninguem descobre pelo que esta configurado.

- **Evidência:** GET /repos/.../branches/main/protection (02/12, via MCP): contexts ['Gate Final - Deploy Ready'], enforce_admins.enabled=false, required_signatures=false. GET /rulesets: 16764622 'Protect main' e 24121385 'Protect main branch' (criado 28/09, regra unica 'deletion'), ambos active. O ruleset 16764622 ainda tem bypass_actors=[{actor_id:5, actor_type:RepositoryRole, bypass_mode:pull_request}] e required_approving_review_count=0.
- **Correção proposta:** Dono, no Settings do repo: apagar o ruleset 24121385 (redundante com o 'deletion' do 16764622) e remover a branch protection classica de main, deixando so o ruleset. Agente nao faz: AGENTS.md Git 7/10 reserva protecao de branch ao dono.

### `PENDENTE-DONO` · tamanho pequeno

CodeQL esta documentado como check obrigatorio para mergear na main, mas o GitHub nao o exige.

- **Risco se ficar como está:** PR com vulnerabilidade HIGH/CRITICAL apontada pelo CodeQL mergeia na main: o check aparece vermelho na PR e nao impede nada.

- **Evidência:** GET /repos/adm01-debug/Promo_Gifts_V4/rulesets/16764622 (02/12): required_status_checks = [{'context':'Gate Final - Deploy Ready'}] — so um. .github/required-checks.json lista 3, incluindo 'Analyze (javascript-typescript)' (codeql.yml). codeql.yml esta 'active' e roda em pull_request (codeql.yml:6-8), mas 'Analyze' nao esta no ruleset nem em needs: do job deploy-ready (deploy-gates.yml:976-991). Observacao: a parte 'Gate E23 - Secret Scan' DESTE item ja esta resolvida — deploy-ready tem secret-scan em needs (:986) e falha explicitamente se R_SECRET_SCAN != success.
- **Correção proposta:** Dono: adicionar 'Analyze (javascript-typescript)' a required_status_checks do ruleset 16764622 (UI: Settings > Rules > Protect main). Alternativa sem acao do dono: um agente poe codeql como 'needs' do job deploy-ready — mas o CodeQL tem paths filter, entao viraria 'skipped' aceito, o que nao resolve de verdade.

## infra-deploy-observabilidade

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi 13 de 13 linhas P1 do arquivo (sao exatamente 13, como a auditoria conta; linhas 21-33 da tabela de docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/infra-deploy-observabilidade.md). Nenhum corte: os 13 estao representados nos 11 itens acima, assim:

JUNTEI (duplicatas): item 12 da auditoria ('compute Small + CI contra producao') entrou dentro do item de pool/compute - a metade 'compute' e a mesma decisao de custo e agora esta PROVADA por SQL (max_connections=90, shared_buffers=512MB), deixando de ser 'nao verificavel'; a metade 'CI contra producao' e a mesma coisa do item 5 (staging), onde reportei os 23 workflows ativos. Item 15 ('pre-requisitos de release e paridade com staging') tambem foi absorvido pelo item 5: o que ele acrescentava de proprio ('previews bloqueados') NAO procede mais - os previews 8201800085, 8200206403 e 8197031429 (2026-12-01) deram 'success', e a producao 8216268161 (2026-12-02 04:06) tambem; o unico residuo e um relatorio restrito que esta com o dono e nao existe no repo.

JA RESOLVIDO (1): item 15, pela parte verificavel (previews desbloqueados). Mais dois resolvidos pela metade, que reportei so com o residuo, nao como pendencia inteira: item 14 - o Sentry ESTA ativo em producao (DSN do GlitchTip inlinado no bundle app-shell, tunnel /api/monitoring), restou so o aviso silencioso em src/lib/sentry.ts:161-162; e item 11 - o uptime-monitor esta ativo e sem falha desde 2026-11-14, restou fechar a issue #1862 e registrar causa-raiz.

ACHADO FORA DO ESCOPO, mas grave e do mesmo dominio: 63 dos 111 workflows do repo estao 'disabled_manually' (list_workflows de hoje), entre eles ci.yml, e2e.yml, security.yml, codeql nao, mas supabase-security-gate.yml, ssot-supabase.yml, ci-security-drift.yml, contract-tests.yml, dependency-review.yml e prod-health.yml. A maioria foi desligada em 2026-11-14 14:07. Isso nao e nenhuma das 13 linhas P1, mas significa que boa parte dos gates que a auditoria assume ativos nao roda; vale uma pergunta ao dono (foi intencional para economizar minutos de Actions?).

NAO CONSEGUI CONFERIR: (a) variaveis de ambiente e erros de runtime no painel da Vercel - nao ha token/MCP da Vercel nesta sessao; contornei lendo o bundle publicado, o que resolveu o item 14; (b) secret_scanning_push_protection - a API do GitHub devolve security_and_analysis vazio para este repo (mesmo sintoma de 2026-10-11); (c) estado do PITR/backup e tamanho do compute no painel Supabase - inferi o compute por max_connections/shared_buffers, mas addons e PITR nao aparecem em SQL (isso e item P0, fora desta tarefa); (d) a evidencia privada que o documento publico omite (itens 4, 5, 8, 9, 14, 16) - usei verificacao propria ao vivo no lugar dela, que e mais forte. Nenhuma escrita foi feita: so leitura de repo, SQL de leitura, API do GitHub e HTTP publico do site.

</details>

### `PENDENTE-CODIGO` · tamanho pequeno

Quando a VITE_SENTRY_DSN falta, o app para de reportar erro em silencio (a parte principal deste item ja esta resolvida: o Sentry ESTA ativo em producao).

- **Risco se ficar como está:** Baixo hoje (o DSN esta la), mas se alguem apagar a variavel na Vercel o monitoramento do site morre sem nenhum sinal - foi o que impediu a auditoria de fechar este item por 7 fontes diferentes.

- **Evidência:** Resolvido: o bundle de producao traz o DSN do GlitchTip inlinado (chunk https://www.promogifts.com.br/assets/app-shell-CBxxFFOk.js contem o DSN do host erros.atomicabr.com.br/4, com tunnel:'/api/monitoring' e tracesSampleRate:.1), logo VITE_SENTRY_DSN esta configurada na Vercel e o chunk sentry-vendor-DDdbV1I-.js e carregado - o 'nao da para confirmar' da auditoria caiu. O que sobra: src/lib/sentry.ts:161-162 faz 'const dsn = import.meta.env.VITE_SENTRY_DSN; if (!dsn) return false;' sem nenhum aviso, e o unico warn de DSN invalido (src/lib/sentry.ts:164-166) esta dentro de 'if (import.meta.env.DEV)'. Em build de producao os dois caminhos sao mudos.
- **Correção proposta:** Em src/lib/sentry.ts, emitir um console.warn/logger.warn uma vez tambem em PROD quando o DSN estiver ausente ou invalido, e expor o estado em um ponto observavel (campo 'sentry' no retorno de api/ready.ts, ao lado de config/auth/postgrest) para que o uptime-monitor acuse DSN perdido. Diff de poucas linhas.

### `PENDENTE-CODIGO` · tamanho pequeno

A issue #1862 de indisponibilidade continua aberta mesmo com o monitor verde, e nunca houve registro de causa-raiz.

- **Risco se ficar como está:** Baixo para o usuario final: o monitor funciona. O custo e de confianca - uma issue de 'site fora' aberta ha 2 meses treina todos a ignorar alerta de uptime, e a causa das 135 falhas segue sem registro.

- **Evidência:** Resolvido em parte: uptime-monitor.yml esta 'active' (list_workflows, id 349690914) - o 'religar monitor' ja foi feito. Mas a issue #1862 segue state='open', 129 comentarios, updated_at 2026-10-14, corpo 'Falha em 2026-09-14 - site=22 health-check=0 check-login=0'. E nao ha falha desde 2026-11-14 16:33 (list_runs_for_workflow status=failure: 135 falhas no total, a mais recente nessa data), ou seja, o passo 'Fechar issue de uptime na recuperacao' (uptime-monitor.yml:92-95) nao casa com essa issue - ela foi aberta antes do marcador <!-- ci-issue:uptime-prod -->. Nenhum post-mortem de uptime existe no repo (ls docs/postmortems + docs/POSTMORTEM_*: so merge cross-agente, DDL sem migration e commits locais).
- **Correção proposta:** Fechar #1862 pelo MCP do GitHub com um comentario de encerramento (probes verdes desde 2026-11-14) e, se o dono quiser a causa-raiz registrada, escrever docs/postmortems/2026-09-14-uptime-site-22.md a partir dos logs dos runs que falharam (curl exit 22 = HTTP >=400 no site). Opcional: alinhar o marcador do ci-issue para que issues antigas tambem fechem.

### `PENDENTE-CODIGO` · tamanho grande

Erros das edge functions nao chegam a lugar nenhum: so 1 das 113 funcoes reporta erro, e nao existe helper compartilhado de captura.

- **Risco se ficar como está:** Qualquer 5xx de orcamento, kit, CRM ou IA morre no log do Supabase sem alerta e sem agregacao: o dono so descobre a falha quando o vendedor reclama.

- **Evidência:** git grep -lE 'captureException|SENTRY_DSN|GLITCHTIP|ALERT_WEBHOOK' origin/main -- supabase/functions = apenas supabase/functions/crm-callback-alerts/index.ts (envia envelope proprio em sendSentry(), linha 53, com SENTRY_DSN_SERVER resolvido na linha 187). git ls-tree -d origin/main supabase/functions = 113 diretorios. Em supabase/functions/_shared/ nao ha nenhum arquivo de observabilidade (grep por Sentry|captureException|reportError|ALERT_ no diretorio = vazio; existem cors.ts, structured-logger.ts, error-response.ts, createEdge.ts, mas nenhum envia erro para fora). O template que seria o ponto de enganche tem zero adotantes: git grep -l createEdge em supabase/functions fora de _shared = 0. Em log-login-attempt/index.ts:44 a palavra Sentry aparece so em comentario (a auditoria contava 2 de 111; hoje e 1 de 113).
- **Correção proposta:** Criar supabase/functions/_shared/error-reporter.ts (envelope HTTP para SENTRY_DSN_SERVER, reaproveitando o formato de crm-callback-alerts/index.ts:53-95, com no-op quando o segredo falta), chamar esse reporter no catch de _shared/createEdge.ts e em _shared/error-response.ts (caminho de 5xx), e migrar por ondas as edges criticas (quote-*, kit-*, crm-*, ai-*) para createEdge ou para o reporter direto. Deploy so pelo workflow deploy-edge-functions.yml.

### `PENDENTE-DECISAO` · tamanho medio

Pool do PostgREST e tamanho do compute no limite - e o banco nao devolve conexao ociosa (junta o item 12 da auditoria, 'compute Small + CI contra producao').

- **Risco se ficar como está:** Com 61% do limite ocupado parado, um pico de vendedores ou um E2E rodando em producao estoura max_connections e o login/consulta devolve 504 - a queda que a auditoria vinha investigando.

- **Evidência:** Medicao feita hoje no banco de producao: SELECT em pg_stat_activity = 31 conexoes 'idle' do usuario authenticator (application_name 'PostgREST 14.5'), mais 12 do realtime/cron/exporter, de um total de max_connections=90 (pg_settings), ou seja ~61% do limite consumido em repouso. pg_roles.rolconfig de authenticator continua com idle_session_timeout=0 (o global e 600000 ms), portanto conexao ociosa do PostgREST nunca e devolvida. shared_buffers=65536 (512 MB) confirma o compute pequeno - o item 12, dado como 'nao verificavel' pela auditoria, fica assim comprovado por SQL.
- **Correção proposta:** Pergunta ao dono: reduzir o pool do PostgREST (painel Supabase > Settings > Database > Connection pooling) ou pagar um compute maior? Com a resposta, um agente abre a migration/PR do que for versionavel (ALTER ROLE authenticator SET idle_session_timeout) e documenta em docs/SUPABASE_PANEL_CONFIG.md.

### `PENDENTE-DONO` · tamanho medio

Configuracoes externas da acao r3: push protection nao e verificavel pela API e o segredo de origem da Cloudflare nao existe em codigo nenhum.

- **Risco se ficar como está:** Chave vazada pode ser commitada sem bloqueio, e o controle de origem documentado nao existe nem em codigo nem em rede: o dominio atende direto da Vercel, sem o filtro que a auditoria supunha existir.

- **Evidência:** gh api repos/adm01-debug/Promo_Gifts_V4 devolve security_and_analysis vazio hoje (secret_scanning, push_protection e validity todos null), igual ao registrado em docs/auditoria-planejado-nao-executado-2026-10-11/A09_planos_consolidacao.md:396 (PCB-067). CF_ORIGIN_SECRET: git grep em origin/main acha a string somente em .md (CHANGELOG, docs/SUPABASE_PANEL_CONFIG.md, relatorios de auditoria) e em nenhum arquivo de api/, src/ ou supabase/functions/ - nao ha verificacao do segredo no codigo. E a resposta de https://www.promogifts.com.br/ traz 'server: Vercel' e 'x-vercel-cache: HIT', sem nenhum header cf-*: o site responde direto da Vercel, sem a Cloudflare na frente. A terceira perna da acao r3 ('Resource provisioning failed') nao se reproduz mais: os 4 deploys mais recentes (producao 8216268161 de 2026-12-02 04:06 e os previews 8201800085/8200206403/8197031429) estao todos 'success'.
- **Correção proposta:** Dono, nos paineis: (a) GitHub > Settings > Code security, ligar secret scanning + push protection; (b) decidir se a Cloudflare entra na frente do dominio - se sim, criar a Transform Rule e o CF_ORIGIN_SECRET, e um agente escreve a verificacao do header em api/ (hoje nao existe) para que a origem recuse trafego que pule o filtro.

### `PENDENTE-DONO` · tamanho pequeno

As funcoes de IA estao 100% quebradas em producao: a chave do roteador de IA responde 401 ("api key ****e434 is invalid") e a conta Anthropic esta sem credito.

- **Risco se ficar como está:** Recomendacao de produtos, busca semantica, agente de voz e analise de cor de logo nao funcionam para ninguem hoje, e falham caladas (so viram linha de erro em tabela). Esta quebrado ha meses: nenhum sucesso desde 2026-08-17.

- **Evidência:** SQL producao (doufsxqlfjyuvxuezpln) em ai_usage_logs: ultimos 45 dias = 84 linhas, TODAS status='error', zero sucesso. Por funcao: ai-recommendations 58 erros (ultimo 2026-12-01 14:40, erro 'Router error: HTTP 401: Authentication Fails, Your api key: ****e434 is invalid'), voice-agent 32 erros 401, semantic-search 4 erros 401, analyze-logo-colors 4 erros 'Your credit balance is too low to access the Anthropic API' (2026-11-28). Ultimo sucesso de qualquer funcao de IA: 2026-08-17. ai_providers: 5 provedores is_active=true, todos com last_test_at=null (nunca testados).
- **Correção proposta:** Fora do repo: no painel Supabase > Edge Functions > Secrets, substituir a chave do provedor que esta 401 (secret_name em ai_providers: LOVABLE_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY / DEEPSEEK_API_KEY / ANTHROPIC_API_KEY) e por credito na conta Anthropic. Depois disso um agente pode fechar o ciclo: gravar last_test_at/last_test_ok via a edge de teste de provedor e fazer o roteador (supabase/functions/_shared/ai-router) marcar provedor com 401/400 recorrente como inativo em vez de repetir a chamada.

### `PENDENTE-DONO` · tamanho pequeno

Estrategia de conexao do Auth em numero absoluto (10) em vez de percentual.

- **Risco se ficar como está:** Se o compute for aumentado, o Auth continua preso a 10 conexoes e o login nao escala; e com o compute atual o Auth disputa conexao de forma fixa com o PostgREST, que ja ocupa 31.

- **Evidência:** get_advisors(performance) rodado hoje (2026-12-02) ainda retorna o aviso 'Auth DB Connection Strategy is not Percentage' (lint auth_db_connections_absolute) no projeto doufsxqlfjyuvxuezpln.
- **Correção proposta:** So painel: Supabase > Authentication > Settings (ou Database > Connection) trocar a estrategia de conexao do Auth de absoluta para percentual (~15%). Nao ha SQL nem migration que faca isso.

### `PENDENTE-DONO` · tamanho pequeno

Secrets das edge functions existem so dentro do Supabase - nao ha inventario em cofre externo, e o plano de desastre depende dele.

- **Risco se ficar como está:** Se o projeto Supabase for perdido ou comprometido, o passo 5 do plano de recuperacao nao tem de onde recriar as chaves: as integracoes (IA, CRM, fornecedores, e-mail) ficam mortas apos o restore.

- **Evidência:** docs/DISASTER_RECOVERY.md:25-26: 'Secrets de edge functions existem so no Supabase - inventariar em cofre externo (1Password/Bitwarden) e acao pendente do PO.' O proprio procedimento de perda total depende disso: docs/DISASTER_RECOVERY.md:52 (cenario 3.3, passo 5) 'Recriar secrets das edge functions (cofre externo)'.
- **Correção proposta:** Dono: criar o cofre (1Password/Bitwarden), copiar para la os segredos listados no painel Supabase > Edge Functions > Secrets e registrar no cofre quem tem acesso. Nunca no repo. Um agente pode preparar a lista de nomes de segredos esperados (sem valores) a partir de docs/ci/SEGREDOS.md e dos resolveCredential() das edges, para servir de checklist.

### `PENDENTE-DONO` · tamanho pequeno

Nenhum alerta de falha chega a uma pessoa: o segredo do canal nunca foi cadastrado e os tres workflows que avisariam estao desligados manualmente.

- **Risco se ficar como está:** Site fora, deploy de producao com erro, cron falhando ou migration travada passam sem ninguem saber. Foi exatamente o cenario do PR #1829 (19 previews em ERROR sem aviso) documentado no cabecalho de deployment-failure-alert.yml.

- **Evidência:** GitHub Actions secrets do repo = 25, nenhum de alerta (lista completa: E2E_*, PG*, RESEND_API_KEY, SUPABASE_*, TEST_*, VERCEL_*, VITE_*). O codigo do aviso existe e ja faz no-op: .github/workflows/prod-health.yml:161 ('if: failure() && env.SENTINEL_SLACK_WEBHOOK != \'\''), branch-protection-sentinel.yml:230-245 ('SENTINEL_SLACK_WEBHOOK nao configurado - pulando notificacao'). Alem disso, pelo list_workflows de hoje estao 'disabled_manually': prod-health.yml, branch-protection-sentinel.yml, sentinel-self-test.yml e deployment-failure-alert.yml (este ultimo e o 'arquivo omitido' da auditoria; updated 2026-11-14). Sobra ativo so uptime-monitor.yml, que abre issue no GitHub (uptime-monitor.yml:72-95) - canal que o dono nao acompanha.
- **Correção proposta:** Dono: criar o webhook (Slack ou equivalente) e cadastrar o segredo SENTINEL_SLACK_WEBHOOK no repo; reativar os 4 workflows no painel Actions. Com o segredo no lugar, um agente liga o mesmo passo de notificacao em uptime-monitor.yml e db-apply-migration.yml via PR. Alternativa sem Slack: usar o RESEND_API_KEY que ja existe e mandar e-mail - exige escrever o passo de envio nos workflows.

### `PENDENTE-DONO` · tamanho grande

Nao existe ambiente de teste (staging): 23 workflows ativos rodam contra o banco de producao, incluindo os E2E.

- **Risco se ficar como está:** Todo teste automatico escreve e le no banco que atende o cliente: dado de teste vira dado real, e um E2E pesado concorre com o vendedor pelas conexoes do banco. E nao ha onde ensaiar migration ou deploy antes de produzir.

- **Evidência:** .github/workflows/security-definer-acl-multi-env.yml:8-14 declara: 'removidos o environment e a matriz staging/production (...) O environment staging nao tem secrets proprios: a perna staging lia os secrets do repositorio, ou seja, o mesmo banco canonico. Nao ha staging real.' Cruzando a lista de workflows ativos (37) com git grep 'PGHOST|SUPABASE_DB_PASSWORD|doufsxqlfjyuvxuezpln': 23 workflows ativos batem no banco de producao, entre eles e2e-cart, e2e-quotes, e2e-stock, e2e-critical-flows, e2e-freight, nightly-full, migration-dry-run, policies-baseline, schema-snapshot-export. .github/workflows/e2e-crm-callback-approved.yml:38 ainda comenta 'Preview/staging Supabase - SSOT canonico (doufsxqlfjyuvxuezpln)', isto e, o 'staging' e a propria producao.
- **Correção proposta:** Decisao e gasto do dono: criar um segundo projeto Supabase de staging e cadastrar os secrets do environment 'staging' no GitHub. Depois um agente faz o resto por PR: apontar os workflows de E2E/dry-run para os secrets do environment, restaurar a matriz em security-definer-acl-multi-env.yml e deixar em producao somente deploy-vercel, deploy-edge-functions e db-apply-migration.

### `NAO-VERIFICAVEL` · tamanho medio

Nao existe serie historica de /api/ready: nao da para provar nem negar a instabilidade de PostgREST/Auth.

- **Risco se ficar como está:** O dono nao tem como saber se o login ficou lento ou fora do ar ontem: cada episodio e discutido de memoria. Latencia de 450 ms em auth e postgrest hoje e aceitavel, mas sem serie nao se detecta degradacao.

- **Evidência:** Medicao pontual de hoje (nao e serie): curl https://www.promogifts.com.br/api/ready = HTTP 200, {"status":"ready","checks":{"config":"ok","auth":{"ok",latency_ms:449},"postgrest":{"ok",latency_ms:457}}}, timestamp 2026-12-02T05:10:12Z - a auditoria so conseguiu HTTP000 por proxy. O que falta e o historico: uptime-monitor.yml:28-36 so faz probe e abre/fecha issue, nao persiste resultado em nenhum lugar, e nao ha tabela nem artifact com serie de /api/ready no repo ou no banco.
- **Correção proposta:** Para tornar verificavel: no uptime-monitor.yml gravar cada probe (status + latencia de auth/postgrest) como artifact diario ou em tabela nova (migration) e publicar junto do pgss-slo-report.yml. Sem isso, qualquer afirmacao sobre 'instabilidade dos ultimos dias' fica sem prova.

## notificacoes-comunicacao

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi todas as 8 linhas P1 do arquivo; nada ficou de fora. Juntei duas e resolvi uma.

JUNTADAS: as linhas 1 (A09:PC-020, 'Alerta em tempo real Slack/WhatsApp para uptime e falha de deploy') e 2 (w4-24, 'Nenhum alerta de CI/uptime/n8n chega ao dono') são o mesmo pedido — canal externo de alerta acoplado a ci-issue, uptime-monitor e falha de deploy. Viraram um item só, o primeiro da lista. A parte 'Error Workflow do n8n' da linha 2 não dá para fechar daqui: o n8n é sistema externo e não há arquivo de workflow dele no repo (git grep 'error.workflow' só acha os próprios docs de auditoria) — essa fatia é PENDENTE-DONO (configurar o Error Workflow no painel do n8n). O valor do secret SENTINEL_SLACK_WEBHOOK também não foi verificável: 'gh api .../actions/secrets' retorna 403 pelo proxy desta sessão.

JÁ RESOLVIDA (1): linha 4 — 'Chave do provedor de e-mail (Resend) está vazia'. A auditoria olhou só o banco; o fallback de ambiente está preenchido. Log de produção de hoje, de hora em hora às :10 (função do cron jobid 16, send-scheduled-reports): [credentials] {"event":"credential_resolved","name":"RESEND_API_KEY","source":"env","has_value":true,"value_length":36}. A linha em public.integration_credentials de fato tem secret_value de tamanho 0 e is_active=true, mas supabase/functions/_shared/credentials.ts:1-9 resolve DB primeiro e cai em Deno.env depois — e o env responde. Ou seja: e-mail transacional e relatório agendado NÃO estão travados por falta de chave. Isso também derruba o pressuposto da linha 7 (ela segue na lista como risco latente, não ativo) e os itens EDGE-02/HF-10/NOTIF-07, que a auditoria marcou como 'Não verificável' justamente por não conseguir ler o secret de edge. Sobra só a dívida cosmética de preencher/limpar a linha vazia do banco e documentar — não é P1.

CORREÇÃO À AUDITORIA (linha 5): o texto afirma que 'webhooks de saída nunca são entregues de fato'. A contagem webhook_deliveries=0 e outbound_webhooks.last_triggered_at=NULL é real, mas a causa provável não é cano quebrado no caminho do front: nenhum orçamento jamais atingiu os status assinados pelo webhook — public.quotes tem apenas draft (2), pending (1) e expired (5), e o webhook 'Promo Champions Sync' assina quote.sent/approved/rejected. Não dá para afirmar que o caminho front → webhook-dispatcher falha; o que está provado em falta é o caminho assíncrono (trigger na tabela errada, cron 202 desligado, nenhum cron de retry), que é o que reportei.

NÃO EXECUTEI nenhuma escrita: só SELECT via MCP de leitura, git show/grep e query_logs.

</details>

### `PENDENTE-CODIGO` · tamanho medio

Nenhum evento de orçamento (quote.sent/approved/rejected) é enfileirado para webhook: o trigger que alimenta a fila está pendurado na tabela errada.

- **Risco se ficar como está:** A integração Promo Champions configurada como ativa nunca recebe nada pelo caminho assíncrono; mudança de status de orçamento não gera evento. Só o caminho do front (src/pages/quotes/quote-view/useQuoteViewData.ts:304) chamaria o dispatcher, e sem retry: se a aba fechar ou a chamada falhar, o evento é perdido.

- **Evidência:** SQL em produção: o único trigger de public.dispatch_quote_webhook_event é trg_dispatch_webhook_kit_share, na tabela kit_share_tokens (pg_trigger x pg_class), e essa tabela tem 0 linhas. O corpo da função (pg_proc.prosrc) lê NEW.quote_number, NEW.status, NEW.seller_id e OLD.status — colunas de quotes, que não existem em kit_share_tokens; o EXCEPTION WHEN OTHERS no fim engole o erro. A tabela quotes não tem nenhum trigger de webhook (13 triggers listados, nenhum chama dispatch_quote_webhook_event). public.webhook_outbox = 0 linhas; outbound_webhooks tem 1 ativo ('Promo Champions Sync', eventos quote.sent/approved/rejected) com last_triggered_at = NULL desde 2026-07-09.
- **Correção proposta:** Migration em supabase/migrations/ que faz DROP TRIGGER trg_dispatch_webhook_kit_share ON public.kit_share_tokens e cria o trigger AFTER INSERT OR UPDATE OF status ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.dispatch_quote_webhook_event(); ajustar o ramo TG_OP='INSERT' que hoje referencia OLD.status. Aplicar só pelo workflow db-apply-migration.yml. Depende do item do cron 202 abaixo para a fila ser consumida.

### `PENDENTE-CODIGO` · tamanho grande

Notificação push de verdade (com o site fechado) não existe: só aparece aviso enquanto a aba do navegador está aberta.

- **Risco se ficar como está:** O cliente que concede permissão de notificação acredita que vai ser avisado de queda de preço, orçamento aprovado ou aviso de segurança, e não recebe nada se a aba estiver fechada. É a diferença entre 'o sistema me avisa' e 'eu preciso lembrar de abrir o site'.

- **Evidência:** git grep -niE 'vapid|pushManager|pushSubscription' em origin/main (src, supabase, public) = 0 ocorrências. O único mecanismo é origin/main:src/hooks/ui/usePushNotifications.tsx:83 — new Notification(title, options), que exige a página aberta, e o próprio arquivo não registra service worker. A tabela public.push_subscriptions existe (colunas id, user_id, endpoint, keys, is_active, created_at, updated_at) com 0 linhas e nenhum escritor no código.
- **Correção proposta:** Quatro partes: (1) service worker em public/ com handler 'push' e 'notificationclick'; (2) no front, registrar o SW e chamar PushManager.subscribe com a VAPID public key, gravando endpoint+keys em push_subscriptions via supabase client; (3) nova edge function (ex.: supabase/functions/send-web-push/) assinando JWT VAPID e entregando ao endpoint, lendo VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY pelo _shared/credentials.ts; (4) ligar os pontos que hoje chamam showNotification em usePushNotifications.tsx para também disparar a edge. As chaves VAPID precisam ser geradas e cadastradas pelo dono (supabase secrets set), e o deploy da edge sai só pelo deploy-edge-functions.yml.

### `PENDENTE-CODIGO` · tamanho pequeno

Entrega de webhook que falha nunca é reenviada, e as métricas/limpeza de webhook nunca rodam: as três funções existem no banco mas nenhum cron as chama.

- **Risco se ficar como está:** Qualquer entrega de webhook que falhe (sistema externo fora do ar por minutos) fica marcada como falha para sempre — o dado não chega ao sistema parceiro e ninguém reprocessa. As tabelas de log/métrica também crescem sem limpeza.

- **Evidência:** SELECT em cron.job (134 jobs listados): nenhum command menciona retry_failed_webhook_deliveries, cleanup_webhook_logs ou maintain_webhook_metrics. As três existem em pg_proc (schema public). Os únicos jobs com 'webhook' são 26 (cleanup de nonces), 202 (inativo), 291 (locks) e 295 (log do dispatcher). E o pré-requisito já está satisfeito: SELECT public.get_edge_function_secret('WEBHOOK_DISPATCHER_SECRET') IS NOT NULL retorna true, logo retry_failed_webhook_deliveries não cairia mais no early-return 'not configured in vault'.
- **Correção proposta:** Migration agendando via cron.schedule: 'webhook-retry-failed' a cada 10 min chamando public.retry_failed_webhook_deliveries(), 'webhook-logs-cleanup' diário chamando public.cleanup_webhook_logs() e public.maintain_webhook_metrics(), de preferência dentro de public.fn_cron_safe_run como os jobs 204+ fazem. Aplicar pelo db-apply-migration.yml.

### `PENDENTE-CODIGO` · tamanho pequeno

A edge send-scheduled-reports continua gravando last_sent_at e status 'sent' mesmo quando pula o envio do e-mail — a correção foi aplicada só na função irmã.

- **Risco se ficar como está:** Risco hoje latente, não ativo: a chave do Resend está presente (ver nota), então o envio ocorre de verdade. Mas no dia em que a chave for rotacionada, expirar ou for removida, o painel volta a mostrar 'enviado' para relatórios que nunca saíram — exatamente o engano que a auditoria apontou.

- **Evidência:** origin/main:supabase/functions/send-scheduled-reports/index.ts:52-73 — if (resendKey) {envia} else {console.log('...report send skipped')} e, fora do if, update({last_sent_at: now, next_run_at, updated_at}) seguido de results.push({status: 'sent'}). A mesma falha já foi corrigida na outra função: origin/main:supabase/functions/process-scheduled-reports/index.ts:99 — if (!resendKey) throw new Error('RESEND_API_KEY não configurado'). Os dois crons estão ativos (cron.job 15 '5 * * * *' process-scheduled-reports e 16 '10 * * * *' send-scheduled-reports).
- **Correção proposta:** Em send-scheduled-reports/index.ts, mover a resolução da chave para dentro do try por relatório e trocar o else silencioso por throw new Error('RESEND_API_KEY não configurado'), espelhando process-scheduled-reports/index.ts:96-99; o catch existente já marca status 'error' sem gravar last_sent_at. Há teste de referência em supabase/functions/process-scheduled-reports/index.send-failure.test.ts para copiar.

### `PENDENTE-CODIGO` · tamanho pequeno

O alerta de queda de preço em coleções manda no máximo um aviso por usuário por dia: a chave de dedupe é a data, não o produto.

- **Risco se ficar como está:** Se dois produtos da coleção caem de preço no mesmo dia, o cliente é avisado de um só; e se o mesmo produto cair de novo depois, não há segundo aviso naquele dia. O usuário perde oportunidade de compra achando que está sendo monitorado.

- **Evidência:** origin/main:supabase/functions/collections-watcher/index.ts:107-109 — dayKey = new Date().toISOString().slice(0,10); incidentKey = `collections_drop:${dayKey}`; if (await alreadyNotified(..., incidentKey)) continue. A função alreadyNotified (linhas 19-30) procura metadata->>incident_key igual nas últimas 24h (DEDUPE_WINDOW_HOURS = 24, linha 9). O cron existe e roda (cron.job jobid 254, 'collections-watcher', '23 6 * * *', active = true).
- **Correção proposta:** Trocar a chave por produto (e faixa de preço) dentro do loop de drops: incidentKey = `collections_drop:${item.productId}:${precoAtual}` (ou hash de productId+preço), movendo a checagem alreadyNotified para dentro do laço por produto e agrupando a notificação só dos produtos ainda não avisados. Arquivo único, deploy pelo deploy-edge-functions.yml.

### `PENDENTE-CODIGO` · tamanho medio

Nenhum alerta externo (WhatsApp/e-mail/Slack) avisa o dono quando o site cai, o deploy de produção falha ou a CI quebra: tudo morre dentro de uma issue do GitHub.

- **Risco se ficar como está:** Site fora do ar ou deploy de produção quebrado podem ficar horas sem ninguém saber — o aviso só aparece se alguém abrir o GitHub. É o item de maior impacto do domínio.

- **Evidência:** origin/main:.github/workflows/uptime-monitor.yml:14-17 (roda a cada 30 min, permissions apenas issues:write; grep -niE 'whatsapp|resend|slack|email|evolution|telegram' no arquivo = 0 ocorrências). origin/main:.github/actions/ci-issue/action.yml = 0 ocorrências do mesmo grep. origin/main:.github/workflows/deployment-failure-alert.yml:44-46 só comenta no PR ou abre issue. O único canal externo que existe no repo é opcional e em outros dois workflows: .github/workflows/prod-health.yml:161-173 e .github/workflows/branch-protection-sentinel.yml:230-245, ambos no-op se o secret SENTINEL_SLACK_WEBHOOK estiver vazio.
- **Correção proposta:** Criar uma action composta reaproveitável (ex.: .github/actions/notify-owner) que faça POST no SENTINEL_SLACK_WEBHOOK e/ou chame a edge send-transactional-email (a chave Resend está ativa — ver nota), e chamar essa action em: .github/actions/ci-issue/action.yml, .github/workflows/uptime-monitor.yml (step de falha) e .github/workflows/deployment-failure-alert.yml. Documentar o secret em docs/ci/SEGREDOS.md. Workflow/CI exige PR aberta para o dono (AGENTS.md Git 7).

### `PENDENTE-DECISAO` · tamanho pequeno

O cron da fila de webhooks (jobid 202, process-webhook-outbox) está desligado desde que foi criado e nunca executou — precisa decidir religar ou remover o módulo.

- **Risco se ficar como está:** Enquanto fica neste limbo, a fila existe, o trigger existe e o webhook está marcado como ativo no painel, mas nada é entregue — o dono vê uma integração 'ligada' que não faz nada. Também mantém código morto que outro agente vai auditar de novo.

- **Evidência:** cron.job jobid 202 'process-webhook-outbox', schedule '* * * * *', active = false. SELECT count(*) FROM cron.job_run_details WHERE jobid=202 = 0 (nunca rodou). O motivo original está em supabase/migrations/20260623110756_disable_webhook_outbox_cron_missing_secret.sql:1-5 ('secret WEBHOOK_DISPATCHER_URL não configurado → 14 falhas/hora'), mas hoje pg_proc.prosrc de fn_process_webhook_outbox_batch tem TRY-CATCH com endpoint hardcoded de fallback (…/functions/v1/webhook-dispatcher) e fallback de secret para WEBHOOK_DISPATCHER_SECRET, que existe no vault — ou seja, a razão de 2026-06-23 não se aplica mais.
- **Correção proposta:** Pergunta ao dono, em uma frase: 'A integração de webhook de saída (Promo Champions) vai continuar existindo? Se sim eu religo a fila; se não, apago a tabela webhook_outbox, as funções e o webhook cadastrado.' Se religar: migration com cron.alter_job(202, active := true) depois de corrigir o trigger (item acima). Se remover: migration de DROP do módulo — nesse caso é dado destrutivo em produção e exige PR aberta para o dono (AGENTS.md Git 7).

## bi-inteligencia-relatorios

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi as 5 linhas P1 do arquivo (a contagem da auditoria esta certa: 5). Nada cortado.

RESOLVIDO (1 de 5) — linha 5, "Capturar ocorrencia real e confirmar causa-raiz (H1-H5) do crash em /inteligencia-comercial", marcada como "Nao verificavel" pela auditoria porque a telemetria nao tinha sido consultada. Consultei: a tabela e public.frontend_telemetry (sink de src/services/telemetryService.ts:121, usado por src/components/errors/EnhancedErrorBoundary.tsx:185). SQL: 221 eventos na rota, 117 deles event_type='error'. A causa-raiz esta registrada: `ReferenceError: Cannot access 'data' before initialization at MarketIntelligenceInsightsCard` (34 eventos unhandled_error + 17 react_error_boundary entre 2026-07-24 12:40 e 12:56; variante "Cannot access 'p' before initialization" em 2026-07-25 13:35-13:40, mesma raiz apos minificacao). Ultimo erro na rota: 2026-07-25 13:40:23. Depois disso, 58 eventos na rota (ultimo em 2026-11-20) e ZERO erros. No codigo atual o TDZ nao existe mais: origin/main:src/components/intelligence/MarketIntelligenceInsightsCard.tsx:148 declara `const { data, ... } = useQuery` antes de qualquer leitura, e a dependencia que causava o ciclo foi movida para um hook separado em :194 (`useZeroResultDiagnosis({ enabled: data?.empty === true })`). Frente encerrada; o que falta e so registrar isso no relatorio qa/INTELIGENCIA_COMERCIAL_ERROR_BOUNDARY_REPORT.md (secao 8-9), que nao e P1.

DESDOBRAMENTO — a linha 1 da auditoria junta duas coisas com blocos diferentes, e por isso aparecem como dois itens no meu relatorio (nao sao duplicata): o selo ausente no ClientHealthHero e codigo puro e pode ser feito ja; trocar mock por estado vazio depende de uma regra que so o dono define. Nenhum dos dois esta feito.

Nenhum item desta lista tem PR aberta: busquei por app_vitals, CoverageInsights e manual_regenerate em `gh api search/issues` (is:pr is:open) -> 0 resultados em cada.

NAO CONFERIDO POR ESTAR FORA DO ESCOPO P1: as 65 linhas P2/P3 do arquivo (32 P2 + 33 P3), inclusive os destaques do cabecalho sobre dashboard sem KPIs de vendas e ausencia de modulo de relatorios — a auditoria os classifica como P2/P3, nao P1.

Base da conferencia: origin/main em 82aaacf3bcfa244c2b56487b83796579d16259f9 (2026-12-02 01:05) e banco de producao doufsxqlfjyuvxuezpln, somente leitura. Nenhuma escrita feita.

</details>

### `PENDENTE-CODIGO` · tamanho pequeno

O bloco 'Saude da aplicacao' do painel admin de telemetria quebra: a RPC get_app_health_summary le a tabela app_vitals, que nao existe em producao.

- **Risco se ficar como está:** Em /admin (aba telemetria), a secao de saude da aplicacao cai no SectionErrorBoundary e nao mostra nenhum KPI (requisicoes/min, %4xx, %5xx, p95, rotas com erro, latencia de edges). O dono perde o painel que usaria para ver se o app esta de pe. Nao testei como admin (a RPC barra o papel do MCP com 'forbidden' na linha 7 antes de chegar ao SELECT); a ausencia da tabela e o corpo da funcao sao prova estrutural.

- **Evidência:** SQL em producao: `select to_regclass('public.app_vitals')` -> null; a mesma consulta mostra get_app_health_summary e record_app_vital presentes e `position('app_vitals' in pg_get_functiondef(...))` = 3752 e 346. O corpo tem `FROM public.app_vitals WHERE created_at >= v_since` dentro da CTE que alimenta `RETURN jsonb_build_object(..., 'web_vitals', v_vitals)` — caminho sem desvio. Consumidor: origin/main:src/pages/admin/telemetry/useAppHealth.ts:65 `supabase.rpc('get_app_health_summary')`, renderizado em src/pages/admin/AdminTelemetriaPage.tsx:225-227. Nenhuma migration cria a tabela: `git grep -n 'CREATE TABLE.*app_vitals' origin/main -- supabase/migrations` -> 0 resultados.
- **Correção proposta:** Caminho mais barato: migration em supabase/migrations/ que recria get_app_health_summary sem a CTE de app_vitals e sem a chave 'web_vitals' do jsonb_build_object — a interface AppHealthSummary (src/pages/admin/telemetry/useAppHealth.ts:54-60) nem declara esse campo, ou seja, o front nao usa. Na mesma migration, remover ou neutralizar record_app_vital (sem chamador: `git grep -n record_app_vital origin/main -- src supabase/functions` so acha src/integrations/supabase/types.ts:64256). Aplicar pelo workflow db-apply-migration.yml. Alternativa mais caranao recomendada: recriar a tabela app_vitals, que ficaria vazia por falta de coletor no front.

### `PENDENTE-CODIGO` · tamanho pequeno

No painel /admin/consumo-ia, o total de regeneracoes manuais e sempre 0 e a taxa de cache fica sempre 100%, porque a edge grava event_type 'regenerate' e o painel conta 'manual_regenerate'.

- **Risco se ficar como está:** O painel de consumo de IA mostra 0 regeneracoes e 100% de aproveitamento de cache mesmo quando o usuario clicou 'atualizar' varias vezes e gastou credito de IA. Decisao de custo de IA em cima de numero que nunca sai de zero.

- **Evidência:** origin/main:supabase/functions/market-intelligence-insights/index.ts:431 `event_type: body.forceRefresh ? "regenerate" : "generate"` (e :287 'cache_hit'); origin/main:src/pages/admin/ai-usage/MarketIntelInsightsUsagePanel.tsx:62 `events.filter((e) => e.event_type === 'manual_regenerate').length`. Consequencia no mesmo arquivo, :66-71: cacheHitRate = cacheCount/(cacheCount+totalRegens) com totalRegens fixo em 0 -> 100%. SQL em producao: `select function_name, event_type, count(*) from ai_usage_events group by 1,2` -> 0 linhas (tabela vazia, nenhum valor 'manual_regenerate' jamais gravado).
- **Correção proposta:** Uma linha em src/pages/admin/ai-usage/MarketIntelInsightsUsagePanel.tsx:62: contar `e.event_type === 'regenerate'` (ou aceitar os dois valores durante a transicao). Para a parte dos filtros, incluir categoryId/supplierId/productId no metadata do insert em supabase/functions/market-intelligence-insights/index.ts:432-440 — hoje so vao period_days e focus, e os filtros ficam escondidos dentro do hash de buildCacheKey (index.ts:270), ilegivel para o painel.

### `PENDENTE-CODIGO` · tamanho pequeno

O hero do Cliente 360 (ClientHealthHero) mostra score de saude, categoria favorita e sugestoes de produto sem nenhum selo quando os dados vem do fallback simulado.

- **Risco se ficar como está:** O vendedor abre o Cliente 360 em reuniao e le score de saude, categoria favorita e sugestoes de produto como se fossem historico real do cliente. Com companies=0 e 8 orcamentos no banco, praticamente todo cliente cai no mock, e o bloco mais visivel da tela e justamente o que nao avisa.

- **Evidência:** origin/main:src/components/bi/ClientHealthHero.tsx:79-98 consome useClientAffinity e useClientCategoryAffinity; `git grep -n isMock origin/main -- src/components/bi/ClientHealthHero.tsx` retorna 0 linhas (os irmaos ClientSeasonalityHeatmap.tsx:118-121, ClientAffinityProducts.tsx:44, ClientCategoryRadar.tsx:168 todos tem selo). Os hooks ainda retornam mock: useClientAffinity.ts:126,178-182; useClientCategoryAffinity.ts:61-88,113; useClientSeasonality.ts:288-301. SQL em producao: companies=0, quotes=8 em 12 meses -> o ramo `if (!hasEnoughData)` (useClientSeasonality.ts:289) e `if (rows.length === 0) return buildMockResult()` (useClientCategoryAffinity.ts:113) sao o caminho normal hoje, nao excecao.
- **Correção proposta:** Propagar `isMock` dos hooks ate o hero: em src/components/bi/ClientHealthHero.tsx ler affinity.data?.isMock / clientCats.isMock (e health, se tiver) e renderizar o mesmo Badge 'dado simulado' usado em ClientSeasonalityHeatmap.tsx:118-121, cobrindo o score, a categoria favorita, a categoria-oportunidade e a lista de sugestoes.

### `PENDENTE-CODIGO` · tamanho medio

A pagina de cobertura de testes (/ferramentas/cobertura) mostra numeros fixos escritos no codigo e nao tem link em nenhum menu.

- **Risco se ficar como está:** Quem chegar na URL le 86% de cobertura em /produtos e 69% em /orcamentos — numeros de exemplo congelados em maio de 2026, sem nenhum aviso. Exposicao baixa porque nao esta no menu; por isso fica por ultimo na fila.

- **Evidência:** origin/main:src/pages/tools/CoverageInsightsDashboardPage.tsx:14-25 array `seedData` com 9 snapshots de maio/2026 e :43 `useState<CoverageSnapshot[]>(seedData)`; nenhum supabase/useQuery/fetch no arquivo. Rota existe (origin/main:src/routes/tools-routes.tsx:95) mas `git grep -n 'ferramentas/cobertura' origin/main -- src` so acha o proprio arquivo de rotas — nenhuma entrada em src/components/layout/SidebarReorganized.tsx. A pagina tambem nao tem aviso de dado de exemplo (grep por exemplo/demo/ficticio/simulado no arquivo -> so as linhas do proprio seedData).
- **Correção proposta:** Duas opcoes, por ordem de custo: (a) marcar a pagina como demonstracao — trocar o `useState(seedData)` por estado vazio com um aviso 'carregue um JSON de cobertura' (o parseDataset e o Upload ja existem, linhas 27-33 e import :2); (b) ligar numa fonte real, o que exige antes decidir quem grava a cobertura (job de CI escrevendo numa tabela nova). Em qualquer caso, nao vale adicionar link no menu enquanto o dado for o seedData.

### `PENDENTE-DECISAO` · tamanho medio

Nao existe decisao registrada sobre manter dado simulado no BI do cliente em vez de estado vazio.

- **Risco se ficar como está:** Enquanto a regra nao esta decidida, cada tela do BI resolve sozinha (algumas avisam, o hero nao), e nenhum agente pode remover o mock sem risco de apagar o comportamento que o dono queria.

- **Evidência:** Fallback mock deliberado e documentado nos 3 hooks (origin/main:src/hooks/bi/useClientSeasonality.ts:5 'Fallback mock deterministico se < 3 meses com dados'; useClientAffinity.ts:4; useClientCategoryAffinity.ts:6) e em src/lib/bi/mockData.ts; nenhum doc de decisao do PO citado na linha 1 da auditoria (docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/bi-inteligencia-relatorios.md, linha 1 da tabela).
- **Correção proposta:** Pergunta para o dono: quando um cliente ainda nao tem historico suficiente, a tela deve mostrar numeros de exemplo marcados como 'simulado', ou deve mostrar 'ainda sem dados deste cliente' e esconder os graficos? Se a resposta for 'sem dados', trocar os tres fallbacks (useClientSeasonality.ts:288-301, useClientAffinity.ts:177-182, useClientCategoryAffinity.ts:113) por estado vazio e remover src/lib/bi/mockData.ts dos hooks. Se for 'simulado', basta o selo do item anterior e registrar a decisao em docs/pendencias/_regras-de-negocio.md.

## docs-governanca-processo

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Contagem real: 5 linhas P1, todas em docs-governanca-processo.md (linhas 20-24 = itens 1 a 5); docs-governanca-processo-parte-2.md tem ZERO P1 — contei a coluna de severidade e sao 166 P3 e nada mais (o unico 'P1' no arquivo esta no texto de origem do item 257, 'roadmap P1 #12', nao na coluna de severidade). Conferi as 5; nenhuma ficou de fora. JUNTEI os itens 3, 4 e 5 num unico pendente: os tres pedem o mesmo entregavel (registro das decisoes D1-D8 do Kit Maker pelo dono) e os itens 3 e 4 citam a mesma linha de origem (docs/plans/KIT_MAKER_PLANO_CORRECOES_50_ETAPAS_2026-09-27.md:129); o item 5 e o subconjunto D7/D8 com a consequencia no codigo. ja_resolvidos = 0 porque nenhum dos 5 esta fechado, mas registro um avanco parcial: a parte de CODIGO do item 5 (KMM-075 — filtro 'Publicados' sempre vazio e kit pronto sem filtro, mais teste de classificacao) JA ESTA CORRIGIDA na main: src/pages/kit-builder/KitLibraryPage.tsx:46-51 passou o filtro para 'ready', src/components/kit-library/KitLibraryStats.tsx:36-41 passou o card para 'ready' e existe src/lib/kit-builder/__tests__/status-classification.test.ts:26-27 cobrindo o selo; o que sobrou do item 5 e so a decisao formal D7/D8 e a acao de publicar. LIMITACAO do item 1: nao consegui ler a protecao de branch/rulesets ao vivo — 'gh api repos/.../branches/main/protection' devolveu 403 ('Resource not accessible by integration') e 'repos/.../collaborators' foi bloqueado pelo proxy, e o MCP GITHUB (github_get_branch_rules e github_list_rulesets) devolveu 403 'API rate limit exceeded'. Ou seja, confirmei que o CODEOWNERS tem dono unico e que os ultimos 50 commits sao todos da mesma conta, mas NAO VERIFIQUEI se o ruleset de main hoje exige alguma aprovacao nem se ja existe conta de maquina colaboradora; se o dono quiser essa parte fechada, reconferir quando a cota da API voltar.

</details>

### `PENDENTE-DECISAO` · tamanho pequeno

Mockup: decisoes D1 (cliente obrigatorio no documento timbrado?) e D2 (Pantone detectado e 'em uso' ou so sugestao?) continuam sem resposta do dono, e o documento que vai para o cliente ja e gerado com o default do agente.

- **Risco se ficar como está:** Hoje o vendedor gera e envia o papel timbrado sem cliente identificado e com um Pantone que o sistema apenas adivinhou, impresso como se fosse o codigo definitivo — risco de o cliente aprovar uma cor que a producao nao entrega e de documento comercial sem identificacao do destinatario.

- **Evidência:** docs/MOCKUP_DECISOES_2026-10-08.md:89-94 — secao '4. Pendente — espera o dono' com D1 e D2 abertas (mesma pendencia em docs/PLANO_MOCKUP_50_ETAPAS_ADENDO_CODEX.md, bloco 'Decisoes fechadas em 08/10', ultima linha: 'Pendentes: D1 ... e D2 ...'). Codigo em origin/main: src/components/mockup/approval/MockupLayoutButtons.tsx:167-171 handleGenerateDocument abre o papel timbrado sem exigir cliente (so checa generatedMockup); src/components/mockup/approval/MockupApprovalTemplate.tsx:507 e :536 imprimem 'Cores Pantone' e 'Codigo Pantone' sem qualquer qualificador de detectada/sugerida/aplicada.
- **Correção proposta:** Dono responde duas frases num doc versionado (atualizar docs/MOCKUP_DECISOES_2026-10-08.md secao 4): (a) no documento timbrado enviado ao cliente, o cliente e obrigatorio ou segue opcional? (b) o codigo Pantone que o sistema detecta aparece como cor confirmada ou como sugestao a confirmar? Depois: se (a) obrigatorio, validacao em MockupLayoutButtons.tsx:168 antes de abrir o preview; se (b) sugestao, rotular em MockupApprovalTemplate.tsx:493-540 (ex. 'Pantone sugerido — confirmar com a producao').

### `PENDENTE-DECISAO` · tamanho medio

Kit Maker: as decisoes D1-D8 do dono nunca foram registradas e, por causa de D7, nao existe nenhuma acao de publicar/compartilhar kit no app — o ciclo de vida para em 'ready'.

- **Risco se ficar como está:** O vendedor monta o kit, salva como pronto e nao consegue publicar nem compartilhar: o selo 'Publicado' e a nocao de kit publicado existem no vocabulario do produto mas nenhum caminho da UI chega la (0 kits shared/published em producao). Enquanto D1-D8 nao sao fechadas, as etapas de fechamento de caixa, embalagem/peso, frete, PDF e selos seguem rodando com defaults que o dono nunca aprovou.

- **Evidência:** docs/plans/KIT_MAKER_PLANO_CORRECOES_50_ETAPAS_2026-09-27.md:76-83 lista D1-D8 como 'Decisoes que precisam ser resolvidas, nao presumidas'; git grep 'D1 — Fechamento|D7 — Publicacao' em origin/main so acha o proprio plano e auditorias (nenhum doc de decisao). Codigo (origin/main): src/lib/kit-builder/persistence.ts:31 getPersistedKitStatus so devolve 'draft'|'ready'; :36-41 getKitStatusBadge mapeia qualquer outro status para 'Publicado' (ramo inalcancavel); git grep por compartilh|publicar|share em src/pages/kit-builder, src/components/kit-library e src/hooks/kit-builder nao acha nenhuma acao que grave 'shared'/'published'. SQL producao (doufsxqlfjyuvxuezpln): select status, count(*) from custom_kits -> draft 23, ready 5, zero shared/published; pg_constraint em custom_kits tem so custom_kits_revision_non_negative (nenhum CHECK de status) e os 2 triggers (set_updated_at_trigger, trg_custom_kits_sync_user_id) nao validam status.
- **Correção proposta:** 1) Dono responde D1-D8 num doc versionado (ex. docs/decisoes/KIT_MAKER_D1_D8.md), com foco em D7: qual acao do vendedor transforma um kit 'pronto' em 'publicado/compartilhado' (gerar link? enviar para orcamento? botao explicito?) e D8 (conta de teste + teto de custo de IA). 2) Com D7 fechada, implementar a acao: botao em src/pages/kit-builder/KitLibraryPage.tsx + mutation em src/hooks/kit-builder/useCustomKitPersistence.ts gravando status 'shared', migration em supabase/migrations/ com CHECK de status ('draft','ready','shared','archived') e transicao valida, e reativar o filtro/contador ('Publicados') em src/pages/kit-builder/KitLibraryPage.tsx:46-51 e src/components/kit-library/KitLibraryS…

### `PENDENTE-DONO` · tamanho pequeno

Governanca do repo continua com um unico dono: todas as 58 regras do CODEOWNERS apontam para a mesma conta que abre e mergeia as PRs, logo nenhum arquivo de governanca passa por revisao humana independente.

- **Risco se ficar como está:** Nao afeta uma tela do usuario final, mas qualquer agente com o PAT atual altera workflow, CODEOWNERS, baselines de seguranca e o client Supabase e mergeia sem ninguem olhar — foi exatamente esse caminho que causou o incidente 401 em producao citado no proprio CODEOWNERS. Tambem e ponto unico de falha se o dono ficar indisponivel.

- **Evidência:** .github/CODEOWNERS em origin/main: 58 linhas de regra, todas com owner @adm01-debug (git show origin/main:.github/CODEOWNERS | grep -v '^#' | awk '{print $2}' | sort | uniq -c -> '58 @adm01-debug'), inclusive .github/workflows/, .github/CODEOWNERS, .github/required-checks.json, scripts/, src/integrations/supabase/ e scripts/validate-supabase-config.mjs. git log origin/main -50 --pretty=%an -> 50/50 commits de 'adm01-debug'. Existe gate de cobertura (.github/workflows/deploy-gates.yml:433 'Gate 1.17 — CODEOWNERS coverage de gate files' via scripts/check-codeowners-coverage.mjs --gate), mas cobertura nao cria segundo revisor.
- **Correção proposta:** Acao do dono no painel do GitHub, fora do repo: (1) criar conta de maquina (ex. promo-gifts-bot) com acesso de push e trocar o PAT usado pelos agentes (MCP 'GITHUB - MCP - FOREVER') para essa conta; (2) no ruleset de main exigir 1 approving review + 'Require review from Code Owners' e desligar bypass para a conta de maquina; (3) manter @adm01-debug como unico code owner humano no .github/CODEOWNERS. Nenhum agente pode fazer isso: exige criar conta e mudar configuracao de organizacao.

## magazine-revista

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Os 3 P1 do arquivo (linhas #2, #3, #4) foram conferidos; nenhum corte. Nenhum deles esta 100% feito, mas o #4 ("ciclos de publicar/duplicar/revogar sem teste automatico real em CI") esta PARCIALMENTE desatualizado e eu reduzi o escopo do reporte: a perna de PUBLICAR ja existe e ja roda em CI com conta autenticada - e2e/flows/magazine-publish-smoke.spec.ts cria revista, adiciona produto, publica, le o clipboard, abre a URL /revista-publica/<token> em aba anonima e afirma que nao vai para /login nem manda Authorization para a edge magazine-public-view; o spec e tag @smoke (linha 100), casa com o testMatch /smoke\.spec\.ts/ do project chromium-smoke (playwright.config.ts:156-167) e esse project e executado por npm run test:e2e:smoke -> scripts/run-smoke-filtered.mjs no "Gate 3" de .github/workflows/deploy-gates.yml:670-693, que e alimentado pelos secrets E2E_USER_EMAIL/E2E_USER_PASSWORD e faz parte do unico required check de main ("Gate Final - Deploy Ready", .github/required-checks.json). O que sobrou do #4, e o que reportei, e duplicar e revogar. NAO VERIFIQUEI uma coisa nesse item: se o secret E2E_USER_EMAIL esta realmente preenchido no repo - sem ele o workflow cai no ramo publico (deploy-gates.yml:688-693) e o spec de publicacao nao roda. Nao consegui conferir: 'gh api .../actions/secrets' e bloqueado pelo proxy (HTTP 403 "Access to this GitHub Actions path is not permitted") e a API de workflow runs via MCP voltou 403 rate limit (rate_remaining 0). Vale um 'gh run view' no proximo deploy-gates para ver se aparece o aviso "E015 - mock auth ativo ou sem credenciais E2E". O item #1 do arquivo e P0 (RPC-only da revista) e nao entrou neste escopo. Nenhum dos 3 esta marcado "Superado" e nao ha duplicata entre eles. O #3 ficou como PENDENTE-DECISAO porque o caminho de codigo e grande e muda conforme a resposta do dono a esta pergunta: "quando o cliente clicar em PDF na revista, ele deve BAIXAR um arquivo PDF pronto (o sistema gera no servidor, custa mais para construir e manter) ou continuar usando o 'Salvar como PDF' do navegador (de graca, mas o resultado varia por navegador)?" Se a resposta for a segunda, o conserto e so trocar o rotulo do botao e o item sai do backlog.

</details>

### `PENDENTE-CODIGO` · tamanho medio

Duplicar revista e revogar o acesso publico (despublicar) nao tem nenhum teste automatico: nao existe spec de E2E para esses dois caminhos, so para publicar.

- **Risco se ficar como está:** Duplicar uma revista e revogar um link publico podem quebrar em producao sem ninguem notar: revogacao que nao revoga deixa preco e catalogo de cliente acessiveis por link antigo, e duplicacao quebrada perde o trabalho de montar a revista. Sao os dois caminhos de maior dano do modulo e nenhum tem rede de protecao.

- **Evidência:** As funcoes existem em producao (SELECT proname FROM pg_proc WHERE proname ILIKE '%magazine%' -> magazine_duplicate_v2, magazine_unpublish_v2, magazine_archive_v2, magazine_reactivate_v2) e estao ligadas na UI (origin/main:src/pages/magazine/MagazineListPage.tsx:247-258 e :564 'Duplicar'; src/services/magazineService.ts:686 rpc('magazine_duplicate_v2')). Mas 'git grep -l -iE "revok|revogar|duplicar|duplicate" origin/main -- e2e/' retorna 20 arquivos, nenhum de magazine; e os 10 specs de magazine em e2e/ (git ls-tree -r origin/main e2e/ | grep magaz) cobrem header, preview, galeria, viewer, ring focus, smoke de leitura e magazine-publish-smoke.spec.ts. Esse ultimo cobre criar->adicionar item->publicar->abrir URL publica (e2e/flows/magazine-publish-smoke.spec.ts:100-141) e para ai: nao ha assercao de revogar nem de duplicar.
- **Correção proposta:** Estender e2e/flows/magazine-publish-smoke.spec.ts (ja autenticado e ja no project chromium-smoke, que o Gate 3 roda) com dois trechos: (a) apos validar a URL publica, chamar o 'Despublicar' da UI e afirmar que a mesma URL passa a responder 404/410 em contexto anonimo contra a edge magazine-public-view; (b) um spec irmao (e2e/flows/magazine-duplicate-smoke.spec.ts, tag @smoke, nome terminando em smoke.spec.ts por causa do testMatch /smoke\.spec\.ts/ em playwright.config.ts:163) que usa o menu 'Duplicar' de MagazineListPage.tsx:564 e afirma a copia na lista + cleanup via e2eName.

### `PENDENTE-DECISAO` · tamanho grande

O botao "PDF" (com icone de download) do editor da revista nao gera nem baixa PDF nenhum: abre uma tela de impressao e joga o usuario no dialogo do navegador. Nao existe render de PDF no servidor nem bucket para guardar o arquivo.

- **Risco se ficar como está:** O usuario clica em um botao que diz PDF com seta de download e nao recebe arquivo: cai no dialogo de impressao, o resultado depende das margens/cabecalho que o navegador dele estiver usando, e nao ha como gerar o PDF de forma automatica (anexar em e-mail, link, envio em lote). Promessa visivel na UI que o sistema nao cumpre.

- **Evidência:** origin/main:src/pages/magazine/MagazineEditorPage.tsx:468-476 (botao com icone Download e rotulo 'PDF') -> openPrint em :298-307 -> rota /magazine/:id/print (src/routes/tools-routes.tsx:122) -> src/pages/magazine/MagazinePrintPage.tsx:60 'window.print()' e :112 rotulo 'Salvar como PDF'. Mesma coisa na revista publica: src/pages/magazine/PublicMagazineView.tsx:346. Nao existe edge de PDF: 'git ls-tree origin/main supabase/functions/' so traz magazine-import-local, magazine-public-react, magazine-public-view, magazine-reader-state-read, magazine-reader-state-write; nenhuma funcao com 'pdf' no nome em 115 edges. Banco de producao: SELECT id FROM storage.buckets -> 11 buckets, nenhum 'magazine-pdfs'.
- **Correção proposta:** Primeiro a decisao do dono (abaixo). Se for PDF de servidor: (1) edge supabase/functions/magazine-pdf-render (render HTML->PDF do mesmo markup de MagazinePrintPage, reusando o contrato de magazine-public-view para ler a revista por token); (2) migration em supabase/migrations/ criando bucket 'magazine-pdfs' + policies de storage.objects (leitura por token/owner, escrita so service_role); (3) deploy pelo workflow deploy-edge-functions.yml; (4) trocar openPrint por chamada a edge + download do arquivo em MagazineEditorPage.tsx:472 e PublicMagazineView.tsx:346; (5) gate no CI (ja existe pdf-quality.yml e pdf-visual-regression.yml como molde). Se for manter impressao do navegador: trocar o rotu…

### `PENDENTE-DONO` · tamanho grande

Nao existe ambiente intermediario (staging) onde a jornada da revista (criar -> publicar -> acessar -> revogar) seja provada antes de ir para producao; todo teste ao vivo bate no proprio banco de producao.

- **Risco se ficar como está:** Nao e falha de funcionalidade para o usuario final: a revista funciona. O risco e de processo - toda validacao ao vivo (inclusive o smoke autenticado que cria revista) acontece no banco de producao, entao um bug de publicacao so aparece em producao e lixo de teste nasce no banco real.

- **Evidência:** origin/main:.github/workflows/security-definer-acl-multi-env.yml:13-14 "O environment `staging` nao tem secrets proprios: a perna 'staging' lia os secrets do repositorio, ou seja, o mesmo banco canonico. Nao ha staging real." (a matriz staging/production foi removida em 2026-11-13, linha 8). Confirmado em todo o CI: 'git grep -in staging origin/main -- .github/workflows/' so retorna esse comentario, um diretorio temporario em schema-snapshot-export.yml:226-246 e dois comentarios dizendo que o 'preview/staging' Supabase e o proprio canonico (e2e-crm-callback-approved.yml:38, e2e-freight.yml:4). O spec autenticado da revista roda contra producao: e2e/flows/magazine-publish-smoke.spec.ts:30-32 do cabecalho exige usuario do BD Gold doufsxqlfjyuvxuezpln.
- **Correção proposta:** Acao do dono fora do repo: criar um projeto Supabase de staging (custo mensal) e cadastrar os secrets desse projeto em um environment 'staging' no GitHub. So depois um agente pode: aplicar as migrations la pelo db-apply-migration.yml, publicar as edges de magazine por deploy-edge-functions.yml e reintroduzir a matriz de ambiente em security-definer-acl-multi-env.yml + rodar magazine-publish-smoke contra ele.

## outro

<details><summary>Nota do revisor deste domínio (contagem, itens descartados e por quê)</summary>

Conferi os 3 P1 do arquivo (nenhum corte). O arquivo tem exatamente 3 linhas P1 - bate com o que a auditoria conta no cabecalho (127 pendencias, P1: 3). Nenhum dos 3 esta marcado como "Superado" e nao ha duplicata entre eles.

JA RESOLVIDO (1 de 3) - item #1, "Artefatos mortos na raiz e mock no caminho de producao (ProductMatchPage)": a parte que doi no usuario esta corrigida. Em origin/main:src/pages/products/ProductMatchPage.tsx:52 o fallback virou `dbProducts.length > 0 ? dbProducts : import.meta.env.DEV ? MOCK_MATCH_PRODUCTS : []`, com comentario explicito na linha 51 ("Em producao nunca exibimos mock"). Como `import.meta.env.DEV` e constante de build no Vite, em producao o ramo vira `false ? MOCK : []` e o mock e eliminado do bundle - ou seja, ninguem na rota /match (src/routes/tools-routes.tsx:90) ve produto inventado; na pior hipotese ve lista vazia. `git grep MOCK_MATCH_PRODUCTS origin/main -- src/` retorna apenas 2 ocorrencias: a definicao em src/data/mock-match-products.ts:9 e esse uso guardado. Sobrou so residuo de higiene, sem impacto nenhum para o usuario e sem peso de P1: test-hooks-safety.mjs e test-magazine-fix.mjs continuam na raiz do repo (confirmado por `git ls-tree origin/main --name-only`), sao dois scripts soltos de teste manual de 2026 que nao entram em build nem em CI. Nao reportei como pendencia P1 por isso; se quiser limpar, e um PR de 3 linhas (deletar os 2 arquivos).

Observacao de metodo: trabalhei sempre contra `git show origin/main:<arquivo>`, nao contra o working tree (a arvore local esta na branch claude/fix-rollback-migrations-pendentes-261202-0540). Nenhuma escrita foi feita: so leitura de arquivo, git show, grep e SELECT no banco de producao.

</details>

### `PENDENTE-DECISAO` · tamanho grande

A tela /admin/workflows (Workflows IA) deixa montar o fluxo, nomear, ativar e arrastar etapas, mas nao tem botao de salvar nem nada que grave: tudo se perde ao recarregar a pagina, e nenhum workflow jamais executa.

- **Risco se ficar como está:** Quem tem papel dev (hoje, na pratica, o dono) abre a tela, monta um fluxo de varias etapas, marca como 'Ativo', e perde tudo no primeiro F5 - sem nenhum aviso. Pior: o badge 'Ativo' e o botao 'Ativar' sugerem que o workflow esta rodando quando nada roda. E a tela que mais parece pronta e menos faz. Exposicao limitada porque a rota exige papel dev + MFA (bloco <DevRoute> em admin-routes.tsx:121), ou seja, cliente final nao ve.

- **Evidência:** origin/main:src/components/workflows/WorkflowCanvas.tsx:53-60 (useState + crypto.randomUUID como unica fonte de estado); grep por supabase|invoke|localStorage|useMutation|useQuery|from( no arquivo inteiro (273 linhas) retorna ZERO ocorrencias; AdminWorkflowsPage.tsx:32 renderiza <WorkflowCanvas /> sem prop de persistencia; rota viva em src/routes/admin-routes.tsx:137 (dentro do bloco <DevRoute>, linha 121) e item de menu em src/components/layout/SidebarReorganized.tsx:352-358 (devOnly: true). No banco de producao: SELECT em information_schema.tables com table_name ILIKE '%workflow%' retorna [] - nao existe tabela alguma para guardar workflow.
- **Correção proposta:** Pergunta para o dono em uma frase: 'A tela de Workflows IA e para valer (vamos construir o motor que de fato executa os fluxos) ou tiramos ela do ar?'. Se for para valer (grande): migration em supabase/migrations/ criando ai_workflows + ai_workflow_steps (ou steps em jsonb) com RLS por papel dev/admin, hook src/hooks/workflows/useWorkflows.ts (useQuery/useMutation), trocar o useState de WorkflowCanvas.tsx:53 por esse hook, botao Salvar no header (linha ~127), e uma edge function supabase/functions/ai-workflow-run/ para execucao; deploy pelo deploy-edge-functions.yml e DDL pelo db-apply-migration.yml. Se for para tirar do ar (pequeno): remover a rota em admin-routes.tsx:137, o item em Sideba…

### `NAO-VERIFICAVEL` · tamanho medio

Integracoes n8n (item w4-43): rotacao da service_role usada pelos fluxos, Error Workflow global com alerta, credencial dos 2 fluxos de ingestao de imagem (SPOT / So Marcas), Header Auth nos webhooks, retencao de execucoes >= 7 dias e agendador unico de kits - continua sem como conferir.

- **Risco se ficar como está:** Se a service_role usada pelo n8n nunca foi rotacionada, uma chave com poder total sobre o banco de producao segue valida em um sistema externo - risco de vazamento de dados de clientes e de escrita indevida. Se nao existe Error Workflow global, falha de fluxo acontece em silencio e ninguem fica sabendo. Para o usuario final, o sintoma visivel seria catalogo com imagem velha ou produto sem foto (hoje 788 ativos sem imagem, ~10%), e nenhuma imagem nova entrou em quase 5 meses.

- **Evidência:** Tudo isso mora no painel/API do n8n, fora do repo e fora do banco. O que consegui conferir e nao prova nem desmente: no repo, n8n so aparece como tela de configuracao (src/components/admin/connections/N8nTab.tsx:33-121 e KeysValidationTab.tsx:128-142 declaram N8N_BASE_URL e N8N_API_KEY), nenhum fluxo versionado. No banco de producao: public.inbound_webhook_endpoints tem secret_key, hmac_secret_ref e allowed_ips (o lado Supabase do webhook tem autenticacao); public.image_backfill_queue = 116.383 linhas, 100% com status 'done', ultima de 2026-10-13; public.vw_spot_image_coverage mostra full_color_coverage=true nos SKUs SPOT amostrados; 788 de 7.990 produtos ativos sem imagem. Porem public.product_images nao recebe linha nova desde 2026-07-10 (max(created_at)), e public.ingestion_run_log so tem STRICKER (ultima 2026-12-01, feed customization_options) - nenhum registro de feed de imagem SPOT/So Marcas, o que e indicio, nao prova, de que os 2 fluxos de imagem estao parados.
- **Correção proposta:** Faltou acesso de leitura ao n8n: preciso de N8N_BASE_URL + uma N8N_API_KEY de leitura (ou um print do painel) para listar workflows, ver se existe Error Workflow global, ver as credenciais dos 2 fluxos de imagem, a config de Header Auth nos webhooks e a retencao de execucoes. Da rotacao da service_role tambem nao da para saber pelo banco: so o dono (ou o painel Supabase > API Keys, aba de historico) diz se a chave foi trocada depois de 2026-11-20. Com esses dois acessos, a varredura se repete em uma sessao.

