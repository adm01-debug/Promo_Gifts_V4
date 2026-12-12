#!/usr/bin/env node
/**
 * Gate de CI: ratchet de asserções `as <Tipo>` em src/ (produção).
 *
 * Conta `as X` excluindo os safe idioms `as const`, `as unknown` e
 * `as any` (este último tem gate próprio — check-any-type-baseline.mjs).
 *
 * Uso:
 *   node scripts/check-as-assertions-baseline.mjs            # verifica
 *   node scripts/check-as-assertions-baseline.mjs --update   # regrava baseline
 */
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { runBaselineGate, walkSrc } from './lib/baseline-gate.mjs';

// Scan próprio (em vez de countMatchesInSrc por linha) porque o padrão
// por-linha tinha dois buracos provados em auditoria adversarial:
//   • `x as /*comentário*/ Tipo`  — comentário entre `as` e o tipo evadia;
//   • `x as\n      Tipo`          — cast multi-linha nunca era contado.
// Remover comentários antes de contar também elimina o falso positivo de
// prosa pt-BR ("... as Regras ..." dentro de // ou /* */ não é assertion).
// `//` em strings com `://` (URLs) é preservado pelo lookbehind `[^:'"`]`.
// Cast multi-linha exige tipo PascalCase: a alternativa `[ \t]+` cobre o
// caso na mesma linha (qualquer case, como antes); `\s+` seguido de
// maiúscula cobre `as\nTipo` sem contar prosa quebrada ("todas as\ncred.").
// Remover também o CONTEÚDO de strings '...'/"..." (confirmado em auditoria
// adversarial: prosa pt-BR em string de produção, ex. "Verifique as
// credenciais" em ConnectionErrorDetailsDialog.tsx, era contada como
// assertion — falso positivo do gate, 0 casts reais) e a cláusula de
// import/export com alias (`import * as React from '...'`, `import {
// History as HistoryIcon } from '...'`, `export { Foo as Bar } from
// '...'`) — `as` aqui é rename de módulo, não type assertion; confirmado
// em 79+125 arquivos reais do repo.
// Em minúscula, só contam os tipos que uma asserção pode realmente nomear:
// o script remove comentários, strings e cláusulas de import/export, mas NÃO
// texto JSX, e `as` é preposição em português. Medido no repo: das ~90
// ocorrências `as <minúscula>` fora desta lista, TODAS são prosa pt-BR em
// texto JSX ou em template literal ("Cruza as medidas", "Todas as ações",
// "carregar as entregas"), nenhuma é cast. As asserções reais em minúscula
// usam string (229), never (59), number (58), keyof (28), typeof (13),
// boolean (9), readonly (9) e object (2).
const LOWERCASE_TYPE_NAMES =
  'string|number|boolean|bigint|symbol|object|null|undefined|never|void|this|readonly|keyof|typeof';
const AS_RE = new RegExp(
  `\\bas[ \\t]+(?:${LOWERCASE_TYPE_NAMES})\\b|\\bas\\s+(?=[A-Z])(?!const\\b|unknown\\b|any\\b)[A-Za-z_$]`,
  'g',
);
const IMPORT_EXPORT_FROM_RE = /\b(?:import|export)\b[^;]*?\bfrom\s*['"][^'"]*['"]/g;
// Alias em lista de named imports/exports SEM `from` (`export {
// resetBreakersForTests as __resetBreakers };` em safeAuthCall.ts:109 e
// degradationSink.ts:108) — rename, não type assertion.
const IMPORT_EXPORT_BRACES_RE = /\b(?:import|export)\s*(?:type\s*)?\{[^}]*\}/g;

function scanAsAssertions(root) {
  const counts = new Map();
  for (const file of walkSrc(root)) {
    const text = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1')
      .replace(IMPORT_EXPORT_FROM_RE, '')
      .replace(IMPORT_EXPORT_BRACES_RE, '')
      .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
      .replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
    const matches = text.match(AS_RE);
    if (matches?.length) counts.set(relative(root, file), matches.length);
  }
  return counts;
}

runBaselineGate({
  baselineFile: '.as-assertions-baseline.json',
  label: '`as <Tipo>` baseline gate',
  description:
    'Baseline de asserções `as <Tipo>` em src/ (excluindo testes, `as const`, `as unknown` e `as any`). Falha apenas em REGRESSÃO.',
  totalKey: 'productionAsCount',
  fixHint:
    'Prefira narrowing/guards a asserções de tipo.\nPara atualizar o baseline (após revisão): node scripts/check-as-assertions-baseline.mjs --update',
  scan: () => scanAsAssertions(process.cwd()),
});
