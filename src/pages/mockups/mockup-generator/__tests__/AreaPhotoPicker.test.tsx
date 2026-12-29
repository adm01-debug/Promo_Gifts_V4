import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AreaPhotoPicker } from '../AreaPhotoPicker';
import { areaPhoto } from '@/components/mockup/areaPhoto';
import type { PersonalizationArea } from '@/components/mockup/MultiAreaManager';

const front = 'https://cdn.example.com/frente.png';
const back = 'https://cdn.example.com/verso.png';

const area = (id: string, name: string): PersonalizationArea => ({
  id,
  name,
  positionX: 50,
  positionY: 50,
  logoWidth: 5,
  logoHeight: 3,
  logoPreview: null,
});

describe('foto por área do mockup', () => {
  it('escolhe outra vista para a área ativa', async () => {
    const updateActiveArea = vi.fn();
    const areas = [area('a1', 'Frente'), area('a2', 'Verso')];
    render(
      <AreaPhotoPicker
        mg={{
          activeArea: areas[1],
          personalizationAreas: areas,
          productSelection: {
            product: { id: 'p1', images: [front, back] },
            variant: null,
            imageUrl: front,
          } as never,
          getProductImage: () => front,
          areasPhotoBase: () => ({ a1: front, a2: front }),
          updateActiveArea,
        }}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Usar foto 2 de 2' }));
    expect(updateActiveArea).toHaveBeenCalledWith({ photo: { url: back, base: front } });
  });

  it('a foto da área deixa de valer quando a foto-base muda', () => {
    const withPhoto = { ...area('a2', 'Verso'), photo: { url: back, base: front } };
    expect(areaPhoto(withPhoto, front)).toBe(back);
    expect(areaPhoto(withPhoto, 'https://cdn.example.com/outra-cor.png')).toBeUndefined();
  });
});
