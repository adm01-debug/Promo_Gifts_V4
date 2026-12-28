import { describe, it, expect } from 'vitest';
import { validarLogo } from '@/lib/magic-up/validar-logo';

describe('logo do Magic Up', () => {
  it('recusa GIF na tela com a mesma regra do servidor', async () => {
    const gif = new File(['GIF89a'], 'logo.gif', { type: 'image/gif' });
    await expect(validarLogo(gif)).resolves.toEqual({
      valid: false,
      error: 'Formato não suportado. Use JPG, PNG ou WebP.',
    });
  });
});
