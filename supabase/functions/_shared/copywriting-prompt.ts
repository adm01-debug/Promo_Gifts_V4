/**
 * Texto de venda de produto: instruções e pedido enviados ao DeepSeek Flash.
 * Usado pela geração de um produto na tela (`word-magic`) e pela automática
 * (`ai-textos-produto`), para as duas escreverem igual.
 */

export const SYSTEM_PROMPT = `Você é um especialista em copywriting B2B para brindes corporativos no Brasil.
Escreva textos em português (pt-BR) que combinam clareza técnica com apelo comercial.
Foco: distribuidores e empresas comprando brindes em quantidade (50–10.000 unidades).
Estilo: direto, profissional, sem clichês, sem superlativos vazios.
REGRA CRÍTICA: retorne APENAS JSON válido, zero markdown, zero texto adicional, zero comentários.`;

export function buildPrompt(ctx: Record<string, unknown>, config: Record<string, unknown>): string {
  const materials   = Array.isArray(ctx.materials)     ? (ctx.materials as string[]).join(', ')     : String(ctx.materials || '');
  const colors      = Array.isArray(ctx.colors)        ? (ctx.colors as string[]).join(', ')        : String(ctx.colors || '');
  const engravingAreas = Array.isArray(ctx.engraving_areas)
    ? (ctx.engraving_areas as string[]).join('; ')
    : String(ctx.engraving_areas || '');
  const certificates = Array.isArray(ctx.certificates) ? (ctx.certificates as string[]).join(', ') : '';

  const personas   = Array.isArray(config.personas)   ? (config.personas as string[]).join(', ')   : 'Marketing, RH, Compras';
  const ocasioes   = Array.isArray(config.ocasioes)   ? (config.ocasioes as string[]).join(', ')   : 'eventos, campanhas, datas comemorativas';
  const ctas       = Array.isArray(config.ctas)       ? (config.ctas as string[])[0]              : 'Solicite um orçamento!';
  const storytelling = typeof config.storytelling_template === 'string' ? config.storytelling_template : '';

  return `Produto do fornecedor:
- Nome: ${ctx.name}
- Descrição original: ${ctx.description || ctx.short_description || ''}
- Materiais: ${materials || 'não informado'}
- Categoria: ${ctx.category_type || ''} > ${ctx.category_subtype || ''}
- Cores disponíveis: ${colors || 'diversas'}
- Fornecedor: ${ctx.supplier_code}
- Gravação: ${ctx.engraving_type || ''} | Áreas: ${engravingAreas}
- Embalagem: ${ctx.packaging_info || ''}
- Qtd. mínima: ${ctx.min_quantity || 1} unidades
- Certificações: ${certificates || 'padrão'}

Público-alvo: ${personas}
Ocasiões ideais: ${ocasioes}
CTA sugerida: ${ctas}
${storytelling ? `Template narrativo: ${storytelling}` : ''}

Gere o JSON abaixo com textos comercialmente otimizados para brindes B2B brasileiros.
IMPORTANTE: ai_description deve ter entre 500 e 900 caracteres, NUNCA ser cortada no meio de uma frase. Finalize sempre com ponto.

{
  "ai_title": "Título comercial impactante (máx 90 chars, sem nº de referência do fornecedor)",
  "ai_description": "Descrição B2B completa com bullets ✅ mostrando benefícios. Entre 500-900 chars. SEMPRE terminar com frase completa.",
  "ai_summary": "Resumo para listagem do catálogo (máx 200 chars, terminar com ponto)"
}`;
}
