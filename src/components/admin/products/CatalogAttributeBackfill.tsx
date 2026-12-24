/**
 * CatalogAttributeBackfill — "Completar cor, capacidade e medidas pelo nome".
 *
 * POR QUE EXISTE: `fn_backfill_product_attributes_safe` já estava em produção, sem nenhuma tela. O
 * painel de Qualidade mostra a lacuna de cobertura; aqui a lacuna pode ser fechada: Simular mostra
 * o que seria preenchido (primeiro lote), Aplicar percorre os lotes. Só campo vazio é preenchido.
 * A RPC exige admin (42501 para os demais), e a tela fica na área /admin/cadastros.
 */
import { useState } from 'react';
import { Loader2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Progress } from '@/components/ui/progress';
import { BACKFILL_BATCH_SIZE, useBackfillAttributes } from '@/hooks/products/useBackfillAttributes';
import { toErrorMessage } from '@/lib/to-error-message';

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export function CatalogAttributeBackfill() {
  const { simulate, apply, progress, stop } = useBackfillAttributes();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const preview = simulate.data;
  const busy = simulate.isPending || apply.isPending;
  const canApply = !!preview && preview.updated > 0 && !busy;

  const runApply = async () => {
    setConfirmOpen(false);
    try {
      const result = await apply.mutateAsync();
      const done = `${integer.format(result.updated)} produtos completados em ${integer.format(result.batches)} lotes`;
      if (result.reason === 'stopped') toast.info(`Parado pela pessoa: ${done}.`);
      else if (result.reason === 'max-batches') toast.warning(`Limite de lotes atingido: ${done}.`);
      else toast.success(`Concluído: ${done}.`);
    } catch (err) {
      toast.error(`Falha ao completar pelo nome: ${toErrorMessage(err)}`);
    }
  };

  return (
    <Card data-testid="catalog-attribute-backfill">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <div className="skin-icon flex h-7 w-7 items-center justify-center rounded-lg">
            <Wand2 className="h-3.5 w-3.5" />
          </div>
          Completar cor, capacidade e medidas pelo nome
        </CardTitle>
        <CardDescription>
          Lê o nome do produto (ex.: &quot;Garrafa 500 ml azul&quot;) e preenche só o que está vazio. O
          que já foi cadastrado nunca é sobrescrito.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => simulate.mutate()}
            data-testid="backfill-simulate"
          >
            {simulate.isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            Simular
          </Button>
          <Button
            size="sm"
            disabled={!canApply}
            onClick={() => setConfirmOpen(true)}
            data-testid="backfill-apply"
          >
            Aplicar
          </Button>
          {apply.isPending && (
            <Button variant="ghost" size="sm" onClick={stop} data-testid="backfill-stop">
              Parar
            </Button>
          )}
        </div>

        {simulate.isError && (
          <div className="flex items-center gap-3 text-sm" data-testid="backfill-error">
            <span className="text-destructive">
              Não foi possível simular: {toErrorMessage(simulate.error)}
            </span>
            <Button size="sm" variant="outline" onClick={() => simulate.mutate()}>
              Tentar novamente
            </Button>
          </div>
        )}

        {preview?.updated === 0 && (
          <p className="text-sm text-muted-foreground" data-testid="backfill-empty">
            Nenhum produto com lacuna que o nome consiga preencher neste lote.
          </p>
        )}

        {preview && preview.updated > 0 && (
          <div className="space-y-2" data-testid="backfill-preview">
            <p className="text-sm">
              Simulação do primeiro lote: {integer.format(preview.processed)} produtos analisados,{' '}
              {integer.format(preview.updated)} seriam completados.
            </p>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {preview.sample.map((row, index) => (
                <li key={`${row.name}-${index}`} data-testid="backfill-sample">
                  <span className="font-medium text-foreground">{row.name}</span>
                  {row.colors.length > 0 && ` · cor: ${row.colors.join(', ')}`}
                  {row.capacity_ml !== null && ` · ${integer.format(row.capacity_ml)} ml`}
                  {row.weight_g !== null && ` · ${integer.format(row.weight_g)} g`}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(apply.isPending || apply.isSuccess) && (
          <div className="space-y-1" data-testid="backfill-progress">
            <Progress
              value={apply.isPending ? 50 : 100}
              className={apply.isPending ? 'h-2 animate-pulse' : 'h-2'}
            />
            <p className="text-xs text-muted-foreground">
              {integer.format(progress.batches)} lotes · {integer.format(progress.processed)}{' '}
              produtos analisados · {integer.format(progress.updated)} completados
            </p>
          </div>
        )}

        {apply.isError && (
          <p className="text-sm text-destructive" data-testid="backfill-apply-error">
            Falha no meio da execução: {toErrorMessage(apply.error)}. Os lotes anteriores já foram
            gravados; rode Simular e Aplicar de novo para continuar.
          </p>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Completar produtos pelo nome?"
        description={`Vai preencher campos vazios de até ${BACKFILL_BATCH_SIZE} produtos por lote, em vários lotes. Nada que já esteja cadastrado é sobrescrito.`}
        confirmLabel="Aplicar"
        onConfirm={runApply}
      />
    </Card>
  );
}
