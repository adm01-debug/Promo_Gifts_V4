/** Miniaturas das artes já enviadas antes; só consulta quando o vendedor abre. */
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { SavedArtworkThumbnail } from '@/components/kit-builder/SavedArtworkThumbnail';
import {
  useKitArtworkHistory,
  type KitArtworkHistoryEntry,
} from '@/hooks/kit-builder/useKitArtworkHistory';
import { useSignedMockupLogo } from '@/hooks/kit-builder/useSignedMockupLogo';
import { copyMockupLogoToArtwork } from '@/lib/kit-builder/copy-mockup-logo';
import { logger } from '@/lib/logger';

interface KitArtworkHistoryProps {
  currentArtworkUrl?: string;
  /** Artes que já aparecem em "usadas neste kit". */
  hiddenPaths: string[];
  onPick: (artworkUrl: string) => void;
}

export function KitArtworkHistory({
  currentArtworkUrl,
  hiddenPaths,
  onPick,
}: KitArtworkHistoryProps) {
  const { data, isLoading, isError, refetch } = useKitArtworkHistory();
  const [copying, setCopying] = useState<string | null>(null);
  const entries = (data ?? []).filter((entry) => !hiddenPaths.includes(entry.path));

  const pickMockupLogo = async (entry: KitArtworkHistoryEntry) => {
    setCopying(entry.path);
    try {
      onPick(await copyMockupLogoToArtwork(entry.path));
    } catch (error) {
      logger.warn('[kit-builder] Could not reuse mockup logo:', error);
      toast.error('Não foi possível reaproveitar este logo. Tente enviar o arquivo.');
    } finally {
      setCopying(null);
    }
  };

  if (isLoading) {
    return (
      <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Buscando artes...
      </p>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="space-y-1 text-xs">
        <p className="text-destructive">Não foi possível buscar as artes anteriores.</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            refetch().catch(() => undefined);
          }}
        >
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (entries.length === 0) {
    return <p className="text-xs text-muted-foreground">Nenhuma arte anterior encontrada.</p>;
  }

  return (
    <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="Artes já enviadas">
      {entries.map((entry) => (
        <li key={`${entry.source}:${entry.path}`} className="w-16 shrink-0 text-center">
          {entry.source === 'kit' ? (
            <SavedArtworkThumbnail
              url={entry.path}
              label={`Usar ${entry.label}`}
              selected={currentArtworkUrl === entry.path}
              onClick={() => onPick(entry.path)}
            />
          ) : (
            <MockupLogoButton
              entry={entry}
              busy={copying === entry.path}
              disabled={copying !== null}
              onClick={() => {
                pickMockupLogo(entry).catch(() => undefined);
              }}
            />
          )}
          <span className="block truncate text-[10px] text-muted-foreground" title={entry.label}>
            {entry.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

function MockupLogoButton({
  entry,
  busy,
  disabled,
  onClick,
}: {
  entry: KitArtworkHistoryEntry;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const signedUrl = useSignedMockupLogo(entry.path);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Usar ${entry.label}`}
      className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded border bg-background p-1"
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        signedUrl && <img src={signedUrl} alt="" className="h-full w-full object-contain" />
      )}
    </button>
  );
}
