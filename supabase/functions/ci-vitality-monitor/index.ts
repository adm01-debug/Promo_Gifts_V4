/**
 * ci-vitality-monitor - monitor de vitalidade da CI rodando FORA do GitHub Actions.
 *
 * Item do catalogo: anexo A linha 476. Em 2026-12-02 a CI morreu por inteiro
 * (padrao de terceiro removido) e nada dentro do Actions podia avisar, porque o
 * Actions era exatamente o que estava fora do ar.
 *
 * Roda por cron (`ci-vitality-monitor`, de hora em hora) com x-cron-secret
 * (Vault: CI_VITALITY_SECRET). Consulta a API publica do GitHub - o repositorio e
 * publico, entao nao precisa de token - grava um snapshot em ci_vitality_snapshots
 * e abre/fecha UMA linha por veredito aberto em ci_vitality_alerts.
 */
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { authorizeCron } from "../_shared/dispatcher-auth.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import {
  computeCiVitality,
  DEFAULT_THRESHOLDS,
  type CiRun,
  type CiVerdict,
} from "../_shared/ci-vitality.ts";

const REPO = Deno.env.get("CI_VITALITY_REPO") ?? "adm01-debug/Promo_Gifts_V4";
const RUNS_POR_PAGINA = 30;
const FETCH_TIMEOUT_MS = 15000;

interface ApiPage {
  workflow_runs?: CiRun[];
}

async function buscarRuns(url: string): Promise<CiRun[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "promo-gifts-ci-vitality",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`GitHub API ${resp.status} em ${url}`);
    }
    const page = (await resp.json()) as ApiPage;
    return Array.isArray(page.workflow_runs) ? page.workflow_runs : [];
  } finally {
    clearTimeout(timer);
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  requestId: string,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "x-request-id": requestId,
    },
  });
}

Deno.serve(async (req: Request) => {
  const requestId = getOrCreateRequestId(req);
  const corsHeaders = getCorsHeaders(req);
  const logger = createStructuredLogger({ fn: "ci-vitality-monitor", requestId, req });

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...corsHeaders, "x-request-id": requestId } });
  }

  const auth = await authorizeCron(req, {
    corsHeaders,
    secretEnvName: "CI_VITALITY_SECRET",
    headerName: "x-cron-secret",
  });
  if (!auth.ok) return auth.response;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const agora = new Date();
  let runs: CiRun[] = [];
  let successRuns: CiRun[] = [];
  let apiIndisponivel: string | null = null;

  try {
    runs = await buscarRuns(
      `https://api.github.com/repos/${REPO}/actions/runs?per_page=${RUNS_POR_PAGINA}&page=1`,
    );
    successRuns = await buscarRuns(
      `https://api.github.com/repos/${REPO}/actions/runs?status=success&per_page=${RUNS_POR_PAGINA}&page=1`,
    );
  } catch (err) {
    apiIndisponivel = err instanceof Error ? err.message : String(err);
    logger.warn("github_api_falhou", { erro: apiIndisponivel });
  }

  const resultado = apiIndisponivel
    ? {
        verdict: "api_indisponivel" as CiVerdict,
        reason: `nao foi possivel ler a API do GitHub: ${apiIndisponivel}`,
        runs_total: 0,
        runs_em_fila: 0,
        runs_fila_antiga: 0,
        runs_startup_failure: 0,
        horas_sem_sucesso: null,
        workflows_sem_sucesso: [] as { workflow: string; horas_sem_sucesso: number | null }[],
        detalhe: { erro: apiIndisponivel } as Record<string, unknown>,
      }
    : computeCiVitality({ runs, successRuns, now: agora }, DEFAULT_THRESHOLDS);

  const { data: snapshot, error: snapErr } = await supabase
    .from("ci_vitality_snapshots")
    .insert({
      repo: REPO,
      checked_at: agora.toISOString(),
      verdict: resultado.verdict,
      reason: resultado.reason,
      runs_total: resultado.runs_total,
      runs_em_fila: resultado.runs_em_fila,
      runs_fila_antiga: resultado.runs_fila_antiga,
      runs_startup_failure: resultado.runs_startup_failure,
      horas_sem_sucesso: resultado.horas_sem_sucesso,
      workflows_sem_sucesso: resultado.workflows_sem_sucesso,
      detalhe: resultado.detalhe,
    })
    .select("id")
    .single();

  if (snapErr) {
    logger.error("snapshot_insert_falhou", { erro: snapErr.message });
    return jsonResponse({ ok: false, error: "snapshot_insert_falhou" }, 500, corsHeaders, requestId);
  }

  const snapshotId = (snapshot as { id: string } | null)?.id ?? null;
  let alertaAcao: "aberto" | "mantido" | "fechado" | null = null;

  if (resultado.verdict === "ok") {
    const { error: closeErr } = await supabase
      .from("ci_vitality_alerts")
      .update({ resolvido_em: agora.toISOString() })
      .eq("repo", REPO)
      .is("resolvido_em", null);
    if (closeErr) logger.error("alerta_fechar_falhou", { erro: closeErr.message });
    else alertaAcao = "fechado";
  } else {
    const { data: aberto, error: selErr } = await supabase
      .from("ci_vitality_alerts")
      .select("id")
      .eq("repo", REPO)
      .eq("verdict", resultado.verdict)
      .is("resolvido_em", null)
      .maybeSingle();

    if (selErr) {
      logger.error("alerta_leitura_falhou", { erro: selErr.message });
    } else if (aberto) {
      const { error: updErr } = await supabase
        .from("ci_vitality_alerts")
        .update({
          reason: resultado.reason,
          snapshot_id: snapshotId,
          detalhe: resultado.detalhe,
        })
        .eq("id", (aberto as { id: string }).id);
      if (updErr) logger.error("alerta_atualizar_falhou", { erro: updErr.message });
      else alertaAcao = "mantido";
    } else {
      const { error: insErr } = await supabase.from("ci_vitality_alerts").insert({
        repo: REPO,
        verdict: resultado.verdict,
        reason: resultado.reason,
        aberto_em: agora.toISOString(),
        snapshot_id: snapshotId,
        detalhe: resultado.detalhe,
      });
      if (insErr) logger.error("alerta_abrir_falhou", { erro: insErr.message });
      else alertaAcao = "aberto";
    }
  }

  logger.info("verificacao_concluida", {
    verdict: resultado.verdict,
    runs_total: resultado.runs_total,
    runs_em_fila: resultado.runs_em_fila,
    alerta: alertaAcao,
  });

  return jsonResponse(
    {
      ok: true,
      verdict: resultado.verdict,
      reason: resultado.reason,
      alerta: alertaAcao,
      snapshot_id: snapshotId,
    },
    200,
    corsHeaders,
    requestId,
  );
});
