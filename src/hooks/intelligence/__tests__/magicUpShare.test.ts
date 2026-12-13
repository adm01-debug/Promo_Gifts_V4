import { describe, expect, it } from 'vitest';
import {
  MAGIC_UP_SHARE_NO_IMAGE_REASON,
  magicUpShareFileName,
  prepareMagicUpShare,
} from '../magicUpShare';

const deps = {
  selectedProduct: { name: 'Caneca T\u00e9rmica' },
  selectedColor: { name: 'Azul' },
  selectedTechnique: { name: 'Laser' },
  selectedScene: { title: 'Escrit\u00f3rio' },
  selectedClient: { name: 'Ana' },
  copyPack: null,
};

describe('prepareMagicUpShare', () => {
  it('recusa sem imagem gerada', () => {
    expect(prepareMagicUpShare(deps, null)).toEqual({
      ok: false,
      reason: MAGIC_UP_SHARE_NO_IMAGE_REASON,
    });
    expect(prepareMagicUpShare(deps, '   ')).toEqual({
      ok: false,
      reason: MAGIC_UP_SHARE_NO_IMAGE_REASON,
    });
  });

  it('monta wa.me com texto codificado e nome do criativo, sem a imagem na URL', () => {
    const out = prepareMagicUpShare(deps, 'https://cdn/x.png');
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(out.url).not.toContain('https://cdn/x.png');
    expect(out.text).toContain('Ana');
    expect(out.text).toContain('Caneca');
    expect(decodeURIComponent(out.url.replace('https://wa.me/?text=', ''))).toBe(out.text);
  });
});

describe('magicUpShareFileName', () => {
  it('vira nome de arquivo sem acento e sem espaco', () => {
    expect(magicUpShareFileName(deps)).toBe('magic-up-caneca-termica-escritorio.png');
  });

  it('aceita extensao e cai no fallback quando nao ha nome', () => {
    expect(magicUpShareFileName({}, 'jpg')).toBe('magic-up-criativo.jpg');
  });
});
