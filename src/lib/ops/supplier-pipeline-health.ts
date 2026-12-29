/**
 * Saúde da raspagem por fornecedor para /system/status.
 *
 * Fonte: RPC dev-gated `fn_dev_supplier_pipeline_health()`
 * (supabase/migrations/20261209050002_fn_dev_supplier_pipeline_health.sql), que embrulha
 * fn_site_pipeline_health (XBZ) e fn_sm_pipeline_health (Só Marcas). Módulo puro, testável direto.
 * Nunca carrega valor de segredo: o Vault só informa presença ('ok' ou outro texto = ausente).
 */

export interface PipelineCron {
  active: boolean | null;
  schedule: string | null;
}

export interface XbzPipelineHealth {
  ts: string | null;
  cron: PipelineCron | null;
  bronze: { total: number; failed: number; processed: number; pctDone: number | null };
  silverApi: { total: number; promoted: number; ncmPct: number | null };
  silverSite: { total: number; promoted: number; rejected: number; pctPromoted: number | null };
  stagingImages: { total: number; uploaded: number; pending: number; error: number };
}

export interface SmCronJob {
  name: string;
  active: boolean;
  lastRun: string | null;
  lastStatus: string | null;
}

export interface SomarcasPipelineHealth {
  ts: string | null;
  vault: { jinaApiKey: boolean; smSessionCookie: boolean };
  bronze: { total: number; siteFailed: number; sitePending: number; lastScrapedAt: string | null };
  urlMap: { total: number; withUrl: number; coveragePct: number | null };
  gold: { totalProducts: number; withSiteUrl: number };
  cronJobs: SmCronJob[];
}

/** Cada fornecedor traz o dado ou o erro que a RPC isolou naquela chave. */
export type SupplierEntry<T> = { data: null; error: string } | { data: T; error: null };

export interface SupplierPipelineHealth {
  xbz: SupplierEntry<XbzPipelineHealth>;
  somarcas: SupplierEntry<SomarcasPipelineHealth>;
}

/** Processado abaixo disto, ou raspagem sem rodar há mais dias que isto, vira aviso. */
export const LOW_PROCESSED_PCT = 50;
export const STALE_SCRAPE_DAYS = 7;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown): number {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : 0;
}

function numOrNull(value: unknown): number | null {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function rec(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function parseXbz(raw: Record<string, unknown>): XbzPipelineHealth {
  const cron = isRecord(raw.cron) ? raw.cron : null;
  const bronze = rec(raw.bronze);
  const silverApi = rec(raw.silver_api);
  const silverSite = rec(raw.silver_site);
  const staging = rec(raw.staging_imagens);
  return {
    ts: str(raw.ts),
    cron: cron
      ? {
          active: typeof cron.active === 'boolean' ? cron.active : null,
          schedule: str(cron.schedule),
        }
      : null,
    bronze: {
      total: num(bronze.total),
      failed: num(bronze.failed),
      processed: num(bronze.processed),
      pctDone: numOrNull(bronze.pct_done),
    },
    silverApi: {
      total: num(silverApi.total_pais),
      promoted: num(silverApi.promoted),
      ncmPct: numOrNull(silverApi.ncm_pct),
    },
    silverSite: {
      total: num(silverSite.total),
      promoted: num(silverSite.promoted),
      rejected: num(silverSite.rejected),
      pctPromoted: numOrNull(silverSite.pct_promoted),
    },
    stagingImages: {
      total: num(staging.total),
      uploaded: num(staging.uploaded),
      pending: num(staging.pending),
      error: num(staging.error),
    },
  };
}

function parseSomarcas(raw: Record<string, unknown>): SomarcasPipelineHealth {
  const vault = rec(raw.vault);
  const bronze = rec(raw.bronze);
  const urlMap = rec(raw.url_map);
  const gold = rec(raw.gold);
  const jobs = Array.isArray(raw.cron_jobs) ? raw.cron_jobs : [];
  const urlTotal = num(urlMap.total);
  const urlWithUrl = num(urlMap.with_url);
  return {
    ts: str(raw.ts),
    vault: {
      jinaApiKey: vault.jina_api_key === 'ok',
      smSessionCookie: vault.sm_session_cookie === 'ok',
    },
    bronze: {
      total: num(bronze.total),
      siteFailed: num(bronze.site_failed),
      sitePending: num(bronze.site_pending),
      lastScrapedAt: str(bronze.last_scraped_at),
    },
    urlMap: {
      total: urlTotal,
      withUrl: urlWithUrl,
      coveragePct: urlTotal > 0 ? Math.round((urlWithUrl / urlTotal) * 1000) / 10 : null,
    },
    gold: { totalProducts: num(gold.total_products), withSiteUrl: num(gold.with_site_url) },
    cronJobs: jobs.flatMap((job) =>
      isRecord(job) && typeof job.name === 'string'
        ? [
            {
              name: job.name,
              active: job.active === true,
              lastRun: str(job.last_run),
              lastStatus: str(job.last_status),
            },
          ]
        : [],
    ),
  };
}

function entry<T>(raw: unknown, parse: (value: Record<string, unknown>) => T): SupplierEntry<T> {
  if (!isRecord(raw)) return { data: null, error: 'sem retorno da função' };
  if (typeof raw.error === 'string') return { data: null, error: raw.error };
  return { data: parse(raw), error: null };
}

export function parseSupplierPipelineHealth(raw: unknown): SupplierPipelineHealth {
  const payload = rec(raw);
  return {
    xbz: entry(payload.xbz, parseXbz),
    somarcas: entry(payload.somarcas, parseSomarcas),
  };
}

/** Avisos legíveis da XBZ: cron inativo e pouca raspagem do site processada. */
export function xbzAlerts(health: XbzPipelineHealth): string[] {
  const alerts: string[] = [];
  if (health.cron?.active === false) alerts.push('O cron fn_xbz_site_tick está inativo.');
  if (health.cron === null) alerts.push('O cron fn_xbz_site_tick não foi encontrado.');
  if (health.bronze.total > 0 && (health.bronze.pctDone ?? 0) < LOW_PROCESSED_PCT) {
    alerts.push(
      `Só ${health.bronze.pctDone ?? 0}% da raspagem do site foi processada (${health.bronze.failed} com falha de ${health.bronze.total}).`,
    );
  }
  return alerts;
}

/** Avisos legíveis da Só Marcas: segredo ausente, cron inativo e raspagem parada. */
export function somarcasAlerts(health: SomarcasPipelineHealth, now: number = Date.now()): string[] {
  const alerts: string[] = [];
  if (!health.vault.jinaApiKey) alerts.push('Segredo jina_api_key ausente no Vault.');
  if (!health.vault.smSessionCookie) alerts.push('Segredo sm_session_cookie ausente no Vault.');
  const inactive = health.cronJobs.filter((job) => !job.active).map((job) => job.name);
  if (inactive.length > 0) alerts.push(`Cron inativo: ${inactive.join(', ')}.`);
  if (health.bronze.lastScrapedAt) {
    const parsed = new Date(health.bronze.lastScrapedAt).getTime();
    if (!Number.isNaN(parsed)) {
      const days = Math.floor((now - parsed) / 86_400_000);
      if (days >= STALE_SCRAPE_DAYS) alerts.push(`Raspagem sem rodar há ${days} dias.`);
    }
  } else if (health.bronze.total > 0) {
    alerts.push('Nenhuma raspagem registrada.');
  }
  return alerts;
}
