/** Busca de um produto do fornecedor por nome ou SKU. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDebounce } from '@/hooks/common/useDebounce';
import { searchSupplierProducts } from '@/lib/engraving-supply/api';

interface SupplierProductPickerProps {
  id: string;
  supplierId: string;
  selectedName: string;
  onSelect: (product: { id: string; name: string }) => void;
}

export function SupplierProductPicker({
  id,
  supplierId,
  selectedName,
  onSelect,
}: SupplierProductPickerProps) {
  const [term, setTerm] = useState('');
  const search = useDebounce(term.trim(), 300);
  const enabled = !!supplierId && search.length >= 2;
  const products = useQuery({
    queryKey: ['supplier-engraving-product-search', supplierId, search],
    queryFn: () => searchSupplierProducts(supplierId, search),
    enabled,
  });

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>Produto</Label>
      {selectedName && <p className="text-sm font-medium">{selectedName}</p>}
      <Input
        id={id}
        value={term}
        disabled={!supplierId}
        placeholder={supplierId ? 'Nome ou SKU' : 'Escolha o fornecedor primeiro'}
        onChange={(e) => setTerm(e.target.value)}
      />
      {enabled && products.isError && (
        <p role="alert" className="text-xs text-destructive">
          Não foi possível buscar os produtos.
        </p>
      )}
      {enabled && products.data?.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhum produto deste fornecedor.</p>
      )}
      {enabled && !!products.data?.length && (
        <ul className="max-h-40 overflow-y-auto rounded-md border">
          {products.data.map((product) => {
            const name = product.sku ? `${product.name} (${product.sku})` : product.name;
            return (
              <li key={product.id}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-auto w-full justify-start whitespace-normal text-left"
                  onClick={() => {
                    onSelect({ id: product.id, name });
                    setTerm('');
                  }}
                >
                  {name}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
