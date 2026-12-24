/** Normaliza o retorno de um diagnóstico para a forma que a tela desenha. */

export type LinhaDiagnostico = Record<string, unknown>;

export interface MetricaJson {
  chave: string;
  valor: string;
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

export function paraLinhas(bruto: unknown): LinhaDiagnostico[] {
  if (Array.isArray(bruto)) return bruto.filter(ehObjeto);
  return ehObjeto(bruto) ? [bruto] : [];
}

export function colunasDe(linhas: LinhaDiagnostico[]): string[] {
  const vistas = new Set<string>();
  for (const linha of linhas) for (const chave of Object.keys(linha)) vistas.add(chave);
  return [...vistas];
}

export function textoDaCelula(valor: unknown): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'boolean') return valor ? 'sim' : 'não';
  if (typeof valor === 'object') return JSON.stringify(valor);
  return String(valor);
}

/**
 * Achata um `jsonb` em pares chave/valor legíveis. Objeto aninhado vira
 * `pai.filho`; lista de escalares vira texto separado por vírgula.
 */
export function paraMetricas(bruto: unknown, prefixo = ''): MetricaJson[] {
  if (!ehObjeto(bruto)) {
    return bruto === undefined ? [] : [{ chave: prefixo || 'valor', valor: textoDaCelula(bruto) }];
  }
  const saida: MetricaJson[] = [];
  for (const [chave, valor] of Object.entries(bruto)) {
    const nome = prefixo ? `${prefixo}.${chave}` : chave;
    if (ehObjeto(valor)) {
      saida.push(...paraMetricas(valor, nome));
    } else if (Array.isArray(valor)) {
      const escalares = valor.every((v) => !ehObjeto(v) && !Array.isArray(v));
      saida.push({
        chave: nome,
        valor: escalares ? valor.map(textoDaCelula).join(', ') || '—' : `${valor.length} item(ns)`,
      });
    } else {
      saida.push({ chave: nome, valor: textoDaCelula(valor) });
    }
  }
  return saida;
}

/** Classifica um status de texto para colorir o selo. */
export function tomDoStatus(valor: unknown): 'alerta' | 'erro' | 'neutro' | 'ok' {
  const texto = String(valor ?? '').toLowerCase();
  if (/(^|\b)(ok|pass|passou|healthy|saudável|verde|true)\b/.test(texto)) return 'ok';
  if (/(fail|erro|error|critical|crítico|vermelho|falhou)/.test(texto)) return 'erro';
  if (/(warn|aten|alerta|amarelo|degraded|pending|pendente)/.test(texto)) return 'alerta';
  return 'neutro';
}
