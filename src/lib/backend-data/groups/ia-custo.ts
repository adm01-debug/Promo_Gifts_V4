import type { BackendDataTable } from '../types';

/**
 * Tabelas de IA, custo e voz.
 *
 * Nenhuma tinha tela. `ai_usage_logs` é a que mais pesa: guarda custo em dólar,
 * tokens, duração e a mensagem de erro de cada chamada de IA. Era o único lugar
 * onde dava para ver que as chamadas estavam falhando — e ninguém via.
 *
 * Ficaram de fora de propósito: `ai_enrichment_queue` (8014 linhas), a única do
 * grupo sem SELECT para `authenticated`, que a tela não conseguiria ler; e
 * `ai_routing_decisions` e `dashboard_insights_cache`, que já estão registradas
 * em outros grupos.
 */
const tabelas: BackendDataTable[] = [
  {
    tabela: 'ai_usage_logs',
    titulo: 'Chamadas de IA: custo e erro',
    descricao:
      'Cada chamada de IA com função, modelo, tokens, custo em dólar e o erro, quando falha.',
    grupo: 'ia-custo',
    ordenarPor: 'created_at',
    decrescente: true,
  },
  {
    tabela: 'ai_usage_events',
    titulo: 'Eventos de uso de IA',
    descricao: 'Trilha de eventos de uso de IA, usada para cobrança e limite por usuário.',
    grupo: 'ia-custo',
    ordenarPor: 'created_at',
    decrescente: true,
  },
  {
    tabela: 'ai_usage_quotas',
    titulo: 'Cotas de IA',
    descricao: 'Quanto de IA cada papel ou usuário pode gastar no período.',
    grupo: 'ia-custo',
  },
  {
    tabela: 'ai_providers',
    titulo: 'Provedores de IA',
    descricao: 'Provedores de IA cadastrados e se estão ligados.',
    grupo: 'ia-custo',
  },
  {
    tabela: 'ai_models',
    titulo: 'Modelos de IA',
    descricao: 'Modelos disponíveis por provedor, com preço por token quando cadastrado.',
    grupo: 'ia-custo',
  },
  {
    tabela: 'ai_function_routing',
    titulo: 'Roteamento por função',
    descricao: 'Qual modelo cada função de IA usa, e qual é o modelo de reserva.',
    grupo: 'ia-custo',
  },
  {
    tabela: 'product_ai_content',
    titulo: 'Conteúdo de produto gerado por IA',
    descricao: 'Texto de produto gerado por IA, por produto e por campo.',
    grupo: 'ia-custo',
  },
  {
    tabela: 'voice_command_logs',
    titulo: 'Comandos de voz',
    descricao: 'Cada comando de voz com o que foi dito, a resposta, a duração e se funcionou.',
    grupo: 'ia-custo',
    ordenarPor: 'created_at',
    decrescente: true,
  },
  {
    tabela: 'expert_conversations',
    titulo: 'Conversas com o especialista',
    descricao: 'Conversas abertas no assistente especialista.',
    grupo: 'ia-custo',
    ordenarPor: 'created_at',
    decrescente: true,
  },
  {
    tabela: 'expert_messages',
    titulo: 'Mensagens do especialista',
    descricao: 'Mensagens trocadas dentro de cada conversa do especialista.',
    grupo: 'ia-custo',
    ordenarPor: 'created_at',
    decrescente: true,
  },
  {
    tabela: 'magic_up_generations',
    titulo: 'Gerações do Magic Up',
    descricao: 'Peças geradas pelo Magic Up, com o pedido e o resultado.',
    grupo: 'ia-custo',
    ordenarPor: 'created_at',
    decrescente: true,
  },
];

export default tabelas;
