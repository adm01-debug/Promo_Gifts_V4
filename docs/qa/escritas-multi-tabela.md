# Gravações em mais de uma tabela feitas pelo front

Levantamento de 27/12/2026: chamadas `insert`/`update`/`delete`/`upsert` em `src/` que, numa mesma ação, tocam
duas ou mais tabelas sem transação. Orçamento (`create_quote_transactional`/`update`), decisão de desconto
(`respond_discount_approval_transactional`) e kit (`save_custom_kit_atomic`) já gravam por RPC.

| Prioridade           | Ação                                                            | Onde                                                                                                                         | Se falhar no meio                                                                      |
| -------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Alta** (virar RPC) | copiar regras do grupo para o produto                           | `copyGroupRulesToProduct` em `personalization-manager/usePersonalizationManager.ts` e `personalization/GroupInheritance.tsx` | apaga os componentes e pode não recriar tudo                                           |
| Média                | salvar dado fiscal próprio da variação                          | `saveFiscalOverride` (`hooks/products/useSupplierFiscalData.ts`)                                                             | variação criada sem o vínculo com o fornecedor                                         |
| Média                | duplicar ou restaurar carrinho                                  | `hooks/products/useSellerCarts.helpers.ts`                                                                                   | há compensação no cliente (apaga o carrinho novo); se ela falhar, sobra carrinho vazio |
| Baixa                | remover vídeo do produto                                        | `video-gallery/useProductVideoGallery.ts`                                                                                    | vínculos apagados e vídeo ainda ativo                                                  |
| Baixa                | excluir lista de favoritos                                      | `hooks/favorites/useFavoriteLists.ts`                                                                                        | itens na lixeira e lista vazia                                                         |
| Baixa                | restaurar item de coleção; migrar coleções antigas do navegador | `hooks/collections/useCollections.ts`                                                                                        | item duplicado na lixeira; migração parcial                                            |
| Baixa                | pedir aprovação de desconto                                     | `hooks/quotes/useDiscountApproval.ts`                                                                                        | pedido criado sem linha de histórico                                                   |
| Baixa                | salvar prompt de mockup com nota; comentar orçamento            | `MockupPromptManager.tsx`, `hooks/useQuoteComments.ts`                                                                       | grava sem a nota ou sem a notificação                                                  |

Fora da lista: funções com várias tabelas em ramos diferentes (só uma é gravada por vez), como os vínculos de
marketing de produto e de categoria.
