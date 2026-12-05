#!/usr/bin/env node
/**
 * check-vercel-promotion-gate.mjs (P0 #38)
 *
 * Porteiro da promoção para produção na Vercel. Chamado pelo `ignoreCommand` do
 * `vercel.json`: código 0 = ignora o build, código 1 = constrói e promove.
 *
 * Causa: o `vercel.json` só tinha `git.deploymentEnabled` por branch. Qualquer
 * commit que chegasse na `main` era promovido pela integração nativa, mesmo com
 * o `deploy-gates.yml` vermelho — `Gate Final - Deploy Ready` é o único required
 * check da `main`, mas ele barra o merge, não o deploy de um commit que já está
 * lá (merge direto, revert, push de bot).
 *
 * Regra: promove apenas quando, no commit exato que a Vercel está construindo,
 * o check run `Gate Final - Deploy Ready` terminou em `success`.
 *
 *   - preview (branch != main): libera. O preview não atende cliente.
 *   - commit sem nenhum run do workflow: libera. Não houve gate a esperar —
 *     isso acontece em PR de fork e em push de tag, que não vão para produção.
 *   - commit COM run do workflow e sem `Gate Final` concluído/success: bloqueia.
 *     Aqui está o ganho: o deploy espera o gate em vez de atropelá-lo.
 *
 * Sem `VERCEL_GIT_COMMIT_SHA` (execução fora da Vercel) e sem `--sha`: sai 75,
 * que não é 0 nem 1 — a Vercel trata como falha do ignoreCommand e constrói,
 * que é o comportamento anterior. Nunca libera por erro interno.
 *
 *   node scripts/check-vercel-promotion-gate.mjs [--sha <commit>] [--repo <owner/name>]
 *
 * Env: GITHUB_TOKEN ou GH_TOKEN (OBRIGATÓRIO — o repositório é privado; sem
 * token a API responde 404 e o porteiro sairia 75 a cada build); VERCEL_GIT_COMMIT_SHA;
 * VERCEL_GIT_REPO_SLUG; GATE_VERCEL_FORCE=deploy|skip (escape operacional).
 */
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { CHECK_RESULT_STATUS, emitCheckResult } from './check-result-contract.mjs';

const GATE_CHECK = 'Gate Final - Deploy Ready';
const GATE_WORKFLOW = 'deploy-gates.yml';
const DEFAULT_REPO = 'adm01-debug/Promo_Gifts_V4';
const MAIN_BRANCHES = new Set(['main', 'master']);

const argv = process.argv.slice(2);
const argOf = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

function log(line) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
  }
  console.log(`[vercel-promotion-gate] ${line}`);
}

// Registra o veredito sem sair: aqui o código de saída tem significado próprio
// (0 = PULA o build), então quem decide o exit é decide()/pular().
function concluir(status, summary) {
  log(summary);
  emitCheckResult({ check: 'vercel-promotion-gate', status, summary });
}

/**
 * Decide a promoção a partir do que a API devolveu. Pura de propósito: é o
 * núcleo que o teste unitário exercita sem tocar na rede.
 *
 * @param {{runsDoGate: {conclusion: string|null}[], gate: {status: string, conclusion: string|null}|null}} entrada
 * @returns {{acao: 'deploy'|'skip', motivo: string}}
 */
export function avaliar({ runsDoGate, gate }) {
  if (runsDoGate.length === 0) {
    return { acao: 'deploy', motivo: `commit sem run de ${GATE_WORKFLOW}` };
  }
  if (!gate) {
    return { acao: 'skip', motivo: `run de ${GATE_WORKFLOW} sem check "${GATE_CHECK}"` };
  }
  if (gate.conclusion === 'success') {
    return { acao: 'deploy', motivo: `"${GATE_CHECK}" concluído em success` };
  }
  return {
    acao: 'skip',
    motivo: `"${GATE_CHECK}" está em ${gate.status}/${gate.conclusion ?? 'sem conclusão'}`,
  };
}

/** `deploy` = constrói e promove; `skip` = ignora o build. */
function decide(motivo) {
  concluir(CHECK_RESULT_STATUS.PASSED, `deploy: ${motivo}`);
  process.stdout.write(`deploy: ${motivo}\n`);
  process.exit(1);
}

function pular(motivo) {
  concluir(CHECK_RESULT_STATUS.PASSED, `skip: ${motivo}`);
  process.stdout.write(`skip: ${motivo}\n`);
  process.exit(0);
}

async function main() {
  // Escape operacional: rollback de emergência não pode ficar preso a um gate
  // quebrado. Registrado no log para não ser usado em silêncio.
  if (process.env.GATE_VERCEL_FORCE === 'deploy') decide('GATE_VERCEL_FORCE=deploy');
  if (process.env.GATE_VERCEL_FORCE === 'skip') pular('GATE_VERCEL_FORCE=skip');

  const branch = process.env.VERCEL_GIT_COMMIT_REF || '';
  if (branch && !MAIN_BRANCHES.has(branch)) {
    pular(`branch ${branch} não é main; preview não atende cliente`);
  }

  const sha = argOf('--sha') || process.env.VERCEL_GIT_COMMIT_SHA || '';
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    // 75 é o "não verificável" combinado no repositório: a Vercel constrói.
    console.error(`[vercel-promotion-gate] inconclusivo: sem SHA do commit (recebido "${sha}")`);
    process.exit(75);
  }

  const repo = argOf('--repo') || process.env.VERCEL_GIT_REPO_SLUG || DEFAULT_REPO;
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

  // O repositório é privado: sem token a API de checks responde 404 e o porteiro
  // concluiria "constrói". Falhar aqui é o único jeito de o buraco não passar
  // despercebido — a Vercel mostra o build como "skipped", não como publicado.
  if (!token) {
    console.error(
      '[vercel-promotion-gate] inconclusivo: GITHUB_TOKEN ausente no projeto da Vercel. ' +
        'Sem ele não há como ler o check "Gate Final - Deploy Ready" e a promoção ficaria sem porteiro. ' +
        'Para publicar um rollback sem token, use GATE_VERCEL_FORCE=deploy.',
    );
    process.exit(75);
  }
  const api = process.env.GITHUB_API_URL || 'https://api.github.com';

  async function gh(pathname) {
    const res = await fetch(`${api}${pathname}`, {
      headers: {
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`${pathname} → HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    }
    return res.json();
  }

  try {
    const runs = (await gh(`/repos/${repo}/actions/runs?head_sha=${sha}&per_page=100`))?.workflow_runs ?? [];
    const runsDoGate = runs.filter((r) => (r.path || '').endsWith(GATE_WORKFLOW));

    const checks = (await gh(`/repos/${repo}/commits/${sha}/check-runs?per_page=100`))?.check_runs ?? [];
    const { acao, motivo } = avaliar({
      runsDoGate,
      gate: checks.find((c) => c.name === GATE_CHECK) ?? null,
    });
    if (acao === 'deploy') decide(motivo);
    pular(`${motivo} para ${sha.slice(0, 7)}; será promovido quando o gate passar`);
  } catch (error) {
    // Falha de rede não pode virar "libera": a próxima tentativa da Vercel
    // (ou o redeploy manual) resolve sem publicar commit não avaliado.
    console.error(`[vercel-promotion-gate] inconclusivo: ${error.message}`);
    process.exit(75);
  }
}

// Só executa quando chamado como script: o teste importa `avaliar` deste módulo
// e não pode disparar process.exit por tabela.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
