/**
 * O logo de um mockup mora no bucket `mockup-assets`; o kit guarda arte em
 * `personalization-images`. A cópia passa pela mesma validação de qualquer envio.
 */
import { supabase } from '@/integrations/supabase/client';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';

export async function copyMockupLogoToArtwork(path: string): Promise<string> {
  const { data: file, error } = await supabase.storage.from('mockup-assets').download(path);
  if (error || !file) throw new Error('Não foi possível abrir o logo do mockup.');

  const body = new FormData();
  const name = path.split('/').pop() || 'logo.png';
  body.append('file', new File([file], name, { type: file.type }));
  body.append('folder', 'kit-maker/artwork');
  const upload = await invokeEdge<{ url: string }>('secure-upload', { body, timeoutMs: 30_000 });
  if (upload.error || !upload.data?.url)
    throw new Error('Não foi possível reaproveitar este logo.');
  return upload.data.url;
}
