// Sessão e senha. Sessão = cookie assinado (HMAC-SHA256), sem estado no servidor. Senha = PBKDF2-SHA256 (WebCrypto).
const texto = new TextEncoder();
export const ITERACOES = 100000; // máximo aceito pelo WebCrypto dos Workers
export const COOKIE = '__Host-gis_sessao';
export const DURACAO = 12 * 60 * 60; // segundos

const b64 = bytes => btoa(String.fromCharCode(...bytes));
const deb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64u = bytes => b64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const deb64u = s => deb64(s.replaceAll('-', '+').replaceAll('_', '/'));

async function chaveHmac(segredo) {
  return crypto.subtle.importKey('raw', texto.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function assinar(env, dados) {
  const corpo = b64u(texto.encode(JSON.stringify({ ...dados, x: Math.floor(Date.now() / 1000) + DURACAO })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await chaveHmac(env.SESSION_SECRET), texto.encode(corpo)));
  return `${corpo}.${b64u(sig)}`;
}

// Devolve { u, e, n, v, x } se o cookie é válido e não expirou; senão null.
export async function sessaoDe(req, env) {
  const cookie = (req.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  if (!cookie || !env.SESSION_SECRET) return null;
  const [corpo, sig] = cookie.slice(COOKIE.length + 1).split('.');
  if (!corpo || !sig) return null;
  try {
    if (!await crypto.subtle.verify('HMAC', await chaveHmac(env.SESSION_SECRET), deb64u(sig), texto.encode(corpo))) return null;
    const dados = JSON.parse(new TextDecoder().decode(deb64u(corpo)));
    return dados.x > Date.now() / 1000 ? dados : null;
  } catch { return null; }
}

export const cookieSessao = (token, segundos = DURACAO) => `${COOKIE}=${token}; Path=/; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Lax`;
export const cookieLimpo = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

async function derivar(senha, sal, iteracoes) {
  const chave = await crypto.subtle.importKey('raw', texto.encode(senha), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteracoes }, chave, 256));
}

// Formato guardado: pbkdf2$<iterações>$<sal base64>$<hash base64>
export async function criarHash(senha) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERACOES}$${b64(sal)}$${b64(await derivar(senha, sal, ITERACOES))}`;
}

// Hash fixo para gastar o mesmo tempo quando o e-mail não existe (não revela quais e-mails são cadastrados).
const HASH_FALSO = `pbkdf2$${ITERACOES}$${b64(new Uint8Array(16))}$${b64(new Uint8Array(32))}`;

export async function verificarSenha(senha, guardado) {
  const [tipo, iter, sal, hash] = (guardado || HASH_FALSO).split('$');
  if (tipo !== 'pbkdf2') return false;
  const obtido = await derivar(senha, deb64(sal), Number(iter)), esperado = deb64(hash);
  if (obtido.length !== esperado.length) return false;
  let diferenca = 0;
  for (let i = 0; i < obtido.length; i++) diferenca |= obtido[i] ^ esperado[i];
  return diferenca === 0 && guardado !== null && guardado !== undefined;
}
