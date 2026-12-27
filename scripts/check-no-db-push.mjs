#!/usr/bin/env node
/**
 * Bloqueia commits que reintroduzem `supabase db push` como instrução operacional.
 *
 * O comando destrói o banco prod do Promo_Gifts dado o desync de migrations
 * (ver docs/redeploy/REDEPLOY-T3-MIGRATIONS-AUDIT.md).
 *
 * Allowlist:
 *   - Entradas terminadas em '/' são tratadas como diretórios (prefix match).
 *     Use para pastas de DOCUMENTAÇÃO onde nada é executável (apenas .md).
 *   - Entradas sem '/' final exigem igualdade exata (evita bypass via
 *     `DEPLOYMENT.md.tmp`, `DEPLOYMENT.md.bak` etc.). Use para arquivos
 *     pontuais e principalmente para migrations .sql, que devem ser
 *     liberadas uma a uma após revisão manual (uma migration que cite o
 *     comando proibido em comentário precisa de aprovação humana).
 *
 * Busca usa regex ERE com whitespace livre para pegar variações como
 * `supabase   db   push` (espaços múltiplos, tabs). Quebra de linha
 * entre tokens não é detectada (git grep é linha-a-linha) — risco
 * negligenciável na prática.
 */
import { execSync } from 'node:child_process';

const ALLOWLIST = [
  // ─── Docs operacionais que explicitamente PROÍBEM ou mencionam o comando ──
  'docs/DEPLOYMENT.md',
  'supabase/MIGRATIONS_README.md',
  'recovery/agent-db/tasks/FASE_0_setup.md',
  'recovery/analysis/ACHADO_ZERO_OVERLAP_MIGRATIONS.md',

  // ─── CONTRIBUTING e ADR explicam a proibição (não são guia operacional) ──
  'CONTRIBUTING.md',
  'docs/adr/0006-migration-baseline.md',

  // ─── Fixture de teste: workflow QUEBRADO de propósito que contém o comando, para provar
  //     que o check-workflow-contracts o conta como violação (não executa nada) ──
  'tests/scripts/check-workflow-contracts-parser.regressions.test.mjs',

  // ─── CHANGELOG cita o comando ao descrever a proibição da Fase 2 ──
  'CHANGELOG.md',

  // ─── Diretórios de DOCUMENTAÇÃO (apenas .md, nada executável) ──
  // - docs/historico/  : auditorias antigas (documenta o desync)
  // - docs/sessoes/    : transcrições de sessões anteriores
  // - docs/hardening/  : ondas de hardening (mencionam o comando como anti-padrão)
  // - docs/redeploy/   : manuais, READMEs e logs de execução do redeploy
  //                      (Decision 010 / Lovable→Oficial — todos citam o comando como proibido)
  'docs/historico/',
  'docs/sessoes/',
  'docs/hardening/',
  'docs/redeploy/',

  // ─── Documentação que PROÍBE o comando (o match é a própria proibição) ──
  // Regra do repo: DDL só pelo workflow db-apply-migration.yml. Estes arquivos
  // citam `supabase db push` como anti-padrão ("proibido", "NÃO fazer", "não
  // executar"). Todos são .md — nada executável. Liberados um a um, nunca por
  // prefixo 'docs/', para que doc novo com o comando em uso real ainda falhe.
  'docs/qa/01-INVENTARIO.md',
  'docs/qa/04-PLANO.md',
  'docs/faxina-261114/05-plano-workflows.md',
  'docs/agentes/resgates/sessao-261102/PENDENCIAS-261102.md',
  'docs/agentes/resgates/quote-comments/README.md',
  'docs/agentes/resgates/notas-de-sessao/2026-11-15-passagem-de-sessao.md',
  'docs/agentes/passagens/2026-11-15-passagem-sessao.md',
  'docs/plano-execucao-2026-12-25/PLANO_200_ETAPAS.md',
  'docs/auditoria-planejado-nao-implementado-2026-11-28/anexo-bruto/docs-governanca-processo-parte-3.md',
  'docs/auditoria-planejado-nao-implementado-2026-11-28/anexo-bruto/docs-governanca-processo.md',
  'docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/docs-governanca-processo-parte-2.md',
  'docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/docs-governanca-processo.md',
  'analise-prs/dossies/PR-3382.md',
  'analise-prs/dossies/PR-3205.md',
  'analise-branches/HANDOFF-PROXIMA-SESSAO.md',

  // ─── Auditorias de raiz e auditorias independentes ──
  'AUDITORIA_REDEPLOY_PROMO_GIFTS_2026-05-13_15-32 (1).md',
  'docs/AUDITORIA_INDEPENDENTE_PRE_PRODUCAO_2026-05-13.md',
  'docs/AUDIT_INDEPENDENTE.md',
  // Cita o comando como anti-padrão ao documentar o gap de drift (QA-03 / OPS-01).
  'docs/AUDITORIA-BACKEND-2026-05-25.md',
  // Bug report que cita o comando em prosa (remediação proposta dos fixes 001-005).
  'docs/BUG_REPORT_20260526.md',

  // ─── Auto-referências dos próprios scripts ──
  'scripts/check-no-db-push.mjs',
  'scripts/gen-migrations-readme.mjs',

  // ─── Migrations .sql que citam o comando em COMENTÁRIO ──
  // Política: liberar UMA POR UMA após revisão humana. Nunca usar prefix
  // 'supabase/migrations/' aqui — uma migration nova com `supabase db push`
  // em comentário deve forçar o autor a justificar e pedir entrada explícita.
  'supabase/migrations/20260522155000_align_wave_3_5_2_lovable_uuid_casts.sql',
  // Cita comando como anti-padrão histórico ou em comentário explicativo:
  'supabase/migrations/20260622111500_supplier_reliability_pipeline_v1.sql',
  'supabase/migrations/20260605150000_register_repo_versions_in_db.sql',
  'supabase/migrations/20260604141700_bootstrap_fresh_replay_prereqs.sql',
  'supabase/migrations/20260614220000_stock_notification_rpcs.sql',
  'supabase/migrations/20260623120000_harden_get_favorite_list_counts_revoke_anon.sql',
  'supabase/migrations/20260605110225_bug4_supplier_settings_and_cleanup.sql',
  'supabase/migrations/20260615120000_stock_notifications_date_filter.sql',
  // Guard-rail de seguranca: o PROPRIO texto proibe o comando
  // ("NAO APLICAR por supabase db push nem por MCP: somente pelo workflow
  // db-apply-migration.yml, com o dono"). Deixa-lo fora da allowlist faria o
  // gate punir a migration justamente por avisar do perigo.
  'supabase/migrations/20261220190000_medallion_1_3_ddl_aditiva_colunas_prata.sql',
  'supabase/migrations/20261220190001_medallion_1_3_fisico_travas_e_colunas_omitidas.sql',
  'supabase/migrations/20261221090000_fn_promote_padronizacao_backlink_restaurado.sql',

  // ─── Artefatos de snapshot e metadados de migrations ──
  'supabase/MIGRATIONS_SYNC_LOG.md',        // log de sincronização, cita anti-padrão
  'supabase/migrations-snapshot/ALL_IN_ONE.sql', // snapshot histórico consolidado

  // ─── Scripts de promoção e QA (contêm o padrão em prosa/comentário) ──
  'scripts/promote-draft-migration.mjs',    // cita `supabase db push` como proibido
  'qa/migrations-draft/_archived/2026-07-06_crm_callback_events.sql',
  'qa/migrations-draft/README.md',

  // ─── Docs de auditoria (2026-08-26 — citam o comando como anti-padrão) ──
  'docs/AUDITORIA_EXAUSTIVA_E_PLANO_100_ETAPAS_2026-08-26.md',
  'docs/motor-v2-test-report.md',
  'docs/MANIFESTO_MIGRATIONS_FORWARD_ONLY_2026-08-26.md',

  // ─── Arquivos raiz que citam o comando como PROIBIDO (guias de governança) ──
  'CLAUDE.md',     // instruções para Claude Code — proíbe explicitamente supabase db push
  'AGENTS.md',     // instruções multi-agente — reitera a proibição

  // ─── Workflow que documenta o ÚNICO caminho autorizado (substitui db push) ──
  '.github/workflows/db-apply-migration.yml',  // menciona o comando como anti-padrão (C19)

  // ─── Scripts que verificam a proibição ──
  'scripts/check-workflow-contracts.mjs',  // valida C19 (ban de supabase db push em workflows)

  // ─── Docs de dívida, disaster recovery e políticas (citam o comando) ──
  'docs/DIVIDA_CRONICA.md',
  'docs/DISASTER_RECOVERY.md',
  'docs/CONTRADIÇÕES_DOCUMENTADAS.md',
  'docs/RELEASE.md',
  'docs/db/POLITICA_DDL.md',     // política DDL — proíbe o caminho antigo
  'docs/ci/PADRAO_WORKFLOW.md',  // R18 — supabase db push proibido em workflows

  // ─── Diretórios de planos e arquivo (apenas .md, documentam a proibição) ──
  'docs/plans/',   // todos os planos de engenharia referenciam a proibição
  'docs/arquivo/', // histórico de sessões e decisões — menciona o anti-padrão
  'docs/auditoria-planejado-nao-executado-2026-10-11/',  // auditoria 2026-10-11

  // ─── Migrations .sql (set 2026-09-17 — citam o comando em comentário explicativo) ──
  'supabase/migrations/20260917060000_e18_revoke_authenticated_mcp_kv_get.sql',
  'supabase/migrations/20260917061500_e18_revoke_authenticated_authz_gaps.sql',
  'supabase/migrations/20260917070000_e38_unschedule_dead_cron_jobs.sql',
  'supabase/migrations/20260917080000_e35_fix_reposicao_backfill_perf.sql',
  'supabase/migrations/20260917090000_e47_fix_schema_drift_cron_split.sql',
  'supabase/migrations/20260917100000_e37_split_genuine_multistatement_cron.sql',
  'supabase/migrations/20260917110000_e45_fix_products_comment.sql',
  'supabase/migrations/20260920120000_fix_handle_new_user_missing_profiles_user_id.sql',
  // Migrations adicionais com referência histórica ao comando proibido:
  'supabase/migrations/20260511235900_mirror_categories_bitrix_id_out_of_band.sql',
  'supabase/migrations/20260623120001_harden_get_favorite_list_counts_revoke_anon.sql',
  // Migration 2026-07-06: cita o comando como NOTA de anti-padrão (linha 9, comentário SQL)
  'supabase/migrations/20260706181356_crm_callback_events.sql',

  // ─── Docs de auditoria Supabase (citam como anti-padrão em tabelas/listas) ──
  'auditoria-supabase/secao12_lacunas.md',

  // ─── Relatórios de CI e análise (citam como item de verificação, não como instrução) ──
  'RELATORIO_CI.md',
  'analise-prs/regras-de-negocio.md',

  // ─── Inventário gerado automaticamente (descreve scripts, cita o comando como anti-padrão) ──
  'inventario/ia/scripts.json',  // inventário de scripts — cita `supabase db push` como proibido em descrição
  'inventario/ia/',              // qualquer outro artefato de inventário gerado
];

function isAllowed(path) {
  return ALLOWLIST.some((p) =>
    p.endsWith('/') ? path.startsWith(p) : path === p,
  );
}

// ERE: aceita whitespace variável intra-linha (espaços múltiplos, tabs).
// Quebras de linha entre tokens NÃO são detectadas — git grep é linha-a-linha;
// ver header.
const PATTERN = 'supabase[[:space:]]+db[[:space:]]+push';

// Diretórios excluídos da busca (dependências, artifacts, caches).
const EXCLUDE_DIRS = [
  'node_modules', '.git', 'dist', 'build', 'coverage',
  'playwright-report', 'e2e-artifacts', '.next', '.cache',
  '.claude',       // agent worktrees e configs — docs temporários, não código executável
  'graphify-out',  // todo o diretório é gerado automaticamente (AST cache, graph.json, wiki)
];

let raw = '';
try {
  const excludeArgs = EXCLUDE_DIRS.map((d) => `--exclude-dir=${d}`).join(' ');
  raw = execSync(
    `grep -rlE ${excludeArgs} -- '${PATTERN}' .`,
    { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
  );
} catch (e) {
  // grep convenciona: exit 1 = nenhum match (não é erro real).
  if (e.status === 1) {
    raw = '';
  } else {
    console.error('check-no-db-push: grep falhou inesperadamente.');
    console.error('  status:', e.status, 'code:', e.code);
    console.error('  stderr:', (e.stderr || '').toString().trim());
    console.error('  message:', e.message);
    process.exit(2);
  }
}

const files = raw
  .split('\n')
  .map((s) => s.trim().replace(/^\.\//,  ''))
  .filter(Boolean);

const offenders = files.filter((f) => !isAllowed(f));

if (offenders.length === 0) {
  console.log('✅ check-no-db-push: nenhum uso novo de `supabase db push` detectado.');
  process.exit(0);
}

console.error('❌ check-no-db-push: `supabase db push` reintroduzido fora da allowlist.');
console.error('   Esse comando destruiria o banco prod (ver docs/DEPLOYMENT.md).');
console.error('   Arquivos com match:');
for (const f of offenders) console.error('   -', f);
console.error('');
console.error('   Se o uso for legítimo, adicione o caminho à ALLOWLIST em scripts/check-no-db-push.mjs');
console.error('   e justifique em commit message.');
process.exit(1);
