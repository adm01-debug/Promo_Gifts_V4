# Métricas de CI — 2026-11-30

> **Período:** semana de 2026-11-23 a 2026-11-30  
> **Gerado por:** `scripts/ci-metrics.mjs` (E87/E93)  
> **Repo:** adm01-debug/Promo_Gifts_V4

## Resumo

| Métrica | Valor |
|---|---|
| Workflows ativos | 45 |
| Total de runs (7d) | 2656 |
| Total de falhas (7d) | 328 |
| Total de cancelados (7d) | 171 |
| Taxa de falha global | 12.3% |
| Minutos estimados (7d) | ~22441 |
| Cache ativo (repo) | 7.12 GB |
| Alertas ativos | 22 |

## Alertas

- **Deploy Gates** (`deploy-gates.yml`): 🔴 5 falhas consecutivas
- **DB — Aplicação controlada de migration única (E15)** (`db-apply-migration.yml`): 🔴 5 falhas consecutivas
- **schema-snapshot-export** (`schema-snapshot-export.yml`): 🔴 3 falhas consecutivas
- **Dependabot Updates** (`dynamic/dependabot/dependabot-updates`): 🔴 5 falhas consecutivas
- **edge-functions-drift-check** (`edge-functions-drift-check.yml`): 🔴 5 falhas consecutivas
- **Supabase Linter Gate** (`supabase-linter-gate.yml`): 🔴 3 falhas consecutivas
- **E2E Stock — Matrix (E80)** (`e2e-stock.yml`): 🔴 4 falhas consecutivas
- **Nightly Full CI** (`nightly-full.yml`): 🔴 5 falhas consecutivas
- **Reusable — E2E Runtime Relevance** (`_e2e-relevance.yml`): ⚠️ sem run em ≥7d
- **_secrets-check (reusable)** (`_secrets-check.yml`): ⚠️ sem run em ≥7d
- **CI Metrics Weekly (E66/E87)** (`ci-metrics-weekly.yml`): ⚠️ sem run em ≥7d
- **Delete Orphan Edge Functions** (`delete-orphan-edges.yml`): ⚠️ sem run em ≥7d
- **Deploy to Vercel (Manual Fallback)** (`deploy-vercel.yml`): ⚠️ sem run em ≥7d
- **DR Drill Reminder** (`dr-drill-reminder.yml`): ⚠️ sem run em ≥7d
- **Sync labels** (`labels-sync.yml`): ⚠️ sem run em ≥7d
- **migration-dry-run** (`migration-dry-run.yml`): ⚠️ sem run em ≥7d
- **Regenerate Supabase Types** (`regenerate-supabase-types.yml`): ⚠️ sem run em ≥7d
- **Copilot** (`dynamic/agents/copilot-pull-request-reviewer`): ⚠️ sem run em ≥7d
- **Copilot code review** (`dynamic/copilot-pull-request-reviewer/copilot-pull-request-reviewer`): ⚠️ sem run em ≥7d
- **Copilot cloud agent** (`dynamic/copilot-swe-agent/copilot`): ⚠️ sem run em ≥7d
- **Dependency Graph** (`dynamic/dependabot/update-graph`): ⚠️ sem run em ≥7d
- **pages-build-deployment** (`dynamic/pages/pages-build-deployment`): ⚠️ sem run em ≥7d

## Top 10 por minutos estimados (7d)

| # | Workflow | Min est. | Runs | Falhas |
|---|---|---|---|---|
| 1 | Deploy Gates | 9447 | 500 | 179 |
| 2 | CodeQL | 5166 | 332 | 1 |
| 3 | Contexto para agentes de IA (1 h) | 2507 | 330 | 2 |
| 4 | Static Checks | 1963 | 500 | 64 |
| 5 | Gitleaks — Full History Audit | 664 | 216 | 8 |
| 6 | Release Please | 617 | 209 | 0 |
| 7 | Uptime Monitor | 595 | 336 | 0 |
| 8 | DB — Aplicação controlada de migration única (E15) | 431 | 60 | 28 |
| 9 | Edge Functions — Deno Tests | 371 | 28 | 0 |
| 10 | schema-snapshot-export | 150 | 13 | 12 |

## Por workflow

| Workflow | Runs | Falhas | Taxa | Cancelados | Skipped | Min est. | p95 (30d) | Último run | Alertas |
|---|---|---|---|---|---|---|---|---|---|
| Deploy Gates | 500 | 179 | 36% | 82 | 0 | 9447 | 51m56s | 2026-11-30 | 🔴 5 falhas consecutivas |
| Static Checks | 500 | 64 | 13% | 11 | 0 | 1963 | 11m29s | 2026-11-30 | ✅ |
| DB — Aplicação controlada de migration única (E15) | 60 | 28 | 47% | 3 | 0 | 431 | 72m40s | 2026-11-30 | 🔴 5 falhas consecutivas |
| schema-snapshot-export | 13 | 12 | 92% | 0 | 0 | 150 | 37m11s | 2026-11-30 | 🔴 3 falhas consecutivas |
| db-schema-drift-check | 24 | 9 | 38% | 0 | 0 | 138 | 44m52s | 2026-11-29 | ✅ |
| Gitleaks — Full History Audit | 216 | 8 | 4% | 12 | 0 | 664 | 5m | 2026-11-30 | ✅ |
| Dependabot Updates | 26 | 8 | 31% | 0 | 0 | 91 | 19m57s | 2026-11-25 | 🔴 5 falhas consecutivas |
| edge-functions-drift-check | 8 | 8 | 100% | 0 | 0 | 31 | 158m25s | 2026-11-29 | 🔴 5 falhas consecutivas |
| Supabase Linter Gate | 3 | 3 | 100% | 0 | 0 | 3 | 164m34s | 2026-11-30 | 🔴 3 falhas consecutivas |
| Contexto para agentes de IA (1 h) | 330 | 2 | 1% | 27 | 0 | 2507 | 18m12s | 2026-11-30 | ✅ |
| E2E Stock — Matrix (E80) | 2 | 2 | 100% | 0 | 0 | 42 | 89m3s | 2026-11-30 | 🔴 4 falhas consecutivas |
| Nightly Full CI | 2 | 2 | 100% | 0 | 0 | 33 | 66m5s | 2026-11-30 | 🔴 5 falhas consecutivas |
| CodeQL | 332 | 1 | 0% | 22 | 0 | 5166 | 18m47s | 2026-11-30 | ✅ |
| E2E Cart — Matrix (E79) | 1 | 1 | 100% | 0 | 0 | 21 | 56m57s | 2026-11-29 | ✅ |
| E2E Quotes — Matrix (E77) | 1 | 1 | 100% | 0 | 0 | 1 | 134m25s | 2026-11-29 | ✅ |
| Uptime Monitor | 336 | 0 | 0% | 0 | 0 | 595 | 3m3s | 2026-11-30 | ✅ |
| Release Please | 209 | 0 | 0% | 11 | 0 | 617 | 5m43s | 2026-11-29 | ✅ |
| Edge Functions — Deno Tests | 28 | 0 | 0% | 3 | 0 | 371 | 46m48s | 2026-11-29 | ✅ |
| Quote Number Hardening — Verify (canonical DB) | 28 | 0 | 0% | 0 | 0 | 61 | 33m2s | 2026-11-30 | ✅ |
| Required Checks Guard | 16 | 0 | 0% | 0 | 0 | 39 | 29m52s | 2026-11-29 | ✅ |
| wraparound-monitor-report | 7 | 0 | 0% | 0 | 0 | 7 | 6m47s | 2026-11-30 | ✅ |
| Policies Baseline | 5 | 0 | 0% | 0 | 0 | 6 | 58m59s | 2026-11-26 | ✅ |
| Cache Prune | 1 | 0 | 0% | 0 | 0 | 1 | 31s | 2026-11-30 | ✅ |
| capacity-growth-report | 1 | 0 | 0% | 0 | 0 | 17 | 16m44s | 2026-11-23 | ✅ |
| ddl-out-of-band-detector | 1 | 0 | 0% | 0 | 0 | 1 | 1m20s | 2026-11-23 | ✅ |
| Deploy Edge Functions | 1 | 0 | 0% | 0 | 0 | 20 | 742m30s | 2026-11-26 | ✅ |
| E2E — Fluxos críticos (catálogo, kit, login, mockup) | 1 | 0 | 0% | 0 | 0 | 2 | 1m25s | 2026-11-29 | ✅ |
| E2E Freight — Matrix (E80) | 1 | 0 | 0% | 0 | 0 | 3 | 30m29s | 2026-11-29 | ✅ |
| Inventário do estado real (semanal) | 1 | 0 | 0% | 0 | 0 | 10 | 9m59s | 2026-11-23 | ✅ |
| pgss-slo-report | 1 | 0 | 0% | 0 | 0 | 1 | 5m11s | 2026-11-23 | ✅ |
| Ratchet Weekly — Baixar baselines | 1 | 0 | 0% | 0 | 0 | 2 | 2m4s | 2026-11-23 | ✅ |
| Reusable — E2E Runtime Relevance | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| _secrets-check (reusable) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| CI Metrics Weekly (E66/E87) | 0 | 0 | — | 0 | 0 | 0 | 13m48s | 2026-11-23 | ⚠️ sem run em ≥7d |
| Delete Orphan Edge Functions | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Deploy to Vercel (Manual Fallback) | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| DR Drill Reminder | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Sync labels | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| migration-dry-run | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Regenerate Supabase Types | 0 | 0 | — | 0 | 0 | 0 | 1m13s | 2026-11-20 | ⚠️ sem run em ≥7d |
| Copilot | 0 | 0 | — | 0 | 0 | 0 | 8m44s | 2026-11-13 | ⚠️ sem run em ≥7d |
| Copilot code review | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |
| Copilot cloud agent | 0 | 0 | — | 0 | 0 | 0 | 9m41s | 2026-11-13 | ⚠️ sem run em ≥7d |
| Dependency Graph | 0 | 0 | — | 0 | 0 | 0 | 1m10s | 2026-11-04 | ⚠️ sem run em ≥7d |
| pages-build-deployment | 0 | 0 | — | 0 | 0 | 0 | — | — | ⚠️ sem run em ≥7d |

---
_Gerado automaticamente. Não editar manualmente._
