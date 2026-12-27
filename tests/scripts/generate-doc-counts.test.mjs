import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  collectCounts,
  countEntries,
  countFiles,
  findBlocks,
  formatNumber,
  renderDoc,
} from '../../scripts/generate-doc-counts.mjs';

function tmpdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'doc-counts-'));
}

describe('generate-doc-counts — formatNumber', () => {
  it('usa ponto como separador de milhar', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(3147)).toBe('3.147');
    expect(formatNumber(1234567)).toBe('1.234.567');
  });
});

describe('generate-doc-counts — contadores', () => {
  it('countEntries conta só o que satisfaz o predicado e tolera diretório ausente', () => {
    const root = tmpdir();
    fs.writeFileSync(path.join(root, 'a.sql'), '');
    fs.writeFileSync(path.join(root, 'b.md'), '');
    fs.mkdirSync(path.join(root, 'sub'));
    expect(countEntries(root, (e) => e.isFile() && e.name.endsWith('.sql'))).toBe(1);
    expect(countEntries(path.join(root, 'nao-existe'), () => true)).toBe(0);
  });

  it('countFiles é recursivo e ignora node_modules e pastas ocultas', () => {
    const root = tmpdir();
    fs.mkdirSync(path.join(root, 'a'));
    fs.mkdirSync(path.join(root, 'a', 'b'));
    fs.mkdirSync(path.join(root, 'node_modules'));
    fs.mkdirSync(path.join(root, '.cache'));
    fs.writeFileSync(path.join(root, 'a', 'x.tsx'), '');
    fs.writeFileSync(path.join(root, 'a', 'b', 'y.tsx'), '');
    fs.writeFileSync(path.join(root, 'node_modules', 'z.tsx'), '');
    fs.writeFileSync(path.join(root, '.cache', 'w.tsx'), '');
    expect(countFiles(root, (name) => name.endsWith('.tsx'))).toBe(2);
  });

  it('collectCounts lê migrations, edges e workflows da estrutura real', () => {
    const root = tmpdir();
    fs.mkdirSync(path.join(root, 'supabase', 'migrations'), { recursive: true });
    fs.mkdirSync(path.join(root, 'supabase', 'functions', 'fn-a'), { recursive: true });
    fs.mkdirSync(path.join(root, 'supabase', 'functions', '_shared'), { recursive: true });
    fs.mkdirSync(path.join(root, 'supabase', 'functions', 'tests'), { recursive: true });
    fs.mkdirSync(path.join(root, '.github', 'workflows'), { recursive: true });
    fs.writeFileSync(path.join(root, 'supabase', 'migrations', '20260101000000_a.sql'), '');
    fs.writeFileSync(path.join(root, 'supabase', 'migrations', 'README.md'), '');
    fs.writeFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), '');

    const counts = collectCounts(root);
    expect(counts.migrations).toBe(1);
    expect(counts.edge_functions).toBe(1); // _shared e tests não contam
    expect(counts.workflows).toBe(1);
  });
});

describe('generate-doc-counts — renderDoc', () => {
  it('substitui apenas o interior do bloco marcado', () => {
    const text = 'antes <!-- counts:migrations -->332<!-- /counts:migrations --> depois';
    expect(renderDoc(text, { migrations: 3147 })).toBe(
      'antes <!-- counts:migrations -->3.147<!-- /counts:migrations --> depois',
    );
  });

  it('preserva blocos com chave desconhecida', () => {
    const text = '<!-- counts:desconhecida -->1<!-- /counts:desconhecida -->';
    expect(renderDoc(text, { migrations: 3147 })).toBe(text);
  });

  it('processa múltiplos blocos inclusive multilinha', () => {
    const text =
      '<!-- counts:migrations -->\n1.564\n<!-- /counts:migrations --> e ' +
      '<!-- counts:edge_functions -->81<!-- /counts:edge_functions -->';
    expect(renderDoc(text, { migrations: 3147, edge_functions: 113 })).toBe(
      '<!-- counts:migrations -->3.147<!-- /counts:migrations --> e ' +
        '<!-- counts:edge_functions -->113<!-- /counts:edge_functions -->',
    );
  });

  it('é idempotente', () => {
    const counts = { migrations: 3147 };
    const once = renderDoc('<!-- counts:migrations -->1<!-- /counts:migrations -->', counts);
    expect(renderDoc(once, counts)).toBe(once);
  });

  it('findBlocks devolve as chaves na ordem do arquivo', () => {
    const text = '<!-- counts:a -->1<!-- /counts:a --> <!-- counts:b -->2<!-- /counts:b -->';
    expect(findBlocks(text).map((b) => b.key)).toEqual(['a', 'b']);
  });
});
