import type { BackendDataTable } from '../types';

const tabelas: BackendDataTable[] = [
  {
    tabela: 'mcp_access_violations',
    titulo: 'Violações de acesso MCP',
    descricao: 'Tentativas de acesso por MCP que foram barradas.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'ops_grant_audit',
    titulo: 'Auditoria de permissões',
    descricao: 'Mudanças de permissão em tabelas e funções do banco.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'audit_log_gravacao',
    titulo: 'Auditoria de gravação',
    descricao: 'Alterações nas tabelas de preço e técnicas de gravação.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'edge_rate_limits',
    titulo: 'Limites de taxa (edge)',
    descricao: 'Contadores de limite de requisições nas funções de borda.',
    grupo: 'seguranca-auditoria',
  },
  {
    tabela: 'e2e_cleanup_audit',
    titulo: 'Limpeza de testes E2E',
    descricao: 'Registro das limpezas de dados criados por testes automatizados.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'e2e_cleanup_rate_limit',
    titulo: 'Limite da limpeza E2E',
    descricao: 'Controle de frequência da limpeza de testes.',
    grupo: 'seguranca-auditoria',
  },
  {
    tabela: 'schema_drift_log',
    titulo: 'Desvios de schema',
    descricao: 'Diferenças detectadas entre o schema esperado e o real.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'schema_drift_allowlist',
    titulo: 'Desvios permitidos',
    descricao: 'Desvios de schema aceitos de propósito.',
    grupo: 'seguranca-auditoria',
  },
  {
    tabela: 'schema_signature_baseline',
    titulo: 'Assinatura de schema (base)',
    descricao: 'Assinatura de referência de cada objeto do schema.',
    grupo: 'seguranca-auditoria',
  },
  {
    tabela: 'schema_signature_drift_log',
    titulo: 'Desvios de assinatura',
    descricao: 'Objetos cuja assinatura mudou em relação à base.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'schema_signature_drift_allowlist',
    titulo: 'Desvios de assinatura permitidos',
    descricao: 'Mudanças de assinatura aceitas de propósito.',
    grupo: 'seguranca-auditoria',
  },
  {
    tabela: 'smoke_test_runs',
    titulo: 'Testes de fumaça',
    descricao: 'Resultado de cada rodada de testes de fumaça do sistema.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'db_connection_snapshots',
    titulo: 'Fotos de conexões do banco',
    descricao: 'Fotografia periódica das conexões abertas no banco.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'webhook_dispatcher_log',
    titulo: 'Disparos de webhook',
    descricao: 'Registro de cada webhook disparado e seu resultado.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'ai_routing_decisions',
    titulo: 'Decisões de roteamento de IA',
    descricao: 'Qual modelo de IA foi escolhido para cada chamada e por quê.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
  {
    tabela: 'analytics_events',
    titulo: 'Eventos de análise',
    descricao: 'Eventos de uso registrados pela aplicação.',
    grupo: 'seguranca-auditoria',
    decrescente: true,
  },
];

export default tabelas;
