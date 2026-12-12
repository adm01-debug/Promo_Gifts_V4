/**
 * cartCompanyCnpj — SSOT para resolver o rótulo exibido abaixo do nome da
 * empresa no popover "Meus Carrinhos".
 *
 * Regras (na ordem):
 *   1. Se o CRM (mapa `cnpjByCompanyId`) tiver um CNPJ para o `company_id`,
 *      usa esse CNPJ (com máscara).
 *   2. Senão, se `company_location` for um CNPJ cru (14 dígitos), usa esse
 *      valor com máscara.
 *   3. Senão, usa `company_location` como está (fallback ramo de atividade).
 *   4. Se nada disponível, retorna `null` — o consumidor deve suprimir o texto.
 *
 * Extraído de `CartHeaderButton.tsx` para permitir testes unitários exaustivos
 * sem carregar o componente todo (context, router, react-query, etc.).
 */
import { isNormalizedCnpj, maskCnpj, normalizeCnpj } from '@/utils/masks';

/** Rótulo que registros legados gravam antes do número ("CNPJ: 11.222..."). */
const ROTULO_CNPJ = /^\s*CNPJ\s*[:-]?\s*/i;

/**
 * Campo do CRM que já deveria conter um CNPJ: mantém a tolerância do SSOT
 * (`normalizeCnpj` corta em 14), só tira antes o rótulo legado — que desde o
 * CNPJ alfanumérico (IN RFB 2229) era absorvido como conteúdo e transformava
 * "CNPJ: 38.457.038/0001-60" em `CN.PJ3.845/7038-00`.
 */
function cnpjDoCrm(value: string | null | undefined): string | null {
  const digitos = normalizeCnpj((value ?? '').replace(ROTULO_CNPJ, ''));
  return isNormalizedCnpj(digitos) ? digitos : null;
}

/**
 * `company_location` é texto livre: guarda CNPJ nos carrinhos novos e ramo de
 * atividade nos legados. Com letras valendo como conteúdo, qualquer nome de 14
 * caracteres passava por CNPJ — "Peças Auto Motiva" aparecia como
 * `PE.ASA.UTO/MOTI-VA` em fonte monoespaçada, como se fosse o documento.
 *
 * Aqui a régua é a da própria IN: todo o conteúdo alfanumérico tem de caber em
 * 14 caracteres (sem truncar) e os dois últimos, os DVs, são sempre numéricos.
 */
function cnpjDeTextoLivre(value: string | null | undefined): string | null {
  const semRotulo = (value ?? '').replace(ROTULO_CNPJ, '');
  const conteudo = semRotulo.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return /^[0-9A-Z]{12}[0-9]{2}$/.test(conteudo) ? conteudo : null;
}

export interface CartCompanyCnpjInput {
  company_id: string;
  company_location: string | null;
}

export interface CartCompanyCnpjDisplay {
  /** Texto pronto para renderizar (já mascarado quando é CNPJ) ou null. */
  display: string | null;
  /** true quando o texto renderizado veio de um CNPJ (aciona `font-mono`). */
  isCnpj: boolean;
}

/**
 * Aceita string livre (com pontuação) no mapa; normaliza antes de comparar.
 * Retorno sem alocações desnecessárias — usado dentro de render.
 */
export function resolveCartCompanyCnpj(
  cart: CartCompanyCnpjInput,
  cnpjByCompanyId: ReadonlyMap<string, string | null | undefined>,
): CartCompanyCnpjDisplay {
  // 1) Lookup via CRM (fonte preferida — sempre atualizada)
  const crmDigits = cnpjDoCrm(cnpjByCompanyId.get(cart.company_id));
  if (crmDigits) {
    return { display: maskCnpj(crmDigits), isCnpj: true };
  }

  // 2) `company_location` armazenou CNPJ (carrinhos novos)
  const locDigits = cnpjDeTextoLivre(cart.company_location);
  if (locDigits) {
    return { display: maskCnpj(locDigits), isCnpj: true };
  }

  // 3) Fallback: ramo de atividade (carrinhos legados)
  const raw = (cart.company_location ?? '').trim();
  if (raw) return { display: raw, isCnpj: false };

  // 4) Nada para exibir
  return { display: null, isCnpj: false };
}
