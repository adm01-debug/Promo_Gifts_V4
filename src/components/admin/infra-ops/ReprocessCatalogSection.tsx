/**
 * ReprocessCatalogSection — "Reprocessar catálogo" em /admin/infra-ops.
 *
 * POR QUE EXISTE: as automações do catálogo (tags, propriedades, selo ECO/Feminino, datas, classificação,
 * materiais, preço) só rodam no INSERT do produto. Produtos antigos ou que falharam só eram recuperados
 * por RPC manual (`reprocess_all_automations`, `reprocess_all_products`, `reprocess_product_materials`),
 * sem tela. Aqui a pessoa escolhe a ação, o fornecedor e o lote, e o laço roda lote a lote até acabar.
 * As RPCs exigem admin (42501 para os demais) e limitam o lote a 500.
 */
import { useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  REPROCESS_ACTIONS,
  REPROCESS_DEFAULT_BATCH,
  REPROCESS_MAX_BATCH,
  clampBatchSize,
  useProductsWithoutCategoryCount,
  useReprocessCatalog,
  useReprocessSuppliers,
  type ReprocessAction,
} from '@/hooks/admin/useReprocessCatalog';
import { toErrorMessage } from '@/lib/to-error-message';

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const ACTION_ORDER: ReprocessAction[] = ['automations', 'products', 'materials'];

export function ReprocessCatalogSection(): ReactElement {
  const [action, setAction] = useState<ReprocessAction>('automations');
  const [supplierId, setSupplierId] = useState('');
  const [batchSize, setBatchSize] = useState(REPROCESS_DEFAULT_BATCH);
  const [force, setForce] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const config = REPROCESS_ACTIONS[action];
  const suppliers = useReprocessSuppliers();
  const missingCategory = useProductsWithoutCategoryCount();
  const { run, progress, stop } = useReprocessCatalog();

  const supplierMissing = config.requiresSupplier && !supplierId;
  const needsConfirm = config.supportsForce && force;
  const result = run.data;
  const errorsInRun = progress.totals.errors ?? 0;

  const start = async () => {
    setConfirmOpen(false);
    try {
      const outcome = await run.mutateAsync({
        action,
        supplierId: supplierId || null,
        batchSize: clampBatchSize(batchSize),
        force: config.supportsForce && force,
      });
      const processed = integer.format(outcome.totals.processed ?? 0);
      if (outcome.reason === 'stopped') toast.info(`Parado: ${processed} produtos processados.`);
      else if (outcome.reason === 'max-batches') toast.warning(`Limite de lotes: ${processed} produtos.`);
      else if ((outcome.totals.errors ?? 0) > 0 && (outcome.totals.processed ?? 0) === 0)
        toast.error(`Nenhum produto processado: ${integer.format(outcome.totals.errors ?? 0)} deram erro.`);
      else if ((outcome.totals.processed ?? 0) === 0) toast.info('Nenhum produto pendente.');
      else toast.success(`Concluído: ${processed} produtos processados.`);
    } catch (err) {
      toast.error(`Falha ao reprocessar: ${toErrorMessage(err)}`);
    }
  };

  const onRunClick = () => {
    if (needsConfirm) setConfirmOpen(true);
    else void start();
  };

  return (
    <Card data-testid="reprocess-catalog">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Reprocessar catálogo
        </CardTitle>
        <p className="text-xs text-gray-500">
          Reaplica nos produtos que já existem o que hoje só roda quando o produto é criado. Roda em
          lotes de até {REPROCESS_MAX_BATCH} produtos, sem parar até a fila acabar.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm">
            <span className="text-gray-600">Ação</span>
            <select
              className="w-full rounded border px-2 py-1 text-sm"
              value={action}
              disabled={run.isPending}
              onChange={(e) => {
                const next = ACTION_ORDER.find((a) => a === e.target.value);
                if (next) setAction(next);
              }}
              data-testid="reprocess-action"
            >
              {ACTION_ORDER.map((key) => (
                <option key={key} value={key}>
                  {REPROCESS_ACTIONS[key].label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="text-gray-600">
              Fornecedor{config.requiresSupplier ? ' (obrigatório)' : ' (opcional)'}
            </span>
            <select
              className="w-full rounded border px-2 py-1 text-sm"
              value={supplierId}
              disabled={run.isPending || suppliers.isLoading}
              onChange={(e) => setSupplierId(e.target.value)}
              data-testid="reprocess-supplier"
            >
              <option value="">{config.requiresSupplier ? 'Escolha…' : 'Todos'}</option>
              {(suppliers.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {suppliers.isError && (
              <span className="text-xs text-red-700">Não foi possível carregar fornecedores.</span>
            )}
          </label>

          <label className="space-y-1 text-sm">
            <span className="text-gray-600">Lote (1 a {REPROCESS_MAX_BATCH})</span>
            <input
              type="number"
              min={1}
              max={REPROCESS_MAX_BATCH}
              className="w-full rounded border px-2 py-1 text-sm"
              value={batchSize}
              disabled={run.isPending}
              onChange={(e) => setBatchSize(Number(e.target.value))}
              data-testid="reprocess-batch"
            />
          </label>

          {config.supportsForce && (
            <label className="flex items-end gap-2 pb-1 text-sm">
              <input
                type="checkbox"
                checked={force}
                disabled={run.isPending}
                onChange={(e) => setForce(e.target.checked)}
                data-testid="reprocess-force"
              />
              <span>Forçar reclassificação (inclui produtos que já têm categoria)</span>
            </label>
          )}
        </div>

        {action === 'products' && (
          <p className="text-xs text-gray-600" data-testid="reprocess-missing-category">
            {missingCategory.isLoading
              ? 'Contando produtos sem categoria…'
              : missingCategory.isError
                ? 'Não foi possível contar os produtos sem categoria.'
                : `${integer.format(missingCategory.data ?? 0)} produtos ativos estão sem categoria.`}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={run.isPending || supplierMissing}
            onClick={onRunClick}
            data-testid="reprocess-run"
          >
            {run.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            Rodar
          </Button>
          {run.isPending && (
            <Button size="sm" variant="ghost" onClick={stop} data-testid="reprocess-stop">
              Parar
            </Button>
          )}
          {supplierMissing && (
            <span className="text-xs text-gray-500">Escolha o fornecedor para rodar.</span>
          )}
        </div>

        {run.isError && (
          <p className="text-sm text-red-700" data-testid="reprocess-error">
            Falha no meio da execução: {toErrorMessage(run.error)}. Os lotes anteriores já foram
            gravados.
          </p>
        )}

        {(run.isPending || result) && (
          <div data-testid="reprocess-result" className="space-y-2">
            {result && (result.totals.processed ?? 0) === 0 && (result.totals.errors ?? 0) === 0 && (
              <p className="text-sm text-gray-600" data-testid="reprocess-empty">
                Nenhum produto pendente.
              </p>
            )}
            <table className="w-full text-left text-sm">
              <tbody>
                {config.counters.map(({ key, label }) => (
                  <tr key={key} className="border-b last:border-0">
                    <td className="py-1">{label}</td>
                    <td className="py-1 text-right font-medium">
                      {integer.format(progress.totals[key] ?? 0)}
                    </td>
                  </tr>
                ))}
                {progress.productsWithMaterials !== null && (
                  <tr className="border-b last:border-0">
                    <td className="py-1">Produtos com material (total no catálogo)</td>
                    <td className="py-1 text-right font-medium">
                      {integer.format(progress.productsWithMaterials)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="text-xs text-gray-500">{integer.format(progress.batches)} lotes rodados.</p>
            {errorsInRun > 0 && (
              <p
                className="rounded bg-red-50 px-2 py-1 text-sm font-medium text-red-800"
                data-testid="reprocess-errors-alert"
              >
                {integer.format(errorsInRun)} produtos deram erro. Os detalhes saem como aviso
                (RAISE NOTICE) nos logs do Postgres do Supabase; confira lá antes de rodar de novo.
              </p>
            )}
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Forçar reclassificação?"
        description="Vai reclassificar também os produtos que já têm categoria, trocando a categoria pela que a classificação automática indicar. Não há como desfazer em bloco."
        confirmLabel="Forçar e rodar"
        variant="warning"
        onConfirm={start}
      />
    </Card>
  );
}
