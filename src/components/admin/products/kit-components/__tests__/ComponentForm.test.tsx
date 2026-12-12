import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ComponentForm } from '../ComponentForm';
import { EMPTY_FORM } from '../types';

const typesMock = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/admin/useKitComponentTypes', async () => {
  const actual = await vi.importActual('@/hooks/admin/useKitComponentTypes');
  return { ...actual, useKitComponentTypes: () => typesMock() };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const TIPOS = [
  {
    code: 'TABUA',
    name: 'Tábua',
    category: 'utensilio',
    typicalLengthMm: 300,
    typicalWidthMm: 200,
    typicalHeightMm: 15,
    typicalWeightG: 400,
    isPersonalizableByDefault: true,
  },
];

function renderForm(initial = EMPTY_FORM, onSave = vi.fn()) {
  render(<ComponentForm initial={initial} onSave={onSave} onCancel={vi.fn()} isSaving={false} />);
  return onSave;
}

describe('ComponentForm — tipo de peca do dicionario', () => {
  beforeEach(() => {
    typesMock.mockReturnValue({
      data: TIPOS,
      isLoading: false,
      isError: false,
      isSuccess: true,
      refetch: vi.fn(),
    });
  });

  it('mostra skeleton enquanto o dicionario carrega', () => {
    typesMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      isSuccess: false,
    });
    renderForm();
    expect(screen.getByTestId('kit-type-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('kit-type-select')).not.toBeInTheDocument();
  });

  it('cai no campo de texto antigo quando a query falha, com opcao de repetir', async () => {
    const refetch = vi.fn();
    typesMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      isSuccess: false,
      refetch,
    });
    const onSave = renderForm({ ...EMPTY_FORM, component_name: 'Peça' });
    const user = userEvent.setup();
    await user.type(screen.getByTestId('kit-type-fallback'), 'TABUA');
    await user.click(screen.getByTestId('kit-type-retry'));
    expect(refetch).toHaveBeenCalled();
    await user.click(screen.getByText('Salvar'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ component_type_code: 'TABUA' }));
  });

  it('usa o Select quando o dicionario carrega', () => {
    renderForm({ ...EMPTY_FORM, component_type_code: 'TABUA' });
    expect(screen.getByTestId('kit-type-select')).toBeInTheDocument();
    expect(screen.getByText('Material e personalização virão do tipo.')).toBeInTheDocument();
  });

  it('avisa quando o codigo salvo nao existe no dicionario', () => {
    renderForm({ ...EMPTY_FORM, component_type_code: 'XPTO' });
    expect(screen.getByTestId('kit-type-unknown')).toBeInTheDocument();
  });

  it('mostra o bloco de embalagem so quando o componente e embalagem', () => {
    renderForm();
    expect(screen.queryByTestId('kit-packaging-block')).not.toBeInTheDocument();
  });

  it('mostra o bloco de embalagem para componente de embalagem', () => {
    renderForm({ ...EMPTY_FORM, is_packaging: true });
    expect(screen.getByTestId('kit-packaging-block')).toBeInTheDocument();
  });

  it('bloqueia salvar sem nome', async () => {
    const onSave = renderForm();
    await userEvent.setup().click(screen.getByText('Salvar'));
    expect(onSave).not.toHaveBeenCalled();
  });
});
