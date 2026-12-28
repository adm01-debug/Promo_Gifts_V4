/** Reaproveitar artes: as deste kit, as já enviadas antes e aplicar em outros itens. */
import { useState, type ReactNode } from 'react';
import { Copy, History, Images } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KitArtworkHistory } from '@/components/kit-builder/KitArtworkHistory';

interface KitArtworkLibraryProps {
  currentArtworkUrl?: string;
  savedArtworkUrls: string[];
  /** Miniaturas das artes já usadas neste kit, uma por caminho salvo. */
  children: ReactNode;
  onPick: (artworkUrl: string) => void;
  /** Quantos outros itens personalizados receberiam a arte atual. */
  otherTargetsCount?: number;
  onApplyToOthers?: () => void;
}

export function KitArtworkLibrary({
  currentArtworkUrl,
  savedArtworkUrls,
  children,
  onPick,
  otherTargetsCount = 0,
  onApplyToOthers,
}: KitArtworkLibraryProps) {
  const [showHistory, setShowHistory] = useState(false);

  return (
    <div className="space-y-2">
      {savedArtworkUrls.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1 text-xs font-medium">
            <Images className="h-3.5 w-3.5" /> Artes usadas neste kit
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">{children}</div>
        </div>
      )}
      {currentArtworkUrl && onApplyToOthers && otherTargetsCount > 0 && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-auto w-full gap-1.5 whitespace-normal py-1.5 text-xs"
          onClick={onApplyToOthers}
        >
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {otherTargetsCount === 1
            ? 'Usar esta arte no outro item personalizado'
            : `Usar esta arte nos outros ${otherTargetsCount} itens personalizados`}
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-8 gap-1.5 px-2 text-xs"
        aria-expanded={showHistory}
        onClick={() => setShowHistory((current) => !current)}
      >
        <History className="h-3.5 w-3.5" aria-hidden="true" /> Artes já enviadas
      </Button>
      {showHistory && (
        <KitArtworkHistory
          currentArtworkUrl={currentArtworkUrl}
          hiddenPaths={savedArtworkUrls}
          onPick={onPick}
        />
      )}
    </div>
  );
}
