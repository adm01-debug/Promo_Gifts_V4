import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AreaCard } from '../AreaCard';
import { MockupAnnotations } from '../MockupAnnotations';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const area = {
  id: 'a1',
  name: 'Frente',
  positionX: 50,
  positionY: 50,
  logoWidth: 5,
  logoHeight: 3,
  logoPreview: 'data:image/png;base64,AAAA',
};

describe('assistente de mockup pelo teclado', () => {
  it('a área é escolhida com Enter, e Enter em "Remover logo" remove o logo', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onLogoRemove = vi.fn();
    render(
      <AreaCard
        area={area}
        index={0}
        isActive={false}
        isReadOnly
        canRemove={false}
        onSelect={onSelect}
        onNameChange={vi.fn()}
        onLogoUpload={vi.fn()}
        onLogoRemove={onLogoRemove}
        onRemove={vi.fn()}
      />,
    );
    screen.getByTestId('mockup-area-card-a1').focus();
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);

    screen.getByRole('button', { name: 'Remover logo de Frente' }).focus();
    await user.keyboard('{Enter}');
    expect(onLogoRemove).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('não repete a imagem do resultado enquanto não se anota', async () => {
    const user = userEvent.setup();
    render(
      <MockupAnnotations
        imageUrl="x.png"
        annotations={[{ id: 'n1', x: 50, y: 50, text: 'subir 1 cm' }]}
        onAnnotationsChange={vi.fn()}
      />,
    );
    expect(screen.queryByRole('img', { name: 'Mockup com anotações' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ver marcações' }));
    expect(screen.getByRole('img', { name: 'Mockup com anotações' })).toBeInTheDocument();
  });

  it('dá para marcar uma anotação sem mouse e reabrir o marcador', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <MockupAnnotations imageUrl="x.png" annotations={[]} onAnnotationsChange={onChange} />,
    );
    await user.click(screen.getByRole('button', { name: 'Anotar' }));
    await user.click(screen.getByRole('button', { name: 'Marcar no centro' }));
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ x: 50, y: 50 })]);

    rerender(
      <MockupAnnotations
        imageUrl="x.png"
        annotations={[{ id: 'n1', x: 50, y: 50, text: 'subir 1 cm' }]}
        onAnnotationsChange={onChange}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Editar anotação 1: subir 1 cm' }),
    ).toBeInTheDocument();
  });
});
