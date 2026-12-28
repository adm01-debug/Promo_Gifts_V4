/** Liga o item fora do catálogo ao construtor: botão, quadro e troca de valor nas linhas. */
import { useState } from 'react';
import { PackagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  useSourcedContext,
  useSourcedItemAvailability,
  useSourcedItemSync,
} from '@/hooks/quotes/useSourcedItem';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { SourcedItemDialog } from './SourcedItemDialog';

interface Builder {
  items: QuoteItem[];
  setItems: (update: (prev: QuoteItem[]) => QuoteItem[]) => void;
  productSearch: string;
  setProductSearch: (value: string) => void;
  setProductSearchOpen: (open: boolean) => void;
}

export function useSourcedItemBuilder({
  items,
  setItems,
  productSearch,
  setProductSearch,
  setProductSearchOpen,
}: Builder) {
  const { organizationId, userId } = useSourcedContext();
  const { available, canInformCost } = useSourcedItemAvailability();
  const apply = useSourcedItemSync(items, setItems);
  const [initialName, setInitialName] = useState<string | null>(null);

  const button = available ? (
    <Button
      type="button"
      variant="outline"
      className="w-full gap-2"
      data-testid="sourced-item-open"
      onClick={() => {
        setInitialName(productSearch.trim());
        setProductSearchOpen(false);
      }}
    >
      <PackagePlus className="h-4 w-4" />
      Item fora do catálogo
    </Button>
  ) : null;

  const dialog =
    initialName !== null && organizationId && userId ? (
      <SourcedItemDialog
        organizationId={organizationId}
        userId={userId}
        canInformCost={canInformCost}
        initialName={initialName}
        onClose={() => setInitialName(null)}
        onAdd={(item) => {
          setItems((prev) => [...prev, item]);
          setInitialName(null);
          setProductSearch('');
          toast.success(
            item.price_status === 'a_confirmar'
              ? 'Item adicionado como valor em confirmação. Salve o orçamento para Compras cotar.'
              : 'Item adicionado ao orçamento.',
          );
        }}
        onPickCatalog={(name) => {
          setProductSearch(name);
          setProductSearchOpen(true);
        }}
      />
    ) : null;

  return { apply, button, dialog };
}
