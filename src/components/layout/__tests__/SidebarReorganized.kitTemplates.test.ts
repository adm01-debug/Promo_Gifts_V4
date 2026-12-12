/**
 * As telas de kits prontos (`/admin/kit-templates` e as métricas) existiam com
 * rota registrada e nenhum link em menu — ninguém chegava nelas. Regressão:
 * ambas precisam continuar listadas na sidebar, com tooltip comercial.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SOURCE = readFileSync(resolve(__dirname, '..', 'SidebarReorganized.tsx'), 'utf-8');

function itemBlock(href: string): string | null {
  const re = new RegExp(`\\{[\\s\\S]*?href:\\s*'${href}'[\\s\\S]*?\\}`);
  return re.exec(SOURCE)?.[0] ?? null;
}

describe('sidebar — kits prontos', () => {
  it('lista a tela de kits prontos no menu', () => {
    const block = itemBlock('/admin/kit-templates');
    expect(block).not.toBeNull();
    expect(block).toMatch(/adminOnly:\s*true/);
    expect(block).toMatch(/tooltip:\s*'/);
  });

  it('lista as métricas de kits no menu', () => {
    const block = itemBlock('/admin/kit-templates/metricas');
    expect(block).not.toBeNull();
    expect(block).toMatch(/adminOnly:\s*true/);
    expect(block).toMatch(/tooltip:\s*'/);
  });
});
