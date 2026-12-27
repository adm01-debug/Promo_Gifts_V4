import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MonoTemplate } from '../templates/editorial/MonoTemplate';
import { buildMockMagazine } from '../../templates-gallery/mockMagazine';

function renderMono(hasPersonalization: boolean) {
  const magazine = buildMockMagazine('editorial-mono');
  const item = {
    ...magazine.items[0],
    overrides: { showPersonalization: true },
    productSnapshot: { ...magazine.items[0].productSnapshot, hasPersonalization },
  };
  return render(
    <MonoTemplate magazine={magazine} page={{ index: 1, kind: 'products', items: [item] }} />,
  );
}

describe('MonoTemplate — selo de personalização', () => {
  it('não promete técnicas de gravação que o produto não informa', () => {
    renderMono(true);

    expect(screen.getByText('[Personalizável]')).toBeInTheDocument();
    expect(screen.queryByText(/Printing|Engraving/)).not.toBeInTheDocument();
  });

  it('não mostra selo em produto sem personalização', () => {
    renderMono(false);

    expect(screen.queryByText('[Personalizável]')).not.toBeInTheDocument();
  });
});
