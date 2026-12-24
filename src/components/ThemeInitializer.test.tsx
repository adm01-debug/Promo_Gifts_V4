import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { ThemeInitializer } from './ThemeInitializer';
import { ThemeContext } from '@/contexts/ThemeContext';
import * as themePresets from '@/lib/theme-presets';

vi.mock('@/lib/theme-presets', () => ({
  loadThemeConfig: vi.fn(),
  applyThemePreset: vi.fn(),
  applyRadius: vi.fn(),
  THEME_PRESETS: [{ id: 'corporate', dark: {} }],
  DEFAULT_FONT_SANS: '',
  DEFAULT_FONT_DISPLAY: '',
  CSS_VARS_TO_APPLY: [],
  STORAGE_KEY: 'gifts-store-theme-config',
}));

describe('ThemeInitializer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('waits for ThemeContext to be available', () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <ThemeContext.Provider value={undefined as any}>
        <ThemeInitializer />
      </ThemeContext.Provider>,
    );
    expect(themePresets.loadThemeConfig).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('applies theme configuration when context is available', async () => {
    const mockConfig = { presetId: 'corporate', radius: 14, mode: 'dark' };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(themePresets.loadThemeConfig).mockReturnValue(mockConfig as any);

    render(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <ThemeContext.Provider value={{ actualTheme: 'dark' } as any}>
        <ThemeInitializer />
      </ThemeContext.Provider>,
    );

    await waitFor(() => {
      expect(themePresets.loadThemeConfig).toHaveBeenCalled();
      expect(themePresets.applyThemePreset).toHaveBeenCalledWith('corporate', 'dark');
      expect(themePresets.applyRadius).toHaveBeenCalledWith(14);
    });
  });

  /**
   * Resgatado da PR #1293, fechada sem merge. O handler de `storage` em
   * ThemeInitializer.tsx:40-53 é o que faz o tema escolhido numa aba valer nas
   * outras, e não tinha NENHUM teste: a própria PR documentava que ele já havia
   * ficado silenciosamente quebrado uma vez. Sem cobertura, quebra de novo sem
   * ninguém ver — a tela só não troca de cor na outra aba.
   */
  it('cross-tab sync: aplica o tema recebido por storage event', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(themePresets.loadThemeConfig).mockReturnValue({
      presetId: 'corporate',
      radius: 14,
      mode: 'dark',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    render(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <ThemeContext.Provider value={{ actualTheme: 'dark' } as any}>
        <ThemeInitializer />
      </ThemeContext.Provider>,
    );

    // Limpa o que o efeito de montagem chamou, para a asserção falar só do
    // storage event.
    await waitFor(() => expect(themePresets.applyThemePreset).toHaveBeenCalled());
    vi.clearAllMocks();

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: themePresets.STORAGE_KEY,
        newValue: JSON.stringify({ presetId: 'neon-pulse', radius: 8, mode: 'dark' }),
      }),
    );

    await waitFor(() => {
      expect(themePresets.applyThemePreset).toHaveBeenCalledWith('neon-pulse', 'dark');
      expect(themePresets.applyRadius).toHaveBeenCalledWith(8);
    });
  });

  it('cross-tab sync: ignora evento de outra chave e payload malformado', async () => {
    render(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <ThemeContext.Provider value={{ actualTheme: 'dark' } as any}>
        <ThemeInitializer />
      </ThemeContext.Provider>,
    );
    await waitFor(() => expect(themePresets.applyThemePreset).toHaveBeenCalled());
    vi.clearAllMocks();

    // Outra chave do localStorage não pode mexer no tema.
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'outra-chave', newValue: '{"presetId":"x"}' }),
    );
    // JSON inválido na chave certa não pode derrubar o app (o handler tem catch).
    window.dispatchEvent(
      new StorageEvent('storage', { key: themePresets.STORAGE_KEY, newValue: '{nao-e-json' }),
    );
    // newValue nulo (item removido) também é ignorado.
    window.dispatchEvent(
      new StorageEvent('storage', { key: themePresets.STORAGE_KEY, newValue: null }),
    );

    expect(themePresets.applyThemePreset).not.toHaveBeenCalled();
    expect(themePresets.applyRadius).not.toHaveBeenCalled();
  });
});
