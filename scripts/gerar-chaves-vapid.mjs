#!/usr/bin/env node
/**
 * Gera o par de chaves VAPID dos avisos Web Push e grava os segredos direto no Supabase
 * (`supabase secrets set`). Só a chave PÚBLICA aparece na tela; a privada não fica em disco nem no repo.
 *
 * Uso: node scripts/gerar-chaves-vapid.mjs --contato <e-mail> [--trocar]
 *
 * `--trocar` substitui chaves que já existem: todos os aparelhos precisam ativar de novo.
 */
import { spawnSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const PROJECT_REF = 'doufsxqlfjyuvxuezpln';

export async function gerarChaves() {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  const raw = await webcrypto.subtle.exportKey('raw', pair.publicKey);
  const { d } = await webcrypto.subtle.exportKey('jwk', pair.privateKey);
  return { publicKey: Buffer.from(raw).toString('base64url'), privateKey: d };
}

function supabase(args) {
  const result = spawnSync('supabase', [...args, '--project-ref', PROJECT_REF], {
    encoding: 'utf8',
  });
  // A saída do CLI não é repassada: não há garantia de que ela não repita valores.
  if (result.status !== 0) throw new Error(`supabase ${args.slice(0, 2).join(' ')} falhou`);
  return result.stdout;
}

export async function gravarChaves({ contato, trocar = false, run = supabase }) {
  if (!/^[^\s@]+@[^\s@]+$/.test(contato ?? '')) throw new Error('informe --contato <e-mail>');
  if (!trocar && /\bVAPID_PRIVATE_KEY\b/.test(run(['secrets', 'list']))) {
    throw new Error('as chaves já existem; use --trocar para substituir');
  }
  const { publicKey, privateKey } = await gerarChaves();
  const dir = mkdtempSync(join(tmpdir(), 'vapid-'));
  try {
    const file = join(dir, 'segredos.env');
    writeFileSync(
      file,
      `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\nVAPID_SUBJECT=mailto:${contato}\n`,
      { mode: 0o600 },
    );
    run(['secrets', 'set', '--env-file', file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return publicKey;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const contato = process.argv[process.argv.indexOf('--contato') + 1];
  gravarChaves({
    contato: process.argv.includes('--contato') ? contato : undefined,
    trocar: process.argv.includes('--trocar'),
  }).then(
    (publicKey) => process.stdout.write(`VAPID_PUBLIC_KEY=${publicKey}\n`),
    (error) => {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    },
  );
}
