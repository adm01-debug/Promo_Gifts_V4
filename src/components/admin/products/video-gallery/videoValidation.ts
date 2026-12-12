/**
 * Validação técnica do vídeo (`video_validation_log`, escrita pelo gatilho
 * `trg_validate_video_on_insert/on_update` em `product_videos`): resolução, duração e
 * tamanho contra as regras do fornecedor. Esta camada só lê e mapeia para a galeria.
 */

export interface VideoValidation {
  video_id: string;
  validation_status: string;
  is_valid: boolean;
  issues: string[] | null;
  recommendations: string[] | null;
  width_px: number | null;
  height_px: number | null;
  validated_at: string | null;
}

export type ValidationTone = 'approved' | 'rejected' | 'warning';

export interface ValidationBadgeInfo {
  tone: ValidationTone;
  label: string;
  className: string;
}

/** Status do banco → selo (verde / âmbar / vermelho). Status desconhecido não gera selo. */
export function validationBadgeInfo(status: string | null | undefined): ValidationBadgeInfo | null {
  switch (status) {
    case 'APROVADO':
      return {
        tone: 'approved',
        label: 'Aprovado',
        className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
      };
    case 'APROVADO_COM_RESSALVAS':
      return {
        tone: 'warning',
        label: 'Com ressalvas',
        className: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400',
      };
    case 'REPROVADO':
      return {
        tone: 'rejected',
        label: 'Reprovado',
        className: 'border-destructive/40 bg-destructive/15 text-destructive',
      };
    default:
      return null;
  }
}

/** Mantém só o registro mais recente de cada vídeo (o log guarda o histórico inteiro). */
export function latestValidationByVideo(rows: VideoValidation[]): Map<string, VideoValidation> {
  const map = new Map<string, VideoValidation>();
  for (const row of rows) {
    const current = map.get(row.video_id);
    const rowTime = row.validated_at ? Date.parse(row.validated_at) : 0;
    const currentTime = current?.validated_at ? Date.parse(current.validated_at) : 0;
    if (!current || rowTime > currentTime) map.set(row.video_id, row);
  }
  return map;
}

export function isRejected(validation: VideoValidation | undefined): boolean {
  return validation?.validation_status === 'REPROVADO';
}
