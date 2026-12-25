#!/usr/bin/env node
/**
 * check-migration-receipts.mjs (P200-E055)
 *
 * Gate: verifica que migrations aplicadas têm recibo em MIGRATIONS_SYNC_LOG.md.
 *
 * Modo --gate (sem credenciais, padrão):
 *   - Verifica existência e estrutura básica do MIGRATIONS_SYNC_LOG.md
 *   - static-pass se o arquivo existe e tem ao menos 1 linha de recibo
 *
 * Modo live (com SUPABASE_ACCESS_TOKEN + SUPABASE_PROJECT_REF):
 *   - Consulta schema_migrations via Management API
 *   - Falha (exit 1) se versão aplicada há >24h não tem recibo no log
 *
 * Exit codes: 0 (ok/static-pass), 1 (falta recibo), 2 (erro)
 */

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  CHECK_RESULT_STATUS,
  concludeCheck,
  maskUrl,
  shouldRequireLive,
} from './check-result-contract.mjs';
import { hasLiveSupabaseConfig, querySupabaseReadOnly } from './supabase-read-only-query.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SYNC_LOG_PATH = path.join(ROOT, 'supabase/MIGRATIONS_SYNC_LOG.md');

const argv = process.argv.slice(2);
const GATE_MODE = argv.includes('--gate');
const REQUIRE_LIVE = shouldRequireLive(argv);
const fromFileArg = argv.find((a) => a.startsWith('--from-file='));

// SQL: migrations aplicadas no ledger.
// NOTA: supabase_migrations.schema_migrations NÃO tem coluna `inserted_at`.
// Colunas reais: version, statements, name, created_by, idempotency_key, rollback.
// O filtro de ">24h" é feito em JS parseando os 14 dígitos do version (YYYYMMDDHHMMSS).
// Sem LIMIT: o gate compara TODAS as versions aplicadas contra o log. Um corte
// fixo de 200 linhas empurrava as versions antigas para fora quando o ledger
// passava de 200 registros, e o gate acusava "sem recibo" para migrations que
// TINHAM recibo (caso real 25/12/2026: 10 versions de 23/12 acusadas, todas com
// recibo no log). A Management API p?ginada n?o aceita cursor aqui, ent?o a
// consulta precisa ser completa; o resultado s? tem 1 coluna de texto curto.
const SQL = `
  SELECT version::text
  FROM supabase_migrations.schema_migrations
  ORDER BY version DESC;
`.trim();

/** Retorna true se version (formato YYYYMMDDHHMMSS, 14 dígitos) foi aplicada há >24h. */
function isOlderThan24h(version) {
  if (typeof version !== 'string' || version.length < 14) return true;
  const y = version.slice(0, 4);
  const mo = version.slice(4, 6);
  const d = version.slice(6, 8);
  const h = version.slice(8, 10);
  const mi = version.slice(10, 12);
  const s = version.slice(12, 14);
  const vDate = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`);
  return !Number.isNaN(vDate.getTime()) && Date.now() - vDate.getTime() > 24 * 60 * 60 * 1000;
}

function loadSyncLog() {
  if (!existsSync(SYNC_LOG_PATH)) return null;
  return readFileSync(SYNC_LOG_PATH, 'utf8');
}

function validateSyncLogIntegrity(content) {
  if (!content || content.trim().length === 0) {
    return ['arquivo MIGRATIONS_SYNC_LOG.md está vazio'];
  }
  // Conta versões em linhas de tabela (1ª célula), não em cabeçalhos de seção.
  // Cabeçalhos como "## Recibos — ... (versão > `20260623111612`)" têm 14 dígitos
  // mas não são recibos individuais.
  const receiptLines = content.split('\n').filter((l) => {
    if (!l.trimStart().startsWith('|')) return false;
    const firstCell = l.split('|')[1] ?? '';
    return /`\d{14}/.test(firstCell);
  });
  if (receiptLines.length === 0) {
    return ['MIGRATIONS_SYNC_LOG.md não contém nenhuma linha de recibo em tabela'];
  }
  return [];
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Marcador de status que declara a migration FORA de produção. Aplicado ao INÍCIO de cada
// célula da linha (não à linha inteira) para não reprovar um recibo final cuja evidência
// apenas mencione "pendente"/"aguardando" no meio do texto.
const STATUS_NAO_FINAL =
  /^(pendente|aguardando|registrada[\s-]*sem[\s-]*aplicar|a[\s-]+aplicar|previsto|n[aã]o[\s-]*aplicad[ao])\b/;

// Normaliza uma célula para comparação: remove marcação (`*`, backticks, underscores),
// emoji e pontuação, mantendo letras, números, hífen e barra.
function normalizeCell(celula) {
  return String(celula)
    .replace(/[`*_\s]+/g, ' ')
    .replace(/[^\p{L}\p{N}/-]+/gu, ' ')
    .trim()
    .toLowerCase();
}

// A linha declara a migration como não aplicada? Onde fica o status varia: há linhas
// `| version | status | ...` (pré-registro curto) e linhas
// `| version | nome | hash | status |` (recibo de edge). Por isso cada célula é testada,
// e não só a última.
function declaraNaoAplicada(line) {
  const celulas = line.trimStart().startsWith('|')
    ? line.split('|').slice(1, -1)
    : [line];
  return celulas.some((c) => STATUS_NAO_FINAL.test(normalizeCell(c)));
}

function hasReceiptForVersion(logContent, version) {
  // Usa word-boundary numérico para evitar falso positivo por substring.
  // Ex: versão "2026091615572" (13 dígitos) não faz match em "20260916155725".
  // version é escapado porque pode vir de --from-file ou de dados do ledger
  // fora do formato canônico de 14 dígitos; sem escape, um metacaractere de
  // regex (ex.: "(", "*") quebra o RegExp com SyntaxError não tratada.
  const re = new RegExp(`(?<!\\d)${escapeRegExp(version)}(?!\\d)`);

  // FALSO POSITIVO CORRIGIDO (2026-11-15): antes este gate aceitava QUALQUER linha que
  // contivesse a version. Isso o fazia passar quando a version aparecia só como texto de
  // referência dentro do recibo de OUTRA migration — e essas linhas trazem "aplicada" por
  // falarem da outra. Caso real que escapou: a `20261114014500` ficou com o próprio recibo
  // marcado "pendente", mas 10 linhas de outras versions diziam "reconciliação P09
  // (20261114014500) ... aplicada", e o gate deu verde com a migration já aplicada em
  // produção e sem recibo. Agora só conta a linha de tabela cuja PRIMEIRA CÉLULA é a
  // própria version — que é como `append-migration-receipt.mjs` grava o recibo.
  const linhasDeRecibo = logContent.split('\n').filter((l) => {
    if (!l.trimStart().startsWith('|')) return false;
    const primeiraCelula = (l.split('|')[1] ?? '').trim().replace(/`/g, '');
    return primeiraCelula === String(version);
  });
  // Fallback: formatos legados que registram a version fora da primeira célula continuam
  // aceitos, mas só se a linha NÃO for de tabela (parágrafo de registro antigo). Assim o
  // histórico anterior ao `append-migration-receipt.mjs` não vira falso negativo.
  const linhas = linhasDeRecibo.length > 0
    ? linhasDeRecibo
    : logContent.split('\n').filter((l) => !l.trimStart().startsWith('|') && re.test(l));
  if (linhas.length === 0) return false;
  // Só status FINAL conta como recibo. Até 2026-11-25 qualquer linha sem a palavra
  // "pendente" passava, então `registrada-sem-aplicar` e `aguardando_merge` — que declaram a
  // migration FORA de produção — funcionavam como comprovante: uma versão aplicada no banco
  // com recibo nesses status dava verde para sempre e o ledger mentia sem ninguém ver.
  return linhas.some((l) => {
    if (declaraNaoAplicada(l)) return false;
    // Formatos legados sem coluna de status: "pendente" no texto só passa se houver
    // "aplicada" positivo (não "não aplicada").
    if (!/pendente/i.test(l)) return true;
    return /\baplicada\b/i.test(l) && !/não\s+aplicada/i.test(l);
  });
}

async function fetchLiveVersions() {
  const result = await querySupabaseReadOnly(SQL);
  if (result.kind !== 'live') {
    return { ...result, maskedUrl: maskUrl(result.target) };
  }
  // Filtra lado JS: só versões aplicadas há >24h (sem `inserted_at` no schema).
  const allVersions = result.rows.map((r) => r.version).filter(Boolean);
  const versions = allVersions.filter(isOlderThan24h);
  return {
    kind: 'live',
    source: result.source,
    maskedUrl: maskUrl(result.target),
    versions,
  };
}

async function main() {
  const logContent = loadSyncLog();

  // ── Gate mode: integridade estrutural do log; só fica nisso se NÃO há credencial live ──
  // Antes, `--gate` nunca consultava o banco, mesmo com SUPABASE_ACCESS_TOKEN no workflow:
  // migration aplicada sem recibo passava. Com credencial, segue para o modo live abaixo.
  if (GATE_MODE && !fromFileArg) {
    if (!logContent) {
      process.stderr.write(
        `❌ migration-receipts: MIGRATIONS_SYNC_LOG.md não encontrado em ${SYNC_LOG_PATH}\n` +
          'O arquivo de recibos é obrigatório para o gate E055.\n',
      );
      process.exit(1);
    }

    const problems = validateSyncLogIntegrity(logContent);
    if (problems.length) {
      process.stderr.write(
        `❌ migration-receipts: ${problems.length} problema(s) no MIGRATIONS_SYNC_LOG.md:\n` +
          problems.map((p) => `   - ${p}`).join('\n') +
          '\n',
      );
      process.exit(1);
    }

    const receiptCount = logContent.split('\n').filter((l) => l.startsWith('## ') && /\d{14}/.test(l)).length;
    if (!hasLiveSupabaseConfig()) return concludeCheck({
      check: 'migration-receipts',
      status: CHECK_RESULT_STATUS.STATIC_PASS,
      summary: `MIGRATIONS_SYNC_LOG.md válido (${receiptCount} recibo(s)); sem live DB em --gate`,
      details: { receiptCount },
    });
  }

  // ── Live mode ─────────────────────────────────────────────────────────────
  if (!logContent) {
    process.stderr.write(
      `❌ migration-receipts: MIGRATIONS_SYNC_LOG.md ausente — gate bloqueado\n`,
    );
    process.exit(1);
  }

  let versionsToCheck;
  if (fromFileArg) {
    const p = fromFileArg.slice('--from-file='.length);
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    versionsToCheck = Array.isArray(raw) ? raw : raw.versions || [];
  } else {
    const live = await fetchLiveVersions();
    if (live.kind !== 'live') {
      if (live.kind === 'missing-config') {
        return concludeCheck({
          check: 'migration-receipts',
          status: REQUIRE_LIVE
            ? CHECK_RESULT_STATUS.INCONCLUSIVE
            : CHECK_RESULT_STATUS.STATIC_PASS,
          summary: REQUIRE_LIVE
            ? 'sem credenciais pg-meta; evidência live obrigatória não disponível'
            : 'sem credenciais pg-meta; verificação ficou em modo estático',
          details: { reason: live.kind, requireLive: REQUIRE_LIVE },
        });
      }
      return concludeCheck({
        check: 'migration-receipts',
        status: CHECK_RESULT_STATUS.INCONCLUSIVE,
        summary: `pg-meta indisponível para consulta live (${live.kind})`,
        details: { reason: live.kind, maskedUrl: live.maskedUrl },
      });
    }
    versionsToCheck = live.versions;
  }

  const missing = versionsToCheck
    .map((v) => (typeof v === 'string' ? v : v.version))
    .filter((version) => !hasReceiptForVersion(logContent, version));

  if (missing.length > 0) {
    process.stderr.write(
      `❌ migration-receipts: ${missing.length} versão(ões) aplicada(s) há >24h sem recibo em MIGRATIONS_SYNC_LOG.md:\n` +
        missing.slice(0, 20).map((v) => `   - ${v}`).join('\n') +
        (missing.length > 20 ? `\n   ... e mais ${missing.length - 20}` : '') +
        '\n\nCorrija: registrar o recibo via scripts/append-migration-receipt.mjs ou pelo workflow db-apply-migration.yml\n',
    );
    process.exit(1);
  }

  const checked = versionsToCheck.length;
  process.stderr.write(
    `✅ migration-receipts: ${checked} versão(ões) verificada(s) — todas com recibo em MIGRATIONS_SYNC_LOG.md\n`,
  );
  process.exit(0);
}

main().catch((err) => {
  process.stderr.write(`[migration-receipts] erro inesperado: ${err.message}\n`);
  process.exit(2);
});
