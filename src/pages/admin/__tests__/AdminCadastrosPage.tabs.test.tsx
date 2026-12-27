import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import AdminCadastrosPage from '@/pages/admin/AdminCadastrosPage';

// Cada gerenciador tem teste próprio: aqui interessa só qual deles a aba monta.
vi.mock('@/components/admin/ProductsManager', () => ({
  ProductsManager: () => <div data-testid="conteudo-produtos" />,
}));
vi.mock('@/components/admin/suppliers-manager', () => ({
  SuppliersManager: () => <div data-testid="conteudo-fornecedores" />,
}));
vi.mock('@/components/admin/shipping-boxes', () => ({
  ShippingBoxesManager: () => <div data-testid="conteudo-caixas" />,
}));
vi.mock('@/components/admin/freight', () => ({ FreightReadinessReport: () => null }));
vi.mock('@/components/admin/categories-manager', () => ({
  CategoriesManager: () => <div data-testid="conteudo-categorias" />,
  CategoryConfigManager: () => null,
}));
vi.mock('@/components/admin/ramos-atividade', () => ({
  RamosAtividadeManager: () => <div data-testid="conteudo-ramos" />,
}));
vi.mock('@/components/admin/classification-audit', () => ({
  ClassificationAuditManager: () => <div data-testid="conteudo-classificacao" />,
}));
vi.mock('@/pages/tools/EngravingRegistrationPage', () => ({
  EngravingRegistrationContent: () => <div data-testid="conteudo-personalizacao" />,
}));
vi.mock('@/components/admin/badges-manager', () => ({
  BadgesManager: () => <div data-testid="conteudo-badges" />,
}));
vi.mock('@/components/admin/eco-materials', () => ({
  EcoMaterialsManager: () => <div data-testid="conteudo-eco-materials" />,
}));
vi.mock('@/components/admin/attributes-manager', () => ({
  AttributesManager: () => <div data-testid="conteudo-atributos" />,
}));
vi.mock('@/components/admin/products/CatalogQualityPanel', () => ({
  CatalogQualityPanel: () => <div data-testid="conteudo-qualidade" />,
}));
vi.mock('@/components/admin/products/SupplierPropertyMappingsCard', () => ({
  SupplierPropertyMappingsCard: () => <div data-testid="conteudo-mapeamentos" />,
}));
vi.mock('@/components/admin/products/NotebookSpecsPanel', () => ({
  NotebookSpecsPanel: () => <div data-testid="conteudo-cadernos" />,
}));
vi.mock('@/components/admin/ProductVisualSearchPanel', () => ({
  ProductVisualSearchPanel: () => <div data-testid="conteudo-busca-foto" />,
}));

const ABAS = [
  ['suppliers', 'Fornecedores', 'conteudo-fornecedores'],
  ['caixas', 'Caixas de transporte', 'conteudo-caixas'],
  ['categorias', 'Categorias', 'conteudo-categorias'],
  ['ramos', 'Ramos de atividade', 'conteudo-ramos'],
  ['classificacao', 'Classificação', 'conteudo-classificacao'],
  ['personalizacao', 'Personalização', 'conteudo-personalizacao'],
  ['badges', 'Badges', 'conteudo-badges'],
  ['eco-materials', 'Materiais ecológicos', 'conteudo-eco-materials'],
  ['atributos', 'Atributos', 'conteudo-atributos'],
  ['qualidade', 'Qualidade', 'conteudo-qualidade'],
  ['cadernos', 'Cadernos', 'conteudo-cadernos'],
  ['busca-foto', 'Busca por foto', 'conteudo-busca-foto'],
  ['products', 'Produtos', 'conteudo-produtos'],
] as const;

function Url() {
  return <output data-testid="url">{useLocation().search}</output>;
}

function renderPage(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/admin/cadastros${search}`]}>
      <AdminCadastrosPage />
      <Url />
    </MemoryRouter>,
  );
}

describe('abas de /admin/cadastros', () => {
  it('a lista de abas deste teste cobre todas as abas da tela', () => {
    renderPage();
    expect(
      screen
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
        .sort(),
    ).toEqual(ABAS.map(([, nome]) => nome).sort());
  });

  it('clicar em cada aba seleciona a aba, grava a URL e mostra o conteúdo dela', async () => {
    const user = userEvent.setup();
    renderPage();
    for (const [valor, nome, conteudo] of ABAS) {
      await user.click(screen.getByRole('tab', { name: nome }));
      expect(screen.getByTestId('url')).toHaveTextContent(`?tab=${valor}`);
      expect(screen.getByRole('tab', { name: nome })).toHaveAttribute('aria-selected', 'true');
      expect(await screen.findByTestId(conteudo)).toBeInTheDocument();
    }
  }, 60_000); // 13 abas em sequência: 15 s não bastam com a máquina ocupada

  it.each(ABAS)('?tab=%s abre a aba %s direto pela URL', async (valor, nome, conteudo) => {
    renderPage(`?tab=${valor}`);
    expect(screen.getByRole('tab', { name: nome })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId(conteudo)).toBeInTheDocument();
  });

  it('?tab desconhecido cai em Produtos', async () => {
    renderPage('?tab=nao-existe');
    expect(screen.getByRole('tab', { name: 'Produtos' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('conteudo-produtos')).toBeInTheDocument();
  });
});
