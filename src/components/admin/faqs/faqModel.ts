/**
 * Regras de negócio das FAQs (`public.product_faqs`).
 * - `answer` é texto puro e obrigatório (vira o texto do schema FAQPage e do bônus de SEO);
 * - escopo `product` exige produto, escopo `category` exige categoria;
 * - `answer_html` não é editado pela tela (evita HTML não sanitizado): o texto puro é o que vale.
 */

export const FAQ_SCOPES = [
  'product',
  'category',
  'general',
  'personalization',
  'shipping',
  'payment',
] as const;
export type FaqScope = (typeof FAQ_SCOPES)[number];

export const FAQ_SCOPE_LABEL: Record<FaqScope, string> = {
  product: 'Produto',
  category: 'Categoria',
  general: 'Geral',
  personalization: 'Personalização',
  shipping: 'Frete',
  payment: 'Pagamento',
};

export function isFaqScope(value: string): value is FaqScope {
  return (FAQ_SCOPES as readonly string[]).includes(value);
}

export interface FaqForm {
  question: string;
  answer: string;
  faq_scope: FaqScope;
  product_id: string;
  product_label: string;
  category_id: string;
  keywords: string;
  display_order: string;
  is_featured: boolean;
  is_active: boolean;
}

export type FaqErrors = Partial<Record<keyof FaqForm, string>>;

export const EMPTY_FAQ_FORM: FaqForm = {
  question: '',
  answer: '',
  faq_scope: 'general',
  product_id: '',
  product_label: '',
  category_id: '',
  keywords: '',
  display_order: '0',
  is_featured: false,
  is_active: true,
};

export function validateFaq(form: FaqForm): FaqErrors {
  const errors: FaqErrors = {};
  if (form.question.trim() === '') errors.question = 'Informe a pergunta.';
  if (form.answer.trim() === '') errors.answer = 'Informe a resposta.';
  if (form.faq_scope === 'product' && form.product_id === '') {
    errors.product_id = 'Escolha o produto desta FAQ.';
  }
  if (form.faq_scope === 'category' && form.category_id === '') {
    errors.category_id = 'Escolha a categoria desta FAQ.';
  }
  const order = Number(form.display_order.trim() === '' ? '0' : form.display_order);
  if (!Number.isInteger(order) || order < 0) {
    errors.display_order = 'A ordem deve ser um número inteiro, a partir de 0.';
  }
  return errors;
}

export function parseKeywords(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k !== ''),
    ),
  ];
}

export interface FaqPayload {
  question: string;
  answer: string;
  faq_scope: FaqScope;
  product_id: string | null;
  category_id: string | null;
  keywords: string[];
  display_order: number;
  is_featured: boolean;
  is_active: boolean;
}

/** Linha enviada ao banco: o vínculo que não pertence ao escopo escolhido é zerado. */
export function toFaqPayload(form: FaqForm): FaqPayload {
  return {
    question: form.question.trim(),
    answer: form.answer.trim(),
    faq_scope: form.faq_scope,
    product_id: form.faq_scope === 'product' ? form.product_id : null,
    category_id: form.faq_scope === 'category' ? form.category_id : null,
    keywords: parseKeywords(form.keywords),
    display_order: Number(form.display_order.trim() === '' ? '0' : form.display_order),
    is_featured: form.is_featured,
    is_active: form.is_active,
  };
}

export interface FaqRow {
  id: string;
  question: string;
  answer: string;
  faq_scope: string;
  product_id: string | null;
  category_id: string | null;
  keywords: string[] | null;
  display_order: number | null;
  is_featured: boolean | null;
  is_active: boolean | null;
}

export function faqToForm(row: FaqRow, productLabel = ''): FaqForm {
  return {
    question: row.question,
    answer: row.answer,
    faq_scope: isFaqScope(row.faq_scope) ? row.faq_scope : 'general',
    product_id: row.product_id ?? '',
    product_label: productLabel,
    category_id: row.category_id ?? '',
    keywords: (row.keywords ?? []).join(', '),
    display_order: String(row.display_order ?? 0),
    is_featured: row.is_featured ?? false,
    is_active: row.is_active ?? true,
  };
}

/** JSON-LD FAQPage (schema.org) a partir das FAQs exibidas; `null` quando não há nenhuma. */
export function buildFaqJsonLd(
  faqs: ReadonlyArray<{ question: string; answer: string }>,
): Record<string, unknown> | null {
  if (faqs.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}
