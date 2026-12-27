/** Quem mudou a regra e o que mudou. */
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchSupplyRuleHistory, type SupplyRuleChange } from '@/lib/engraving-supply/api';

const FIELD_LABELS = new Map([
  ['included_text', 'o que vem gravado'],
  ['is_active', 'ligada'],
  ['max_colors', 'máximo de cores'],
  ['max_engravings', 'gravações inclusas'],
  ['max_height_cm', 'altura máxima'],
  ['max_width_cm', 'largura máxima'],
  ['min_quantity', 'quantidade mínima'],
  ['mode', 'gravação'],
  ['note', 'observação'],
  ['price_percent', 'percentual'],
  ['price_source', 'origem do preço'],
  ['product_group_id', 'grupo de produtos'],
  ['product_id', 'produto'],
  ['supplier_id', 'fornecedor'],
  ['supplier_lead_days', 'prazo do fornecedor'],
  ['technique_group', 'técnica'],
  ['valid_from', 'começo da validade'],
  ['valid_until', 'fim da validade'],
]);

const show = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return 'vazio';
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  return String(value);
};

function changedFields(change: SupplyRuleChange): string[] {
  const { before, after } = change;
  if (!before) return ['Regra criada'];
  if (!after) return ['Regra alterada'];
  return [...FIELD_LABELS]
    .filter(([key]) => show(before[key]) !== show(after[key]))
    .map(([key, label]) => `${label}: ${show(before[key])} → ${show(after[key])}`);
}

export function SupplierEngravingHistoryDialog({
  ruleId,
  onClose,
}: {
  ruleId: string;
  onClose: () => void;
}) {
  const history = useQuery({
    queryKey: ['supplier-engraving-history', ruleId],
    queryFn: () => fetchSupplyRuleHistory(ruleId),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Histórico da regra</DialogTitle>
          <DialogDescription>Quem mudou, quando e o quê.</DialogDescription>
        </DialogHeader>
        {history.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : history.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              Não foi possível carregar o histórico.
            </p>
            <Button size="sm" variant="outline" onClick={() => history.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : !history.data ? (
          <p className="text-sm text-muted-foreground">Histórico ainda não disponível.</p>
        ) : history.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma mudança registrada.</p>
        ) : (
          <ul className="space-y-3">
            {history.data.map((change) => (
              <li key={change.id} className="rounded-md border p-2 text-sm">
                <p className="font-medium">
                  {change.author ?? 'Autor não identificado'}
                  {change.changedAt &&
                    ` · ${new Date(change.changedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`}
                </p>
                <ul className="mt-1 text-xs text-muted-foreground">
                  {changedFields(change).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
