# Dossiê de itens — o que falta implementar

> Anexo de `README.md`. Um item por bloco, com a evidência lida no commit `4d1c7c6` e a nota do verificador adversarial.
> Planilha equivalente: `itens.csv`. Itens marcados **duplicata** repetem um item canônico por terem sido achados por duas frentes diferentes — ficam registrados para rastreabilidade e não entram nas contagens.

**Legenda de situação:** `Implementado com falha` · `Parado ou bloqueado` · `Existe, mas falta ligar de ponta a ponta` · `Iniciado e abandonado` · `Regra de negócio indefinida (decisão sua)` · `Planejado e nunca iniciado` · `Não verificável daqui`

**Veredito:** `CONFIRMADO` = o verificador abriu os arquivos e não conseguiu refutar. `DUVIDOSO` = não deu para fechar daqui (falta acesso ao banco, ao ambiente ou à decisão).

---

## Segurança, LGPD e acesso

11 itens (+1 entre duplicata e refutado).

### B-01 — O registro de aceite dos Termos (LGPD) no login nunca é gravado: a função do banco não existe em produção

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | medio |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Front chama backend que não existe |

**O que falta**

A função `record_consent` do Postgres não existe no banco de produção, mas o app a chama em todo login. Resultado: o aceite dos Termos/Privacidade exigido pela LGPD não é salvo em lugar nenhum — não há trilha de auditoria de quem aceitou o quê. O erro é engolido de propósito (`.then(undefined, () => undefined)`), então ninguém percebe a falha. Falta aplicar a migration que cria a função (e corrigi-la antes — ver achado seguinte).

**Evidência**

src/services/consentService.ts:47 `const { data, error } = await supabase.rpc('record_consent', {` — chamada disparada no pós-login em src/pages/auth/postLoginGuards.ts:55 `void recordTermsConsent().then(undefined, () => undefined);`. A função NÃO existe no schema de produção: src/integrations/supabase/types.ts (gerado do banco) vai de `record_auth_attempt` (linha 65014) direto para `record_dev_route_telemetry` (linha 65024), sem `record_consent`; e inventario/estado/banco.json (medido_em 2026-12-07, 606 funções SECURITY DEFINER) também não a lista, embora a migration a defina como SECURITY DEFINER (supabase/migrations/20261214120000_create_consent_logs.sql:82).

**Verificação**

supabase/MIGRATIONS_SYNC_LOG.md:3329 declara a migration como "pendente — aplicar via db-apply-migration.yml (version=20261214120000), aguardando aval do dono (DDL)" e diz que é ela que cria a RPC record_consent SECURITY DEFINER; a função é definida só em supabase/migrations/20261214120000_create_consent_logs.sql:82-141 e não aparece em src/integrations/supabase/types.ts (entre record_auth_attempt, linha 65014, e record_dev_route_telemetry, linha 65024). A chamada existe (src/services/consentService.ts:47) e é disparada em todo login com erro engolido (src/pages/auth/postLoginGuards.ts:55 `void recordTermsConsent().then(undefined, () => undefined);`, chamada em ensureIPAllowed linha 61).

**Correção do verificador**

Achado certo, mas a prova citada está errada em parte: inventario/estado/banco.json (medido_em 2026-12-07) não serve como prova — ele não lista nem a tabela consent_logs, porque é anterior às duas migrations. A prova boa é o MIGRATIONS_SYNC_LOG.md:3329 ("pendente"). Também vale registrar que o único aceite que hoje chega ao banco é o do ConsentGate (src/lib/legal/consent.ts:51-60, INSERT direto na tabela), não o do login.

---

### B-02 — A migration que criaria essa função já nasce quebrada: ela grava em colunas que a tabela real não tem

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | DUVIDOSO |
| **Frente que achou** | Front chama backend que não existe |

**O que falta**

Aplicar a migration pendente não resolve o achado anterior. Ela faz `CREATE TABLE IF NOT EXISTS consent_logs` (vira no-op, porque a tabela já existe em produção com outro formato) e depois cria a função gravando nas colunas `granted`, `source` e `ip` — que não existem na tabela de produção. A função seria criada e falharia em toda chamada. Falta reescrever a migration para o formato real da tabela (`accepted_at`, `ip_address`, `metadata`).

**Evidência**

supabase/migrations/20261214120000_create_consent_logs.sql:128 `INSERT INTO public.consent_logs (user_id, kind, version, granted, source, ip, user_agent)`. O formato real em produção, conforme src/integrations/supabase/types.ts:6105-6116 (bloco `consent_logs` Row), é: accepted_at, created_at, id, ip_address, kind, metadata, user_agent, user_id, version — sem `granted`, sem `source`, sem `ip`. Esse formato corresponde à migration mais nova supabase/migrations/20261223160000_consent_logs_lgpd.sql:37-49, não à 20261214120000.

**Verificação**

A premissa "formato real em produção = accepted_at/ip_address/metadata" não se sustenta: o bloco consent_logs de src/integrations/supabase/types.ts:6105-6147 NÃO foi gerado do banco — foi adicionado à mão na mesma PR da migration 20261223160000 (`git show 29597b3 --stat` e o diff do types.ts nesse commit, PR #5311, 2026-12-13), antes de qualquer aplicação. E a 20261223160000 não consta em supabase/MIGRATIONS_SYNC_LOG.md (nenhuma ocorrência de "20261223160000"), enquanto inventario/estado/banco.json (2026-12-07) não tem consent_logs em nenhuma das 408 tabelas. Ou seja: não há evidência no repo de que a tabela exista em produção, nem em qual formato.

**Correção do verificador**

O defeito real e comprovável é outro: as DUAS migrations criam public.consent_logs com formatos incompatíveis e ambas usam CREATE TABLE IF NOT EXISTS, então a segunda a rodar vira no-op e um dos dois caminhos de escrita quebra. 20261214120000:16-26 define `granted boolean NOT NULL` (sem default) e `source`/`ip`; 20261223160000:37-49 define accepted_at/metadata/ip_address, sem granted nem source. Em banco limpo a 20261214120000 roda primeiro (versão menor): aí quem quebra é o ConsentGate, cujo INSERT manda só (user_id, kind, version, user_agent) e viola `granted NOT NULL` (src/lib/legal/consent.ts:51-60). Se a 20261223160000 rodar primeiro, quem quebra é record_consent (INSERT em granted/source/ip, 20261214120000:128). Em qualquer ordem um caminho fica quebrado — mas não se pode afirmar hoje qual, porque o estado de produção não é verificável pelo repo.

---

### D-03 — LGPD: o aceite dos termos e da privacidade é coletado na tela mas não é gravado em lugar nenhum

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |
| **Obs.** | **duplicata de B-01** |

**O que falta**

Aplicar 20261223160000_consent_logs_lgpd.sql (cria a tabela consent_logs). O código foi escrito de propósito em 'fail-open': se a tabela não existir ele não dá erro, apenas não registra nada — ou seja, hoje não há prova de quem aceitou, quando e qual versão.

**Evidência**

src/services/consentService.ts:75 consulta .from('consent_logs'); src/hooks/legal/useConsentGate.ts:16 documenta o fail-open 'se a tabela consent_logs ainda nao existir no banco'. No dump de produção supabase/baseline/20261224200000_baseline_schema.sql: 0 ocorrências de consent_logs. Migration 20261223160000_consent_logs_lgpd.sql sem recibo em supabase/MIGRATIONS_SYNC_LOG.md.

**Verificação**

src/services/consentService.ts:75 .from('consent_logs'); src/lib/legal/consent.ts:55 faz o insert; src/hooks/legal/useConsentGate.ts:16-17 documenta o fail-open. O gate É alcançável pela UI: src/components/legal/ConsentGate.tsx:31 usa o hook e src/components/layout/MainLayout.tsx:120 renderiza <ConsentGate/>; src/pages/auth/postLoginGuards.ts:55 chama recordTermsConsent. consent_logs = 0 ocorrências no dump de produção.

---

### D-05 — Regra de isolamento por empresa está escrita errada em 8 permissões de atributos de produto: ela sempre passa

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar 20261224160000_corrige_tautologia_rls_atributos.sql. Duas tentativas anteriores de corrigir (20261130011644, 20261206111500) constam como aplicadas mas o texto das policies voltou ao formato errado. Hoje só existe 1 organização, então nada vaza na prática; no dia em que entrar a segunda, qualquer usuário logado lê, insere e apaga atributos da outra empresa.

**Evidência**

supabase/baseline/20261224200000_baseline_schema.sql:121077 — CREATE POLICY attribute_definitions_select_policy ... USING (organization_id IN (SELECT attribute_definitions.organization_id FROM profiles WHERE profiles.id = auth.uid())): a subconsulta lê a coluna da própria tabela, logo o predicado é X IN (X). Correção escrita em supabase/migrations/20261224160000_corrige_tautologia_rls_atributos.sql:1-18 (4 policies por tabela, attribute_definitions e attribute_groups), sem recibo em supabase/MIGRATIONS_SYNC_LOG.md.

**Verificação**

supabase/baseline/20261224200000_baseline_schema.sql:121077 é exatamente attribute_definitions_select_policy com USING (organization_id IN (SELECT attribute_definitions.organization_id FROM profiles WHERE profiles.id = auth.uid())). As 8 policies estão nas linhas 121065, 121071, 121077, 121083 (attribute_definitions) e 121092, 121098, 121104, 121110 (attribute_groups), todas com a mesma subquery correlacionada. A correção está em supabase/migrations/20261224160000_corrige_tautologia_rls_atributos.sql:1-18, sem recibo. As duas tentativas anteriores (20261130011644, 20261206111500) constam de fato no ledger.

**Correção do verificador**

O predicado é X IN (X) para quem TEM linha em profiles — não é verdadeiro para qualquer sessão (sem perfil o subselect é vazio e a policy nega). E no attribute_*_update_policy só o USING é tautológico; o WITH CHECK ainda é is_org_owner_or_admin(organization_id). Logo o aberto é SELECT/INSERT/DELETE, como o próprio texto do achado diz.

---

### D-07 — Os PDFs de proposta no balde art-files podem ser baixados por qualquer vendedor logado (preço, desconto e margem de outro vendedor)

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar 20261223110000_art_files_leitura_por_dono.sql, que restringe a leitura ao dono do orçamento. A policy atual libera o balde inteiro para qualquer usuário autenticado.

**Evidência**

supabase/migrations/20261223110000_art_files_leitura_por_dono.sql:1-18 descreve a policy art_files_auth_read (criada por 20261108235500, mantida por 20261201050002) como FOR SELECT TO authenticated só com bucket_id='art-files', e registra a medição em produção de 2026-12-23 (3 objetos em quotes/<quote_id>/proposta-*.pdf). A migration não tem recibo em supabase/MIGRATIONS_SYNC_LOG.md nem entrada em supabase/baseline/20261224200000_ledger_versions.json. Ressalva: o schema storage não entra no dump (supabase/baseline/schemas.txt), então a policy em si não pôde ser reconferida por mim — o que confirmei é que o conserto não foi aplicado.

**Verificação**

supabase/migrations/20261223110000_art_files_leitura_por_dono.sql:1-19 descreve a policy art_files_auth_read e a medição de 23/12 (3 objetos em quotes/<quote_id>/proposta-*.pdf). A migration não tem recibo nem entrada no ledger. Tentei refutar procurando um conserto anterior já aplicado: 20261101150002_st001_art_files_owner_isolation.sql está aplicado (MIGRATIONS_SYNC_LOG.md:1282) mas cobre apenas DELETE/UPDATE/INSERT por owner — não toca o SELECT; e 20261201050002 só removeu a leitura anônima.

**Correção do verificador**

A ressalva do achado é correta e importante: o schema storage não entra no dump (supabase/baseline/schemas.txt lista public, analytics, api, cf_recon, classification_audit, internal, prod_audit, supplier_stricker, ops — e o dump tem 0 ocorrências de "storage"). Portanto o que está provado por fonte independente é só que o conserto não foi aplicado; a abertura do SELECT vem da medição declarada pelo autor da migration, não reconferida.

---

### B-03 — A tela de histórico de consentimento do titular (LGPD) devolve sempre lista vazia e não está ligada em nenhuma tela

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Front chama backend que não existe |

**O que falta**

`listMyConsents` pede duas colunas que não existem na tabela de produção, então a consulta sempre falha (o erro é só logado) e a função devolve `[]`. Além disso nenhum componente da interface chama essa função — o histórico de consentimento que a LGPD exige expor ao titular não existe como tela. Falta corrigir as colunas e construir a tela.

**Evidência**

src/services/consentService.ts:76 `.select('id, kind, version, granted, source, created_at')` — `granted` e `source` não constam do Row de `consent_logs` em src/integrations/supabase/types.ts:6105-6116. Em erro a função retorna lista vazia (src/services/consentService.ts:82-86). Busca por `listMyConsents` em todos os `.tsx` de src/ não retorna nenhum consumidor (só o próprio serviço e seu teste em src/services/__tests__/consentService.test.ts:23).

**Verificação**

A parte "não está ligada" se confirma: grep por listMyConsents em todo src/ retorna apenas a própria definição (src/services/consentService.ts:73) e o teste (src/services/__tests__/consentService.test.ts) — nenhum .tsx consome. Em erro a função engole e devolve [] (src/services/consentService.ts:79-83). Não existe rota nem componente de histórico de consentimento.

**Correção do verificador**

A parte "devolve sempre lista vazia" não está provada e provavelmente está errada: o select pede `granted, source, created_at` (src/services/consentService.ts:76), que são exatamente as colunas da migration 20261214120000:16-26 — a mesma que cria a RPC. Se essa migration for aplicada, as colunas existem e a consulta funciona. O formato "de produção" citado (types.ts:6105-6116) foi escrito à mão na PR #5311, não gerado do banco. Descrição correta: o histórico de consentimento exigido pela LGPD não existe como tela (serviço sem nenhum consumidor), e o serviço só funcionará se a migration aplicada for a 20261214120000; com a 20261223160000 (accepted_at/metadata) ele falha e devolve lista vazia em silêncio.

---

### B-04 — Existem dois sistemas de consentimento paralelos, com versões diferentes: aceitar no login não satisfaz o aviso que bloqueia a tela

| | |
|---|---|
| **Situação** | Regra de negócio indefinida (decisão sua) |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Front chama backend que não existe |

**O que falta**

O app tem dois caminhos independentes para o mesmo aceite. O bloqueio de tela (`ConsentGate`, montado em todas as páginas logadas) exige a versão '2026-05-16' dos Termos e Privacidade; o registro do login grava a versão '2026-12-14'. Como o gate compara versão por versão, o aceite feito no login nunca conta, e o usuário continua vendo o aviso bloqueante. Falta unificar os dois caminhos numa fonte única de versão.

**Evidência**

src/lib/legal/consent.ts:11-13 `export const CONSENT_VERSIONS = { terms: '2026-05-16', privacy: '2026-05-16' }` usado por `missingConsents` (src/lib/legal/consent.ts:30-34) e pelo gate em src/hooks/legal/useConsentGate.ts:34; contra src/services/consentService.ts:11 `export const TERMS_VERSION = '2026-12-14';`. O gate é um diálogo não fechável montado em src/components/layout/MainLayout.tsx:120 (`<ConsentGate />`), com `onEscapeKeyDown`/`onInteractOutside` bloqueados (src/components/legal/ConsentGate.tsx:53-55).

**Verificação**

src/lib/legal/consent.ts:11-13 fixa `CONSENT_VERSIONS = { terms: '2026-05-16', privacy: '2026-05-16' }`, comparado versão a versão em missingConsents (src/lib/legal/consent.ts:30-33) e consumido pelo gate (src/hooks/legal/useConsentGate.ts:33-35); src/services/consentService.ts:11 fixa `TERMS_VERSION = '2026-12-14'`, usado no aceite do login (linha 46-51). São dois caminhos independentes: o gate faz INSERT direto na tabela (src/lib/legal/consent.ts:51-60), o login chama a RPC. O gate é diálogo não fechável montado no layout autenticado (src/components/layout/MainLayout.tsx:120; ConsentGate.tsx:48-55 com onEscapeKeyDown/onPointerDownOutside/onInteractOutside bloqueados, e `if (!mustAccept) return null` na linha 34).

**Correção do verificador**

Hoje o usuário NÃO vê o aviso bloqueante por causa disso: o gate é fail-open (src/hooks/legal/useConsentGate.ts:17-19 e 51, `unavailable: query.isError` e missing=[] enquanto a leitura não tiver sucesso), então sem a tabela/RPC ninguém é bloqueado e o login não grava nada. A divergência de versão só vira problema visível para o usuário depois que os dois caminhos funcionarem. Bônus não citado, no mesmo arquivo: missingConsents (src/lib/legal/consent.ts:31-33) percorre a lista ordenada por accepted_at DESC sobrescrevendo o mapa, então vence a versão MAIS ANTIGA do usuário — mesmo com versões unificadas o gate pediria aceite de novo.

---

### D-10 — Falha de segurança SB0003 aberta desde novembro: função de alerta de ruptura de estoque sem a proteção de search_path

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar 20261101150000_fix_sb0003_fn_get_rupture_alerts.sql. O arquivo de rollback exigido pelo preflight já foi criado (supabase/rollbacks/20261101150000_rollback.sql), ou seja, o motivo original do bloqueio não existe mais — falta só disparar o workflow.

**Evidência**

supabase/baseline/20261224200000_baseline_schema.sql:32562-32564 — fn_get_rupture_alerts é SECURITY DEFINER com SET search_path TO 'public', 'pg_catalog', sem pg_temp (exatamente a vulnerabilidade descrita). A migration não tem recibo (0 ocorrências de 20261101150000 em supabase/MIGRATIONS_SYNC_LOG.md) nem entrada em supabase/baseline/20261224200000_ledger_versions.json. Pendência declarada em PENDENCIAS.md (raiz) itens P-07 e §22, documento de 2026-11-08/09, commit 0a14793 — continua valendo 5 semanas depois.

**Verificação**

O problema é real: supabase/baseline/20261224200000_baseline_schema.sql:32561-32563 traz fn_get_rupture_alerts como SECURITY DEFINER com SET search_path TO 'public','pg_catalog', sem pg_temp. 0 ocorrências de 20261101150000 no MIGRATIONS_SYNC_LOG.md e fora do ledger. PENDENCIAS.md:379 (§22) e :386 confirmam a pendência.

**Correção do verificador**

A parte 'falta só disparar o workflow' está ERRADA. O preflight (PENDENCIAS.md:386) apontou DOIS problemas, e o título do §22 é literalmente 'rollback ausente + SECURITY DEFINER'. O rollback foi criado (supabase/rollbacks/20261101150000_rollback.sql), mas a migration continua com `SET search_path = public` (supabase/migrations/20261101150000_fix_sb0003_fn_get_rupture_alerts.sql:11) — sem pg_temp e até sem pg_catalog. Ou seja: o preflight bloqueia de novo, e aplicar essa migration como está não fecharia o SB0003 — pioraria o search_path atual. Falta corrigir o SQL da migration antes de qualquer disparo.

---

### D-12 — A segunda senha (MFA) não é exigida pelo servidor: só 3 das 120 funções de borda a pedem

| | |
|---|---|
| **Situação** | Regra de negócio indefinida (decisão sua) |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Exigir aal2 nas policies de escrita de user_roles/admin_audit_log e nas edges de supervisor para cima. O mecanismo já existe (requireAal2 em supabase/functions/_shared/authorize.ts) e quase ninguém usa. Antes é preciso a decisão do dono sobre período de carência: ligar sem carência tranca quem ainda não cadastrou MFA.

**Evidência**

grep requireAal2 em supabase/functions/: só supabase/functions/block-ip-temporarily/index.ts:31, supabase/functions/simulation-orchestrator/index.ts:116 e supabase/functions/bulk-random-passwords/index.ts:131, de 120 pastas em supabase/functions/. Pendência declarada em docs/pendencias/_ordem.md item 2 da 'Fila do que falta' (2026-12-02, commit 0a14793), onde constava 2 de 114 — hoje 3 de 120.

**Verificação**

requireAal2 fora do _shared aparece só em supabase/functions/block-ip-temporarily/index.ts:31, simulation-orchestrator/index.ts:116 e bulk-random-passwords/index.ts:131. O mecanismo existe em supabase/functions/_shared/authorize.ts. docs/pendencias/_ordem.md existe e registra a pendência.

**Correção do verificador**

O grep por requireAal2 é literalmente correto, mas a conclusão 'só 3 pedem MFA' não: duas edges exigem aal2 com checagem manual — supabase/functions/crm-db-bridge/index.ts:898 e :1026 (toda operação mutante) e supabase/functions/manage-users/index.ts:349. São 5 que exigem aal2, e o denominador é 118 pastas em supabase/functions/ (incluindo _shared), não 120.

---

### E-06 — O freio de tentativas (login, aprovação de orçamento, IA) está implementado no servidor e o site nunca o aciona

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |

**O que falta**

A edge `rate-limit-check` implementa limite persistente por endpoint (`login` e `approval` com fail-closed, 5 por minuto; `api` e `ai` com fail-open), usando a RPC check_edge_rate_limit — explicitamente feita para o caller anônimo consultar antes de uma ação sensível. Nenhum arquivo de src/ a chama. Não dá para afirmar que não há limite nenhum (outras edges usam o RateLimiter internamente), mas este ponto de consulta público, feito para o front usar, está sem nenhum chamador.

**Evidência**

supabase/functions/rate-limit-check/index.ts:15-17 — `login: new RateLimiter({ maxRequests: 5, windowMs: 60_000, keyPrefix: 'rlck:login', failClosed: true }), approval: new RateLimiter({ ... failClosed: true })`. Intenção: supabase/functions/_shared/edge-authz-manifest.ts:66 — `"rate-limit-check": { category: "public", rationale: "Rate-limit consult anonymous" }`. Em src/: 0 ocorrências do nome.

**Verificação**

supabase/functions/rate-limit-check/index.ts:14-19 confirma os quatro limitadores persistentes via RPC check_edge_rate_limit (comentário E018 na linha 10-13). edge-authz-manifest.ts:66 confirma `category: "public", rationale: "Rate-limit consult anonymous"`. `grep -rn "rate-limit-check" src/` → 0 resultados.

**Correção do verificador**

Um detalhe técnico está invertido: o endpoint `ai` é fail-CLOSED, não fail-open — index.ts:17 traz `ai: new RateLimiter({ maxRequests: 20, windowMs: 60_000, keyPrefix: 'rlck:ai', failClosed: true })`. Só `api` é fail-open (:18, maxRequests 100, failClosed: false). Portanto: login e approval 5/min fail-closed, ai 20/min fail-closed, api 100/min fail-open — e nenhum deles é consultado pelo front.

---

### K-05 — Anti-bot do login (Cloudflare Turnstile) desligado por falta da chave de ambiente neste repositório

| | |
|---|---|
| **Situação** | Não verificável daqui |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | segredo |
| **Veredito** | DUVIDOSO |
| **Frente que achou** | Funcionalidade desligada por chave ou guarda |

**O que falta**

Falta a chave. O widget só aparece quando VITE_TURNSTILE_SITE_KEY existe; sem ela o componente não renderiza nada e o login não exige desafio algum ('feature totalmente desligada por omissão de env', no próprio comentário). No repositório a variável está apenas comentada no .env.example e o único .env.production versionado define somente VITE_ENABLE_NAV_METRICS. Mesma situação do espelho do CAPTCHA do Supabase Auth (VITE_GOTRUE_CAPTCHA). NÃO VERIFICADO: o valor real de produção fica no painel da Vercel, que não foi consultado — se estiver setado lá, o recurso está ligado e este achado cai.

**Evidência**

src/components/auth/TurnstileWidget.tsx:12-15 ('Sem site key o componente não renderiza nada ... feature totalmente desligada por omissão de env' / 'export const TURNSTILE_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? ""'); src/pages/auth/Auth.tsx:260-262 ('if (TURNSTILE_SITE_KEY && !turnstileTokenRef.current)' — sem a key a exigência é pulada); src/lib/auth/checkLoginGate.ts:44 (GOTRUE_CAPTCHA_ENABLED = VITE_GOTRUE_CAPTCHA === 'true'); .env.production contém só VITE_ENABLE_NAV_METRICS=true; .env.example traz '# VITE_TURNSTILE_SITE_KEY=' e '# VITE_GOTRUE_CAPTCHA=' comentados.

**Verificação**

Os fatos citados conferem: src/components/auth/TurnstileWidget.tsx:12-15 ('Sem site key o componente não renderiza nada ... feature totalmente desligada por omissão de env' e TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? ''); src/pages/auth/Auth.tsx:262 ('if (TURNSTILE_SITE_KEY && !turnstileTokenRef.current)'); src/lib/auth/checkLoginGate.ts:44 (GOTRUE_CAPTCHA_ENABLED = VITE_GOTRUE_CAPTCHA === 'true'); .env.production só define VITE_ENABLE_NAV_METRICS=true; .env.example:100,104 traz as duas variáveis comentadas. Mas a conclusão 'está desligado' não é verificável aqui.

**Correção do verificador**

Marquei DUVIDOSO por dois motivos. (1) Como o próprio achado admite, VITE_TURNSTILE_SITE_KEY pode estar setada no painel da Vercel — não consultado. (2) O enforcement real não é client-side: supabase/functions/check-login/index.ts:34-35 documenta e 119-121 implementa que a exigência de turnstile_token é controlada pela presença do secret TURNSTILE_SECRET_KEY nos secrets da edge. Ou seja, mesmo sem a site key no cliente, se o secret existir a edge recusa o login sem token (e se o secret não existir, pôr a site key não protege nada). O estado real depende de duas configurações fora do repositório (Vercel + secrets do Supabase), nenhuma delas checável nesta varredura. Além disso não falta código: as duas pontas estão implementadas — é item de configuração, não de implementação.

---

### E-07 — Duas portas de verificação de e-mail: o app usa a do Supabase e a função própria ficou sem uso

| | |
|---|---|
| **Situação** | Regra de negócio indefinida (decisão sua) |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | decisao de negocio (aposentar ou adotar) |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |

**O que falta**

A edge `verify-email` (categoria `public`, 'Verificação de email no signup público') recebe `token_hash` + `type` e chama verifyOtp no servidor. O app faz essa verificação direto pelo cliente, em src/services/authService.ts, sem passar pela edge. Resultado: um endpoint público de autenticação exposto e sem dono. Falta decidir se o fluxo de signup deve passar por ela (para centralizar log/limite) ou se ela deve ser aposentada.

**Evidência**

supabase/functions/verify-email/index.ts:8-13 — `const BodySchema = z.object({ token_hash: z.string().min(1, "token_hash não fornecido"), type: z.enum(['email','recovery','invite','magiclink']).default('email') })`. Caminho realmente usado pelo app: src/services/authService.ts:93-98 — `async verifyOtpSafe(...) { return safeAuthCall(() => supabase.auth.verifyOtp(params)...` . Manifest: supabase/functions/_shared/edge-authz-manifest.ts:64. Em src/, 0 ocorrências de `verify-email`.

**Verificação**

supabase/functions/verify-email/index.ts:8-12 confirma `BodySchema = z.object({ token_hash: z.string().min(1,"token_hash não fornecido"), type: z.enum(['email','recovery','invite','magiclink']).default('email') })`; edge-authz-manifest.ts:64 confirma `category: "public"`. `grep -rn "verify-email" src/` → 0 resultados. src/services/authService.ts:93-98 contém mesmo o `verifyOtpSafe` com `supabase.auth.verifyOtp`.

**Correção do verificador**

A evidência do 'caminho realmente usado' está errada: `authService.verifyOtpSafe` também não tem nenhum chamador (`grep -rn verifyOtpSafe src/` devolve só a própria definição em authService.ts:93 e o fuzz test src/lib/auth/__tests__/safeAuthCall.family.fuzz.test.ts:19). O caminho de verificação que roda de fato é automático: src/integrations/supabase/client.ts:147 — `detectSessionInUrl: true`, ou seja, o próprio SDK consome o link de confirmação. Então são três camadas e duas sobram: o SDK resolve sozinho, a edge `verify-email` está sem chamador E o wrapper `verifyOtpSafe` também. Severidade baixa confirmada.

---

## Orçamentos e propostas

10 itens (+1 entre duplicata e refutado).

### F-01 — Não existe forma de mandar o orçamento para o cliente: a tela que envia o link por e-mail/WhatsApp nunca abre

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | DUVIDOSO |
| **Frente que achou** | Fluxo de negócio pela metade |

**O que falta**

Falta o botão/gatilho que abre o QuoteApprovalLinkDialog (nada chama setApprovalOpen(true)) e falta corrigir o endereço que ele monta: ele gera /aprovacao/<token>, mas a rota cadastrada é /aprovar/:token — mesmo abrindo, o cliente cairia em página não encontrada.

**Evidência**

src/pages/quotes/QuoteViewPage.tsx:82 `const [approvalOpen, setApprovalOpen] = useState(false);` e :480-481 passam `open={approvalOpen}` — `setApprovalOpen` nunca é chamado com true (grep em QuoteViewPage.tsx e quote-view/useQuoteViewData.ts não retorna outra ocorrência). src/components/quotes/QuoteApprovalLinkDialog.tsx:110 `const url = link ? `${window.location.origin}/aprovacao/${link.token}` : ''` vs src/routes/public-routes.tsx:63 `<Route path="/aprovar/:token" element={<QuoteApprovalPage />} />` (não há rota /aprovacao em src/routes/).

**Verificação**

Os fatos citados conferem (src/pages/quotes/QuoteViewPage.tsx:82 e :481 são as duas únicas ocorrências de setApprovalOpen; QuoteApprovalLinkDialog.tsx:110 monta /aprovacao/ e a única rota é src/routes/public-routes.tsx:63 '/aprovar/:token'), mas o diagnóstico 'não existe forma de mandar' é refutado: existe sim um caminho vivo e montado — src/components/quotes/QuoteApprovalLinkButton.tsx:83 gera o link com o caminho CERTO (/aprovar/<token>) e está montado em src/components/clients/../quotes/QuoteClientInfo.tsx:109. Além disso, todo esse fluxo de aprovação por clique foi DESLIGADO de propósito pelo dono em 13/12/2026: src/lib/quotes/champions-ownership.ts:9-12 ('As telas e funções antigas continuam no código, desligadas por este módulo') e QuoteApprovalLinkButton.tsx:49 (isChampionsOwnedQuoteStatus('approved') é sempre true, então o botão só mostra o aviso). O portal público /aprovar também só exibe: src/pages/public/QuoteApprovalPage.tsx:44 e :161.

**Correção do verificador**

Não é 'falta implementar o envio': o par QuoteApprovalLinkDialog + /aprovacao é uma fatia MORTA e inalcançável (nada chama setApprovalOpen(true)), resíduo da fase em que a aprovação por clique existia. Dentro dessa fatia morta há de fato a divergência de rota (/aprovacao vs /aprovar). Severidade real é baixa (código morto), não alta — o usuário final nunca chega nessa tela. O que seria 'alta' é o estado atual intencional: aprovar/recusar vive no Promo Champions por e-mail corporativo (RN-24).

---

### F-02 — O link da proposta que o vendedor manda no WhatsApp leva o cliente para a tela de login

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Fluxo de negócio pela metade |

**O que falta**

Falta o link apontar para o portal público (/aprovar/:token). Hoje aponta para a rota interna protegida /orcamentos/:id, então o cliente sem login cai no /auth e não vê a proposta.

**Evidência**

src/pages/quotes/quote-view/useQuoteViewData.ts:251-253 `const approvalLink = useMemo(() => (quote ? `${window.location.origin}/orcamentos/${quote.id}` : null), [quote])`, usado em :264-267 `buildWhatsAppUrl(quote, approvalLink)`. O próprio código admite o problema em src/pages/quotes/quote-view/QuoteActionHandlers.ts:51-56: "`quoteLink` aponta para /orcamentos/:id, rota protegida: o cliente não tem login e cai no /auth".

**Verificação**

src/pages/quotes/quote-view/useQuoteViewData.ts:251-253 monta approvalLink = origin + '/orcamentos/' + quote.id e :266 passa para buildWhatsAppUrl; src/pages/quotes/quote-view/QuoteActionHandlers.ts:57 insere esse link no texto ('🔗 Link da proposta'). /orcamentos é rota protegida (não está em src/routes/public-routes.tsx). Tentei refutar: existe portal público (/aprovar/:token, public-routes.tsx:63), mas ele não é usado por este botão.

**Correção do verificador**

A descrição erra ao dizer que 'o próprio código admite o problema': o comentário em QuoteActionHandlers.ts:51-56 documenta uma DECISÃO (FT-022, portal público de aprovação descontinuado pelo PO) e por isso o texto chama de 'link' e não promete aprovação. Além disso, apontar o link para /aprovar/:token não resolveria a aprovação: o portal público só exibe, com resposta por clique desligada (src/pages/public/QuoteApprovalPage.tsx:44, :161). O que falta de fato é o vendedor ter um link que o cliente consiga abrir (PDF/proposta pública); severidade media, não alta.

---

### TE-01 — O portal onde o cliente aprova o orçamento existe pronto, mas não tem endereço no site — quem receber o link cai em "página não encontrada"

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Registrar a rota /aprovacao/:token apontando para a tela PublicQuoteApprovalPage (305 linhas, pronta, com assinatura, aprovar/recusar e controle de abertura). Hoje ela é o ÚNICO componente de página do sistema declarado e nunca montado em nenhuma rota. O e-mail transacional 'quote_approval_link' e o botão de WhatsApp montam exatamente essa URL e a enviam ao cliente.

**Evidência**

src/routes/lazy-pages.ts:250 declara `PublicQuoteApprovalPage` (comentário na linha 249: 'N02 — portal público de aprovação de orçamento (sem login)'); nenhum arquivo em src/routes/*.tsx referencia o nome (busca `<PublicQuoteApprovalPage` em todos os route files = 0). src/pages/quotes/PublicQuoteApprovalPage.tsx:20 diz 'Portal público de aprovação de orçamento — `/aprovacao/:token`' e linha 22 'Acessível sem login (rota em public-routes)', mas src/routes/public-routes.tsx:63 registra só `/aprovar/:token`. src/components/quotes/QuoteApprovalLinkDialog.tsx:110: `const url = link ? `${window.location.origin}/aprovacao/${link.token}` : ''` e linha 116 envia esse url como `approval_url` no e-mail; linha 136 monta o texto de WhatsApp com o mesmo url. src/lib/rbac/route-matrix.ts não tem entrada para /aprovacao.

**Verificação**

src/routes/lazy-pages.ts:250 declara PublicQuoteApprovalPage e varredura de todos os `export const` de lazy-pages.ts contra `<Nome` em src/routes/*.tsx dá exatamente 1 não montado: PublicQuoteApprovalPage. src/routes/public-routes.tsx:63 registra só `/aprovar/:token`; não há rota `/aprovacao` em nenhum route file. src/components/quotes/QuoteApprovalLinkDialog.tsx:110 monta `${origin}/aprovacao/${link.token}` e :116 envia como approval_url.

**Correção do verificador**

O descasamento de URL (/aprovacao vs /aprovar) é real, mas as outras duas afirmações são falsas. (a) Nenhum cliente recebe esse link hoje: o único lugar que monta a URL /aprovacao é o QuoteApprovalLinkDialog, que não tem gatilho (achado 2), e o botão que está montado de verdade (src/components/quotes/QuoteApprovalLinkButton.tsx:50, via QuoteClientInfo.tsx:109) sempre retorna QuoteChampionsOwnershipNotice. Impacto real hoje = zero; severidade baixa, não alta. (b) A tela NÃO está "pronta": src/hooks/quotes/usePublicQuoteApproval.ts:150 chama assertQuoteStatusWritableInGifts(input.response), que lança para 'approved'/'rejected' (src/lib/quotes/champions-ownership.ts:53-57), e supabase/migrations/20261224190000_trava_status_champions_em_quotes.sql:218 revoga EXECUTE de submit_quote_response para anon/authenticated (só service_role). Registrar a rota não entrega o fluxo: aprovar/recusar está desligado de propósito no front e no banco (decisão do dono 13/12/2026, RN-24). O conserto correto é de 1 linha na direção oposta — alinhar a URL do dialog para /aprovar, ou remover o dialog/página órfãos.

---

### TE-02 — A tela do orçamento tem a janela de "gerar e enviar link de aprovação" montada, mas nenhum botão que a abra

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Ligar um gatilho (botão/item de menu) que chame `setApprovalOpen(true)`. A janela está montada e recebe `open={approvalOpen}`, porém `approvalOpen` nasce `false` e nunca é mudado para `true` em lugar nenhum do repositório — o vendedor não tem como abrir o recurso.

**Evidência**

src/pages/quotes/QuoteViewPage.tsx:82 `const [approvalOpen, setApprovalOpen] = useState(false);`; linhas 478-482 montam `<QuoteApprovalLinkDialog ... open={approvalOpen} onOpenChange={setApprovalOpen} />`. Busca por `setApprovalOpen` em todo o src retorna apenas essas duas ocorrências (nenhuma chamada `setApprovalOpen(true)`).

**Verificação**

src/pages/quotes/QuoteViewPage.tsx:82 `const [approvalOpen, setApprovalOpen] = useState(false);` e :478-481 montam `<QuoteApprovalLinkDialog open={approvalOpen} onOpenChange={setApprovalOpen} />`. Busca por `setApprovalOpen|approvalOpen` em todo o src retorna só essas 3 linhas — nenhuma chamada setApprovalOpen(true).

**Correção do verificador**

O fato é exato, mas não é uma funcionalidade esquecida: é código desligado de propósito. A geração de link por clique foi desativada pela decisão do dono de 13/12/2026 (src/components/quotes/QuoteApprovalLinkButton.tsx:49-51 troca o botão pelo QuoteChampionsOwnershipNotice, e supabase/migrations/20261224190000_trava_status_champions_em_quotes.sql:219 revoga create_quote_approval_link de anon/authenticated). "Ligar um gatilho" iria contra a decisão e esbarraria no banco; o que falta é decidir entre remover o dialog ou documentar no ponto de uso que ele está desligado. Severidade baixa (código morto), não alta.

---

### D-11 — Pedido de aprovação de desconto nunca expira sozinho: a tela mostra o selo 'expirado' que ninguém faz acontecer

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Criar o cron (ou trigger) que leva discount_approval_requests a 'expired' quando passa da validade. Entre os 149 jobs de cron do banco não existe nenhum que faça isso.

**Evidência**

src/components/quotes/QuotesStatusChips.tsx:53-59 trata q.discount_approval_status === 'expired' e src/hooks/quotes/quoteTypes.ts:135 declara o estado 'expired'; em inventario/estado/banco.json (medido_em 2026-12-07) os 149 jobs de cron não incluem nenhum de desconto/aprovação (há daily-expire-quotes para orçamentos, nada para discount_approval_requests) e não existe função fn_expire_discount* no repo. Pendência declarada em docs/pendencias/_p1-revalidado-2026-12-02.md (2026-12-02, commit 0a14793), domínio orcamentos-quotes.

**Verificação**

src/components/quotes/QuotesStatusChips.tsx:58-59 (isDiscountExpired) e src/hooks/quotes/quoteTypes.ts:135 conferidos. Em supabase/baseline/20261224200000_cron_jobs.json não há nenhum job de desconto/aprovação (há daily-expire-quotes '30 3 * * *' para orçamentos, mais 12 outros jobs de expiração/limpeza, nenhum de DAR). Nenhuma função do dump que escreva 'expired' em discount_approval_requests (as que citam ambos são triggers/auditoria: assert_quote_discount_integrity, fn_audit_discount_approval, fn_quotes_validate_discount, fn_run_smoke_tests). 0 arquivos com fn_expire_discount. Nenhuma edge escreve o status. O próprio src/lib/__tests__/discount-approval-status-config.transitions.test.ts:18 diz: "'expired' é reservado a automação DB — nunca alvo de escrita do app".

**Correção do verificador**

O baseline atual tem 166 jobs de cron, não 149 (149 é o número do inventario de 07/12). A tabela já tem a coluna valid_until (baseline:77177) e o CHECK dar_valid_until_required_when_approved, então o dado para expirar existe — falta só quem o leia.

---

### F-03 — O e-mail "orçamento enviado" não sai no caminho normal de envio

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Fluxo de negócio pela metade |

**O que falta**

Falta o envio por sincronização passar pelo serviço que dispara o e-mail. O sync com o Bitrix grava status='sent' direto na tabela e pula a função que manda o e-mail ao cliente; só quem arrasta o card no Kanban dispara o e-mail.

**Evidência**

src/pages/quotes/quote-view/QuoteBitrixSync.ts:190 `if (canTransitionToSent) crmUpdates.status = 'sent';` e :198-199 `.from('quotes').update(crmUpdates)` (mesmo padrão em src/pages/quotes/quote-view/QuoteActionHandlers.ts:200 e :209-212). O disparo de e-mail existe só em src/services/quoteService.ts:466-480 (`const eventType = EMAIL_STATUS_MAP[toStatus]` → `sendTransactionalEmail`), dentro de `updateQuoteStatus`, que esse caminho não chama.

**Verificação**

Confirmado nas linhas citadas: src/pages/quotes/quote-view/QuoteBitrixSync.ts:190 ('if (canTransitionToSent) crmUpdates.status = "sent"') e :196-200 (.from('quotes').update(crmUpdates)); mesmo padrão em src/pages/quotes/quote-view/QuoteActionHandlers.ts:200 e :209-212. O único disparo de 'quote_sent' no repo está em src/services/quoteService.ts:31-32 (EMAIL_STATUS_MAP) e :466-480, dentro de updateQuoteStatus. Busquei disparo no servidor e não há: 'quote_sent' só aparece em supabase/functions/send-transactional-email/index.ts:32 (quem recebe) e nos contratos.

**Correção do verificador**

O furo é maior do que o descrito: além do sync com o Bitrix, o caminho oficial de escrita de status do front — updateQuoteStatusSafely (src/lib/quotes/status-transition.ts:136), usado por QuoteViewActionsMenu.tsx:76, useDiscountApproval.ts:218 e DiscountRequestDetailPage.tsx:109 — também NÃO dispara e-mail, e isso está escrito como escopo deliberado em status-transition.ts:10-12. Ou seja: só o caminho quoteService.updateQuoteStatus (useQuotes/Kanban/lista) manda o e-mail; marcar como enviado pela tela do orçamento ou pelo sync não manda.

---

### TE-06 — No funil de orçamentos a legenda promete arrastar para Aprovado/Rejeitado, mas o sistema recusa esse movimento

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Atualizar a legenda da tela (ou as colunas) para refletir que Aprovado/Rejeitado/Convertido vêm do Promo Champions e não podem ser definidos arrastando. Hoje o vendedor arrasta seguindo a legenda e recebe só um aviso, sem nada ser gravado.

**Evidência**

src/pages/quotes/QuotesKanbanPage.tsx:220 '<span>Enviado → Aprovado/Rejeitado/Pendente/Expirado</span>' e :224 '<span>Aprovado/Rejeitado → Enviado (reverter)</span>'; src/components/quotes/QuoteKanbanBoard.tsx:366-369 `if (isChampionsOwnedQuoteStatus(targetStatus)) { toast.info(CHAMPIONS_OWNERSHIP_MESSAGE ...); return; }` — e src/lib/quotes/champions-ownership.ts:17 lista `['approved','rejected','converted']`.

**Verificação**

src/pages/quotes/QuotesKanbanPage.tsx:220 '<span>Enviado → Aprovado/Rejeitado/Pendente/Expirado</span>' e :224 '<span>Aprovado/Rejeitado → Enviado (reverter)</span>'. src/components/quotes/QuoteKanbanBoard.tsx:366-369 intercepta antes de qualquer gravação: `if (isChampionsOwnedQuoteStatus(targetStatus)) { toast.info(CHAMPIONS_OWNERSHIP_MESSAGE, {description: CHAMPIONS_OWNERSHIP_DETAIL}); return; }`. src/lib/quotes/champions-ownership.ts:17 lista ['approved','rejected','converted'] e :48-50 confirma o retorno true.

**Correção do verificador**

Nada a corrigir. Reforço de evidência: a trava não é só de front — supabase/migrations/20261224190000_trava_status_champions_em_quotes.sql:72 levanta exceção no banco para esses status, então a legenda é a única coisa que pode mudar.

---

### F-08 — Página de aprovação duplicada e órfã continua no código

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Fluxo de negócio pela metade |
| **Obs.** | **duplicata de TE-08** |

**O que falta**

Falta remover (ou rotear) a segunda página de aprovação pública: ela está preparada para carregamento preguiçoso mas não tem rota, então é código morto que concorre com o portal real.

**Evidência**

src/routes/lazy-pages.ts:250-251 `export const PublicQuoteApprovalPage = lazyWithRetry(() => import('@/pages/quotes/PublicQuoteApprovalPage'))`; grep por `PublicQuoteApprovalPage` em src/ e e2e/ só retorna essa definição e a própria página (src/pages/quotes/PublicQuoteApprovalPage.tsx:26) — nenhuma rota a usa, ao contrário de src/pages/public/QuoteApprovalPage.tsx (rota em public-routes.tsx:63).

**Verificação**

src/routes/lazy-pages.ts:250-251 exporta PublicQuoteApprovalPage com lazyWithRetry; o grep de 'PublicQuoteApprovalPage' em src/, e2e/ e scripts/ retorna só essa definição e src/pages/quotes/PublicQuoteApprovalPage.tsx:26 — nenhuma rota a usa. A página roteada de verdade é src/pages/public/QuoteApprovalPage.tsx (public-routes.tsx:63).

**Correção do verificador**

Correto; só preciso ligar os pontos: o cabeçalho dessa página órfã (PublicQuoteApprovalPage.tsx:20) diz '/aprovacao/:token', exatamente a URL que QuoteApprovalLinkDialog.tsx:110 monta. Ou seja, achado 1 e achado 8 são a MESMA fatia morta (/aprovacao: diálogo + página), separada do portal vivo (/aprovar + QuoteApprovalLinkButton). 'Concorre com o portal real' é exagero — sem rota, ela nunca carrega; o custo é só código morto e confusão para quem lê.

---

### K-07 — Portal público de aprovação: o botão de aprovar/recusar por clique virou código morto que ninguém alcança

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Funcionalidade desligada por chave ou guarda |

**O que falta**

Falta limpar. O desligamento em si é intencional e documentado (aprovação é do Promo Champions, por e-mail), mas o guarda é chamado com um valor fixo — isChampionsOwnedQuoteStatus('approved') é sempre verdadeiro —, então 'canRespond' é sempre falso e os blocos de aprovar/recusar, mais as funções handleApprove/handleReject, nunca executam. Fica tela e lógica de aprovação por clique no código sem nenhum caminho até ela (contraria a regra 8 do AGENTS.md: nada de código morto).

**Evidência**

src/pages/public/QuoteApprovalPage.tsx:44 ('const clickResponseOff = isChampionsOwnedQuoteStatus("approved")'), linha 45 ('const canRespond = !alreadyResponded && !clickResponseOff'), linhas 199 e 208 ('{canRespond && mode === "approve"}' / '"reject"') e handleReject na linha 81. O mesmo padrão de chamada com literal aparece em src/components/quotes/QuoteApprovalLinkButton.tsx:50 e QuoteConvertToOrderButton.tsx:57, onde o componente inteiro é substituído pelo aviso.

**Verificação**

src/pages/public/QuoteApprovalPage.tsx:44 ('const clickResponseOff = isChampionsOwnedQuoteStatus("approved")') e 45 ('const canRespond = !alreadyResponded && !clickResponseOff'). src/lib/quotes/champions-ownership.ts:47-49 mostra que a função só testa pertinência do status na lista; e OWNED_STATUS_LABELS (linhas 40-44) inclui 'approved', logo a chamada com o literal 'approved' é sempre true e canRespond é sempre false. Os blocos das linhas 199 e 208 ('{canRespond && mode === "approve"}' / '"reject"') nunca renderizam, e handleReject (linha 81) e handleSign são inalcançáveis. O mesmo padrão com literal existe em src/components/quotes/QuoteApprovalLinkButton.tsx:50 ('approved') e QuoteConvertToOrderButton.tsx:57 ('converted').

**Correção do verificador**

Vale distinguir os casos: em QuoteApprovalLinkButton.tsx:50 e QuoteConvertToOrderButton.tsx:57 o literal faz o componente inteiro virar o aviso (QuoteChampionsOwnershipNotice), então não sobra UI morta — só a condição é constante. Já em QuoteApprovalPage.tsx a UI e os handlers de aprovar/recusar continuam no arquivo sem caminho até eles, que é o código morto de fato. Em QuoteKanbanBoard.tsx:366 e assertQuoteStatusWritableInGifts (champions-ownership.ts:52-57) a mesma função é chamada com status variável, ou seja, o helper em si não é o problema — o problema é a chamada com literal na página pública.

---

### T-04 — Código morto de reordenação de itens do orçamento, marcado como provisório e sem nenhum usuário

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência marcada no próprio código |

**O que falta**

`persistItemsOrder` grava `sort_order` item a item em `quote_items`, está marcado como obsoleto e 'mantido temporariamente para consumidores legados', mas nenhum arquivo do app importa esse serviço (0 referências fora dele mesmo). Falta decidir: apagar o arquivo ou religá-lo; enquanto fica, é um segundo caminho de escrita no orçamento que pode divergir do save transacional atual.

**Evidência**

src/services/quoteItemsReorder.ts:4-5 '@deprecated O editor não chama mais este writer: a ordem segue no save transacional do orçamento. Mantido temporariamente para consumidores legados.'; função em src/services/quoteItemsReorder.ts:29 (`export async function persistItemsOrder`). Grep por 'quoteItemsReorder|persistQuoteItemsOrder|reorderQuoteItems' em src/ (fora de testes) só retorna o próprio arquivo.

**Verificação**

src/services/quoteItemsReorder.ts:4-5 (@deprecated 'Mantido temporariamente para consumidores legados') e :29 (`export async function persistItemsOrder`), que faz UPDATE em quote_items.sort_order (:39-45). Grep em src/: nenhum import de produção — só um comentário em src/hooks/quotes/useQuoteBuilderState.ts:205.

**Correção do verificador**

Precisão: não é 'zero referências fora dele mesmo' — dois arquivos de teste importam a função (src/services/__tests__/quoteItemsReorder.test.ts:2 e src/services/__tests__/quoteReorderAutosaveRace.test.ts:19), este último cobrindo justamente a race contra o autosave global. Apagar o serviço implica apagar esses dois testes junto.

---

### TE-08 — Existe uma segunda tela de aprovação de orçamento abandonada no repositório, que nenhum arquivo importa

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Remover ou reaproveitar src/pages/quotes/QuoteApprovalPage.tsx (176 linhas). Há três telas para o mesmo fluxo: a que está no ar (src/pages/public/QuoteApprovalPage.tsx, rota /aprovar/:token), a não roteada (PublicQuoteApprovalPage) e esta, que não é importada por nenhum arquivo.

**Evidência**

Busca por `pages/quotes/QuoteApprovalPage` e `from './QuoteApprovalPage'` em todo o src: 0 resultados; src/pages/quotes/QuoteApprovalPage.tsx:2 descreve 'pagina publica (/aprovacao/:token) onde o cliente aprova'. A rota existente é src/routes/public-routes.tsx:63 com `QuoteApprovalPage` vindo de src/routes/lazy-pages.ts:241 (`@/pages/public/QuoteApprovalPage`).

**Verificação**

Busca por 'QuoteApprovalPage' em todo o src não retorna nenhuma importação de src/pages/quotes/QuoteApprovalPage.tsx (176 linhas, cabeçalho :2 descreve '/aprovacao/:token'); as referências existentes apontam só para @/pages/public/QuoteApprovalPage (src/routes/lazy-pages.ts:241, src/routes/public-routes.tsx:14 e :63) e para os testes de src/pages/public/. Confirmado o trio: public/QuoteApprovalPage.tsx (285 linhas, no ar em /aprovar/:token), quotes/PublicQuoteApprovalPage.tsx (305 linhas, declarada e não montada) e quotes/QuoteApprovalPage.tsx (176 linhas, nem declarada).

**Correção do verificador**

Nada a corrigir. Complemento: a órfã consome outro hook (src/hooks/quotes/useQuoteApprovalPublic.ts, RPCs get_quote_approval_summary/mark_quote_approval_viewed), então são três telas sobre dois conjuntos distintos de RPC — reaproveitar custa mais do que remover.

---

## Produtos e catálogo

7 itens.

### H-02 — Na janela de Visualização Rápida do produto, o botão "Ver produto completo" nunca aparece para ninguém

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Interação de tela sem efeito |

**O que falta**

O botão só é renderizado se o componente receber a função de navegação, e nenhuma tela do sistema envia essa função. Resultado: o usuário abre o quick view e não tem como ir para a página completa do produto. Falta passar a navegação nos pontos que usam o quick view.

**Evidência**

src/components/products/ProductQuickView.tsx:719 `{onNavigateToProduct && (<Button ... onClick={handleNavigate}>Ver produto completo</Button>)}`; busca por `onNavigateToProduct` em todo o src só retorna a declaração/propagação em ProductQuickView.tsx:74,98,385 e QuickViewThumb.tsx:45,60,128 — nenhum consumidor (ProductCard, ProductTableView, ProductListItem, NoveltyCards, ReplenishmentCards, VariantStockTable) passa a prop

**Verificação**

src/components/products/ProductQuickView.tsx:719 `{onNavigateToProduct && (` guarda o botão; grep de `onNavigateToProduct` em todo src/ retorna apenas ProductQuickView.tsx:74,98,385,386,719 e QuickViewThumb.tsx:45,60,128 (declaração e repasse). Os 5 consumidores reais do QuickViewThumb — BaseProductGridCard.tsx:178, NoveltyCards.tsx:167 e :450, ReplenishmentCards.tsx:245, VariantStockTable.tsx:187 — não passam a prop (nenhuma linha desses arquivos no grep).

---

### H-03 — O bloco "Validar preço com fornecedor? / Confirmar agora" da ficha do produto está pronto na tela mas nunca é exibido

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Interação de tela sem efeito |

**O que falta**

O bloco inteiro depende de uma função `onConfirmPrice` que nenhuma tela envia, então a oferta de validar preço com o fornecedor nunca chega ao usuário. Falta definir o que "confirmar preço" deve fazer (abrir pedido ao fornecedor? marcar no banco?) e ligar o botão.

**Evidência**

src/components/products/ProductQuickActions.tsx:145 `{onConfirmPrice && (` ... :152 `<button onClick={onConfirmPrice}>` / :155 "Confirmar agora"; os três consumidores (src/pages/products/product-detail/ProductDetailHero.tsx:564, src/components/products/BaseProductGridCard.tsx:165, src/components/novelties/NoveltyCards.tsx:154) não passam `onConfirmPrice` — grep confirma zero ocorrências de `onConfirmPrice` nesses arquivos

**Verificação**

src/components/products/ProductQuickActions.tsx:145 `{onConfirmPrice && (`, :152 `onClick={onConfirmPrice}`, :155 "Confirmar agora". Único render de `<ProductQuickActions` em todo src/ é src/pages/products/product-detail/ProductDetailHero.tsx:564, e o bloco de props :565-575 não inclui `onConfirmPrice` (grep do termo não retorna esse arquivo).

**Correção do verificador**

A descrição erra os consumidores: BaseProductGridCard.tsx:165 e NoveltyCards.tsx:154 renderizam `ProductQuickActionsFAB` (src/components/products/ProductQuickActionsFAB.tsx:59), um componente diferente que nem tem a prop. Há um único consumidor de ProductQuickActions — ProductDetailHero.tsx:564 — e ele não passa `onConfirmPrice`, então o bloco é inalcançável. Observação: existe um `onConfirmPrice` funcional e sem relação no fluxo de orçamentos (src/pages/quotes/QuoteBuilderPage.tsx:752 → QuoteItemsList.tsx:339), o que mostra que a semântica de "confirmar preço" já está decidida lá e poderia ser reaproveitada.

---

### H-04 — Quando a lista de produtos falha ao carregar, o botão "Tentar novamente" não aparece — o usuário fica sem saída

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Interação de tela sem efeito |

**O que falta**

A tela de erro mostra "Ops! Falha ao carregar produtos" mas o botão de retentar só é renderizado se a página enviar a função de recarga, e nenhuma das páginas que usam a grade/lista envia. Falta passar a função de recarregar nos três pontos de uso.

**Evidência**

src/components/products/ProductGrid.tsx:269-273 `{onRetry && (<Button onClick={onRetry}>...Tentar novamente</Button>)}` e src/components/products/ProductList.tsx:226-231 (mesmo bloco); consumidores src/pages/collections/CollectionDetailPage.tsx:608 e :681 (`<ProductGrid`) e src/pages/products/FiltersPage.tsx:662 (`<ProductList`) não passam `onRetry` — grep de `onRetry=` não tem nenhuma linha desses arquivos

**Verificação**

src/components/products/ProductGrid.tsx:269-273 e src/components/products/ProductList.tsx:226-231 guardam o botão atrás de `{onRetry && (`. Os três call sites — CollectionDetailPage.tsx:608-620, :681-690 e FiltersPage.tsx:662-679+ — não passam `onRetry` (grep `onRetry` não retorna nenhuma linha desses três arquivos).

**Correção do verificador**

Falta mais do que o achado diz, e o impacto imediato é menor: além de `onRetry`, nenhum dos três call sites passa `isError` (grep `isError` em CollectionDetailPage.tsx e FiltersPage.tsx retorna zero linhas), e a tela de erro é um early-return condicionado a ele (ProductGrid.tsx:257 `if (isError)`, ProductList.tsx:214 `if (isError)`). Ou seja, hoje a tela "Ops! Falha ao carregar produtos" nunca aparece nessas páginas — o usuário não "fica sem saída", ele não vê erro nenhum. O que falta é ligar os dois (`isError` e `onRetry`) ao estado de erro da query nas três telas.

---

### H-05 — No celular, o botão de compartilhar produto pode não fazer absolutamente nada, sem nem avisar

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Interação de tela sem efeito |

**O que falta**

O handler tenta o compartilhamento nativo do navegador e, se ele não existir, encerra sem nenhuma alternativa — sem copiar link, sem mensagem. Outros pontos do mesmo sistema já têm o fallback de copiar o link; falta aplicar o mesmo aqui.

**Evidência**

src/components/mobile/MobileProductActions.tsx:42-52 `const handleShare = () => { if (onShare) {...} else if (navigator.share) {...} }` — sem bloco final; botão em :93 `onClick={handleShare}`. Comparar com src/pages/magazine/PublicMagazineView.tsx:365 `if (!navigator.share) return copyLink();` e src/components/inventory/VariantStockRowActions.tsx:188-196, que caem para cópia do link

**Verificação**

src/components/mobile/MobileProductActions.tsx:42-52: `if (onShare) {...} else if (navigator.share) {...}` sem ramo final; botão em :91-93 `onClick={handleShare}`. O caminho é alcançável: o único consumidor, src/pages/products/ProductDetail.tsx:542-552, não passa `onShare` (grep `onShare` em ProductDetail.tsx retorna zero linhas), então em navegador sem Web Share API o clique não faz nada. Fallback de cópia existe em src/pages/magazine/PublicMagazineView.tsx:365 e src/components/inventory/VariantStockRowActions.tsx:188-196.

---

### M-07 — A etiqueta de codigo do produto na vitrine depende de 3 IDs de fornecedor escritos no codigo

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

A regra que decide se o badge de SKU precisa buscar o codigo interno da variacao de cor usa um conjunto fixo com os UUIDs de XBZ, ASIA IMPORT e SO MARCAS. Qualquer fornecedor novo com codigo proprio (ou troca de ID) exige alteracao de codigo e novo deploy; o cadastro no banco nao resolve. Falta uma coluna/flag no cadastro de fornecedores (ex.: `uses_internal_color_code`) consultada em runtime.

**Evidência**

src/lib/external-db/products-detail.ts:403-408 `const SUPPLIERS_NEEDING_CV_CODE = new Set([ 'd6718a29-e954-4c1b-bd84-03ea24884900', // XBZ  'd2734e23-d633-4819-bb15-e51aa44e2118', // ASIA IMPORT  '841cd690-210a-422a-908c-7676828db272', // SÓ MARCAS ]);` e :410 `if (SUPPLIERS_NEEDING_CV_CODE.has(product.supplier_id ?? '') && variants.length > 0) {`.

**Verificação**

src/lib/external-db/products-detail.ts:403-407 `const SUPPLIERS_NEEDING_CV_CODE = new Set(['d6718a29-...', // XBZ 'd2734e23-...', // ASIA IMPORT '841cd690-...', // SO MARCAS ])` e :410 `if (SUPPLIERS_NEEDING_CV_CODE.has(product.supplier_id ?? '') && variants.length > 0) {`. Tentei refutar procurando flag equivalente no banco/codigo: `grep -rn "uses_internal_color_code|SUPPLIERS_NEEDING_CV_CODE" src/ supabase/` so retorna as duas linhas do proprio arquivo — nao existe coluna nem alternativa em runtime.

---

### T-03 — O painel de estatísticas por técnica de gravação não tem fonte de dados: o hook devolve lista vazia de propósito

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | ⚪ baixa |
| **Esforço** | medio |
| **Depende de** | DDL/migration (criar a view no banco oficial) |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência marcada no próprio código |

**O que falta**

`useTechniqueStats()` retorna `[]` fixo, sem consultar o banco, porque a view `v_technique_stats` só existe no banco externo (bridge) e nunca foi criada no banco oficial. Hoje nenhuma tela consome o hook (0 referências), ou seja, o relatório de desempenho por técnica simplesmente não existe no produto. Falta criar a view/consulta no banco oficial antes de qualquer tela usar isso.

**Evidência**

src/hooks/simulation/usePrintAreas.ts:155-161 — '@deprecated v_technique_stats is a view that only exists in the external bridge DB, not in the local Supabase (Fase 3 decision). Returns empty data without hitting the DB.' seguido de `return { data: [] as unknown[], isLoading: false, error: null };`. Busca por 'useTechniqueStats' em src/ e supabase/ só encontra a própria definição e seu comentário (usePrintAreas.ts:14).

**Verificação**

src/hooks/simulation/usePrintAreas.ts:155-161 — comentário @deprecated e `return { data: [] as unknown[], isLoading: false, error: null };`, sem useQuery. Grep 'useTechniqueStats' em src/ e supabase/: só a definição (:159) e o comentário (:14) — zero consumidores. A view não existe no banco oficial: 0 ocorrências de 'v_technique_stats' em supabase/baseline/20261224200000_baseline_schema.sql; só aparece como nome em src/lib/external-db/tables.ts:130 e supabase/functions/_shared/external-db-config.ts:97 (catálogo do bridge externo).

**Correção do verificador**

Uma ressalva: supabase/migrations/20260620160001_faxina_tier3_archive_dead_views.sql:23 lista 'v_technique_stats' no array `v_keep` dessa faxina, o que sugere que em 2026-06-20 ela podia existir em public e foi poupada do arquivamento; mesmo assim ela não consta do baseline atual, então a conclusão ('não há fonte no banco oficial hoje') se mantém. O tipo de retorno já existe em src/types/gravacao.ts:161.

---

### TE-10 — A tela de cadastro de gravações se anuncia para buscadores com um endereço que não existe

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Corrigir o `path` do PageSEO para a rota real (/admin/cadastros). A rota /gravacoes não está registrada em lugar nenhum — /cadastro-gravacao redireciona para /admin/cadastros.

**Evidência**

src/pages/tools/EngravingRegistrationPage.tsx:22 `path="/gravacoes"`; nenhuma rota `/gravacoes` em src/routes/*.tsx; src/routes/client-routes.tsx:32 `<Route path="/cadastro-gravacao" element={<Navigate to="/admin/cadastros" replace />} />`; o componente é montado via src/pages/admin/AdminCadastrosPage.tsx:37.

**Verificação**

src/pages/tools/EngravingRegistrationPage.tsx:22 `path="/gravacoes"` dentro de EngravingRegistrationContent (:14), que é montado de verdade por src/pages/admin/AdminCadastrosPage.tsx:36-40. Não existe rota /gravacoes em src/routes/ (grep = 0); src/routes/client-routes.tsx:32 redireciona /cadastro-gravacao para /admin/cadastros. src/components/seo/PageSEO.tsx:41 monta `${BASE_URL}${path}` e :57 grava isso no `<link rel="canonical">`.

**Correção do verificador**

O path errado é real, mas 'se anuncia para buscadores' é falso: a linha 23 passa `noIndex`, e PageSEO.tsx:72 emite `<meta name="robots" content="noindex, nofollow">`. O efeito verificável é só um canonical apontando para uma URL inexistente numa página já marcada como não indexável — cosmético/interno, baixa. Correção segue a mesma: trocar para /admin/cadastros.

---

## BI e inteligência comercial

6 itens.

### M-01 — Na tela de BI do cliente, a "Categoria favorita" pode ser um dado inventado, exibido sem aviso

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

O hook useClientCategoryAffinity, quando o RPC get_client_top_products devolve zero linhas, monta o resultado inteiro a partir de uma lista fixa escrita no codigo (MOCK_CLIENT_STATS: 'Garrafas e Squeezes' R$18.200, 'Canetas Premium' R$12.300 etc) e marca isMock:true. O componente ClientHealthHero le essa mesma estrutura e imprime 'Categoria favorita: <nome> (<x>% do total)' sem nunca checar isMock. Resultado: um cliente que nunca comprou aparece com categoria favorita e percentual de receita como se fosse historico real — inclusive ao lado do selo 'Sem pedidos registrados', que vem de outro hook. Falta: ou nao renderizar o bloco quando isMock, ou marca-lo como simulado (como ja e feito em ClientCategoryRadar e ClientAffinityProducts).

**Evidência**

src/hooks/bi/useClientCategoryAffinity.ts:60-93 — `function buildMockResult()` usa `MOCK_CLIENT_STATS.topCategories.map(...)` e retorna `{ isMock: true, ..., favorite: categories[0] }`; linha 113: `if (rows.length === 0) return buildMockResult();`. Dados fixos em src/lib/bi/mockData.ts:22-35 (`ltv: 48750`, `topCategories: [{ category: 'Garrafas e Squeezes', count: 6, revenue: 18200 }, ...]`). Consumo sem guarda em src/components/bi/ClientHealthHero.tsx:88 (`const favoriteCategory = clientCats.favorite;`) e :232-234 (`{favoriteCategory.label} ... ({favoriteCategory.revenueSharePct.toFixed(0)}% do total)`) — nenhuma ocorrencia de `isMock` nesse arquivo.

**Verificação**

src/hooks/bi/useClientCategoryAffinity.ts:113 `if (rows.length === 0) return buildMockResult();` e :61-93 buildMockResult monta categorias a partir de MOCK_CLIENT_STATS.topCategories e retorna `isMock: true, favorite: categories[0]`. Dados fixos confirmados em src/lib/bi/mockData.ts:21-31 (`ltv: 48750`, 'Garrafas e Squeezes' 18200, 'Canetas Premium' 12300). Consumo sem guarda: src/components/bi/ClientHealthHero.tsx:88 `const favoriteCategory = clientCats.favorite;` e :232-234 imprime label + `revenueSharePct.toFixed(0)}% do total`; grep por `isMock` nesse arquivo nao retorna nenhuma linha. Co-localizacao confirmada: src/pages/bi/BusinessIntelligencePage.tsx:271 (ClientHealthHero) e :304 (ClientOverview360, que traz 'Sem pedidos registrados' em src/components/bi/ClientOverview360.tsx:95). Contraste real: ClientCategoryRadar.tsx:168/231-232/263 e ClientAffinityProducts.tsx:44/51 marcam 'dados simulados'.

---

### M-02 — O botao "Copiar resumo executivo" entrega texto com numeros simulados para mandar ao cliente

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

O mesmo botao tem duas saidas: o PPTX carimba 'Dados simulados' quando a fonte e mock, mas o 'Copiar resumo' monta o texto com `affinity.data.categories[0].category`, `trends.data.trends[0].productName` e `seas.insight` sem olhar nenhum `isMock`, e o toast instrui a colar no WhatsApp, e-mail ou CRM. Ou seja, dado fabricado sai do sistema para o cliente final sem qualquer marca. Falta aplicar no texto a mesma regra ja implementada no gerador de PPTX (e ja usada no copiloto de IA, que exclui blocos simulados).

**Evidência**

src/components/bi/ExecutiveSummaryButton.tsx:60-73 monta `summary` com `const topCategoria = affinity.data?.categories?.[0]?.category ?? '—';` e `const topTrend = trends.data?.trends?.[0]?.productName ?? '—';` e :79-81 `toast.success('Resumo executivo copiado!', { description: 'Cole no WhatsApp, e-mail ou CRM.' })` — arquivo nao contem `isMock`. Contraste: src/lib/bi/pptxGenerator.ts:181 `if (bi.isMock || vs.isMock) addMockBadge(s2);`, :343 `if (affinity?.isMock || trends?.isMock) addMockBadge(s3);`, :500, :660, e src/components/bi/BIAiCopilot.tsx:75-81 que exclui blocos `isMock`.

**Verificação**

src/components/bi/ExecutiveSummaryButton.tsx:60-61 `const topCategoria = affinity.data?.categories?.[0]?.category ?? '—'` e `const topTrend = trends.data?.trends?.[0]?.productName ?? '—'`; :79-81 toast 'Cole no WhatsApp, e-mail ou CRM.'; grep por `isMock` no arquivo nao retorna nada. As duas fontes tem fallback mock: src/hooks/bi/useClientAffinity.ts:177-182 (`// 2) Fallback mock` usando MOCK_CLIENT_STATS.topCategories) e src/hooks/bi/useIndustryTrends.ts:117-121. Contraste confirmado linha a linha: src/lib/bi/pptxGenerator.ts:181, 343, 500, 660, 772 chamam `addMockBadge`, e src/components/bi/BIAiCopilot.tsx:75-82 monta o objeto `simulated` para excluir blocos mock.

**Correção do verificador**

Precisao util: `bi.ltv`/`ordersCount`/`avgTicket` nao sao inventados — useClientBI.ts:57-64 devolve zeros quando nao ha pedidos. O que vaza fabricado no texto sao os nomes vindos de useClientAffinity e useIndustryTrends (ex.: 'Garrafas e Squeezes', 'Garrafa Termica Inox 500ml'), nao os valores financeiros.

---

### M-03 — O alerta de risco de churn sugere "gancho de reativacao" baseado em categoria fabricada

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

ChurnRiskBanner usa `cats.favorite` do mesmo hook que cai para mock e escreve 'Ultima categoria forte: "<X>" (<Y>% do historico) — gancho natural de reativacao'. Para um cliente sem historico (justamente o perfil que dispara risco de churn), a frase e 100% inventada e orienta a abordagem comercial. Falta suprimir a linha quando `cats.isMock`.

**Evidência**

src/components/bi/ChurnRiskBanner.tsx:22 `const cats = useClientCategoryAffinity(clientId);`, :26-29 `const favorite = cats.favorite; const reactivationHook = favorite && risk.daysSinceLastOrder !== null ? \`Última categoria forte: "${favorite.label}" (${favorite.revenueSharePct.toFixed(0)}% do histórico) — gancho natural de reativação.\` : null;` — sem checagem de `isMock` no arquivo.

**Verificação**

src/components/bi/ChurnRiskBanner.tsx:22 `const cats = useClientCategoryAffinity(clientId);` e :26-29 montam `reactivationHook` com `favorite.label` e `favorite.revenueSharePct.toFixed(0)}% do historico`; grep por `isMock` no arquivo nao retorna nenhuma linha. O componente e renderizado em src/pages/bi/BusinessIntelligencePage.tsx:282.

**Correção do verificador**

O cenario descrito esta errado: cliente SEM historico nunca ve esse banner. src/hooks/bi/useClientBI.ts:57-64 devolve `daysSinceLastOrder: null` quando `ordersCount === 0`, e src/hooks/bi/useChurnRisk.ts:42-50 retorna `atRisk: false` nesse caso, fazendo ChurnRiskBanner.tsx:23 `if (!risk.atRisk) return null`. O caminho real do bug e outro: cliente COM pedidos reais (logo atRisk possivel) cujo RPC get_client_top_products falha ou devolve zero linhas — useClientCategoryAffinity.ts:102-105 engole o erro (`if (error) return []`) e cai no mock da linha 113. Mesma severidade (alta), mas a frase inventada aparece para cliente com historico, nao para cliente zerado.

---

### M-04 — O "Modo briefing" gera o roteiro de conversa com percentuais de compra simulados

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

BIBriefingMode monta o texto do briefing ('Categorias favoritas: • <X> — <Y>% das compras' e 'Oportunidade GAP: <Z> — setor compra <W>%') a partir de `catAffinity.categories` e `catIndustry.categories`, ambos com fallback mock, sem checar `isMock`. O vendedor le isso como fato antes de ligar para o cliente. Falta a mesma marcacao/supressao.

**Evidência**

src/components/bi/BIBriefingMode.tsx:56-57 (`useClientCategoryAffinity` / `useIndustryCategoryTrends`), :61-66 (`catAffinity.categories.slice(0, 2).map(c => ({ label: c.label, sharePct: Math.round(c.revenueSharePct), ... }))`), :167 (`catLines.push(\`  • ${f.label} — ${f.sharePct}% das compras${trendStr}\`)`) e :174-176 (linha 'Oportunidade GAP') — arquivo sem `isMock`.

**Verificação**

src/components/bi/BIBriefingMode.tsx:56-57 usa `useClientCategoryAffinity` e `useIndustryCategoryTrends`; :61-66 mapeia `catAffinity.categories.slice(0, 2)` para `sharePct: Math.round(c.revenueSharePct)`; :173 `catLines.push(`  • ${f.label} — ${f.sharePct}% das compras${trendStr}`)` e :176-178 a linha 'Oportunidade GAP'. grep por `isMock` no arquivo nao retorna nenhuma linha. Fontes com fallback mock: useClientCategoryAffinity.ts:113 e useIndustryCategoryTrends.ts:49-86 (`buildMockResult` → `return { isMock: true, companiesInRamo: 0, categories }`). Renderizado em BusinessIntelligencePage.tsx:358.

---

### M-05 — O card de clientes parecidos cruza duas fontes simuladas para dizer "categorias em comum"

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

ClientLookalikes calcula `sharedCategories` pela intersecao de `clientCats.categories` com `industryCats.categories`; quando o cliente nao tem historico e/ou o ramo nao tem dados, as duas pontas vem de mock, entao a 'categoria em comum' e a intersecao de duas listas fixas do codigo. Falta checar `isMock` das duas fontes antes de exibir.

**Evidência**

src/components/bi/ClientLookalikes.tsx:38-39 (`useClientCategoryAffinity` / `useIndustryCategoryTrends`), :49-55 `const setorSlugs = new Set(industryCats.categories.map(c => c.slug)); return clientCats.categories.filter(c => setorSlugs.has(c.slug)).slice(0, 4).map(c => c.label);` — sem `isMock` no arquivo. Fonte mock do lado setor: src/hooks/bi/useIndustryCategoryTrends.ts:50 `const trends = getMockIndustryTrends(ramo);` e :85 `return { isMock: true, companiesInRamo: 0, categories };`.

**Verificação**

src/components/bi/ClientLookalikes.tsx:37-38 usa os dois hooks; :49-55 `const setorSlugs = new Set(industryCats.categories.map(c => c.slug)); return clientCats.categories.filter(c => setorSlugs.has(c.slug)).slice(0, 4).map(c => c.label);`; :138 e :144 renderizam `sharedCategories` na UI (confirmado, nao e codigo morto). grep por `isMock` no arquivo nao retorna nenhuma linha. Lado setor: useIndustryCategoryTrends.ts:50 `const trends = getMockIndustryTrends(ramo);` e :86 `return { isMock: true, companiesInRamo: 0, categories };`. Renderizado em BusinessIntelligencePage.tsx:342.

---

### M-06 — Se a consulta de tendencias do setor falhar, o sistema mostra produtos fabricados em vez de erro

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

Em useIndustryTrends, qualquer falha (erro do RPC get_industry_top_products, excecao na busca de empresas do CRM, ou simplesmente zero resultados) cai no mesmo retorno com `getMockIndustryTrends(...)`. Nao ha distincao entre 'setor sem historico' e 'consulta quebrou': nos dois casos a tela exibe 'Garrafa Termica Inox 500ml — 1.240 unidades' etc. Falta separar estado de erro de estado vazio e so usar o fallback no segundo caso (ou remover o fallback).

**Evidência**

src/hooks/bi/useIndustryTrends.ts:85-87 `} catch { companyIds = []; }`; :90-98 `const { data, error } = await supabase.rpc('get_industry_top_products', ...); const real = (!error && Array.isArray(data) ? data : []) ...`; :117-121 `// 3) Fallback mock  return { isMock: true, companiesInRamo: companyIds.length, trends: getMockIndustryTrends(ramoAtividade).map(mockToItem) };`. Dados fixos em src/lib/bi/mockData.ts:85-115 (`getMockIndustryTrends`, ex.: `{ productName: 'Garrafa Térmica Inox 500ml', unitsSold: 1240, avgPrice: 52 }`).

**Verificação**

src/hooks/bi/useIndustryTrends.ts:86-88 `} catch { companyIds = []; }` (excecao na busca de empresas do CRM vira lista vazia), :92-98 `const { data, error } = await supabase.rpc('get_industry_top_products', ...)` com `const real = (!error && Array.isArray(data) ? data : [])` — erro do RPC vira array vazio, e :117-121 `// 3) Fallback mock  return { isMock: true, companiesInRamo: companyIds.length, trends: getMockIndustryTrends(ramoAtividade).map(mockToItem) }`. Os tres caminhos (excecao CRM, erro RPC, zero resultados) convergem no mesmo retorno. Dados fixos em src/lib/bi/mockData.ts:85-92 (`getMockIndustryTrends`, 'Garrafa Termica Inox 500ml', unitsSold 1240, avgPrice 52).

**Correção do verificador**

Linha do catch e 86-88, nao 85-87 (diferenca de uma linha; o resto das citacoes confere).

---

## Revista digital

5 itens.

### D-02 — Revista: o botão de enviar a revista por link para cada cliente não funciona — as tabelas e funções desse recurso não existem no banco

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar 20261223180000_revista_link_por_cliente.sql (aplicada em produção fora do fluxo do workflow; conferida em 2026-12-14 — ver docs/auditoria/2026-12-14/RECONCILIACAO-APPLY-20261214.md). O front inteiro já está pronto e mergeado (diálogo de envio, tela do cliente, registro de leitura), mas chama objetos que não existem em produção, então a ação falha.

**Evidência**

src/services/magazineRecipientService.ts:63 chama a RPC magazine_recipient_link_create, :99 lê a tabela magazine_recipient_links; a rota pública existe em src/routes/public-routes.tsx:61 (/r/:code → RecipientMagazineView) e os diálogos em src/pages/magazine/components/MagazineSendToClientDialog.tsx:23 e MagazineRecipientsDialog.tsx:47. No dump de produção supabase/baseline/20261224200000_baseline_schema.sql: 0 ocorrências de magazine_recipient_links e 0 de magazine_recipient_link_create.

**Verificação**

src/services/magazineRecipientService.ts:63 chama rpc('magazine_recipient_link_create') e :99 lê .from('magazine_recipient_links') — linhas exatas conferidas. Rota /r/:code em src/routes/public-routes.tsx:61; import em MagazineSendToClientDialog.tsx:23 e MagazineRecipientsDialog.tsx:47. No dump supabase/baseline/20261224200000_baseline_schema.sql: 0 ocorrências de magazine_recipient_links e 0 de magazine_recipient_link_create, enquanto 10 outras tabelas magazine_* estão lá (magazines, magazine_items, magazine_reader_state…), o que descarta 'o dump não cobre esse domínio'.

---

### E-02 — A revista digital tem botões de reação (curtir, amei, ideia) prontos no servidor e no banco, mas nenhum botão na tela

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |

**O que falta**

A edge `magazine-public-react` está completa: aceita token público, impressão digital do dispositivo, 4 tipos de reação (`like`, `love`, `fire`, `idea`), limita a 5 por minuto e pseudonimiza o IP para LGPD. A tabela `magazine_public_ns` e o enum `magazine_n_kind` existem nos tipos do banco. Mas nenhum arquivo de src/ chama essa edge (nem escreve reação) e nenhum arquivo de src/ lê `magazine_public_ns` (nem mostra contagem de reações ao dono da revista). A funcionalidade está 100% parada: falta o botão no leitor público e o painel de contagem.

**Evidência**

supabase/functions/magazine-public-react/index.ts:14-20 — `const bodySchema = z.object({ token..., fingerprint..., kind: z.enum(["like", "love", "fire", "idea"]), ... })`. Manifest de intenção: supabase/functions/_shared/edge-authz-manifest.ts:158 — `"magazine-public-react": { category: "public", rationale: "Reação anônima limitada por public_token" }`. Em src/, o nome só aparece num comentário: src/lib/security/magazine-guard.ts:17. Tabela nunca lida: `rg -n magazine_public_ns src/ -g '!types.ts'` → 0 resultados.

**Verificação**

supabase/functions/magazine-public-react/index.ts:14-20 confirma o schema com `kind: z.enum(["like","love","fire","idea"])`, :22 o limite de 5/min (`RateLimiter maxRequests: 5, windowMs: 60_000`), :28-30 a pseudonimização LGPD do IP, :68 a validação do token público com `status='published'`, e :82/:101/:110 as escritas na tabela. edge-authz-manifest.ts:158 confirma `category: "public", rationale: "Reação anônima limitada por public_token"`. Em src/ a única ocorrência do nome é o comentário em src/lib/security/magazine-guard.ts:17-18, e `grep -rni "reaction" src/ -l` devolve apenas src/integrations/supabase/types.ts — nenhum componente, hook ou página lê ou escreve reações.

**Correção do verificador**

Só o nome da tabela está errado: é `magazine_public_reactions` (supabase/functions/magazine-public-react/index.ts:82,101,110), não `magazine_public_ns`. O resto confere: edge completa (inclusive toggle — remove a reação existente em :101 antes de inserir em :110), zero chamador no front e zero leitura de contagem no painel do dono. Severidade média está correta.

---

### K-02 — Leitor de revista: uma única falha de rede desliga para sempre a sincronização de marcadores naquele navegador

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Funcionalidade desligada por chave ou guarda |

**O que falta**

Falta o caminho de volta. Quando a edge de estado do leitor responde 401 ou 503 (503 = indisponibilidade momentânea), o código grava a chave 'mag:remote-disabled=1' no localStorage, descrita no próprio comentário como 'flag persistente entre reloads'. Nenhum trecho do código remove essa chave e não existe botão na interface para religar. Resultado: depois de um soluço do servidor, os marcadores e a última página lida daquele cliente param de sincronizar entre aparelhos permanentemente — fica só no navegador — mesmo com o serviço já normalizado.

**Evidência**

src/pages/magazine/hooks/useMagazineReaderState.ts:39 ('const REMOTE_DISABLED_KEY = "mag:remote-disabled"; // flag persistente entre reloads'); linha 143 lê a chave; linhas 149-157 gravam '1'; linha 303 e linha 379 chamam disableRemote(storage, reason) quando 'res.status === 401 || res.status === 503'. O grep por REMOTE_DISABLED_KEY/mag:remote-disabled em src/ retorna só essas 3 ocorrências — nenhum removeItem.

**Verificação**

src/pages/magazine/hooks/useMagazineReaderState.ts:39 define REMOTE_DISABLED_KEY = 'mag:remote-disabled' com o comentário 'flag persistente entre reloads'; linha 143 lê, linhas 149-158 gravam '1', e disableRemote é chamada em 303 (leitura) e 379 (escrita) exatamente quando res.status === 401 || res.status === 503. O storage é localStorage (linha 57, safeStorage, usado em 218). O grep em src/ retorna só essas ocorrências mais os testes; nenhum removeItem('mag:remote-disabled') em código de produção.

**Correção do verificador**

Dois detalhes a acrescentar: (a) o toast que avisa o usuário (notifyRemoteDisabled, linhas 163-187) não tem botão de ação — só texto, duration 6000 — então não existe nem religamento manual pelo aviso; (b) a mensagem do caso 503 diz 'Sincronização temporariamente indisponível' (linha 179), o que é falso: o desligamento é permanente naquele navegador. A única saída hoje é limpar os dados do site. O resto do achado está correto.

---

### T-02 — Nas revistas, as páginas de abertura de seção mostram sempre as mesmas 4 fotos (ou blocos coloridos)

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência marcada no próprio código |

**O que falta**

A página de seção da revista é montada sem os produtos daquela seção: a paginação cria a página com `items: []` e o renderizador recebe só a revista inteira, então pega as 4 primeiras imagens de TODA a revista — as mesmas em todas as seções — e, quando faltam imagens, desenha retângulos de cor sólida no lugar das fotos. Falta passar os produtos da própria categoria para essa página.

**Evidência**

src/pages/magazine/components/MagazinePageRenderer.tsx:381 '{/* Coluna 1 — placeholder 4 imagens (produção real injeta fotos) */}' com `magazine.items ... .slice(0, 4)` em MagazinePageRenderer.tsx:375-378; o componente é chamado sem a página em MagazinePageRenderer.tsx:86 (`<SectionPage magazine={magazine} title={page.sectionTitle ?? ''} />`); a página de seção nasce vazia em src/pages/magazine/pagination.ts:104 (`kind: 'section', sectionTitle: category, items: []`).

**Verificação**

src/pages/magazine/components/MagazinePageRenderer.tsx:374-378 — `SectionPage({magazine, title})` faz `(magazine.items ?? []).map(...).slice(0,4)` sobre a revista inteira; :381-390 desenha 4 divs com `background: color-mix(... var(--mag-category-color) ...)` e só sobrepõe `<img>` se `images[i]` existir; :86 chama `<SectionPage magazine={magazine} title={page.sectionTitle ?? ''} />` sem passar `page`; src/pages/magazine/pagination.ts:104 cria a página com `items: []`. Caminho alcançável: o bloco está dentro de `if (magazine.content?.groupByCategory)` (pagination.ts:94) e o editor também cria páginas 'section' (StructuredPagesEditor.tsx:102,150).

---

### K-06 — Link da revista com o nome do cliente no endereço está desligado esperando o DNS

| | |
|---|---|
| **Situação** | Não verificável daqui |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | infra |
| **Veredito** | DUVIDOSO |
| **Frente que achou** | Funcionalidade desligada por chave ou guarda |

**O que falta**

Falta o DNS. O formato 'cliente.promogifts.com.br/<código>' só liga com VITE_REVISTA_LINK_SUBDOMINIO=1, que não está definido em nenhum arquivo de ambiente do repositório; sem isso todo link enviado ao cliente sai como '<origem>/r/<código>'. O próprio comentário diz que só pode ligar depois que o curinga *.promogifts.com.br estiver na Vercel. É intencional e documentado, mas está pendente.

**Evidência**

src/services/magazineRecipientService.ts:36-47 ('VITE_REVISTA_LINK_SUBDOMINIO=1 liga o formato com o nome do cliente; sem isso o link é <origem>/r/<código>' e 'const subdomain = options.subdomain ?? import.meta.env.VITE_REVISTA_LINK_SUBDOMINIO === "1"'); .env.example comenta '# VITE_REVISTA_LINK_SUBDOMINIO=1' com a nota 'Só ligue (=1) depois que o DNS de promogifts.com.br estiver na Vercel'; .env.production não define a variável.

**Verificação**

As citações conferem: src/services/magazineRecipientService.ts:36-44 (comentário 'VITE_REVISTA_LINK_SUBDOMINIO=1 liga o formato com o nome do cliente; sem isso o link é <origem>/r/<código>' e 'const subdomain = options.subdomain ?? import.meta.env.VITE_REVISTA_LINK_SUBDOMINIO === "1"'); .env.example:74-76 comenta a variável com a nota do DNS curinga; .env.production não a define. Fora isso, a variável não aparece em nenhum outro arquivo do repo.

**Correção do verificador**

Mesmo problema do achado do Turnstile: o repositório prova apenas que a variável não está em .env.production/.env.example, não que ela esteja ausente em produção — variáveis VITE_ também podem vir do painel da Vercel, que não foi consultado. E, ao contrário dos outros itens, aqui NÃO falta implementação nenhuma: buildRecipientUrl já monta os dois formatos e aceita override por options.subdomain (linha 44). É um item de infra/DNS pendente e documentado, não funcionalidade incompleta — fora do escopo 'o que falta ser implementado'.

---

## Clientes e CRM

4 itens (+1 entre duplicata e refutado).

### D-09 — Quando a integração com o CRM falha, ninguém é avisado — 56% das devoluções do CRM deram erro e nenhum alerta saiu

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar 20261224120000_cron_crm_callback_alerts.sql (cria o job de cron e a chave em system_settings que fazem a edge crm-callback-alerts rodar). A função já está publicada há semanas, só não é chamada por ninguém.

**Evidência**

supabase/migrations/20261224120000_cron_crm_callback_alerts.sql:1-12 — medição no banco canônico: 111 eventos em crm_callback_events, 62 com result='error' (56%), nenhum job crm_callback_alerts em cron.job nem chave em system_settings; o SQL manual docs/sql/crm_callback_alerts_cron.sql nunca foi aplicado. Confirmação independente: inventario/estado/edges.json (gerado_em 2026-12-07) lista 'crm-callback-alerts' em sem_chamador. Migration sem recibo em supabase/MIGRATIONS_SYNC_LOG.md.

**Verificação**

supabase/migrations/20261224120000_cron_crm_callback_alerts.sql:1-14 registra os 111 eventos / 62 com result='error' e a ausência do job e da chave em system_settings; a migration está sem recibo e fora do ledger. docs/sql/crm_callback_alerts_cron.sql existe no repo (nunca aplicado). inventario/estado/edges.json (gerado_em 2026-12-07T18:52:26Z) lista 'crm-callback-alerts' em sem_chamador. Tentei refutar buscando o job no baseline: o único cron com 'crm_callback' em supabase/baseline/20261224200000_cron_jobs.json é purge_crm_callback_events_daily, não o de alerta.

---

### F-06 — Não dá para cadastrar nem editar cliente dentro do sistema — só consultar

| | |
|---|---|
| **Situação** | Planejado e nunca iniciado |
| **Severidade** | 🟡 média |
| **Esforço** | grande |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Fluxo de negócio pela metade |
| **Obs.** | **duplicata de TE-05** |

**O que falta**

Falta a tela de criar/editar cliente e contato. O servidor já aceita gravação no CRM e as funções de escrita existem no front, mas nenhuma tela as chama; a tela de clientes só tem busca e detalhe de leitura.

**Evidência**

src/lib/crm-db.ts:713 `export async function insertCrm`, :730 `updateCrm`, :749 `updateCrmByFilter`, :768 `deleteCrm` — grep por esses nomes em src/ (fora do próprio arquivo e de testes) não retorna nenhum chamador; `invokeCrmDb` só é usado em src/hooks/crm/useCrmCompanies.ts:91 (consulta). A edge suporta gravar: supabase/functions/crm-db-bridge/index.ts:995 `operation: z.enum(["select","search","insert","update","delete","batch"])` e :1059 `case "insert": response = await handleInsert(...)`. src/pages/clients/ClientsPage.tsx (245 linhas) não tem nenhum botão de novo/editar (grep por "Novo cliente|Criar|insert|update" sem resultado).

**Verificação**

src/lib/crm-db.ts:713 insertCrm, :730 updateCrm, :749 updateCrmByFilter, :768 deleteCrm (e :779 deleteCrmByFilter) — grep desses nomes em src/ fora do próprio arquivo e de testes não retorna nenhum chamador; invokeCrmDb só é usado em src/hooks/crm/useCrmCompanies.ts:91 com operation:'select'. A edge aceita gravar: supabase/functions/crm-db-bridge/index.ts:995 (enum com insert/update/delete/batch) e :1058-1060 (case 'insert'/'update'/'delete'). src/pages/clients/ClientsPage.tsx (245 linhas) só tem busca, histórico, refetch e navegação (:85, :209, :237) e src/pages/clients/ClientDetailPage.tsx não tem insert/update/Editar/Salvar (grep vazio).

**Correção do verificador**

Correto, com uma ressalva de contexto que muda a prioridade: o cadastro mestre de cliente é o CRM EXTERNO, acessado só pela ponte crm-db-bridge (AGENTS.md: 'CRM externo pgxfvjmuubtbowutlide: só via edge function crm-db-bridge'), então é plausível que criar/editar cliente seja, por decisão, no Bitrix/Champions. O achado objetivo e indiscutível é mais estreito: as 5 funções de escrita do CRM no front são código morto (nenhum chamador), e nenhuma tela de cliente grava — severidade baixa/media, não 'grande' até o dono decidir se quer cadastro aqui.

---

### TE-03 — Tela de Follow-ups deixa concluir, reabrir e excluir, mas não deixa criar lembrete — e ainda exibe o rótulo "Criado por você", que nunca aparece

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Mutation de criação (insert em `follow_up_reminders`) e botão "Novo follow-up" na tela. O hook só expõe `setCompleted` e `remove`; o tipo 'manual' já tem rótulo traduzido, mas nada no app grava um lembrete manual — só o cron cria.

**Evidência**

src/hooks/quotes/useFollowUpReminders.ts:128 comentário '/** Concluir, reabrir e excluir lembrete. Quem cria é o cron `quote-followup-reminders`. */' e o `useFollowUpReminderMutations` (linhas 129-164) devolve apenas `{ setCompleted, remove }`; linha 80 `case 'manual':` no `reminderTypeLabel` (teste src/hooks/quotes/__tests__/useFollowUpReminders.test.ts:109 espera 'Criado por você'). src/pages/quotes/FollowUpsPage.tsx usa só `setCompleted.mutate` (linhas 107 e 115) e `remove.mutate` (linha 125); não há nenhum botão de criação na página. Doc do próprio hook (linhas 9-11) afirma que 'ler, concluir, reabrir, criar e excluir é só de front'.

**Verificação**

src/hooks/quotes/useFollowUpReminders.ts:128 comentário 'Concluir, reabrir e excluir lembrete. Quem cria é o cron' e :164 `return { setCompleted, remove };` — sem mutation de insert. :80 `case 'manual':` → 'Criado por você' (teste em src/hooks/quotes/__tests__/useFollowUpReminders.test.ts:109). Único insert em follow_up_reminders em todo o repo é supabase/functions/quote-followup-reminders/index.ts:93 (cron). src/pages/quotes/FollowUpsPage.tsx usa setCompleted.mutate (107, 115), remove.mutate (125) e só tem mais um Button, o 'Atualizar' (180-188). Doc do hook nas linhas 9-11 afirma que criar 'é só de front'. Rota existe: src/routes/quote-routes.tsx:28 `/orcamentos/follow-ups`.

**Correção do verificador**

Nada a corrigir; achado exato. Único reparo de precisão: o tipo 'manual' nunca é gravado por ninguém (nem pelo cron, que grava só no_view/no_response em index.ts:61-93), então o rótulo é código inalcançável até existir a criação manual.

---

### TE-04 — Ficha do cliente mostra só 2 cartões: não dá para editar o cliente, nem ver os orçamentos nem o histórico de pedidos dele

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Na tela /clientes/:id faltam: lista de orçamentos do cliente, histórico de pedidos (o hook `useClientOrdersHistory` já existe e é usado só no BI) e qualquer ação de edição. O próprio código admite, em comentário, que o cartão 'Produtos mais comprados' está sempre vazio hoje porque nenhum pedido tem `client_id` preenchido.

**Evidência**

src/pages/clients/ClientDetailPage.tsx tem 106 linhas e renderiza apenas `ClientDetailHeader` (linha 49), `SalesAssistantCard` (linha 57) e o cartão 'Produtos mais comprados' (linhas 59-102). Comentário nas linhas 51-56: '`orders` tem 5 linhas e 0 com `client_id` (medido no canônico), então o card de baixo está sempre vazio hoje'. `useClientOrdersHistory` (src/hooks/bi/useClientOrdersHistory.ts) é consumido só por src/hooks/bi/useClientBI.ts:54, nunca pela ficha do cliente.

**Verificação**

src/pages/clients/ClientDetailPage.tsx tem 106 linhas e renderiza só ClientDetailHeader (:49), SalesAssistantCard (:57) e o card 'Produtos mais comprados' (:59-102); comentário em :51-56 confirma 'orders tem 5 linhas e 0 com client_id ... o card de baixo está sempre vazio hoje'. src/components/clients/ClientDetailHeader.tsx tem como única ação o botão 'Voltar' (:24-26) — nenhuma edição. SalesAssistantCard não consome useClientBI (usa useClientBrandSignals e useSalesAssistantCandidates, linhas 97-99), logo o histórico de pedidos não chega à ficha.

**Correção do verificador**

Correto quanto à ficha, mas a frase 'não dá para ver o histórico de pedidos dele' em nível de sistema é forte demais: o histórico 360° existe e está montado em outra tela — src/pages/bi/BusinessIntelligencePage.tsx:304 (ClientOverview360) e :312 (EnrichedOrdersTimeline), com clientId vindo da query string (:56), roteada em src/routes/tools-routes.tsx:88 `/ferramentas/bi`. O que falta é o link de /clientes/:id para essa visão (ou reaproveitar os componentes lá), não construir o histórico do zero. Isso reduz o esforço de 'médio' para 'pequeno' na parte de pedidos; editar cliente e listar orçamentos do cliente continuam inexistentes.

---

### TE-05 — Não existe em lugar nenhum do sistema a opção de cadastrar ou editar um cliente — só listar e buscar

| | |
|---|---|
| **Situação** | Planejado e nunca iniciado |
| **Severidade** | 🟡 média |
| **Esforço** | grande |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Cadastro/edição de cliente. A pasta de hooks do CRM não tem nenhuma mutation de empresa (só de ramo de atividade), e a tela de clientes só tem busca, histórico de busca e 'tentar novamente'.

**Evidência**

src/hooks/crm/ contém useCrmCompanies.ts, useClientTopProducts.ts e os de ramo de atividade; busca por `useMutation` nesses arquivos só acha ocorrências em useRamoAtividade.ts (linhas 73, 91, 109, 127) e useRamoAtividadeFilho.ts — nenhuma para empresas. src/pages/clients/ClientsPage.tsx (245 linhas) usa só `useCrmCompanies({ is_customer: true })` (linha 40) e `refetch()` (linha 209); não há botão 'Novo cliente' (busca por 'novo cliente/criar cliente/cadastrar cliente' em todo o src: 0 resultados).

**Verificação**

src/hooks/crm/ tem 8 arquivos e `useMutation` só aparece em useRamoAtividade.ts (73, 91, 109, 127) e useRamoAtividadeFilho.ts (80, 99, 117, 136) — nenhuma para empresa. src/hooks/crm/useCrmCompanies.ts usa só useQuery/useInfiniteQuery (:6) e table 'companies' apenas em leitura (:92). Os helpers de escrita do CRM existem em src/lib/crm-db.ts (insertCrm :713, updateCrm :731, deleteCrm :769) mas não são importados por nenhum arquivo do src. src/pages/clients/ClientsPage.tsx:40 usa useCrmCompanies({is_customer:true}) e :209 refetch(); busca case-insensitive por 'novo cliente|cadastrar cliente|criar cliente|createCompany' em todo o src: 0 resultados (o único hit de 'novo cliente' é um comentário em src/lib/personalization/validators.ts:350). O único formulário de CNPJ é o harness dev-only src/pages/dev/CnpjFormHarness.tsx, gated por import.meta.env.DEV em public-routes.tsx:33-35.

**Correção do verificador**

Achado exato. Vale registrar o detalhe que reduz o esforço: a infraestrutura de escrita já existe (insertCrm/updateCrm em src/lib/crm-db.ts via edge function crm-db-bridge); falta o hook de empresa e a UI, não o caminho até o banco.

---

## Pedidos

3 itens.

### F-07 — Pedido tem tela de detalhe, mas não tem lista, nem menu, nem como andar o status

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | 🟡 média |
| **Esforço** | grande |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Fluxo de negócio pela metade |

**O que falta**

Falta a rota de listagem /pedidos, o item de menu e qualquer ação de mudar o status do pedido. Só existe /pedidos/:id, alcançável apenas pelo selo dentro de um orçamento já convertido; os status de produção/envio/entrega existem só como texto.

**Evidência**

src/routes/quote-routes.tsx:51 `<Route path="/pedidos/:id" element={<OrderViewPage />} />` é a única rota (grep por '/pedidos' em src/ só acha esse arquivo e src/components/quotes/QuoteConvertToOrderButton.tsx:45 e :106, ambos navegando para /pedidos/<id>). src/pages/orders/OrderViewPage.tsx:13-21 define ORDER_STATUS_LABEL com 'in_production', 'shipped', 'delivered' e :25 documenta a tela como "Leitura do pedido"; não há escrita. Grep por "Pedidos" em src/config e src/components/layout não retorna nada.

**Verificação**

src/routes/quote-routes.tsx:51 é a única rota de pedido; o grep de '/pedidos' em src/ retorna só essa rota, src/lib/rbac/route-matrix.ts:119 e src/components/quotes/QuoteConvertToOrderButton.tsx:45 e :106. src/pages/orders/OrderViewPage.tsx:13-21 define ORDER_STATUS_LABEL com in_production/shipped/delivered e :25 documenta 'Leitura do pedido gerado a partir de um orçamento aprovado' — não há escrita. Grep de 'Pedido' em src/components/layout/SidebarReorganized.tsx não retorna nada (sem item de menu).

**Correção do verificador**

Faltou o motivo, que muda a leitura: criar pedido foi desligado de propósito (QuoteConvertToOrderButton.tsx:55-57 — 'pedido é criado no Promo Champions', isChampionsOwnedQuoteStatus('converted') sempre true), e o único acesso a /pedidos/:id hoje é o selo de um pedido JÁ existente (QuoteConvertToOrderButton.tsx:42-52), porque o botão de converter nunca renderiza. Logo não é uma feature pela metade por esquecimento: é uma tela de leitura residual de um fluxo que mudou de dono. Severidade baixa/media enquanto o pedido viver no Champions.

---

### TE-07 — O botão "Converter em pedido" do orçamento está desligado por um atalho fixo no código: metade do arquivo nunca executa

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |

**O que falta**

Decidir o destino do código: a verificação usa um valor constante ('converted'), que é sempre verdadeiro, então o `return` antecipado mata as linhas 59-114 (permissão, botão e diálogo de confirmação). É a decisão do dono de 13/12/2026 (pedido nasce no Promo Champions), mas o código ficou como trecho inalcançável, sem aviso de que é intencional no ponto de uso.

**Evidência**

src/components/quotes/QuoteConvertToOrderButton.tsx:57 `if (isChampionsOwnedQuoteStatus('converted')) return <QuoteChampionsOwnershipNotice />;` com src/lib/quotes/champions-ownership.ts:48-50 retornando true para 'converted'; as linhas 59-114 (canConvertQuote, <Button data-testid="quote-convert-to-order">, ConfirmDialog) estão abaixo desse return. O mesmo padrão em src/components/quotes/QuoteApprovalLinkButton.tsx:50 (`isChampionsOwnedQuoteStatus('approved')`) mata o `generateLink` das linhas 52-95.

**Verificação**

src/components/quotes/QuoteConvertToOrderButton.tsx:57 `if (isChampionsOwnedQuoteStatus('converted')) return <QuoteChampionsOwnershipNotice />;` com argumento literal, e src/lib/quotes/champions-ownership.ts:48-50 retorna true para 'converted' — o return é incondicional, deixando as linhas 59-114 (canConvertQuote :60, `<Button data-testid="quote-convert-to-order">` :74-87, ConfirmDialog :88-112) inalcançáveis. Mesmo padrão em src/components/quotes/QuoteApprovalLinkButton.tsx:50, que mata generateLink (:52-98).

**Correção do verificador**

A parte factual está certa, mas a afirmação 'sem aviso de que é intencional no ponto de uso' é FALSA: há comentário exatamente acima de cada return — QuoteConvertToOrderButton.tsx:55-56 ('Decisão do dono (13/12/2026): pedido é criado no Promo Champions. O botão abaixo fica desligado') e QuoteApprovalLinkButton.tsx:49-50 ('aprovação por clique desligada — vale só por e-mail corporativo (RN-24)'), além do cabeçalho de src/lib/quotes/champions-ownership.ts:1-13, que declara explicitamente 'As telas e funções antigas continuam no código, desligadas por este módulo'. Ou seja: é código morto assumido e documentado, e o banco acompanha (migration 20261224190000:216 revoga convert_quote_to_order). O que resta é decisão de limpeza, não defeito.

---

### D-16 — Recibo de entrega: o balde de arquivos existe no banco e nenhuma linha de código do sistema usa

| | |
|---|---|
| **Situação** | Regra de negócio indefinida (decisão sua) |
| **Severidade** | ⚪ baixa |
| **Esforço** | medio |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Decidir se a funcionalidade ainda é desejada e, se for, construí-la (upload, leitura e permissão). Hoje é infraestrutura parada: existe no banco, não existe no produto.

**Evidência**

grep 'recibos-entrega' em src/ e supabase/functions/ = 0 ocorrências. Pendência declarada em docs/pendencias/_p1-revalidado-2026-12-02.md (2026-12-02, commit 0a14793), domínio banco-migrations-rls, item #30 ('a infraestrutura existe no banco e nao ha UMA linha de codigo'), e repetida no domínio auth-rbac-seguranca.

**Verificação**

grep 'recibos-entrega' em todo o repo (excluindo node_modules/.git/graphify-out) só acha supabase/MIGRATIONS_SYNC_LOG.md:2934 e três migrations (20260522020100:7, 20261202143000 e 20260522021743) — 0 ocorrências em src/ e em supabase/functions/. supabase/migrations/20261202143000_fix_recibos_entrega_storage_policies.sql:9-10 registra o bucket privado em produção com 0 objetos, e :23 diz explicitamente que o grep em src/ e supabase/functions/ não acha nada.

**Correção do verificador**

Severidade baixa está certa, mas vale registrar que essa migration (20261202143000) TEM recibo e foi aplicada em 04/12 — ou seja, a infraestrutura parada já recebeu manutenção de segurança, o que reforça a necessidade da decisão de negócio.

---

## Dados e banco

3 itens.

### D-01 — 18 mudanças de banco já aprovadas estão na main mas nunca foram aplicadas em produção — o recurso existe no código e não funciona para o usuário

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | medio |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Rodar o workflow db-apply-migration.yml (um a um, na ordem de versão) para as 18 migrations e registrar o recibo. Enquanto isso não acontece, cada funcionalidade que depende delas está morta em produção, mesmo tendo passado por PR e deploy do front.

**Evidência**

supabase/baseline/20261224200000_ledger_versions.json (gerado 2026-12-13T19:46Z, 3.358 versões aplicadas) × 3.409 arquivos em supabase/migrations/ e supabase/MIGRATIONS_SYNC_LOG.md: 18 arquivos sem entrada no ledger e sem recibo — 20261101150000_fix_sb0003_fn_get_rupture_alerts.sql, 20261213130000_kit_fit_parity_packing_efficiency.sql, 20261213140000_spot_customization_weekly_sync.sql, 20261213150000_spot_catalog_daily_sync.sql, 20261223110000_art_files_leitura_por_dono.sql, 20261223140000_webhook_quote_event_trigger.sql, 20261223150000_revista_link_por_cliente.sql, 20261224231000_webhooks_quote_order_discount.sql, 20261223160000_consent_logs_lgpd.sql, 20261223170000_cron_spot_customization_promote.sql, 20261223190000_kit_colaborador_ve_e_edita.sql, 20261223200000_revoke_anon_composicoes_produto.sql, 20261224100000_kit_collaborator_access.sql, 20261224120000_cron_crm_callback_alerts.sql, 20261224130000_cron_spot_removed_sweep.sql, 20261224160000_corrige_tautologia_rls_atributos.sql, 20261224170000_ci_vitality_monitor.sql, 20260611124000_fn_dryrun_standardize_supplier_real_rollback.sql. Documento de origem: docs/auditoria-migrations-sem-recibo-2026-12-12.md (2026-12-12, commit 0a14793) — ele contava 71 sem recibo; hoje sobraram 18, as mais novas.

**Verificação**

Conferi os 18 arquivos um a um: todos existem em supabase/migrations/, nenhum tem entrada em supabase/baseline/20261224200000_ledger_versions.json e nenhum tem recibo em supabase/MIGRATIONS_SYNC_LOG.md. Ledger = 3358 versões (campo versions, generated_at 2026-12-13T19:46:55Z); supabase/migrations tem 3409 arquivos. docs/auditoria-migrations-sem-recibo-2026-12-12.md:11 confirma as 71 anteriores.

**Correção do verificador**

São 18 ARQUIVOS mas 17 versões distintas — 20261223150000 tem dois arquivos (revista_link_por_cliente e webhooks_quote_order_discount), colisão de versão. Além disso, 52 versões do repo estão fora do ledger, não 18: 35 delas TÊM recibo (aplicadas depois do snapshot). Como o ledger foi gerado em 13/12, para as migrations datadas de 13/12 em diante a ausência no ledger não prova nada — a prova é só a ausência de recibo. E nem todos os 18 são 'funcionalidade morta para o usuário': 20261224170000_ci_vitality_monitor, 20261223200000_revoke_anon_composicoes_produto e 20260611124000_fn_dryrun_standardize_supplier_real_rollback são governança/interno.

---

### E-08 — Sobra uma função já desativada ocupando lugar na lista (devolve erro 410 para qualquer chamada)

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | DUVIDOSO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |

**O que falta**

`mcp-query` foi descomissionada em 2026-09-05 por ser vetor de ataque (SQL arbitrário, sem JWT, CORS aberto). O código virou uma lápide que responde 410 Gone. O próprio arquivo diz que a função pode ser apagada pelo painel. Falta concluir a remoção (apagar a função no Supabase e a pasta no repositório) para o inventário de ~116 funções parar de contar uma que não faz nada.

**Evidência**

supabase/functions/mcp-query/index.ts:2-8 — `* mcp-query — DESCOMISSIONADA em 2026-09-05 (audit r3)` / `* Esta versão retorna 410 Gone para todas as requisições.` / `* A função pode ser deletada pelo Supabase Dashboard.` Manifest: supabase/functions/_shared/edge-authz-manifest.ts:173 — `rationale: "DESCOMISSIONADA 2026-09-05 — tombstone que devolve 410 Gone"`.

**Verificação**

Os fatos conferem: supabase/functions/mcp-query/index.ts:1-8 traz `mcp-query — DESCOMISSIONADA em 2026-09-05 (audit r3)`, `Esta versão retorna 410 Gone para todas as requisições.`, `A função pode ser deletada pelo Supabase Dashboard.`, e :16-19 devolve status 410; edge-authz-manifest.ts:173 confirma o rationale do tombstone. `grep -rn "mcp-query" src/` → 0 resultados. Mas isso NÃO é funcionalidade incompleta, quebrada ou não ligada — é o resultado deliberado e concluído de uma remoção de segurança (verify_jwt=false + SQL arbitrário + CORS *), com 0 invocações em 24h antes da desativação. O tombstone é um padrão defensivo válido: apagar a pasta faria a rota responder 404 e liberaria o nome para reuso, enquanto o 410 informa o chamador antigo.

**Correção do verificador**

Reclassificar como dívida técnica/limpeza opcional, fora do escopo 'o que falta ser implementado'. Nada falta ser implementado aqui: a função foi descomissionada de propósito e está cumprindo o papel pretendido. Se o dono quiser apagar, é uma linha de limpeza (pasta + entrada no manifest + deleção no painel), sem ganho funcional — e só depois de confirmar que nenhum cliente externo ainda bate no endpoint.

---

### T-05 — Função utilitária ainda aponta para a ponte de banco desativada (410) e não é chamada por ninguém

| | |
|---|---|
| **Situação** | Iniciado e abandonado |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência marcada no próprio código |

**O que falta**

`invokeWithRetry` em src/lib/external-db/invoke.ts chama a edge `external-db-bridge`, que foi descomissionada e responde 410 Gone para tudo. A função está exportada mas nenhum código de produção a usa (só comentários citando o 'invokeWithRetry legado'). Falta remover esse caminho morto para ninguém religar por engano; não há impacto para o usuário hoje.

**Evidência**

src/lib/external-db/invoke.ts:195 `export async function invokeWithRetry(`; linha 286 `invokeEdge('external-db-bridge', {`; linha 320 'external-db-bridge foi descontinuada (410 Gone). Migrar para REST nativo /rest/v1/.'. A edge responde 410 fixo: supabase/functions/external-db-bridge/index.ts:2 '// DECOMMISSIONED — returns 410 Gone for all requests.' e linha 33 `status: 410`. Grep 'invokeWithRetry' em src/ fora de testes: só a definição e 2 comentários (src/hooks/mockup/mockupGeneratorModel.ts:169, src/hooks/intelligence/useExternalDatabase.ts:124).

**Verificação**

src/lib/external-db/invoke.ts:195 `export async function invokeWithRetry(`; :286 `invokeEdge('external-db-bridge', {`; :320 mensagem 'external-db-bridge foi descontinuada (410 Gone)'. A edge responde 410 fixo: supabase/functions/external-db-bridge/index.ts:2 ('DECOMMISSIONED — returns 410 Gone for all requests.') e :34 `status: 410`. Grep 'invokeWithRetry' em src/: definição + 2 comentários (useExternalDatabase.ts:124, mockupGeneratorModel.ts:169) + 1 arquivo de teste.

**Correção do verificador**

Complemento: além de não ter chamador, o caminho está duplamente morto — invoke.ts:255-267 retorna `KillSwitchActiveError` antes de qualquer fetch quando o kill-switch `edge_external_db_bridge` está desligado (ele está, desde a Fase 4B/2026-06-01, conforme supabase/functions/external-db-bridge/index.ts:4-5), então a requisição nem chega aos 410. Há também cobertura de teste (src/lib/external-db/__tests__/invoke.platform-failure.test.ts:27,41,63,76,82) a remover junto.

---

## Mockup e IA

3 itens.

### E-03 — A tela que configura os textos de IA por categoria não tem nenhum botão que mande a IA escrever — quem escreve é um robô de fora (n8n)

| | |
|---|---|
| **Situação** | Regra de negócio indefinida (decisão sua) |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | decisao de negocio (manter a geração no n8n ou trazê-la para dentro do app; há custo de IA por clique) |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |

**O que falta**

A edge `word-magic` (438 linhas) gera o texto comercial de um produto com IA: recebe `product_id` + `force_regenerate`, lê a configuração de copywriting da categoria (personas, ocasiões, CTA, storytelling), chama a DeepSeek e grava o resultado. O manifest a classifica como `authenticated`, ou seja, feita para o usuário logado chamar pela interface. Nenhum arquivo de src/ a chama. O formulário de administração que alimenta essa configuração existe (CategoryCopywritingForm/CategoryConfigManager) e o produto exibe o texto de IA quando o modo global está ligado, mas o único caminho de geração é externo. Falta: o botão 'gerar/regerar texto de IA' no produto (ou em lote) e o 'pré-visualizar' no formulário de categoria.

**Evidência**

supabase/functions/word-magic/index.ts:26-29 — `const RequestSchema = z.object({ product_id: ..., force_regenerate: z.boolean().optional().default(false) })`. Intenção: supabase/functions/_shared/edge-authz-manifest.ts:188 — `"word-magic": { category: "authenticated", rationale: "Geração de copy via IA — authenticateRequest (JWT obrigatório)" }`. O hook da UI declara que não gera: src/hooks/word-magic/useWordMagic.ts:6 — `* Sem geração on-demand — textos vêm do banco (gerados pelo n8n).` Configuração sem produtor interno: src/hooks/admin/useCategoryCopywriting.ts:4 — `É o que a edge function 'word-magic' lê`.

**Verificação**

supabase/functions/word-magic/index.ts:26-29 confirma `RequestSchema = z.object({ product_id: uuid, force_regenerate: boolean().optional().default(false) })` e o arquivo tem 438 linhas (`wc -l`). edge-authz-manifest.ts:188 confirma `category: "authenticated"`. src/hooks/word-magic/useWordMagic.ts:6 diz literalmente `Sem geração on-demand — textos vêm do banco (gerados pelo n8n)`. Busquei ativamente o chamador: `grep -rn "invoke(" src/ | grep -i "word\|magic"` → 0 resultados; e nenhuma outra edge function a chama (`grep -rln word-magic supabase/functions/` → só o manifest, o cors-snapshot, a própria função e seu teste). Também não há `cron.schedule` para ela em supabase/migrations/.

**Correção do verificador**

Nenhuma correção — o achado está certo e bem descrito. Reforço de evidência: além de não haver chamada em src/, não existe cron nem chamada de outra edge, então o único acionador possível é mesmo externo (n8n).

---

### K-04 — Créditos do gerador de mockup: saldo, limites e extrato existem, mas nada é cobrado nem bloqueado

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | grande |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Funcionalidade desligada por chave ou guarda |

**O que falta**

Falta o consumo. Existe painel de saldo, ajuste manual, limite diário/mensal, extrato e reset agendado, mas nenhum ponto do fluxo de geração lê o saldo, verifica o limite ou debita crédito — o limite configurado pelo admin não impede ninguém de gerar. A própria tela admite: 'a cobrança segue desligada'. Falta implementar a verificação e o débito no servidor (a geração roda em edge function; checagem só no cliente seria contornável).

**Evidência**

src/components/admin/mockup-creditos/MockupCreditosPanel.tsx:195-196 ('o custo estimado só existe desde que cada mockup gerado passou a abrir um job — a cobrança segue desligada'); src/hooks/admin/useMockupCreditos.ts:264 ('Limites de gasto. Zero significa sem teto — a cobranca ignora o limite') e 258-275 (fn_admin_mockup_credits_definir_limites só grava). O grep por credit/saldo/limit em src/hooks/mockup/mockupGenerationService.ts e src/hooks/mockup/useMockupGenerator.ts só retorna limites de paginação e de tamanho de logo; em supabase/functions/generate-mockup/ não há nenhuma ocorrência de credito/saldo (o limits.ts de lá é tamanho de payload: MAX_BODY_BYTES).

**Verificação**

O efeito final está certo: nada é cobrado nem bloqueado. Mas o diagnóstico 'falta implementar a verificação e o débito no servidor' está REFUTADO. supabase/migrations/20261209171000_mockup_job_e_credito_porta_de_entrada.sql:112-177 define public.charge_mockup_credits_for_job(), que ao job entrar em 'processing' garante a conta, valida balance, valida daily_limit E monthly_limit (RAISE EXCEPTION em cada um), debita mockup_credits e grava mockup_credit_transactions. O débito e os limites existem, server-side e completos.

**Correção do verificador**

A causa raiz é outra: o job nunca sai de 'pending'. O trigger trg_gm_ensure_job (mesma migration, linhas 182-262) insere o mockup_generation_jobs com status 'pending' fixo (linha ~238), e charge_mockup_credits_for_job só dispara na transição para 'processing' (linha 126). Nenhum ponto do app ou das edges promove o job: grep de 'mockup_generation_jobs' em src/ só acha a leitura do painel (src/hooks/admin/useMockupCreditos.ts:107) e os types.ts; nenhuma edge em supabase/functions/ toca a tabela. Logo o que falta é a transição de estado (pending → processing) na geração — não a verificação nem o débito, que já estão escritos. Isso bate com o texto da própria tela (src/components/admin/mockup-creditos/MockupCreditosPanel.tsx:195-196, 'a cobrança segue desligada') e justifica rebaixar o esforço de 'grande' para médio.

---

### H-07 — O assistente de layout "Matheus" se anuncia como "Em desenvolvimento" embora já funcione

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Interação de tela sem efeito |

**O que falta**

O subtítulo fixo passa ao usuário a impressão de que o recurso não está pronto, enquanto o chat já envia a pergunta para o serviço de IA e devolve resposta. Falta trocar o texto (ou assumir o rótulo "Beta" que já está ao lado).

**Evidência**

src/components/ai/AIMockupAssistant.tsx:227 `<p className="truncate text-xs text-muted-foreground">Em desenvolvimento</p>`; o envio real existe em :115 `void invokeEdge<{ answer?: string }>('mockup-assistant', {` acionado por `handleSend` (:145) no submit do formulário (:324-326)

**Verificação**

src/components/ai/AIMockupAssistant.tsx:227 `<p className="truncate text-xs text-muted-foreground">Em desenvolvimento</p>`, com o Badge "Beta" logo ao lado em :230-232. O envio real existe: :115 `void invokeEdge<{ answer?: string }>('mockup-assistant', {` dentro de `postAiReply`, chamado por `handleSend` (:144-149) no submit do formulário (:324-327). A edge existe no repo: `supabase/functions/mockup-assistant`. Componente é usado em produção por src/pages/mockups/MockupGenerator.tsx:556.

---

## Infra, CI e configuração

3 itens.

### D-13 — A rede de proteção dos 12 testes críticos (catálogo fora do ar, checkout bloqueado, admin fora do ar) continua desligada

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Criar a faixa de erro global de verdade (o seletor app-error-banner não existe no app) e corrigir 3 rotas que os testes visitam e que não existem mais. Enquanto isso, nenhum desses cenários é testado e uma quebra desse tipo chega ao usuário sem aviso.

**Evidência**

e2e/fixtures/selectors.ts:391 define errorBanner: TID('app-error-banner'), e 'app-error-banner' tem 0 ocorrências em src/. 12 test.skip incondicionais: e2e/flows/p0/02-catalog-degraded.spec.ts (3), 03-quote-blocked.spec.ts (2), 04-checkout-blocked.spec.ts (3), 05-admin-down.spec.ts (4). Rotas mortas usadas pelos specs: 02-catalog-degraded.spec.ts:12 vai para /catalogo (hoje é /produtos, src/routes/product-routes.tsx:26), 03-quote-blocked.spec.ts:42 vai para /orcamento-publico/INVALID_TOKEN (hoje é /aprovar/:token, src/routes/public-routes.tsx:63) e 05-admin-down.spec.ts:12 vai para /admin/diagnostico (hoje é /admin/diagnosticos, src/routes/admin-routes.tsx:181). Além disso 3 testes são casca vazia: expect(true).toBe(true) em 04-checkout-blocked.spec.ts:18,22 e 05-admin-down.spec.ts:29. Pendência P0 #63 de docs/pendencias/_achados-2026-12-02.md (2026-12-02): eram 15 specs e 4 cascas, hoje 12 e 3.

**Verificação**

e2e/fixtures/selectors.ts:391 define errorBanner: TID("app-error-banner") e 'app-error-banner' tem 0 ocorrências em src/. test.skip: 3+2+3+4 = 12, nos 4 specs citados. Rotas mortas conferidas: 02-catalog-degraded.spec.ts:12 vai a /catalogo (não existe em src/routes/ — hoje é /produtos, product-routes.tsx:26); 03-quote-blocked.spec.ts:42 vai a /orcamento-publico/INVALID_TOKEN (0 ocorrências em src/routes/ — hoje /aprovar/:token, public-routes.tsx:63); 05-admin-down.spec.ts:12 vai a /admin/diagnostico (hoje /admin/diagnosticos, admin-routes.tsx:181). Cascas vazias com expect(true).toBe(true) em 04-checkout-blocked.spec.ts:18 e :22 e em 05-admin-down.spec.ts:29.

---

### D-15 — Testes automatizados rodam contra o banco de produção quando o disparo é por push ou manual

| | |
|---|---|
| **Situação** | Não verificável daqui |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | infra |
| **Veredito** | DUVIDOSO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Trocar o apontamento para um projeto de staging e falhar o job quando ele faltar. É a origem das contas de teste criadas em produção. Em pull request não há risco (usa chave anônima e autenticação simulada, por decisão registrada).

**Evidência**

grep da URL do projeto canônico em .github/workflows/: e2e-quotes.yml:182 e :374 definem SUPABASE_URL fixo para o banco de produção, e :288 tem o passo que exige esse apontamento. Pendência P0 #40 de docs/pendencias/_ordem.md (2026-12-02, commit 0a14793), onde eram 24 ocorrências em 16 workflows — hoje são 8 em 4 arquivos (deploy-gates.yml:812, uptime-monitor.yml:29,32,36 e supabase-security-gate.yml:12 são usos legítimos de monitoramento).

**Verificação**

A contagem bate (8 ocorrências de https://doufsxqlfjyuvxuezpln.supabase.co em 4 arquivos: e2e-quotes.yml:182/288/374, deploy-gates.yml:812, uptime-monitor.yml:29/32/36, supabase-security-gate.yml:12). Mas o bloco `on:` de .github/workflows/e2e-quotes.yml:12-32 tem APENAS workflow_dispatch — não há push, nem pull_request, nem schedule. Logo 'quando o disparo é por push' é falso, e a ressalva 'em pull request não há risco' descreve um gatilho inexistente.

**Correção do verificador**

O apontamento ao banco canônico no e2e-quotes.yml é manual e deliberado: :288 é uma GUARDA que FALHA o job se VITE_SUPABASE_URL não for o canônico, e :182/:374 são jobs de limpeza ('Limpar resíduos E2E anteriores' / 'Remover fixtures criadas pela rodada'), com o comentário de decisão em :13 ('E2E fora dos PRs (14/11): os PRs apontavam o E2E para o Supabase de produção e sobrecarregavam o banco'). A atribuição 'é a origem das contas de teste criadas em produção' não foi verificada por mim. O que resta é uma proposta de melhoria (staging) sobre um comportamento intencional, não uma funcionalidade quebrada.

---

### K-01 — Painel de feature flags é um botão sem fio: 9 das 13 chaves não são lidas por nenhuma tela

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Funcionalidade desligada por chave ou guarda |

**O que falta**

Falta ligar (ou remover) as flags declaradas que nenhum código consulta: mfa, custom_kits_v2, e2e_tests, crm_bridge_enabled, magazineModule, presentation_mode, voice_commands, advanced_analytics e ai_recommendations. Mudar qualquer uma delas (inclusive por setFeatureFlag no console) não muda nada no sistema. O caso mais grave é crm_bridge_enabled: o próprio comentário promete que desligá-la coloca o CRM em 'modo degradado' (feature-flags.ts:16-28, 113-119), mas não existe nenhum ponto do código que a leia — o modo degradado não existe. Idem magazineModule, que não protege a rota /magazine.

**Evidência**

src/lib/feature-flags.ts:79-153 declara 13 flags no FLAG_REGISTRY; o grep de isFeatureEnabled em src/ só retorna 4 chaves em uso: useEmaRupture (src/hooks/stock/useRuptureAlerts.ts:63, src/hooks/stock/useSupplierRiskBreakdown.ts:32, src/components/inventory/risk/RupturePanelEma.tsx:129, src/components/inventory/VariantStockTable.tsx:351), supplierReliability (src/components/inventory/StockDashboard.tsx:125), useColorSwatchesV2 (src/components/products/ProductCard.tsx:217, ProductListItem.tsx:172, table-view/ProductTableRow.tsx:140) e magic_up (src/pages/tools/MagicUp.tsx:189). As outras 9 só aparecem na própria feature-flags.ts.

**Verificação**

src/lib/feature-flags.ts:79-153 declara 13 flags; grep de isFeatureEnabled em src/ retorna só useEmaRupture (src/hooks/stock/useRuptureAlerts.ts:63, src/hooks/stock/useSupplierRiskBreakdown.ts:32, src/components/inventory/risk/RupturePanelEma.tsx:129, src/components/inventory/VariantStockTable.tsx:351), supplierReliability (src/components/inventory/StockDashboard.tsx:125), useColorSwatchesV2 (ProductCard.tsx:217, ProductListItem.tsx:172, table-view/ProductTableRow.tsx:140) e magic_up (src/pages/tools/MagicUp.tsx:189). As outras 9 só aparecem na própria feature-flags.ts. Confirmei também que /magazine não é protegida por flag: src/routes/lazy-pages.ts:236-254 e src/routes/public-routes.tsx:65 registram as rotas sem nenhuma checagem de magazineModule, e não há isFeatureEnabled('crm_bridge_enabled') em lugar nenhum.

**Correção do verificador**

O título está errado em dois pontos. (1) NÃO existe painel de feature flags: getAllFlags() (feature-flags.ts:194) e getFlagRegistry() (feature-flags.ts:205, comentada 'Get flag metadata for admin UI') não são importadas por nenhum arquivo de src/ — são exports mortos. Logo não há 'botão' nem tela de admin; as 13 flags só mudam por edição de código, por setFeatureFlag em runtime ou por localStorage ff_<flag> em DEV (feature-flags.ts:178-181). (2) 'ai_recommendations' não deixa a funcionalidade sem governança: existe kill-switch real server-side 'edge_ai_recommendations' (supabase/functions/ai-recommendations/index.ts:35 com assertSwitchEnabled, criado em supabase/migrations/20260525200103_corrections_kill_switches.sql:8). O que é inerte é só a flag client-side homônima. Versão correta: 9 das 13 flags declaradas são inertes (nenhum consumidor), e os dois helpers previstos para o painel de admin também nunca foram ligados — o painel nunca foi construído.

---

## Frete

2 itens (+3 entre duplicata e refutado).

### F-04 — A cotação de frete não volta para o orçamento — o vendedor digita o valor do frete na mão

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | medio |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Fluxo de negócio pela metade |

**O que falta**

Falta ligar a cotação ao orçamento: o painel que cota com a transportadora só está no simulador e não tem nenhum retorno (não existe onSelect/aplicar), então a opção escolhida não vira shipping_cost do orçamento. No orçamento só há o cálculo de volumes, que não produz preço.

**Evidência**

src/components/freight-plan/FreightQuotePanel.tsx é montado apenas em src/pages/freight/FreightSimulatorPage.tsx:381 `<FreightQuotePanel plan={plan} />`; suas props são só `{ plan }` (FreightQuotePanel.tsx:21-24) e o arquivo inteiro (251 linhas) não tem onSelect/onApply (grep sem resultado). No builder entra apenas src/pages/quotes/QuoteBuilderPage.tsx:602 `<FreightPlanCard ...>` (plano de volumes) e o custo vem do campo manual em src/hooks/quotes/useQuoteBuilderState.ts:794 `shipping_cost: shippingType === 'fob_pre' ? shippingCost || 0 : 0`. O cabeçalho de src/hooks/freight/useFreightQuote.ts:2 já prometia "cotação de frete do simulador e do orçamento".

**Verificação**

src/components/freight-plan/FreightQuotePanel.tsx:21-24 tem props só { plan }, o arquivo tem 251 linhas e não há onSelect/onApply/shipping_cost (grep vazio); é montado apenas em src/pages/freight/FreightSimulatorPage.tsx:381. No builder entra só FreightPlanCard (src/pages/quotes/QuoteBuilderPage.tsx:602) e o custo vem do campo manual em QuoteBuilderPage.tsx:584 (s.shippingCost), gravado em src/hooks/quotes/useQuoteBuilderState.ts:794. quoteFreight só é chamado em FreightQuotePanel.tsx:74; setShippingCost nunca recebe valor de cotação (só 0 em useQuoteBuilderState.ts:934 e useQuoteDeliveryHandlers.ts:54, ou rascunho/quote salvo).

**Correção do verificador**

Descrição correta. Preciso só nos números: o mount do FreightPlanCard é QuoteBuilderPage.tsx:602 e o campo manual do frete é QuoteBuilderPage.tsx:584; o cabeçalho que promete 'cotação do simulador e do orçamento' é src/hooks/freight/useFreightQuote.ts:2.

---

### F-05 — No simulador de frete o CEP de destino digitado não é usado na cotação

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Fluxo de negócio pela metade |
| **Obs.** | **duplicata de H-01** |

**O que falta**

Falta passar o CEP digitado para a cotação. O estado `cep` só serve para validar o formato e mostrar um aviso antigo ("Cotação: disponível em breve"); o painel de cotação logo abaixo pede origem e destino de novo.

**Evidência**

src/pages/freight/FreightSimulatorPage.tsx:115-116 `const [cep, setCep] = useState('')` — o grep de `cep` nesse arquivo só encontra as linhas 115, 116, 345-353 (o input) e 363-366 (a dica); nada repassa o valor. A dica em :364-366 diz "Cotação: disponível em breve." embora o `<FreightQuotePanel>` já esteja montado em :381, e o cabeçalho do arquivo (:7) ainda descreve a fase antiga.

**Verificação**

src/pages/freight/FreightSimulatorPage.tsx:115-116 declara cep/cepInvalid; o grep de 'cep' nesse arquivo só retorna 48 (maskCep), 115, 116, 345-353 (o Input) e 363-366 (a dica). A dica em :365 diz literalmente 'Cotação: disponível em breve.' embora <FreightQuotePanel plan={plan} /> já esteja montado em :381, e o cabeçalho :6-7 ainda descreve a fase antiga ('nesta fase só exibe Cotação: disponível em breve').

**Correção do verificador**

Vale explicitar por que é problema de UX real e não só texto velho: o FreightQuotePanel tem os próprios campos de CEP e valor (FreightQuotePanel.tsx:26 CEP_RE, formatCep/parseValor), então o usuário digita o CEP duas vezes na mesma tela e o primeiro campo não serve para nada além da máscara/validação.

---

### H-01 — No Simulador de Frete, o CEP digitado no topo da tela não serve para nada e o aviso diz que cotação "ainda vem" — mas ela já existe logo abaixo

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Interação de tela sem efeito |

**O que falta**

O campo "CEP de destino" da página só valida o formato e some: o valor nunca é passado para o painel de cotação, que pede origem e destino de novo. Falta ligar o CEP da página ao painel (ou remover o campo) e apagar a frase "Cotação: disponível em breve", que ficou desatualizada depois que a cotação foi implementada.

**Evidência**

src/pages/freight/FreightSimulatorPage.tsx:115 `const [cep, setCep] = useState('')` e :350-353 `<Input id="simulator-cep" value={cep} onChange={...}>`; a única outra menção a `cep` no arquivo é a validação (:116) e o texto :364 "Cotação: disponível em breve.". O painel real tem o próprio estado: src/components/freight-plan/FreightQuotePanel.tsx:61-63 `const [origem, setOrigem] = useState(''); const [destino, setDestino] = useState('');`

**Verificação**

src/pages/freight/FreightSimulatorPage.tsx:115 `const [cep, setCep] = useState('')`; grep de `cep` no arquivo retorna só :37 regex, :48 maskCep, :116 validação, :345-364 o input/mensagens — nenhum consumo. src/pages/freight/FreightSimulatorPage.tsx:381 `<FreightQuotePanel plan={plan} />` recebe só `plan`, e src/components/freight-plan/FreightQuotePanel.tsx:61-62 tem o próprio `origem`/`destino`, exigidos em :67 `CEP_RE.test(origem) && CEP_RE.test(destino)`. O texto :364-366 "Cotação: disponível em breve." existe mesmo.

**Correção do verificador**

Precisão: o aviso "Cotação: disponível em breve." só aparece quando o CEP está preenchido e válido (condição :363 `!cepInvalid && cep.length > 0`), logo acima do painel de cotação real (:381) que já funciona e pede origem+destino de novo.

---

### K-03 — Simulador de frete: o campo "CEP de destino" do topo não é usado por nada e avisa que a cotação não existe — mas a cotação está logo abaixo e funciona

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Funcionalidade desligada por chave ou guarda |
| **Obs.** | **duplicata de H-01** |

**O que falta**

Falta ligar o campo ao motor de cotação (ou removê-lo). O estado 'cep' da página só é usado para validar o formato e mostrar a dica 'Cotação: disponível em breve'; ele nunca é passado para o painel de cotação, que recebe apenas o plano e tem o próprio campo de CEP. O vendedor digita o CEP em cima, lê que a cotação ainda não existe, e precisa digitar o mesmo CEP de novo mais abaixo para cotar de verdade. O comentário de cabeçalho do arquivo ainda descreve a fase anterior ('nesta fase só exibe Cotação: disponível em breve').

**Evidência**

src/pages/freight/FreightSimulatorPage.tsx:115 ('const [cep, setCep] = useState("")'), linha 116 (cepInvalid), linhas 345-366 (único uso: Input + dica 'Cotação: disponível em breve.'), linha 381 ('<FreightQuotePanel plan={plan} />' — não recebe cep) e linha 7 do comentário. src/components/freight-plan/FreightQuotePanel.tsx:21-24 recebe só `plan` e nas linhas 26-33 tem o próprio CEP (CEP_RE/formatCep), com cotação real via useFreightQuote.

**Verificação**

src/pages/freight/FreightSimulatorPage.tsx:115 ('const [cep, setCep] = useState("")'), 116 (cepInvalid), e o grep de 'cep' no arquivo mostra que os únicos usos são 345-367 (Label, Input, erro de formato e a dica 'Cotação: disponível em breve.'); nenhum uso em cálculo ou em prop. Linha 381: '<FreightQuotePanel plan={plan} />' — não recebe cep. src/components/freight-plan/FreightQuotePanel.tsx:21-24 declara apenas { plan }, e 26-32 define CEP_RE/formatCep próprios, com cotação real via useFreightQuote (import na linha 18). O comentário de cabeçalho linhas 6-7 ainda diz 'nesta fase só exibe Cotação: disponível em breve'.

**Correção do verificador**

Correto como descrito.

---

### TE-09 — No simulador de frete a tela ainda diz "Cotação: disponível em breve" logo acima do painel de cotação que já funciona

| | |
|---|---|
| **Situação** | Implementado com falha |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Tela registrada mas incompleta |
| **Obs.** | **duplicata de H-01** |

**O que falta**

Apagar a dica obsoleta (e, de quebra, o CEP é pedido duas vezes: um campo no topo da tela e outro dentro do painel de cotação, sem um alimentar o outro).

**Evidência**

src/pages/freight/FreightSimulatorPage.tsx:365 exibe 'Cotação: disponível em breve.' e o cabeçalho do arquivo (linha 7) repete a frase; a linha 381 do mesmo arquivo monta `<FreightQuotePanel plan={plan} />`, que em src/components/freight-plan/FreightQuotePanel.tsx:59-70 pede CEP de origem e destino próprios e chama `quoteFreight` de verdade.

**Verificação**

src/pages/freight/FreightSimulatorPage.tsx:365 exibe 'Cotação: disponível em breve.' (data-testid=simulator-cep-hint) e o cabeçalho do arquivo repete a frase em :7. A mesma tela monta `<FreightQuotePanel plan={plan} />` em :381, sem passar o CEP. src/components/freight-plan/FreightQuotePanel.tsx:61-62 declara origem/destino próprios e :74 chama quoteFreight, que em src/hooks/freight/useFreightQuote.ts:89 chama requestFreightQuote → src/services/freightQuoteService.ts:92 `invokeEdge('freight-quote', ...)` — cotação real, não stub.

**Correção do verificador**

Achado exato, inclusive o CEP pedido duas vezes (o estado `cep` da página nunca é passado ao painel na linha 381).

---

## Kit Maker

1 item.

### D-04 — Kit Maker: o colaborador convidado para um kit não consegue nem abrir o kit

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar 20261223190000_kit_colaborador_ve_e_edita.sql e 20261224100000_kit_collaborator_access.sql. O convite é gravado, o colaborador aparece na lista e até comenta, mas as regras de leitura/edição do kit nunca foram criadas no banco.

**Evidência**

src/components/kit-builder/KitCollaborationDialog.tsx e src/hooks/kit-builder/useKitCollaboration.ts:124 já operam kit_collaborators/kit_comments. O cabeçalho de supabase/migrations/20261223190000_kit_colaborador_ve_e_edita.sql registra a medição em produção de 13/12/2026 (colaborador com permission='edit': SELECT/UPDATE/DELETE em custom_kits = 0 linhas) e supabase/migrations/20261224100000_kit_collaborator_access.sql:1-25 confirma que custom_kits não tem nenhuma policy de colaborador. No dump supabase/baseline/20261224200000_baseline_schema.sql: kit_collaborators aparece 19 vezes, mas ck_select_collaborator e is_kit_editor = 0 ocorrências.

**Verificação**

supabase/migrations/20261224100000_kit_collaborator_access.sql:8-16 registra a medição (custom_kits sem nenhuma policy de colaborador; colaborador 'edit' com 0 linhas em SELECT) e 20261223190000_kit_colaborador_ve_e_edita.sql:3-10 a de 13/12. O dump confirma: as únicas policies de public.custom_kits são ck_delete_own_or_coord, ck_insert_self, ck_select_own_or_coord e ck_update_own_or_coord; ck_select_collaborator e is_kit_editor = 0 ocorrências; kit_collaborators aparece 19 vezes.

**Correção do verificador**

A citação useKitCollaboration.ts:124 é imprecisa — essa linha é o canal realtime de kit_comments. O arquivo opera kit_collaborators/kit_comments, mas não nessa linha. O cabeçalho da 20261224100000 também registra kit_collaborators com 0 linhas em produção: a feature nunca rodou ponta a ponta, então hoje ninguém bate no erro — o impacto é no primeiro convite real.

---

## Fornecedor XBZ

1 item (+1 entre duplicata e refutado).

### E-01 — A esteira de imagens do fornecedor XBZ está parada: a função que envia as fotos para a nuvem nunca foi escrita

| | |
|---|---|
| **Situação** | Planejado e nunca iniciado |
| **Severidade** | 🔴 alta |
| **Esforço** | medio |
| **Depende de** | segredo (precisa de credencial do Cloudflare Images no vault — XBZ_IMAGE_UPLOADER_CRON_SECRET já existe, mas a chave de upload do Cloudflare precisa ser confirmada) |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |
| **Obs.** | **duplicata de T-01** |

**O que falta**

A edge function `xbz-image-uploader` é um esqueleto: autentica, conta quantas imagens estão na fila e devolve `not_implemented` sem enviar nada. Falta o upload para o Cloudflare Images e a chamada a `complete_xbz_image_import(staging_id, cloudflare_id)`. A tabela `xbz_image_import_staging` não tem nenhum outro consumidor em supabase/functions/, então as imagens entram na fila e ficam lá para sempre. O cron existe e roda de 10 em 10 minutos (6x por hora), chamando uma função que só loga a contagem.

**Evidência**

supabase/functions/xbz-image-uploader/index.ts:57-62 — `// TODO: implementar upload para Cloudflare Images + chamada a complete_xbz_image_import` / `// Por ora retorna contagem de pendentes sem processar` / `JSON.stringify({ ok: true, pending: pending?.length ?? 0, processed: 0, message: 'not_implemented' })`. Cabeçalho do arquivo (linha 11): `// TODO: implementar a lógica de upload`. Único consumidor da tabela: `rg -l xbz_image_import_staging supabase/functions/` → só a própria xbz-image-uploader.

**Verificação**

supabase/functions/xbz-image-uploader/index.ts:11 (`// TODO: implementar a lógica de upload`) e :56-61 (`// TODO: implementar upload para Cloudflare Images + chamada a complete_xbz_image_import` / `message: 'not_implemented'`, `processed: 0`) — o stub existe exatamente como descrito. MAS a consequência descrita é falsa: supabase/migrations/20261114003000_fix_unschedule_cron_xbz_image_uploader.sql:11-13 faz `cron.unschedule('xbz-image-uploader')` e o cabeçalho (linhas 2-7) documenta que o segredo XBZ_IMAGE_UPLOADER_CRON_SECRET não existe em nenhuma fonte e que a tabela xbz_image_import_staging NÃO existe em public (317 POST→401 em 24h, 0×200). Nenhuma migration posterior reagenda o job (grep em supabase/migrations/: a última menção é a própria 20261114003000). Zero `CREATE TABLE xbz_image_import_staging` em todo o supabase/. supabase/migrations/20261209220000_comentarios_catalogo_orfaos.sql:117,262-263 cataloga fn_import_xbz_image e insert_xbz_image_staging como LEGADO/QUEBRADA pelo mesmo motivo.

**Correção do verificador**

Severidade correta: BAIXA, não alta. Versão correta: a esteira de imagens XBZ é um esqueleto legado e já desligado — o cron foi DESAGENDADO em 2026-11-14 (não roda mais de 10 em 10 minutos), a tabela de fila `xbz_image_import_staging` nunca existiu no banco vivo e as funções SQL companheiras (fn_import_xbz_image, insert_xbz_image_staging, complete_xbz_image_import) estão catalogadas como legado em 2026-12-09. Logo NÃO há imagens presas numa fila nem desperdício de worker: não entra nada. O que falta é uma decisão de negócio (construir a esteira inteira — tabela + upload + cron + segredo do Cloudflare — ou apagar o stub), não um upload faltante. Nenhum usuário final bate neste problema hoje.

---

### T-01 — A importação de imagens dos produtos XBZ nunca roda: a função existe, mas não faz nada

| | |
|---|---|
| **Situação** | Planejado e nunca iniciado |
| **Severidade** | 🟡 média |
| **Esforço** | grande |
| **Depende de** | DDL/migration (criar xbz_image_import_staging e reativar o cron.job) + segredo (credenciais do Cloudflare Images) |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência marcada no próprio código |

**O que falta**

A edge function `xbz-image-uploader` só conta quantas imagens estão pendentes e responde `not_implemented`: falta (a) fazer o upload de cada imagem para o Cloudflare Images, (b) chamar `complete_xbz_image_import(staging_id, cloudflare_id)` para marcar como concluído, (c) criar a tabela `xbz_image_import_staging` (o comentário de catálogo no banco registra que ela não existe no banco vivo) e (d) reativar o cron, que foi desligado. Hoje nenhuma foto de produto XBZ chega ao CDN por esse caminho.

**Evidência**

supabase/functions/xbz-image-uploader/index.ts:11 '// TODO: implementar a lógica de upload (ver complete_xbz_image_import em public schema)'; linha 56 '// TODO: implementar upload para Cloudflare Images + chamada a complete_xbz_image_import'; linha 61 retorna 'message: not_implemented' com 'processed: 0'. Cron desligado em supabase/migrations/20261027220000_deactivate_xbz_image_uploader_cron.sql:3-11. Tabela ausente registrada em supabase/migrations/20261209220000_comentarios_catalogo_orfaos.sql:262 ('a tabela xbz_image_import_staging não existe no banco vivo').

**Verificação**

supabase/functions/xbz-image-uploader/index.ts:11, :56, :58-61 — TODOs e retorno `{ok:true, pending, processed:0, message:'not_implemented'}`; nenhum CREATE TABLE xbz_image_import_staging em supabase/migrations/ (grep sem resultado) e o catálogo registra a ausência em supabase/migrations/20261209220000_comentarios_catalogo_orfaos.sql:262-263; não existe outra edge de upload de imagem XBZ (ls supabase/functions/ | grep -i xbz → só xbz-image-uploader).

**Correção do verificador**

Duas imprecisões na evidência, sem mudar a conclusão: (1) o cron NÃO está apenas 'desligado' por 20261027220000 — ele foi reativado em supabase/migrations/20261027234500_reactivate_xbz_image_uploader_cron.sql:46-50 e depois REMOVIDO de vez por supabase/migrations/20261114003000_fix_unschedule_cron_xbz_image_uploader.sql:10-14 (`cron.unschedule('xbz-image-uploader')`), que documenta 317 respostas 401 `service_misconfigured` em 24h e a inexistência do segredo XBZ_IMAGE_UPLOADER_CRON_SECRET; logo é preciso RE-AGENDAR o job, não só `active := true`. (2) a RPC alvo não está mais em public: foi movida para o schema `archive` por supabase/migrations/20260620190500_faxina_tier3b_archive_dead_functions_bulk.sql:15,30 e tem 4 parâmetros — complete_xbz_image_import(p_staging_id uuid, p_cloudflare_id varchar, p_product_id uuid, p_variant_id uuid), não 2. Também falta o segredo no vault/allowlist, além da tabela e do cron.

---

## Fornecedor SPOT

1 item.

### D-06 — Catálogo e estoque da SPOT estão congelados: o preço/estoque que o vendedor vê é de junho

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🔴 alta |
| **Esforço** | medio |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar as migrations que criam os crons de sincronização do catálogo e da personalização SPOT (20261213150000_spot_catalog_daily_sync.sql, 20261213140000_spot_customization_weekly_sync.sql, 20261223170000_cron_spot_customization_promote.sql, 20261224130000_cron_spot_removed_sweep.sql) e investigar por que o job de estoque falha. Sem isso nenhum produto novo entra e nenhum preço muda.

**Evidência**

supabase/migrations/20261213150000_spot_catalog_daily_sync.sql:1-9 (medido em produção 2026-12-13): max(processed_at) de supplier_products_raw da SPOT = 2026-06-26 e nenhum cron puxava o feed de produtos — as 4 migrations seguem sem recibo em supabase/MIGRATIONS_SYNC_LOG.md e fora de supabase/baseline/20261224200000_ledger_versions.json. Em inventario/estado/banco.json (medido_em 2026-12-07T18:51:52Z), alertas → cron_falhando: 'spot-stock-fast-sync (85.7% em 7d)' e 'spot-stock-collect-harvest (37.2% em 7d)'.

**Verificação**

supabase/migrations/20261213150000_spot_catalog_daily_sync.sql:4-13 registra max(processed_at)=2026-06-26 em supplier_products_raw da SPOT e que nenhum cron puxava o feed de produtos. As 4 migrations citadas estão sem recibo e fora do ledger (conferido arquivo a arquivo). inventario/estado/banco.json (medido_em 2026-12-07T18:51:52Z) traz spot-stock-fast-sync 85.7% e spot-stock-collect-harvest 37.2% em cron_falhando.

**Correção do verificador**

O título mistura duas coisas. CATÁLOGO/preço: congelado desde 26/06 — nenhum cron puxava o feed de produtos (83 produtos ativos já descontinuados no fornecedor, 46 referências novas que nunca entraram). ESTOQUE: não está congelado — os jobs spot-stock-* existem e rodam, só falham em 37%–86% das execuções. São dois defeitos, e o segundo não se resolve aplicando migration.

---

## Integrações e webhooks

1 item (+1 entre duplicata e refutado).

### D-08 — Webhooks de orçamento, pedido e aprovação de desconto nunca disparam para sistemas externos

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | DDL/migration |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Pendência já declarada pelo repositório |

**O que falta**

Aplicar 20261223140000_webhook_quote_event_trigger.sql e 20261224231000_webhooks_quote_order_discount.sql. A função que enfileira os eventos existe em produção, mas só está ligada em kit_share_tokens — nada acontece quando um orçamento é criado, muda de status, vira pedido ou tem desconto aprovado.

**Evidência**

supabase/migrations/20261223140000_webhook_quote_event_trigger.sql:1-9 (a trigger dispatch_quote_webhook_event só estava ligada em kit_share_tokens pela 20260522114122, nunca em quotes) e supabase/migrations/20261224231000_webhooks_quote_order_discount.sql:1-8 (a versão viva da função só trata quotes; qualquer outra tabela cai no ELSE RETURN NEW). Nenhuma das duas tem recibo em supabase/MIGRATIONS_SYNC_LOG.md; no dump supabase/baseline/20261224200000_baseline_schema.sql, webhook_quote_event = 0 ocorrências.

**Verificação**

Prova direta no dump: a única trigger que usa a função é supabase/baseline/20261224200000_baseline_schema.sql:115703 — trg_dispatch_webhook_kit_share AFTER INSERT ON public.kit_share_tokens. Não há trigger em quotes, orders nem discount_approval_requests. A função existe (linha 10627). Cabeçalhos das duas migrations (20261223140000:4-12 e 20261223150000:4-10) batem, e nenhuma tem recibo.

**Correção do verificador**

A evidência 'webhook_quote_event = 0 ocorrências no dump' não prova nada — isso é nome de EVENTO, não de objeto do schema. A prova boa é a linha 115703: o único gatilho de dispatch_quote_webhook_event é em kit_share_tokens.

---

### D-14 — Webhook que falha não é reenviado: não existe fila de retentativa no sistema

| | |
|---|---|
| **Situação** | não é um problema — ver nota |
| **Severidade** | 🟡 média |
| **Esforço** | grande |
| **Depende de** | nenhum |
| **Veredito** | REFUTADO |
| **Frente que achou** | Pendência já declarada pelo repositório |
| **Obs.** | **REFUTADO pelo verificador** |

**O que falta**

Criar a tabela de fila (retry_queue) e o trabalhador que reprocessa, além da retentativa com espera progressiva no Bitrix. Hoje, se o destino estiver fora do ar na hora, o evento se perde.

**Evidência**

tests/p0/webhooks-resilience.test.ts:388 — it.todo('timeout enfileira para retry — não existe retry_queue nem fila no repo'); grep retry_queue em src/ e supabase/ (ts e sql) = 0 ocorrências. Pendência declarada em docs/pendencias/_ordem.md item 9 da 'Fila do que falta' (2026-12-02, commit 0a14793).

**Verificação**

A fila existe, só não se chama retry_queue. supabase/baseline/20261224200000_baseline_schema.sql tem public.webhook_outbox com attempts, max_attempts (default 3), next_attempt_at, error_message e status incluindo 'processing' e 'dead_letter'; o processador é fn_process_webhook_outbox_batch (linha 41808), há fn_admin_webhook_outbox_requeue (13561) e fn_admin_webhook_outbox_overview (13518), painel em src/components/admin/connections/WebhookOutboxPanel.tsx + src/hooks/admin/useWebhookOutbox.ts, e o cron retry-failed-webhook-deliveries-10min ('*/10 * * * *', active) no baseline de cron. A migration supabase/migrations/20261223140100_webhook_outbox_cron.sql agenda o processamento a cada 2 minutos e TEM recibo.

**Correção do verificador**

O it.todo em tests/p0/webhooks-resilience.test.ts:388 e o grep 'retry_queue = 0' são verdadeiros, mas descrevem só a ausência de um nome. A afirmação correta e bem menor seria: não há backoff progressivo no caminho do Bitrix e o agendamento do processador da webhook_outbox não aparece em supabase/baseline/20261224200000_cron_jobs.json (0 jobs com 'outbox'), embora a migration que o cria tenha recibo — o que merece conferência no banco, não a construção de uma fila nova. 'Se o destino estiver fora do ar o evento se perde' é falso: ele fica em webhook_outbox com attempts/next_attempt_at e pode ser reenfileirado pelo painel.

---

## Notificações

1 item.

### E-05 — O envio de notificação individual ao usuário existe pronto e ninguém dispara — nem a tela, nem um agendamento

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |

**O que falta**

A edge `send-notification` valida destinatário, respeita o 'não perturbe' (RPC is_dnd_active), renderiza template e tem proteção contra duplicidade (idempotência, P08/EF-008). O manifest a classifica como `authenticated` — 'Notificação do próprio user', ou seja, chamada pela interface. Não há chamada em src/, não há chamada de outra edge function e, ao contrário das demais funções de rotina, não há `cron.schedule` para ela nas migrations. Diferente de `send-digest` (que tem cron semanal confirmado em migration), esta não tem nenhum acionador dentro do repositório. Falta ligar o disparo (tela ou gatilho) ou documentar que só o n8n externo a chama.

**Evidência**

supabase/functions/_shared/edge-authz-manifest.ts:81 — `"send-notification": { category: "authenticated", rationale: "Notificação do próprio user" }`. Contraste com a irmã que tem cron: supabase/migrations/20261207013000_reconcilia_crons_fora_de_banda.sql:330 — `SELECT cron.schedule('send-digest', '0 8 * * 1', ... /functions/v1/send-digest ...)`; nenhuma linha equivalente para send-notification. Em src/, 0 ocorrências do nome (`rg -l --fixed-strings send-notification src/` → vazio).

**Verificação**

edge-authz-manifest.ts:81 confirma `"send-notification": { category: "authenticated", rationale: "Notificação do próprio user" }`. `grep -rn "send-notification" src/` → 0 resultados. O contraste com a irmã confere: supabase/migrations/20261207013000_reconcilia_crons_fora_de_banda.sql:329-330 tem `cron.schedule('send-digest','0 8 * * 1', ... /functions/v1/send-digest ...)`, e no mesmo arquivo há cron para send-scheduled-reports (:333-334), mas nenhum para send-notification. Procurei o disparo escondido no banco: `grep -rn "functions/v1/send-notification" supabase/migrations/ supabase/baseline/` → 0 resultados (nenhum trigger/RPC a chama por net.http_post). A idempotência citada é real: supabase/migrations/20261024180002_workspace_notifications_idempotency_p08.sql:2 (`FASE B — P08: Idempotência em send-notification (EF-008)`).

**Correção do verificador**

Nenhuma correção — o achado está certo. Observação de impacto: como a edge é `authenticated` (exige JWT do próprio usuário), um robô externo com service_role não é o chamador natural; o mais provável é que o disparo pela tela simplesmente nunca foi ligado.

---

## Multiempresa

1 item.

### M-08 — O contexto de organizacao e um stub: criar/trocar organizacao nao faz nada e nao grava

| | |
|---|---|
| **Situação** | Planejado e nunca iniciado |
| **Severidade** | ⚪ baixa |
| **Esforço** | grande |
| **Depende de** | decisao de negocio |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Dado simulado ou fixo em produção |

**O que falta**

OrganizationContext nunca consulta a tabela `organizations`: devolve um objeto fixo (id de producao, nome 'Promo Brindes', papel 'owner'), `switchOrganization` e um noop e `createOrganization` resolve com a MESMA organizacao fixa sem gravar nada no banco. Hoje nenhuma tela chama essas funcoes (verificado por grep), entao nao ha quebra visivel; mas a API esta publicada como se funcionasse e a primeira tela que a usar vai mostrar 'organizacao criada' sem nada ter sido salvo. O mesmo UUID de producao esta duplicado em mais 3 arquivos. Falta: implementar de verdade ou remover as funcoes que mentem sucesso.

**Evidência**

src/contexts/OrganizationContext.tsx:44-53 `const FIXED_ORG: Organization = { id: '5db5aee1-064b-4ef4-9193-345dcd8274ea', name: 'Promo Brindes', ... }` e :59-67 `const FIXED_VALUE = { organizations: [FIXED_ORG], currentRole: 'owner', switchOrganization: noop, createOrganization: () => Promise.resolve(FIXED_ORG), refetch: noopAsync }`. UUID repetido em src/components/admin/suppliers-manager/types.ts:137, src/components/admin/products/new-supplier/types.ts:35 e src/lib/external-db/batch-import.ts:14 (`export const ORGANIZATION_ID = '5db5aee1-064b-4ef4-9193-345dcd8274ea';`).

**Verificação**

src/contexts/OrganizationContext.tsx:45-55 `const FIXED_ORG: Organization = { id: '5db5aee1-064b-4ef4-9193-345dcd8274ea', name: 'Promo Brindes', ... }` e :60-68 `const FIXED_VALUE = { ..., currentRole: 'owner', switchOrganization: noop, createOrganization: () => Promise.resolve(FIXED_ORG), refetch: noopAsync }`; :71-74 o Provider so injeta FIXED_VALUE — nenhuma consulta a tabela `organizations`. UUID duplicado confirmado: src/components/admin/suppliers-manager/types.ts:137, src/components/admin/products/new-supplier/types.ts:35 e src/lib/external-db/batch-import.ts:14, todos `ORGANIZATION_ID = '5db5aee1-064b-4ef4-9193-345dcd8274ea'`. grep confirma zero chamadas a `createOrganization`/`switchOrganization` fora do proprio contexto.

**Correção do verificador**

Dizer que 'o contexto e um stub' exagera: `currentOrg` e consumido de verdade e funciona (useQuotes.ts:45, useOrgData.ts:28/67/106/142, B2bCollectionsTab.tsx:27, useExpertChat.ts:65), porque o id fixo bate com o unico registro real de producao — ha ate comentario em OrganizationContext.tsx:41-44 avisando que mudar o id quebra a RLS de `quotes`. O que esta incompleto sao apenas `switchOrganization` (noop) e `createOrganization` (promete sucesso sem gravar), ambos sem nenhum chamador hoje. Severidade baixa confirmada.

---

## Conteúdo e PromoFlix

1 item.

### H-06 — No player de vídeo do PromoFlix, o botão "Ver Detalhes Técnicos" só mostra um aviso e não abre nada

| | |
|---|---|
| **Situação** | Existe, mas falta ligar de ponta a ponta |
| **Severidade** | ⚪ baixa |
| **Esforço** | pequeno |
| **Depende de** | nenhum |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Interação de tela sem efeito |

**O que falta**

O clique apenas exibe a mensagem "Integrando com Catálogo de Produtos..." — não há navegação nem painel de detalhes. Falta ligar o botão ao produto do catálogo. Impacto limitado: a única tela que usa esse player está disponível só em ambiente de desenvolvimento.

**Evidência**

src/components/products/gallery/PromoFlixPlayer.tsx:350 `onClick={() => toast.info('Integrando com Catálogo de Produtos...')}` com o rótulo "Ver Detalhes Técnicos" em :353; único uso em src/pages/PromoFlixPlayground.tsx:27, cuja rota é condicionada a dev em src/routes/tools-routes.tsx:33-34 e :129-130

**Verificação**

src/components/products/gallery/PromoFlixPlayer.tsx:350 `onClick={() => toast.info('Integrando com Catálogo de Produtos...')}` com o rótulo "Ver Detalhes Técnicos" em :353 — nenhuma navegação.

**Correção do verificador**

O impacto não é dev-only: além de src/pages/PromoFlixPlayground.tsx:27 (rota condicionada a dev em src/routes/tools-routes.tsx:33-34 e :129-130), o player é usado em produção por src/components/products/gallery/GalleryVideoPlayer.tsx:139, que é renderizado pela galeria do produto em src/components/products/ProductGallery.tsx:403. O botão fica dentro do painel Raio-X (condição `showRaioXPanel && isRaioXActive`, PromoFlixPlayer.tsx:271), ou seja, qualquer usuário que ligar o Raio-X na galeria chega nele. Severidade mais justa: média, não baixa.

---

## Bitrix24 (descomissionar)

1 item.

### E-04 — O menu tem o nome 'Sincronização Bitrix', mas a tela e a chamada não existem

| | |
|---|---|
| **Situação** | Parado ou bloqueado |
| **Severidade** | 🟡 média |
| **Esforço** | pequeno |
| **Depende de** | decisao de negocio (construir a tela ou aposentar a função) |
| **Veredito** | CONFIRMADO |
| **Frente que achou** | Função de servidor pronta e nunca chamada |

**O que falta**

Existe a edge `bitrix-sync` (sincronização com o CRM Bitrix24, com circuit breaker e credencial rotacionável pelo /admin/conexoes), classificada como `supervisor` — isto é, feita para um admin acionar pela interface. Não há rota `/admin/bitrix-sync` em src/routes/admin-routes.tsx nem em lazy-pages.ts, e nenhum código de src/ a invoca. O que sobrou foi o rótulo de trilha de navegação, que só apareceria se a rota existisse. O app sincroniza orçamentos por outra função (`sync-quote-bitrix`), então falta decidir: construir a tela de sincronização geral ou remover a função e o rótulo.

**Evidência**

Rótulo órfão: src/components/navigation/Breadcrumbs.tsx:56 — `'bitrix-sync': 'Sincronização Bitrix',` (única menção em src/). Intenção de UI: supabase/functions/_shared/edge-authz-manifest.ts:130 — `"bitrix-sync": { category: "supervisor", rationale: "Sync no CRM externo — admin/dev" }`. Rota inexistente: `rg -n bitrix src/routes/admin-routes.tsx src/routes/lazy-pages.ts` → 0 resultados.

**Verificação**

src/components/navigation/Breadcrumbs.tsx:56 contém `'bitrix-sync': 'Sincronização Bitrix',` e `grep -rn "bitrix-sync" src/` devolve só essa linha. `grep -rni bitrix src/routes/` → 0 resultados (nem admin-routes.tsx nem lazy-pages.ts). A edge existe e é real: supabase/functions/bitrix-sync/index.ts:1-14 importa `authorize`, `fetchWithBreaker/CircuitOpenError` (circuit breaker) e `resolveCredential` com o comentário BUG-015 citando rotação de chave pelo /admin/conexoes; edge-authz-manifest.ts:130 confirma `category: "supervisor"`. A irmã usada de fato é sync-quote-bitrix (manifest:118). Também não há cron para bitrix-sync em supabase/migrations/.

**Correção do verificador**

Nenhuma correção material. Precisão: o rótulo em Breadcrumbs.tsx é um dicionário genérico slug→texto, não um item de menu clicável — ninguém vê 'Sincronização Bitrix' hoje, ele só apareceria na trilha SE a rota passasse a existir. Ou seja, não é um link quebrado visível ao usuário; é intenção de UI registrada e nunca construída. Severidade média é generosa; baixa/média.

---

## Limites desta varredura (NÃO VERIFICADO)

O que cada frente declarou não ter conseguido checar:

- **todos** — 1) Não consultei o banco de produção: o MCP 'SUPABASE - GESTÃO DE PRODUTOS' exige autorização nesta sessão e falhou em conectar, então a inexistência da tabela `xbz_image_import_staging` e o estado atual do cron `xbz-image-uploader` vêm dos comentários/migrations do repo (20261209220000_comentarios_catalogo_orfaos.sql:262 e 20261027220000), não de um SELECT no banco vivo. 2) Não rodei lint, typecheck, testes nem build (instrução de somente leitura), então nenhum achado está validado em execução — a evidência é leitura de código. 3) Falsos positivos descartados após leitura do contexto: 'TODO request' em supabase/functions/log-login-attempt/index.ts:110 e dezenas de 'todo o catálogo/todo erro/todo produto' são a palavra portuguesa 'todo', não marcador; 'placeholder' em formulários (atributo de input), 'temporariamente indisponível' (mensagens de fallback de IA/bridge), `migrate-helper` (410 proposital, não pendência), `external-db-bridge` (descomissionada de propósito) e `mockMagazine.ts` (dados da galeria de pré-visualização de templates). 4) Vários `@deprecated` têm substituto nomeado (cors.ts:269, useCollections.ts:44, useTecnicasUnificadas.ts, gravacao-types.ts) e foram descartados; os campos `validade_inicio`/`validade_fim` (gravacao-types.ts:61-63) estão marcados como obsoletos sem substituto, mas verifiquei que continuam em uso real (src/components/engraving/OfficialPriceTablesPanel.tsx:50-51), então a etiqueta é que está desatualizada, não a funcionalidade. 5) Não varri e2e/, scripts/ nem docs/ — fora do escopo pedido.
- **mocks** — 1) Nao executei o app, build, lint nem testes (instrucao da tarefa), entao nada aqui foi observado em tela — tudo e leitura de codigo com arquivo:linha. 2) Nao consultei o banco de producao, entao NAO SEI com que frequencia os ramos mock disparam de fato: o gatilho e 'cliente sem linhas em get_client_top_products' / 'ramo sem linhas em get_industry_top_products', e nao medi quantos clientes/ramos estao nessa situacao hoje. 3) Escopo limitado a src/ conforme a dimensao: nao auditei supabase/functions (edge), scripts/, api/, cloudflare-workers/ nem medallion/ — pode haver mock ou hardcode la. 4) Descartei como NAO sendo producao, apos verificar o gate: os mocks de /tendencias (src/pages/trends/trends-mock.ts:226-231 — `isDemoMode()` comeca com `if (!import.meta.env.DEV) return false;`, logo nunca ativa em build de producao) e o cliente ficticio 'Acme Brindes (Demo)' do BI (src/lib/bi/demoClient.ts), que so entra por clique explicito em botao rotulado (src/pages/bi/BusinessIntelligencePage.tsx:232). Tambem descartei src/lib/webhook-events-payload-samples.ts (payloads de exemplo do playground de webhook, uso legitimo) e as paginas src/pages/dev/ e src/pages/__visual/. 5) Nao verifiquei se existe PR aberta ou issue tratando desses mocks de BI.
- **handlers** — Não executei build, testes nem o app — nada aqui foi confirmado em runtime, só por leitura de código (commit 4d1c7c6). A varredura de botões/menus sem handler pulou elementos que recebem props espalhadas (`{...props}`), então um botão ligado por wrapper intermediário pode ter escapado ou gerado falso positivo. A varredura de modais sem ação usou uma janela fixa de 4000 caracteres por diálogo, o que trunca modais longos — portanto não garanto que todo modal sem botão de confirmar foi encontrado; os casos que inspecionei (SaveSecretConfirmDialog, KitCollaborationDialog, SaveAsTemplateButton, PdfGenerationDialog) estavam corretos. Não auditei src/components/ui (primitivos), páginas de harness em src/pages/dev e src/pages/__visual, nem arquivos de teste. Também não verifiquei se as funções chamadas pelos handlers realmente gravam no banco — isso é outra dimensão (persistência), fora do escopo desta.
- **telas** — 1) Não rodei build, typecheck, testes nem o app — nada aqui foi observado em execução; tudo é leitura de código no commit 4d1c7c6. 2) Não consultei o banco de produção: não confirmei se a migration 20261206160000 (RPC `create_quote_approval_link`) está aplicada (o comentário em QuoteApprovalLinkDialog.tsx:71-72 diz que não estava), nem se `orders` realmente tem 0 linhas com `client_id` (o MCP do Supabase de produtos pede autorização e não está conectado nesta sessão). 3) Não auditei uma a uma as ~150 telas de /admin: usei varredura por tamanho de arquivo e por ausência de estados de carregamento/erro, e li apenas as mais curtas; telas administrativas grandes podem ter lacunas de CRUD que não apareceriam nesse filtro. 4) Não avaliei telas por papel/permissão (RBAC): uma tela pode estar completa no código e invisível para um perfil específico, e isso eu não testei. 5) Não verifiquei se o menu lateral expõe cada rota para o usuário final — só confirmei que, tirando /carrinhos/:cartId, toda rota registrada é referenciada por algum link no código, o que não garante que esteja no menu.
- **backend-ausente** — 1) QUATRO EDGE FUNCTIONS POSSIVELMENTE NÃO PUBLICADAS — NÃO CONFIRMADO. O front invoca `app-vitals-ingest` (src/lib/telemetry/vitalsIngest.ts:77), `freight-quote` (src/services/freightQuoteService.ts:92), `notify-quote-client-response` (src/hooks/quotes/useQuoteApprovalPublic.ts:69) e `run-workflow` (src/hooks/admin/useWorkflows.ts:259). As quatro existem como pasta e código completo em supabase/functions/, mas NÃO constam das 111 funções publicadas em inventario/estado/edges.json. Não reportei como achado porque não consigo confirmar: o inventário foi gerado em 2026-12-07 e o HEAD é de 2026-12-13, e o histórico git disponível é um único commit espremido (git log mostra 50 commits, todos de 2026-12-13), então não dá para saber se as pastas são novas depois do inventário. Agrava a dúvida o fato de o deploy automático em push ter sido removido (.github/workflows/deploy-edge-functions.yml, comentário "E34: push automático removido — deploy só via workflow_dispatch ou workflow_call"), ou seja, função nova só vai a produção se alguém rodar o workflow à mão. Para confirmar bastaria listar as edge functions publicadas no projeto doufsxqlfjyuvxuezpln.

2) ESTADO REAL DO BANCO NÃO FOI CONSULTADO. O MCP "SUPABASE - GESTÃO DE PRODUTOS" exige autorização e não está conectado nesta sessão, então não executei nenhum SQL contra produção. Tudo que afirmo sobre produção vem de duas fontes do próprio repo: src/integrations/supabase/types.ts (gerado pelo `supabase gen types` a partir do banco) e inventario/estado/banco.json + edges.json (medidos em 2026-12-07). Onde as duas concordam, considerei confirmado; é o caso de `record_consent` (ausente nas duas).

3) FALSOS POSITIVOS DESCARTADOS, para registro: `fn_admin_run_smoke_tests`, `fn_admin_smoke_tests_dashboard`, `fn_get_rupture_alerts` e `fn_get_supplier_reliability` não aparecem em types.ts (por isso o código usa casts explícitos, ex. src/hooks/admin/useSmokeTests.ts:84), mas EXISTEM em produção conforme inventario/estado/banco.json — não são achados. Idem `stock_notes` (src/hooks/stock/useStockNotes.ts:69) e as tabelas novas `ai_workflows`, `issuer_companies`, `magazine_recipient_links`, `v_integration_credentials_metadata`: ausentes do inventário de 2026-12-07 mas presentes em types.ts, logo já existem. E `some_table`, `t`, `tpgo`, `tpgo_faixa`, `fn_my_rpc`, `e`, `e1`, `e2`, `qualquer-edge` são exemplos em comentário/documentação, não chamadas reais.

4) ESCOPO DA VARREDURA. Cruzei as 133 RPCs, 213 tabelas/views e 48 edge functions invocadas em src/ (incluindo o wrapper `invokeEdge` e o `untypedRpc`, não só `supabase.rpc`/`.from`/`.functions.invoke`) contra as 3409 migrations, as 120 pastas de supabase/functions/, types.ts e o inventário. Chamadas montadas em tempo de execução a partir de variável só existem em um ponto (src/components/admin/connections/WebhooksTab.tsx:136, `supabase.from(table)`), e os dois valores possíveis do union existem em types.ts. Não varri `channel()`/Realtime nem acesso a Storage, que estão fora desta dimensão.
- **edges-ociosas** — ESCOPO VERIFICADO: 37 das ~116 pastas de supabase/functions/ não são invocadas por nenhum código de src/. Separei em dois grupos.

(A) INFRA/CRON/WEBHOOK — chamadas de fora, nunca pelo front; NÃO são achado. Confirmei agendamento em migration (cron.schedule + net.http_post) para: asia-ingestion, backfill-image-dimensions (pg_cron #125), generate-blurhashes, hash-product-images, process-queue, process-scheduled-reports, send-scheduled-reports, send-digest (supabase/migrations/20261207013000_reconcilia_crons_fora_de_banda.sql:330), collections-watcher, favorites-watcher, comparison-price-watcher, crm-callback-alerts, cleanup-notifications, cleanup-novelties, quote-followup-reminders, connections-auto-test, connections-health-check, ci-vitality-monitor. Webhooks de entrada (chamados pelo parceiro): product-webhook, receive-crm-callback. Health público para monitor de uptime: health-check (manifest linha 62). Utilitários de diagnóstico role=dev, por desenho sem tela (todos declarados assim no manifest, linhas 135-194): cart-concurrency, cart-limit, cart-rls, test-inventory-orchestrator, load-test, bulk-random-passwords, migrate-helper (já desativada com 410), e2e-cleanup (token de CI).

(B) FEITAS PARA A UI CHAMAR E NINGUÉM CHAMA — são os 8 achados acima (xbz-image-uploader é cron, mas entra por ser um esqueleto `not_implemented`).

NÃO VERIFICADO:
1. Não consultei o banco de produção (doufsxqlfjyuvxuezpln) — não sei se os crons listados em migration estão de fato ativos em cron.job hoje, nem quantas linhas estão paradas em xbz_image_import_staging. A conclusão de que o cron existe vem da migration, não do estado real.
2. Não sei se um robô externo (n8n, Make, Zapier) chama word-magic, send-notification, rate-limit-check ou bitrix-sync por HTTP. O repositório não registra chamadores externos; para word-magic o próprio comentário do código diz que o n8n gera os textos. Confirmação exigiria os logs de invocação das edges no painel Supabase.
3. Não rodei build, testes nem typecheck (proibido pela tarefa) — nada aqui foi verificado em execução, só por leitura de código.
4. Testes e2e/spec foram excluídos da busca conforme a regra, então uma função chamada APENAS por teste aparece aqui como não invocada (vale para cart-*, load-test, e2e-cleanup).
5. Não auditei as ~79 funções que SÃO invocadas — podem ter buracos internos que esta dimensão não cobre.
- **kill-switches** — Não consegui confirmar: (1) os valores reais das variáveis VITE_* em produção — ficam no painel da Vercel (projeto prj_9UfugNYCuboH2R0XB04Jv8PpjDpZ), que não foi consultado nesta rodada; os achados 5 e 6 se apoiam apenas nos arquivos .env versionados no repositório, então podem cair se as chaves estiverem setadas lá. (2) O estado dos kill switches de servidor em public.system_kill_switches (lidos por src/lib/external-db/kill-switch-client.ts, que falha aberto e tem rollout gradual por porcentagem) — são dados de produção, não código, e esta tarefa foi somente leitura de arquivos, sem consulta ao banco. (3) Se as tabelas de preço de personalização estão de fato vazias em produção, o que faria toda técnica cair no 'Gravação a confirmar com a produção' (src/types/customization.ts:37-41, 146) — o código prevê o caso, mas a frequência real depende dos dados. (4) Se o toggle 'Enable CAPTCHA protection' está ligado no painel do Supabase Auth — o próprio .env.example avisa que painel ligado com VITE_GOTRUE_CAPTCHA desligado faz o GoTrue rejeitar o login, mas não há API para consultar esse toggle. (5) Não li supabase/functions/ por inteiro nem as migrations; a varredura desta dimensão foi concentrada em src/.
- **fluxo-parcial** — Só leitura de código, sem rodar build, testes, lint ou abrir o app — nada aqui foi confirmado em execução. Não consultei o banco nem RLS, então não sei se as tabelas/RPCs citadas (quote_approval_tokens, sign_quote_response, orders/order_items) têm dados ou permissão de fato. O fluxo 2 (cadastrar produto → personalização → embalagem → preço → publicar) e o fluxo 3 (montar kit → salvar → reusar) só foram checados por cima: o formulário de produto tem todas as etapas montadas (src/components/admin/products/ProductFormStepContent.tsx:122-209), o catálogo filtra por is_active e a biblioteca de kits abre/duplica (src/pages/kit-builder/KitLibraryPage.tsx:280-285, 607), então não reportei nenhum dos dois — mas não segui cada campo até o insert no banco. Também não verifiquei o conteúdo do PDF nem a edge send-transactional-email de fato entregando e-mail. Alguns itens marcados como 'decisao de negocio' podem ser intencionais: há decisão registrada no código (src/lib/quotes/champions-ownership.ts:1-12, 13/12/2026) de que aprovação e pedido ficam no Promo Champions — não consegui confirmar se a falta de envio ao cliente, de cadastro de cliente e de lista de pedidos faz parte dessa mesma decisão. A consulta ao grafo (graphify) devolveu resultado genérico demais; as evidências vieram de leitura direta dos arquivos.
- **docs-pendencia** — IDADE DAS FONTES (pedido no item): PENDENCIAS.md da raiz = 2026-11-08/09 (último commit do arquivo: 0a14793, 2026-12-13) — a maior parte envelheceu: P-02 (ledger com 1.144 migrations só-no-repo) caiu para 18 arquivos sem recibo, P-06/P-09 constam corrigidos, P-12 deixou de existir (.github/workflows/magazine-typed-queries.yml não existe mais no repo), P-13..P-18 eram runs de branches mortas. docs/pendencias/_achados-2026-12-02.md, _ordem.md e _p1-revalidado-2026-12-02.md = 2026-12-02 (commit 0a14793) — 11 dias de trabalho entraram depois. docs/auditoria-migrations-sem-recibo-2026-12-12.md = 2026-12-12, a mais fresca. inventario/estado/: banco.json medido_em 2026-12-07T18:51:52Z, rotas.json e edges.json gerado_em 2026-12-07T18:52Z. docs/estado/*, RECOVERY_PLAN.md, STATUS.md e docs/DIVIDA_CRONICA.md são de ago/out/2026 e estão superados — não usei como fonte.

NÃO CONSEGUI CHECAR: (1) o banco de produção ao vivo — o MCP 'SUPABASE - GESTÃO DE PRODUTOS' exige autorização e não conectou nesta sessão; usei no lugar o dump e o ledger que o próprio repo versiona (supabase/baseline/20261224200000_baseline_schema.sql e _ledger_versions.json, gerados 2026-12-13T19:46Z, 17 minutos antes do commit 4d1c7c6) — se alguma das 18 migrations tiver sido aplicada nesses 17 minutos, o achado correspondente cai. (2) Policies de storage (baldes art-files, avatars, mockup-assets): o dump exclui o schema storage por desenho (supabase/baseline/schemas.txt), então no caso do art-files confirmei só que o conserto não foi aplicado, não o estado atual da policy. (3) Segredos e configuração fora do repo: os secrets de E2E (P-05 da PENDENCIAS.md), a variável GITHUB_TOKEN que o porteiro da Vercel precisa (vercel.json:22 já tem o ignoreCommand, mas sem o token a Vercel não publica — pendência declarada em docs/pendencias/_ordem.md item 4), licença do Copilot (P-11), ruleset da main, PITR do banco e o audit log do GitHub. (4) Dados de produção: contas de teste em produção (P0 #7), raspagem XBZ/Só Marcas em site_status='failed', vitrine de kits em destaque vazia, 576 produtos sem categoria principal, drift das edge functions (P-01) — tudo isso depende de consulta ao banco/painel. (5) Não rodei lint, typecheck, testes nem build, e não abri o app — conforme a instrução da tarefa.

JÁ RESOLVIDOS desde 2026-12-02 (não reabrir, conferi um a um): alçada de desconto por valor agora existe no servidor e no painel (supabase/migrations/20261221100000_alcada_desconto_por_valor.sql com recibo, src/hooks/quotes/useSellerDiscountLimits.ts:81); baldes avatars/mockup-assets fechados (20261206080000_close_public_mockup_avatar_buckets.sql); porteiro do deploy na Vercel (vercel.json:22); backup de dados de produção (.github/workflows/db-data-backup.yml); aprovação pública de orçamento por token (src/routes/public-routes.tsx:63 + 20261206160000); desativar usuário encerra sessões (supabase/functions/manage-users/index.ts:304); conversão de orçamento em pedido tem chamador (src/services/quoteLifecycleService.ts:38); telas /admin/kit-templates ganharam link no menu (src/components/layout/sidebar/adminGroup.ts:177,184); badge de frescor de estoque passou a usar a idade do dado do fornecedor (src/hooks/products/useStockFreshness.ts:5); gatilho do carrinho na exclusão de usuário aplicado (recibo de 20261111222500); tabelas de mockup não foram arquivadas e sim viraram painel ativo (src/components/admin/mockup-creditos/MockupCreditosPanel.tsx) — a proposta de renomear para zz_arquivado_* está superada.
