import { getMockupVariantPhotos } from '@/components/mockup/mockupVariantPhotos';
import type { useMockupGenerator } from '@/hooks/mockup';
import { cn } from '@/lib/utils';
import { getCdnUrl } from '@/utils/image-utils';

type Props = {
  mg: Pick<
    ReturnType<typeof useMockupGenerator>,
    | 'areasPhotoBase'
    | 'activeArea'
    | 'getProductImage'
    | 'personalizationAreas'
    | 'productSelection'
    | 'updateActiveArea'
  >;
};

/** Com mais de uma área, cada uma pode usar a sua foto/vista do produto. */
export function AreaPhotoPicker({ mg }: Props) {
  const { activeArea, personalizationAreas, productSelection } = mg;
  const base = mg.getProductImage();
  if (!activeArea || !productSelection || !base || personalizationAreas.length < 2) return null;
  const photos = getMockupVariantPhotos(productSelection.variant, productSelection.product);
  if (photos.length < 2) return null;
  const current = mg.areasPhotoBase()[activeArea.id];

  return (
    <div role="group" aria-label={`Foto da área ${activeArea.name}`} className="space-y-1.5">
      <p className="text-xs text-muted-foreground">Foto usada na área {activeArea.name}</p>
      <div className="flex flex-wrap gap-2">
        {photos.map((photo, index) => (
          <button
            key={photo}
            type="button"
            aria-label={`Usar foto ${index + 1} de ${photos.length}`}
            aria-pressed={photo === current}
            onClick={() =>
              mg.updateActiveArea({ photo: photo === base ? undefined : { url: photo, base } })
            }
            className={cn(
              'h-14 w-14 overflow-hidden rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
              photo === current ? 'border-primary ring-2 ring-primary/40' : 'border-border/40',
            )}
          >
            <img
              src={getCdnUrl(photo, 'thumbnail')}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
