import { AlertTriangle } from 'lucide-react';
import { isBoxOutOfStock } from '@/lib/kit-builder/box-recommendations';
import type { KitBox } from '@/lib/kit-builder/types';

export function BoxStockWarning({ box }: { box: KitBox }) {
  if (!isBoxOutOfStock(box)) return null;
  return (
    <p className="flex items-center gap-1 text-xs text-warning">
      <AlertTriangle className="h-3 w-3 flex-shrink-0" />
      Sem estoque no momento
    </p>
  );
}
