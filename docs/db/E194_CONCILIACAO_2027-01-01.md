# E194 ? concilia??o registro ? arquivos ? objetos (corte `d524a72d30`, 2027-01-01)

Ordem: `~/projetos/_docs/ECOSSISTEMA-COORDENACAO/PLANO-MESTRE/ORDENS/Promo_Gifts_V4/E194.md`.
Corte: `origin/main` = `d524a72d30246dd7c7fb29c3b05b450ee9dafebf` (2027-01-01 14:25:27 -0300).
Medi??o feita em 2027-01-01/02 por **leitura** (git + `gh` + `SELECT` somente leitura no projeto `doufsxqlfjyuvxuezpln`). Nenhum DDL, DML ou mudan?a de dado foi executado em produ??o.

## N?meros do corte

| Medida | Valor |
|---|---|
| Linhas em `supabase_migrations.schema_migrations` (registro) | 3.485 |
| Vers?o m?xima no registro | `20270104152000` |
| Arquivos `.sql` em `supabase/migrations` | 3.495 (3.490 vers?es) |
| Vers?es duplicadas (original + `_repair_only_marker.sql`) | 5 |
| Registro com arquivo local | 3.474 |
| **Vers?es sem registro** (arquivo sem linha no registro) | **16** (6 j? em produ??o, 10 pendentes) |
| **Registro sem arquivo local** | **11** (11/11 na allowlist `scripts/migration-ledger-remote-only-allowlist.json`, 724 vers?es) |
| Objetos conferidos no banco para as 16 | 16/16 classificados com evid?ncia de leitura (?3) |

Conta: 3.495 arquivos ? 5 markers = 3.490 vers?es; 3.490 ? 16 sem registro = 3.474 com registro; 3.485 ? 3.474 = 11 s? no registro.

## 1. Registro sem arquivo local ? 11 (11/11 explicados)

`001`, `002`, `003`, `004`, `005`, `2026062311292414001`, `20260623_bugalert1`, `20260623_create_process_notifications_queue_rpcs`, `20260623_fix_google_provider_secret_name`, `20260712`, `20261223150000`.

Todos est?o na allowlist `scripts/migration-ledger-remote-only-allowlist.json` (lacrada por sha256, `project_ref` = `doufsxqlfjyuvxuezpln`), que registra vers?es aplicadas fora do CLI (Lovable/dashboard) cujo arquivo nunca existiu no reposit?rio. Nada pendente.

## 2. Vers?es duplicadas ? 5 (5/5 explicadas)

Pares "original + `_repair_only_marker.sql`": `20260525232003`, `20260622111500`, `20260622130000`, `20260623000008`, `20260902220800`. Cada vers?o tem 1 ?nica linha no registro; o marker ? o arquivo de apoio da aplica??o out-of-band (repair-only), n?o ? uma vers?o nova. Nada pendente.

## 3. Vers?es sem registro ? 16 (todas classificadas por SELECT no banco)

### 3.1 Classifica??o final das 16

Leitura de objetos em produ??o (2027-01-01/02) e cruzamento com o efeito que cada migration produz:

- **S? registro (6)** ? efeito **j? em produ??o**, falta apenas a linha no ledger: `20261227151000` (16/16 policies com `(SELECT auth.uid())`, 0 cruas), `20261227180000` (`fn_check_dead_letters` usa `received_at`; `get_edge_function_secret` j? cont?m `CI_VITALITY_SECRET`), `20261229120000` (12 colunas `next_1..3` em `product_variants` existem), `20270103120000` (`v_mfa_pendencias` j? tem `authenticated=rm`), `20270104090000` (views/fun??o `evento_fila_saude`/`evento_fila_motivos`/`registrar_envio_orcamento` j? definidas ? ledger ausente), `20261227100000` (arquivo vazio intencional desde `96b0309ce`; nada a aplicar).
- **Pendentes de aplica??o (10)** ? efeito **ausente** em produ??o: `20261226110000`, `20270102130000`, `20270102160000`, `20270103100000`, `20270103110000`, `20270103121000`, `20270103130000`, `20270103202000`, `20270103204000`, `20270103205800`.

### 3.2 Pendentes de aplica??o (10) ? evid?ncia no banco (leitura)

| Vers?o | O que muda (1 linha) | Evid?ncia no banco (leitura) | Rollback no repo |
|---|---|---|---|
| `20261226110000` | 36 fotos SPOT `spot-area-*` passam `width_px/height_px` de 190 para 500 e guardam os valores antigos em `archive.foto_area_nome_antigo_20261221` | 36 linhas `spot-area-%` com 190 px (0 com 500); `archive.foto_area_nome_antigo_20261221` inexistente. **Contradi??o registrada:** o recibo MCP no sync log tem hash LF `3d024746?` igual ao arquivo, mas o efeito n?o est? no banco | sim |
| `20270102130000` | `fn_asia_stock_fast_sync(jsonb)` liga a linha Prata ? variante (`ppv_id`) | `md5(prosrc)` = `e71c743953b6852db899d6111508d2ad` (o esperado pela migration); ?ncora `WHERE x.sku = f.sku;` aparece 1?; bloco "Prata ligada a outra linha do Bronze" **ausente** | sim |
| `20270102160000` | `record_platform_failure` deixa de usar `INSERT ? RETURNING` e passa a `gen_random_uuid()` | corpo (977 chars) tem `RETURNING`, sem `gen_random_uuid`, `SET search_path TO 'public'` | sim |
| `20270103100000` | 4 regras comerciais do or?amento (validade 7 dias, pedido m?nimo, desconto padr?o, aviso de margem): 7 fun??es + triggers + `quote_commercial_rules` + `quote_margin_alert` | `quote_commercial_rules` e `quote_margin_alert` inexistentes; `fn_quote_commercial_rules_stamp`, `fn_seller_discount_limit_default`, `fn_propagate_default_discount`, `fn_quotes_max_validity`, `fn_quotes_min_order` ausentes; s? a `fn_ensure_seller_discount_limit` (20260513000000) existe; triggers ausentes | sim |
| `20270103110000` | `enviar_orcamento_ao_cliente` + colunas `cadencia_id/nome` em `quote_client_sends` | fun??o ausente; colunas `cadencia_id`/`cadencia_nome` ausentes | sim |
| `20270103121000` | `category_external_aliases` (tabela, 4 policies, ?ndice, trigger `updated_at`) | tabela, fun??o e trigger ausentes | sim |
| `20270103130000` | `quotes.line_discount_amount` + `fn_quote_somar_itens` + 7 rotinas/triggers de rec?lculo | coluna e `fn_quote_somar_itens` ausentes; `fn_quotes_calc_real_values`/`fn_quotes_recalc_subtotal_from_items` s? na vers?o antiga | sim |
| `20270103202000` | `acesso_meu_time_id()` + policy `acesso_usuario_ler_time` reescrita | fun??o ausente; policy existe com o `qual` antigo (subconsulta) | sim |
| `20270103204000` | 6 policies de `admin_audit_log` avaliam `auth.uid()` uma vez por consulta (`(select ?)`) | 6 policies ainda com `auth.uid()` cru (ex.: `admin_audit_log_read_admin_v5`, `admin_audit_log_read_v3`, `admin_audit_log_select_self`, `Admins can view audit logs`, `Devs can read audit logs`) | sim |
| `20270103205800` | `pode_ler_arquivo_de_personalizacao` + policies de `storage.objects` (derruba 4 legadas, cria 2) | fun??o ausente; `personalization_images_owner_select`/`insert` existem (da `20261221140000`); as 4 policies legadas que a migration derruba **ainda existem** em `pg_policies` | sim |

Todas as 16 responderam `static-pass` ao `node scripts/preflight-migration-apply.mjs --version=<v>` (sem token: `reason=missing-config`, a checagem ao vivo do ledger n?o roda).

## 4. Ordem de aplica??o sugerida (quando o dono mandar aplicar)

Pelo workflow `db-apply-migration.yml` (`workflow_dispatch` com `version`), uma por vez (filho serializado em `db-ddl-serial`). Primeiro as que s? precisam de registro (sem risco de dado), depois as pendentes em ordem de vers?o:

1. `20261227100000` (corpo vazio; s? grava registro)
2. `20261227151000` (j? em produ??o; idempotente)
3. `20261227180000` (j? em produ??o; idempotente)
4. `20261229120000` (no-op; idempotente)
5. `20270103120000` (j? em produ??o; idempotente)
6. `20270104090000` (j? em produ??o; falta resolver ?5 antes)
7. `20261226110000` ? **a mover para frente**: ? a ?nica pendente que altera dados de tabela (36 fotos) e grava em `archive`.
8. `20270102130000`
9. `20270102160000` ? resolver ?5.2 antes
10. `20270103100000` ? resolver ?5.1 e ?5.2 antes
11. `20270103110000` ? resolver ?5.1 antes
12. `20270103121000` ? resolver ?5.1 antes
13. `20270103130000` ? resolver ?5.2 antes
14. `20270103202000` ? resolver ?5.2 antes
15. `20270103204000` ? resolver ?5.2 antes
16. `20270103205800` ? resolver ?5.2 antes

## 5. Risco t?cnico que o preflight do reposit?rio aponta nessas 16

O comportamento real do workflow n?o p?de ser executado aqui (WSL indispon?vel, sem token de Management API no ambiente); o que segue ? a sa?da do pr?prio script do reposit?rio, rodado localmente em modo est?tico.

**5.1 `pg_temp` em `SET search_path` de fun??es SECURITY DEFINER** (mesma classe que a ordem `ORCAMENTO-CHECAGEM-PREVIA.md` recusou nas 8 do or?amento ? a checagem pr?via do reposit?rio recusou antes de aplicar; os arquivos da main ainda n?o t?m a corre??o):

| Vers?o | Declara??es sem `pg_temp` |
|---|---|
| `20270103100000` | 7 (6 SECURITY DEFINER; `''` e `'public'`) |
| `20270103110000` | 1 (SECURITY DEFINER, `''`) |
| `20270103121000` | 1 (trigger, `pg_catalog, public`) |
| `20270102160000` | 1 (`record_platform_failure`, `'public'`) |
| `20270104090000` | 1 (SECURITY DEFINER, `''`) |

J? corretos: `20270103130000` (8 com `pg_temp`), `20270103202000` e `20270103205800` (1 cada, com `pg_temp`). As demais n?o criam fun??o.

**5.2 `detectOldReapply` (trava `9f5e29f164`) barra 7 das 16 vers?es** quando rodado com as vers?es do ledger (`newerApplied`). Sa?da reproduzida localmente:

- `20270102160000` regrava fun??o `public.record_platform_failure`, j? definida pela vers?o mais nova aplicada `20260425104801`.
- `20270103100000` regrava `public.fn_ensure_seller_discount_limit` (mais nova `20260513000000`).
- `20270103130000` regrava `fn_qip_propagate_to_quote_items`, `fn_quotes_calc_real_values`, `fn_quotes_recalc_subtotal_from_items`, trigger `trg_quotes_calc_real_values` (vers?es `20260513000000`, `20260515000000`, `20260515030000`, `20260515040000`, `20260519225000`, `20260617215943`, `20260618000747`, `20260618114413`, `20260618140100`).
- `20270103202000` regrava policy `acesso_usuario_ler_time` (mais nova `20261231100000`).
- `20270103204000` regrava as 6 policies de `admin_audit_log` (vers?es `20260425210505`, `20260526134911`, `20260526135538`, `20260526140224`, `20260526140856`, `20260527193640`).
- `20270103205800` regrava policy `personalization_images_owner_select` (mais nova `20261221140000`).
- `20270104090000` regrava views `evento_fila_saude`/`evento_fila_motivos` e fun??o `registrar_envio_orcamento` (mais novas `20270101000000`, `20270101000400`).

A trava isenta vers?es que declarem `-- reaplica-sobre: <vers?o>` no cabe?alho (? 40 linhas) ou que estejam em `scripts/migrations-superadas.json`. Nenhuma das 7 declara isso hoje (0 arquivos da ?rvore usam `-- reaplica-sobre:`). A penalidade ? bloqueio do workflow (n?o aplica), n?o corrup??o de dado ? mas **impede a aplica??o** dessas 7 at? o autor reescrever o corpo para a vers?o atual (ou renumerar). N?o cabe ? E194 mexer nas migrations existentes (?6 da ordem).

Os outros 9 casos (as 9 vers?es que o `detectOldReapply` liberou) rodaram sem conflito. Os demais casos de teste da ordem (Superada, Repetido, Normal, Erro, Vazio, Limite, Sem permiss?o, Dois ao mesmo tempo) foram exercitados s? na fun??o pura, localmente, sem banco:

- Superada: `20261225163000` ? "vers?o 20261225163000 est? superada por 20261227145000: a tabela notification_templates j? voltou de archive?".
- Repetido: `20270104090000` com as vers?es mais novas aplicadas ? 2 problemas (views e fun??o j? definidas).
- Sem conflito: `20270103120000` com as mesmas vers?es ? 0 problemas.
- Erro, Vazio, Limite, Sem permiss?o, Dois ao mesmo tempo, Normal: **N?O VERIFICADOS** ao vivo (WSL fora, sem token; a parte viva depende do workflow/CI).

O `pode_publicar.py` (WSL) tamb?m n?o p?de rodar.

## 6. Sa?das dos scripts

`node scripts/preflight-migration-apply.mjs --version=<v>` para as 16: todas `status=static-pass`, `reason=missing-config` ("sem SUPABASE_ACCESS_TOKEN/SUPABASE_PROJECT_REF; checagem do ledger n?o p?de rodar ao vivo").

`detectOldReapply` (importado de `scripts/preflight-migration-apply.mjs` com `loadMigrationsByVersion` em `supabase/migrations`): 7 vers?es barradas (?5.2), 9 liberadas (`20261226110000`, `20261227100000`, `20261227151000`, `20261227180000`, `20261229120000`, `20270102130000`, `20270103110000`, `20270103120000`, `20270103121000`).

## 7. O que N?O foi verificado nesta entrega

1. Compara??o objeto a objeto num banco descart?vel via `pg-descartavel` (WSL indispon?vel: `Wsl/Service/E_UNEXPECTED`).
2. Casos vivos da trava (Normal, Erro, Vazio, Limite, Sem permiss?o, Dois ao mesmo tempo) ? s? a fun??o pura `detectOldReapply` foi exercitada localmente (Superada, Repetido e Sem conflito).
3. `python3 -I ?/pode_publicar.py E194 <commit>` ? WSL indispon?vel.
4. Registro das 6 vers?es j? em produ??o (`20261227100000`, `20261227151000`, `20261227180000`, `20261229120000`, `20270103120000`, `20270104090000`): n?o feito (exige escrita em `schema_migrations`; fora desta entrega).

**Conclus?o:** com 10 vers?es efetivamente pendentes de aplica??o em produ??o, o crit?rio 1 da E194 ("0 pendentes ap?s aplica??o") **n?o est? cumprido**. Entrego a an?lise completa, a classifica??o e a lista de pend?ncias ao dono; a aplica??o ? pelo workflow, uma por vez, depois de resolver ?5.1 e ?5.2.

## 8. Comandos de reprodu??o

- Contagem/cruzar: `git -C <worktree> ls-tree -r --name-only HEAD supabase/migrations/` (3.495 arquivos) + consulta `SELECT version FROM supabase_migrations.schema_migrations` (3.485 linhas) ? datasets em `%TEMP%\pgv4_e194_*.json` (descart?veis).
- Banco: `SELECT` somente leitura pelo helper `pgv4_ro.py` (Management API read-only), projeto `doufsxqlfjyuvxuezpln`.
- Trava: `node scripts/preflight-migration-apply.mjs --version=<v>`; `detectOldReapply` / `loadMigrationsByVersion` importados de `scripts/preflight-migration-apply.mjs`.
- Trava de reaplica??o (commit da trava): `9f5e29f164` (#6019) ? `scripts/preflight-migration-apply.mjs` + `scripts/migrations-superadas.json` + `.github/workflows/db-apply-migration.yml`.
