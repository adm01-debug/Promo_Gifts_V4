import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProductMaterialsSection } from '../ProductMaterialsSection';

const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  insert: vi.fn(),
  linked: [] as { id: string; material_id: string }[],
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: m.rpc } }));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: () => ({ insert: m.insert }),
}));
vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: vi.fn(() => Promise.resolve({ records: m.linked })),
  dbInvokeDelete: vi.fn(),
}));
vi.mock('@/services/materialService', () => ({
  materialService: {
    getGroups: () =>
      Promise.resolve({
        groups: [
          { group_id: 'g', group_name: 'Metais', group_hex_code: '#999', group_slug: 'metais' },
        ],
      }),
    getTypes: () =>
      Promise.resolve({
        types: [
          { id: 't-alu', name: 'Alumínio', slug: 'aluminio', group_id: 'g' },
          { id: 't-pla', name: 'Plástico', slug: 'plastico', group_id: 'g' },
        ],
      }),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../MaterialGroupTree', () => ({ MaterialGroupTree: () => null }));

function renderSection(props: { name?: string; description?: string }) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProductMaterialsSection
        productId="p1"
        productName={props.name}
        productDescription={props.description}
      />
    </QueryClientProvider>,
  );
}

const extraction = (over: object) => ({
  data: {
    primary_material: 'ALUMINIO',
    all_materials: ['ALUMINIO', 'PLASTICO'],
    material_type_id: 't-alu',
    ...over,
  },
  error: null,
});

beforeEach(() => {
  m.rpc.mockReset();
  m.insert.mockReset().mockResolvedValue({ error: null });
  m.linked = [];
});

describe('ProductMaterialsSection — sugestão por nome e descrição', () => {
  it('sem texto não mostra o botão', async () => {
    renderSection({});
    await screen.findByText(/grupos/);
    expect(screen.queryByText('Sugerir pelo nome e descrição')).toBeNull();
  });

  it('aplica a sugestão só ao clicar e grava em product_materials', async () => {
    m.rpc.mockResolvedValueOnce(extraction({}));
    renderSection({ name: 'Garrafa', description: 'alumínio e plástico' });
    fireEvent.click(await screen.findByText('Sugerir pelo nome e descrição'));
    await screen.findByTestId('material-suggestions');
    expect(m.rpc).toHaveBeenCalledWith('extract_product_material', {
      product_name: 'Garrafa',
      product_description: 'alumínio e plástico',
    });
    expect(m.insert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Aplicar Alumínio'));
    await waitFor(() => expect(m.insert).toHaveBeenCalledTimes(1));
    expect(m.insert.mock.calls[0][0]).toMatchObject({ product_id: 'p1', material_id: 't-alu' });
  });

  it('ignora sugestões já vinculadas', async () => {
    m.linked = [{ id: 'r1', material_id: 't-alu' }];
    m.rpc.mockResolvedValueOnce(extraction({}));
    renderSection({ name: 'Garrafa' });
    fireEvent.click(await screen.findByText('Sugerir pelo nome e descrição'));
    await screen.findByTestId('material-suggestions');
    expect(screen.queryByLabelText('Aplicar Alumínio')).toBeNull();
    expect(screen.getByLabelText('Aplicar Plástico')).toBeTruthy();
  });

  it('sem material identificado mostra o estado vazio', async () => {
    m.rpc.mockResolvedValueOnce(
      extraction({
        primary_material: 'INDEFINIDO',
        all_materials: ['INDEFINIDO'],
        material_type_id: null,
      }),
    );
    renderSection({ name: 'Produto X' });
    fireEvent.click(await screen.findByText('Sugerir pelo nome e descrição'));
    expect(await screen.findByText('Nenhum material identificado no texto')).toBeTruthy();
  });

  it('erro da RPC mostra toast e não exibe sugestões', async () => {
    const { toast } = await import('sonner');
    m.rpc.mockResolvedValueOnce({ data: null, error: new Error('falhou') });
    renderSection({ name: 'Garrafa' });
    fireEvent.click(await screen.findByText('Sugerir pelo nome e descrição'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao sugerir materiais'));
    expect(screen.queryByTestId('material-suggestions')).toBeNull();
  });
});
