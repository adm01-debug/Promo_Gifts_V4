import { describe, expect, it, vi } from 'vitest';
import { blobDaImagem } from '../imagem';

describe('blobDaImagem', () => {
  it('decodifica data: sem usar fetch (a CSP não deixa)', async () => {
    const busca = vi.spyOn(globalThis, 'fetch');
    const blob = await blobDaImagem(`data:image/png;base64,${btoa('abc')}`);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(3);
    expect(busca).not.toHaveBeenCalled();
    busca.mockRestore();
  });

  it('imagem que não responde vira erro, não arquivo vazio', async () => {
    const busca = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('', { status: 404 }));
    await expect(blobDaImagem('https://x.invalid/a.png')).rejects.toThrow('imagem_indisponivel');
    busca.mockRestore();
  });
});
