/** Efeito das faixas salvas em um kit de exemplo, sem o teto de vendedor. */
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrency } from '@/lib/format';
import {
  applyKitDiscount,
  findKitDiscountTier,
  KIT_QUANTITY_PRESETS,
  KIT_TYPE_OPTIONS,
  type KitDiscountTier,
} from '@/lib/kit-builder/quantity-discount';
import type { KitType } from '@/lib/kit-builder/types';

interface KitDiscountPreviewProps {
  tiers: readonly KitDiscountTier[];
  today: string;
}

export function KitDiscountPreview({ tiers, today }: KitDiscountPreviewProps) {
  const [price, setPrice] = useState('150');
  const [kitType, setKitType] = useState<KitType>('montado');
  const unitPrice = Math.max(0, Number(price.replace(',', '.')) || 0);
  const quantities = [
    ...new Set([...KIT_QUANTITY_PRESETS, ...tiers.map((tier) => tier.min_quantity)]),
  ].sort((a, b) => a - b);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Prévia em um kit de exemplo</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="preview-price">Preço de um kit (R$)</Label>
            <Input
              id="preview-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="preview-type">Tipo do kit</Label>
            <Select
              value={kitType}
              onValueChange={(value) =>
                setKitType(
                  KIT_TYPE_OPTIONS.find((option) => option.value === value)?.value ?? 'montado',
                )
              }
            >
              <SelectTrigger id="preview-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KIT_TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Table aria-label="Prévia do desconto">
          <TableHeader>
            <TableRow>
              <TableHead>Kits</TableHead>
              <TableHead className="text-right">Sem desconto</TableHead>
              <TableHead className="text-right">Desconto</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Por kit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {quantities.map((quantity) => {
              const subtotal = Math.round(unitPrice * quantity * 100) / 100;
              const tier = findKitDiscountTier(tiers, { kitType, kitQuantity: quantity, today });
              const result = applyKitDiscount(subtotal, tier?.percent ?? 0, null);
              return (
                <TableRow key={quantity}>
                  <TableCell>{quantity}</TableCell>
                  <TableCell className="text-right">{formatCurrency(subtotal)}</TableCell>
                  <TableCell className="text-right">
                    {tier ? `${result.percent}% (${formatCurrency(result.amount)})` : 'sem faixa'}
                  </TableCell>
                  <TableCell className="text-right">{formatCurrency(result.total)}</TableCell>
                  <TableCell className="text-right">
                    {formatCurrency(result.total / quantity)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
