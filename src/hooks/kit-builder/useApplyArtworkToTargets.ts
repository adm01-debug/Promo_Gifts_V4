/** Leva a arte de um item para os outros personalizados do kit, com desfazer. */
import { useRef } from 'react';
import { toast } from 'sonner';
import type { KitItemPersonalization } from '@/lib/kit-builder/types';

export interface ArtworkTarget {
  key: string;
  /** Falso quando o cadastro do produto não aceita gravação. */
  allowsArtwork: boolean;
  personalization: KitItemPersonalization;
  onChange: (config: KitItemPersonalization) => void;
}

/** Quem recebe a arte: outro alvo, personalizado, que aceita gravação e ainda não a usa. */
export function artworkRecipients<T extends ArtworkTarget>(targets: T[], sourceKey: string): T[] {
  const artworkUrl = targets.find((target) => target.key === sourceKey)?.personalization.artworkUrl;
  if (!artworkUrl) return [];
  return targets.filter(
    (target) =>
      target.key !== sourceKey &&
      target.allowsArtwork &&
      target.personalization.enabled &&
      target.personalization.artworkUrl !== artworkUrl,
  );
}

export function useApplyArtworkToTargets(targets: ArtworkTarget[]) {
  // O "Desfazer" do aviso roda depois: precisa da configuração de então.
  const latest = useRef(targets);
  latest.current = targets;

  return (sourceKey: string) => {
    const artworkUrl = latest.current.find((target) => target.key === sourceKey)?.personalization
      .artworkUrl;
    const recipients = artworkRecipients(latest.current, sourceKey);
    if (!artworkUrl || recipients.length === 0) return;

    const previous = recipients.map((target) => ({
      key: target.key,
      artworkUrl: target.personalization.artworkUrl,
      generatedMockupUrl: target.personalization.generatedMockupUrl,
    }));
    for (const target of recipients) {
      target.onChange({ ...target.personalization, artworkUrl, generatedMockupUrl: undefined });
    }

    toast.success(
      recipients.length === 1
        ? 'Arte aplicada em mais 1 item'
        : `Arte aplicada em mais ${recipients.length} itens`,
      {
        action: {
          label: 'Desfazer',
          onClick: () => {
            for (const before of previous) {
              const target = latest.current.find((candidate) => candidate.key === before.key);
              // Arte trocada depois da aplicação: o desfazer não passa por cima.
              if (target?.personalization.artworkUrl !== artworkUrl) continue;
              target.onChange({
                ...target.personalization,
                artworkUrl: before.artworkUrl,
                generatedMockupUrl: before.generatedMockupUrl,
              });
            }
          },
        },
      },
    );
  };
}
