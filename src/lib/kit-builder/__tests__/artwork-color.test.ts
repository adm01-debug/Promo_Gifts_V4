import { describe, expect, it } from 'vitest';
import { isHexColor, normalizeArtworkColor } from '@/lib/kit-builder/artwork-color';

describe('cor da arte informada pelo vendedor', () => {
  it('normaliza hexadecimal curto, longo e sem cerquilha', () => {
    expect(normalizeArtworkColor('#ABC')).toBe('#aabbcc');
    expect(normalizeArtworkColor(' 0057b8 ')).toBe('#0057b8');
  });

  it('reconhece Pantone com prefixo ou só o código', () => {
    expect(normalizeArtworkColor('pantone 286 c')).toBe('Pantone 286 C');
    expect(normalizeArtworkColor('PMS 7462u')).toBe('Pantone 7462 U');
    expect(normalizeArtworkColor('286C')).toBe('Pantone 286 C');
    expect(normalizeArtworkColor('Pantone Reflex Blue C')).toBe('Pantone REFLEX BLUE C');
  });

  it('recusa texto que não é cor', () => {
    expect(normalizeArtworkColor('azul do cliente')).toBeNull();
    expect(normalizeArtworkColor('#12')).toBeNull();
    expect(normalizeArtworkColor('')).toBeNull();
  });

  it('só hexadecimal vira amostra', () => {
    expect(isHexColor('#0057b8')).toBe(true);
    expect(isHexColor('Pantone 286 C')).toBe(false);
  });
});
