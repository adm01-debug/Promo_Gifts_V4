import { useSignedPersonalizationImageUrl } from '@/hooks/storage/useSignedPersonalizationImageUrl';
import { cn } from '@/lib/utils';

/** Componente próprio porque o hook de assinatura roda por item do .map() do carrossel. */
export function SavedArtworkThumbnail({
  url,
  selected,
  onClick,
  label,
}: {
  url: string;
  selected: boolean;
  onClick: () => void;
  /** Nome acessivel do botao; sem ele, o texto padrao. */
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
      aria-label={label ?? 'Reutilizar arte salva'}
    >
      {signedUrl && (
        <img src={signedUrl} alt="Arte salva" className="h-full w-full object-contain" />
      )}
    </button>
  );
}
