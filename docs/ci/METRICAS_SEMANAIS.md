# Métricas de CI — 2026-12-15

> **Período:** semana de 2026-12-08 a 2026-12-15  
> **Gerado por:** `scripts/ci-metrics.mjs` (E87/E93)  
> **Repo:** adm01-debug/Promo_Gifts_V4

## Resumo

| Métrica | Valor |
|---|---|
| Workflows ativos | 50 |
| Total de runs (7d) | 4321 |
| Total de falhas (7d) | 157 |
| Total de cancelados (7d) | 3122 |
| Taxa de falha global | 3.6% |
| Minutos estimados (7d) | ~266808 |
| Cache ativo (repo) | 9.69 GB |
| Alertas ativos | 26 |

## Alertas

- **P0 Suites** (`p0-suites.yml`): 🔴 5 falhas consecutivas
- **Supabase Linter Gate** (`supabase-linter-gate.yml`): 🔴 5 falhas consecutivas
- **Edge Functions — Deno Tests** (`edge-functions-deno-tests.yml`): 🔴 3 falhas consecutivas
- **Reusable — E2E Runtime Relevance** (`_e2e-relevance.yml`): ⚠️ sem run em ≥7d
- **_secrets-check (reusable)** (`_secrets-check.yml`): ⚠️ sem run em ≥7d
- **capacity-growth-report** (`capacity-growth-report.yml`): ⚠️ sem run em ≥7d
- **CI Metrics Weekly (E66/E87)** (`ci-metrics-weekly.yml`): ⚠️ sem run em ≥7d
- **db-data-backup** (`db-data-backup.yml`): ⚠️ sem run em ≥7d
- **ddl-out-of-band-detector** (`ddl-out-of-band-detector.yml`): ⚠️ sem run em ≥7d
- **Delete Orphan Edge Functions** (`delete-orphan-edges.yml`): ⚠️ sem run em ≥7d
- **DR Drill Reminder** (`dr-drill-reminder.yml`): ⚠️ sem run em ≥7d
- **E2E Freight — Matrix (E80)** (`e2e-freight.yml`): ⚠️ sem run em ≥7d
- **E2E — Prova logada das telas religadas (órfãos A)** (`e2e-prova-orfaos-a.yml`): ⚠️ sem run em ≥7d
- **E2E Quotes — Matrix (E77)** (`e2e-quotes.yml`): ⚠️ sem run em ≥7d
- **Inventário do estado real (semanal)** (`inventario-estado-semanal.yml`): ⚠️ sem run em ≥7d
- **migration-dry-run** (`migration-dry-run.yml`): ⚠️ sem run em ≥7d
- **pgss-slo-report** (`pgss-slo-report.yml`): ⚠️ sem run em ≥7d
- **Policies Baseline** (`policies-baseline.yml`): ⚠️ sem run em ≥7d
- **Ratchet Weekly — Baixar baselines** (`ratchet-weekly.yml`): ⚠️ sem run em ≥7d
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
| 1 | Deploy Gates | 106601 | 500 | 32 |
| 2 | Static Checks | 50712 | 500 | 44 |
| 3 | E2E — Fluxos críticos (catálogo, kit, login, mockup) | 33189 | 500 | 20 |
| 4 | CodeQL | 26482 | 500 | 2 |
| 5 | Edge Functions — Deno Tests | 9563 | 147 | 5 |
| 6 | P0 Suites | 9095 | 181 | 22 |
| 7 | Contexto para agentes de IA (1 h) | 6544 | 500 | 0 |
| 8 | Release Please | 5799 | 500 | 0 |
| 9 | Gitleaks — Full History Audit | 5713 | 500 | 1 |
| 10 | Supabase Linter Gate | 3031 | 264 | 10 |

## Por workflow

| Workflow | Runs | Falhas | Taxa | Cancelados | Skipped | Min est. | p95 (30d) | Último run | Alertas |
|---|---|---|---|---|---|---|---|---|---|
| Static Checks | 500 | 44 | 9% | 161 | 0 | 50712 | 472m55s | 2026-12-14 | ✅ |
| Deploy Gates | 500 | 32 | 6% | 444 | 0 | 106601 | 556m20s | 2026-12-14 | ✅ |
| P0 Suites | 181 | 22 | 12% | 136 | 0 | 9095 | 140m2s | 2026-12-14 | 🔴 5 falhas consecutivas |
| E2E — Fluxos críticos (catálogo, kit, login, mockup) | 500 | 20 | 4% | 312 | 0 | 33189 | 353m50s | 2026-12-14 | ✅ |
| Uptime Monitor | 53 | 13 | 25% | 10 | 0 | 1666 | 32m50s | 2026-12-15 | ✅ |
| Supabase Linter Gate | 264 | 10 | 4% | 239 | 0 | 3031 | 60m34s | 2026-12-14 | 🔴 5 falhas consecutivas |
| Edge Functions — Deno Tests | 147 | 5 | 3% | 44 | 0 | 9563 | 244m17s | 2026-12-14 | 🔴 3 falhas consecutivas |
| CodeQL | 500 | 2 | 0% | 332 | 0 | 26482 | 327m57s | 2026-12-14 | ✅ |
| Required Checks Guard | 44 | 2 | 5% | 21 | 0 | 1665 | 93m22s | 2026-12-14 | ✅ |
| Gitleaks — Full History Audit | 500 | 1 | 0% | 460 | 0 | 5713 | 59m40s | 2026-12-14 | ✅ |
| edge-functions-drift-check | 26 | 1 | 4% | 16 | 0 | 659 | 64m55s | 2026-12-14 | ✅ |
| DB — Aplicação controlada de migration única (E15) | 21 | 1 | 5% | 11 | 0 | 594 | 31m36s | 2026-12-14 | ✅ |
| db-schema-drift-check | 5 | 1 | 20% | 1 | 0 | 161 | 52m2s | 2026-12-14 | ✅ |
| E2E Stock — Matrix (E80) | 2 | 1 | 50% | 1 | 0 | 184 | 131m53s | 2026-12-14 | ✅ |
| Nightly Full CI | 2 | 1 | 50% | 1 | 0 | 226 | 182m57s | 2026-12-15 | ✅ |
| schema-snapshot-export | 2 | 1 | 50% | 1 | 0 | 76 | 56m13s | 2026-12-15 | ✅ |
| Contexto para agentes de IA (1 h) | 500 | 0 | 0% | 465 | 0 | 6544 | 56m10s | 2026-12-15 | ✅ |
| Release Please | 500 | 0 | 0% | 462 | 0 | 5799 | 60m50s | 2026-12-14 | ✅ |
| Dependabot Updates | 34 | 0 | 0% | 1 | 0 | 181 | 8m32s | 2026-12-14 | ✅ |
| Quote Number Hardening — Verify (canonical DB) | 14 | 0 | 0% | 0 | 0 | 972 | 64m5s | 2026-12-15 | ✅ |
| cron-failure-report | 13 | 0 | 0% | 1 | 0 | 889 | 393m43s | 2026-12-15 | ✅ |
| wraparound-monitor-report | 7 | 0 | 0% | 0 | 0 | 284 | 95m28s | 2026-12-14 | ✅ |
| Deploy Edge Functions | 2 | 0 | 0% | 1 | 0 | 2078 | 349m18s | 2026-12-13 | ✅ |
| Cache Prune | 1 | 0 | 0% | 0 | 0 | 4 | 398m20s | 2026-12-15 | ✅ |
| Deploy to Vercel (Manual Fallback) | 1 | 0 | 0% | 1 | 0 | 20 | 19m39s | 2026-12-14 | ✅ |
| E2E Cart — Matrix (E79) | 1 | 0 | 0% | 1 | 0 | 353 | 352m28s | 2026-12-12 | ✅ |
| Sync labels | 1 | 0 | 0% | 0 | 0 | 67 | 66m28s | 2026-12-14 | ✅ |
| Reusable — E2E Runtime Relevance | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| _secrets-check (reusable) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| capacity-growth-report | 0 | 0 | — | 0 | 0 | 0 | 409m27s | 2026-12-07 | ⚠️ sem run em ≥7d |
| CI Metrics Weekly (E66/E87) | 0 | 0 | — | 0 | 0 | 0 | 416m25s | 2026-12-07 | ⚠️ sem run em ≥7d |
| db-data-backup | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| ddl-out-of-band-detector | 0 | 0 | — | 0 | 0 | 0 | 374m6s | 2026-12-07 | ⚠️ sem run em ≥7d |
| Delete Orphan Edge Functions | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| DR Drill Reminder | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| E2E Freight — Matrix (E80) | 0 | 0 | — | 0 | 0 | 0 | 9m26s | 2026-12-04 | ⚠️ sem run em ≥7d |
| E2E — Prova logada das telas religadas (órfãos A) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| E2E Quotes — Matrix (E77) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Inventário do estado real (semanal) | 0 | 0 | — | 0 | 0 | 0 | 366m25s | 2026-12-07 | ⚠️ sem run em ≥7d |
| migration-dry-run | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| pgss-slo-report | 0 | 0 | — | 0 | 0 | 0 | 415m51s | 2026-12-07 | ⚠️ sem run em ≥7d |
| Policies Baseline | 0 | 0 | — | 0 | 0 | 0 | 1m16s | 2026-11-26 | ⚠️ sem run em ≥7d |
| Ratchet Weekly — Baixar baselines | 0 | 0 | — | 0 | 0 | 0 | 469m3s | 2026-12-07 | ⚠️ sem run em ≥7d |
| Regenerate Supabase Types | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| temp-read-vercel-log | 0 | 0 | — | 0 | 0 | 0 | 11s | 2026-12-05 | ⚠️ sem run em ≥7d |
| Copilot | 0 | 0 | — | 0 | 0 | 0 | 4m48s | 2026-12-01 | ⚠️ sem run em ≥7d |
| Copilot code review | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Copilot cloud agent | 0 | 0 | — | 0 | 0 | 0 | 1m59s | 2026-12-01 | ⚠️ sem run em ≥7d |
| Dependency Graph | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| pages-build-deployment | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |

---
_Gerado automaticamente. Não editar manualmente._
