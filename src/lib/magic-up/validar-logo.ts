/** Logo do Magic Up: o servidor só aceita PNG, JPG e WebP (GIF volta com 415). */
import { LOGO_FORMAT_ERROR, LOGO_FORMATOS, LOGO_MAX_MB } from '@/components/mockup/AreaCard';
import { validarImagem, type ValidationResult } from '@/lib/security/file-validation';

export function validarLogo(file: File): Promise<ValidationResult> {
  if (file.type === 'image/gif') {
    return Promise.resolve({ valid: false, error: LOGO_FORMAT_ERROR });
  }
  return validarImagem(file, LOGO_MAX_MB, LOGO_FORMATOS);
}
