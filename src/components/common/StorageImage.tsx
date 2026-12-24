import type { ImgHTMLAttributes } from 'react';
import { useStorageImageUrl } from '@/lib/storage/signed-url';
import { cn } from '@/lib/utils';

type StorageImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string | null | undefined;
};

/**
 * `<img>` para arquivos em bucket privado do Storage.
 *
 * O upload devolve uma URL pública que responde 400 em bucket privado, então a
 * imagem aparecia quebrada. Aqui a URL é assinada no render; se não for do
 * Storage ou se a assinatura falhar, usa a URL original.
 */
export function StorageImage({ src, alt, className, ...rest }: StorageImageProps) {
  const resolved = useStorageImageUrl(src);
  if (!resolved) return null;
  return <img src={resolved} alt={alt} className={cn(className)} {...rest} />;
}
