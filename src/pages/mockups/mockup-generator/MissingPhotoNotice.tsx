import { ImageOff } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { NO_REAL_PHOTO_MESSAGE } from '@/components/mockup/mockupVariantPhotos';

/** Diz por que o botão de gerar está bloqueado e o que o vendedor faz a respeito. */
export function MissingPhotoNotice() {
  return (
    <Alert className="border-warning/50 bg-warning/10">
      <ImageOff className="h-4 w-4 text-warning" aria-hidden="true" />
      <AlertTitle>Produto sem foto</AlertTitle>
      <AlertDescription>{NO_REAL_PHOTO_MESSAGE}</AlertDescription>
    </Alert>
  );
}
