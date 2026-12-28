/**
 * Tom do laser (claro/escuro) escolhido na gravação. Fica no fim da observação da gravação,
 * depois do código da tabela e da medida: "<local> — <CÓDIGO> | 5×3cm | Tom: Laser Claro".
 */
const TOM = / \| Tom: ([^|]+)$/;

export function toneFromNotes(notes: string | null | undefined): string {
  return TOM.exec(notes ?? '')?.[1]?.trim() ?? '';
}

export function notesWithTone(notes: string | null | undefined, tone: string): string {
  const base = (notes ?? '').replace(TOM, '');
  return tone ? `${base} | Tom: ${tone}` : base;
}
