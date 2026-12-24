import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * L18: a troca de embalagem descarta tecnica/area/preco cotados. O hook de
 * confirmacao existia mas a pagina ligava o seletor direto em `actions.selectBox`,
 * entao nada era perguntado ao vendedor.
 */
const readSrc = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('KitBuilderPage - confirmacao ao trocar a embalagem', () => {
  const page = readSrc('src/pages/kit-builder/KitBuilderPage.tsx');

  it('usa o hook de confirmacao em vez de trocar a caixa direto', () => {
    expect(page).toContain('useKitBoxSwapConfirm(state.kitState, actions.selectBox)');
    expect(page).toContain('onSelect={boxSwap.handleSelectBox}');
    expect(page).not.toContain('onSelect={actions.selectBox}');
  });

  it('renderiza o dialogo de confirmacao', () => {
    expect(page).toContain('{boxSwap.confirmDialog}');
  });
});
