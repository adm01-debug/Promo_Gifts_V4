import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MultiAreaManager, type PersonalizationArea } from '../MultiAreaManager';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function area(over: Partial<PersonalizationArea> & { id: string; name: string }) {
  return { positionX: 50, positionY: 50, logoWidth: 5, logoHeight: 3, logoPreview: null, ...over };
}

function Harness({ areas }: { areas: PersonalizationArea[] }) {
  const [state, setState] = useState(areas);
  const [active, setActive] = useState<string | null>('a1');
  return (
    <MultiAreaManager
      areas={state}
      activeAreaId={active}
      onAreasChange={setState}
      onActiveAreaChange={setActive}
      onLogoUpload={vi.fn()}
    />
  );
}

const AREAS = [
  area({ id: 'a1', name: 'Frente', logoPreview: 'logo.png' }),
  area({ id: 'a2', name: 'Costas' }),
];

describe('MultiAreaManager — cópia da logo', () => {
  it('marca só a área que recebeu a cópia e tira o selo ao abri-la', () => {
    render(<Harness areas={AREAS} />);
    expect(screen.queryByText('conferir tamanho')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Aplicar Logo em Todas/ }));
    expect(screen.getAllByText('conferir tamanho')).toHaveLength(1);
    expect(screen.getByTestId('mockup-area-card-a2')).toHaveTextContent('conferir tamanho');

    fireEvent.click(screen.getByTestId('mockup-area-card-a2'));
    expect(screen.queryByText('conferir tamanho')).toBeNull();
  });

  it('área sem limites cadastrados não é chamada de área oficial', () => {
    render(<Harness areas={[area({ id: 'a1', name: 'Frente' })]} />);
    expect(screen.getByText('1 local configurado para este produto')).toBeInTheDocument();
  });
});
