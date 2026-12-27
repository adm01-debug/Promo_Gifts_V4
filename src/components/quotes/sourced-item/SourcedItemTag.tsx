/** Selo da linha no orçamento interno. */
import { Badge } from '@/components/ui/badge';
import { ON_REQUEST_LABEL } from '@/lib/sourced-item/item';

export function SourcedItemTag({ onRequest = false }: { onRequest?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant="outline" className="border-primary/40 text-[10px] text-primary">
        item cotado
      </Badge>
      {onRequest && (
        <Badge variant="outline" className="border-warning/40 text-[10px] text-warning">
          {ON_REQUEST_LABEL}
        </Badge>
      )}
    </span>
  );
}
