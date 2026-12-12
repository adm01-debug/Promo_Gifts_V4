import { describe, expect, it } from 'vitest';

import {
  isRejected,
  latestValidationByVideo,
  validationBadgeInfo,
  type VideoValidation,
} from '../videoValidation';

const v = (over: Partial<VideoValidation>): VideoValidation => ({
  video_id: 'v1',
  validation_status: 'APROVADO',
  is_valid: true,
  issues: null,
  recommendations: null,
  width_px: 1920,
  height_px: 1080,
  validated_at: '2026-06-01T10:00:00Z',
  ...over,
});

describe('latestValidationByVideo', () => {
  it('fica com o registro mais recente de cada vídeo, em qualquer ordem de entrada', () => {
    const map = latestValidationByVideo([
      v({ validation_status: 'REPROVADO', validated_at: '2026-06-01T10:00:00Z' }),
      v({ validation_status: 'APROVADO', validated_at: '2026-06-25T10:00:00Z' }),
      v({ validation_status: 'APROVADO_COM_RESSALVAS', validated_at: '2026-06-10T10:00:00Z' }),
      v({ video_id: 'v2', validation_status: 'REPROVADO' }),
    ]);
    expect(map.size).toBe(2);
    expect(map.get('v1')?.validation_status).toBe('APROVADO');
    expect(map.get('v2')?.validation_status).toBe('REPROVADO');
  });

  it('lista vazia gera mapa vazio', () => {
    expect(latestValidationByVideo([]).size).toBe(0);
  });
});

describe('validationBadgeInfo', () => {
  it('mapeia status do banco para tom e rótulo em PT-BR', () => {
    expect(validationBadgeInfo('APROVADO')).toMatchObject({ tone: 'approved', label: 'Aprovado' });
    expect(validationBadgeInfo('APROVADO_COM_RESSALVAS')).toMatchObject({
      tone: 'warning',
      label: 'Com ressalvas',
    });
    expect(validationBadgeInfo('REPROVADO')).toMatchObject({
      tone: 'rejected',
      label: 'Reprovado',
    });
  });

  it('status desconhecido, nulo ou vazio não gera selo', () => {
    expect(validationBadgeInfo('OUTRO')).toBeNull();
    expect(validationBadgeInfo(null)).toBeNull();
    expect(validationBadgeInfo(undefined)).toBeNull();
  });
});

describe('isRejected', () => {
  it('só REPROVADO conta', () => {
    expect(isRejected(v({ validation_status: 'REPROVADO' }))).toBe(true);
    expect(isRejected(v({ validation_status: 'APROVADO_COM_RESSALVAS' }))).toBe(false);
    expect(isRejected(undefined)).toBe(false);
  });
});
