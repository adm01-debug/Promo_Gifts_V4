import { describe, it, expect } from 'vitest';
import { buildZappConversaUrl } from '../zapp-web';
import { buildHelloChamadaUrl } from '../hello-web';

describe('buildZappConversaUrl', () => {
  it('usa o endereco de producao do Zapp Web V2', () => {
    expect(buildZappConversaUrl('11988887777')).toContain('https://app.zappweb.app.br/?');
  });

  it('monta a rota que o receptor le', () => {
    const url = new URL(buildZappConversaUrl('11988887777')!);
    expect(url.searchParams.get('view')).toBe('inbox');
    expect(url.searchParams.get('telefone')).toBe('5511988887777');
    expect(url.searchParams.get('origem')).toBe('gifts');
  });

  it('prefixa 55 em celular de 11 digitos', () => {
    expect(new URL(buildZappConversaUrl('11988887777')!).searchParams.get('telefone')).toBe(
      '5511988887777',
    );
  });

  it('prefixa 55 em fixo de 10 digitos', () => {
    expect(new URL(buildZappConversaUrl('1133334444')!).searchParams.get('telefone')).toBe(
      '551133334444',
    );
  });

  it('nao duplica o 55 de numero ja em E.164', () => {
    expect(new URL(buildZappConversaUrl('5511988887777')!).searchParams.get('telefone')).toBe(
      '5511988887777',
    );
  });

  it('aceita numero formatado', () => {
    expect(new URL(buildZappConversaUrl('(11) 98888-7777')!).searchParams.get('telefone')).toBe(
      '5511988887777',
    );
  });

  it('devolve null quando o telefone esta incompleto', () => {
    expect(buildZappConversaUrl('11988')).toBeNull();
    expect(buildZappConversaUrl('')).toBeNull();
    expect(buildZappConversaUrl(null)).toBeNull();
    expect(buildZappConversaUrl(undefined)).toBeNull();
  });

  it('leva ref, nome e texto quando informados', () => {
    const url = new URL(
      buildZappConversaUrl('11988887777', {
        ref: 'cliente-1',
        nome: 'Fulano',
        texto: 'Olá!',
      })!,
    );
    expect(url.searchParams.get('ref')).toBe('cliente-1');
    expect(url.searchParams.get('nome')).toBe('Fulano');
    expect(url.searchParams.get('texto')).toBe('Olá!');
  });

  it('corta o texto no limite aceito pelo receptor', () => {
    const url = new URL(buildZappConversaUrl('11988887777', { texto: 'a'.repeat(2500) })!);
    expect(url.searchParams.get('texto')!.length).toBe(2000);
  });

  it('omite ref, nome e texto vazios', () => {
    const url = new URL(buildZappConversaUrl('11988887777', { ref: '', nome: '', texto: '' })!);
    expect(url.searchParams.has('ref')).toBe(false);
    expect(url.searchParams.has('nome')).toBe(false);
    expect(url.searchParams.has('texto')).toBe(false);
  });

  it('nunca aponta para o wa.me', () => {
    expect(buildZappConversaUrl('11988887777')).not.toContain('wa.me');
  });
});

describe('buildHelloChamadaUrl', () => {
  it('usa a rota /calls da central do Hello V3', () => {
    expect(buildHelloChamadaUrl('11988887777')).toContain('https://hello-v3.vercel.app/calls?');
  });

  it('manda tel e origem que a allowlist do Hello aceita', () => {
    const url = new URL(buildHelloChamadaUrl('11988887777')!);
    expect(url.searchParams.get('tel')).toBe('5511988887777');
    expect(url.searchParams.get('origem')).toBe('gifts');
  });

  it('leva ref e nome quando informados', () => {
    const url = new URL(buildHelloChamadaUrl('11988887777', { ref: 'c-1', nome: 'Fulano' })!);
    expect(url.searchParams.get('ref')).toBe('c-1');
    expect(url.searchParams.get('nome')).toBe('Fulano');
  });

  it('devolve null quando o telefone esta incompleto', () => {
    expect(buildHelloChamadaUrl('119')).toBeNull();
    expect(buildHelloChamadaUrl(null)).toBeNull();
  });

  it('nunca devolve um tel: direto', () => {
    expect(buildHelloChamadaUrl('11988887777')).not.toContain('tel:5');
  });
});
