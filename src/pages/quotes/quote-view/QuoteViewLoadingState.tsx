import { Skeleton } from '@/components/ui/skeleton';

/** Skeleton da página de visualização do orçamento enquanto o registro carrega. */
export function QuoteViewLoadingState() {
  return (
    <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-[600px] w-full" />
    </div>
  );
}
