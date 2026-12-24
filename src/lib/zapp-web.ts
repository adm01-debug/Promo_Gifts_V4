/**
 * Abre a conversa de WhatsApp no Zapp Web V2 em vez do `wa.me`.
 *
 * O `wa.me` abre o WhatsApp pessoal de quem clica: a conversa sai de um celular
 * particular, nao entra na caixa de entrada da empresa, o resto do time nao ve
 * o historico e nada fica ligado ao cliente.
 *
 * O Zapp Web V2 le estes parametros em
 * `Zapp_Web_V2, src/hooks/system/useDeepLinkTelefone.ts`:
 *   ?view=inbox&telefone=<E.164 sem +>&origem=gifts&ref=<id>&texto=<mensagem>
 *
 * `VITE_ZAPP_URL` sobrescreve o endereco (homologacao ou dominio proprio).
 */
const ZAPP_URL_PADRAO = 'https://app.zappweb.app.br';

/** Limite de `texto` aceito pelo receptor (TEXTO_MAX no Zapp Web V2). */
const TEXTO_MAX = 2000;

function baseZapp(): string {
  const configurado = String(import.meta.env?.VITE_ZAPP_URL ?? '').trim();
  let base = configurado || ZAPP_URL_PADRAO;
  // Corte de barras sem regex: evita o guard de regex linear do lint.
  while (base.endsWith('/')) base = base.slice(0, -1);
  return base;
}

/**
 * Normaliza para E.164 brasileiro sem `+`. Devolve `null` quando o numero
 * cadastrado esta incompleto — melhor avisar do que abrir link errado.
 */
function normalizaTelefone(telefone?: string | null): string | null {
  const digitos = String(telefone ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  if (digitos.startsWith('55') && digitos.length >= 12) return digitos;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
}

/**
 * Monta a URL da conversa no Zapp Web V2. `null` quando nao ha telefone
 * utilizavel: o Zapp precisa de um numero, nao sabe "escolher o destinatario".
 */
export function buildZappConversaUrl(
  telefone?: string | null,
  opcoes: { texto?: string; ref?: string; nome?: string } = {},
): string | null {
  const numero = normalizaTelefone(telefone);
  if (!numero) return null;

  const params = new URLSearchParams({ view: 'inbox', telefone: numero, origem: 'gifts' });
  if (opcoes.ref) params.set('ref', opcoes.ref);
  if (opcoes.nome) params.set('nome', opcoes.nome);
  if (opcoes.texto) params.set('texto', opcoes.texto.slice(0, TEXTO_MAX));

  return `${baseZapp()}/?${params.toString()}`;
}
