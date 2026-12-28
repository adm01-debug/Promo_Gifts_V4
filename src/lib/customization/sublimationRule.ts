/**
 * Sublimação é exclusiva: não combina com serigrafia, DTF, tampografia, laser, UV digital ou
 * bordado na mesma peça. Mesma regra de `fn_simular_combo_gravacao_v12`; o grupo sai do
 * código da tabela de preço gravado na observação da gravação ("<local> — <CÓDIGO> | ...").
 */
const SUBLIMACAO = /^SUBL-/;
const NAO_COMBINA = /^(BORD|CO2|DTF|FIBER|PLAQ|SERI[A-Z]*|TAMPO|UVDIG)-/;

export function tableCodeFromNotes(notes: string | null | undefined): string {
  return /— (\S+)/.exec(notes ?? '')?.[1] ?? '';
}

export function hasSublimationConflict(
  personalizations: ReadonlyArray<{ notes?: string | null }>,
): boolean {
  const codes = personalizations.map((p) => tableCodeFromNotes(p.notes));
  return codes.some((c) => SUBLIMACAO.test(c)) && codes.some((c) => NAO_COMBINA.test(c));
}
