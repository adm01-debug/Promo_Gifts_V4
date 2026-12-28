/** Paginação das listas da biblioteca de kits. */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const KIT_LIBRARY_PAGE_SIZE = 24;

/** Fatia da página pedida; página além do fim cai na última. */
export function paginateKits<T>(items: T[], page: number) {
  const pages = Math.max(1, Math.ceil(items.length / KIT_LIBRARY_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * KIT_LIBRARY_PAGE_SIZE;
  return { items: items.slice(start, start + KIT_LIBRARY_PAGE_SIZE), current, pages };
}

export function KitLibraryPagination({
  current,
  pages,
  onChange,
}: {
  current: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-center gap-3 pt-2" aria-label="Páginas de kits">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={current <= 1}
        onClick={() => onChange(current - 1)}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Anterior
      </Button>
      <span className="text-sm text-muted-foreground" role="status">
        Página {current} de {pages}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={current >= pages}
        onClick={() => onChange(current + 1)}
      >
        Próxima <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}
