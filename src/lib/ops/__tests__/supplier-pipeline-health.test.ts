import { describe, expect, it } from 'vitest';
import {
  parseSupplierPipelineHealth,
  somarcasAlerts,
  xbzAlerts,
} from '../supplier-pipeline-health';

const xbzRaw = {
  ts: '2026-12-09T06:16:02Z',
  cron: { jobid: 269, active: true, schedule: '1,31 1-8 * * *' },
  bronze: { total: 14239, failed: 10773, pct_done: 0, processed: 0, sem_scrape: 0 },
  silver_api: { ncm_pct: 98.5, promoted: 4853, total_pais: 4853 },
  silver_site: { total: 2608, promoted: 2552, rejected: 56, pct_promoted: 97.9 },
  staging_imagens: { error: 0, total: 18624, pending: 802, uploaded: 17772 },
};

const smRaw = {
  ts: '2026-12-09T06:16:02Z',
  vault: { jina_api_key: 'ok', sm_session_cookie: 'ok' },
  bronze: {
    total: 1438,
    site_failed: 1292,
    site_pending: 98,
    last_scraped_at: '2026-07-30T09:14:00Z',
  },
  url_map: { total: 1514, with_url: 1402, coverage_pct: 97.5 },
  gold: { total_products: 1438, with_site_url: 1277 },
  cron_jobs: [
    { name: 'sm-site-scrape', active: true, last_run: null, last_status: 'connecting' },
    {
      name: 'sm-session-check',
      active: false,
      last_run: '2026-12-08T08:07:00Z',
      last_status: 'succeeded',
    },
  ],
};

describe('parseSupplierPipelineHealth', () => {
  it('lê XBZ e Só Marcas do payload da RPC', () => {
    const parsed = parseSupplierPipelineHealth({ xbz: xbzRaw, somarcas: smRaw });
    expect(parsed.xbz.error).toBeNull();
    expect(parsed.xbz.data?.bronze).toEqual({
      total: 14239,
      failed: 10773,
      processed: 0,
      pctDone: 0,
    });
    expect(parsed.xbz.data?.stagingImages.uploaded).toBe(17772);
    expect(parsed.somarcas.data?.vault).toEqual({ jinaApiKey: true, smSessionCookie: true });
    expect(parsed.somarcas.data?.cronJobs).toHaveLength(2);
    expect(parsed.somarcas.data?.bronze.lastScrapedAt).toBe('2026-07-30T09:14:00Z');
  });

  it('calcula a cobertura do mapa de URLs sobre o próprio mapa, não a do banco', () => {
    const urlMap = (raw: unknown) =>
      parseSupplierPipelineHealth({ somarcas: { ...smRaw, url_map: raw } }).somarcas.data?.urlMap;

    expect(urlMap({ total: 1517, with_url: 1488, coverage_pct: 103.4 })?.coveragePct).toBe(98.1);
    expect(urlMap({ total: 0, with_url: 0, coverage_pct: 0 })?.coveragePct).toBeNull();
  });

  it('isola o erro de um fornecedor sem derrubar o outro', () => {
    const parsed = parseSupplierPipelineHealth({ xbz: { error: 'boom' }, somarcas: smRaw });
    expect(parsed.xbz).toEqual({ data: null, error: 'boom' });
    expect(parsed.somarcas.data).not.toBeNull();
  });

  it('payload vazio vira erro nos dois', () => {
    const parsed = parseSupplierPipelineHealth(null);
    expect(parsed.xbz.error).toBeTruthy();
    expect(parsed.somarcas.error).toBeTruthy();
  });

  it('segredo que não vem como "ok" conta como ausente e o valor nunca é guardado', () => {
    const parsed = parseSupplierPipelineHealth({
      xbz: xbzRaw,
      somarcas: { ...smRaw, vault: { jina_api_key: 'ausente', sm_session_cookie: 'ok' } },
    });
    expect(parsed.somarcas.data?.vault.jinaApiKey).toBe(false);
    expect(JSON.stringify(parsed)).not.toContain('ausente');
  });
});

describe('xbzAlerts', () => {
  const base = parseSupplierPipelineHealth({ xbz: xbzRaw }).xbz.data!;

  it('avisa raspagem do site com pouco processado', () => {
    expect(xbzAlerts(base).join(' ')).toMatch(/Só 0% da raspagem do site/);
  });

  it('avisa cron inativo e ausente', () => {
    expect(xbzAlerts({ ...base, cron: { active: false, schedule: null } })).toContain(
      'O cron fn_xbz_site_tick está inativo.',
    );
    expect(xbzAlerts({ ...base, cron: null })).toContain(
      'O cron fn_xbz_site_tick não foi encontrado.',
    );
  });

  it('sem aviso quando tudo certo', () => {
    expect(xbzAlerts({ ...base, bronze: { ...base.bronze, pctDone: 90 } })).toEqual([]);
  });
});

describe('somarcasAlerts', () => {
  const base = parseSupplierPipelineHealth({ somarcas: smRaw }).somarcas.data!;
  const now = new Date('2026-12-09T12:00:00Z').getTime();

  it('avisa cron inativo e raspagem parada há mais de 7 dias', () => {
    const alerts = somarcasAlerts(base, now);
    expect(alerts).toContain('Cron inativo: sm-session-check.');
    expect(alerts.some((alert) => alert.includes('sem rodar há 132 dias'))).toBe(true);
  });

  it('avisa segredo ausente do Vault', () => {
    const alerts = somarcasAlerts(
      { ...base, vault: { jinaApiKey: false, smSessionCookie: false } },
      now,
    );
    expect(alerts).toContain('Segredo jina_api_key ausente no Vault.');
    expect(alerts).toContain('Segredo sm_session_cookie ausente no Vault.');
  });
});
