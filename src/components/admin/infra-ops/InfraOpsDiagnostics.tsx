/**
 * Seções de diagnóstico de /admin/infra-ops: "Esteira de ingestão" (fn_ingestion_health) e
 * "Índices sem uso" (fn_index_usage_report). Ambas somente leitura, dev-gated pela RPC.
 */
import { useState, type ReactElement } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useIndexUsageReport } from '@/hooks/admin/useIndexUsageReport';
import { useIngestionHealth } from '@/hooks/admin/useIngestionHealth';
import {
  formatAgeHours,
  indexRecommendationStatus,
  ingestionFeedStatus,
} from '@/lib/ops/infra-diagnostics';
import { formatCapturedAt, formatCount, type InfraStatus } from '@/lib/ops/infra-telemetry';
import { toErrorMessage } from '@/lib/to-error-message';

const PILL_CLASS: Record<InfraStatus, string> = {
  ok: 'bg-emerald-100 text-emerald-800',
  warn: 'bg-amber-100 text-amber-900',
  critical: 'bg-red-100 text-red-800',
  unknown: 'bg-gray-100 text-gray-600',
};

const PILL_LABEL: Record<InfraStatus, string> = {
  ok: 'ok',
  warn: 'atenção',
  critical: 'crítico',
  unknown: 'sem dado',
};

function Pill({ status, label }: { status: InfraStatus; label?: string }): ReactElement {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${PILL_CLASS[status]}`}>
      {label ?? PILL_LABEL[status]}
    </span>
  );
}

function SectionError({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: unknown;
  onRetry: () => void;
}): ReactElement {
  return (
    <div role="alert">
      <p className="text-sm font-medium text-red-700">Não foi possível carregar {title}.</p>
      <p className="mt-1 text-xs text-gray-500">{toErrorMessage(error)}</p>
      <button
        type="button"
        className="mt-2 rounded border px-3 py-1 text-sm hover:bg-gray-50"
        onClick={onRetry}
      >
        Tentar de novo
      </button>
    </div>
  );
}

export function IndexUsageSection(): ReactElement {
  const [onlyReview, setOnlyReview] = useState(true);
  const { data, isLoading, error, refetch } = useIndexUsageReport(onlyReview);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Índices sem uso</CardTitle>
            <p className="text-xs text-gray-500">
              Somente leitura: nada é apagado automaticamente. Maiores índices do schema public,
              ordenados por tamanho. &quot;AVALIAR&quot; pede análise humana (pode ser índice de
              chave estrangeira).
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={onlyReview}
              onChange={(event) => setOnlyReview(event.target.checked)}
            />
            Só os marcados AVALIAR
          </label>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-gray-500">Carregando uso de índices…</p>
        ) : error ? (
          <SectionError
            title="o uso de índices"
            error={error}
            onRetry={() => {
              refetch().catch(() => undefined);
            }}
          />
        ) : !data || data.length === 0 ? (
          <p className="text-sm text-gray-500">
            {onlyReview
              ? 'Nenhum índice marcado para avaliação.'
              : 'Nenhum índice encontrado no schema public.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-xs text-gray-500">
                <tr>
                  <th className="py-2">Tabela</th>
                  <th className="py-2">Índice</th>
                  <th className="py-2">Tipo</th>
                  <th className="py-2 text-right">Tamanho</th>
                  <th className="py-2 text-right">Consultas</th>
                  <th className="py-2 text-right">Recomendação</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={`${row.tabela}.${row.indice}`} className="border-b last:border-0">
                    <td className="py-1.5 font-mono text-xs">{row.tabela}</td>
                    <td className="py-1.5 font-mono text-xs">{row.indice}</td>
                    <td className="py-1.5 text-xs">{row.tipo}</td>
                    <td className="py-1.5 text-right">{row.tamanho}</td>
                    <td className="py-1.5 text-right">{formatCount(row.scans)}</td>
                    <td className="py-1.5 text-right">
                      <Pill
                        status={indexRecommendationStatus(row.recomendacao)}
                        label={row.recomendacao}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function IngestionHealthSection(): ReactElement {
  const { data, isLoading, error, refetch } = useIngestionHealth();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Esteira de ingestão</CardTitle>
        <p className="text-xs text-gray-500">
          Último run de ingestão por fornecedor e feed (verde abaixo de 24 h, amarelo abaixo de 72
          h, vermelho acima ou com falha). Mede a corrida da rotina, não o frescor do dado.
        </p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-gray-500">Carregando esteira de ingestão…</p>
        ) : error ? (
          <SectionError
            title="a esteira de ingestão"
            error={error}
            onRetry={() => {
              refetch().catch(() => undefined);
            }}
          />
        ) : !data || data.por_fornecedor_feed.length === 0 ? (
          <p className="text-sm text-gray-500">Nenhuma corrida registrada.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Últimas 24 h: {formatCount(data.corridas_24h)} corridas,{' '}
              {formatCount(data.falhas_24h)} falhas · conferido em{' '}
              {formatCapturedAt(data.checked_at)}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs text-gray-500">
                  <tr>
                    <th className="py-2">Fornecedor</th>
                    <th className="py-2">Feed</th>
                    <th className="py-2">Último run</th>
                    <th className="py-2 text-right">Idade</th>
                    <th className="py-2 text-right">Lidos</th>
                    <th className="py-2 text-right">Gravados</th>
                    <th className="py-2 text-right">Erros</th>
                    <th className="py-2 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.por_fornecedor_feed.map((row) => (
                    <tr key={`${row.supplier_code}.${row.feed}`} className="border-b last:border-0">
                      <td className="py-1.5 font-mono text-xs">{row.supplier_code}</td>
                      <td className="py-1.5 font-mono text-xs">{row.feed}</td>
                      <td className="py-1.5 text-xs">{formatCapturedAt(row.ultimo_run)}</td>
                      <td className="py-1.5 text-right">{formatAgeHours(row.idade_horas)}</td>
                      <td className="py-1.5 text-right">{formatCount(row.fetched)}</td>
                      <td className="py-1.5 text-right">{formatCount(row.upserted)}</td>
                      <td className="py-1.5 text-right">{formatCount(row.errors)}</td>
                      <td className="py-1.5 text-right">
                        <Pill
                          status={ingestionFeedStatus(row)}
                          label={row.ultimo_status ?? undefined}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function InfraOpsDiagnostics(): ReactElement {
  return (
    <>
      <IngestionHealthSection />
      <IndexUsageSection />
    </>
  );
}
