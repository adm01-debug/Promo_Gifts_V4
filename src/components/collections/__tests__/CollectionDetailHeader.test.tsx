/** O cabeçalho da coleção mantém as ações da equipe e não oferece link público. */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CollectionDetailHeader } from '../CollectionDetailHeader';

vi.mock('../ExportCollectionButton', () => ({
  ExportCollectionButton: () => <button type="button">Exportar</button>,
}));

describe('CollectionDetailHeader', () => {
  it('cria orçamento e apresenta, sem botão de compartilhar', () => {
    const onCreateQuote = vi.fn();
    const onPresent = vi.fn();
    render(
      <CollectionDetailHeader
        collection={{ name: 'Fim de ano', color: '#6366f1', icon: '🎁' }}
        productCount={2}
        updatedAgo={null}
        products={[]}
        onCreateQuote={onCreateQuote}
        onPresent={onPresent}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /criar orçamento/i }));
    fireEvent.click(screen.getByRole('button', { name: /apresentar/i }));
    expect(onCreateQuote).toHaveBeenCalledTimes(1);
    expect(onPresent).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /compartilhar/i })).not.toBeInTheDocument();
  });
});
