import { describe, expect, it } from 'vitest';
import {
  conferirArquivo,
  impedimentoDoCanal,
  MAX_BYTES_ARQUIVO,
  motivoEmPortugues,
  nomeSeguro,
} from '../regras';

const PDF = new Blob(['%PDF-1.4 revista']);
const PNG = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])]);

describe('conferirArquivo: o conteúdo manda, não o nome nem o tipo declarado', () => {
  it('revista e orçamento só em PDF, Magic Up só em imagem', async () => {
    expect(await conferirArquivo(PDF, 'revista')).toMatchObject({ ok: true, extensao: 'pdf' });
    expect(await conferirArquivo(PNG, 'imagem_magic_up')).toMatchObject({ mime: 'image/png' });
    expect(await conferirArquivo(PNG, 'revista')).toMatchObject({ ok: false });
    expect(await conferirArquivo(PDF, 'imagem_magic_up')).toMatchObject({ ok: false });
  });

  it('recusa arquivo disfarçado, vazio e acima de 16 MB', async () => {
    const disfarcado = new Blob(['<html>'], { type: 'application/pdf' });
    expect(await conferirArquivo(disfarcado, 'revista')).toMatchObject({ ok: false });
    expect(await conferirArquivo(new Blob([]), 'revista')).toMatchObject({ ok: false });
    const grande = new Blob([new Uint8Array(MAX_BYTES_ARQUIVO + 1)]);
    expect(await conferirArquivo(grande, 'revista')).toEqual({
      ok: false,
      aviso: 'O arquivo passa de 16 MB, o limite do envio.',
    });
  });
});

describe('canais e motivos', () => {
  const contato = { email: null, phone: '11999990000' };

  it('contato sem o dado do canal fica sem canal', () => {
    expect(impedimentoDoCanal('email', contato, null)).toBe('contato sem canal');
    expect(impedimentoDoCanal('whatsapp', contato, null)).toBeNull();
  });

  it('o que o Zapp diz do vendedor impede o canal; sem resposta, deixa enviar', () => {
    const doVendedor = [{ canal: 'email' as const, pronto: false, falta: 'vendedor_sem_conta' }];
    expect(impedimentoDoCanal('email', undefined, doVendedor)).toBe('vendedor sem conta de e-mail');
    expect(impedimentoDoCanal('whatsapp', undefined, doVendedor)).toBeNull();
    expect(impedimentoDoCanal('email', undefined, undefined)).toBeNull();
  });

  it('motivo desconhecido não vira código na tela', () => {
    expect(motivoEmPortugues('codigo_novo', 'whatsapp')).toBe('motivo não informado');
    expect(motivoEmPortugues('contato_sem_canal', 'email')).toBe('contato sem canal');
  });

  it('o nome do arquivo cabe no caminho que o contrato aceita', () => {
    expect(nomeSeguro('Revista São João / 2027')).toBe('Revista-Sao-Joao-2027');
    expect(nomeSeguro('..')).toBe('arquivo');
  });
});
