// Imagens coladas (Ctrl+V) na descrição de uma demanda: conversão no navegador e marcação "[Imagem #n]" no texto.
// Mesmas regras do módulo License do fugz-collectors-hub: redimensiona para o lado maior ter no máximo 800 px e codifica em WebP com qualidade 85;
// aqui, se ainda passar de 450 KB, a imagem é recusada (sem tentar qualidades menores).
export const LADO_MAX = 800, QUALIDADE = 0.85, BYTES_MAX = 450 * 1024, IMAGENS_MAX = 20;

export const etiqueta = n => `[Imagem #${n}]`;
export const urlImagem = (demandaId, n) => `/dados/tools/imagens/${demandaId}-${n}.webp`;
// Números citados no texto, na ordem em que aparecem.
export const numerosNoTexto = texto => [...new Set([...String(texto ?? '').matchAll(/\[Imagem #(\d+)\]/g)].map(m => Number(m[1])))];
// Parte o texto em trechos de texto puro e citações de imagem: [{ texto } | { n }]; `existe(n)` decide o que vira link.
export function partirTexto(texto, existe) {
  const partes = [];
  let resto = 0;
  for (const m of String(texto ?? '').matchAll(/\[Imagem #(\d+)\]/g)) {
    const n = Number(m[1]);
    if (!existe(n)) continue;
    if (m.index > resto) partes.push({ texto: texto.slice(resto, m.index) });
    partes.push({ n }); resto = m.index + m[0].length;
  }
  if (resto < texto.length) partes.push({ texto: texto.slice(resto) });
  return partes;
}

export class ErroImagem extends Error { constructor(mensagem, limite = false) { super(mensagem); this.limite = limite; } }
const kb = bytes => Math.round(bytes / 1024);

// Converte o arquivo colado e devolve { blob, tamanho }. ErroImagem com `limite` verdadeiro quando passa de 450 KB depois de convertida.
export async function converter(arquivo) {
  let imagem;
  try { imagem = await createImageBitmap(arquivo); } catch { throw new ErroImagem('Não foi possível ler a imagem colada.'); }
  const escala = Math.min(1, LADO_MAX / Math.max(imagem.width, imagem.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(imagem.width * escala)); tela.height = Math.max(1, Math.round(imagem.height * escala));
  tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
  imagem.close?.();
  const blob = await new Promise(r => tela.toBlob(r, 'image/webp', QUALIDADE));
  if (!blob || blob.type !== 'image/webp') throw new ErroImagem('Este navegador não consegue converter imagens para WebP.');
  if (blob.size > BYTES_MAX) throw new ErroImagem(`Limite excedido: a imagem ficou com ${kb(blob.size)} KB depois de convertida e o máximo é ${kb(BYTES_MAX)} KB.`, true);
  return { blob, tamanho: blob.size };
}

// Corpo do POST: o Worker recebe o WebP em base64 dentro do JSON.
export const paraBase64 = blob => new Promise((resolve, reject) => {
  const leitor = new FileReader();
  leitor.onload = () => resolve(String(leitor.result).split(',')[1]);
  leitor.onerror = () => reject(new Error('Não foi possível preparar a imagem para envio.'));
  leitor.readAsDataURL(blob);
});
