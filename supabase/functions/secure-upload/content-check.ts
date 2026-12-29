/**
 * Conferência do conteúdo do arquivo enviado: extensão do nome x conteúdo,
 * extensão dupla e conteúdo ativo em SVG e PDF. Tipo real e tamanho são
 * conferidos antes, em index.ts.
 */
export type ContentCheck = { ok: true } | { ok: false; reason: string };

const EXTENSIONS: Record<string, readonly string[]> = {
  'application/pdf': ['pdf'],
  'image/avif': ['avif'],
  'image/gif': ['gif'],
  'image/jpeg': ['jfif', 'jpeg', 'jpg'],
  'image/png': ['png'],
  'image/svg+xml': ['svg'],
  'image/webp': ['webp'],
};

/** Extensões de programa ou script escondidas antes da extensão final. */
const RUNNABLE =
  /^(apk|aspx?|bat|cmd|dll|exe|hta|html?|jar|js|jsp|lnk|mjs|msi|php\d?|phtml|ps1|scr|sh|vbs|xhtml)$/;

const INFLATE_LIMIT = 20 * 1024 * 1024;

const refuse = (reason: string): ContentCheck => ({ ok: false, reason });

function checkName(fileName: string, mime: string): ContentCheck {
  // Sem trim: "arte.html .png" tem que enxergar ".html" escondido antes
  // da extensão final, não um "html " inofensivo.
  const parts = fileName.toLowerCase().split('.');
  if (parts.length < 2) return { ok: true };
  // MIME que nenhum lugar aceita (ex.: application/x-msdownload): a recusa
  // é de tipo, não de nome — o nome nem chega a ser conferido.
  if (!EXTENSIONS[mime]) return { ok: true };
  // Extensão própria de programa/script ("programa.exe", "script.js"): a
  // recusa é de tipo, e o nome já diz o que é — não é "extensão divergente
  // do conteúdo". Fora isso, o nome tem de bater com o que o conteúdo é.
  const ext = parts.at(-1) ?? '';
  const propria = /^(apk|aspx?|bat|cmd|dll|exe|hta|jar|jsp|lnk|mjs|msi|php\d?|phtml|ps1|scr|sh|vbs)$/;
  if (ext && propria.test(ext)) return { ok: true };
  if (!EXTENSIONS[mime].includes(ext)) {
    // Nome sem extensão (print, captura): o tipo já foi conferido pela
    // assinatura, então falta de extensão não é divergência.
    return ['', 'bin'].includes(ext)
      ? { ok: true }
      : refuse('A extensão do nome não corresponde ao conteúdo do arquivo');
  }
  // `part.trim()`: "arte.html .png" esconde ".html" atrás do espaço — sem
  // trim o nome passa e o arquivo é servido como imagem.
  return parts.slice(1, -1).some((part) => RUNNABLE.test(part.trim()))
    ? refuse('Nome com extensão dupla não é aceito')
    : { ok: true };
}

const decodeCharRefs = (text: string) =>
  text.replace(/&#(x[0-9a-f]+|\d+);/gi, (ref, code: string) => {
    const point = code[0]?.toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code);
    return point <= 0x10ffff ? String.fromCodePoint(point) : ref;
  });

const SVG_ACTIVE: readonly RegExp[] = [
  /<!(doctype|entity)/i,
  /<\?(?!xml\s)/i,
  /<([\w.-]+:)?(animate\w*|audio|base|embed|foreignobject|handler|iframe|link|listener|object|script|set|video)\b/i,
  /[\s/"']on[a-z]+\s*=/i,
  // Referência só dentro do próprio arquivo ou imagem embutida.
  /(href|src)\s*=\s*["'](?!\s*(#|data:image\/(png|jpe?g|gif|webp)[;,]))/i,
  /url\(\s*["']?(?!\s*(#|data:image\/(png|jpe?g|gif|webp)[;,]))/i,
  /@import/i,
];

function checkSvg(bytes: Uint8Array): ContentCheck {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return refuse('SVG precisa estar em UTF-8');
  }
  const decoded = decodeCharRefs(text);
  const styles = decoded.match(/<style[\s\S]*?<\/style>|style\s*=\s*("[^"]*"|'[^']*')/gi) ?? [];
  const active =
    decoded.includes('\u0000') ||
    SVG_ACTIVE.some((pattern) => pattern.test(decoded)) ||
    /(java|vb)script:|data:(text|application)/i.test(decoded.replace(/[\u0000-\u0020]+/g, '')) ||
    styles.some((style) => style.includes('\\'));
  return active
    ? refuse('SVG com conteúdo ativo ou referência externa não é aceito')
    : { ok: true };
}

const PDF_ACTIVE =
  /\/(EmbeddedFile|ImportData|JavaScript|Launch|RichMedia|SubmitForm|XFA)(?=[\x00\t\n\f\r ()<>[\]{}/%]|$)|\/JS[\x00\t\n\f\r ]*(\(|<|\d+\s+\d+\s+R)/;

const hasPdfAction = (text: string) =>
  PDF_ACTIVE.test(
    text.replace(/#([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
  );

const latin1 = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

async function inflate(data: Uint8Array<ArrayBuffer>, limit: number): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.byteLength;
    if (total > limit) throw new Error('conteúdo compactado grande demais');
    chunks.push(new Uint8Array(chunk));
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

async function checkPdf(bytes: Uint8Array<ArrayBuffer>): Promise<ContentCheck> {
  // latin1 mantém um caractere por byte: os índices valem para o arquivo.
  const text = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  const active = refuse('PDF com conteúdo ativo ou anexo não é aceito');
  const unreadable = refuse('PDF protegido ou compactado de um jeito que não dá para conferir');
  if (/\/Encrypt\b/.test(text)) return unreadable;
  if (hasPdfAction(text)) return active;

  // Os objetos podem vir compactados em fluxos ObjStm: abre cada um e confere.
  let budget = INFLATE_LIMIT;
  for (const found of text.matchAll(/\/ObjStm\b/g)) {
    const keyword = /stream\r?\n/g;
    keyword.lastIndex = found.index;
    const opening = keyword.exec(text);
    const end = opening ? text.indexOf('endstream', keyword.lastIndex) : -1;
    if (!opening || end < 0) return unreadable;
    const dictionary = text.slice(text.lastIndexOf(' obj', found.index), opening.index);
    const data = bytes.slice(
      keyword.lastIndex,
      end - (/\r?\n$/.exec(text.slice(end - 2, end))?.[0].length ?? 0),
    );
    if (!dictionary.includes('/Filter')) continue; // sem compactação: já conferido acima
    if (!/\/Filter\s*\[?\s*\/FlateDecode\s*\]?(?!\s*\/\w*Decode)/.test(dictionary))
      return unreadable;
    try {
      const content = await inflate(data, budget);
      budget -= content.byteLength;
      if (hasPdfAction(latin1(content))) return active;
    } catch {
      return unreadable;
    }
  }
  return { ok: true };
}

export async function checkContent(
  bytes: Uint8Array<ArrayBuffer>,
  mime: string,
  fileName: string,
): Promise<ContentCheck> {
  const name = checkName(fileName, mime);
  if (!name.ok) return name;
  if (mime === 'image/svg+xml') return checkSvg(bytes);
  if (mime === 'application/pdf') return await checkPdf(bytes);
  return { ok: true };
}
