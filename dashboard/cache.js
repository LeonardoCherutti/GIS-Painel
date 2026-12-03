// Cache local dos dados, para os visuais abrirem rápido nas visitas seguintes.
//  - Parquets: Cache Storage do navegador, um cache por estudo/município, cada arquivo guardado pelo sha256 do manifesto.
//    Só entra no cache arquivo que passou na conferência de tamanho e hash; o que sai do manifesto é apagado.
//  - Resultados das consultas: IndexedDB, chave = estudo/município + versão dos dados + hash(SQL + parâmetros).
//    A versão dos dados é o hash da lista de sha256 do manifesto: dado novo no R2 → versão nova → nada antigo é reaproveitado.
// (localStorage não serve: limite de ~5 MB e leitura/gravação síncronas, que travam a página.)
// Qualquer falha do cache (modo privado, cota cheia, navegador sem suporte) só desliga o cache: os dados vêm da fonte.

// Mudou a forma de converter as linhas (ex.: arrow-numeros.js)? Suba este número para descartar os resultados guardados.
const VERSAO_FORMATO = 1;
const BANCO = 'gis-painel-cache', LOJA = 'resultados';

const texto = new TextEncoder();
export async function sha256(conteudo) {
  const dados = typeof conteudo === 'string' ? texto.encode(conteudo) : conteudo;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', dados)), n => n.toString(16).padStart(2, '0')).join('');
}

// ---------- Parquets (Cache Storage) ----------
const temCaches = () => typeof caches !== 'undefined';
const urlArquivo = sha => `https://gis-painel.cache/parquet/${sha}`;

export async function lerArquivo(chave, sha) {
  if (!temCaches()) return null;
  try {
    const resposta = await (await caches.open('gis-parquet:' + chave)).match(urlArquivo(sha));
    return resposta ? new Uint8Array(await resposta.arrayBuffer()) : null;
  } catch { return null; }
}
export async function gravarArquivo(chave, sha, bytes) {
  if (!temCaches()) return;
  try { await (await caches.open('gis-parquet:' + chave)).put(urlArquivo(sha), new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })); }
  catch { /* cota cheia ou sem suporte: segue sem cache */ }
}
// Apaga os arquivos deste estudo/município que não estão mais no manifesto.
export async function limparArquivos(chave, shasAtuais) {
  if (!temCaches()) return;
  try {
    const cache = await caches.open('gis-parquet:' + chave), manter = new Set(shasAtuais.map(urlArquivo));
    for (const pedido of await cache.keys()) if (!manter.has(pedido.url)) await cache.delete(pedido);
  } catch { /* ignora */ }
}

// ---------- Resultados (IndexedDB) ----------
let bancoAberto = null;
function banco() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  bancoAberto ??= new Promise(resolver => {
    try {
      const pedido = indexedDB.open(BANCO, 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA);
      pedido.onsuccess = () => resolver(pedido.result);
      pedido.onerror = pedido.onblocked = () => resolver(null);
    } catch { resolver(null); }
  });
  return bancoAberto;
}
function operar(modo, acao) {
  return banco().then(db => db && new Promise(resolver => {
    try {
      const tx = db.transaction(LOJA, modo), pedido = acao(tx.objectStore(LOJA));
      tx.oncomplete = () => resolver(pedido?.result);
      tx.onerror = tx.onabort = () => resolver(undefined);
    } catch { resolver(undefined); }
  }));
}

// Cache de resultados de um estudo/município numa versão dos dados. Também guarda em memória (mesma sessão) e junta pedidos iguais simultâneos.
export async function abrirResultados(chave, manifesto) {
  const versao = (await sha256(JSON.stringify([VERSAO_FORMATO, (manifesto.arquivos || []).map(a => [a.tabela, a.sha256]).sort()]))).slice(0, 16);
  const prefixo = `${chave}|${versao}|`;
  // Apaga resultados de versões antigas deste estudo/município (em segundo plano).
  operar('readwrite', loja => {
    const pedido = loja.openCursor(IDBKeyRange.bound(chave + '|', chave + '|￿'));
    pedido.onsuccess = () => { const c = pedido.result; if (!c) return; if (!String(c.key).startsWith(prefixo)) c.delete(); c.continue(); };
    return null;
  });
  const memoria = new Map();
  const ler = id => operar('readonly', loja => loja.get(prefixo + id));
  const gravar = (id, valor) => operar('readwrite', loja => loja.put(valor, prefixo + id));
  return {
    ler, gravar,
    // Resultado guardado → devolve na hora; senão calcula(), guarda e devolve. Erro não fica guardado.
    async obter(id, calcular) {
      if (!memoria.has(id)) {
        const promessa = ler(id).then(async guardado => {
          if (guardado != null) return guardado;
          const valor = await calcular();
          gravar(id, valor);
          return valor;
        });
        memoria.set(id, promessa);
        promessa.catch(() => memoria.delete(id));
        // Memória limitada: sai o mais antigo (o IndexedDB continua com ele).
        if (memoria.size > 400) memoria.delete(memoria.keys().next().value);
      }
      return memoria.get(id);
    }
  };
}
