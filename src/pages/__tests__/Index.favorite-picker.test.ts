/**
 * Contrato: com mais de uma lista de favoritos o coracao no catalogo abre o
 * QuickListPicker em vez de salvar silenciosamente na lista padrao.
 *
 * Resgatado da branch claude/feat-picker-lista-favoritos-261210-0120 (sem PR),
 * que implementava o mesmo comportamento de outro jeito: o trem ja entrega a
 * feature via useFavoritePicker + QuickListPicker, entao o teste guarda o
 * contrato (ligacao) - nao a implementacao especifica da branch.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('catalogo abre o seletor de lista', () => {
  it('o catalogo delega ao picker em vez de salvar na lista padrao', () => {
    // A logica saiu de useCatalogState para useCatalogFavoriteHandlers (extracao,
    // nao remocao): useCatalogState compoe o hook e reexporta favoritePicker,
    // handleFavoriteProduct e handleFavoriteAdd.
    const handlers = ler('src/hooks/products/useCatalogFavoriteHandlers.ts');
    expect(handlers).toContain("result.reason === 'picker-needed'");
    expect(handlers).toContain('favoritePicker.open(product)');

    const src = ler('src/hooks/products/useCatalogState.ts');
    expect(src).toContain('useCatalogFavoriteHandlers(favQuickAdd)');
    expect(src).toContain('favoritePicker');
    expect(src).not.toContain('Use Shift+clique para confirmar a lista padrao sem confirmacao');
  });

  it('Index monta QuickListPicker controlado pelo hook do catalogo', () => {
    const src = ler('src/pages/Index.tsx');
    expect(src).toContain(
      "import { QuickListPicker } from '@/components/favorites/QuickListPicker'",
    );
    expect(src).toContain('<QuickListPicker');
  });

  it('QuickListPicker permite criar lista nova sem sair do catalogo', () => {
    const src = ler('src/components/favorites/QuickListPicker.tsx');
    expect(src).toContain('onCreateAndPick');
  });
});
