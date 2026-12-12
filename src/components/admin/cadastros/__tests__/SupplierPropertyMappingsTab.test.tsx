import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const { listMock, propsMock, addMutate, deactivateMutate, suppliersMock, toastMock } = vi.hoisted(
  () => ({
    listMock: vi.fn(),
    propsMock: vi.fn(),
    addMutate: vi.fn(),
    deactivateMutate: vi.fn(),
    suppliersMock: vi.fn(),
    toastMock: { success: vi.fn(), error: vi.fn() },
  }),
);

vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/hooks/products/useSuppliers', () => ({ useSuppliers: () => suppliersMock() }));
vi.mock('@/hooks/admin/useSupplierPropertyMappings', () => ({
  useSupplierPropertyMappings: (code: string) => listMock(code),
  usePropertyDefinitionOptions: () => propsMock(),
  useAddSupplierPropertyMapping: () => ({ mutate: addMutate, isPending: false }),
  useDeactivateSupplierPropertyMapping: () => ({ mutate: deactivateMutate, isPending: false }),
}));

import { SupplierPropertyMappingsTab } from '../SupplierPropertyMappingsTab';

const refetch = vi.fn();
const listBase = {
  isLoading: false,
  isError: false,
  error: null,
  isFetching: false,
  refetch,
};

const existing = {
  id: 'm1',
  raw_pattern: '%inox%',
  property_code: 'INOX',
  property_name: 'Inox',
  category: 'material',
  priority: 70,
  is_thermal: true,
};

function pickSupplier() {
  fireEvent.change(screen.getByLabelText('Fornecedor'), { target: { value: 'asia' } });
}

function fillForm(pattern: string) {
  fireEvent.change(screen.getByLabelText('Propriedade'), { target: { value: 'INOX' } });
  fireEvent.change(screen.getByLabelText('Texto do fornecedor'), { target: { value: pattern } });
}

beforeEach(() => {
  vi.clearAllMocks();
  suppliersMock.mockReturnValue({
    suppliers: [{ id: 's1', name: 'Asia Import', code: 'ASIA' }],
    isLoading: false,
  });
  propsMock.mockReturnValue({
    isLoading: false,
    data: [{ code: 'INOX', name_pt: 'Inox', category: 'material' }],
  });
  listMock.mockImplementation((code: string) =>
    code === '' ? { ...listBase, data: undefined } : { ...listBase, data: [existing] },
  );
});

describe('SupplierPropertyMappingsTab', () => {
  it('sem fornecedor pede para escolher e não mostra tabela', () => {
    render(<SupplierPropertyMappingsTab />);
    expect(screen.getByText('Escolha um fornecedor para ver os mapeamentos.')).toBeTruthy();
  });

  it('lista os mapeamentos do fornecedor com resumo (código em minúsculas)', () => {
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    expect(listMock).toHaveBeenLastCalledWith('asia');
    expect(screen.getByText('%inox%')).toBeTruthy();
    expect(screen.getByText('térmica')).toBeTruthy();
    expect(screen.getByText('Propriedades únicas')).toBeTruthy();
  });

  it('estado vazio', () => {
    listMock.mockReturnValue({ ...listBase, data: [] });
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    expect(screen.getByText('Sem mapeamentos para este fornecedor.')).toBeTruthy();
  });

  it('estado de erro com retry', () => {
    listMock.mockReturnValue({
      ...listBase,
      isError: true,
      error: new Error('boom'),
      data: undefined,
    });
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    expect(screen.getByText(/Falha ao carregar os mapeamentos: boom/)).toBeTruthy();
    fireEvent.click(screen.getByText('Tentar de novo'));
    expect(refetch).toHaveBeenCalled();
  });

  it('valida o formulário no cliente e não chama a RPC', () => {
    render(<SupplierPropertyMappingsTab />);
    fireEvent.click(screen.getByText('Salvar mapeamento'));
    expect(screen.getByRole('alert').textContent).toMatch(/Escolha o fornecedor/);
    expect(addMutate).not.toHaveBeenCalled();
  });

  it('rejeita prioridade fora de 0 a 100', () => {
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    fillForm('%novo%');
    fireEvent.change(screen.getByLabelText('Prioridade (0 a 100)'), { target: { value: '150' } });
    fireEvent.click(screen.getByText('Salvar mapeamento'));
    expect(screen.getByRole('alert').textContent).toMatch(/0 a 100/);
    expect(addMutate).not.toHaveBeenCalled();
  });

  it('cria um mapeamento novo e avisa "criado"', async () => {
    addMutate.mockImplementation((_form, options) => options.onSuccess());
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    fillForm('%novo%');
    fireEvent.click(screen.getByText('Salvar mapeamento'));
    expect(addMutate).toHaveBeenCalledWith(
      {
        supplier_code: 'asia',
        raw_pattern: '%novo%',
        property_code: 'INOX',
        priority: 80,
        notes: '',
      },
      expect.any(Object),
    );
    await waitFor(() => expect(toastMock.success).toHaveBeenCalled());
    expect(toastMock.success.mock.calls[0][0]).toBe('Mapeamento criado');
  });

  it('mesmo texto já existente avisa "atualizado" (sobrescreve)', async () => {
    addMutate.mockImplementation((_form, options) => options.onSuccess());
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    fillForm('%inox%');
    fireEvent.click(screen.getByText('Salvar mapeamento'));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalled());
    expect(toastMock.success.mock.calls[0][0]).toBe('Mapeamento atualizado');
  });

  it('erro de permissão da RPC aparece como toast de erro', async () => {
    addMutate.mockImplementation((_form, options) =>
      options.onError(new Error('new row violates row-level security policy')),
    );
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    fillForm('%novo%');
    fireEvent.click(screen.getByText('Salvar mapeamento'));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(toastMock.error.mock.calls[0][1].description).toMatch(/row-level security/);
  });

  it('desativar chama a mutation com o id da linha', () => {
    render(<SupplierPropertyMappingsTab />);
    pickSupplier();
    fireEvent.click(screen.getByText('Desativar'));
    expect(deactivateMutate).toHaveBeenCalledWith('m1', expect.any(Object));
  });
});
