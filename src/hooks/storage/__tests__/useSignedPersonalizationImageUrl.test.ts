import { describe, expect, it } from 'vitest';
import { extractPersonalizationImagePath } from '../useSignedPersonalizationImageUrl';

describe('extractPersonalizationImagePath', () => {
  it('extrai o path de uma URL pública legada (formato morto, bucket é privado)', () => {
    const legacy =
      'https://doufsxqlfjyuvxuezpln.supabase.co/storage/v1/object/public/personalization-images/verified/products/abc/123-xyz.png';
    expect(extractPersonalizationImagePath(legacy)).toBe('verified/products/abc/123-xyz.png');
  });

  it('devolve o valor como está quando já é um path puro (uploads pós-fix)', () => {
    expect(extractPersonalizationImagePath('verified/locations/456-abc.png')).toBe(
      'verified/locations/456-abc.png',
    );
  });

  it('não confunde outra URL pública (bucket diferente) com o path desta', () => {
    const other =
      'https://doufsxqlfjyuvxuezpln.supabase.co/storage/v1/object/public/supplier-logos/a.png';
    expect(extractPersonalizationImagePath(other)).toBe(other);
  });
});
