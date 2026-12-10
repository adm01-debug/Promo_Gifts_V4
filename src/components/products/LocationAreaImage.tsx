import { useSignedPersonalizationImageUrl } from '@/hooks/storage/useSignedPersonalizationImageUrl';

/** Precisa de componente próprio: hook de assinatura roda por item do .map(). */
export function LocationAreaImage({ url, locationName }: { url: string; locationName: string }) {
  const { signedUrl } = useSignedPersonalizationImageUrl(url);
  if (!signedUrl) return null;
  return (
    <div className="relative overflow-hidden rounded-lg border border-border/50 bg-background">
      <img
        src={signedUrl}
        alt={`Área de impressão - ${locationName}`}
        className="max-h-40 w-full object-contain"
        loading="lazy"
      />
      <div className="absolute bottom-2 left-2 rounded bg-background/80 px-2 py-1 text-xs text-muted-foreground backdrop-blur-sm">
        Área de impressão
      </div>
    </div>
  );
}
