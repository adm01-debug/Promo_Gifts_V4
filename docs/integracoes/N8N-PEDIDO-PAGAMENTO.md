# Automações do n8n que tratam pedido e pagamento

Retrato dos workflows **ativos** em 27/12/2026, lidos do n8n (só leitura). Os fluxos não são versionados neste
repositório. O n8n é legado: replicar corrigido nos sistemas novos, não remendar (Bitrix24:
`docs/integracoes/BITRIX24-SUBSTITUICAO.md`).

| Assunto                  | Workflows                                                                                                                                                                             | Disparo         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Orçamento                | Orçamento Comercial; Criar SPA Orçamento Comercial; GIFTS-STORE → Bitrix24 (Orçamento + Gravação)                                                                                     | chamada externa |
| Pedido a fornecedor      | Solicitar Pedido SPOT; Cancelar Pedido SPOT; Solicitar Pedido XBZ via Bitrix24; Cancelar Pedido XBZ via Bitrix24                                                                      | chamada externa |
| Acompanhamento de pedido | Atualizar Status Pedidos SPOT; Aprovação de Pedidos - Sync Automático                                                                                                                 | agendado        |
| Compras                  | Buscar Fornecedores Compras Gravação; Criar SPA COT COMPRAS GRAVAÇÃO; Enviar Mensagem COT Fornecedor Compras; Enviar Mensagem Ordem de Compras Fornecedor                             | chamada externa |
| Expedição e entrega      | Agrupar Pedidos Expedição Saida; Agrupar Pedidos Lalamove - Bitrix24; Cria Order dentro do Lalamove LOG; Cotação Lalamove → Painel de Compras; Artes - Notificar Bitrix24 Novo Pedido | chamada externa |
| Pagamento                | Baixa Pagamento - Comprovante; PIX - Validacao; Enviar Comprovante de Pagamento (Fornecedor e Ordem de Compras); Gerador de comprovante                                               | chamada externa |
| Contas a pagar           | Sync Contas a Pagar → pagamentos_diarios                                                                                                                                              | agendado        |
