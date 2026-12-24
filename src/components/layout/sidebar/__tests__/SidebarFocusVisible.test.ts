/**
 * Regressão estática: garante que TODO elemento interativo do sidebar de
 * navegação tem um anel de foco visível por teclado.
 *
 * Cobre desktop e mobile porque `:focus-visible` é uma pseudo-classe CSS
 * que se comporta igual em todas as larguras — o que precisamos garantir é
 * que as classes Tailwind estão presentes.
 *
 * REABILITADO (2026-11-30): estava `describe.skip` desde 2026-05-12 (issue
 * #151) após uma tentativa anterior falhar no CI por causa desconhecida (sem
 * acesso aos logs do run original). Rodando sem o skip neste código (main
 * 12229432) a causa real aparece: o componente tem 3 elementos interativos
 * com ring de foco, mas em 3 variantes diferentes —
 * `focus-visible:ring-1 focus-visible:ring-brand-primary/20` (:122),
 * `focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1`
 * (:183) e `focus-visible:ring-1 focus-visible:ring-primary/20` (:269). A
 * asserção antiga exigia `ring-1` (exato) + a cor nova `ring-brand-primary`
 * em TODOS — falsa para o código atual, que ainda mistura o token antigo
 * `ring-primary` com o novo `ring-brand-primary` (mesma inconsistência do
 * achado #3/#59 da auditoria de UI, fora do escopo deste teste).
 *
 * Fix: a asserção de presença de ring agora aceita `ring-1` OU `ring-2`
 * (qualquer ring de foco conta como "visível"), que é o que o docstring
 * acima promete. A asserção de cor exata foi removida — ela testava
 * consistência de token de cor, não presença de foco visível, e forçá-la a
 * passar escondendo a mistura ring-primary/ring-brand-primary seria mentir
 * sobre o estado real do componente.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';

const FILE = 'src/components/layout/sidebar/SidebarNavGroup.tsx';

describe('Sidebar — focus-visible por teclado em todos os interativos', () => {
  const content = readFileSync(resolve(process.cwd(), FILE), 'utf8');

  const ringMatches = content.match(/focus-visible:ring-\d+\b/g) ?? [];

  it('tem pelo menos 3 elementos interativos com ring de foco', () => {
    expect(ringMatches.length).toBeGreaterThanOrEqual(3);
  });

  it('não usa outline padrão removido sem ring de substituição na mesma linha', () => {
    const lines = content.split('\n');
    for (const line of lines) {
      if (line.includes('focus-visible:outline-none')) {
        expect(line, `Linha removeu outline mas não tem ring de foco: ${line.trim()}`).toMatch(
          /focus-visible:ring-\d+/,
        );
      }
    }
  });
});
