import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useBestPackagingPrice } from '@/hooks/products/usePackagingAdminTools';

interface Props {
  packaging: { id: string; name: string | null; sku: string | null } | null;
  onClose: () => void;
}

const BRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Até 5 fornecedores que atendem a quantidade, do menor preço unitário (fn_best_packaging_price). */
export function SupplierPricesDialog({ packaging, onClose }: Props) {
  const [raw, setRaw] = useState('100');
  const quantity = Number.parseInt(raw, 10);
  const valid = Number.isInteger(quantity) && quantity > 0;
  const query = useBestPackagingPrice(packaging?.id ?? null, valid ? quantity : 0, !!packaging);

  return (
    <Dialog open={!!packaging} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Preços por fornecedor</DialogTitle>
          <DialogDescription>
            {packaging?.name ?? 'Embalagem'}
            {packaging?.sku ? ` (${packaging.sku})` : ''} — custo de compra, visível só para
            administradores.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-end gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="preco-qtd">Quantidade</Label>
            <Input
              id="preco-qtd"
              type="number"
              min={1}
              inputMode="numeric"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              className="w-32"
            />
          </div>
          {!valid && (
            <p className="pb-2 text-xs text-destructive">Informe uma quantidade maior que zero.</p>
          )}
        </div>

        {valid && query.isLoading && (
          <div className="space-y-2" data-testid="precos-loading">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        )}

        {valid && query.isError && (
          <div
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
            <div className="space-y-2">
              <p className="text-sm">Não foi possível buscar os preços.</p>
              <Button size="sm" variant="outline" onClick={() => query.refetch()}>
                Tentar de novo
              </Button>
            </div>
          </div>
        )}

        {valid && query.data?.length === 0 && (
          <p className="text-sm text-muted-foreground" data-testid="precos-vazio">
            Nenhum fornecedor cadastrado para esta embalagem/quantidade. O cadastro de preços de
            fornecedor de embalagem ainda não tem tela.
          </p>
        )}

        {valid && !!query.data?.length && (
          <Table data-testid="tabela-precos-fornecedor">
            <TableHeader>
              <TableRow>
                <TableHead>Fornecedor</TableHead>
                <TableHead className="text-right">Unitário</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Prazo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.map((row) => (
                <TableRow key={row.supplier_id}>
                  <TableCell>{row.supplier_name}</TableCell>
                  <TableCell className="text-right">{BRL(row.unit_price)}</TableCell>
                  <TableCell className="text-right">{BRL(row.total_price)}</TableCell>
                  <TableCell className="text-right">
                    {typeof row.lead_time_days === 'number' ? `${row.lead_time_days} dias` : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}
