import { describe, expect, it } from 'vitest';
import {
  formatIssuerCnpj,
  issuerFooterText,
  normalizeIssuerCnpj,
  toProposalIssuer,
  type IssuerCompanyRow,
} from '../issuerCompany';

// Dados de teste (não são empresas reais da Promo).
const ROW: IssuerCompanyRow = {
  id: 'i-1',
  legal_name: 'Empresa Teste Ltda',
  cnpj: '12345678000195',
};

describe('DD-133 — empresa emissora no rodapé da proposta', () => {
  it('normaliza máscara e aceita CNPJ alfanumérico', () => {
    expect(normalizeIssuerCnpj('12.345.678/0001-95')).toBe('12345678000195');
    expect(normalizeIssuerCnpj('12.abc.345/01de-35')).toBe('12ABC34501DE35');
    expect(normalizeIssuerCnpj(null)).toBe('');
  });

  it('formata 14 caracteres como 00.000.000/0000-00 e não inventa máscara em valor incompleto', () => {
    expect(formatIssuerCnpj('12345678000195')).toBe('12.345.678/0001-95');
    expect(formatIssuerCnpj('12ABC34501DE35')).toBe('12.ABC.345/01DE-35');
    expect(formatIssuerCnpj('1234')).toBe('1234');
  });

  it('com empresa cadastrada: devolve razão social e CNPJ', () => {
    expect(toProposalIssuer({ ...ROW, legal_name: '  Empresa Teste Ltda ' })).toEqual({
      legalName: 'Empresa Teste Ltda',
      cnpj: '12345678000195',
    });
  });

  it('sem empresa escolhida: nada (rodapé sem CNPJ e sem razão social)', () => {
    expect(toProposalIssuer(null)).toBeNull();
    expect(toProposalIssuer(undefined)).toBeNull();
    expect(issuerFooterText(null)).toBeNull();
    expect(issuerFooterText(undefined)).toBeNull();
  });

  it('cadastro incompleto não mostra metade da identificação', () => {
    expect(toProposalIssuer({ ...ROW, legal_name: '   ' })).toBeNull();
    expect(toProposalIssuer({ ...ROW, legal_name: null })).toBeNull();
    expect(toProposalIssuer({ ...ROW, cnpj: '123' })).toBeNull();
    expect(toProposalIssuer({ ...ROW, cnpj: null })).toBeNull();
  });

  it('empresa arquivada continua valendo para orçamento que já a escolheu', () => {
    expect(toProposalIssuer({ ...ROW, archived_at: '2026-12-01T00:00:00Z' })).not.toBeNull();
  });

  it('texto do rodapé traz razão social e CNPJ formatado', () => {
    const issuer = toProposalIssuer(ROW);
    expect(issuerFooterText(issuer)).toBe('Empresa Teste Ltda — CNPJ 12.345.678/0001-95');
  });
});
