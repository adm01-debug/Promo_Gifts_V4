import {
  signPersonalizationImageUrl,
  useSignedPersonalizationImageUrl,
} from '@/hooks/storage/useSignedPersonalizationImageUrl';

interface KitArtworkImageProps {
  /** Caminho da arte em `personalization-images`, como o kit guarda. */
  value: string | null | undefined;
  alt: string;
  className?: string;
}

/** Arte do cliente no kit. O bucket é privado: o upload devolve só o caminho, que é assinado aqui. */
export function KitArtworkImage({ value, alt, className }: KitArtworkImageProps) {
  const { signedUrl } = useSignedPersonalizationImageUrl(value);
  if (!signedUrl) return null;
  return <img src={signedUrl} alt={alt} className={className} />;
}

/** A edge de mockup só aceita `logoUrl` http(s): troca o caminho guardado pelo endereço assinado. */
export async function withSignedArtwork<A, R extends { areas: A[] }>(
  request: R,
  artworkUrl: string | null | undefined,
) {
  const logoPreview = await signPersonalizationImageUrl(artworkUrl);
  if (!logoPreview) throw new Error('Não foi possível acessar a arte enviada.');
  return { ...request, areas: request.areas.map((area) => ({ ...area, logoPreview })) };
}
