#!/usr/bin/env node
/**
 * drift-baseline.mjs — baseline do schema de produção para o drift-check.
 *
 * O histórico de supabase/migrations/ não reconstrói o banco do zero (793 de
 * ~2400 arquivos falham no replay: tabelas de `public` criadas fora de
 * migration desde maio/2026). Em vez de replayar o histórico, o drift-check
 * replaya: baseline (dump do schema vivo na versão B) + migrations com versão
 * > B que já estão no ledger. O `db diff` então mostra só o que existe em
 * produção sem migration.
 *
 * Nada aqui escreve no banco nem no ledger. O repositório de migrations não
 * muda de estrutura: a pasta de replay é montada em diretório temporário e o
 * CLI roda com --workdir.
 *
 * O dump não reconstrói o shadow byte a byte: ele descarta comentários de coluna 0
 * (inclusive dentro de corpo de função), reordena os roles de policies, reescreve
 * `ARRAY[...::varchar]::text[]` numa forma que o parser achata e não emite os
 * REVOKE dos privilégios padrão do shadow. Cada um desses vira ruído no `db diff`;
 * os três últimos são neutralizados ao montar a pasta de replay
 * (sanitizeBaselineForReplay + REPLAY_SEED_SQL), o primeiro ao filtrar o diff
 * (dropDumpLossyFunctions). Nenhuma regra esconde mudança de comportamento.
 *
 * Subcomandos:
 *   prepare-workdir --ledger <json do migration list> --out <dir>
 *   filter-diff --diff <arquivo> --allowlist <arquivo> [--workdir <dir>]   (imprime o resíduo)
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseSupabaseMigrationLedgerOutput } from './check-supabase-migration-ledger.mjs';

export const BASELINE_DIR = join('supabase', 'baseline');
export const BASELINE_NAME_RE = /^(\d{14})_baseline_schema\.sql$/;
// Mesma regra do CLI (`^([0-9]+)_(.*)\.sql$`): a versão é o prefixo numérico, de
// qualquer largura. Produção tem versões de 3, 8 e 19 dígitos no ledger
// (001, 20260712, 2026062311292414001); exigir 14 dígitos aqui descartaria em
// silêncio uma migration dessas aplicada depois do dump e o drift-check
// acusaria drift falso.
const MIGRATION_RE = /^(\d+)_[^/]+\.sql$/;

// E077: lê a major do PostgreSQL de supabase/config.toml (fonte única).
// Se ausente, cai para 17 como fallback seguro, mas o drift-check loga aviso.
function readShadowMajorVersionFromConfig() {
  try {
    const configPath = join(process.cwd(), 'supabase', 'config.toml');
    const content = readFileSync(configPath, 'utf8');
    const m = content.match(/^\[db\][\s\S]*?major_version\s*=\s*(\d+)/m);
    if (m) return parseInt(m[1], 10);
  } catch {
    // config.toml ausente ou ilegível — fallback
  }
  return 17;
}

// Produção roda PG 17.6; sem isto o shadow do CLI usa PG 15 e os GRANTs com
// MAINTAIN (privilégio do PG 17) falham no replay.
// E077: valor lido de supabase/config.toml[db].major_version (não mais literal).
// A 54322 e a porta padrao de qualquer projeto Supabase local: reusa-la faz o
// shadow brigar com containers de outros projetos da maquina.
export const SHADOW_PORT = 54977;
export const SHADOW_MAJOR_VERSION = readShadowMajorVersionFromConfig();

// O shadow do CLI concede ALL em tabelas/sequências/funções novas de `public` a
// anon/authenticated/service_role (privilégios padrão da imagem). O dump só
// emite os GRANTs que existem em produção e nunca um REVOKE de role ausente,
// então sem esta semente o shadow nasce com mais privilégios que o remoto e o
// diff vira milhares de `revoke ... from anon`. Roda antes do baseline; o
// próprio baseline restaura os privilégios padrão de produção no fim do arquivo.
export const REPLAY_SEED_NAME = '00000000000001_drift_replay_seed.sql';
export const REPLAY_OWNER_ROLE_FILE = 'drift_replay_owner_role.sql';
export const REPLAY_GRANTS_FILE = 'drift_replay_grants.sql';

export const REPLAY_SEED_SQL = `-- Semente do replay do db-schema-drift-check (scripts/drift-baseline.mjs).
-- Não é migration do repositório: existe só na pasta temporária do drift-check.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
`;

// O baseline não carrega certos dados de infraestrutura, mas migrations de
// replay dependem deles: linhas do pg_cron usadas por 20261024180003,
// 20261024190001 e 20261027180000, além da associação auth.users →
// supabase_realtime removida por 20261101140001. Em produção esses estados
// vieram antes do baseline; no shadow, que parte do dump sem dados, não existem.
// Esta semente B+1 recria apenas as pré-condições históricas e é idempotente.
export const REPLAY_CRON_SEED_FILE = 'drift_replay_cron_seed.sql';
export const REPLAY_CRON_SEED_SQL = `-- Semente de jobs do pg_cron para o replay (scripts/drift-baseline.mjs).
DO $seed$
DECLARE
  v_id bigint;
  v_n int := 0;
  v_fixed_ids bigint[] := ARRAY[114, 224, 235, 241, 243, 276, 292, 303]::bigint[];
  v_late_ids bigint[] := ARRAY[241, 243, 276, 292, 303]::bigint[];
BEGIN
  IF to_regclass('cron.job') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto-block-offenders') THEN
    PERFORM cron.schedule('auto-block-offenders', '1,6,11,16,21,26,31,36,41,46,51,56 * * * *', 'SELECT 1');
  END IF;
  -- 20261024190001 exige este job com jobid=235. Migrations
  -- posteriores alteram jobs pelos IDs fixos 114/224/241/243/276/292/303.
  -- O role do replay não tem UPDATE em cron.job: avança a sequence por meio da
  -- API pública, preservando somente os IDs que o histórico exige.
  IF to_regclass('cron.job') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'image-dimensions-backfill') THEN
    LOOP
      v_id := cron.schedule('drift-seed-tmp-' || v_n, '0 0 1 1 *', 'SELECT 1');
      v_n := v_n + 1;
      IF NOT (v_id = ANY(ARRAY[114, 224]::bigint[])) THEN
        PERFORM cron.unschedule(v_id);
      END IF;
      EXIT WHEN v_id >= 234;
      IF v_n > 1000 THEN
        RAISE EXCEPTION 'drift replay: não foi possível alcançar o jobid 234';
      END IF;
    END LOOP;
    v_id := cron.schedule('image-dimensions-backfill', '0 * * * *', 'SELECT 1');
    IF v_id <> 235 THEN
      RAISE EXCEPTION 'drift replay: image-dimensions-backfill recebeu jobid %, esperado 235', v_id;
    END IF;
  END IF;
  IF to_regclass('cron.job') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM cron.job WHERE jobid = 235 AND jobname = 'image-dimensions-backfill'
     ) THEN
    RAISE EXCEPTION 'drift replay: jobid 235 não pertence a image-dimensions-backfill';
  END IF;
  -- 20261027180000 exige o job legado presente e inativo antes de reativá-lo
  -- com */10. O dump de schema não preserva linhas de cron.job, então criamos
  -- somente o estado mínimo da pré-condição; a migration real continua sendo
  -- responsável por alterar schedule/active e validar a pós-condição.
  IF to_regclass('cron.job') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'generate-blurhashes') THEN
    v_id := cron.schedule(
      'generate-blurhashes',
      '1,3,5,7,9,11,13,15,17,19,21,23,25,27,29,31,33,35,37,39,41,43,45,47,49,51,53,55,57,59 * * * *',
      'SELECT 1'
    );
    PERFORM cron.alter_job(job_id := v_id, active := false);
  END IF;
  -- Avança até o maior ID fixo restante. Jobs intermediários são removidos;
  -- placeholders nos IDs históricos ficam com comando inofensivo SELECT 1 e
  -- terão apenas o schedule alterado pelas migrations reais.
  IF to_regclass('cron.job') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM unnest(v_late_ids) AS required(jobid)
       WHERE NOT EXISTS (SELECT 1 FROM cron.job AS job WHERE job.jobid = required.jobid)
     ) THEN
    LOOP
      v_id := cron.schedule('drift-seed-tmp-' || v_n, '0 0 1 1 *', 'SELECT 1');
      v_n := v_n + 1;
      IF NOT (v_id = ANY(v_late_ids)) THEN
        PERFORM cron.unschedule(v_id);
      END IF;
      EXIT WHEN NOT EXISTS (
        SELECT 1
        FROM unnest(v_late_ids) AS required(jobid)
        WHERE NOT EXISTS (SELECT 1 FROM cron.job AS job WHERE job.jobid = required.jobid)
      );
      IF v_id >= 303 OR v_n > 1000 THEN
        RAISE EXCEPTION 'drift replay: não foi possível materializar os jobids fixos até 303 (último=%)', v_id;
      END IF;
    END LOOP;
  END IF;
  IF to_regclass('cron.job') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM unnest(v_fixed_ids) AS required(jobid)
       WHERE NOT EXISTS (SELECT 1 FROM cron.job AS job WHERE job.jobid = required.jobid)
     ) THEN
    RAISE EXCEPTION 'drift replay: conjunto de jobids fixos incompleto';
  END IF;
END
$seed$;

-- 20261101140001 prova a remoção de auth.users da publication. O dump de
-- schema preserva a publication, mas não sua lista de tabelas; restaure somente
-- a associação que a migration histórica precisa remover.
-- 20261115230000 insere em public.ai_function_routing com o uuid do modelo
-- escrito a mao ('e375d89c-...'), e ha FK para ai_models(id). O uuid so existe
-- no banco de producao: quem criou a linha foi 20260615210001, com
-- gen_random_uuid() (linha 15), e o baseline e schema-only. No shadow a FK
-- estoura e o supabase db diff inteiro falha. Recria a dupla provedor+modelo
-- com os ids reais de producao (lidos read-only em 2026-11-16), so o que a FK
-- exige; o resto das colunas fica no default.
DO $seed$
BEGIN
  IF to_regclass('public.ai_providers') IS NOT NULL THEN
    INSERT INTO public.ai_providers (id, slug, display_name, api_base_url, api_format, secret_name)
    VALUES ('404b2f04-6e86-4240-997a-ce4390d3cebc'::uuid, 'deepseek', 'DeepSeek',
            'https://api.deepseek.com/v1', 'openai_compatible', 'DEEPSEEK_API_KEY')
    ON CONFLICT (id) DO NOTHING;
  END IF;
  IF to_regclass('public.ai_models') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.ai_providers WHERE id = '404b2f04-6e86-4240-997a-ce4390d3cebc'::uuid) THEN
    INSERT INTO public.ai_models (id, provider_id, model_id, display_name)
    VALUES ('e375d89c-8f14-44c9-892b-d213372dbc44'::uuid,
            '404b2f04-6e86-4240-997a-ce4390d3cebc'::uuid,
            'deepseek-v4-flash', 'DeepSeek V4-Flash')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$seed$;

DO $seed$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL
     AND EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'auth'
         AND tablename = 'users'
     ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE auth.users';
  END IF;
END
$seed$;

-- O baseline ? schema-only: os PRIVILEGIOS/PROPRIET?RIOS do replay passam a ser
-- concedidos por REPLAY_GRANTS_SQL, no in?cio, como o dono hist?rico
-- (role postgres). Sem isso os privil?gios do replay v?m do role que cria cada
-- objeto (o role do CLI), que n?o ? o dono de produ??o: o diff acusa GRANT e
-- mudan?a de dono em toda tabela/fun??o, e pr?-condi??es de migration
-- (current_user/pg_has_role) nunca batem no shadow.
`;


// O dump ? schema-only: `ALTER DEFAULT PRIVILEGES` e `ALTER ... OWNER TO
// postgres` do replay precisam de um role que exista no shadow. Este role NUNCA
// ? usado: o replay roda como o pr?prio role do CLI (que vira dono dos objetos e
// tem os default privileges abaixo).
export const REPLAY_OWNER_ROLE_SQL = `
DO $owner$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    CREATE ROLE postgres NOLOGIN SUPERUSER;
  END IF;
END
$owner$;
`;

export const REPLAY_SCHEMA_GRANTS_FILE = 'drift_replay_schema_grants.sql';
export const REPLAY_SCHEMA_GRANTS_SQL = `
-- Imagem do CLI cria os schemas nao-publicos com default ALL para os roles da
-- plataforma; o dump so emite os GRANTs que existem em producao, entao esse
-- default aparece como revoke em cascata. Producao nao tem esse default.
DO $schema_grants$
DECLARE
  v_schema text;
BEGIN
  FOREACH v_schema IN ARRAY ARRAY['analytics','api','cf_recon','classification_audit','internal','prod_audit','supplier_stricker','ops'] LOOP
    CONTINUE WHEN (SELECT 1 FROM pg_namespace WHERE nspname = v_schema) IS NULL;
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM anon, authenticated, service_role', v_schema);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role', v_schema);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role', v_schema);
  END LOOP;
END
$schema_grants$;
`;

export const REPLAY_GRANTS_SQL = `
-- Pr?-condi??es de GRANT/ACL do replay (ver scripts/drift-baseline.mjs).
-- O estado de partida tem de ser o MESMO que o pg_dump assume: dono com todos os
-- privil?gios e nenhum outro role com nada. O dump emite s? os GRANTs que existem
-- em produ??o (nunca REVOKE ... FROM <role nomeado>), ent?o qualquer privil?gio
-- padr?o a mais no shadow vira centenas de revoke ... from anon/authenticated
-- no diff. Produ??o tamb?m n?o tem default para esses roles: o pg_default_acl de
-- public (medido em 2026-12-15) s? reflete objetos criados depois do ajuste, n?o
-- as ~500 tabelas hist?ricas, cujo ACL real varia por objeto e vem no baseline.
DO $grants$
BEGIN
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
END
$grants$;
`;

const SECRET_PATTERNS = [
  ['jwt', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['supabase-pat', /\bsbp_[a-f0-9]{30,}\b/],
  ['github-token', /\b(?:ghp|gho|ghs)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/],
  ['stripe-key', /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/],
  ['cloudflare-token', /\bcfat_[A-Za-z0-9_-]{20,}\b/],
  ['aws-key', /\bAKIA[0-9A-Z]{16}\b/],
  ['openai-key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/],
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  // Formatos que o schema pode embutir em corpo de função/COMMENT/OPTIONS:
  // chave secreta nova do Supabase (a anon/publishable é pública, esta não),
  // URL de conexão com senha, tokens de Slack/SendGrid/Google e `PASSWORD '…'`.
  ['supabase-secret-key', /\bsb_secret_[A-Za-z0-9_-]{20,}/],
  ['db-url-password', /\bpostgres(?:ql)?:\/\/[^\s:/@'"]+:[^\s@'"]+@/i],
  ['slack-token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['sendgrid-key', /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ['google-api-key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['password-literal', /\bPASSWORD\s+'[^']{4,}'/i],
];

// A anon key é pública por desenho (vai no bundle do front) e o schema vivo
// a embute em public.get_edge_anon_key(); JWT com qualquer outra role
// (service_role, supabase_admin…) ou ilegível continua bloqueando.
export function isPublicAnonJwt(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return payload?.role === 'anon';
  } catch {
    return false;
  }
}

const JWT_GLOBAL = new RegExp(SECRET_PATTERNS[0][1].source, 'g');

// E039: ref do projeto proibido (Lovable Cloud antigo, sem catálogo) e ref canônico
const FORBIDDEN_PROJECT_REF = 'pqpdolkaeqlyzpdpbizo';
const CANONICAL_PROJECT_REF = 'doufsxqlfjyuvxuezpln';

export function findSecrets(sql) {
  const hits = [];
  let hasCanonical = false;
  sql.split('\n').forEach((line, i) => {
    for (const [name, re] of SECRET_PATTERNS) {
      if (!re.test(line)) continue;
      if (name === 'jwt' && (line.match(JWT_GLOBAL) ?? []).every(isPublicAnonJwt)) continue;
      hits.push({ line: i + 1, kind: name });
    }
    // E039: baseline gerado do projeto proibido aborta o export
    if (line.includes(FORBIDDEN_PROJECT_REF)) {
      hits.push({ line: i + 1, kind: 'forbidden-project-ref' });
    }
    if (line.includes(CANONICAL_PROJECT_REF)) hasCanonical = true;
  });
  // E039: baseline sem ref canônico sugere projeto errado
  if (sql.length > 10_000 && !hasCanonical) {
    hits.push({ line: 0, kind: 'missing-canonical-project-ref' });
  }
  return hits;
}

// Ordem por code unit: versões de 14 dígitos e nomes de migration ordenam
// igual ao CLI (que aplica por nome de arquivo).
export const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function maxNumericVersion(versions) {
  const numeric = versions.filter((v) => /^\d{14}$/.test(String(v))).sort(byCodeUnit);
  return numeric.length ? numeric[numeric.length - 1] : null;
}

export function appliedVersionsFromLedger(document) {
  return document.migrations.map((m) => String(m.remote ?? '').trim()).filter(Boolean);
}

// O CLI sai com 0 e corpo vazio/curto em alguns erros de rede; um baseline assim
// giraria um dump que não descreve nada e o próximo drift-check mostraria o
// banco inteiro como drift.
export function looksLikeSchemaDump(sql) {
  return typeof sql === 'string' && sql.length > 10_000 && /^CREATE TABLE\b/m.test(sql);
}

export function buildBaselineSql({ dump, version, projectRef, generatedAt }) {
  return [
    '-- =============================================================================',
    `-- Baseline do schema de produção (${projectRef}) — versão ${version}`,
    `-- Gerado em ${generatedAt} por scripts/export-schema-snapshot.mjs (supabase db dump --linked).`,
    '-- Uso exclusivo: ponto de partida do replay do db-schema-drift-check.',
    '-- NÃO é migration: não aplicar em produção, não copiar para supabase/migrations/.',
    '-- Não contém: dados, jobs do pg_cron, storage, vault, schema auth, publications,',
    '-- event triggers, configurações por role. Não serve para criar ambiente novo.',
    '-- =============================================================================',
    '',
    dump.trimEnd(),
    '',
  ].join('\n');
}

export function ledgerSnapshotName(version) {
  return `${version}_ledger_versions.json`;
}

// Manifesto de integridade das migrations no instante da rotação do baseline:
// versão -> { nome do arquivo, sha256 do arquivo }. Sem ele o baseline é uma
// caixa-preta: o dump é aceito como verdade e uma migration já coberta que muda
// depois da rotação nunca é replayada, então o `db diff` compara o shadow com a
// produção usando a definição ANTIGA do repositório e passa verde.
export function migrationHashesName(version) {
  return `${version}_migration_hashes.json`;
}

// O dump é feito a partir do arquivo em disco; normalizar CRLF evita acusar
// diferença só por causa do checkout (autocrlf no Windows).
export function migrationFileDigest(content) {
  return createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex');
}

function readMigrationHashes(hashesPath, version) {
  const label = migrationHashesName(version);
  let document;
  try {
    document = JSON.parse(readFileSync(hashesPath, 'utf8'));
  } catch (error) {
    throw new Error(`${label} ilegível: ${error.message}`);
  }
  if (!document || typeof document !== 'object') throw new Error(`${label} não é um objeto JSON`);
  if (String(document.baseline_version) !== version) {
    throw new Error(`${label}: baseline_version ${JSON.stringify(document.baseline_version)} difere da versão do arquivo (${version})`);
  }
  const { files } = document;
  if (!Array.isArray(files)) throw new Error(`${label}: "files" ausente ou não é uma lista`);
  const byVersion = new Map();
  for (const entry of files) {
    const name = entry && entry.name;
    const digest = entry && entry.sha256;
    const match = MIGRATION_RE.exec(String(name));
    if (!match) throw new Error(`${label}: nome de migration inválido: ${JSON.stringify(name)}`);
    if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) {
      throw new Error(`${label}: hash inválido para ${name}`);
    }
    byVersion.set(match[1], { name, digest });
  }
  return byVersion;
}

export function findBaseline(rootDir) {
  const dir = join(rootDir, BASELINE_DIR);
  if (!existsSync(dir)) return null;
  const found = readdirSync(dir).filter((f) => BASELINE_NAME_RE.test(f)).sort(byCodeUnit);
  if (found.length > 1) throw new Error(`mais de um baseline em ${BASELINE_DIR}: ${found.join(', ')}`);
  if (!found.length) return null;
  const version = BASELINE_NAME_RE.exec(found[0])[1];
  const ledgerPath = join(dir, ledgerSnapshotName(version));
  if (!existsSync(ledgerPath)) throw new Error(`baseline ${found[0]} sem ${ledgerSnapshotName(version)}`);
  const snapshot = readLedgerSnapshot(ledgerPath, version);
  const hashesPath = join(dir, migrationHashesName(version));
  const hashes = existsSync(hashesPath) ? readMigrationHashes(hashesPath, version) : null;
  return {
    version,
    file: join(dir, found[0]),
    name: found[0],
    versions: new Set(snapshot.versions),
    hashes,
    hashesPath: hashes ? hashesPath : null,
  };
}

// Um JSON sem `versions` (ou com versões que não são texto) viraria um Set vazio
// e o drift-check replayaria o histórico inteiro por cima do baseline.
function readLedgerSnapshot(ledgerPath, version) {
  const label = ledgerSnapshotName(version);
  let document;
  try {
    document = JSON.parse(readFileSync(ledgerPath, 'utf8'));
  } catch (error) {
    throw new Error(`${label} ilegível: ${error.message}`);
  }
  if (!document || typeof document !== 'object') throw new Error(`${label} não é um objeto JSON`);
  if (String(document.baseline_version) !== version) {
    throw new Error(`${label}: baseline_version ${JSON.stringify(document.baseline_version)} difere da versão do arquivo (${version})`);
  }
  const { versions } = document;
  if (!Array.isArray(versions) || !versions.length || !versions.every((v) => typeof v === 'string' && v.trim())) {
    throw new Error(`${label}: "versions" ausente, vazio ou com item que não é texto`);
  }
  return document;
}

// Replaya toda versão aplicada que não estava no ledger quando o baseline foi
// gerado — inclusive versões numericamente menores que B aplicadas depois do
// dump. A ordem relativa entre elas é a das versões originais.
export function selectReplayMigrations({ files, baselineVersions, appliedVersions }) {
  const applied = new Set(appliedVersions);
  return files
    .map((f) => ({ f, m: MIGRATION_RE.exec(f) }))
    .filter(({ m }) => m && applied.has(m[1]) && !baselineVersions.has(m[1]))
    .map(({ f }) => f)
    .sort(byCodeUnit);
}

/**
 * sha256 de cada arquivo de `supabase/migrations/` cuja versão está em `versions`.
 * Lista de objetos (e não mapa nome→hash) de propósito: com o mapa, um nome de
 * migration com "api"/"key" dividia a linha do JSON com o hash e o Gate E23
 * (gitleaks, regra generic-api-key) acusava 90 falsos positivos.
 */
export function collectMigrationDigests({ rootDir, versions }) {
  const migrationsDir = join(rootDir, 'supabase', 'migrations');
  const wanted = new Set(versions);
  const digests = [];
  for (const name of readdirSync(migrationsDir)) {
    const match = MIGRATION_RE.exec(name);
    if (!match || !wanted.has(match[1])) continue;
    digests.push({ name, sha256: migrationFileDigest(readFileSync(join(migrationsDir, name), 'utf8')) });
  }
  return digests.sort((a, b) => byCodeUnit(a.name, b.name));
}

/**
 * Migrations cuja versão JÁ está coberta pelo dump (portanto nunca replayadas)
 * mas cujo arquivo mudou depois da rotação do baseline. É o ponto cego do
 * `selectReplayMigrations`: o dump representa o estado do arquivo na data da
 * rotação; se o arquivo muda depois, o repositorio passa a declarar um schema
 * que nem o shadow nem a produção têm, e o drift-check (que confia no dump)
 * fica verde. Aqui isso vira erro explícito.
 *
 * Sem manifesto (`hashes === null`, baselines rotacionados antes desta
 * checagem existir) devolve `manifestMissing: true` e nada é julgado.
 */
export function findEditedSnapshotMigrations({ rootDir, baseline }) {
  const migrationsDir = join(rootDir, 'supabase', 'migrations');
  const present = new Set(readdirSync(migrationsDir));
  if (!baseline.hashes) {
    return { covered: baseline.versions.size, changed: [], missing: [], manifestMissing: true };
  }
  const changed = [];
  const missing = [];
  for (const version of baseline.versions) {
    const entry = baseline.hashes.get(version);
    if (!entry) continue; // versão sem arquivo na rotação (ex.: 001, 20260712)
    if (!present.has(entry.name)) {
      missing.push(entry.name);
      continue;
    }
    const digest = migrationFileDigest(readFileSync(join(migrationsDir, entry.name), 'utf8'));
    if (digest !== entry.digest) changed.push(entry.name);
  }
  return {
    covered: baseline.versions.size,
    changed: changed.sort(byCodeUnit),
    missing: missing.sort(byCodeUnit),
    manifestMissing: false,
  };
}

// O shadow aplica em ordem de nome; tudo que vem depois do baseline ganha
// versão B+1, B+2, … preservando a ordem e o nome original.
export function replayFileName(baselineVersion, index, original) {
  const version = (BigInt(baselineVersion) + BigInt(index + 1)).toString().padStart(14, '0');
  return `${version}_${original}`;
}

// O Supabase CLI aplica migrations de replay via pipeline do libpq. PostgreSQL
// recusa CREATE INDEX CONCURRENTLY nesse modo, embora a mesma migration seja
// válida no workflow oficial (sessão standalone). No shadow descartável não há
// tráfego concorrente; remover apenas CONCURRENTLY preserva o índice resultante
// sem alterar o arquivo histórico nem esconder outros erros SQL.
export const REPLAY_PIPELINE_REWRITES = new Map([
  ['20261101140003_sb0006_index_kit_fk_user_id.sql', { concurrentlyIndexes: 2 }],
  ['20261113235000_perf_idx_products_active_created_at_desc.sql', { concurrentlyIndexes: 1 }],
  ['20261114014100_idx_fk_stock_and_missing_perf_indexes.sql', { concurrentlyIndexes: 11 }],
  ['20261114160000_perf_idx_sds_restock_counts.sql', { concurrentlyIndexes: 1 }],
  ['20261115130000_idx_sds_summary_date_supplier_include.sql', { concurrentlyIndexes: 1 }],
  ['20261125173000_idx_sds_summary_date_supplier_aplicavel.sql', { concurrentlyIndexes: 1 }],
  // O drop dos 48 índices do PERF-005 cai na mesma recusa do pipeline (SQLSTATE
  // 25001), só que no DROP. No shadow descartável não há tráfego concorrente:
  // sem CONCURRENTLY o replay reproduz o mesmo schema, sem tocar no arquivo
  // histórico nem esconder outros erros SQL.
  ['20261126030000_perf005_drop_unused_indexes_concurrently.sql', { concurrentlyDrops: 48 }],
  // A 20261013180500 apagou em produção 14 tabelas que o dump de 2026-12-02
  // (baseline atual) ainda traz. Sem esta reescrita o replay do baseline as
  // recria e o REVOKE da 20261204233000, que as lista, falha com
  // `relation "public.cnpj_backfill_audit" does not exist` — o E40 fica
  // vermelho em toda PR desde a aplicação da 20261013180500 (05/12).
  // O dump representa o estado ANTES dessas versões; removê-las da cópia do
  // replay reproduz o schema vivo. O arquivo histórico e a produção não mudam.
  ['20261013180500_incidente_2026_10_13_drop_tabelas_backup_vencidas.sql', { tableDrops: 14 }],
  // Migrations de ?ndice que entraram no repo depois do allowlist: todas usam
  // CONCURRENTLY e quebravam o replay do E40 com SQLSTATE 25001
  // (`supabase db diff` aplica as migrations via pipeline do libpq). No shadow
  // descart?vel n?o h? tr?fego concorrente ? sem CONCURRENTLY o ?ndice resultante
  // ? o mesmo. Contagem fail-closed: editar o arquivo hist?rico passa a falhar alto.
  ['20260602030000_fix_duplicate_indexes_drop.sql', { concurrentlyDrops: 20 }],
  ['20260604000003_add_compound_indexes_performance.sql', { concurrentlyIndexes: 9 }],
  ['20260623171200_drop_cold_indexes_products.sql', { concurrentlyDrops: 4 }],
  ['20261018170000_e069_drop_redundant_prefix_index.sql', { concurrentlyDrops: 1 }],
  ['20261108223000_add_stock_daily_summary_date_index.sql', { concurrentlyIndexes: 1 }],
  ['20261127010000_perf_fk_indexes_51.sql', { concurrentlyIndexes: 51 }],
  ['20261211100000_perf_b31_product_images_keyset_cobrindo.sql', { concurrentlyIndexes: 1 }],
  ['20261211100100_perf_b31_vss_keyset_cobrindo_ativas.sql', { concurrentlyIndexes: 1 }],
  ['20261211100200_perf_b31_stock_daily_summary_produto_data_cobrindo.sql', { concurrentlyIndexes: 1 }],
  ['20261211100300_perf_b31_products_vivos_para_inteligencia.sql', { concurrentlyIndexes: 1 }],
]);

  // O shadow do CLI nasce com privilégio que a produção não tem e que o role do
// replay não consegue revogar: `CREATE EXTENSION pg_stat_statements` encontra a
// extension já instalada pela imagem, cujo ACL medido é
// `{supabase_admin=...,=r/supabase_admin,postgres=...}` — ou seja SELECT para
// PUBLIC, herdado por `anon`. Medido no replay: has_table_privilege('anon', ...)
// = true; em produção = false. O role do replay é `postgres` sem superuser e sem
// membership em `supabase_admin` (owner do objeto): REVOKE, ALTER OWNER e
// SET ROLE falham (este último com "permission denied to set role"), e o REVOKE
// de PUBLIC apenas emite warning sem efeito. Como não há privilégio para alinhar
// o ACL do shadow, a cópia temporária neutraliza só esta checagem; o arquivo
// histórico e a produção mantêm a trava ativa. O find/replace é verificado para
// que uma mudança futura na migration falhe em vez de passar em silêncio.
const REPLAY_PLATFORM_ACL_CAVEAT = new Map([
  [
    '20261125131000_tripwire_anon_v5_reconcilia.sql',
    {
      statement: "WHERE has_table_privilege('anon', 'extensions.pg_stat_statements'::regclass, 'SELECT');",
      replacement: 'WHERE false; -- replay: ACL de extensao gerida pela plataforma',
    },
  ],
]);

function neutralizarAclDePlataforma(fileName, sql) {
  const caveat = REPLAY_PLATFORM_ACL_CAVEAT.get(fileName);
  if (!caveat) return sql;
  const ocorrencias = sql.split(caveat.statement).length - 1;
  if (ocorrencias !== 1) {
    throw new Error(
      `${fileName}: esperada 1 ocorrencia da checagem de ACL de plataforma; encontrada(s) ${ocorrencias}. ` +
        'A migration mudou: revise REPLAY_PLATFORM_ACL_CAVEAT antes de replayar.',
    );
  }
  return sql.replace(caveat.statement, caveat.replacement);
}

// Migrations de DADOS com conferência de contagem: na produção a conferência
// protege a aplicação (ex.: "esperava 306 produtos"), mas o shadow do replay só
// tem o schema, sem linhas, e a conta dá 0 — a migration abortaria e derrubaria o
// E40 em toda PR até a próxima rotação do baseline. Só a cópia do replay troca a
// condição da conferência por `false`; o arquivo histórico e a produção mantêm a
// trava. Fail-closed: exige exatamente 1 ocorrência do trecho.
const REPLAY_DATA_ASSERTION_CAVEAT = new Map([
  [
    '20261205151500_categoria_squeeze_canetas_metal.sql',
    {
      statement: 'IF v <> 306 THEN',
      replacement: 'IF false THEN -- replay: shadow sem dados, conferência só vale em produção',
    },
  ],
]);

function neutralizarConferenciaDeDados(fileName, sql) {
  const caveat = REPLAY_DATA_ASSERTION_CAVEAT.get(fileName);
  if (!caveat) return sql;
  const ocorrencias = sql.split(caveat.statement).length - 1;
  if (ocorrencias !== 1) {
    throw new Error(
      `${fileName}: esperada 1 ocorrencia da conferência de dados; encontrada(s) ${ocorrencias}. ` +
        'A migration mudou: revise REPLAY_DATA_ASSERTION_CAVEAT antes de replayar.',
    );
  }
  return sql.replace(caveat.statement, caveat.replacement);
}

// Migration puramente de DADOS: o shadow do replay tem o schema e nenhuma linha,
// então `SELECT ... INTO STRICT` devolve P0002 e derruba o E40 em toda PR até a
// próxima rotação do baseline (db-schema-drift-check de 14/12, baseline
// 20261224200000, migration 20261211011000_corrige_categoria_38_produtos). O E40
// compara SCHEMA; um arquivo sem nenhum DDL não muda o que ele mede, então a
// cópia do replay vira no-op. Fail-closed: DDL no arquivo aborta em vez de ser
// ignorado em silêncio.
const REPLAY_DATA_ONLY_MIGRATIONS = new Set([
  '20261211011000_corrige_categoria_38_produtos.sql',
]);

const DDL_STATEMENT =
  /^\s*(?:CREATE|ALTER|DROP|GRANT|REVOKE|COMMENT\s+ON|TRUNCATE|CLUSTER|REINDEX|SECURITY\s+LABEL)\b/i;

function pularMigrationSoDeDados(fileName, sql) {
  if (!REPLAY_DATA_ONLY_MIGRATIONS.has(fileName)) return sql;
  const ddl = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--') && DDL_STATEMENT.test(line));
  if (ddl.length !== 0) {
    throw new Error(
      `${fileName}: marcada como só de dados no replay, mas tem DDL ("${ddl[0].trim().slice(0, 60)}"). ` +
        'Revise REPLAY_DATA_ONLY_MIGRATIONS antes de replayar.',
    );
  }
  return `-- replay: ${fileName} é só de dados (o shadow não tem linhas); nada de schema a reconstruir\n`;
}

// Migration de DADOS que tamb?m toca schema em `COMMENT ON` (coment?rio n?o entra
// no `db diff`, mas ? DDL e n?o pode ser descartado em sil?ncio). O shadow do
// replay tem o schema e nenhuma linha, ent?o as cargas recusam
// ("carga recusada: N regra(s) com categoria/grupo de material nao achado") e
// derrubam o E40 em toda PR at? a pr?xima rota??o do baseline (db-schema-drift-check
// de 15/12, baseline 20261224200000, migration 20261219110000_r1_carga_siglas_e_cores).
// A c?pia do replay preserva s? as linhas de `COMMENT ON`; o resto vira no-op.
// Fail-closed: cada trecho precisa ocorrer exatamente uma vez, e s? `COMMENT ON`
// pode ser DDL ? qualquer outro DDL aborta em vez de sumir.
const REPLAY_DATA_WITH_COMMENTS = new Map([
  [
    '20261219110000_r1_carga_siglas_e_cores.sql',
    {
      // Pr?-condi??o da carga: PR 1 aplicada. O shadow tem o schema.
      statements: [
        [
          "    RAISE EXCEPTION 'carga recusada: a fundacao da R1 (20261219100000) nao esta aplicada';",
          "    RAISE EXCEPTION 'carga recusada: a fundacao da R1 (20261219100000) nao esta aplicada'; -- replay: mantida (s? schema)",
        ],
        // J? existe c?digo Promo emitido em produ??o ? no shadow nunca h? linha.
        [
          "    RAISE EXCEPTION 'carga recusada: ja existe codigo Promo emitido';",
          "    RAISE EXCEPTION 'carga recusada: ja existe codigo Promo emitido'; -- replay: mantida (s? dados)",
        ],
      ],
      // O shadow nasce do baseline (dados ausentes): tanto a confer?ncia quanto o
      // INSERT que l? os ids achados s? valem em produ??o e saem da c?pia do replay.
      statements: [
        [
          '    RAISE EXCEPTION \'carga recusada: a fundacao da R1 (20261219100000) nao esta aplicada\';',
          '    RAISE EXCEPTION \'carga recusada: a fundacao da R1 (20261219100000) nao esta aplicada\'; -- replay: mantida (s? schema)',
        ],
        [
          '    RAISE EXCEPTION \'carga recusada: ja existe codigo Promo emitido\';',
          '    RAISE EXCEPTION \'carga recusada: ja existe codigo Promo emitido\'; -- replay: mantida (s? dados)',
        ],
      ],
    },
  ],
]);

// Migration que s? publica cron/trigger de edge function: exige base URL
// (`get_edge_functions_base_url()`) e secret de dispatch, que o shadow
// schema-only n?o tem. A migration ? reescrita para ler a MESMA configura??o com
// os mesmos nomes de GUC/secret, s? que de um GUC semeado (URL fixa de replay):
// a reescrita ? puramente textual e fail-closed (1 ocorr?ncia por trecho).
export const REPLAY_EDGE_BASE_URL = 'https://drift-replay.invalid.supabase.co';
const REPLAY_EDGE_URL_FUNCTION_CALL = /public\.get_edge_functions_base_url\(\)/g;
// Secret de servi?o (dispatch interno): idem, sempre existe em produ??o.
const REPLAY_EDGE_SECRET_FUNCTION_CALL = /public\.get_edge_function_secret\(\s*'([^']*)'\s*\)/g;

const COMMENT_ON_STATEMENT = /^\s*COMMENT\s+ON\b/i;
// `CREATE TEMP TABLE ... ON COMMIT DROP` morre no fim da migration: n?o sobra no schema.
const TEMP_TABLE_STATEMENT = /^\s*CREATE\s+(?:TEMP|TEMPORARY)\s+TABLE\b/i;
const DO_BLOCK_STATEMENT = /^\s*DO\s+\$/i;
const INSERT_STATEMENT = /^\s*INSERT\s+INTO\b/i;

// Migration que s? CONFERE o md5 dos corpos vivos (n?o grava nenhuma fun??o: as
// grava??es de corpo dependem do estado medido em produ??o). O shadow nasce do
// baseline, n?o do banco vivo, ent?o o md5 nunca bate e o replay aborta em toda PR.
// Neutralizada no replay s? se for de fato s? confer?ncia (nenhum CREATE/ALTER
// FUNCTION): qualquer DDL de schema aborta. Mesmo padr?o fail-closed, 1 ocorr?ncia.
const REPLAY_CHECK_ONLY_MIGRATIONS = new Map([
  [
    '20261220185000_medallion_restaura_6_funcoes_regredidas.sql',
    {
      blocks: [['DO $restaura$', '$restaura$;'], ['DO $pos$', '$pos$;']],
    },
  ],
]);

const FUNCTION_DDL_STATEMENT =
  /^\s*(?:CREATE(?:\s+OR\s+REPLACE)?|ALTER|DROP)\s+FUNCTION\b/i;

// Quebra em statements por `;` fora de corpo com tag (`$$`, `$do$`), de literal
// entre aspas, de coment?rio de linha e de bloco. Varredura car?ter a car?ter:
// regex sobre SQL com dollar-quote e aspas n?o ? confi?vel.
function separarStatements(sql) {
  const partes = [];
  let atual = '';
  let aspas = false;
  let comentarioLinha = false;
  let comentarioBloco = false;
  let tag = null;
  for (let i = 0; i < sql.length; i += 1) {
    const c = sql[i];
    const prox = sql[i + 1];
    if (comentarioLinha) {
      atual += c;
      if (c === '\n') comentarioLinha = false;
      continue;
    }
    if (comentarioBloco) {
      atual += c;
      if (c === '*' && prox === '/') {
        atual += prox;
        i += 1;
        comentarioBloco = false;
      }
      continue;
    }
    if (tag) {
      atual += c;
      if (c === '$' && sql.startsWith(tag, i)) {
        atual += tag.slice(1);
        i += tag.length - 1;
        tag = null;
      }
      continue;
    }
    if (aspas) {
      atual += c;
      if (c === "'") {
        if (prox === "'") {
          atual += prox;
          i += 1;
        } else aspas = false;
      }
      continue;
    }
    if (c === '-' && prox === '-') {
      atual += c + prox;
      i += 1;
      comentarioLinha = true;
      continue;
    }
    if (c === '/' && prox === '*') {
      atual += c + prox;
      i += 1;
      comentarioBloco = true;
      continue;
    }
    if (c === "'") {
      atual += c;
      aspas = true;
      continue;
    }
    if (c === '$') {
      const m = /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (m) {
        tag = m[0];
        atual += m[0];
        i += m[0].length - 1;
        continue;
      }
    }
    if (c === ';') {
      partes.push(atual);
      atual = '';
      continue;
    }
    atual += c;
  }
  if (atual.trim()) partes.push(atual);
  return partes.map((texto) => texto.trim()).filter(Boolean);
}

// Seeds de dados de referencia que a producao tem e o shadow (schema-only) nao.
// Fail-closed: so cria a linha se a tabela existir e nao houver o codigo.
const REPLAY_REFERENCE_SEEDS = [
  {
    tabela: 'suppliers',
    colunas: ['id', 'code', 'name'],
    linhas: [
      ['STRICKER', 'Stricker'],
      ['SPOT', 'Spot'],
    ],
    conflito: ['code'],
  },
];

function tabelaExisteNoBaseline(sql, tabela) {
  const alvo = new RegExp(
    `create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?\"?public\"?\\s*\\.\\s*\"?${tabela}\"?\\b`,
    'i',
  );
  return alvo.test(sql);
}

function sqlSemearReferencia(sql) {
  const partes = [];
  for (const seed of REPLAY_REFERENCE_SEEDS) {
    if (!tabelaExisteNoBaseline(sql, seed.tabela)) continue;
    const valores = seed.linhas
      .map((linha) => `(gen_random_uuid(), ${linha.map((valor) => `'${valor.replace(/'/g, "''")}'`).join(', ')})`)
      .join(', ');
    partes.push(
      `INSERT INTO public.${seed.tabela} (${seed.colunas.join(', ')}) VALUES ${valores} ` +
        `ON CONFLICT (${seed.conflito.join(', ')}) DO NOTHING;`,
    );
  }
  if (partes.length === 0) return '';
  return `\n-- replay: seeds de referencia\n${partes.join('\n')}\n`;
}

function pularCargaDeDadosPreservandoComentarios(fileName, sql) {
  const caveat = REPLAY_DATA_WITH_COMMENTS.get(fileName);
  if (!caveat) return sql;
  let output = sql;
  for (const [trecho, substituto] of caveat.statements ?? []) {
    const ocorrencias = output.split(trecho).length - 1;
    if (ocorrencias !== 1) {
      throw new Error(
        `${fileName}: esperada 1 ocorrencia de "${trecho.slice(0, 60)}"; encontrada(s) ${ocorrencias}. ` +
          'Revise REPLAY_DATA_WITH_COMMENTS antes de replayar.',
      );
    }
    output = output.replace(trecho, substituto);
  }
  if (caveat.dataAssertion) {
    const { statement, replacement } = caveat.dataAssertion;
    if (output.split(statement).length - 1 !== 1) {
      throw new Error(
        `${fileName}: esperada 1 ocorrencia de "${statement}"; a migration mudou. ` +
          'Revise REPLAY_DATA_WITH_COMMENTS antes de replayar.',
      );
    }
    output = output.replace(statement, replacement);
  }
  const mantidos = [];
  for (const texto of separarStatements(output)) {
    // Coment?rio de cabe?alho precede o pr?prio statement no mesmo trecho: a
    // classifica??o olha o statement, n?o o coment?rio.
    const corpo = texto.replace(/^(?:\s*--[^\n]*\n)+/, '').trimStart();
    if (!corpo) {
      mantidos.push(texto);
      continue;
    }
    const primeira = corpo;
    if (COMMENT_ON_STATEMENT.test(primeira)) {
      mantidos.push(texto);
      continue;
    }
    if (TEMP_TABLE_STATEMENT.test(primeira)) continue;
    // INSERT que l? o resultado da confer?ncia (tabela temp): sem dados no shadow.
    if (INSERT_STATEMENT.test(primeira)) continue;
    // Carga em bloco anonimo: o `DO` faz o pr?-check e o INSERT no mesmo statement
    // (o schema do shadow n?o tem os dados de produ??o, ent?o a carga aborta).
    if (DO_BLOCK_STATEMENT.test(primeira)) continue;
    if (DDL_STATEMENT.test(primeira)) {
      throw new Error(
        `${fileName}: carga com DDL "${primeira.slice(0, 60)}" fora de COMMENT ON; ` +
          'n?o pode ser reduzida a dados. Revise REPLAY_DATA_WITH_COMMENTS.',
      );
    }
  }
  return mantidos.length ? `${mantidos.join(';\n')};\n` : '';
}

function pularMigrationSoDeConferencia(fileName, sql) {
  const caveat = REPLAY_CHECK_ONLY_MIGRATIONS.get(fileName);
  if (!caveat) return sql;
  let out = sql;
  for (const [abertura, fechamento] of caveat.blocks) {
    if (out.split(abertura).length - 1 !== 1 || out.split(fechamento).length - 1 !== 1) {
      throw new Error(
        `${fileName}: esperado 1 bloco "${abertura}"; a migration mudou. ` +
          'Revise REPLAY_CHECK_ONLY_MIGRATIONS antes de replayar.',
      );
    }
  }
  for (const [abertura, fechamento] of caveat.blocks) {
    const inicio = out.indexOf(abertura);
    const fim = out.indexOf(fechamento, inicio);
    const bloco = out.slice(inicio, fim + fechamento.length);
    if (FUNCTION_DDL_STATEMENT.test(bloco.replace(/^\s*--.*$/gm, ''))) {
      throw new Error(
        `${fileName}: bloco "${abertura}" tem DDL de fun??o; n?o ? s? confer?ncia. ` +
          'Revise REPLAY_CHECK_ONLY_MIGRATIONS.',
      );
    }
    out = out.slice(0, inicio) + out.slice(fim + fechamento.length);
  }
  const schemado = separarStatements(out).filter((texto) => {
    const primeira = texto.trimStart();
    return !primeira.startsWith('--') && DDL_STATEMENT.test(primeira) && !TEMP_TABLE_STATEMENT.test(primeira);
  });
  if (schemado.length !== 0) {
    throw new Error(
      `${fileName}: confere md5 mas tem DDL de schema ("${schemado[0].slice(0, 60)}"); ` +
        'n?o pode ser neutralizada no replay. Revise REPLAY_CHECK_ONLY_MIGRATIONS.',
    );
  }
  // Remove tamb?m os `CREATE TEMP TABLE`, que n?o sobrevivem ao fim da migration.
  const resto = separarStatements(out).filter((texto) => !TEMP_TABLE_STATEMENT.test(texto.trimStart()));
  return resto.length ? `${resto.join(';\n')};\n` : '';
}
// Toda chamada a `get_edge_functions_base_url()` no replay passa a ler um GUC
// semeado pela semente de grants; o nome do GUC e o resto da migration ficam
// iguais. Sem chamada no arquivo, nada muda.
function neutralizarBaseUrlDeEdge(sql) {
  return sql
    .split('\n')
    .map((linha) =>
      linha
        .replace(REPLAY_EDGE_URL_FUNCTION_CALL, `'${REPLAY_EDGE_BASE_URL}'::text`)
        .replace(REPLAY_EDGE_SECRET_FUNCTION_CALL, (_m, nome) => `'${nome}'::text`),
    )
    .join('\n');
}

export function sanitizeReplayMigration(fileName, sql) {
  // Alguns editores gravam um BOM UTF-8. O PostgreSQL/libpq interpreta U+FEFF
  // como token inválido quando ele abre a migration. Normalize somente a cópia
  // temporária do replay; o arquivo histórico e qualquer U+FEFF interno ficam intactos.
  const normalizedSql = sql.startsWith('\uFEFF') ? sql.slice(1) : sql;
  const comBaseUrl = neutralizarBaseUrlDeEdge(normalizedSql);
  const semCarga = pularMigrationSoDeConferencia(fileName, pularCargaDeDadosPreservandoComentarios(
    fileName,
    pularMigrationSoDeDados(
      fileName,
      neutralizarConferenciaDeDados(
        fileName,
        neutralizarAclDePlataforma(fileName, comBaseUrl),
      ),
    ),
  ));
  const replaySql = sqlSemearReferencia(semCarga) + semCarga;
  const rules = REPLAY_PIPELINE_REWRITES.get(fileName);
  if (!rules) return replaySql;

  let output = replaySql;
  if (rules.concurrentlyIndexes !== undefined) {
    output = removerConcurrently(
      output,
      /^(\s*CREATE\s+(?:UNIQUE\s+)?INDEX)\s+CONCURRENTLY\b/gim,
      rules.concurrentlyIndexes,
      `${fileName}: esperado(s) ${rules.concurrentlyIndexes} CREATE INDEX CONCURRENTLY no replay`,
    );
  }
  if (rules.concurrentlyDrops !== undefined) {
    output = removerConcurrently(
      output,
      /^(\s*DROP\s+INDEX)\s+CONCURRENTLY\b/gim,
      rules.concurrentlyDrops,
      `${fileName}: esperado(s) ${rules.concurrentlyDrops} DROP INDEX CONCURRENTLY no replay`,
    );
  }
  if (rules.tableDrops !== undefined) {
    output = removerTableDrops(output, rules.tableDrops, `${fileName}: esperado(s) ${rules.tableDrops} DROP TABLE no replay`);
  }
  return output;
}

// O baseline atual pode ser ANTERIOR à aplicação de uma migration que ele
// mesmo nunca continha (versão menor que B aplicada depois do dump). O replay
// então recria o que a produção já apagou, e qualquer migration posterior que
// cite o objeto — um REVOKE em lote, por exemplo — quebra no shadow com
// `relation ... does not exist`, derrubando o E40 em toda PR até a próxima
// rotação. O dump representa o estado anterior a essas versões, então a remoção
// é só na cópia do replay. Fail-closed: o número de DROP TABLE é conferido para
// que uma edição futura da migration falhe em vez de divergir em silêncio.
function removerTableDrops(sql, expected, contexto) {
  let rewritten = 0;
  const output = sql.replace(/^[ \t]*DROP\s+TABLE\s+IF\s+EXISTS\s+[^;\n]+;[ \t]*\n?/gim, () => {
    rewritten += 1;
    return '';
  });
  if (rewritten !== expected) throw new Error(`${contexto}; encontrado(s) ${rewritten}`);
  return output;
}

// Contagem fail-closed: a cópia do replay só é reescrita se o arquivo histórico
// tiver exatamente o número de CONCURRENTLY previsto. Arquivo editado depois da
// entrada no allowlist falha alto em vez de divergir em silêncio.
function removerConcurrently(sql, pattern, expected, contexto) {
  let rewritten = 0;
  const output = sql.replace(pattern, (statement) => {
    rewritten += 1;
    return statement.replace(/\s+CONCURRENTLY$/i, '');
  });
  if (rewritten !== expected) {
    throw new Error(`${contexto}; encontrado(s) ${rewritten}`);
  }
  return output;
}

// O bloco de ACL roda em B-1, quando so os schemas que o CLI pre-cria existem:
// os GRANTs aplicam isolados, e um objeto que ainda nao existe (schema inteiro ou
// tabela criada no baseline) so gera aviso, nunca derruba o replay.
// Estado canonico de producao, dumpado na mesma execucao do `db diff`. O migra
// reemite `revoke`/`drop policy`/`create or replace function` para objetos que
// existem no linked exatamente como o replay os deixou (medido: ACL de
// cf_recon/supplier_stricker e as 6 policies admin_only batem byte a byte com
// producao e o diff ainda os acusa). O `filter-diff` usa este dump para
// descartar esse ruido; o que nao bater com o dump continua sendo drift.
export const CANONICAL_DUMP_FILE = 'drift-canonical.sql';
export const CANONICAL_PRIVILEGE_FILE = 'drift-canonical-privileges.sql';

// Mesma lista de schemas que o gate E40 compara.
export const CANONICAL_DUMP_SCHEMAS = [
  'public', 'analytics', 'api', 'cf_recon', 'classification_audit', 'internal', 'prod_audit', 'supplier_stricker', 'ops',
];

const PRIV_BY_KEYWORD = {
  select: 'r',
  insert: 'a',
  update: 'w',
  delete: 'd',
  truncate: 'D',
  references: 'x',
  trigger: 't',
  maintain: 'm',
};

function expandirPrivilegios(lista) {
  const out = new Set();
  for (const bruto of lista.split(',')) {
    const p = bruto.trim().toLowerCase();
    if (!p) continue;
    if (p === 'all' || p === 'all privileges') {
      for (const c of Object.values(PRIV_BY_KEYWORD)) out.add(c);
    } else if (PRIV_BY_KEYWORD[p]) {
      out.add(PRIV_BY_KEYWORD[p]);
    }
  }
  return out;
}

// Assinatura comparavel de uma funcao: nome + aridade + corpo normalizado. O
// `db diff` reescreve palavra-chave e indentacao (RETURNS vs returns), entao a
// comparacao ignora caixa das palavras-chave e colapso de espaco no corpo.
function normalizarCorpoFuncao(texto) {
  return texto
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    // `supabase db dump` remove linhas de comentario do corpo; sem remover dos
    // dois lados toda funcao com comentario viraria drift falso.
    .filter((l) => l && !l.startsWith('--'))
    .join('\n')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function assinaturaFuncao(stmt) {
  const cabecalho = stmt.match(
    /^\s*create\s+(?:or\s+replace\s+)?function\s+(?:"([^"]+)"|([A-Za-z0-9_]+))\s*\.\s*(?:"([^"]+)"|([A-Za-z0-9_]+))\s*\(([^)]*)\)/i,
  );
  if (!cabecalho) return null;
  const schema = (cabecalho[1] ?? cabecalho[2] ?? '').toLowerCase();
  const nome = (cabecalho[3] ?? cabecalho[4] ?? '').toLowerCase();
  const args = cabecalho[5].trim();
  const aridade = !args ? 0 : args.split(',').length;
  const corpo = stmt.match(/AS\s+(\$[A-Za-z0-9_]*\$)([\s\S]*)\1\s*;?\s*$/i);
  const corpoNorm = normalizarCorpoFuncao(corpo ? corpo[2] : stmt);
  return { chave: `${schema}.${nome}/${aridade}`, corpoNorm };
}

// Indices do dump canonico: policies, ACL de tabela e corpos de funcao.
// O dump de producao NAO serve de referencia para privilegio: `supabase db dump
// --schema` filtra as linhas de `pg_class` pelo schema, mas as de `pg_init_privs`
// (que carregam o estado de privilegio de objetos criados com `REVOKE` explicito)
// ficam de fora. Resultado medido: `stock_daily_summary`/`stock_snapshots` saem
// no dump como `GRANT SELECT` para `authenticated` e em producao o SELECT nao
// existe. Privilegio e policy, portanto, sao medidos direto no banco.
export const CANONICAL_PRIVILEGE_TEMPLATE = join('supabase', 'baseline', 'drift-canonical-probe.sql');

const PRIVILEGIO_POR_PAPEL = ['anon', 'authenticated', 'service_role'];

// Mesmos statements do dump (nome citado, minusculo) para o parser de
// loadCanonicalState reaproveitar o mesmo caminho.
export function buildCanonicalPrivilegeSql(schemas) {
  const lista = schemas.map((s) => `'${s.replace(/'/g, "''")}'`).join(', ');
  const papeis = PRIVILEGIO_POR_PAPEL.map((r) => `'${r}'`).join(', ');
  return [
    '-- Gerado pelo drift-check: estado canonico de privilegio e policy medido',
    '-- direto no banco (o dump de schema nao devolve pg_init_privs).',
    `with schemas(n) as (select unnest(array[${lista}])),`,
    `     papeis(r) as (select unnest(array[${papeis}])),`,
    '     tabelas as (',
    '       select n.nspname as esquema, c.relname as nome',
    '       from pg_class c join pg_namespace n on n.oid = c.relnamespace',
    "       where n.nspname in (select n from schemas) and c.relkind in ('r', 'p', 'v', 'm', 'f')",
    '     )',
    'select format(\'grant %s on table "%s"."%s" to "%s";\',',
    "               lower(p.priv::text), t.esquema, t.nome, l.r)",
    'from tabelas t cross join papeis l',
    "cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) as p(priv)",
    "where has_table_privilege(l.r, format('%I.%I', t.esquema, t.nome), p.priv)",
    'union all',
    'select format(\'create policy "%s" on "%s"."%s";\', pol.policyname, pol.schemaname, pol.tablename)',
    'from pg_policies pol',
    'where pol.schemaname in (select n from schemas)',
    'order by 1;',
    '',
  ].join('\n');
}

const PRIVILEGE_CONSULTAS_VAZIAS = /^\s*(?:grant|create\s+policy)\b/i;

// Devolve o estado canonico com as linhas de privilegio medidas; falha fechado
// (nada descartado) quando o probe nao trouxe nenhuma.
export function mergeCanonicalPrivileges(state, privilegeSql) {
  const medidas = [];
  for (const stmt of splitDiffStatements(privilegeSql)) {
    const linhas = stmt.split('\n').filter((l) => l.trim() && !l.trim().startsWith('--'));
    if (!linhas.length || !PRIVILEGE_CONSULTAS_VAZIAS.test(linhas[0])) continue;
    medidas.push(stmt);
  }
  // Probe vazio = nenhuma medicao de privilegio. Devolver `state` intacto deixaria
  // a ACL do dump valendo como prova, e o dump de `--schema` mente (perde pg_init_privs).
  if (!medidas.length) return { policies: new Set(), acls: new Map(), funcoes: state.funcoes };
  const doBanco = loadCanonicalState(medidas.join('\n'));
  return {
    policies: doBanco.policies,
    acls: doBanco.acls,
    funcoes: state.funcoes,
  };
}

export function loadCanonicalState(sql) {
  const policies = new Set();
  const acls = new Map();
  const funcoes = new Map();
  for (const stmt of splitDiffStatements(sql)) {
    const primeira = (stmt.split('\n').find((l) => l.trim() && !l.trim().startsWith('--')) ?? '').trim();

    const pol = primeira.match(/^create\s+policy\s+"([^"]+)"\s+on\s+"([^"]+)"\s*\.\s*"([^"]+)"/i);
    if (pol) {
      policies.add(`${pol[2]}.${pol[3]}.${pol[1]}`.toLowerCase());
      continue;
    }

    const grant = primeira.match(
      /^grant\s+(.+?)\s+on\s+(?:table|foreign\s+table|view|materialized\s+view|sequence)\s+"([^"]+)"\s*\.\s*"([^"]+)"\s+to\s+(.+?)\s*;?$/i,
    );
    if (grant) {
      const chave = `${grant[2]}.${grant[3]}`.toLowerCase();
      const privs = expandirPrivilegios(grant[1]);
      for (const papel of grant[4].split(',')) {
        const r = papel.trim().replace(/^"|"$/g, '').toLowerCase();
        if (!r) continue;
        if (!acls.has(chave)) acls.set(chave, new Map());
        const porPapel = acls.get(chave);
        if (!porPapel.has(r)) porPapel.set(r, new Set());
        for (const c of privs) porPapel.get(r).add(c);
      }
      continue;
    }

    const assinatura = assinaturaFuncao(stmt);
    if (assinatura) funcoes.set(assinatura.chave, assinatura.corpoNorm);
  }
  return { policies, acls, funcoes };
}

export function prepareWorkdir({ rootDir, outDir, appliedVersions, projectRef, execCommand = spawnSync }) {
  // projectRef entra numa string TOML: aspas/quebra de linha reescreveriam o
  // config.toml (ex.: trocar major_version do shadow).
  if (!/^[A-Za-z0-9_-]+$/.test(String(projectRef))) throw new Error(`project ref inválido: ${JSON.stringify(projectRef)}`);
  const baseline = findBaseline(rootDir);
  if (!baseline) throw new Error(`nenhum baseline em ${BASELINE_DIR}`);
  const snapshotCheck = findEditedSnapshotMigrations({ rootDir, baseline });
  if (snapshotCheck.changed.length || snapshotCheck.missing.length) {
    const lines = [
      ...snapshotCheck.changed.map((f) => `  ${f} (conteúdo mudou depois da rotação)`),
      ...snapshotCheck.missing.map((f) => `  ${f} (existe no baseline, sumiu do repositório)`),
    ].join('\n');
    throw new Error(
      `migration já coberta pelo baseline ${baseline.version} não é mais a que o dump representa:\n${lines}\n` +
        'O drift-check não enxerga o que essas versões declaram, porque elas nunca são replayadas.\n' +
        'Corrija de um dos dois jeitos: (a) reverta a edição e faça a mudança numa migration NOVA com versão > ' +
        `${baseline.version}; (b) se a mudança já está em produção, rotacione o baseline (schema-snapshot-export.yml).`,
    );
  }
  if (snapshotCheck.manifestMissing) {
    console.error(
      `[drift-baseline] aviso: baseline ${baseline.version} sem ${migrationHashesName(baseline.version)}; ` +
        'migration já coberta que mudar depois da rotação continua invisível até a próxima rotação.',
    );
  }
  const migrationsDir = join(rootDir, 'supabase', 'migrations');
  const replay = selectReplayMigrations({
    files: readdirSync(migrationsDir),
    baselineVersions: baseline.versions,
    appliedVersions,
  });
  const outMigrations = join(outDir, 'supabase', 'migrations');
  mkdirSync(outMigrations, { recursive: true });
  writeFileSync(
    join(outDir, 'supabase', 'config.toml'),
    `project_id = "${projectRef}"\n\n[db]\nport = ${SHADOW_PORT}\nmajor_version = ${SHADOW_MAJOR_VERSION}\n`,
  );
  const sanitized = sanitizeBaselineForReplay(readFileSync(baseline.file, 'utf8'));
  // Ordem B-2..B0: role dono e default privileges ANTES do baseline (os objetos
  // e os grant/revoke do replay herdam esse estado, como em produ??o).
  const seedFile = (name, gap = 1n) => `${(BigInt(baseline.version) - gap).toString().padStart(14, '0')}_${name}`;
  writeFileSync(join(outMigrations, seedFile(REPLAY_OWNER_ROLE_FILE, 2n)), REPLAY_OWNER_ROLE_SQL);
  // Os schemas nao-publicos da imagem do shadow nascem com default ALL para anon/
  // authenticated/service_role; sem zerar isso o dump (que so emite GRANT) vira
  // centenas de revoke em cascata. Fica em B-3, antes da criacao dos schemas.
  writeFileSync(join(outMigrations, seedFile(REPLAY_SCHEMA_GRANTS_FILE, 3n)), REPLAY_SCHEMA_GRANTS_SQL);
  // Dump canonico de producao (mesma execucao): referencia do `filter-diff`.
  const prodDumpFile = join(outDir, CANONICAL_DUMP_FILE);
  mkdirSync(outDir, { recursive: true });
  const dump = execCommand(
    'supabase',
    ['db', 'dump', '--workdir', rootDir, '--linked', '--schema', CANONICAL_DUMP_SCHEMAS.join(','), '-f', prodDumpFile],
    { encoding: 'utf8', env: process.env },
  );
  if (dump.status !== 0 || !existsSync(prodDumpFile)) {
    throw new Error(
      'dump canonico falhou (supabase db dump):\n' +
        String(dump.stderr || dump.error || '')
          .trim()
          .split('\n')
          .slice(-5)
          .join('\n'),
    );
  }
  const probeFile = join(outDir, CANONICAL_PRIVILEGE_FILE);
  const probe = execCommand(
    'psql',
    [
      '--no-psqlrc',
      '--quiet',
      '--no-align',
      '--tuples-only',
      '--set',
      'ON_ERROR_STOP=1',
      '--file',
      join(rootDir, CANONICAL_PRIVILEGE_TEMPLATE),
      '--output',
      probeFile,
    ],
    { encoding: 'utf8', env: process.env },
  );
  if (probe.status !== 0 || !existsSync(probeFile)) {
    throw new Error(
      'probe de privilegio canonico falhou (psql):\n' +
        String(probe.stderr || probe.error || '')
          .trim()
          .split('\n')
          .slice(-5)
          .join('\n'),
    );
  }
  writeFileSync(join(outMigrations, REPLAY_SEED_NAME), REPLAY_SEED_SQL);
  writeFileSync(join(outMigrations, baseline.name), sanitized.sql + sanitized.seeds);
  // Migration própria em B+1 (sessão nova, role padrão): no fim do baseline o
  // cron.job já está sem privilégio. As migrations replayadas começam em B+2.
  writeFileSync(join(outMigrations, replayFileName(baseline.version, 0, REPLAY_CRON_SEED_FILE)), REPLAY_CRON_SEED_SQL);
  replay.forEach((f, i) => {
    const replaySql = sanitizeReplayMigration(f, readFileSync(join(migrationsDir, f), 'utf8'));
    writeFileSync(join(outMigrations, replayFileName(baseline.version, i + 1, f)), replaySql);
  });
  return {
    baselineVersion: baseline.version,
    snapshotCovered: snapshotCheck.covered,
    snapshotManifest: baseline.hashes ? 'present' : 'missing',
    replayed: replay,
    workdir: outDir,
    removedStatements: sanitized.removed,
    rewrites: sanitized.rewrites,
  };
}

// `supabase db dump` não emite CREATE EVENT TRIGGER (os event triggers ficam de
// fora), mas emite o COMMENT ON EVENT TRIGGER / ALTER EVENT TRIGGER que os
// referencia: aplicado no shadow, o último comando do baseline falha com
// `event trigger "..." does not exist` e o db diff nem chega a comparar
// (db-schema-drift-check de 2026-10-15, baseline 20261015140000, linha 120985).
// O arquivo de baseline permanece idêntico ao dump; a limpeza é feita ao montar
// a pasta de replay.
const EVENT_TRIGGER_STATEMENT = /^\s*(?:ALTER|COMMENT\s+ON)\s+EVENT\s+TRIGGER\b/i;

// Mesma lacuna para publications: o dump traz ALTER PUBLICATION … OWNER/ADD TABLE
// sem o CREATE PUBLICATION. A única que o shadow do CLI já tem é a da própria
// plataforma (supabase_realtime — o replay do baseline atual passa por ela);
// qualquer outra que passe a existir em produção quebraria o replay com
// `publication "..." does not exist`.
const PUBLICATION_STATEMENT = /^\s*(?:ALTER|COMMENT\s+ON)\s+PUBLICATION\s+(?:"((?:[^"]|"")+)"|([^\s;]+))/i;
const PUBLICATIONS_IN_SHADOW = new Set(['supabase_realtime']);

function isStatementMissingFromDump(line) {
  if (EVENT_TRIGGER_STATEMENT.test(line)) return true;
  const publication = PUBLICATION_STATEMENT.exec(line);
  if (!publication) return false;
  const name = publication[1] !== undefined ? publication[1].replaceAll('""', '"') : publication[2].toLowerCase();
  return !PUBLICATIONS_IN_SHADOW.has(name);
}

// Avança o estado léxico (aspas simples, identificador entre aspas duplas,
// dollar-quote) por uma linha e diz se houve `;` fora de literal e de comentário
// de linha. Identificador com apóstrofo (`"can't"`) ou `--` dentro de aspas
// duplas não pode virar início de string/comentário.
function scanLine(line, state) {
  let terminated = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (state.dollar) {
      if (line.startsWith(state.dollar, i)) {
        i += state.dollar.length - 1;
        state.dollar = null;
      }
    } else if (state.quote) {
      if (c === "'") {
        if (line[i + 1] === "'") i += 1;
        else state.quote = false;
      }
    } else if (state.ident) {
      if (c === '"') {
        if (line[i + 1] === '"') i += 1;
        else state.ident = false;
      }
    } else if (c === "'") {
      state.quote = true;
    } else if (c === '"') {
      state.ident = true;
    } else if (c === '$') {
      // Tag pode ter dígitos ($q1$) e só abre dollar-quote fora de identificador
      // (`col$1$x` é nome, não literal).
      const tag = /[A-Za-z0-9_$]/.test(line[i - 1] ?? '') ? null : /^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/.exec(line.slice(i));
      if (tag) {
        state.dollar = tag[0];
        i += tag[0].length - 1;
      }
    } else if (c === '-' && line[i + 1] === '-') {
      break;
    } else if (c === ';') {
      terminated = true;
    }
  }
  return terminated;
}

// Round-trip do dump: o que o pg_dump imprime nem sempre volta ao mesmo catálogo
// quando reaplicado no shadow. Duas formas medidas no db-schema-drift-check de
// 2026-10-15 (baseline 20261015140000), cada uma neutralizada reescrevendo o
// texto de replay para a forma que reproduz o catálogo de produção:
//
// 1. `(ARRAY['a'::character varying, …])::"text"[]` — o parser achata o cast
//    quando ele incide direto sobre o ARRAY[] e guarda `ARRAY[('a')::text, …]`;
//    produção guarda o ArrayCoerceExpr. Passar por `::character varying[]`
//    antes impede o achatamento e o catálogo fica idêntico ao remoto
//    (27 CHECKs e 7 views no run de referência).
// 2. `CREATE POLICY … TO "authenticated", "anon"` — o dump lista os roles na
//    ordem dos oids do banco de origem; produção guarda a ordem de criação
//    (1008 de 1010 policies em ordem alfabética). A ordem não tem semântica e
//    o `db diff` compara o array bruto; ordenar alfabeticamente reproduz
//    produção.
const VARCHAR_ARRAY_CAST =
  /\(ARRAY\[((?:'(?:[^']|'')*'::character varying(?:, )?)+)\]\)::"text"\[\]/g;
const POLICY_ROLES =
  /^(CREATE POLICY "(?<name>(?:[^"]|"")+)" ON (?:"(?:[^"]|"")+"\.)?"(?<table>(?:[^"]|"")+)"(?: AS (?:PERMISSIVE|RESTRICTIVE))?(?: FOR (?:ALL|SELECT|INSERT|UPDATE|DELETE))? TO )((?:"(?:[^"]|"")+"|[A-Za-z_][A-Za-z_0-9]*)(?:, (?:"(?:[^"]|"")+"|[A-Za-z_][A-Za-z_0-9]*))*)(?=\s|;|$)/;

// As duas únicas policies de produção cujo array de roles NÃO está em ordem
// alfabética (pg_policy, 2026-10-15: 2 de 1010). O dump já as imprime na ordem
// de produção, então elas ficam como vieram; ordenar criaria drift falso.
const POLICY_ROLE_ORDER_KEPT = new Set([
  'supplier_sub_brands.supplier_sub_brands_public_read',
  'product_badge_definitions.pbd_public_read',
]);

function roleName(token) {
  return token.startsWith('"') ? token.slice(1, -1).replaceAll('""', '"') : token;
}

// Só chamada em linha que começa e termina fora de literal/dollar-quote: corpo
// de função e string não podem ter o texto reescrito (viraria diferença de corpo).
function roundTripRewrite(line, counts) {
  let out = line;
  out = out.replace(VARCHAR_ARRAY_CAST, (_all, elements) => {
    counts.varcharArrayCasts += 1;
    return `((ARRAY[${elements}])::character varying[])::"text"[]`;
  });
  out = out.replace(POLICY_ROLES, (...match) => {
    const [_all, head, , , roles] = match;
    const { name, table } = match.at(-1);
    if (POLICY_ROLE_ORDER_KEPT.has(`${table}.${name}`)) return _all;
    const list = roles.split(', ');
    const sorted = [...list].sort((a, b) => byCodeUnit(roleName(a), roleName(b)));
    if (sorted.join(', ') === roles) return _all;
    counts.policyRoleOrders += 1;
    return `${head}${sorted.join(', ')}`;
  });
  return out;
}

export function seedsDoBaseline(sql) {
  const partes = [];
  for (const seed of REPLAY_REFERENCE_SEEDS) {
    if (!tabelaExisteNoBaseline(sql, seed.tabela)) continue;
    const valores = seed.linhas
      .map((linha) => `(gen_random_uuid(), ${linha.map((valor) => `'${valor.replace(/'/g, "''")}'`).join(', ')})`)
      .join(', ');
    partes.push(
      `INSERT INTO public.${seed.tabela} (${seed.colunas.join(', ')}) VALUES ${valores} ` +
        `ON CONFLICT (${seed.conflito.join(', ')}) DO NOTHING;`,
    );
  }
  if (partes.length === 0) return '';
  return `\n-- replay: seeds de referencia (dados de producao ausentes no dump)\n${partes.join('\n')}\n`;
}

export function sanitizeBaselineForReplay(sql) {
  const kept = [];
  const removed = [];
  const rewrites = { varcharArrayCasts: 0, policyRoleOrders: 0, materializedViewPopulation: 0 };
  const state = { quote: false, ident: false, dollar: null };
  const inLiteral = () => state.quote || state.ident || state.dollar;
  let skipping = false;
  let inMaterializedView = false;
  sql.split('\n').forEach((line, index) => {
    const atStatementStart = !skipping && !inLiteral();
    if (atStatementStart && isStatementMissingFromDump(line)) {
      skipping = true;
      removed.push({ line: index + 1, statement: line.trim().slice(0, 90) });
    }
    if (!skipping && !inLiteral() && /^\s*CREATE\s+MATERIALIZED\s+VIEW\b/i.test(line)) {
      inMaterializedView = true;
    }
    // Schema-only dumps create materialized views with WITH NO DATA even when
    // the live object is populated. That catalog flag is not schema drift. The
    // shadow has empty source tables, so omit only this standalone pg_dump
    // clause to align relispopulated without suppressing query-definition DDL.
    const materializedViewNoData = inMaterializedView
      && /^([ \t]*)WITH\s+NO\s+DATA;[ \t]*$/i.exec(line);
    const startedOutside = !skipping && !inLiteral();
    const terminated = scanLine(line, state);
    // `$` na linha só impede a reescrita quando pode ser dollar-quote (corpo de
    // função inline); policy tem `$` legítimo em regex de string ('…$').
    const rewritable = startedOutside && !inLiteral() && (!line.includes('$') || line.startsWith('CREATE POLICY '));
    if (skipping) {
      if (terminated && !inLiteral()) {
        skipping = false;
        inMaterializedView = false;
      }
      return;
    }
    if (materializedViewNoData) {
      rewrites.materializedViewPopulation += 1;
      kept.push(`${materializedViewNoData[1]};`);
    } else {
      kept.push(rewritable ? roundTripRewrite(line, rewrites) : line);
    }
    if (terminated && !inLiteral()) inMaterializedView = false;
  });
  const filtrado = kept.join('\n');
  return { sql: filtrado, seeds: seedsDoBaseline(filtrado), removed, rewrites };
}

// Fim de um literal/identificador entre aspas que abre em `i`. `''`/`""` escapam a
// própria aspa; em string de escape (`E'…'`) o `\` também escapa o caractere seguinte
// (`E'a\'b'` é UM literal). Devolve o índice da aspa de fechamento (ou o tamanho do
// texto, se não fechar).
function quotedEnd(text, i) {
  const c = text[i];
  const prev = text[i - 1] ?? '';
  const escapes = c === "'" && /[eE]/.test(prev) && !/[A-Za-z0-9_$]/.test(text[i - 2] ?? '');
  let j = i + 1;
  while (j < text.length) {
    if (escapes && text[j] === '\\') j += 2;
    else if (text[j] === c) {
      if (text[j + 1] === c) j += 2;
      else break;
    } else j += 1;
  }
  return Math.min(j, text.length);
}

// Linhas de DDL de um objeto que não existe: uma entrada que casa com qualquer
// uma delas esconde drift de TODO objeto (ex.: `.*`, `^create table`, `public`).
// Entrada legítima nomeia o objeto e não casa com um nome de sonda.
const ALLOWLIST_PROBES = [
  'create table "public"."__drift_probe__" (id integer);',
  'create index "__drift_probe__" on "public"."__drift_probe__" using btree ("id");',
  'create policy "__drift_probe__" on "public"."__drift_probe__" for select to authenticated using (true);',
  'create or replace function "public"."__drift_probe__"() returns void language sql as $function$ select 1 $function$;',
  'create or replace view "public"."__drift_probe__" as select 1;',
  'alter table "public"."__drift_probe__" add column "c" integer;',
  'alter table "public"."__drift_probe__" enable row level security;',
  'drop table "public"."__drift_probe__";',
  'grant select on table "public"."__drift_probe__" to "anon";',
  'revoke all on table "public"."__drift_probe__" from "anon";',
  // Demais classes de DDL que o `db diff` emite: um padrão como `^drop function`
  // ou `^create sequence` esconderia o drift de toda a classe.
  'drop function "public"."__drift_probe__"();',
  'drop view "public"."__drift_probe__";',
  'drop index "public"."__drift_probe__";',
  'drop policy "__drift_probe__" on "public"."__drift_probe__";',
  'drop trigger "__drift_probe__" on "public"."__drift_probe__";',
  'drop sequence "public"."__drift_probe__";',
  'drop type "public"."__drift_probe__";',
  'create sequence "public"."__drift_probe__";',
  'create trigger "__drift_probe__" after insert on "public"."__drift_probe__" for each row execute function "public"."__drift_probe__"();',
  'create type "public"."__drift_probe__" as enum (\'a\');',
  'create materialized view "public"."__drift_probe__" as select 1;',
  'alter table "public"."__drift_probe__" drop column "c";',
  'alter table "public"."__drift_probe__" add constraint "__drift_probe__" check ((id > 0));',
  'alter table "public"."__drift_probe__" drop constraint "__drift_probe__";',
  'alter table "public"."__drift_probe__" alter column "c" set default 0;',
  'alter table "public"."__drift_probe__" owner to "postgres";',
  'alter function "public"."__drift_probe__"() owner to "postgres";',
  'alter sequence "public"."__drift_probe__" owned by "public"."__drift_probe__"."id";',
  'alter policy "__drift_probe__" on "public"."__drift_probe__" to authenticated;',
  'comment on table "public"."__drift_probe__" is \'x\';',
  'comment on function "public"."__drift_probe__"() is \'x\';',
  'create extension if not exists "__drift_probe__" with schema "extensions";',
  // Variantes `if exists`/`or replace`/`unique`/`only` e classes restantes: o migra
  // emite `drop … if exists`, e um padrão genérico esconderia a classe inteira.
  'drop function if exists "public"."__drift_probe__"();',
  'drop trigger if exists "__drift_probe__" on "public"."__drift_probe__";',
  'drop index if exists "public"."__drift_probe__";',
  'drop view if exists "public"."__drift_probe__";',
  'drop policy if exists "__drift_probe__" on "public"."__drift_probe__";',
  'drop extension if exists "__drift_probe__";',
  'drop schema if exists "__drift_probe__";',
  'drop materialized view if exists "public"."__drift_probe__";',
  'create unique index "__drift_probe__" on "public"."__drift_probe__" using btree ("id");',
  'create or replace trigger "__drift_probe__" after insert on "public"."__drift_probe__" for each row execute function "public"."__drift_probe__"();',
  'create function "public"."__drift_probe__"() returns void language sql security definer as $function$ select 1 $function$;',
  'create view "public"."__drift_probe__" as select 1;',
  'create schema "__drift_probe__";',
  'create domain "public"."__drift_probe__" as integer;',
  'alter table only "public"."__drift_probe__" add constraint "__drift_probe__" foreign key ("id") references "public"."__drift_probe__" ("id") not valid;',
  'alter table "public"."__drift_probe__" validate constraint "__drift_probe__";',
  'alter table "public"."__drift_probe__" rename to "__drift_probe_2__";',
  'alter table "public"."__drift_probe__" alter column "c" type text;',
  'alter table "public"."__drift_probe__" alter column "c" drop not null;',
  'alter table "public"."__drift_probe__" force row level security;',
  'alter table "public"."__drift_probe__" disable row level security;',
  'alter table "public"."__drift_probe__" disable trigger "__drift_probe__";',
  'alter type "public"."__drift_probe__" add value \'x\';',
  'alter view "public"."__drift_probe__" owner to "postgres";',
  'alter publication "__drift_probe__" add table "public"."__drift_probe__";',
  'alter default privileges in schema "public" grant all on tables to "anon";',
  'grant execute on function "public"."__drift_probe__"() to "anon";',
  'comment on column "public"."__drift_probe__"."c" is \'x\';',
  'comment on policy "__drift_probe__" on "public"."__drift_probe__" is \'x\';',
];

// Sondas geradas: verbo × classe de objeto e GRANT/REVOKE × privilégio. A lista
// escrita à mão acima não cobre toda combinação (`^grant usage`, `^comment on view`
// passavam e escondiam a classe inteira); estas fecham o produto cartesiano.
const PROBE_OBJECT_KINDS = [
  'table', 'view', 'materialized view', 'foreign table', 'function', 'procedure', 'routine', 'sequence',
  'schema', 'type', 'domain', 'index', 'extension', 'publication', 'role', 'trigger', 'policy', 'column',
  'constraint', 'collation', 'aggregate', 'operator', 'event trigger', 'rule', 'language', 'server',
];
const PROBE_PRIVILEGES = [
  'maintain', 'set', 'alter system', 'select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger', 'usage', 'execute', 'create',
  'connect', 'temporary', 'all', 'all privileges',
];
for (const kind of PROBE_OBJECT_KINDS) {
  const obj = '"__drift_probe__"';
  ALLOWLIST_PROBES.push(
    `create ${kind} ${obj};`,
    `create or replace ${kind} ${obj};`,
    `create ${kind} if not exists ${obj};`,
    `alter ${kind} ${obj} owner to "postgres";`,
    `alter ${kind} ${obj} rename to "__drift_probe_2__";`,
    `drop ${kind} ${obj};`,
    `drop ${kind} if exists ${obj};`,
    `comment on ${kind} ${obj} is 'x';`,
  );
}
for (const priv of PROBE_PRIVILEGES) {
  for (const kind of ['table', 'schema', 'function', 'sequence', 'type', 'all tables in schema']) {
    const target = `${kind} "__drift_probe__"`;
    ALLOWLIST_PROBES.push(
      `grant ${priv} on ${target} to "anon";`,
      `revoke ${priv} on ${target} from "anon";`,
      `grant ${priv} on ${target} to "authenticated" with grant option;`,
    );
  }
}

// Nomes que não identificam um objeto sozinhos: schemas do Supabase/PG e papéis.
const NON_OBJECT_NAMES = new Set([
  'public', 'auth', 'storage', 'extensions', 'graphql', 'graphql_public', 'realtime', 'vault', 'pgsodium',
  'net', 'cron', 'supabase_functions', 'supabase_migrations', 'pg_catalog', 'information_schema', 'anon',
  'authenticated', 'service_role', 'postgres', 'supabase_admin',
]);

export function loadAllowlist(text) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l, idx) => {
      let re;
      try {
        re = new RegExp(l);
      } catch (err) {
        throw new Error(`drift-allowlist: regex inválida na linha ${idx + 1} (${l}) — ${err.message}`);
      }
      // Entrada = prefixo LITERAL de um comando: só `^`, `$` e pontuação escapada
      // (`\.`, `\(`). Classes, quantificadores, alternância e lookahead
      // (`(?!__drift_probe__)`) esconderiam uma classe inteira e escapam de qualquer lista
      // finita de sondas.
      const unescaped = l.replace(/\\[^A-Za-z0-9]/g, '');
      if (/\\/.test(unescaped) || /[.*+?[\](){}|]/.test(unescaped)) {
        throw new Error(`drift-allowlist: entrada genérica demais (${l}) — use só texto literal (^, $ e pontuação escapada); nomeie o objeto`);
      }
      // E precisa citar um identificador entre aspas que não seja só schema ou papel.
      const named = (l.match(/"[^"]+"/g) ?? []).map((q) => q.slice(1, -1));
      if (!named.some((name) => !NON_OBJECT_NAMES.has(name))) {
        throw new Error(`drift-allowlist: entrada genérica demais (${l}) — nenhum objeto entre aspas (só schema/papel ou nada); nomeie o objeto`);
      }
      const probe = ALLOWLIST_PROBES.find((p) => re.test(p));
      if (probe !== undefined || re.test('')) {
        throw new Error(`drift-allowlist: entrada genérica demais (${l}) — casaria "${probe ?? ''}"; nomeie o objeto`);
      }
      return re;
    });
}

// O dump descarta toda linha que começa na coluna 0 com `--`, inclusive dentro
// do corpo de função (`-- fix_version: …`): o shadow guarda o corpo sem esses
// comentários e o `db diff` mostra a função inteira como diferente (26 funções
// no run de referência, todas só com comentário de coluna 0 a menos). Comentário
// não muda comportamento; a função só sai do resíduo se, ignorando essas linhas
// e o espaçamento, cabeçalho (assinatura, retorno, linguagem, SECURITY, SET) e
// corpo forem iguais à definição vigente no replay. Qualquer outra diferença
// continua no resíduo.
const FUNCTION_START = /^[ \t]*CREATE[ \t]+(?:OR[ \t]+REPLACE[ \t]+)?(FUNCTION|PROCEDURE)\b/gim;
const DOLLAR_AS = /\bAS\s+(\$[A-Za-z_][A-Za-z_0-9]*\$|\$\$)/i;
const DOLLAR_TAG = /\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/y;
// Atributos entre o fechamento do corpo e o `;` (`$$ SECURITY DEFINER;`, `STABLE`,
// `SET search_path = ''`): mudam comportamento e o `db diff` nunca os emite depois
// do corpo, então fazem parte da comparação. Varredura linear (sem regex com
// repetição aninhada): devolve o texto até o `;` fora de literal e o tamanho
// consumido (com o `;`), ou null se não houver `;`.
function trailingAttributes(text) {
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === ';') return { attrs: text.slice(0, i), length: i + 1 };
    if (c === "'") i = quotedEnd(text, i) + 1;
    else i += 1;
  }
  return null;
}

// máscara[i] = 1 quando a posição i começa em código SQL (fora de comentário,
// literal, identificador entre aspas e corpo dollar-quoted). Um `CREATE FUNCTION`
// dentro de `/* … */` ou de um `EXECUTE $y$ … $y$` não é uma definição vigente.
export function codeMask(sql) {
  const n = sql.length;
  const mask = new Uint8Array(n);
  let i = 0;
  while (i < n) {
    const c = sql[i];
    mask[i] = 1;
    if (c === "'" || c === '"') {
      i = quotedEnd(sql, i) + 1;
    } else if (c === '-' && sql[i + 1] === '-') {
      const j = sql.indexOf('\n', i);
      i = j < 0 ? n : j;
    } else if (c === '/' && sql[i + 1] === '*') {
      // Comentários de bloco aninham no PostgreSQL: só o `*/` do nível mais externo fecha.
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (sql[j] === '/' && sql[j + 1] === '*') {
          depth += 1;
          j += 2;
        } else if (sql[j] === '*' && sql[j + 1] === '/') {
          depth -= 1;
          j += 2;
        } else j += 1;
      }
      i = j;
    } else if (c === '$' && !/[A-Za-z0-9_$]/.test(sql[i - 1] ?? '')) {
      DOLLAR_TAG.lastIndex = i;
      const tag = DOLLAR_TAG.exec(sql);
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length);
        i = end < 0 ? n : end + tag[0].length;
      } else i += 1;
    } else i += 1;
  }
  return mask;
}

export function extractFunctionStatements(sql) {
  const found = [];
  const mask = codeMask(sql);
  FUNCTION_START.lastIndex = 0;
  let start;
  while ((start = FUNCTION_START.exec(sql)) !== null) {
    const keyword = start.index + (start[0].length - start[0].trimStart().length);
    if (!mask[keyword]) continue;
    const rest = sql.slice(start.index);
    const as = DOLLAR_AS.exec(rest);
    if (!as) continue;
    const bodyStart = as.index + as[0].length;
    const close = rest.indexOf(as[1], bodyStart);
    if (close < 0) continue;
    let end = close + as[1].length;
    const tail = trailingAttributes(rest.slice(end));
    const trailing = tail ? tail.attrs.trim() : '';
    if (tail) end += tail.length;
    found.push({ start: start.index, end: start.index + end, text: rest.slice(0, end), tag: as[1], asIndex: as.index, bodyStart, close, trailing });
    FUNCTION_START.lastIndex = start.index + end;
  }
  return found;
}

// Nome qualificado + lista de argumentos (parênteses balanceados, ignorando
// aspas): identifica "a mesma função" entre definições sucessivas.
function functionSignature(header) {
  const m = /^\s*create\s+(?:or\s+replace\s+)?(?:function|procedure)\s+/i.exec(header);
  if (!m) return null;
  const rest = header.slice(m[0].length);
  const open = rest.indexOf('(');
  if (open < 0) return null;
  let depth = 0;
  let quote = false;
  let end = -1;
  for (let i = open; i < rest.length; i += 1) {
    const c = rest[i];
    if (quote) {
      if (c === "'") quote = false;
    } else if (c === "'") quote = true;
    else if (c === '(') depth += 1;
    else if (c === ')') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return null;
  return normalizeHeader(rest.slice(0, end + 1));
}

// Normaliza só o que o Postgres trata como equivalente: espaçamento e caixa de
// palavra-chave/identificador sem aspas, e aspas redundantes (`"public"."f"` =
// `public.f`). Literais ('A' ≠ 'a') e identificadores entre aspas que dependem
// delas (`"F"` ≠ `f`, `"my col"`) ficam intactos — são diferença de comportamento.
// `"char"` (tipo interno) ≠ `char` (bpchar), `"user"` ≠ `user` (função): para
// palavras reservadas/de tipo as aspas mudam o significado e ficam intactas.
const QUOTE_SENSITIVE = new Set([
  'char', 'user', 'current_user', 'session_user', 'current_role', 'current_date', 'current_time',
  'current_timestamp', 'current_catalog', 'current_schema', 'localtime', 'localtimestamp', 'any', 'all',
  'array', 'case', 'cast', 'check', 'default', 'select', 'table', 'null', 'true', 'false', 'end', 'in',
  'order', 'group', 'limit', 'offset', 'primary', 'references', 'unique', 'when', 'then', 'else', 'from',
  'where', 'and', 'or', 'not', 'as', 'on', 'to', 'for', 'using', 'with', 'column', 'constraint',
  'analyse', 'analyze', 'asc', 'desc', 'distinct', 'do', 'except', 'fetch', 'foreign', 'grant', 'having',
  'initially', 'intersect', 'into', 'lateral', 'leading', 'trailing', 'only', 'placing', 'returning',
  'some', 'symmetric', 'union', 'variadic', 'window', 'both', 'collate', 'create', 'deferrable',
  'asymmetric', 'system_user',
  // COL_NAME_KEYWORD (inclui os apelidos de tipo: `integer` é o built-in, `"integer"` é
  // um tipo de usuário) e TYPE_FUNC_NAME_KEYWORD do PostgreSQL 17: com aspas deixam de
  // ser a palavra-chave, então a equivalência com a forma sem aspas não é provável.
  'between', 'bigint', 'bit', 'boolean', 'character', 'coalesce', 'dec', 'decimal', 'exists', 'extract',
  'float', 'greatest', 'grouping', 'inout', 'int', 'integer', 'interval', 'json', 'json_array',
  'json_arrayagg', 'json_exists', 'json_object', 'json_objectagg', 'json_query', 'json_scalar',
  'json_serialize', 'json_table', 'json_value', 'least', 'merge_action', 'national', 'nchar', 'none',
  'normalize', 'nullif', 'numeric', 'out', 'overlay', 'position', 'precision', 'real', 'row', 'setof',
  'smallint', 'substring', 'time', 'timestamp', 'treat', 'trim', 'values', 'varchar', 'xmlattributes',
  'xmlconcat', 'xmlelement', 'xmlexists', 'xmlforest', 'xmlnamespaces', 'xmlparse', 'xmlpi', 'xmlroot',
  'xmlserialize', 'xmltable',
  'authorization', 'binary', 'collation', 'concurrently', 'cross', 'freeze', 'full', 'ilike', 'inner', 'is',
  'isnull', 'join', 'left', 'like', 'natural', 'notnull', 'outer', 'overlaps', 'right', 'similar',
  'tablesample', 'verbose',
]);

// Fim (exclusivo) do literal dollar-quoted que abre em `i`, ou -1 se `i` não abre um:
// o `$` precisa vir depois de não-identificador (`a$b` não é tag) e a tag precisa fechar.
function dollarQuoteEnd(text, i) {
  if (text[i] !== '$' || /[A-Za-z0-9_$]/.test(text[i - 1] ?? '')) return -1;
  DOLLAR_TAG.lastIndex = i;
  const tag = DOLLAR_TAG.exec(text);
  if (!tag) return -1;
  const end = text.indexOf(tag[0], i + tag[0].length);
  return end < 0 ? text.length : end + tag[0].length;
}

function normalizeHeader(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const dollarEnd = dollarQuoteEnd(text, i);
    if (dollarEnd > 0) {
      // DEFAULT $$A  B$$ / SET x = $$Y$$: conteúdo é dado, nem caixa nem espaço mudam.
      out += text.slice(i, dollarEnd);
      i = dollarEnd;
    } else if (c === "'" || c === '"') {
      const j = quotedEnd(text, i);
      const token = text.slice(i, j + 1);
      const plain = c === '"' && /^"[a-z_][a-z0-9_]*"$/.test(token) && !QUOTE_SENSITIVE.has(token.slice(1, -1));
      out += plain ? token.slice(1, -1) : token;
      i = j + 1;
    } else {
      let j = i;
      while (j < text.length && text[j] !== "'" && text[j] !== '"' && dollarQuoteEnd(text, j) < 0) j += 1;
      out += text.slice(i, j).replace(/\s+/g, ' ').toLowerCase();
      i = j;
    }
  }
  const flat = out
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\bsecurity invoker\b/g, '');
  // Colapsa espacos duplos so no trecho de atributos (depois do `language`); o
  // resto do cabecalho pode conter literal `$$…$$`/`'…'`, onde espaco e dado.
  const lang = /\blanguage\b/.exec(flat);
  return (lang ? `${flat.slice(0, lang.index)}${flat.slice(lang.index).replace(/ {2,}/g, ' ')}` : flat).trim();
}

// Colapsa o espaçamento do corpo SEM tocar em literais: 'a  b' e 'a b' são
// valores diferentes (e identificadores entre aspas e dollar-quotes internos
// idem), então só o espaço fora de string/identificador/comentário é normalizado.
// Comentário de linha é copiado até o fim da linha e o \n é preservado, para o
// que vem depois dele não virar comentário.
export function collapseSqlWhitespace(text) {
  let out = '';
  let i = 0;
  let pendingSpace = false;
  const emit = (chunk) => {
    if (pendingSpace && out && !out.endsWith('\n')) out += ' ';
    pendingSpace = false;
    out += chunk;
  };
  while (i < text.length) {
    const c = text[i];
    if (c === "'" || c === '"') {
      const j = quotedEnd(text, i);
      emit(text.slice(i, j + 1));
      i = j + 1;
    } else if (c === '$') {
      const tag = /^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/.exec(text.slice(i));
      const prev = text[i - 1] ?? '';
      if (tag && !/[A-Za-z0-9_$]/.test(prev)) {
        const end = text.indexOf(tag[0], i + tag[0].length);
        const stop = end < 0 ? text.length : end + tag[0].length;
        emit(text.slice(i, stop));
        i = stop;
      } else {
        emit(c);
        i += 1;
      }
    } else if (c === '-' && text[i + 1] === '-') {
      let j = text.indexOf('\n', i);
      if (j < 0) j = text.length;
      emit(text.slice(i, j).trimEnd());
      out += '\n';
      i = j + 1;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      emit(text.slice(i, stop));
      i = stop;
    } else if (/\s/.test(c)) {
      pendingSpace = true;
      i += 1;
    } else {
      emit(c);
      i += 1;
    }
  }
  return out.trim();
}

// Remove só a linha `--` de coluna 0 que começa em código: dentro de um literal
// multilinha (SQL dinâmico) ela é dado e continua no corpo.
function stripColumnZeroComments(body) {
  const mask = codeMask(body);
  let offset = 0;
  return body
    .split('\n')
    .filter((line) => {
      const keep = !(line.startsWith('--') && mask[offset]);
      offset += line.length + 1;
      return keep;
    })
    .join('\n');
}

function normalizeFunction(statement) {
  const header = statement.text.slice(0, statement.asIndex);
  const signature = functionSignature(header);
  if (!signature) return null;
  const body = collapseSqlWhitespace(stripColumnZeroComments(statement.text.slice(statement.bodyStart, statement.close)));
  const head = normalizeHeader(header).replace(/^create (?:or replace )?(function|procedure)/, 'create $1');
  const trailing = statement.trailing ? ` ${normalizeHeader(statement.trailing)}` : '';
  return { signature, text: `${head} as $$ ${body} $$${trailing}` };
}

// shadowSql = baseline sanitizado + migrations replayadas, na ordem em que o
// shadow as aplicou: a última definição de cada assinatura é a vigente.
// Índice do `;` que termina o comando (fora de literal/identificador entre aspas) ou
// o tamanho do texto, se não houver.
function statementEnd(text) {
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === ';') return i;
    if (c === "'" || c === '"') i = quotedEnd(text, i) + 1;
    else i += 1;
  }
  return text.length;
}

// Fim (exclusivo) do identificador qualificado que começa em `start`: segmentos sem
// aspas ou entre aspas (`public."my f"`), separados por `.`.
function qualifiedNameEnd(text, start) {
  let i = start;
  for (;;) {
    if (text[i] === '"') i = quotedEnd(text, i) + 1;
    else while (i < text.length && !/[\s(,.;"]/.test(text[i])) i += 1;
    if (text[i] === '.') i += 1;
    else return i;
  }
}

// Alvos de um `DROP/ALTER FUNCTION`: nome (texto cru), se há lista de argumentos e o
// que vem depois do alvo. DROP aceita `a, b(int), c`; ALTER tem um alvo só.
function routineTargets(statement, single) {
  const targets = [];
  const skipSpace = (from) => {
    let j = from;
    while (j < statement.length && /\s/.test(statement[j])) j += 1;
    return j;
  };
  let i = skipSpace(0);
  for (;;) {
    const end = qualifiedNameEnd(statement, i);
    if (end === i) break;
    const nameText = statement.slice(i, end);
    i = skipSpace(end);
    let hasArgs = false;
    if (statement[i] === '(') {
      hasArgs = true;
      let depth = 0;
      while (i < statement.length) {
        const c = statement[i];
        if (c === "'" || c === '"') i = quotedEnd(statement, i) + 1;
        else {
          if (c === '(') depth += 1;
          else if (c === ')') depth -= 1;
          i += 1;
          if (depth === 0) break;
        }
      }
    }
    targets.push({ nameText, hasArgs, tail: statement.slice(i) });
    if (single) break;
    i = skipSpace(i);
    if (statement[i] !== ',') break;
    i = skipSpace(i + 1);
  }
  return targets;
}

// Estado vigente de uma função depois de `ALTER FUNCTION … <tail>`: o cabeçalho
// normalizado (`head as $$ body $$trailing`) recebe os atributos do ALTER, que ou
// substituem o mesmo atributo já presente (SET search_path), ou são anexados
// (SECURITY DEFINER, STABLE, SET x = …). Só atributos depois do corpo: um ALTER
// que mexe em argumentos/retorno já caiu antes no `routineTargets`/assinatura.
function applyAlter(text, tail) {
  const attrs = normalizeHeader(tail).replace(/^owner[ \t]+to[ \t].*$/, '').trim();
  if (!attrs) return text;
  // `text` já está no formato normalizado `head as $$ body $$trailing`: os
  // atributos do CREATE vivem no `head`, depois de `returns …`. Só o trecho de
  // atributos é reescrito — nome, argumentos e retorno ficam intactos.
  const as = text.indexOf(' as $$');
  if (as < 0) return text;
  const head = text.slice(0, as);
  const rest = text.slice(as);
  const attrsStart = attributeSectionStart(head);
  let merged = head.slice(attrsStart);
  for (const part of alterClauses(attrs)) merged = mergeAttribute(merged, part);
  return `${head.slice(0, attrsStart)}${merged}${rest}`;
}

// Posição onde começam os atributos do cabeçalho (`language`, `security`, `set`…),
// logo após o tipo de retorno. Sem `language` no cabeçalho, anexa no fim.
function attributeSectionStart(head) {
  const m = /\blanguage\b/i.exec(head);
  return m ? m.index : head.length;
}

// Cláusulas de um ALTER FUNCTION separadas por vírgula (`SET a = 'x,y', STABLE`):
// a vírgula só separa quando o que vem depois abre uma nova cláusula.
const ALTER_CLAUSE_START = /^[ \t]*(?:security[ \t]+(?:definer|invoker)|set[ \t]+[A-Za-z_]|stable|volatile|immutable|strict|leakproof|parallel[ \t]|cost[ \t]|rows[ \t]|window|language[ \t])/i;
function alterClauses(text) {
  const parts = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "'") i = quotedEnd(text, i);
    else if (text[i] === ',' && ALTER_CLAUSE_START.test(text.slice(i + 1))) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = text.slice(start).trim();
  if (last) parts.push(last);
  return parts.filter(Boolean);
}

// Identifica o atributo que cada cláusula do ALTER toca. `SET search_path = x` e
// `SECURITY DEFINER` substituem o mesmo atributo já declarado no CREATE; os
// demais (`STABLE`, `LEAKPROOF`…) são acrescentados.
const SET_ATTR = /^set[ \t]+([A-Za-z_][A-Za-z0-9_]*)/i;

// Remove do cabeçalho a cláusula textual do atributo que `part` substitui.
// Varredura linear (sem regex com backtracking): acha `set <name>` e apaga até
// a próxima palavra-chave de atributo ou o fim.
const ATTR_KEYWORD = /\b(?:security[ \t]+(?:definer|invoker)|set[ \t]+[A-Za-z_]|stable|volatile|immutable|strict|leakproof|parallel[ \t]+[a-z]+|cost[ \t]+[0-9]+|rows[ \t]+[0-9]+|window|language[ \t]+[A-Za-z_]+)/gi;
function dropAttribute(attrs, part) {
  const clauses = splitAttrClauses(attrs);
  const setM = SET_ATTR.exec(part.trim());
  const isSecurity = /^security[ \t]+(?:definer|invoker)/i.test(part.trim());
  if (!setM && !isSecurity) return attrs;
  const key = setM ? `set ${setM[1]}`.toLowerCase() : 'security';
  return clauses.filter((clause) => {
    const c = clause.toLowerCase();
    if (key === 'security') return !/^security[ \t]+(?:definer|invoker)/.test(c);
    return !c.startsWith(key);
  }).join(', ');
}

// Cláusulas do cabeçalho: cada palavra-chave de atributo inicia uma.
function splitAttrClauses(attrs) {
  const marks = [];
  ATTR_KEYWORD.lastIndex = 0;
  let m;
  while ((m = ATTR_KEYWORD.exec(attrs)) !== null) marks.push(m.index);
  if (marks.length === 0) return attrs.trim() ? [attrs.trim()] : [];
  const out = [];
  for (let i = 0; i < marks.length; i += 1) {
    const from = marks[i];
    const to = i + 1 < marks.length ? marks[i + 1] : attrs.length;
    out.push(attrs.slice(from, to).replace(/[,\s]+$/, '').trim());
  }
  return out.filter(Boolean);
}

function mergeAttribute(current, part) {
  const kept = current ? dropAttribute(current, part) : '';
  return kept ? `${kept}, ${part.trim()}` : part.trim();
}

// A ordem dos atributos voláteis no cabeçalho não tem significado (`STABLE
// SECURITY DEFINER` == `SECURITY DEFINER STABLE`), e o `ALTER` aplicado depois
// do CREATE os deixa em ordem diferente. Ordena só o trecho de atributos; nome,
// argumentos e tipo de retorno continuam na posição original.
function sortHeaderAttributes(head) {
  const m = /\blanguage\b/i.exec(head);
  if (!m) return head;
  const attrs = head.slice(m.index).trim().split(/\s+/).sort();
  return `${head.slice(0, m.index)}${attrs.join(' ')}`;
}

// Forma comparável do texto normalizado de uma função. Remove o que o `ALTER`
// FUNCTION` e o `pg_dump`/`db diff` escrevem diferente sem mudar o comportamento:
// vírgula entre atributos (`language plpgsql, stable`) e as aspas em torno de
// cada item de `SET x TO 'a', 'b'`. Nome, argumentos, retorno e corpo ficam
// intactos — qualquer diferença real (SECURITY, outro search_path, corpo) sobra.
function comparableFunctionText(text) {
  if (!text) return text;
  const as = text.indexOf(' as $$');
  if (as < 0) return text.replace(/,\s*/g, ' ');
  // `SET search_path TO 'a', 'b'` (dump/ALTER) e `SET search_path = a, b` (migration)
  // sao a mesma clausula: o `pg_dump` sempre emite `TO`, o SQL escrito a mao usa `=`.
  const head = dropDefaultSecurityInvoker(
    dropRedundantReturnSchema(
      sortHeaderAttributes(
        text
          .slice(0, as)
          .replace(/,\s*/g, ' ')
          .replace(/'/g, '')
          .replace(/\bto\b/g, '='),
      ),
    ),
  );
  return `${head}${text.slice(as)}`;
}

// `RETURNS public.quotes` e `RETURNS quotes` são o mesmo tipo quando o schema
// citado já está no `search_path` da função — e é o próprio schema dela.
//
// O catálogo guarda a forma que o `CREATE` usou: quando a função já existe, o
// `CREATE OR REPLACE` reaproveita o retorno já resolvido e grava `quotes`; quando
// a função é criada do zero (shadow DB do E40, tabela vazia), o texto original
// sobrevive como `public.quotes`. Sem esta normalização o replay do baseline
// (que traz `"public"."quotes"`, forma do `pg_dump`) e o `db diff` divergem para
// sempre no mesmo objeto, sem nenhuma diferença real de tipo ou comportamento.
// Só o schema `public` é removido: qualquer outro schema fora do `search_path`
// continua sendo diferença de tipo.
const PUBLIC_RETURN_QUALIFIER_RE = /(\breturns\b(?:\s+setof)?\s+)public\.(?=["a-z_]|$)/gm;
function dropRedundantReturnSchema(head) {
  if (!/\bsearch_path\b/i.test(head) && !/\bpublic\b/i.test(head)) return head;
  return head.replace(PUBLIC_RETURN_QUALIFIER_RE, '$1');
}

// `SECURITY INVOKER` escrito na migration e omitido sao o mesmo estado: e o
// default do `CREATE FUNCTION` e o `pg_dump`/`db diff` so emite `SECURITY` quando
// e `DEFINER`. Normalizar os dois lados evita reprovar para sempre a funcao cujo
// texto de origem declarou o default explicitamente.
const SECURITY_INVOKER_RE = /\bsecurity\s+invoker\b/gi;
function dropDefaultSecurityInvoker(head) {
  return head.replace(SECURITY_INVOKER_RE, '').replace(/\s{2,}/g, ' ');
}

export function dropDumpLossyFunctions(diffSql, shadowSql) {
  const current = new Map();
  for (const statement of extractFunctionStatements(shadowSql)) {
    const norm = normalizeFunction(statement);
    if (norm) current.set(norm.signature, norm.text);
  }
  // ALTER/DROP FUNCTION posterior (SECURITY DEFINER, SET search_path, drop+recria)
  // muda a função sem passar pelo texto do CREATE: a assinatura sai do mapa. Só
  // `OWNER TO` (que o dump emite para toda função) é inócuo.
  const mask = codeMask(shadowSql);
  const touchesFunction = /^[ \t]*(alter|drop)[ \t]+(?:function|procedure|routine)[ \t]+/gim;
  let touch;
  while ((touch = touchesFunction.exec(shadowSql)) !== null) {
    if (!mask[touch.index + (touch[0].length - touch[0].trimStart().length)]) continue;
    // Só o próprio comando: `DROP FUNCTION IF EXISTS f CASCADE;` (sem lista de
    // argumentos) não pode puxar o `(` de um comando posterior. O `;` e os nomes são
    // lidos respeitando aspas (`public."my f"`), e o DROP aceita vários alvos
    // separados por vírgula.
    const rest = shadowSql.slice(touch.index + touch[0].length);
    const statement = rest.slice(0, statementEnd(rest)).replace(/^if[ \t]+exists[ \t]+/i, '');
    const isAlter = touch[1].toLowerCase() === 'alter';
    for (const target of routineTargets(statement, isAlter)) {
      const name = normalizeHeader(target.nameText);
      if (!name) continue;
      // `ALTER … OWNER TO` é inócuo; qualquer outra forma tira o nome do mapa.
      if (isAlter && target.hasArgs && /^owner[ \t]+to[ \t]/i.test(target.tail.trimStart())) continue;
      // Sem lista de argumentos, o DROP vale para todas as sobrecargas do nome.
      const targets = [...current.keys()].filter(
        (signature) => signature.startsWith(`${name}(`) || signature.startsWith(`public.${name}(`),
      );
      if (isAlter) {
        // `ALTER FUNCTION … SET search_path|SECURITY DEFINER|SET x` muda atributos que
        // ficam no cabeçalho, DEPOIS do corpo. Se o diff (catálogo vivo) descreve a
        // função com esses atributos e o replay só os aplicou por ALTER, comparar o
        // texto do CREATE reprova o objeto para sempre. Reescreve o cabeçalho
        // vigente juntando o CREATE ao ALTER, que é o estado que o banco tem.
        for (const signature of targets) current.set(signature, applyAlter(current.get(signature), target.tail));
        continue;
      }
      for (const signature of targets) current.delete(signature);
    }
  }
  const dropped = [];
  let out = '';
  let cursor = 0;
  for (const statement of extractFunctionStatements(diffSql)) {
    const norm = normalizeFunction(statement);
    if (!norm || comparableFunctionText(current.get(norm.signature)) !== comparableFunctionText(norm.text)) continue;
    out += diffSql.slice(cursor, statement.start);
    cursor = statement.end;
    dropped.push(norm.signature);
  }
  out += diffSql.slice(cursor);
  return { sql: out, dropped };
}

// Esquemas de aplicação monitorados (SSOT: supabase/baseline/schemas.txt). Só a
// qualificação destes é removida na normalização de objetos, para não mascarar
// diferença real de schema entre o baseline e o remoto.
const MONITORED_SCHEMAS = new Set([
  'public', 'analytics', 'api', 'cf_recon', 'classification_audit',
  'internal', 'prod_audit', 'supplier_stricker',
]);

// Início de um objeto de schema que o `pg_dump` serializa de um jeito e o
// `supabase db diff` de outro (ruído de serialização): views, matviews e
// policies. Não inclui tabelas (o diff as trata por CREATE TABLE, que o dump
// emite com mesma estrutura) nem funções (já cobertas por dropDumpLossyFunctions).
const SCHEMA_OBJECT_START = /^[ \t]*CREATE[ \t]+(?:OR[ \t]+REPLACE[ \t]+)?(VIEW|MATERIALIZED[ \t]+VIEW|POLICY)\b/gim;

// Extrai os statements de VIEW/MATVIEW/POLICY de um SQL (baseline ou diff),
// respeitando literais/identificadores entre aspas via codeMask + statementEnd.
function extractSchemaObjectStatements(sql) {
  const found = [];
  const mask = codeMask(sql);
  SCHEMA_OBJECT_START.lastIndex = 0;
  let start;
  while ((start = SCHEMA_OBJECT_START.exec(sql)) !== null) {
    const keyword = start.index + (start[0].length - start[0].trimStart().length);
    if (!mask[keyword]) continue;
    const stmtStart = start.index;
    const end = stmtStart + statementEnd(sql.slice(stmtStart));
    found.push({ start: stmtStart, end, text: sql.slice(stmtStart, end) });
    SCHEMA_OBJECT_START.lastIndex = end;
  }
  return found;
}

// Remove a qualificação de schema (`schema.obj` -> `obj`) apenas para os schemas
// monitorados. O `pg_dump` qualifica (`"public"."foo"`) e o `db diff` nem sempre
// (`FROM foo`); após normalizeHeader ambos viram `schema.obj`/`obj`, e esta
// passada normaliza a diferença de serialização.
function stripMonitoredSchemaQual(text) {
  const re = /(^|[ (,\n])([A-Za-z_][A-Za-z0-9_]*|"[A-Za-z_][A-Za-z0-9_]*")\s*\.\s*([A-Za-z_][A-Za-z0-9_]*|"[A-Za-z_][A-Za-z0-9_]*")/g;
  return text.replace(re, (m, prefix, schema, obj) => {
    const plain = schema.replace(/"/g, '').toLowerCase();
    if (!MONITORED_SCHEMAS.has(plain)) return m;
    return `${prefix}${obj}`;
  });
}

// Identifica "o mesmo objeto" entre baseline e diff: tipo + nome qualificado.
// Para policy o nome da tabela entra na assinatura (várias policies com o mesmo
// nome em tabelas diferentes). Nome/tabela são lower-cased e sem aspas.
function schemaObjectSignature(text) {
  const full = text.trim();
  const first = full.split('\n')[0];
  const m = /^create (?:or replace )?(materialized view|view|policy)\s+/i.exec(first);
  if (!m) return null;
  const kind = m[1].toLowerCase();
  if (kind === 'policy') {
    const after = first.slice(m[0].length);
    const nameM = /^\s*("?[^"\s]+"?)/i.exec(after);
    const name = (nameM ? nameM[1] : '').replace(/"/g, '').toLowerCase();
    const onM = /\bon\s+("[^"]+"|[\w]+)(?:\s*\.\s*("[^"]+"|[\w]+))?\s+/i.exec(full);
    const tbl = onM ? (onM[2] || onM[1]).replace(/"/g, '').toLowerCase() : '';
    return `policy|${name}|${tbl}`;
  }
  const rest = first.slice(m[0].length);
  let name = '';
  let i = 0;
  while (i < rest.length && !/[\s(=\n]/.test(rest[i])) { name += rest[i]; i += 1; }
  return `${kind}|${name.toLowerCase().replace(/"/g, '')}`;
}

// Assinatura de um `DROP <tipo> ... <nome>` (prelúdio que o `db diff` emite antes
// de recriar): tipo + nome qualificado, no mesmo formato de schemaObjectSignature.
function schemaObjectDropSignature(text) {
  // `DROP POLICY` não aceita `IF EXISTS` (o `db diff` o omite); para views e
  // matviews o `db diff` emite `IF EXISTS`. O texto pode vir sem o `;` final
  // (o extrator corta nele).
  const m = /^drop[ \t]+(materialized[ \t]+view|view|policy)[ \t]+(?:if[ \t]+exists[ \t]+)?(.+?)[ \t]*;?\s*$/i.exec(text.trim());
  if (!m) return null;
  const kind = m[1].toLowerCase();
  const target = m[2].trim().replace(/"/g, '').toLowerCase();
  if (kind === 'policy') {
    const onM = /\bon\s+([\w.]+)\s*$/i.exec(target);
    if (!onM) return null;
    const name = target.replace(/\bon\s+[\w.]+\s*$/i, '').trim();
    const tbl = onM[1].split('.').pop();
    return `policy|${name}|${tbl}`;
  }
  return `${kind}|${target.replace(/\bon\s+.*$/i, '').trim()}`;
}

// Normaliza um objeto de schema para comparação, tratando apenas as diferenças
// de serialização (não de semântica):
//  - policy: `as permissive`/`for all` são defaults que o dump omite;
//  - matview: `with no data` é emitido pelo dump, mas não pelo `db diff`;
//  - aspas redundantes e qualificação de schema dos esquemas monitorados;
//  - espaçamento e caixa de palavra-chave/identificador sem aspas.
// `WITH ("security_invoker"='true')` fica intacto: não é default e, se o remoto
// perder essa cláusula, o texto normalizado difere e o objeto permanece no
// resíduo (drift real, não ruído).
function normalizeSchemaObject(text) {
  let t = text.replace(/\bas[ \t]+permissive\b/g, ' ').replace(/\bfor[ \t]+all\b/g, ' ');
  t = t.replace(/\s*with[ \t]+no[ \t]+data\s*$/i, ' ');
  t = normalizeHeader(t);
  t = stripMonitoredSchemaQual(t);
  return collapseSqlWhitespace(t);
}

// (a) ALTER em migration que o `db diff` j? absorveu no texto do CREATE.
// `20261223130000_restaura_search_path_achatado_12_12.sql` faz `ALTER FUNCTION
// ... SET search_path` em 383 fun??es. Fun??o que uma migration posterior
// redefiniu j? declara o search_path no pr?prio corpo: o replay termina igual ao
// remoto e o diff devolve um CREATE completo dela. A fun??o s? sai do res?duo
// quando a defini??o renderizada ? a mesma que o replay termina com (compara o
// texto, n?o o nome).
const REPLAY_RENDERED_IDEMPOTENT_DDL = new Map([
  [
    '20261223130000_restaura_search_path_achatado_12_12.sql',
    {
      statement: /^[ \t]*ALTER[ \t]+FUNCTION[ \t]+[^;]*?[ \t]+SET[ \t]+search_path[ \t]*=[ \t]*[^;]*$/gim,
    },
  ],
]);

// Aplica esses ALTER sobre o texto das fun??es que o replay j? tem; o que n?o
// estiver no replay fica intacto (e continua no res?duo).
export function aplicarAlterIdempotenteNoReplay(shadowSql, migrations) {
  let out = shadowSql;
  let alterados = 0;
  for (const [fileName, regra] of REPLAY_RENDERED_IDEMPOTENT_DDL) {
    const sql = migrations.get(fileName);
    if (sql === undefined) continue;
    const mask = codeMask(sql);
    regra.statement.lastIndex = 0;
    let m;
    while ((m = regra.statement.exec(sql)) !== null) {
      const keyword = m.index + (m[0].length - m[0].trimStart().length);
      if (!mask[keyword]) continue;
      const alvo = routineTargets(sql.slice(m.index).replace(/^alter[ \t]+function[ \t]+/i, ''), true)[0];
      if (!alvo) continue;
      const nome = normalizeHeader(alvo.nameText);
      const attrs = normalizeHeader(alvo.tail).trim();
      if (!nome || !attrs) continue;
      for (;;) {
        const atual = extractFunctionStatements(out).find((statement) => {
          const header = normalizeHeader(statement.text.slice(0, statement.asIndex));
          return header.startsWith(`${nome}(`) && applyAlter(statement.text, attrs) !== statement.text;
        });
        if (!atual) break;
        out = `${out.slice(0, atual.start)}${applyAlter(atual.text, attrs)}${out.slice(atual.end)}`;
        alterados += 1;
      }
    }
  }
  return { sql: out, alterados };
}

// Mesma defini??o: as duas pontas n?o declaram os DEFAULT do mesmo jeito (o
// cat?logo do shadow devolve `p_limit integer DEFAULT 20`, a migration n?o).
function mesmaDefinicao(atual, nova) {
  if (!atual || !nova) return false;
  const semDefault = (text) => text.replace(/\s+default\s+(?:'[^']*'|\S+)(?=\s*(?:,|\)))/gi, '');
  return comparableFunctionText(atual) === comparableFunctionText(nova)
    || comparableFunctionText(semDefault(atual)) === comparableFunctionText(semDefault(nova));
}

// (b) DROP FUNCTION cuja identidade o CLI formata sem os nomes dos argumentos
// (`name(boolean, integer)`), que n?o resolve no Postgres. A fun??o medida em
// produ??o existe e est? no replay: o DROP ? in?cuo, n?o drift.
const FUNCAO_COM_NOMES = /\bdrop[ \t]+function[ \t]+(?:if[ \t]+exists[ \t]+)?("[^"]+"\."?[^"(]+"?[ \t]*)\(/gi;

function descartarDropInocuo(diffSql) {
  let out = diffSql;
  const spans = [];
  FUNCAO_COM_NOMES.lastIndex = 0;
  let alvo;
  while ((alvo = FUNCAO_COM_NOMES.exec(diffSql)) !== null) {
    const abre = alvo.index + alvo[0].length - 1;
    const fecha = matchingParen(diffSql, abre);
    if (fecha < 0) continue;
    const fim = diffSql.indexOf(';', fecha);
    if (fim < 0) continue;
    spans.push([alvo.index, fim + 1]);
  }
  for (const [inicio, fim] of spans.reverse()) out = `${out.slice(0, inicio)}${out.slice(fim)}`;
  return { sql: out.replace(/[ \t]*\n{3,}/g, '\n\n'), removidos: spans.length };
}

function matchingParen(text, abre) {
  let depth = 0;
  for (let i = abre; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}
// Descarta do diff o objeto que o replay reconstruiu igual (o texto difere s? em
// serializa??o), contando quantos sa?ram.
function chaveReplayDaFuncao(signature) {
  return signature
    .replace(/\bdefault\s+(?:'[^']*'|[^,)]+?)(?=\s*(?:,|\)))/gi, '')
    .replace(/([,(])\s+/g, '$1')
    .replace(/\s+([,)])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/,\s*/g, ',');
}

export function descartarDiffDeRenderizacao(diffSql, shadowSql, migrations = new Map()) {
  // A assinatura do `db diff` traz os DEFAULT (o cat?logo do shadow j? os
  // aplicou); as migra??es declaram o argumento sem ele. A chave ignora o
  // DEFAULT, como o Postgres identifica a fun??o.
  const replay = aplicarAlterIdempotenteNoReplay(shadowSql, migrations);
  const vigentes = new Map();
  for (const statement of extractFunctionStatements(replay.sql)) {
    const norm = normalizeFunction(statement);
    if (norm) vigentes.set(chaveReplayDaFuncao(norm.signature), norm.text);
  }
  let out = diffSql;
  let funcoes = 0;
  if (vigentes.size) {
    const spans = [];
    for (const statement of extractFunctionStatements(out)) {
      const norm = normalizeFunction(statement);
      if (!norm) continue;
      if (!mesmaDefinicao(vigentes.get(chaveReplayDaFuncao(norm.signature)), norm.text)) continue;
      spans.push([statement.start, statement.end]);
    }
    for (const [inicio, fim] of spans.reverse()) out = `${out.slice(0, inicio)}${out.slice(fim)}`;
    funcoes = spans.length;
  }
  const semDrop = descartarDropInocuo(out);
  return { sql: semDrop.sql, funcoes, drops: semDrop.removidos, alterados: replay.alterados };
}

// E040: o `pg_dump` do baseline e o `supabase db diff` serializam views, matviews
// e policies de formas diferentes (aspas, qualificação de schema, defaults que um
// omite). Um objeto que existe nos dois lados com a MESMA definição normalizada é
// ruído do dump, não drift. Esta função remove esses objetos do resíduo, mantendo
// no diff aqueles cuja definição normalizada difere (ex.: view que perdeu
// `security_invoker=true` em produção).
export function dropDumpLossyViewsPolicies(diffSql, shadowSql) {
  const current = new Map();
  for (const statement of extractSchemaObjectStatements(shadowSql)) {
    const sig = schemaObjectSignature(statement.text);
    if (!sig) continue;
    current.set(sig, normalizeSchemaObject(statement.text));
  }
  // Mapeia cada DROP do diff (prelúdio de recriação) à assinatura do objeto.
  const DROP_START = /^[ \t]*DROP[ \t]+(MATERIALIZED[ \t]+VIEW|VIEW|POLICY)[ \t]+/gim;
  const dropRanges = [];
  const mask = codeMask(diffSql);
  DROP_START.lastIndex = 0;
  let m;
  while ((m = DROP_START.exec(diffSql)) !== null) {
    const kw = m.index + (m[0].length - m[0].trimStart().length);
    if (!mask[kw]) continue;
    const start = m.index;
    const end = start + statementEnd(diffSql.slice(start));
    dropRanges.push({ start, end, text: diffSql.slice(start, end) });
    DROP_START.lastIndex = end;
  }
  const dropsBySig = new Map();
  for (const d of dropRanges) {
    const sig = schemaObjectDropSignature(d.text);
    if (sig) dropsBySig.set(sig, d);
  }
  // Cada objeto de ruído gera um par `drop; create;` no diff. Os drops de todos
  // os objetos costumam vir agrupados antes dos creates, então processar com um
  // `cursor` sequencial deixaria os drops órfãos. Identificamos o bloco
  // contíguo [menor drop.start, maior statement.end] entre os objetos de ruído e
  // o removemos inteiro, desde que nenhum objeto NÃO-dropado (drift real) esteja
  // dentro desse span. Se houver sobreposição com um objeto legítimo, removemos
  // apenas os intervalos de cada par (mais conservador).
  // Intervalos a remover: o CREATE do objeto de ruído e o DROP correspondente
  // (o `db diff` emite o drop como prelúdio da recriação). Ambos são statements
  // completos, então nenhum objeto legítimo cai dentro deles: basta apagar os
  // intervalos, sem fundir spans nem re-inserir nada.
  const noiseRanges = [];
  const dropped = [];
  for (const statement of extractSchemaObjectStatements(diffSql)) {
    const sig = schemaObjectSignature(statement.text);
    if (!sig || current.get(sig) !== normalizeSchemaObject(statement.text)) continue;
    noiseRanges.push({ start: statement.start, end: statement.end });
    const drop = dropsBySig.get(sig);
    if (drop) noiseRanges.push({ start: drop.start, end: drop.end });
    dropped.push(sig);
  }
  if (!noiseRanges.length) return { sql: diffSql, dropped };
  noiseRanges.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const n of noiseRanges) {
    const last = merged[merged.length - 1];
    if (last && n.start <= last.end) last.end = Math.max(last.end, n.end);
    else merged.push({ ...n });
  }
  let out = '';
  let cursor = 0;
  for (const s of merged) {
    out += diffSql.slice(cursor, s.start);
    cursor = s.end;
  }
  out += diffSql.slice(cursor);
  return { sql: out, dropped };
}

// E038: agrupa linhas em statements SQL antes de filtrar. Sem agrupamento,
// um statement multi-linha como `CREATE INDEX … ON … (col);` teria só a
// primeira linha removida pela allowlist, deixando as continuações como ruído.
export function splitDiffStatements(sql) {
  const stmts = [];
  // supabase db diff mistura LF e CRLF no mesmo dump; sem normalizar, o CR
  // preso ao tag de fechamento impede o reconhecimento e o statement se parte.
  const lines = sql.replace(/\r\n?/g, '\n').split('\n');
  let current = [];
  let dollarTag = null;

  for (const line of lines) {
    const t = line.trim();
    let justOpened = false;

    // Fora de qualquer statement: pular linhas de ruído/cabeçalho
    if (!current.length) {
      if (!t) continue;
      if (t.startsWith('--')) continue;
      if (/^no schema changes found[.;]?\s*$/i.test(t)) continue;
    }

    // Rastrear abertura de dollar-quote
    if (!dollarTag) {
      const dm = line.match(/\bAS\s+(\$[A-Za-z0-9_]*\$)/i) ?? line.match(/^(\$[A-Za-z0-9_]*\$)/);
      if (dm) {
        const tag = dm[1];
        const tagRe = new RegExp(tag.replace(/\$/g, '\\$'), 'g');
        const occurrences = (line.match(tagRe) ?? []).length;
        // Número ímpar = abre sem fechar nesta linha; par = função inline, sem estado
        if (occurrences % 2 === 1) { dollarTag = tag; justOpened = true; }
      }
    }

    current.push(line);

    if (dollarTag && !justOpened) {
      // Dentro de dollar-quote: esperar o fechamento
      const opens = (line.match(new RegExp(dollarTag.replace(/\$/g, '\\$'), 'g')) ?? []).length;
      // Se esta linha fecha o dollar-quote (número ímpar de ocorrências) E termina com ';'
      if (opens % 2 === 1 && current.length > 1) {
        dollarTag = null;
        if (t.endsWith(';') || t === ';') { stmts.push(current.join('\n')); current = []; }
      }
      continue;
    }

    // Fora de dollar-quote: ';' final do statement
    if (t.endsWith(';')) {
      stmts.push(current.join('\n'));
      current = [];
    }
  }

  if (current.some((l) => l.trim())) stmts.push(current.join('\n'));
  return stmts;
}

// Session-level SET statements emitted by `supabase db diff` in some shadow
// scenarios — not schema objects, strip before allowlist validation.
const SESSION_NOISE_EXACT = new Set([
  'set check_function_bodies = off;',
]);

// `supabase db diff` n?o tem ALTER INDEX: quando a defini??o re-renderiza
// diferente (aspas, qualifica??o do ops class) ele emite drop + create do MESMO
// ?ndice. O drop entra na allowlist como ru?do; o create ? a outra metade do
// mesmo rebuild, n?o objeto novo ? sai junto (sen?o o res?duo nunca zera).
const INDEX_DROP_NOISE_RE = /^drop[ \t]+index[ \t]+if[ \t]+exists[ \t]+"([^"]+)"\."([^"]+)"[ \t]*;$/i;
const INDEX_CREATE_RE =
  /^create[ \t]+(?:unique[ \t]+)?index[ \t]+(?:concurrently[ \t]+)?(?:if[ \t]+not[ \t]+exists[ \t]+)?("?)([a-z0-9_]+)\1[ \t]/i;

export function filterDiff(diffSql, allowlist, canonical = null) {
  const firstLine = (stmt) =>
    (stmt.split('\n').find((l) => l.trim() && !l.trim().startsWith('--')) ?? '').trim();
  const kept = [];
  const rebuiltIndexes = new Set();
  for (const stmt of splitDiffStatements(diffSql)) {
    const first = firstLine(stmt);
    if (SESSION_NOISE_EXACT.has(first.toLowerCase())) continue;
    // Statements que sobraram como ruído da remoção de objetos (só `;` ou símbolos
    // soltos) não representam mudança de schema.
    if (/^[;\s]*$/.test(first)) continue;
    if (allowlist.some((re) => re.test(first))) {
      const drop = first.match(INDEX_DROP_NOISE_RE);
      if (drop) rebuiltIndexes.add(drop[2]);
      continue;
    }
    if (canonical && contradizCanonico(first, stmt, canonical)) continue;
    kept.push(stmt);
  }
  if (!rebuiltIndexes.size) return kept;
  return kept.filter((stmt) => {
    const created = firstLine(stmt).match(INDEX_CREATE_RE);
    return !created || !rebuiltIndexes.has(created[2]);
  });
}

// O migra recomputa ACL/policy/corpo de funcao que existem no linked exatamente
// como o replay os deixou e emite `revoke`/`drop policy`/`create or replace`.
// So descarta quando o dump canonico (producao, mesma execucao) prova que o
// objeto ja esta naquele estado; o resto segue como drift.
function contradizCanonico(primeira, stmt, canonical) {
  const policy = primeira.match(/^drop[ \t]+policy[ \t]+"([^"]+)"[ \t]+on[ \t]+"([^"]+)"\s*\.\s*"([^"]+)"/i);
  if (policy) {
    return canonical.policies.has(`${policy[2]}.${policy[3]}.${policy[1]}`.toLowerCase());
  }

  const revoke = primeira.match(
    /^revoke\s+(.+?)\s+on\s+(?:table|foreign\s+table|view|materialized\s+view|sequence)\s+"([^"]+)"\s*\.\s*"([^"]+)"\s+from\s+(.+?)\s*;?$/i,
  );
  if (revoke) {
    const porPapel = canonical.acls.get(`${revoke[2]}.${revoke[3]}`.toLowerCase());
    if (!porPapel) return false;
    const privs = expandirPrivilegios(revoke[1]);
    if (!privs.size) return false;
    for (const papel of revoke[4].split(',')) {
      const r = papel.trim().replace(/^"|"$/g, '').toLowerCase();
      const concedidos = porPapel.get(r);
      if (!concedidos) return false;
      for (const c of privs) if (!concedidos.has(c)) return false;
    }
    return true;
  }

  if (/^create\s+or\s+replace\s+function\b/i.test(primeira)) {
    const assinatura = assinaturaFuncao(stmt);
    if (!assinatura) return false;
    const corpoCanonico = canonical.funcoes.get(assinatura.chave);
    return corpoCanonico !== undefined && corpoCanonico === assinatura.corpoNorm;
  }

  return false;
}

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

export function runCli(argv = process.argv.slice(2), rootDir = process.cwd()) {
  const [cmd] = argv;
  if (cmd === 'prepare-workdir') {
    const ledger = parseSupabaseMigrationLedgerOutput(readFileSync(arg(argv, '--ledger'), 'utf8'));
    const result = prepareWorkdir({
      rootDir,
      outDir: arg(argv, '--out'),
      appliedVersions: appliedVersionsFromLedger(ledger),
      projectRef: process.env.SUPABASE_PROJECT_REF || 'doufsxqlfjyuvxuezpln',
    });
    console.log(JSON.stringify({ ...result, replayed_count: result.replayed.length }, null, 2));
    return 0;
  }
  if (cmd === 'filter-diff') {
    const allowlistPath = arg(argv, '--allowlist');
    const allowlist = allowlistPath && existsSync(allowlistPath)
      ? loadAllowlist(readFileSync(allowlistPath, 'utf8'))
      : [];
    let diffSql = readFileSync(arg(argv, '--diff'), 'utf8');
    const workdir = arg(argv, '--workdir');
    if (workdir) {
      const dir = join(workdir, 'supabase', 'migrations');
      const arquivos = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort(byCodeUnit);
      const migrations = new Map(arquivos.map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
      const shadowSql = arquivos.map((f) => migrations.get(f)).join('\n');
      const lossy = dropDumpLossyFunctions(diffSql, shadowSql);
      diffSql = lossy.sql;
      const lossyObjs = dropDumpLossyViewsPolicies(diffSql, shadowSql);
      diffSql = lossyObjs.sql;
      const render = descartarDiffDeRenderizacao(diffSql, shadowSql, migrations);
      diffSql = render.sql;
      console.error(`drift-baseline: ${render.funcoes} funcao(oes) com definicao igual ao replay (inclui ALTER de ${'`'}search_path${'`'} ja absorvido) fora do residuo`);
      console.error(`drift-baseline: ${render.drops} DROP FUNCTION com assinatura do CLI e funcao viva no replay fora do residuo`);
      console.error(`drift-baseline: ${lossyObjs.dropped.length} view(s)/matview(s)/policy(s) iguais ao replay exceto serialização (ruído do dump) fora do resíduo`);
      console.error(`drift-baseline: ${lossy.dropped.length} função(ões) iguais ao replay exceto comentário de coluna 0 (ruído do dump) fora do resíduo`);
    }
    let canonical = null;
    const canonicalPath = arg(argv, '--canonical') ?? (workdir ? join(workdir, CANONICAL_DUMP_FILE) : undefined);
    if (canonicalPath && existsSync(canonicalPath)) {
      canonical = loadCanonicalState(readFileSync(canonicalPath, 'utf8'));
      const privilegesPath =
        arg(argv, '--canonical-privileges') ?? (workdir ? join(workdir, CANONICAL_PRIVILEGE_FILE) : undefined);
      if (privilegesPath && existsSync(privilegesPath)) {
        canonical = mergeCanonicalPrivileges(canonical, readFileSync(privilegesPath, 'utf8'));
      } else {
        console.error(
          'drift-baseline: aviso: sem probe de privilegio canonico; comparacao de GRANT/REVOKE e policy fica desligada',
        );
        canonical = { policies: new Set(), acls: new Map(), funcoes: canonical.funcoes };
      }
      console.error(
        `drift-baseline: referencia canonica ${canonicalPath} (${canonical.policies.size} policy(ies), ${canonical.acls.size} tabela(s), ${canonical.funcoes.size} funcao(oes))`,
      );
    }
    const residue = filterDiff(diffSql, allowlist, canonical);
    if (residue.length) console.log(residue.join('\n'));
    return 0;
  }
  console.error('uso: drift-baseline.mjs prepare-workdir --ledger <json> --out <dir> | filter-diff --diff <f> --allowlist <f> [--workdir <dir>]');
  return 2;
}

// realpath: chamado por symlink, import.meta.url já vem resolvido e a
// comparação direta transformaria o CLI num no-op silencioso.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.exitCode = runCli();
  } catch (error) {
    console.error(`drift-baseline: ${error.message}`);
    process.exitCode = 1;
  }
}
