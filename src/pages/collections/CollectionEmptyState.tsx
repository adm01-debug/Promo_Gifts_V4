import { Package } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Estado vazio da coleção do catálogo (sem produtos vinculados). */
export function CollectionEmptyState({ onBack }: { onBack: () => void }) {
  return (
    <div className="rounded-xl border-[1.5px] border-dashed border-primary/10 bg-muted/20 py-16 text-center">
      <Package className="mx-auto mb-4 h-16 w-16 text-muted-foreground" />
      <h3 className="mb-2 font-display text-lg font-semibold text-foreground">
        Nenhum produto nesta coleção
      </h3>
      <p className="mx-auto mb-6 max-w-md text-muted-foreground">
        Esta coleção do catálogo ainda não possui produtos vinculados.
      </p>
      <Button onClick={onBack}>Voltar para coleções</Button>
    </div>
  );
}
