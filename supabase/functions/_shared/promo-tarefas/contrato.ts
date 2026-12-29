/**
 * Contrato de evento: valida o par (tipo, versao) contra o registro central
 * (`contratos/registro.json` + `contratos/eventos/<tipo>/v<n>.json`).
 *
 * Por que existe: antes disto, cada ponte inventava o formato e o recebedor
 * recusava o emissor (os 422 do Champions -> Finance). Com o registro, emissor e
 * recebedor concordam ANTES do deploy, por maquina.
 *
 * Sem rede e sem disco: os esquemas entram por `contratos.gerado.ts`, gerado de
 * `contratos/` por `scripts/check-contratos.mjs`. A edge nao le arquivo nenhum.
 *
 * Subconjunto de JSON Schema 2020-12 deliberadamente pequeno (KEYWORDS_SUPORTADAS).
 * `scripts/check-contratos.mjs` REPROVA qualquer esquema que use palavra fora
 * dessa lista, entao nenhum esquema promete algo que este validador ignora.
 */
import { ESQUEMAS, REGISTRO, type EventoRegistrado, type Registro } from './contratos.gerado.ts';
import type { MotivoDoCampo } from './validacao.ts';

export { REGISTRO };
export type { EventoRegistrado, Registro };

/** Palavras de JSON Schema que este validador entende de verdade. */
export const KEYWORDS_SUPORTADAS = [
  '$schema', '$id', 'title', 'description',
  'type', 'required', 'properties', 'additionalProperties',
  'items', 'minItems', 'enum', 'minLength', 'minimum', 'format',
] as const;

/** Formatos conferidos; qualquer outro valor de `format` e reprovado pelo check. */
export const FORMATOS_SUPORTADOS = ['uuid', 'date-time'] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ResultadoContrato {
  ok: boolean;
  /** Vazio quando ok. Cada erro e `<caminho>: <motivo>`. */
  erros: string[];
  /** Os mesmos erros, ja no formato do 422: caminho sem `payload.` e motivo. */
  campos: Array<{ campo: string; motivo: MotivoDoCampo }>;
}

type Esquema = Record<string, unknown>;

function tipoDeValor(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function tipoCombina(esperado: string, achado: string): boolean {
  if (esperado === achado) return true;
  // integer satisfaz number; integer e number nunca satisfazem string.
  return esperado === 'number' && achado === 'integer';
}

/** Um erro de contrato: o texto para o log e o motivo para o 422, juntos. */
type ErroDeContrato = { caminho: string; motivo: MotivoDoCampo; texto: string };

function anotar(erros: ErroDeContrato[], caminho: string, motivo: MotivoDoCampo, texto: string): void {
  erros.push({ caminho, motivo, texto: `${caminho}: ${texto}` });
}

function conferir(esquema: Esquema, valor: unknown, caminho: string, erros: ErroDeContrato[]): void {
  const tipos = esquema.type === undefined
    ? []
    : Array.isArray(esquema.type)
      ? esquema.type as string[]
      : [esquema.type as string];
  const achado = tipoDeValor(valor);
  if (tipos.length > 0 && !tipos.some((t) => tipoCombina(t, achado))) {
    // `null`/ausente nao e tipo errado: e o campo que o contrato exige.
    anotar(
      erros,
      caminho,
      achado === 'null' ? 'obrigatorio' : 'tipo_invalido',
      `esperava ${tipos.join('|')}, veio ${achado}`,
    );
    return; // sem o tipo certo, as outras checagens nao dizem nada util
  }

  if (Array.isArray(esquema.enum) && !esquema.enum.includes(valor as never)) {
    anotar(erros, caminho, 'valor_invalido', `valor fora do enum (${(esquema.enum as unknown[]).join(', ')})`);
  }
  if (typeof esquema.minLength === 'number' && typeof valor === 'string' && valor.length < esquema.minLength) {
    anotar(erros, caminho, valor === '' ? 'vazio' : 'menor_que_minimo', 'texto vazio ou curto demais');
  }
  if (typeof esquema.minimum === 'number' && typeof valor === 'number' && valor < esquema.minimum) {
    anotar(erros, caminho, 'menor_que_minimo', `menor que o minimo ${esquema.minimum}`);
  }
  if (typeof esquema.format === 'string' && typeof valor === 'string') {
    if (esquema.format === 'uuid' && !UUID.test(valor)) anotar(erros, caminho, 'formato_invalido', 'nao e uuid');
    if (esquema.format === 'date-time' && Number.isNaN(Date.parse(valor))) anotar(erros, caminho, 'formato_invalido', 'nao e data/hora');
  }

  if (achado === 'object') {
    const obj = valor as Record<string, unknown>;
    const props = (esquema.properties ?? {}) as Record<string, Esquema>;
    for (const nome of (esquema.required ?? []) as string[]) {
      // `null` nao satisfaz campo obrigatorio: e exatamente o buraco que o
      // contrato existe para fechar (custo_incorrido: 0 vale, null nao).
      if (obj[nome] === undefined || obj[nome] === null) anotar(erros, `${caminho}.${nome}`, 'obrigatorio', 'obrigatorio e ausente');
    }
    if (esquema.additionalProperties === false) {
      for (const nome of Object.keys(obj)) {
        if (!(nome in props)) anotar(erros, `${caminho}.${nome}`, 'nao_previsto', 'campo nao previsto no contrato');
      }
    }
    for (const [nome, sub] of Object.entries(props)) {
      if (obj[nome] === undefined || obj[nome] === null) continue;
      conferir(sub, obj[nome], `${caminho}.${nome}`, erros);
    }
  }

  if (achado === 'array') {
    const lista = valor as unknown[];
    if (typeof esquema.minItems === 'number' && lista.length < esquema.minItems) {
      anotar(erros, caminho, 'menor_que_minimo', `lista com menos de ${esquema.minItems} item(ns)`);
    }
    const sub = esquema.items as Esquema | undefined;
    if (sub) lista.forEach((item, i) => conferir(sub, item, `${caminho}[${i}]`, erros));
  }
}

export function chaveDoContrato(tipo: string, versao: number): string {
  return `${tipo}@${versao}`;
}

/** O que o registro diz sobre um tipo+versao, ou undefined se nao esta registrado. */
export function registroDo(tipo: string, versao = 1, registro: Registro = REGISTRO): EventoRegistrado | undefined {
  return registro.eventos.find((e) => e.tipo === tipo && e.versao === versao);
}

export function tiposRegistrados(): string[] {
  return REGISTRO.eventos.map((e) => e.tipo);
}

/**
 * Valida o corpo de um evento contra o contrato registrado.
 * `payload` e `{ ids, dados }` — as duas metades do envelope v2.
 * Tipo ou versao sem contrato LEVANTA erro: aceitar em silencio e o que fazia o
 * evento morrer sem rastro do outro lado.
 */
export function validarContrato(
  tipo: string,
  versao: number,
  payload: unknown,
  registro: Registro = REGISTRO,
): ResultadoContrato {
  // O registro injetado prova que (tipo, versao) existe antes de os esquemas
  // entrarem: em teste, o registro é o mesmo da produção sem o aviso de saída.
  if (!registro.eventos.some((e) => e.tipo === tipo && e.versao === versao)) {
    throw new Error(`contrato_nao_registrado: ${tipo} v${versao}`);
  }
  const esquema = ESQUEMAS[chaveDoContrato(tipo, versao)] as Esquema | undefined;
  if (!esquema) throw new Error(`contrato_nao_registrado: ${tipo} v${versao}`);
  const erros: ErroDeContrato[] = [];
  conferir(esquema, payload, 'payload', erros);
  return {
    ok: erros.length === 0,
    erros: erros.map((e) => e.texto),
    campos: erros.map((e) => ({ campo: e.caminho.replace(/^payload\.?/, ''), motivo: e.motivo })),
  };
}

/** Nome do plano de 100 etapas (E013) para a mesma funcao. */
export { validarContrato as validate };
