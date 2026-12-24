#!/usr/bin/env node
/**
 * check-actions-policy.mjs
 *
 * Guarda a política de GitHub Actions do repositório (Settings → Actions →
 * General → "Actions permissions"), que não era vigiada por nada.
 *
 * Por que existe: em 2026-12-01, entre 19:36Z e 21:36Z, a política do repo foi
 * para `allowed_actions: "local_only"`. Nesse modo o GitHub recusa qualquer
 * action que não viva no próprio repositório — inclusive `actions/checkout` —
 * e o run termina em `startup_failure` SEM criar job nenhum. Efeito medido:
 * 100% dos runs (PR, push e cron) morreram por ~7h; as PRs ficaram sem check
 * algum (não vermelho: ausente), então nem o required check "Gate Final -
 * Deploy Ready" reprovava — simplesmente nunca chegava. Nenhum gate do repo
 * detectava isso, porque todo gate do repo é um workflow, e nenhum workflow
 * conseguia iniciar. Ver docs/postmortems/POSTMORTEM_2026-12-02_ACTIONS_LOCAL_ONLY.md.
 *
 * Duas checagens independentes:
 *
 *   1. ESTÁTICA (sempre roda, sem credencial): toda action de terceiro usada em
 *      `.github/workflows/**` e `.github/actions/**` precisa estar coberta por
 *      `selected_actions.patterns_allowed` de `.github/actions-policy.json`.
 *      Pega o caso "PR adicionou uma action nova e esqueceu a allowlist", que
 *      derruba em `startup_failure` o workflow que a usa.
 *
 *      LIMITE: só vê o que está escrito neste repositório. A allowlist do GitHub
 *      vale também para as actions ANINHADAS dentro de uma action composta de
 *      terceiro, e essas vivem no repositório dela — este script não as alcança.
 *      Exemplo real: `supabase/setup-cli` usa `oven-sh/setup-bun` internamente, e
 *      sem esse padrão o `Gate E40` morria em `startup_failure` enquanto a
 *      checagem estática passava (medido na PR #4384, 2026-12-02). Dependência
 *      transitiva só aparece empiricamente, quando o job falha; ao adicionar uma
 *      action composta, rode o workflow que a usa antes de considerar a
 *      allowlist completa.
 *
 *   2. VIVA (precisa de token com `administration: read`): compara a política
 *      REAL do repo com a do SSOT. É esta que pega a mudança feita no painel.
 *      Sem token, a checagem viva fica `inconclusive` (exit 2) e o job avisa
 *      — mesmo contrato de check-result-contract.mjs usado pelos outros gates.
 *
 * Uso:
 *   node scripts/check-actions-policy.mjs                 # estática + viva se houver token
 *   node scripts/check-actions-policy.mjs --require-live   # exige a checagem viva
 *   node scripts/check-actions-policy.mjs --static-only    # só a estática
 *
 * Variáveis: GH_TOKEN|GITHUB_TOKEN (token de leitura de administração),
 * GITHUB_REPOSITORY (owner/repo; default lido do remote `origin`).
 *
 * Exit codes: 0 (`passed`/`static-pass`), 1 (drift — falha), 2 (`inconclusive`).
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import {
  CHECK_RESULT_STATUS,
  concludeCheck,
  shouldRequireLive,
} from './check-result-contract.mjs';

const CHECK = 'actions-policy';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POLICY_FILE = path.join(ROOT, '.github', 'actions-policy.json');
const SCAN_DIRS = [
  path.join(ROOT, '.github', 'workflows'),
  path.join(ROOT, '.github', 'actions'),
];

/** `uses:` que não é action de terceiro: local (./), docker:// ou workflow reutilizável do próprio repo. */
function isLocalUses(spec) {
  return spec.startsWith('./') || spec.startsWith('.github/') || spec.startsWith('docker://');
}

/** `actions/*` e `github/*` entram por `github_owned_allowed`, não pela lista de padrões. */
function isGithubOwned(spec) {
  const owner = spec.split('/')[0];
  return owner === 'actions' || owner === 'github';
}

function listFilesRecursive(dir) {
  let out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out = out.concat(listFilesRecursive(full));
    else if (/\.(ya?ml)$/i.test(entry)) out.push(full);
  }
  return out;
}

/** Devolve Map<"owner/repo", Set<"arquivo relativo">> das actions de terceiro usadas. */
function collectThirdPartyUses() {
  const found = new Map();
  for (const dir of SCAN_DIRS) {
    for (const file of listFilesRecursive(dir)) {
      const text = readFileSync(file, 'utf8');
      for (const line of text.split('\n')) {
        const m = /^\s*-?\s*uses:\s*['"]?([^'"\s#]+)/.exec(line);
        if (!m) continue;
        const spec = m[1];
        if (isLocalUses(spec) || isGithubOwned(spec)) continue;
        // Guarda o caminho COMPLETO sem a ref: `owner/repo/subpath@ref` →
        // `owner/repo/subpath`. Antes reduzia a `owner/repo`, e aí uma action em
        // subdiretório era conferida só pelo repositório — ver patternCovers.
        const [refless] = spec.split('@');
        const parts = refless.split('/');
        if (parts.length < 2) continue;
        const key = refless;
        const rel = path.relative(ROOT, file);
        if (!found.has(key)) found.set(key, new Set());
        found.get(key).add(rel);
      }
    }
  }
  return found;
}

/**
 * Semântica do GitHub para `patterns_allowed`: o padrão casa com o `uses:` e `*`
 * é curinga. Compara SEGMENTO A SEGMENTO o caminho inteiro sem a ref, então um
 * padrão com menos segmentos que o uso não cobre esse uso.
 *
 * Antes isto olhava só `owner` e `repo`: um `uses: acme/tools/sub-action@v1` era
 * dado como coberto por um padrão `acme/tools@*`. É a mesma classe de erro que
 * derrubou a CI por ~7h em 2026-12-01 (`oven-sh/setup-bun` aninhada dentro de
 * `supabase/setup-cli`): o gate dizia "coberta" e o run morria em
 * `startup_failure`. Ver `coversByRepoOnly` e o postmortem
 * `docs/postmortems/POSTMORTEM_2026-12-02_ACTIONS_LOCAL_ONLY.md`.
 */
export function patternCovers(pattern, usesPath) {
  const [patRefless] = String(pattern).split('@');
  const patParts = patRefless.split('/').filter(Boolean);
  const target = String(usesPath).split('/').filter(Boolean);
  if (patParts.length < 2 || target.length < 2) return false;
  if (patParts.length !== target.length) return false;
  const matches = (pat, val) => pat === '*' || pat === val;
  return patParts.every((pat, i) => matches(pat, target[i]));
}

/**
 * Verdadeiro quando o padrão cobre o REPOSITÓRIO do uso mas não o caminho
 * completo — o caso de action em subdiretório coberta só por um padrão de repo.
 *
 * A documentação do GitHub não diz se `acme/tools@*` libera
 * `acme/tools/sub-action@v1` (os exemplos publicados são de repositório e de
 * owner, nunca de subdiretório). Por isso NÃO tratamos como falha: tratamos
 * como cobertura não verificável estaticamente, do mesmo jeito que a dependência
 * transitiva. Afirmar "coberta" sem saber foi o que deixou o buraco passar.
 */
export function coversByRepoOnly(pattern, usesPath) {
  const target = String(usesPath).split('/').filter(Boolean);
  if (target.length <= 2) return false;
  return patternCovers(pattern, target.slice(0, 2).join('/'));
}

/** Frase acrescentada ao resumo quando há action em subdiretório coberta só por padrão de repositório. */
function subpathCaveat(st) {
  if (!st.repoOnly?.length) return '';
  return (
    ` · ATENÇÃO: ${st.repoOnly.length} action(s) em subdiretório coberta(s) apenas por padrão de` +
    ` repositório (${st.repoOnly.map((r) => r.action).join(', ')}) — a documentação do GitHub não` +
    ' diz se isso libera o subdiretório; confira na política viva antes de confiar.'
  );
}

export function runStatic(policy, used = collectThirdPartyUses()) {
  const patterns = policy.selected_actions?.patterns_allowed ?? [];
  const uncovered = [];
  const repoOnly = [];
  for (const [usesPath, files] of used) {
    if (patterns.some((p) => patternCovers(p, usesPath))) continue;
    if (patterns.some((p) => coversByRepoOnly(p, usesPath))) {
      // Action em subdiretório coberta só por padrão de repositório: pode estar
      // liberada ou não (ver coversByRepoOnly). Não derruba o CI e não é dada
      // como coberta — fica registrada como cobertura a conferir.
      repoOnly.push({ action: usesPath, usedIn: [...files].sort().slice(0, 5) });
      continue;
    }
    uncovered.push({ action: usesPath, usedIn: [...files].sort().slice(0, 5) });
  }
  // Padrão que não corresponde a nenhuma action usada: não derruba o CI, mas é
  // permissão a mais — reportado para drenagem, nunca como falha. Os padrões
  // declarados em `transitive_patterns` ficam fora: por definição não aparecem em
  // nenhum `uses:` daqui (são dependências internas de actions compostas de
  // terceiro) e listá-los como "a mais" convidaria a removê-los, derrubando o
  // workflow que depende deles em `startup_failure`.
  const transitive = new Set(policy.selected_actions?.transitive_patterns ?? []);
  const unused = patterns.filter(
    (p) =>
      !transitive.has(p) &&
      ![...used.keys()].some(
        (usesPath) => patternCovers(p, usesPath) || coversByRepoOnly(p, usesPath),
      ),
  );
  return { usedCount: used.size, uncovered, unused, repoOnly };
}

function resolveRepo() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: ROOT,
      encoding: 'utf8',
    }).trim();
    const m = /github\.com[/:]([^/]+)\/([^/.]+)/.exec(url);
    if (m) return `${m[1]}/${m[2]}`;
  } catch {
    /* sem remote: a checagem viva fica inconclusive */
  }
  return null;
}

async function ghGet(repo, pathname, token) {
  const res = await fetch(`https://api.github.com/repos/${repo}/${pathname}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'check-actions-policy',
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GET ${pathname} → HTTP ${res.status} ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function runLive(policy) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const repo = resolveRepo();
  if (!token) return { skipped: 'sem GH_TOKEN/GITHUB_TOKEN' };
  if (!repo) return { skipped: 'não foi possível resolver owner/repo' };

  const perms = await ghGet(repo, 'actions/permissions', token);
  const drift = [];
  if (perms.enabled !== policy.enabled) {
    drift.push(`enabled: esperado ${policy.enabled}, encontrado ${perms.enabled}`);
  }
  if (perms.allowed_actions !== policy.allowed_actions) {
    drift.push(
      `allowed_actions: esperado "${policy.allowed_actions}", encontrado "${perms.allowed_actions}"`,
    );
  }

  let selected = null;
  if (perms.allowed_actions === 'selected') {
    selected = await ghGet(repo, 'actions/permissions/selected-actions', token);
    const want = policy.selected_actions ?? {};
    if (selected.github_owned_allowed !== want.github_owned_allowed) {
      drift.push(
        `github_owned_allowed: esperado ${want.github_owned_allowed}, encontrado ${selected.github_owned_allowed}`,
      );
    }
    if (selected.verified_allowed !== want.verified_allowed) {
      drift.push(
        `verified_allowed: esperado ${want.verified_allowed}, encontrado ${selected.verified_allowed}`,
      );
    }
    const live = new Set(selected.patterns_allowed ?? []);
    const expected = new Set(want.patterns_allowed ?? []);
    const missing = [...expected].filter((p) => !live.has(p));
    const extra = [...live].filter((p) => !expected.has(p));
    if (missing.length) drift.push(`patterns_allowed ausentes no repo: ${missing.join(', ')}`);
    if (extra.length) drift.push(`patterns_allowed a mais no repo: ${extra.join(', ')}`);
  }

  return { repo, perms, selected, drift };
}

async function main() {
  const argv = process.argv.slice(2);
  const staticOnly = argv.includes('--static-only');
  const requireLive = shouldRequireLive(argv);

  let policy;
  try {
    policy = JSON.parse(readFileSync(POLICY_FILE, 'utf8'));
  } catch (error) {
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.INCONCLUSIVE,
      summary: `não foi possível ler .github/actions-policy.json: ${error.message}`,
      details: { reason: 'missing-config' },
    });
    return;
  }

  const st = runStatic(policy);
  if (st.uncovered.length) {
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.FAILED,
      summary: `${st.uncovered.length} action(s) de terceiro usada(s) sem padrão em .github/actions-policy.json — o workflow que as usa termina em startup_failure`,
      details: { uncovered: st.uncovered, unusedPatterns: st.unused },
    });
    return;
  }

  if (staticOnly) {
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.STATIC_PASS,
      summary:
        `${st.usedCount} action(s) de terceiro, todas cobertas pelo SSOT; política viva não conferida (--static-only)` +
        subpathCaveat(st),
      details: { unusedPatterns: st.unused, subpathCoberturaAConferir: st.repoOnly },
    });
    return;
  }

  let live;
  try {
    live = await runLive(policy);
  } catch (error) {
    concludeCheck({
      check: CHECK,
      status: requireLive ? CHECK_RESULT_STATUS.FAILED : CHECK_RESULT_STATUS.INCONCLUSIVE,
      summary: `política viva não pôde ser lida: ${error.message}`,
      details: { reason: 'live-read-failed', requireLive },
    });
    return;
  }

  if (live.skipped) {
    concludeCheck({
      check: CHECK,
      status: requireLive ? CHECK_RESULT_STATUS.INCONCLUSIVE : CHECK_RESULT_STATUS.STATIC_PASS,
      summary:
        `${st.usedCount} action(s) de terceiro, todas cobertas pelo SSOT; política viva não conferida (${live.skipped})` +
        subpathCaveat(st),
      details: {
        reason: 'missing-config',
        unusedPatterns: st.unused,
        subpathCoberturaAConferir: st.repoOnly,
      },
    });
    return;
  }

  if (live.drift.length) {
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.FAILED,
      summary: `política de Actions do repo divergente do SSOT: ${live.drift.join(' | ')}`,
      details: {
        drift: live.drift,
        liveAllowedActions: live.perms.allowed_actions,
        liveEnabled: live.perms.enabled,
        remediacao:
          'Settings → Actions → General → Actions permissions: "Allow <owner>, and select non-<owner>, actions and reusable workflows" com os padrões de .github/actions-policy.json. Em local_only, 100% dos runs morrem em startup_failure.',
      },
    });
    return;
  }

  concludeCheck({
    check: CHECK,
    status: CHECK_RESULT_STATUS.PASSED,
    summary: `política viva confere com o SSOT (allowed_actions=${live.perms.allowed_actions}); ${st.usedCount} action(s) de terceiro cobertas`,
    details: { unusedPatterns: st.unused },
  });
}

// Só executa como CLI. Sem esta guarda, importar o módulo (o teste unitário faz)
// rodava o gate de verdade e chamava process.exit(2) no meio do vitest ? unhandled
// rejection que derrubava o exit code da suíte inteira.
const invokedAsCli =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedAsCli) {
  main().catch((error) => {
    concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.INCONCLUSIVE,
      summary: `erro inesperado: ${error.message}`,
      details: { stack: error.stack?.split('\n').slice(0, 3) },
    });
  });
}
