import { useState } from 'react';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { AlertCircle, Ban, Clock, PackageX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useRequestDeactivation,
  type DiscontinuedProduct,
} from '@/hooks/products/useDiscontinuedProducts';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
}

interface Props {
  items: DiscontinuedProduct[];
  isLoading: boolean;
  isError: boolean;
}

export function DiscontinuedTable({ items, isLoading, isError }: Props) {
  const [target, setTarget] = useState<DiscontinuedProduct | null>(null);
  const [reason, setReason] = useState('');
  const request = useRequestDeactivation();

  const submit = async () => {
    if (!target || reason.trim().length < 5) return;
    try {
      const res = await request.mutateAsync({ productId: target.id, reason: reason.trim() });
      if (res.ok) {
        toast.success('Solicitação de desativação registrada', {
          description: `${target.name} aguarda aprovação de um administrador.`,
        });
        setTarget(null);
        setReason('');
      } else {
        toast.error('Não foi possível solicitar a desativação', {
          description: res.hint ?? res.error ?? 'Tente novamente.',
        });
      }
    } catch (err) {
      toast.error('Erro ao solicitar desativação', {
        description: sanitizeError(err),
      });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-2" data-testid="discontinued-table-loading">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div
        className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        data-testid="discontinued-table-error"
      >
        <AlertCircle className="h-4 w-4" />
        Não foi possível carregar os produtos descontinuados.
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div
        className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground"
        data-testid="discontinued-table-empty"
      >
        <PackageX className="h-8 w-8 opacity-40" />
        Nenhum produto neste filtro.
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-lg border" data-testid="discontinued-table">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead>Fornecedor</TableHead>
              <TableHead className="text-right">Custo</TableHead>
              <TableHead className="text-right">Venda</TableHead>
              <TableHead className="text-center">Variações</TableHead>
              <TableHead>Sem estoque desde</TableHead>
              <TableHead className="text-right">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p) => (
              <TableRow key={p.id} data-testid="discontinued-row">
                <TableCell className="max-w-[320px]">
                  <div className="flex flex-col">
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {p.sku ?? p.supplier_reference ?? '—'}
                      {!p.is_active && (
                        <Badge variant="outline" className="ml-2">
                          inativo
                        </Badge>
                      )}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-sm">{p.supplier_name ?? '—'}</TableCell>
                <TableCell className="text-right text-sm">
                  {p.cost_price === null ? '—' : BRL.format(p.cost_price)}
                </TableCell>
                <TableCell className="text-right text-sm">
                  {p.sale_price === null ? '—' : BRL.format(p.sale_price)}
                </TableCell>
                <TableCell className="text-center text-sm">
                  {p.variants_com_estoque}/{p.variants_ativas}
                </TableCell>
                <TableCell className="text-sm">{formatDate(p.stock_zero_since)}</TableCell>
                <TableCell className="text-right">
                  {p.deactivation_request ? (
                    <Badge variant="secondary" className="gap-1" data-testid="row-has-request">
                      <Clock className="h-3 w-3" />
                      {p.deactivation_request.status === 'pending'
                        ? 'Aguardando aprovação'
                        : p.deactivation_request.status}
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      data-testid="row-request-button"
                      onClick={() => {
                        setTarget(p);
                        setReason('');
                      }}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Solicitar desativação
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={target !== null} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent data-testid="request-dialog">
          <DialogHeader>
            <DialogTitle>Solicitar desativação</DialogTitle>
            <DialogDescription>
              {target?.name} sai do catálogo depois que um administrador aprovar. O histórico de
              orçamentos não é afetado.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motivo (ex.: fornecedor descontinuou a linha)"
            rows={3}
            data-testid="request-reason"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTarget(null)}>
              Cancelar
            </Button>
            <Button
              onClick={submit}
              disabled={reason.trim().length < 5 || request.isPending}
              data-testid="request-submit"
            >
              {request.isPending ? 'Enviando…' : 'Solicitar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
