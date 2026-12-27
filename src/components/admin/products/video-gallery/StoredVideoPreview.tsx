import { Film } from 'lucide-react';
import { parseStorageUrl, useSignedStorageUrl } from '@/lib/storage/signed-url';
import type { ExternalVideo } from './types';

/** Prévia do vídeo enviado para o Storage (bucket privado); os demais mostram o ícone. */
export function StoredVideoPreview({ video }: { video: ExternalVideo }) {
  const original = video.url_original || video.url_stream;
  const stored = parseStorageUrl(original) ? original : null;
  const src = useSignedStorageUrl(stored);

  if (!src) {
    return (
      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
        <Film className="h-8 w-8 opacity-40" />
      </div>
    );
  }

  return (
    <video src={src} controls className="h-full w-full object-contain">
      <track kind="captions" />
    </video>
  );
}
