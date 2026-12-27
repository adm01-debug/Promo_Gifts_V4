import { logger } from '@/lib/logger';

/**
 * Utilitário robusto para validação de arquivos no frontend.
 * Previne ataques de extensão mascarada e arquivos corrompidos.
 */

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface ValidationOptions {
  maxSizeMb?: number;
  allowedExtensions?: string[];
  allowedMimeTypes?: string[];
}

/**
 * Magic Numbers dos formatos permitidos para validação binária.
 * (Assinaturas dos primeiros bytes do arquivo)
 */
const MAGIC_NUMBERS: Record<string, string[]> = {
  'image/jpeg': ['ffd8ff'],
  'image/png': ['89504e47'],
  'image/webp': ['52494646'], // RIFF (seguido por WEBP)
  'image/gif': ['47494638'], // GIF8
  'application/pdf': ['25504446'], // %PDF
};

export async function validateFile(
  file: File,
  options: ValidationOptions = {},
): Promise<ValidationResult> {
  const {
    maxSizeMb = 5,
    allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'],
    allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  } = options;

  // 1. Validação de Tamanho
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return { valid: false, error: `Arquivo excede o limite de ${maxSizeMb}MB.` };
  }

  // 2. Validação de Extensão
  const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
  if (!allowedExtensions.includes(extension)) {
    return { valid: false, error: 'Extensão de arquivo não permitida.' };
  }

  // 3. Validação de MIME Type (Browser-reported)
  if (!allowedMimeTypes.includes(file.type)) {
    return { valid: false, error: 'Tipo de arquivo inválido.' };
  }

  // 4. Verificação de Integridade (Magic Numbers)
  // Lê os primeiros 12 bytes do arquivo para confirmar o tipo real
  try {
    const signature = await getFileSignature(file);
    const expectedSignatures = MAGIC_NUMBERS[file.type];

    // WEBP é um contêiner RIFF, como WAV e AVI: o "WEBP" fica nos bytes 8–11.
    const riffSemWebp = file.type === 'image/webp' && signature.slice(16, 24) !== '57454250';

    if (
      expectedSignatures &&
      (riffSemWebp || !expectedSignatures.some((s) => signature.startsWith(s)))
    ) {
      logger.error('File signature mismatch detected', {
        filename: file.name,
        reportedType: file.type,
        signature,
      });
      return {
        valid: false,
        error: 'Conteúdo do arquivo não corresponde à sua extensão (possível arquivo malicioso).',
      };
    }
  } catch (err) {
    logger.warn('Could not verify file signature', err);
    // Em caso de erro na leitura (ex: browser antigo), permitimos passar,
    // confiando no RLS do bucket que também valida MIME types.
  }

  return { valid: true };
}

/**
 * Lê os primeiros bytes de um arquivo e retorna em formato Hex.
 */
async function getFileSignature(file: File): Promise<string> {
  const slice = file.slice(0, 12);
  const buffer = await slice.arrayBuffer();
  const view = new Uint8Array(buffer);
  return Array.from(view)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Allowlist padrão de imagem — a mesma lista que cada ponto de upload repetia.
 */
export const IMAGEM_EXTENSOES_PADRAO = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
export const IMAGEM_MIMES_PADRAO = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export type ImagemOverride = Pick<ValidationOptions, 'allowedExtensions' | 'allowedMimeTypes'>;

/**
 * Atalho para os pontos de upload de imagem: aplica a allowlist padrão e devolve
 * o mesmo `{ valid, error? }` de `validateFile`. Passe `override` quando o ponto
 * aceitar um conjunto diferente (ex.: logo do mockup, que não aceita gif).
 */
export function validarImagem(
  file: File,
  maxSizeMb: number,
  override: ImagemOverride = {},
): Promise<ValidationResult> {
  return validateFile(file, {
    maxSizeMb,
    allowedExtensions: override.allowedExtensions ?? IMAGEM_EXTENSOES_PADRAO,
    allowedMimeTypes: override.allowedMimeTypes ?? IMAGEM_MIMES_PADRAO,
  });
}
