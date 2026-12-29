import { useSignedPersonalizationImageUrl } from '@/hooks/storage/useSignedPersonalizationImageUrl';
import { cn } from '@/lib/utils';

/** Componente próprio porque o hook de assinatura roda por item do .map() do carrossel. */
export function SavedArtworkThumbnail({
  url,
  selected,
  onClick,
  label = 'Reutilizar arte salva',
}: {
  url: string;
  selected: boolean;
  onClick: () => void;
  label?: string;
}) {
  const { signedUrl } = useSignedPersonalizationImageUrl(url);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'h-12 w-12 shrink-0 overflow-hidden rounded border bg-background p-1',
        selected && 'border-primary ring-2 ring-primary/30',
      )}
      aria-label={label}
      aria-pressed={selected}
    >
      {signedUrl && (
        <img src={signedUrl} alt="Arte salva" className="h-full w-full object-contain" />
      )}
    </button>
  );
}
