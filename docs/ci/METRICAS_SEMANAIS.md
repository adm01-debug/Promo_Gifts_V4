# Métricas de CI — 2026-12-28

> **Período:** semana de 2026-12-21 a 2026-12-28  
> **Gerado por:** `scripts/ci-metrics.mjs` (E87/E93)  
> **Repo:** adm01-debug/Promo_Gifts_V4

## Resumo

| Métrica | Valor |
|---|---|
| Workflows ativos | 50 |
| Total de runs (7d) | 3904 |
| Total de falhas (7d) | 708 |
| Total de cancelados (7d) | 1329 |
| Taxa de falha global | 18.1% |
| Minutos estimados (7d) | ~268692 |
| Cache ativo (repo) | 6.50 GB |
| Alertas ativos | 20 |

## Alertas

- **Uptime Monitor** (`uptime-monitor.yml`): 🔴 5 falhas consecutivas
- **Supabase Linter Gate** (`supabase-linter-gate.yml`): 🔴 5 falhas consecutivas
- **E2E Stock — Matrix (E80)** (`e2e-stock.yml`): 🔴 3 falhas consecutivas
- **schema-snapshot-export** (`schema-snapshot-export.yml`): 🔴 4 falhas consecutivas
- **Reusable — E2E Runtime Relevance** (`_e2e-relevance.yml`): ⚠️ sem run em ≥7d
- **_secrets-check (reusable)** (`_secrets-check.yml`): ⚠️ sem run em ≥7d
- **CI Metrics Weekly (E66/E87)** (`ci-metrics-weekly.yml`): ⚠️ sem run em ≥7d
- **Deploy to Vercel (Manual Fallback)** (`deploy-vercel.yml`): ⚠️ sem run em ≥7d
- **DR Drill Reminder** (`dr-drill-reminder.yml`): ⚠️ sem run em ≥7d
- **E2E Freight — Matrix (E80)** (`e2e-freight.yml`): ⚠️ sem run em ≥7d
- **E2E Quotes — Matrix (E77)** (`e2e-quotes.yml`): ⚠️ sem run em ≥7d
- **Sync labels** (`labels-sync.yml`): ⚠️ sem run em ≥7d
- **migration-dry-run** (`migration-dry-run.yml`): ⚠️ sem run em ≥7d
- **Regenerate Supabase Types** (`regenerate-supabase-types.yml`): ⚠️ sem run em ≥7d
- **temp-read-vercel-log** (`temp-read-vercel-log.yml`): ⚠️ sem run em ≥7d
- **Copilot** (`dynamic/agents/copilot-pull-request-reviewer`): ⚠️ sem run em ≥7d
- **Copilot code review** (`dynamic/copilot-pull-request-reviewer/copilot-pull-request-reviewer`): ⚠️ sem run em ≥7d
- **Copilot cloud agent** (`dynamic/copilot-swe-agent/copilot`): ⚠️ sem run em ≥7d
- **Dependency Graph** (`dynamic/dependabot/update-graph`): ⚠️ sem run em ≥7d
- **pages-build-deployment** (`dynamic/pages/pages-build-deployment`): ⚠️ sem run em ≥7d

## Top 10 por minutos estimados (7d)

| # | Workflow | Min est. | Runs | Falhas |
|---|---|---|---|---|
| 1 | Deploy Gates | 86683 | 500 | 146 |
| 2 | P0 Suites | 36195 | 500 | 128 |
| 3 | Static Checks | 35544 | 500 | 150 |
| 4 | CodeQL | 29239 | 500 | 12 |
| 5 | E2E — Fluxos críticos (catálogo, kit, login, mockup) | 25530 | 500 | 76 |
| 6 | Edge Functions — Deno Tests | 13644 | 286 | 45 |
| 7 | Contexto para agentes de IA (1 h) | 10387 | 240 | 0 |
| 8 | Uptime Monitor | 8807 | 336 | 47 |
| 9 | Required Checks Guard | 5945 | 84 | 12 |
| 10 | Gitleaks — Full History Audit | 2969 | 108 | 8 |

## Por workflow

| Workflow | Runs | Falhas | Taxa | Cancelados | Skipped | Min est. | p95 (30d) | Último run | Alertas |
|---|---|---|---|---|---|---|---|---|---|
| Static Checks | 500 | 150 | 30% | 185 | 1 | 35544 | 193m59s | 2026-12-28 | ✅ |
| Deploy Gates | 500 | 146 | 29% | 315 | 0 | 86683 | 476m2s | 2026-12-28 | ✅ |
| P0 Suites | 500 | 128 | 26% | 118 | 0 | 36195 | 238m39s | 2026-12-28 | ✅ |
| E2E — Fluxos críticos (catálogo, kit, login, mockup) | 500 | 76 | 15% | 165 | 0 | 25530 | 183m24s | 2026-12-28 | ✅ |
| Uptime Monitor | 336 | 47 | 14% | 82 | 0 | 8807 | 78m51s | 2026-12-28 | 🔴 5 falhas consecutivas |
| Edge Functions — Deno Tests | 286 | 45 | 16% | 74 | 0 | 13644 | 202m34s | 2026-12-28 | ✅ |
| Supabase Linter Gate | 61 | 36 | 59% | 25 | 0 | 1950 | 65m21s | 2026-12-28 | 🔴 5 falhas consecutivas |
| CodeQL | 500 | 12 | 2% | 156 | 0 | 29239 | 189m13s | 2026-12-28 | ✅ |
| Required Checks Guard | 84 | 12 | 14% | 24 | 0 | 5945 | 189m42s | 2026-12-28 | ✅ |
| edge-functions-drift-check | 36 | 12 | 33% | 2 | 0 | 2159 | 154m50s | 2026-12-27 | ✅ |
| DB — Aplicação controlada de migration única (E15) | 24 | 11 | 46% | 4 | 0 | 1425 | 144m52s | 2026-12-27 | ✅ |
| Gitleaks — Full History Audit | 108 | 8 | 7% | 35 | 0 | 2969 | 72m6s | 2026-12-28 | ✅ |
| E2E Stock — Matrix (E80) | 9 | 7 | 78% | 2 | 0 | 902 | 481m31s | 2026-12-28 | 🔴 3 falhas consecutivas |
| Nightly Full CI | 7 | 6 | 86% | 1 | 0 | 793 | 579m58s | 2026-12-28 | ✅ |
| cron-failure-report | 28 | 4 | 14% | 1 | 0 | 1156 | 199m19s | 2026-12-28 | ✅ |
| db-schema-drift-check | 7 | 2 | 29% | 0 | 0 | 195 | 55m30s | 2026-12-27 | ✅ |
| .github/workflows/_diag-receipts.yml | 6 | 2 | 33% | 0 | 0 | 6 | 1m46s | 2026-12-26 | ✅ |
| wraparound-monitor-report | 7 | 1 | 14% | 0 | 0 | 258 | 152m6s | 2026-12-28 | ✅ |
| E2E Cart — Matrix (E79) | 1 | 1 | 100% | 0 | 0 | 21 | 352m28s | 2026-12-26 | ✅ |
| E2E — Prova logada das telas religadas (órfãos A) | 1 | 1 | 100% | 0 | 0 | 33 | 32m14s | 2026-12-25 | ✅ |
| schema-snapshot-export | 1 | 1 | 100% | 0 | 0 | 15 | 56m13s | 2026-12-28 | 🔴 4 falhas consecutivas |
| Contexto para agentes de IA (1 h) | 240 | 0 | 0% | 102 | 0 | 10387 | 126m17s | 2026-12-28 | ✅ |
| Release Please | 101 | 0 | 0% | 35 | 0 | 2617 | 72m56s | 2026-12-28 | ✅ |
| Quote Number Hardening — Verify (canonical DB) | 28 | 0 | 0% | 0 | 0 | 1230 | 160m37s | 2026-12-28 | ✅ |
| Dependabot Updates | 20 | 0 | 0% | 0 | 0 | 84 | 10m4s | 2026-12-26 | ✅ |
| Cache Prune | 3 | 0 | 0% | 1 | 0 | 103 | 398m20s | 2026-12-28 | ✅ |
| Deploy Edge Functions | 3 | 0 | 0% | 2 | 0 | 702 | 2406m34s | 2026-12-25 | ✅ |
| capacity-growth-report | 1 | 0 | 0% | 0 | 0 | 4 | 409m27s | 2026-12-21 | ✅ |
| ddl-out-of-band-detector | 1 | 0 | 0% | 0 | 0 | 2 | 374m6s | 2026-12-21 | ✅ |
| Delete Orphan Edge Functions | 1 | 0 | 0% | 0 | 0 | 78 | 77m28s | 2026-12-27 | ✅ |
| Inventário do estado real (semanal) | 1 | 0 | 0% | 0 | 0 | 11 | 366m25s | 2026-12-21 | ✅ |
| pgss-slo-report | 1 | 0 | 0% | 0 | 0 | 1 | 415m51s | 2026-12-21 | ✅ |
| Policies Baseline | 1 | 0 | 0% | 0 | 0 | 1 | 29m | 2026-12-21 | ✅ |
| Ratchet Weekly — Baixar baselines | 1 | 0 | 0% | 0 | 0 | 3 | 469m3s | 2026-12-21 | ✅ |
| Reusable — E2E Runtime Relevance | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| _secrets-check (reusable) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| CI Metrics Weekly (E66/E87) | 0 | 0 | — | 0 | 0 | 0 | 416m25s | 2026-12-21 | ⚠️ sem run em ≥7d |
| Deploy to Vercel (Manual Fallback) | 0 | 0 | — | 0 | 0 | 0 | 19m39s | 2026-12-14 | ⚠️ sem run em ≥7d |
| DR Drill Reminder | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| E2E Freight — Matrix (E80) | 0 | 0 | — | 0 | 0 | 0 | 9m26s | 2026-12-04 | ⚠️ sem run em ≥7d |
| E2E Quotes — Matrix (E77) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Sync labels | 0 | 0 | — | 0 | 0 | 0 | 66m28s | 2026-12-14 | ⚠️ sem run em ≥7d |
| migration-dry-run | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Regenerate Supabase Types | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| temp-read-vercel-log | 0 | 0 | — | 0 | 0 | 0 | 11s | 2026-12-05 | ⚠️ sem run em ≥7d |
| Copilot | 0 | 0 | — | 0 | 0 | 0 | 4m48s | 2026-12-01 | ⚠️ sem run em ≥7d |
| Copilot code review | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Copilot cloud agent | 0 | 0 | — | 0 | 0 | 0 | 1m59s | 2026-12-01 | ⚠️ sem run em ≥7d |
| Dependency Graph | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| pages-build-deployment | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |

---
_Gerado automaticamente. Não editar manualmente._
