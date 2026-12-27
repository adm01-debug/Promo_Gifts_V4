/**
 * Bytes da imagem na tela. `data:` é decodificado aqui: a CSP do site não deixa o
 * navegador buscá-lo com fetch.
 */
export async function blobDaImagem(url: string): Promise<Blob> {
  const data = /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (data) {
    const binario = atob(data[2] ?? '');
    return new Blob([Uint8Array.from(binario, (c) => c.charCodeAt(0))], { type: data[1] });
  }
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error('imagem_indisponivel');
  return resposta.blob();
}
