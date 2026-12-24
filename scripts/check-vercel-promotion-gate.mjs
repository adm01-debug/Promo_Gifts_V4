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
 *   - run do workflow ainda `queued` (nenhum job iniciado, nenhum runner pegou
 *     o run): libera. Sem job iniciado não existe veredito a esperar — a fila do
 *     repositório já chegou a ficar sem runner e, como a Vercel não redispara
 *     deploy quando o gate finalmente conclui, bloquear aqui parava 100% das
 *     promoções para sempre (observado em 23/12/2026: 12 deploys de produção
 *     seguidos CANCELADOS em ~5s).
 *
 * Sem `VERCEL_GIT_COMMIT_SHA` (execução fora da Vercel) e sem `--sha`: sai 75,
 * que não é 0 nem 1 — a Vercel trata como falha do ignoreCommand e constrói,
 * que é o comportamento anterior. Nunca libera por erro interno.
 *
 *   node scripts/check-vercel-promotion-gate.mjs [--sha <commit>] [--repo <owner/name>]
 *
 * Env: GITHUB_TOKEN ou GH_TOKEN (opcional — o repositório é público e a API de
 * runs/checks responde sem autenticação; com token o limite de requisições é
 * maior); VERCEL_GIT_COMMIT_SHA; VERCEL_GIT_REPO_SLUG;
 * GATE_VERCEL_FORCE=deploy|skip (escape operacional).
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

/** Conclusões que provam veredito vermelho — não existe deploy possível. */
const CONCLUSOES_VERMELHAS = new Set(['failure', 'cancelled', 'timed_out', 'action_required']);

/**
 * Decide a promoção a partir do que a API devolveu. Pura de propósito: é o
 * núcleo que o teste unitário exercita sem tocar na rede.
 *
 * @param {{runsDoGate: {status?: string|null, conclusion: string|null}[], gate: {status: string, conclusion: string|null}|null}} entrada
 * @returns {{acao: 'deploy'|'skip', motivo: string}}
 */
export function avaliar({ runsDoGate, gate }) {
  if (runsDoGate.length === 0) {
    return { acao: 'deploy', motivo: `commit sem run de ${GATE_WORKFLOW}` };
  }
  if (!gate) {
    // Run na fila sem job iniciado = nenhum runner pegou. O gate não vai
    // publicar veredito e a Vercel não redispara o build quando ele concluir;
    // esperar aqui é esperar para sempre.
    const iniciou = runsDoGate.some((r) => (r.status && r.status !== 'queued') || r.conclusion);
    if (!iniciou) {
      return {
        acao: 'deploy',
        motivo: `run de ${GATE_WORKFLOW} ainda em fila (sem job iniciado); nenhum veredito a esperar`,
      };
    }
    return { acao: 'skip', motivo: `run de ${GATE_WORKFLOW} sem check "${GATE_CHECK}"` };
  }
  if (gate.conclusion === 'success') {
    return { acao: 'deploy', motivo: `"${GATE_CHECK}" concluído em success` };
  }
  if (CONCLUSOES_VERMELHAS.has(gate.conclusion)) {
    return {
      acao: 'skip',
      motivo: `"${GATE_CHECK}" concluído em ${gate.conclusion}; commit não tem veredito verde`,
    };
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

  // VERCEL_GIT_REPO_SLUG é só o nome do repositório ("Promo_Gifts_V4"); o dono
  // vem em VERCEL_GIT_REPO_OWNER. Usar o slug sozinho monta /repos/<nome>/… e a
  // API responde 404 para tudo, o que derrubava toda promoção de produção.
  const slugDoAmbiente = process.env.VERCEL_GIT_REPO_SLUG || '';
  const ownerDoAmbiente = process.env.VERCEL_GIT_REPO_OWNER || '';
  const repoDoAmbiente = slugDoAmbiente.includes('/')
    ? slugDoAmbiente
    : ownerDoAmbiente && slugDoAmbiente
      ? `${ownerDoAmbiente}/${slugDoAmbiente}`
      : '';
  const repo = argOf('--repo') || repoDoAmbiente || DEFAULT_REPO;
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

  // O repositório é público: a API de runs e de check-runs responde 200 sem
  // autenticação, então o token é opcional (serve só para o limite de
  // requisições). O buraco que o token cobria é outro: se a API responder 404,
  // a lista vem vazia e avaliar() concluiria "constrói" sem porteiro. Por isso
  // a ausência de resposta é tratada abaixo como inconclusiva, com ou sem token.
  if (!token) {
    log('sem GITHUB_TOKEN: lendo runs e checks como repositório público');
  }
  const api = process.env.GITHUB_API_URL || 'https://api.github.com';

  // Sem token o limite é por IP (60 req/h) e os IPs de build são compartilhados:
  // uma única retentativa cobre a janela em que o limite acabou de virar. Um 403
  // de limite nunca libera o deploy — cai no exit 75, como antes.
  async function gh(pathname, { retryEm403 = true } = {}) {
    const res = await fetch(`${api}${pathname}`, {
      headers: {
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    if (res.status === 404) return null;
    if (res.status === 403 && retryEm403) {
      const corpo = (await res.text()).slice(0, 200);
      if (/rate limit/i.test(corpo)) {
        log('limite de requisições do GitHub atingido; nova tentativa em 20s');
        await new Promise((r) => setTimeout(r, 20_000));
        return gh(pathname, { retryEm403: false });
      }
      throw new Error(`${pathname} → HTTP 403 ${corpo}`);
    }
    if (!res.ok) {
      throw new Error(`${pathname} → HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    }
    return res.json();
  }

  try {
    // 404 (null) e lista vazia são coisas diferentes: lista vazia é um commit
    // sem run do gate; 404 é a API não respondendo pelo commit (repositório
    // privado sem token, SHA de fork, slug errado). Tratar 404 como lista vazia
    // promoveria um commit não avaliado.
    const runsResp = await gh(`/repos/${repo}/actions/runs?head_sha=${sha}&per_page=100`);
    const checksResp = await gh(`/repos/${repo}/commits/${sha}/check-runs?per_page=100`);
    if (runsResp === null || checksResp === null) {
      console.error(
        '[vercel-promotion-gate] inconclusivo: a API do GitHub respondeu 404 para ' +
          `${repo}@${sha.slice(0, 7)} (runs=${runsResp === null ? '404' : 'ok'}, ` +
          `checks=${checksResp === null ? '404' : 'ok'}). ` +
          'Sem ler o check "Gate Final - Deploy Ready" a promoção ficaria sem porteiro. ' +
          'Se o repositório passou a ser privado, configure GITHUB_TOKEN no projeto da Vercel. ' +
          'Para publicar um rollback mesmo assim, use GATE_VERCEL_FORCE=deploy.',
      );
      process.exit(75);
    }
    const runsDoGate = (runsResp.workflow_runs ?? []).filter((r) => (r.path || '').endsWith(GATE_WORKFLOW));

    const checks = checksResp.check_runs ?? [];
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
