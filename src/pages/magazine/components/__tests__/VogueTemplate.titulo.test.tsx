import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VogueTemplate } from '../templates/editorial/VogueTemplate';
import { buildMockMagazine } from '../../templates-gallery/mockMagazine';

function titleOf(name: string) {
  const magazine = buildMockMagazine('editorial-vogue');
  const item = {
    ...magazine.items[0],
    productSnapshot: { ...magazine.items[0].productSnapshot, name },
  };
  const { container } = render(
    <VogueTemplate magazine={magazine} page={{ index: 1, kind: 'products', items: [item] }} />,
  );
  return container.querySelector('h1');
}

describe('VogueTemplate — título', () => {
  it('reduz a letra e limita a três linhas quando o nome é longo', () => {
    expect(titleOf('Caneca')?.style.fontSize).toBe('220px');

    const long = titleOf('Mochila executiva impermeável com porta notebook e USB');
    expect(long?.style.fontSize).toBe('130px');
    expect(long).toHaveClass('line-clamp-3', 'break-words');
  });
});
