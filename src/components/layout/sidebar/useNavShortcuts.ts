import { useEffect } from 'react';
import type { NavGroup } from './SidebarNavGroup';

/** Atalhos Alt+<tecla> declarados em `shortcut` dos itens do menu; ignorados em campos de texto. */
export function useNavShortcuts(groups: NavGroup[], navigate: (href: string) => void): void {
  useEffect(() => {
    const shortcutMap: Record<string, string> = {};
    groups.forEach((g) =>
      g.items.forEach((item) => {
        if (item.shortcut) {
          shortcutMap[item.shortcut.replace('Alt+', '').toLowerCase()] = item.href;
        }
      }),
    );
    const handler = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const target = e.target;
        if (
          target instanceof HTMLElement &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        )
          return;
        const href = shortcutMap[e.key.toLowerCase()];
        if (href) {
          e.preventDefault();
          navigate(href);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [groups, navigate]);
}
