/**
 * Retorna somente os caracteres do CNPJ (A-Z e 0-9), em maiúsculas, limitado
 * a 14 posições.
 *
 * Desde jul/2026 a Receita emite CNPJ alfanumérico: as 12 primeiras posições
 * podem ter letras, só os 2 DVs continuam numéricos. Guardar 14 caracteres
 * (e não 14 dígitos) é o que mantém o documento do cliente intacto.
 *
 * SSOT para "como armazenar" um CNPJ no formulário/estado: `normalizeCnpj`.
 * O valor renderizado em inputs/labels DEVE passar por `maskCnpj` na hora
 * do render — o estado permanece cru (`^[0-9A-Z]{0,14}$`).
 */
export function normalizeCnpj(value: string | null | undefined): string {
  return (
    (value ?? '')
      .toUpperCase()
      // Rótulo textual ("CNPJ: ", "CNPJ  ") não faz parte do documento. Exige
      // separador logo após o rótulo: um CNPJ alfanumérico legítimo que comece
      // com as letras CNPJ não tem separador na 5ª posição.
      .replace(/^CNPJ[\s.:/-]+/, '')
      .replace(/[^0-9A-Z]/g, '')
      .slice(0, 14)
  );
}

/**
 * True quando o valor está no formato canônico: 14 caracteres sem máscara,
 * com as 12 primeiras posições em `[0-9A-Z]` e os 2 DVs numéricos.
 * Não calcula os DVs — para isso use `validateCnpj`.
 *
 * Os DVs numéricos são o que impede texto livre (ex.: "Peças automotivas")
 * de ser confundido com documento agora que letras são válidas.
 */
export function isNormalizedCnpj(value: string | null | undefined): boolean {
  return /^[0-9A-Z]{12}[0-9]{2}$/.test(value ?? '');
}

export function maskCnpj(value: string | null | undefined): string {
  const chars = normalizeCnpj(value);
  return chars
    .replace(/^([0-9A-Z]{2})([0-9A-Z])/, '$1.$2')
    .replace(/^([0-9A-Z]{2})\.([0-9A-Z]{3})([0-9A-Z])/, '$1.$2.$3')
    .replace(/\.([0-9A-Z]{3})([0-9A-Z])/, '.$1/$2')
    .replace(/([0-9A-Z]{4})([0-9A-Z])/, '$1-$2');
}

export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 10) {
    return digits.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  }
  return digits.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}

/**
 * Valor de cada caractere no cálculo do DV: código ASCII - 48.
 * É a regra da Nota Técnica COCAD/SUARA nº 49/2024 (`'0'`=0 … `'9'`=9,
 * `'A'`=17 … `'Z'`=41) e mantém o CNPJ numérico antigo idêntico ao de antes.
 */
const cnpjCharValue = (char: string): number => char.charCodeAt(0) - 48;

export function validateCnpj(value: string): boolean {
  const chars = normalizeCnpj(value);
  if (chars.length !== 14) return false;
  if (/^([0-9A-Z])\1{13}$/.test(chars)) return false;
  // Os 2 DVs continuam numéricos; letra ali é erro de digitação.
  if (!/^[0-9]{2}$/.test(chars.slice(12))) return false;

  const calc = (slice: string, weights: number[]) =>
    weights.reduce((sum, w, i) => sum + cnpjCharValue(slice[i]) * w, 0);

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let remainder = calc(chars, w1) % 11;
  const d1 = remainder < 2 ? 0 : 11 - remainder;
  if (parseInt(chars[12], 10) !== d1) return false;

  remainder = calc(chars, w2) % 11;
  const d2 = remainder < 2 ? 0 : 11 - remainder;
  return parseInt(chars[13], 10) === d2;
}

export function maskCep(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.replace(/^(\d{5})(\d)/, '$1-$2');
}

// ─────────────────────────────────────────────────────────────────────────
// CPF / CEP / Telefone BR — mesmos contratos do CNPJ acima:
// normalize* guarda dígitos crus, isNormalized* checa formato, validate*
// confere dígitos verificadores (CPF) ou plausibilidade (CEP/telefone).
// ─────────────────────────────────────────────────────────────────────────

export function normalizeCpf(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '').slice(0, 11);
}

export function isNormalizedCpf(value: string | null | undefined): boolean {
  return /^\d{11}$/.test(value ?? '');
}

export function maskCpf(value: string | null | undefined): string {
  const digits = normalizeCpf(value);
  return digits
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export function validateCpf(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(digits.charAt(i)) * (10 - i);
  let d = (sum * 10) % 11;
  if (d === 10) d = 0;
  if (parseInt(digits.charAt(9)) !== d) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(digits.charAt(i)) * (11 - i);
  d = (sum * 10) % 11;
  if (d === 10) d = 0;
  return parseInt(digits.charAt(10)) === d;
}

export function normalizeCep(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '').slice(0, 8);
}

export function isNormalizedCep(value: string | null | undefined): boolean {
  return /^\d{8}$/.test(value ?? '');
}

/**
 * CEP BR não tem dígito verificador — valida formato (8 dígitos, não tudo
 * igual, não todo zero). Para garantir existência real use uma API de CEP.
 */
export function validateCep(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 8) return false;
  if (/^(\d)\1{7}$/.test(digits)) return false;
  return true;
}

export function normalizePhoneBr(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '').slice(0, 11);
}

export function isNormalizedPhoneBr(value: string | null | undefined): boolean {
  return /^\d{10,11}$/.test(value ?? '');
}

/**
 * Telefone BR: 10 dígitos (fixo, começa 2-5) ou 11 dígitos (móvel, 9 na
 * 3ª posição). DDD válido = 11–99 (0X é inexistente).
 */
export function validatePhoneBr(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 10 && digits.length !== 11) return false;
  const ddd = parseInt(digits.slice(0, 2), 10);
  if (ddd < 11 || ddd > 99) return false;
  if (/^(\d)\1{9,10}$/.test(digits)) return false;
  if (digits.length === 11 && digits[2] !== '9') return false;
  if (digits.length === 10 && !/^[2-5]/.test(digits.slice(2))) return false;
  return true;
}

export const ESTADOS_BR = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;
