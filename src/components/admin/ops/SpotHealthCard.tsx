/**
 * SpotHealthCard — "Saúde do catálogo Spot" no ObservabilityDashboard: nota diária (badge verde /
 * amarelo / vermelho), observações do último registro e gráfico dos últimos 30 dias (spot_health_log).
 */
import type { ReactElement } from 'react';
import { MiniSparkline } from '@/components/admin/ops/MiniSparkline';
import { useSpotHealthLog } from '@/hooks/admin/useSpotHealthLog';
import { spotHealthLevel, spotScoreSeries, type SpotHealthLevel } from '@/lib/ops/spot-health';
import { toErrorMessage } from '@/lib/to-error-message';

const BADGE_CLASS: Record<SpotHealthLevel, string> = {
  good: 'bg-green-100 text-green-800',
  warn: 'bg-amber-100 text-amber-800',
  bad: 'bg-red-100 text-red-800',
  unknown: 'bg-gray-100 text-gray-600',
};

const BADGE_LABEL: Record<SpotHealthLevel, string> = {
  good: 'saudável',
  warn: 'atenção',
  bad: 'crítico',
  unknown: 'sem nota',
};

function formatCheckAt(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function SpotHealthCard(): ReactElement {
  const { data, isLoading, error, refetch } = useSpotHealthLog();
  const latest = data && data.length > 0 ? data[0] : null;
  const level = spotHealthLevel(latest?.health_score_pct);
  const series = data ? spotScoreSeries(data) : [];

  return (
    <section data-testid="section-spot-health" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">📦 Saúde do catálogo Spot</h2>
        <button
          type="button"
          onClick={() => {
            refetch().catch(() => undefined);
          }}
          className="rounded border px-3 py-1 text-sm hover:bg-muted"
        >
          Atualizar
        </button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : error ? (
        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          Erro ao carregar a saúde do catálogo Spot: {toErrorMessage(error)}
        </div>
      ) : !latest ? (
        <p className="text-sm text-muted-foreground">
          Sem registros. O cron spot-health-check-daily grava uma nota por dia.
        </p>
      ) : (
        <div className="space-y-3 rounded-md border bg-card p-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums">
                {latest.health_score_pct === null ? '—' : `${latest.health_score_pct}%`}
              </span>
              <span
                data-testid="spot-health-badge"
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE_CLASS[level]}`}
              >
                {BADGE_LABEL[level]}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              verificado em {formatCheckAt(latest.check_at)}
            </span>
            <MiniSparkline
              values={series}
              label="Nota de saúde do catálogo Spot nos últimos 30 dias"
              min={0}
              max={100}
            />
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
            <div>
              <dt className="text-muted-foreground">Produtos ativos</dt>
              <dd className="tabular-nums">{latest.active_products ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Com imagem principal</dt>
              <dd className="tabular-nums">{latest.products_with_main ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Imagens sem CF ID</dt>
              <dd className="tabular-nums">{latest.missing_cf_id ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Vídeos com erro / travados</dt>
              <dd className="tabular-nums">
                {latest.error_videos ?? '—'} / {latest.downloading_stuck ?? '—'}
              </dd>
            </div>
          </dl>
          {latest.notes ? <p className="text-sm text-foreground">{latest.notes}</p> : null}
        </div>
      )}
    </section>
  );
}
