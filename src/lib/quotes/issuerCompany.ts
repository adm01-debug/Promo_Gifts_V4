/**
 * Empresa emissora (quem fatura) no rodape da proposta.
 *
 * DD-133 (decisao do dono, 08/12/2026): a Promo tem 3 empresas emissoras; a proposta
 * mostra a que vai faturar, escolhida no orcamento. Sem empresa escolhida a proposta
 * sai SEM CNPJ e sem razao social. Nunca existe CNPJ padrao fixo: o unico caminho para
 * um CNPJ chegar ao rodape e a linha cadastrada em `issuer_companies`.
 */

import { maskCnpj } from '@/utils/masks';

/** Linha de `public.issuer_companies` como o rodape precisa dela. */
export interface IssuerCompanyRow {
  id: string;
  legal_name: string | null;
  trade_name?: string | null;
  cnpj: string | null;
  archived_at?: string | null;
}

/** Empresa emissora no formato do `ProposalTemplateData`. */
export interface ProposalIssuer {
  legalName: string;
  /** 14 caracteres A-Z/0-9, sem mascara. */
  cnpj: string;
}

/** Tira mascara e deixa so os 14 caracteres A-Z/0-9 (aceita o CNPJ alfanumerico). */
export function normalizeIssuerCnpj(value: string | null | undefined): string {
  return (value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** 00.000.000/0000-00 — formata sem validar digito verificador. */
export function formatIssuerCnpj(value: string | null | undefined): string {
  const raw = normalizeIssuerCnpj(value);
  if (raw.length !== 14) return raw;
  return `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5, 8)}/${raw.slice(8, 12)}-${raw.slice(12)}`;
}

/**
 * Converte a linha cadastrada em empresa do rodape. Devolve `null` (rodape sem CNPJ)
 * quando nao ha linha ou quando razao social/CNPJ estao incompletos: nunca mostra
 * metade da identificacao. Empresa arquivada continua valendo para orcamentos que ja
 * a escolheram (so some da lista de escolha).
 */
export function toProposalIssuer(row: IssuerCompanyRow | null | undefined): ProposalIssuer | null {
  if (!row) return null;
  const legalName = (row.legal_name ?? '').trim();
  const cnpj = normalizeIssuerCnpj(row.cnpj);
  if (!legalName || cnpj.length !== 14) return null;
  return { legalName, cnpj };
}

/** Texto do rodape ("Razao Social — CNPJ 00.000.000/0000-00") ou `null` sem empresa. */
export function issuerFooterText(issuer: ProposalIssuer | null | undefined): string | null {
  if (!issuer) return null;
  return `${issuer.legalName} — CNPJ ${maskCnpj(issuer.cnpj)}`;
}
