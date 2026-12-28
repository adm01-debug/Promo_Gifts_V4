const PRODUCAO = 'doufsxqlfjyuvxuezpln';

/** Teste ao vivo que grava dado chama isto antes: recusa o projeto de produção. */
export function recusarProducao(url: string | undefined): void {
  if (url?.includes(PRODUCAO)) {
    throw new Error(
      'Teste que grava dados não roda contra o projeto de produção. Use um projeto de teste.',
    );
  }
}
