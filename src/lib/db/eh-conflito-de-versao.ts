/**
 * Conflito de versao: a linha mudou entre a leitura e a gravacao.
 *
 * O Postgres cria um codigo novo a cada gravacao que perde a corrida e o
 * `serialization_failure` e o classico ? `40001`. A partir da migration
 * 20270103205700 as RPCs de orcamento devolvem `PT409` (o mesmo `40001`
 * reescrito), porque o cliente confundia os dois casos. As duas formas
 * significam a mesma coisa para a tela: "outra pessoa alterou, recarregue".
 */
const CODIGOS_DE_CONFLITO = ['40001', 'PT409'] as const;

function codigoDoErro(erro: unknown): unknown {
  if (typeof erro !== 'object' || erro === null) return undefined;
  return 'code' in erro ? erro.code : undefined;
}

export function ehConflitoDeVersao(erro: unknown): boolean {
  const codigo = codigoDoErro(erro);
  if (typeof codigo !== 'string') return false;
  return CODIGOS_DE_CONFLITO.some((codigoConhecido) => codigoConhecido === codigo);
}
