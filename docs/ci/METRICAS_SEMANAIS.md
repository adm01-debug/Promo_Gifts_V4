# Métricas de CI — 2026-12-21

> **Período:** semana de 2026-12-14 a 2026-12-21  
> **Gerado por:** `scripts/ci-metrics.mjs` (E87/E93)  
> **Repo:** adm01-debug/Promo_Gifts_V4

## Resumo

| Métrica | Valor |
|---|---|
| Workflows ativos | 50 |
| Total de runs (7d) | 2836 |
| Total de falhas (7d) | 592 |
| Total de cancelados (7d) | 401 |
| Taxa de falha global | 20.9% |
| Minutos estimados (7d) | ~152539 |
| Cache ativo (repo) | 8.67 GB |
| Alertas ativos | 21 |

## Alertas

- **Supabase Linter Gate** (`supabase-linter-gate.yml`): 🔴 5 falhas consecutivas
- **edge-functions-drift-check** (`edge-functions-drift-check.yml`): 🔴 3 falhas consecutivas
- **E2E Stock — Matrix (E80)** (`e2e-stock.yml`): 🔴 5 falhas consecutivas
- **Nightly Full CI** (`nightly-full.yml`): 🔴 5 falhas consecutivas
- **schema-snapshot-export** (`schema-snapshot-export.yml`): 🔴 3 falhas consecutivas
- **Reusable — E2E Runtime Relevance** (`_e2e-relevance.yml`): ⚠️ sem run em ≥7d
- **_secrets-check (reusable)** (`_secrets-check.yml`): ⚠️ sem run em ≥7d
- **Delete Orphan Edge Functions** (`delete-orphan-edges.yml`): ⚠️ sem run em ≥7d
- **DR Drill Reminder** (`dr-drill-reminder.yml`): ⚠️ sem run em ≥7d
- **E2E Cart — Matrix (E79)** (`e2e-cart.yml`): ⚠️ sem run em ≥7d
- **E2E Freight — Matrix (E80)** (`e2e-freight.yml`): ⚠️ sem run em ≥7d
- **E2E — Prova logada das telas religadas (órfãos A)** (`e2e-prova-orfaos-a.yml`): ⚠️ sem run em ≥7d
- **E2E Quotes — Matrix (E77)** (`e2e-quotes.yml`): ⚠️ sem run em ≥7d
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
| 1 | Deploy Gates | 68846 | 500 | 129 |
| 2 | Static Checks | 45813 | 500 | 48 |
| 3 | P0 Suites | 8123 | 254 | 195 |
| 4 | CodeQL | 7466 | 276 | 2 |
| 5 | Contexto para agentes de IA (1 h) | 5195 | 235 | 1 |
| 6 | E2E — Fluxos críticos (catálogo, kit, login, mockup) | 5035 | 215 | 71 |
| 7 | Uptime Monitor | 3508 | 337 | 18 |
| 8 | Gitleaks — Full History Audit | 1252 | 99 | 7 |
| 9 | Edge Functions — Deno Tests | 1141 | 55 | 30 |
| 10 | Release Please | 1084 | 92 | 0 |

## Por workflow

| Workflow | Runs | Falhas | Taxa | Cancelados | Skipped | Min est. | p95 (30d) | Último run | Alertas |
|---|---|---|---|---|---|---|---|---|---|
| P0 Suites | 254 | 195 | 77% | 19 | 0 | 8123 | 111m17s | 2026-12-21 | ✅ |
| Deploy Gates | 500 | 129 | 26% | 99 | 0 | 68846 | 403m40s | 2026-12-21 | ✅ |
| E2E — Fluxos críticos (catálogo, kit, login, mockup) | 215 | 71 | 33% | 32 | 0 | 5035 | 357m13s | 2026-12-19 | ✅ |
| Supabase Linter Gate | 62 | 50 | 81% | 11 | 0 | 1014 | 55m42s | 2026-12-21 | 🔴 5 falhas consecutivas |
| Static Checks | 500 | 48 | 10% | 42 | 0 | 45813 | 98m15s | 2026-12-21 | ✅ |
| Edge Functions — Deno Tests | 55 | 30 | 55% | 8 | 0 | 1141 | 216m33s | 2026-12-18 | ✅ |
| Uptime Monitor | 337 | 18 | 5% | 21 | 0 | 3508 | 57m10s | 2026-12-21 | ✅ |
| edge-functions-drift-check | 41 | 11 | 27% | 7 | 0 | 691 | 73m33s | 2026-12-20 | 🔴 3 falhas consecutivas |
| E2E Stock — Matrix (E80) | 8 | 8 | 100% | 0 | 0 | 546 | 225m38s | 2026-12-21 | 🔴 5 falhas consecutivas |
| Gitleaks — Full History Audit | 99 | 7 | 7% | 27 | 0 | 1252 | 60m14s | 2026-12-21 | ✅ |
| Nightly Full CI | 8 | 7 | 88% | 1 | 0 | 728 | 307m36s | 2026-12-21 | 🔴 5 falhas consecutivas |
| DB — Aplicação controlada de migration única (E15) | 25 | 5 | 20% | 1 | 0 | 225 | 42m43s | 2026-12-17 | ✅ |
| schema-snapshot-export | 3 | 3 | 100% | 0 | 0 | 66 | 56m13s | 2026-12-21 | 🔴 3 falhas consecutivas |
| CodeQL | 276 | 2 | 1% | 45 | 0 | 7466 | 202m25s | 2026-12-19 | ✅ |
| Required Checks Guard | 28 | 2 | 7% | 4 | 0 | 659 | 100m41s | 2026-12-20 | ✅ |
| db-schema-drift-check | 7 | 2 | 29% | 0 | 0 | 71 | 52m2s | 2026-12-20 | ✅ |
| Policies Baseline | 3 | 2 | 67% | 1 | 0 | 57 | 29m | 2026-12-15 | ✅ |
| Contexto para agentes de IA (1 h) | 235 | 1 | 0% | 47 | 0 | 5195 | 97m34s | 2026-12-21 | ✅ |
| db-data-backup | 1 | 1 | 100% | 0 | 0 | 1 | 40s | 2026-12-17 | ✅ |
| Release Please | 92 | 0 | 0% | 27 | 0 | 1084 | 59m40s | 2026-12-19 | ✅ |
| Quote Number Hardening — Verify (canonical DB) | 29 | 0 | 0% | 0 | 0 | 361 | 88m13s | 2026-12-21 | ✅ |
| cron-failure-report | 28 | 0 | 0% | 1 | 0 | 314 | 105m54s | 2026-12-21 | ✅ |
| wraparound-monitor-report | 8 | 0 | 0% | 0 | 0 | 192 | 114m39s | 2026-12-21 | ✅ |
| Deploy Edge Functions | 7 | 0 | 0% | 7 | 0 | 7 | 369m17s | 2026-12-18 | ✅ |
| Dependabot Updates | 5 | 0 | 0% | 0 | 0 | 29 | 10m4s | 2026-12-14 | ✅ |
| Cache Prune | 2 | 0 | 0% | 0 | 0 | 5 | 398m20s | 2026-12-21 | ✅ |
| capacity-growth-report | 1 | 0 | 0% | 0 | 0 | 1 | 409m27s | 2026-12-15 | ✅ |
| CI Metrics Weekly (E66/E87) | 1 | 0 | 0% | 0 | 0 | 3 | 416m25s | 2026-12-15 | ✅ |
| ddl-out-of-band-detector | 1 | 0 | 0% | 0 | 0 | 7 | 374m6s | 2026-12-15 | ✅ |
| Deploy to Vercel (Manual Fallback) | 1 | 0 | 0% | 1 | 0 | 20 | 19m39s | 2026-12-14 | ✅ |
| Inventário do estado real (semanal) | 1 | 0 | 0% | 0 | 0 | 3 | 366m25s | 2026-12-15 | ✅ |
| Sync labels | 1 | 0 | 0% | 0 | 0 | 67 | 66m28s | 2026-12-14 | ✅ |
| pgss-slo-report | 1 | 0 | 0% | 0 | 0 | 2 | 415m51s | 2026-12-15 | ✅ |
| Ratchet Weekly — Baixar baselines | 1 | 0 | 0% | 0 | 0 | 7 | 469m3s | 2026-12-15 | ✅ |
| Reusable — E2E Runtime Relevance | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| _secrets-check (reusable) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Delete Orphan Edge Functions | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| DR Drill Reminder | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| E2E Cart — Matrix (E79) | 0 | 0 | — | 0 | 0 | 0 | 352m28s | 2026-12-12 | ⚠️ sem run em ≥7d |
| E2E Freight — Matrix (E80) | 0 | 0 | — | 0 | 0 | 0 | 9m26s | 2026-12-04 | ⚠️ sem run em ≥7d |
| E2E — Prova logada das telas religadas (órfãos A) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| E2E Quotes — Matrix (E77) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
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
