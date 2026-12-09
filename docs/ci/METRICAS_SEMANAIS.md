# Métricas de CI — 2026-12-07

> **Período:** semana de 2026-11-30 a 2026-12-07  
> **Gerado por:** `scripts/ci-metrics.mjs` (E87/E93)  
> **Repo:** adm01-debug/Promo_Gifts_V4

## Resumo

| Métrica | Valor |
|---|---|
| Workflows ativos | 48 |
| Total de runs (7d) | 2903 |
| Total de falhas (7d) | 358 |
| Total de cancelados (7d) | 473 |
| Taxa de falha global | 12.3% |
| Minutos estimados (7d) | ~101747 |
| Cache ativo (repo) | 5.46 GB |
| Alertas ativos | 24 |

## Alertas

- **edge-functions-drift-check** (`edge-functions-drift-check.yml`): 🔴 3 falhas consecutivas
- **E2E Stock — Matrix (E80)** (`e2e-stock.yml`): 🔴 5 falhas consecutivas
- **Nightly Full CI** (`nightly-full.yml`): 🔴 5 falhas consecutivas
- **E2E Cart — Matrix (E79)** (`e2e-cart.yml`): 🔴 4 falhas consecutivas
- **schema-snapshot-export** (`schema-snapshot-export.yml`): 🔴 5 falhas consecutivas
- **Reusable — E2E Runtime Relevance** (`_e2e-relevance.yml`): ⚠️ sem run em ≥7d
- **_secrets-check (reusable)** (`_secrets-check.yml`): ⚠️ sem run em ≥7d
- **capacity-growth-report** (`capacity-growth-report.yml`): ⚠️ sem run em ≥7d
- **CI Metrics Weekly (E66/E87)** (`ci-metrics-weekly.yml`): ⚠️ sem run em ≥7d
- **ddl-out-of-band-detector** (`ddl-out-of-band-detector.yml`): ⚠️ sem run em ≥7d
- **Delete Orphan Edge Functions** (`delete-orphan-edges.yml`): ⚠️ sem run em ≥7d
- **Deploy to Vercel (Manual Fallback)** (`deploy-vercel.yml`): ⚠️ sem run em ≥7d
- **DR Drill Reminder** (`dr-drill-reminder.yml`): ⚠️ sem run em ≥7d
- **E2E Quotes — Matrix (E77)** (`e2e-quotes.yml`): ⚠️ sem run em ≥7d
- **Inventário do estado real (semanal)** (`inventario-estado-semanal.yml`): ⚠️ sem run em ≥7d
- **Sync labels** (`labels-sync.yml`): ⚠️ sem run em ≥7d
- **migration-dry-run** (`migration-dry-run.yml`): ⚠️ sem run em ≥7d
- **pgss-slo-report** (`pgss-slo-report.yml`): ⚠️ sem run em ≥7d
- **Policies Baseline** (`policies-baseline.yml`): ⚠️ sem run em ≥7d
- **Ratchet Weekly — Baixar baselines** (`ratchet-weekly.yml`): ⚠️ sem run em ≥7d
- **Regenerate Supabase Types** (`regenerate-supabase-types.yml`): ⚠️ sem run em ≥7d
- **Copilot code review** (`dynamic/copilot-pull-request-reviewer/copilot-pull-request-reviewer`): ⚠️ sem run em ≥7d
- **Dependency Graph** (`dynamic/dependabot/update-graph`): ⚠️ sem run em ≥7d
- **pages-build-deployment** (`dynamic/pages/pages-build-deployment`): ⚠️ sem run em ≥7d

## Top 10 por minutos estimados (7d)

| # | Workflow | Min est. | Runs | Falhas |
|---|---|---|---|---|
| 1 | Deploy Gates | 36513 | 500 | 126 |
| 2 | Static Checks | 24239 | 500 | 53 |
| 3 | CodeQL | 16231 | 451 | 3 |
| 4 | E2E — Fluxos críticos (catálogo, kit, login, mockup) | 13600 | 428 | 34 |
| 5 | Contexto para agentes de IA (1 h) | 2793 | 186 | 7 |
| 6 | Edge Functions — Deno Tests | 2255 | 60 | 2 |
| 7 | P0 Suites | 816 | 2 | 2 |
| 8 | Uptime Monitor | 728 | 119 | 12 |
| 9 | Gitleaks — Full History Audit | 674 | 152 | 6 |
| 10 | Deploy Edge Functions | 641 | 55 | 0 |

## Por workflow

| Workflow | Runs | Falhas | Taxa | Cancelados | Skipped | Min est. | p95 (30d) | Último run | Alertas |
|---|---|---|---|---|---|---|---|---|---|
| Deploy Gates | 500 | 126 | 25% | 190 | 0 | 36513 | 357m17s | 2026-12-07 | ✅ |
| Static Checks | 500 | 53 | 11% | 57 | 0 | 24239 | 336m18s | 2026-12-07 | ✅ |
| Supabase Linter Gate | 87 | 53 | 61% | 10 | 0 | 478 | 164m34s | 2026-12-07 | ✅ |
| E2E — Fluxos críticos (catálogo, kit, login, mockup) | 428 | 34 | 8% | 38 | 0 | 13600 | 178m57s | 2026-12-07 | ✅ |
| edge-functions-drift-check | 60 | 33 | 55% | 22 | 0 | 217 | 28m45s | 2026-12-06 | 🔴 3 falhas consecutivas |
| Uptime Monitor | 119 | 12 | 10% | 4 | 0 | 728 | 9m | 2026-12-07 | ✅ |
| DB — Aplicação controlada de migration única (E15) | 39 | 9 | 23% | 0 | 0 | 316 | 57m34s | 2026-12-07 | ✅ |
| Contexto para agentes de IA (1 h) | 186 | 7 | 4% | 32 | 0 | 2793 | 32m29s | 2026-12-07 | ✅ |
| Gitleaks — Full History Audit | 152 | 6 | 4% | 27 | 0 | 674 | 8m38s | 2026-12-07 | ✅ |
| E2E Stock — Matrix (E80) | 6 | 6 | 100% | 0 | 0 | 180 | 101m30s | 2026-12-06 | 🔴 5 falhas consecutivas |
| Nightly Full CI | 6 | 6 | 100% | 0 | 0 | 130 | 66m5s | 2026-12-06 | 🔴 5 falhas consecutivas |
| CodeQL | 451 | 3 | 1% | 50 | 0 | 16231 | 136m49s | 2026-12-07 | ✅ |
| E2E Cart — Matrix (E79) | 3 | 3 | 100% | 0 | 0 | 78 | 40m49s | 2026-12-04 | 🔴 4 falhas consecutivas |
| Edge Functions — Deno Tests | 60 | 2 | 3% | 5 | 0 | 2255 | 86m28s | 2026-12-07 | ✅ |
| P0 Suites | 2 | 2 | 100% | 0 | 0 | 816 | 408m58s | 2026-12-07 | ✅ |
| schema-snapshot-export | 2 | 2 | 100% | 0 | 0 | 39 | 37m52s | 2026-12-05 | 🔴 5 falhas consecutivas |
| Quote Number Hardening — Verify (canonical DB) | 16 | 1 | 6% | 0 | 0 | 108 | 33m2s | 2026-12-06 | ✅ |
| Release Please | 146 | 0 | 0% | 22 | 0 | 614 | 9m31s | 2026-12-07 | ✅ |
| Deploy Edge Functions | 55 | 0 | 0% | 13 | 0 | 641 | 249m27s | 2026-12-07 | ✅ |
| Required Checks Guard | 27 | 0 | 0% | 3 | 0 | 451 | 32m10s | 2026-12-07 | ✅ |
| Dependabot Updates | 15 | 0 | 0% | 0 | 0 | 55 | 17m48s | 2026-12-07 | ✅ |
| Copilot cloud agent | 10 | 0 | 0% | 0 | 0 | 20 | 9m41s | 2026-12-01 | ✅ |
| Copilot | 9 | 0 | 0% | 0 | 0 | 31 | 8m53s | 2026-12-01 | ✅ |
| cron-failure-report | 6 | 0 | 0% | 0 | 0 | 78 | 35m30s | 2026-12-06 | ✅ |
| db-schema-drift-check | 6 | 0 | 0% | 0 | 0 | 28 | 44m52s | 2026-12-06 | ✅ |
| wraparound-monitor-report | 6 | 0 | 0% | 0 | 0 | 21 | 7m51s | 2026-12-06 | ✅ |
| temp-read-vercel-log | 4 | 0 | 0% | 0 | 0 | 4 | 11s | 2026-12-05 | ✅ |
| Cache Prune | 1 | 0 | 0% | 0 | 0 | 399 | 398m20s | 2026-12-07 | ✅ |
| E2E Freight — Matrix (E80) | 1 | 0 | 0% | 0 | 0 | 10 | 30m29s | 2026-12-04 | ✅ |
| Reusable — E2E Runtime Relevance | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| _secrets-check (reusable) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| capacity-growth-report | 0 | 0 | — | 0 | 0 | 0 | 16m44s | 2026-11-30 | ⚠️ sem run em ≥7d |
| CI Metrics Weekly (E66/E87) | 0 | 0 | — | 0 | 0 | 0 | 13m48s | 2026-11-30 | ⚠️ sem run em ≥7d |
| ddl-out-of-band-detector | 0 | 0 | — | 0 | 0 | 0 | 59s | 2026-11-30 | ⚠️ sem run em ≥7d |
| Delete Orphan Edge Functions | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Deploy to Vercel (Manual Fallback) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| DR Drill Reminder | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| E2E Quotes — Matrix (E77) | 0 | 0 | — | 0 | 0 | 0 | 157m17s | 2026-11-29 | ⚠️ sem run em ≥7d |
| Inventário do estado real (semanal) | 0 | 0 | — | 0 | 0 | 0 | 9m59s | 2026-11-30 | ⚠️ sem run em ≥7d |
| Sync labels | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| migration-dry-run | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| pgss-slo-report | 0 | 0 | — | 0 | 0 | 0 | 5m11s | 2026-11-30 | ⚠️ sem run em ≥7d |
| Policies Baseline | 0 | 0 | — | 0 | 0 | 0 | 64m50s | 2026-11-30 | ⚠️ sem run em ≥7d |
| Ratchet Weekly — Baixar baselines | 0 | 0 | — | 0 | 0 | 0 | 2m34s | 2026-11-30 | ⚠️ sem run em ≥7d |
| Regenerate Supabase Types | 0 | 0 | — | 0 | 0 | 0 | 1m13s | 2026-11-20 | ⚠️ sem run em ≥7d |
| Copilot code review | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Dependency Graph | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| pages-build-deployment | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |

---
_Gerado automaticamente. Não editar manualmente._
