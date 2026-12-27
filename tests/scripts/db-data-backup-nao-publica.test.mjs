/** O repositório é público: a prova de backup não pode publicar dado de produção. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync('.github/workflows/db-data-backup.yml', 'utf8');
const script = readFileSync('scripts/db/provar-copia-do-banco.sh', 'utf8');
const semComentario = (texto) =>
  texto
    .split('\n')
    .filter((linha) => !/^\s*#/.test(linha))
    .join('\n');

describe('db-data-backup', () => {
  it('não publica artifact, cache nem release', () => {
    expect(semComentario(workflow)).not.toMatch(/upload-artifact|actions\/cache|gh release|git push/);
  });

  it('a cópia fica em pasta temporária e é apagada em qualquer desfecho', () => {
    expect(script).toMatch(/PASTA=\$\(mktemp -d\)/);
    expect(script).toMatch(/trap 'rm -rf "\$PASTA"' EXIT/);
  });

  it('não imprime mensagem do Postgres, que cita o conteúdo da linha', () => {
    const codigo = semComentario(script);
    expect(codigo).not.toMatch(/(cat|tail|head|less)\s+[^|\n]*(erros|restauracao)\.txt/);
    expect(codigo).not.toMatch(/set -x|2>&1/);
  });
});
