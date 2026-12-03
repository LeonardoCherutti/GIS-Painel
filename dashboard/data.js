import { TABELAS, porPagina, consultasOpcoes, consultasDetalhe, consultasInicio } from './modelo.js';
import { AsyncDuckDB, VoidLogger } from '@duckdb/duckdb-wasm';
import { DADOS_BASE } from './config.js';

const literal = texto => "'" + texto.replaceAll("'", "''") + "'";
const numero = valor => typeof valor === 'bigint' ? Number(valor) : valor;
const linhas = tabela => tabela.toArray().map(linha => Object.fromEntries(Object.entries(linha.toJSON()).map(([k, v]) => [k, numero(v)])));
const hex = buffer => Array.from(new Uint8Array(buffer), n => n.toString(16).padStart(2, '0')).join('');

async function buscar(url, opcoes) {
  const resposta = await fetch(url, opcoes);
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta;
}

// Manifesto do município: lista os 50 Parquets com tamanho e sha256 (gerado por scripts/enviar_r2.py).
async function lerManifesto(ibge6, signal) {
  const url = new URL(`monitoramento/${ibge6}/manifest.json`, DADOS_BASE);
  let manifesto;
  try { manifesto = await (await buscar(url, { cache: 'no-cache', signal })).json(); }
  catch (erro) { if (signal.aborted) throw erro; throw new Error(`Manifesto de dados indisponível (${erro.message}): ${url.href}`); }
  if (manifesto.ibge6 !== ibge6) throw new Error(`Manifesto de ${manifesto.ibge6} recebido para o município ${ibge6}.`);
  const nomes = new Set((manifesto.arquivos || []).map(a => a.tabela));
  const faltam = TABELAS.filter(t => !nomes.has(t));
  if (faltam.length) throw new Error(`Manifesto sem ${faltam.length} tabela(s): ${faltam.join(', ')}`);
  return { manifesto, url };
}

// Baixa e confere cada arquivo. Arquivo ausente, tamanho ou hash diferentes são erro visível; tabela com 0 linhas é resultado válido.
async function baixarTabelas(manifesto, signal, progresso) {
  const base = new URL(manifesto.base, DADOS_BASE);
  const fila = manifesto.arquivos.filter(a => TABELAS.includes(a.tabela));
  const baixados = new Map(), problemas = [];
  let feitos = 0;
  async function trabalhador() {
    while (fila.length) {
      const arquivo = fila.shift();
      try {
        const buffer = await (await buscar(new URL(arquivo.arquivo, base), { signal })).arrayBuffer();
        if (buffer.byteLength !== arquivo.bytes) throw new Error(`tamanho ${buffer.byteLength} ≠ ${arquivo.bytes}`);
        if (hex(await crypto.subtle.digest('SHA-256', buffer)) !== arquivo.sha256) throw new Error('hash divergente');
        baixados.set(arquivo.tabela, new Uint8Array(buffer));
      } catch (erro) {
        if (signal.aborted) throw erro;
        problemas.push(`${arquivo.tabela} (${erro.message})`);
      }
      progresso(`Carregando os dados do município… ${++feitos}/${TABELAS.length}`);
    }
  }
  await Promise.all(Array.from({ length: 6 }, trabalhador));
  if (problemas.length) throw new Error(`${problemas.length} arquivo(s) de dados com problema: ${problemas.join('; ')}`);
  return baixados;
}

async function executar(con, { sql, parametros }) {
  if (!parametros.length) return linhas(await con.query(sql));
  const stmt = await con.prepare(sql);
  try { return linhas(await stmt.query(...parametros)); }
  finally { await stmt.close(); }
}
async function executarTodas(con, consultas) {
  const resultado = {};
  for (const [nome, consulta] of Object.entries(consultas)) resultado[nome] = await executar(con, consulta);
  return resultado;
}

async function iniciar(ibge6, signal, progresso) {
  progresso('Lendo o manifesto de dados…');
  const { manifesto } = await lerManifesto(ibge6, signal);
  const base = new URL('./', import.meta.url);
  progresso('Carregando o motor analítico local…');
  const wasm = await buscar(new URL('engine.gz', base), { signal });
  const binario = await new Response(wasm.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': 'application/wasm' } }).blob();
  signal.throwIfAborted();
  const modulo = URL.createObjectURL(binario);
  const worker = new Worker(new URL('worker.js', base));
  const db = new AsyncDuckDB(new VoidLogger(), worker);
  try {
    await db.instantiate(modulo);
    const con = await db.connect();
    await con.query('SET custom_extension_repository = ' + literal(new URL('./', base).href));
    await con.query('LOAD parquet');
    const arquivos = await baixarTabelas(manifesto, signal, progresso);
    signal.throwIfAborted();
    for (const [tabela, bytes] of arquivos) {
      await db.registerFileBuffer(tabela + '.parquet', bytes);
      await con.query(`CREATE VIEW ${tabela} AS SELECT * FROM read_parquet('${tabela}.parquet')`);
    }
    progresso('Preparando os filtros…');
    const opcoes = {};
    for (const [chave, consulta] of Object.entries(consultasOpcoes())) {
      opcoes[chave] = (await executar(con, consulta)).map(x => [x.id, x.texto]);
    }
    return { con, manifesto, opcoes, fechar: () => db.terminate() };
  } catch (erro) {
    await db.terminate();
    throw erro;
  } finally {
    URL.revokeObjectURL(modulo);
  }
}

// Uma abertura por município, reaproveitada ao trocar de página; falha não fica em cache.
let aberto = null;
export function abrirDados(ibge6, signal, progresso) {
  if (aberto?.ibge6 !== ibge6) {
    aberto?.promessa.then(d => d.fechar(), () => {});
    const controle = new AbortController();
    const promessa = iniciar(ibge6, controle.signal, texto => aberto?.progresso(texto));
    aberto = { ibge6, promessa, progresso: () => {} };
    promessa.catch(() => { if (aberto?.promessa === promessa) aberto = null; });
  }
  aberto.progresso = progresso;
  return Promise.race([aberto.promessa, new Promise((_, rejeitar) => signal.addEventListener('abort', () => rejeitar(signal.reason), { once: true }))]);
}

export async function analisar(con, filtros, pagina) {
  if (pagina === 'inicio') return executarTodas(con, consultasInicio());
  return executarTodas(con, porPagina[pagina](filtros));
}
export async function analisarDetalhe(con, tipo, filtros) {
  return executarTodas(con, consultasDetalhe(tipo, filtros));
}
