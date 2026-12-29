#!/usr/bin/env node
/**
 * check-contratos — o registro central de contratos de evento esta coerente.
 *
 * Reprova (saida 1) quando:
 *   - um tipo esta em `contratos/registro.json` e nao tem esquema no disco
 *     (`tipo_sem_schema <tipo>`);
 *   - existe esquema em `contratos/eventos/` que ninguem registrou
 *     (`schema_sem_registro <tipo>`);
 *   - o esquema nao e JSON valido, nao declara `type`, pede `required` de campo
 *     que nao esta em `properties`, ou usa palavra de JSON Schema fora do
 *     subconjunto que `edge/_shared/promo-tarefas/contrato.ts` realmente
 *     entende (`keyword_nao_suportada`) — assim nenhum esquema promete algo que
 *     o validador ignora;
 *   - quebra a compatibilidade DENTRO da mesma versao: campo obrigatorio novo,
 *     ou propriedade/valor de enum que desapareceu, em relacao a
 *     `contratos/compat.lock.json` (quem muda assim sobe a versao);
 *   - o pacote `edge/_shared/promo-tarefas/contratos.gerado.ts` esta velho em
 *     relacao a `contratos/` (a edge nao le disco; ela usa esse pacote);
 *   - uma versao marcada `descontinuado` nao diz quando sai nem por qual versao
 *     registrada e trocada (`descontinuado_invalido`): versao maior do mesmo tipo
 *     ou, com `substituto_tipo`, versao de OUTRO tipo que cobre o mesmo fato. A
 *     versao descontinuada continua aceita: so os receptores avisam (versionamento.ts);
 *   - aviso com `publicador_unico` cujo `dono` diz outro sistema, ou mais de um
 *     (`publicador_unico_divergente`);
 *   - contrato sem exemplo valido e invalido em `contratos/exemplos/` que nao
 *     esteja na lista (que so encolhe) `sem-exemplo.json`. Quem confere o exemplo
 *     contra o esquema e `scripts/exemplos-contrato.test.mjs`.
 *
 * Uso:
 *   node scripts/check-contratos.mjs              # confere
 *   node scripts/check-contratos.mjs --gravar      # regrava o pacote gerado
 *   node scripts/check-contratos.mjs --gravar-lock # aceita a mudanca de contrato na trava
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEYWORDS_SUPORTADAS = new Set([
  '$schema', '$id', 'title', 'description',
  'type', 'required', 'properties', 'additionalProperties',
  'items', 'minItems', 'enum', 'minLength', 'minimum', 'format',
]);
const FORMATOS_SUPORTADOS = new Set(['uuid', 'date-time', 'date']);
const TIPOS_JSON = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);
const NOME_TIPO = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/;
const NOME_ID = /^[a-z][a-z0-9]*(_[a-z0-9]+)*_id$/;

/** Anda o esquema e devolve problemas + a impressao digital de compatibilidade. */
function andarEsquema(esquema, caminho, problemas, digital) {
  if (typeof esquema !== 'object' || esquema === null || Array.isArray(esquema)) {
    problemas.push(`${caminho}: esquema tem de ser objeto`);
    return;
  }
  for (const palavra of Object.keys(esquema)) {
    if (!KEYWORDS_SUPORTADAS.has(palavra)) {
      problemas.push(`${caminho}: keyword_nao_suportada ${palavra}`);
    }
  }
  if (esquema.type === undefined) problemas.push(`${caminho}: sem 'type'`);
  const tipos = esquema.type === undefined ? [] : [].concat(esquema.type);
  for (const t of tipos) if (!TIPOS_JSON.has(t)) problemas.push(`${caminho}: type invalido '${t}'`);
  if (esquema.format !== undefined && !FORMATOS_SUPORTADOS.has(esquema.format)) {
    problemas.push(`${caminho}: format nao conferido '${esquema.format}'`);
  }
  if (esquema.enum !== undefined) {
    if (!Array.isArray(esquema.enum) || esquema.enum.length === 0) problemas.push(`${caminho}: enum vazio`);
    else digital.enums[caminho] = [...esquema.enum].map(String).sort();
  }

  const props = esquema.properties;
  if (props !== undefined && (typeof props !== 'object' || props === null)) {
    problemas.push(`${caminho}: properties tem de ser objeto`);
    return;
  }
  const obrigatorios = esquema.required ?? [];
  if (!Array.isArray(obrigatorios)) {
    problemas.push(`${caminho}: required tem de ser lista`);
  } else {
    for (const nome of obrigatorios) {
      if (!props || !(nome in props)) problemas.push(`${caminho}: required '${nome}' sem properties`);
      digital.obrigatorios.push(`${caminho}.${nome}`);
    }
  }
  for (const [nome, sub] of Object.entries(props ?? {})) {
    digital.propriedades.push(`${caminho}.${nome}`);
    andarEsquema(sub, `${caminho}.${nome}`, problemas, digital);
  }
  if (esquema.items !== undefined) andarEsquema(esquema.items, `${caminho}[]`, problemas, digital);
}

function digitalVazia() {
  return { obrigatorios: [], propriedades: [], enums: {} };
}

function ordenar(d) {
  return {
    obrigatorios: [...d.obrigatorios].sort(),
    propriedades: [...d.propriedades].sort(),
    enums: Object.fromEntries(Object.entries(d.enums).sort(([a], [b]) => a.localeCompare(b))),
  };
}

const CAMPO_DE_CHAVE = /^(?:[a-z][a-z0-9_]*|\{[a-z][a-z0-9_]*\})+$/;

/** null quando o formato de chave_negocio esta bom; o motivo quando nao. */
function motivoDoFormatoDeChave(formato) {
  if (typeof formato !== 'string' || !formato || formato !== formato.trim()) return 'vazio_ou_com_espaco';
  const campos = formato.split(':');
  if (campos.length < 2) return 'sem_dois_campos';
  for (const campo of campos) {
    if (!CAMPO_DE_CHAVE.test(campo)) return `campo_invalido:${campo || '(vazio)'}`;
  }
  if (!formato.includes('{')) return 'sem_placeholder';
  return null;
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;
function dataValida(texto) {
  return typeof texto === 'string' && DATA.test(texto) && !Number.isNaN(Date.parse(`${texto}T00:00:00Z`)) &&
    new Date(`${texto}T00:00:00Z`).toISOString().slice(0, 10) === texto;
}

/** Por que a marca `descontinuado` de um evento nao serve (ou null se serve). */
function motivoDaDescontinuacao(e, vistos) {
  const d = e.descontinuado;
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return 'tem de ser objeto { desde, remover_apos, substituto }';
  const sobra = Object.keys(d).filter((k) => !['desde', 'remover_apos', 'substituto', 'substituto_tipo'].includes(k));
  if (sobra.length) return `campo desconhecido '${sobra[0]}'`;
  if (!dataValida(d.desde)) return "'desde' tem de ser data AAAA-MM-DD";
  if (!dataValida(d.remover_apos)) return "'remover_apos' tem de ser data AAAA-MM-DD";
  if (d.remover_apos <= d.desde) return "'remover_apos' tem de ser depois de 'desde'";
  if (d.substituto_tipo !== undefined) {
    if (typeof d.substituto_tipo !== 'string' || d.substituto_tipo === e.tipo) return "'substituto_tipo' tem de ser outro tipo";
    if (!vistos.has(`${d.substituto_tipo}@${d.substituto}`)) return `substituto ${d.substituto_tipo} v${d.substituto} nao esta registrado`;
    return null;
  }
  if (!Number.isInteger(d.substituto) || d.substituto <= e.versao) return "'substituto' tem de ser versao maior que a descontinuada";
  if (!vistos.has(`${e.tipo}@${d.substituto}`)) return `substituto v${d.substituto} nao esta registrado`;
  return null;
}

function gerarPacote(registro, esquemas) {
  const linhas = [
    '// GERADO por scripts/check-contratos.mjs. Nao edite a mao:',
    '// `node scripts/check-contratos.mjs` reprova a PR se este arquivo estiver velho.',
    '// Fonte: contratos/registro.json + contratos/eventos/<tipo>/v<n>.json',
    '',
    'export interface EventoRegistrado {',
    '  tipo: string;',
    '  versao: number;',
    '  evento_matriz: number;',
    '  dono: string;',
    '  /** Só este sistema publica: dois publicadores dariam duas tarefas. Ver check-publicador.mjs. */',
    '  publicador_unico?: string;',
    '  /** Dá poder a alguém: só entra com a chave própria de quem publica. Ver remetente.ts. */',
    '  so_identificado?: boolean;',
    '  destinos: string[];',
    '  /** Formato da chave de negocio do publish (E015). Ver chaveNegocio.ts. */',
    '  chave_negocio?: string;',
    '  schema: string;',
    '  /** Versao ainda aceita, com data para sair. Ver versionamento.ts. */',
    '  descontinuado?: Descontinuacao;',
    '}',
    '',
    'export interface Descontinuacao {',
    '  /** AAAA-MM-DD: desde quando os receptores avisam (cabecalho Deprecation). */',
    '  desde: string;',
    '  /** AAAA-MM-DD: data prometida para a saida (cabecalho Sunset). */',
    '  remover_apos: string;',
    '  /** Versao que substitui esta: do mesmo tipo ou, com `substituto_tipo`, do outro. */',
    '  substituto: number;',
    '  /** Outro tipo que passou a cobrir o mesmo fato (ex.: pedido.criado -> pedido.formalizado). */',
    '  substituto_tipo?: string;',
    '}',
    '',
    'export interface Registro {',
    '  versao_registro: number;',
    '  /** Nome curto de cada sistema (PROMO_EVENTOS_DE_<NOME>) e o repositório dele. Ver remetente.ts. */',
    '  sistemas?: Record<string, string>;',
    '  atualizado_em: string;',
    '  eventos: EventoRegistrado[];',
    '}',
    '',
    `export const REGISTRO: Registro = ${JSON.stringify(registro, null, 2)};`,
    '',
    'export const ESQUEMAS: Record<string, Record<string, unknown>> = {',
  ];
  for (const chave of Object.keys(esquemas).sort()) {
    linhas.push(`  ${JSON.stringify(chave)}: ${JSON.stringify(esquemas[chave])},`);
  }
  linhas.push('};', '');
  return linhas.join('\n');
}

export function verificar(raiz) {
  const problemas = [];
  const dirContratos = path.join(raiz, 'contratos');
  const caminhoRegistro = path.join(dirContratos, 'registro.json');
  if (!fs.existsSync(caminhoRegistro)) return { problemas: ['contratos/registro.json nao existe'], tipos: 0 };

  let registro;
  try {
    registro = JSON.parse(fs.readFileSync(caminhoRegistro, 'utf8'));
  } catch (erro) {
    return { problemas: [`contratos/registro.json invalido: ${erro.message}`], tipos: 0 };
  }

  const esquemas = {};
  const digitais = {};
  const vistos = new Set();
  for (const e of registro.eventos ?? []) {
    const chave = `${e.tipo}@${e.versao}`;
    if (vistos.has(chave)) problemas.push(`registro_duplicado ${chave}`);
    vistos.add(chave);
    if (!NOME_TIPO.test(e.tipo ?? '')) problemas.push(`tipo_invalido ${e.tipo} (use dominio.fato)`);
    if (typeof e.versao !== 'number') problemas.push(`versao_invalida ${e.tipo}`);
    if (!e.dono) problemas.push(`sem_dono ${e.tipo}`);
    // Aviso de um publicador só (0.23.3): o dono escrito tem de ser ele, e mais ninguém.
    // Quem confere o código dos sistemas é o scripts/check-publicador.mjs.
    if (e.publicador_unico !== undefined && e.dono !== e.publicador_unico) {
      problemas.push(`publicador_unico_divergente ${e.tipo}: dono "${e.dono}", publicador "${e.publicador_unico}"`);
    }
    if (!Array.isArray(e.destinos) || e.destinos.length === 0) problemas.push(`sem_destinos ${e.tipo}`);
    // Formato da chave de negocio (E015): opcional, mas se declarado tem de ser
    // legivel por edge/_shared/promo-tarefas/chaveNegocio.ts (campos separados por
    // ':', cada um feito de literais [a-z_] e placeholders {nome}, com ao menos um
    // placeholder e dois campos). chaveNegocio.test.ts confere o outro lado.
    if (e.chave_negocio !== undefined) {
      const motivo = motivoDoFormatoDeChave(e.chave_negocio);
      if (motivo) problemas.push(`chave_negocio_invalida ${e.tipo}: ${motivo}`);
    }

    const esperado = `contratos/eventos/${e.tipo}/v${e.versao}.json`;
    if (e.schema !== esperado) problemas.push(`schema_fora_do_padrao ${e.tipo} (esperava ${esperado})`);
    const abs = path.join(raiz, esperado);
    if (!fs.existsSync(abs)) { problemas.push(`tipo_sem_schema ${e.tipo}`); continue; }

    let esquema;
    try {
      esquema = JSON.parse(fs.readFileSync(abs, 'utf8'));
    } catch (erro) {
      problemas.push(`schema_invalido ${e.tipo}: ${erro.message}`);
      continue;
    }
    const digital = digitalVazia();
    andarEsquema(esquema, e.tipo, problemas, digital);
    // Todo evento carrega as duas metades do envelope v2.
    for (const metade of ['ids', 'dados']) {
      if (!esquema.properties?.[metade]) problemas.push(`${e.tipo}: sem a metade '${metade}' do envelope`);
      if (!(esquema.required ?? []).includes(metade)) problemas.push(`${e.tipo}: '${metade}' tem de ser obrigatorio`);
    }
    // `ids` so aceita identificador universal (mesma regra do envelope do kit).
    for (const nome of Object.keys(esquema.properties?.ids?.properties ?? {})) {
      if (!NOME_ID.test(nome)) problemas.push(`${e.tipo}: id '${nome}' nao termina em _id`);
    }
    if ((esquema.properties?.ids?.required ?? []).length === 0) {
      problemas.push(`${e.tipo}: nenhum id obrigatorio (um evento sem id nao casa com documento nenhum)`);
    }
    esquemas[chave] = esquema;
    digitais[chave] = ordenar(digital);
  }

  // Versao descontinuada: data de saida e substituto registrado.
  for (const e of registro.eventos ?? []) {
    if (e.descontinuado === undefined) continue;
    const motivo = motivoDaDescontinuacao(e, vistos);
    if (motivo) problemas.push(`descontinuado_invalido ${e.tipo}@${e.versao}: ${motivo}`);
  }

  // Esquema no disco que ninguem registrou.
  const dirEventos = path.join(dirContratos, 'eventos');
  if (fs.existsSync(dirEventos)) {
    for (const tipo of fs.readdirSync(dirEventos)) {
      for (const arquivo of fs.readdirSync(path.join(dirEventos, tipo))) {
        const m = /^v(\d+)\.json$/.exec(arquivo);
        if (!m) { problemas.push(`arquivo_fora_do_padrao contratos/eventos/${tipo}/${arquivo}`); continue; }
        if (!vistos.has(`${tipo}@${Number(m[1])}`)) problemas.push(`schema_sem_registro ${tipo} v${m[1]}`);
      }
    }
  }

  // Exemplo valido e invalido por contrato (0.23.0). Quem ainda nao tem esta na lista.
  const dirExemplos = path.join(dirContratos, 'exemplos');
  if (fs.existsSync(dirExemplos)) {
    const caminhoLista = path.join(dirExemplos, 'sem-exemplo.json');
    const semExemplo = new Set(fs.existsSync(caminhoLista) ? JSON.parse(fs.readFileSync(caminhoLista, 'utf8')).contratos : []);
    for (const chave of vistos) {
      const [tipo, versao] = chave.split('@');
      const tem = fs.existsSync(path.join(dirExemplos, tipo, `v${versao}.json`));
      if (!tem && !semExemplo.has(chave)) problemas.push(`sem_exemplo ${chave} (crie contratos/exemplos/${tipo}/v${versao}.json)`);
      if (tem && semExemplo.has(chave)) problemas.push(`exemplo_ja_existe ${chave} (tire de contratos/exemplos/sem-exemplo.json)`);
    }
    for (const chave of semExemplo) if (!vistos.has(chave)) problemas.push(`sem_exemplo_desconhecido ${chave}`);
    for (const tipo of fs.readdirSync(dirExemplos)) {
      if (tipo === 'sem-exemplo.json') continue;
      for (const arquivo of fs.readdirSync(path.join(dirExemplos, tipo))) {
        const m = /^v(\d+)\.json$/.exec(arquivo);
        if (!m || !vistos.has(`${tipo}@${m[1]}`)) problemas.push(`exemplo_sem_registro contratos/exemplos/${tipo}/${arquivo}`);
      }
    }
  }

  // Compatibilidade dentro da mesma versao.
  const caminhoLock = path.join(dirContratos, 'compat.lock.json');
  const lock = fs.existsSync(caminhoLock) ? JSON.parse(fs.readFileSync(caminhoLock, 'utf8')) : null;
  if (lock) {
    for (const [chave, antes] of Object.entries(lock)) {
      const agora = digitais[chave];
      if (!agora) { problemas.push(`contrato_removido ${chave} (remover tipo exige subir versao)`); continue; }
      // Obrigatorio DENTRO de uma propriedade nova e opcional nao quebra ninguem: quem
      // emitia antes nao manda a propriedade. Se a propria propriedade for obrigatoria, quebra.
      const emOpcionalNova = (campo) => agora.propriedades.some((p) =>
        (campo.startsWith(`${p}.`) || campo.startsWith(`${p}[]`)) &&
        !antes.propriedades.includes(p) && !agora.obrigatorios.includes(p));
      for (const campo of agora.obrigatorios) {
        if (!antes.obrigatorios.includes(campo) && !emOpcionalNova(campo)) {
          problemas.push(`incompativel ${chave}: obrigatorio novo '${campo}' na mesma versao`);
        }
      }
      for (const campo of antes.propriedades) {
        if (!agora.propriedades.includes(campo)) {
          problemas.push(`incompativel ${chave}: propriedade '${campo}' desapareceu na mesma versao`);
        }
      }
      for (const [caminho, valores] of Object.entries(antes.enums ?? {})) {
        const atuais = agora.enums[caminho] ?? [];
        for (const v of valores) {
          if (!atuais.includes(v)) problemas.push(`incompativel ${chave}: enum '${caminho}' perdeu '${v}'`);
        }
      }
    }
  }

  const pacote = gerarPacote(registro, esquemas);
  return { problemas, tipos: Object.keys(esquemas).length, pacote, digitais, caminhoLock };
}

const ESTE = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === ESTE) {
  const raiz = path.resolve(path.dirname(ESTE), '..');
  const r = verificar(raiz);
  // O Promo_Gifts_V4 publica as edges em supabase/functions; o repo-fonte usa edge/.
  const caminhoPacote = path.join(raiz, 'supabase/functions/_shared/promo-tarefas/contratos.gerado.ts');

  if (process.argv.includes('--gravar-lock')) {
    fs.writeFileSync(r.caminhoLock, JSON.stringify(r.digitais, null, 2) + '\n');
    console.log(`trava de compatibilidade regravada com ${Object.keys(r.digitais).length} contrato(s)`);
  }
  if (process.argv.includes('--gravar')) {
    fs.writeFileSync(caminhoPacote, r.pacote);
    console.log('edge/_shared/promo-tarefas/contratos.gerado.ts regravado');
  } else if (r.problemas.length === 0) {
    const atual = fs.existsSync(caminhoPacote) ? fs.readFileSync(caminhoPacote, 'utf8') : '';
    if (atual !== r.pacote) {
      r.problemas.push('pacote_velho edge/_shared/promo-tarefas/contratos.gerado.ts (rode --gravar)');
    }
  }

  if (r.problemas.length > 0) {
    for (const p of r.problemas) console.error(p);
    console.error(`check-contratos: ${r.problemas.length} problema(s)`);
    process.exit(1);
  }
  console.log(`check-contratos: ${r.tipos} contrato(s) conferido(s), nenhum problema`);
}
