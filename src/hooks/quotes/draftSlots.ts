/**
 * Rascunho de orçamento novo por aba do navegador.
 *
 * A chave de sempre continua valendo (é nela que o simulador de frete grava). Uma
 * aba só ganha chave própria quando a de sempre tem rascunho de outra aba. Cada
 * rascunho tem um registro de dono com batimento: fechar a aba libera na hora, e
 * aba que morre sem avisar deixa de valer depois de DONO_VENCE_MS.
 */
import { logger } from '@/lib/logger';

export const CHAVE_BASE = 'quote_builder_autosave';
const PREFIXO_DONO = 'quote_builder_owner:';
const CHAVE_DA_ABA = 'quote_builder_aba';
export const BATIMENTO_MS = 30_000;
// O navegador pode limitar o timer de aba em segundo plano a um por minuto.
export const DONO_VENCE_MS = 3 * 60_000;

export interface OutroRascunho {
  chave: string;
  itens: number;
  salvoEm: number;
}

interface Rascunho {
  dados: string;
  itens: number;
  salvoEm: number;
  marca: string;
}

interface Dono {
  aba: string;
  em: number;
  marca: string;
}

interface Aba {
  id: string;
  chave: string | null;
  trocando: boolean;
}

let aba: Aba | null = null;

const campo = (origem: unknown, nome: string): unknown =>
  typeof origem === 'object' && origem !== null ? Reflect.get(origem, nome) : undefined;

function lerJson(armazenamento: Storage, chave: string): unknown {
  try {
    const bruto = armazenamento.getItem(chave);
    return bruto ? JSON.parse(bruto) : null;
  } catch {
    return null;
  }
}

function lerRascunho(chave: string): Rascunho | null {
  const envelope = lerJson(localStorage, chave);
  if (!envelope) return null;
  const marca = String(campo(envelope, 'savedAt') ?? '');
  const dados = campo(envelope, 'data') ?? envelope;
  const itens = campo(dados, 'items');
  return {
    dados: JSON.stringify(dados),
    itens: Array.isArray(itens) ? itens.length : 0,
    salvoEm: Date.parse(marca) || 0,
    marca,
  };
}

function lerDono(chave: string): Dono | null {
  const registro = lerJson(localStorage, PREFIXO_DONO + chave);
  if (!registro) return null;
  return {
    aba: String(campo(registro, 'aba') ?? ''),
    em: Number(campo(registro, 'em')) || 0,
    marca: String(campo(registro, 'marca') ?? ''),
  };
}

function gravarDono(chave: string, dono: Dono): void {
  try {
    localStorage.setItem(PREFIXO_DONO + chave, JSON.stringify(dono));
  } catch (err) {
    logger.warn('[AutoSave] Não foi possível marcar a aba dona do rascunho', err);
  }
}

function assumir(chave: string, eu: Aba): void {
  eu.chave = chave;
  const rascunho = lerRascunho(chave);
  if (rascunho) gravarDono(chave, { aba: eu.id, em: Date.now(), marca: rascunho.marca });
}

/** Mantém a marca do que foi gravado: é ela que separa rascunho liberado de escrita de fora. */
function liberar(chave: string, eu: Aba): void {
  const dono = lerDono(chave);
  if (dono?.aba === eu.id) gravarDono(chave, { ...dono, em: 0 });
}

function deOutraAba(chave: string, eu: Aba): boolean {
  const dono = lerDono(chave);
  if (!dono || dono.aba === eu.id || Date.now() - dono.em >= DONO_VENCE_MS) return false;
  return lerRascunho(chave)?.marca === dono.marca;
}

function chaves(): string[] {
  const todas = new Set([CHAVE_BASE]);
  for (let i = 0; i < localStorage.length; i++) {
    const chave = localStorage.key(i);
    if (chave?.startsWith(`${CHAVE_BASE}:`)) todas.add(chave);
  }
  return [...todas];
}

function renovar(eu: Aba): void {
  if (!eu.chave) return;
  const dono = lerDono(eu.chave);
  if (dono?.aba !== eu.id || lerRascunho(eu.chave)?.marca !== dono.marca) return;
  gravarDono(eu.chave, { ...dono, em: Date.now() });
}

/** Outra aba escreveu por cima do meu rascunho (simulador de frete): o meu muda de chave. */
function protegerDeEscritaDeFora(evento: StorageEvent, eu: Aba): void {
  if (!eu.chave || evento.key !== eu.chave || !evento.oldValue || !evento.newValue) return;
  const dono = lerDono(eu.chave);
  if (dono?.aba !== eu.id) return;
  const propria = `${CHAVE_BASE}:${eu.id}`;
  if (propria === eu.chave) return;
  try {
    localStorage.setItem(propria, evento.oldValue);
  } catch (err) {
    logger.warn('[AutoSave] Não foi possível preservar o rascunho desta aba', err);
    return;
  }
  liberar(eu.chave, eu);
  assumir(propria, eu);
}

function abaAtual(): Aba {
  if (aba) return aba;
  const salva = lerJson(sessionStorage, CHAVE_DA_ABA);
  // Sai da sessão enquanto a aba está aberta: aba duplicada copia o sessionStorage.
  sessionStorage.removeItem(CHAVE_DA_ABA);
  const id = campo(salva, 'id');
  const chave = campo(salva, 'chave');
  const eu: Aba = {
    id: typeof id === 'string' ? id : crypto.randomUUID(),
    chave: typeof chave === 'string' ? chave : null,
    trocando: false,
  };
  aba = eu;
  window.addEventListener('pagehide', () => {
    if (eu.chave) liberar(eu.chave, eu);
    sessionStorage.setItem(CHAVE_DA_ABA, JSON.stringify({ id: eu.id, chave: eu.chave }));
  });
  window.addEventListener('pageshow', () => {
    sessionStorage.removeItem(CHAVE_DA_ABA);
    if (eu.chave && !deOutraAba(eu.chave, eu)) assumir(eu.chave, eu);
  });
  window.addEventListener('storage', (evento) => protegerDeEscritaDeFora(evento, eu));
  window.setInterval(() => renovar(eu), BATIMENTO_MS);
  return eu;
}

/** Chave a restaurar ao abrir um orçamento novo, ou null quando não há rascunho livre. */
export function rascunhoParaRecuperar(): string | null {
  const eu = abaAtual();
  if (eu.chave && deOutraAba(eu.chave, eu)) eu.chave = null;

  const meu = eu.chave ? lerRascunho(eu.chave) : null;
  if (eu.chave && meu) {
    const base = lerRascunho(CHAVE_BASE);
    const chegouDeFora =
      eu.chave !== CHAVE_BASE &&
      base !== null &&
      base.salvoEm > meu.salvoEm &&
      lerDono(CHAVE_BASE)?.marca !== base.marca;
    if (!chegouDeFora) {
      assumir(eu.chave, eu);
      return eu.chave;
    }
    liberar(eu.chave, eu);
    assumir(CHAVE_BASE, eu);
    return CHAVE_BASE;
  }

  const [livre] = chaves()
    .filter((chave) => !deOutraAba(chave, eu))
    .flatMap((chave) => {
      const rascunho = lerRascunho(chave);
      // Conteúdo ilegível na chave de sempre segue para o aviso de rascunho corrompido.
      if (rascunho) return [{ chave, salvoEm: rascunho.salvoEm }];
      return localStorage.getItem(chave) ? [{ chave, salvoEm: 0 }] : [];
    })
    .sort((a, b) => b.salvoEm - a.salvoEm);
  if (!livre) return null;
  assumir(livre.chave, eu);
  return livre.chave;
}

/** Chave onde gravar sem passar por cima do rascunho de outra aba. */
export function rascunhoParaGravar(): string | null {
  const eu = abaAtual();
  if (eu.trocando) return null;
  if (eu.chave) return deOutraAba(eu.chave, eu) ? `${CHAVE_BASE}:${eu.id}` : eu.chave;
  return localStorage.getItem(CHAVE_BASE) ? `${CHAVE_BASE}:${eu.id}` : CHAVE_BASE;
}

export function marcarRascunhoGravado(chave: string): void {
  const eu = abaAtual();
  if (eu.chave && eu.chave !== chave) liberar(eu.chave, eu);
  assumir(chave, eu);
}

/** Apaga só o rascunho desta aba (salvo no servidor, limpo ou trocado por uma importação). */
export function descartarRascunhoDaAba(): void {
  const eu = abaAtual();
  const chave = eu.chave ?? CHAVE_BASE;
  eu.chave = null;
  if (deOutraAba(chave, eu)) return;
  localStorage.removeItem(chave);
  localStorage.removeItem(PREFIXO_DONO + chave);
}

export function outrosRascunhos(chaveAtual: string | null): OutroRascunho[] {
  const atual = chaveAtual ? lerRascunho(chaveAtual)?.dados : undefined;
  return chaves()
    .filter((chave) => chave !== chaveAtual)
    .flatMap((chave) => {
      const rascunho = lerRascunho(chave);
      if (!rascunho || rascunho.dados === atual) return [];
      return [{ chave, itens: rascunho.itens, salvoEm: rascunho.salvoEm }];
    })
    .sort((a, b) => b.salvoEm - a.salvoEm);
}

/**
 * Faz o rascunho escolhido ser o desta aba; quem chama recarrega a tela em seguida.
 * Se ele está aberto em outra aba, esta fica com uma cópia.
 */
export function escolherRascunho(chave: string): void {
  const eu = abaAtual();
  const bruto = localStorage.getItem(chave);
  if (!bruto) return;
  let destino = chave;
  if (deOutraAba(chave, eu)) {
    destino = `${CHAVE_BASE}:${crypto.randomUUID()}`;
    localStorage.setItem(destino, bruto);
  }
  if (eu.chave && eu.chave !== destino) liberar(eu.chave, eu);
  assumir(destino, eu);
  // O autosave pendente da tela atual não pode cair em cima do rascunho escolhido.
  eu.trocando = true;
}
