/**
 * Abre a central de chamadas do Hello V3 em vez de `tel:<numero>`.
 *
 * O `tel:` entrega a ligacao ao aparelho de quem clica: sai de um ramal ou
 * celular particular, sem gravacao, sem registro no historico do cliente e sem
 * o resto do time enxergando a chamada.
 *
 * O Hello V3 le estes parametros em
 * `Hello_V3, src/hooks/useDeepLinkTelefone.ts` (a origem precisa estar na
 * allowlist ORIGENS daquele arquivo; `gifts` esta):
 *   /calls?tel=<E.164 sem +>&origem=gifts&ref=<id>&nome=<nome>
 *
 * A central nao disca sozinha: abre a tela da chamada com o contato pronto.
 *
 * `VITE_HELLO_URL` sobrescreve o endereco (homologacao ou dominio proprio).
 */
const HELLO_URL_PADRAO = 'https://hello-v3.vercel.app';

function baseHello(): string {
  const configurado = String(import.meta.env?.VITE_HELLO_URL ?? '').trim();
  let base = configurado || HELLO_URL_PADRAO;
  // Corte de barras sem regex: evita o guard de regex linear do lint.
  while (base.endsWith('/')) base = base.slice(0, -1);
  return base;
}

function normalizaTelefone(telefone?: string | null): string | null {
  const digitos = String(telefone ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  if (digitos.startsWith('55') && digitos.length >= 12) return digitos;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
}

/**
 * Monta a URL da chamada no Hello V3. `null` quando o telefone cadastrado esta
 * incompleto — melhor esconder o botao do que abrir a central sem contato.
 */
export function buildHelloChamadaUrl(
  telefone?: string | null,
  opcoes: { ref?: string; nome?: string } = {},
): string | null {
  const numero = normalizaTelefone(telefone);
  if (!numero) return null;

  const params = new URLSearchParams({ tel: numero, origem: 'gifts' });
  if (opcoes.ref) params.set('ref', opcoes.ref);
  if (opcoes.nome) params.set('nome', opcoes.nome);

  return `${baseHello()}/calls?${params.toString()}`;
}
