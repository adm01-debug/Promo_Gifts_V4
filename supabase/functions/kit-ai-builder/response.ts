/**
 * Contrato da resposta da `kit-ai-builder`: modelo HÍBRIDO, registrado aqui.
 *
 * A IA devolve só a intenção (tipo, palavras-chave, faixa e textos). Os
 * candidatos (IDs), preços, estoque e encaixe saem do catálogo, no cliente
 * (`src/lib/kit-builder/ai-composition.ts`). O modelo não recebe o catálogo e
 * nenhum ID ou preço vem dele.
 *
 * Exemplo de resposta: `fixtures/response.v2.json`. Mudou o formato, suba a
 * versão e o exemplo juntos.
 */
export const KIT_AI_RESPONSE_CONTRACT_VERSION = 2;

export function buildKitAiResponse<T>(suggestion: T) {
  return {
    contract_version: KIT_AI_RESPONSE_CONTRACT_VERSION,
    candidate_resolution: 'client_catalog',
    /** Parcelas do preço por kit; o que está em `not_included` é cotado à parte. */
    price_scope: { included: ['caixa', 'itens'], not_included: ['gravacao', 'frete'] },
    suggestion,
  };
}
