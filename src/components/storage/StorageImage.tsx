import { useStorageImageUrl } from '@/lib/storage/signed-url';

type StorageImageProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string | null | undefined;
};

/**
 * `<img>` para arquivos do Supabase Storage.
 *
 * Buckets privados respondem 400 em `/object/public/...`, entao a URL e assinada
 * por `useStorageImageUrl` antes de ir para o atributo `src`. URLs externas
 * (fornecedor, YouTube, data:) passam intactas.
 */
export function StorageImage({ src, alt, ...props }: StorageImageProps) {
  const resolved = useStorageImageUrl(src);
  if (!resolved) return null;
  return <img src={resolved} alt={alt} {...props} />;
}
