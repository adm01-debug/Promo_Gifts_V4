import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KitSaveAnnouncer } from '@/components/kit-builder/KitSaveAnnouncer';

const savedAt = new Date(2026, 11, 27, 14, 5);

describe('anúncio de salvamento para leitor de tela', () => {
  it('anuncia o salvando e depois o salvo na mesma região', () => {
    const { rerender } = render(<KitSaveAnnouncer isSaving lastSavedAt={null} />);
    const region = screen.getByTestId('kit-save-announcer');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('Salvando rascunho');

    rerender(<KitSaveAnnouncer isSaving={false} lastSavedAt={savedAt} />);
    expect(region).toHaveTextContent('Rascunho salvo às 14:05.');
  });

  it('anuncia o erro como alerta e não diz que salvou', () => {
    render(<KitSaveAnnouncer isSaving={false} lastSavedAt={savedAt} autoSaveError="falhou" />);

    expect(screen.getByRole('alert')).toHaveTextContent('O rascunho não foi salvo');
    expect(screen.getByTestId('kit-save-announcer')).toBeEmptyDOMElement();
  });

  it('diferencia conflito de edição', () => {
    render(
      <KitSaveAnnouncer
        isSaving={false}
        lastSavedAt={null}
        autoSaveError="conflito"
        isConflictError
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Conflito de edição');
  });
});
