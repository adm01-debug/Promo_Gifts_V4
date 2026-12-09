/**
 * Contrato: com mais de uma lista de favoritos o coração no catálogo abre o
 * QuickListPicker em vez de salvar silenciosamente na lista padrão.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('catálogo abre o seletor de lista', () => {
  it('useCatalogState delega ao picker em vez de salvar na lista padrão', () => {
    const src = ler('src/hooks/products/useCatalogState.ts');
    expect(src).toContain("if (!result.resolved && result.reason === 'picker-needed') setFavoritePickerProduct(product);");
    expect(src).not.toContain('Use Shift+clique para confirmar a lista padrao sem confirmacao');
  });

  it('Index monta QuickListPicker controlado pelo estado do catálogo', () => {
    const src = ler('src/pages/Index.tsx');
    expect(src).toContain("import { QuickListPicker } from '@/components/favorites/QuickListPicker'");
    expect(src).toContain('{catalog.favoritePickerProduct && (');
    expect(src).toContain('onPick={(listId) => {');
  });

  it('QuickListPicker permite criar lista nova sem sair do catálogo', () => {
    const src = ler('src/components/favorites/QuickListPicker.tsx');
    expect(src).toContain('onCreateAndPick');
  });
});
